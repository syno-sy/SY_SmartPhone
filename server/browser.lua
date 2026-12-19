-- Browser work that needs the server.
--   * Google search (Config.Browser.GoogleCX): the API key is private, so the server asks
--     Google and the phone only gets the results.
--   * Site check (Config.Browser.ProbeSites): many sites refuse to be shown inside another
--     page; the phone asks first and explains instead of showing a blank page.

local TIMEOUT_MS = 8000
local PROBE_CACHE_MS = 10 * 60 * 1000
local probes = {} -- [origin] = { embeddable, expires }

---@return boolean
local function googleReady()
    return ToCleanString(Config.Browser.GoogleCX) ~= nil and Secrets.googleSearchKey ~= ''
end

CreateThread(function()
    GlobalState.phoneGoogleSearch = googleReady()
end)

---@param value any
---@return boolean
local function isHttps(value)
    return type(value) == 'string' and value:match('^https://[^%s"\'<>]+$') ~= nil
end

---@param source integer
---@param query string
---@return table
lib.callback.register('SY_SmartPhone:server:browser:search', function(source, query)
    if not googleReady() then return { ok = false } end
    if TooSoon(source, 'browserSearch', 1000) then return { ok = false } end
    local text = ToOptionalString(type(query) == 'string' and query or nil, 120)
    if not text then return { ok = true, results = {} } end

    local url = ('https://www.googleapis.com/customsearch/v1?key=%s&cx=%s&num=10&safe=active&q=%s')
        :format(UrlEncode(Secrets.googleSearchKey), UrlEncode(Config.Browser.GoogleCX), UrlEncode(text))
    local status, body = HttpRequestAwait(url, 'GET', TIMEOUT_MS)
    local ok, decoded = pcall(json.decode, body or '')
    if status ~= 200 or not ok or type(decoded) ~= 'table' then return { ok = false } end

    local results = {}
    for _, item in ipairs(type(decoded.items) == 'table' and decoded.items or {}) do
        if isHttps(item.link) then
            results[#results + 1] = {
                title = ToOptionalString(item.title, 200) or item.link,
                url = item.link,
                snippet = ToOptionalString(item.snippet, 300),
            }
        end
    end
    return { ok = true, results = results }
end)

-- Only public https hosts by name: no IP addresses, no local names.
---@param url string
---@return string?
local function publicOrigin(url)
    local host = url:match('^https://([^/:?#@]+)')
    if not host then return nil end
    host = host:lower()
    -- Letters, digits, dashes and dots, ending in an alphabetic top-level domain (so no IPv4).
    if not host:find('^[%w%-%.]+$') or not host:find('%.%a[%w%-]*$') then return nil end
    if host:find('%.local$') or host:find('%.internal$') or host:find('%.localhost$') then return nil end
    return 'https://' .. host
end

-- X-Frame-Options or a Content-Security-Policy frame-ancestors rule keeps a site out of a frame.
---@param headers? table
---@return boolean
local function allowsFrames(headers)
    if not headers then return false end
    local frameOptions = tostring(headers['x-frame-options'] or ''):lower()
    if frameOptions:find('deny') or frameOptions:find('sameorigin') then return false end
    local policy = tostring(headers['content-security-policy'] or ''):lower()
    local ancestors = policy:match('frame%-ancestors([^;]*)')
    if ancestors and not ancestors:find('%*') then return false end
    return true
end

---@param source integer
---@param url string
---@return table
lib.callback.register('SY_SmartPhone:server:browser:probe', function(source, url)
    if not Config.Browser.ProbeSites or type(url) ~= 'string' or #url > 2048 then return { embeddable = true } end
    local origin = publicOrigin(url)
    if not origin then return { embeddable = true } end

    local now = GetGameTimer()
    local cached = probes[origin]
    if cached and cached.expires > now then return { embeddable = cached.embeddable } end
    if TooSoon(source, 'browserProbe', 250) then return { embeddable = true } end

    local status, _, headers = HttpRequestAwait(url, 'HEAD', TIMEOUT_MS)
    -- No answer: let the frame try.
    if status == 0 then return { embeddable = true } end
    local embeddable = allowsFrames(headers)
    probes[origin] = { embeddable = embeddable, expires = now + PROBE_CACHE_MS }
    return { embeddable = embeddable }
end)
