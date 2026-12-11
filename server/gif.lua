-- GIF search for the Messages picker. Runs on the server so the API key is not
-- sent to clients; the phone only gets back the GIF links.

local TIMEOUT_MS = 8000

local function provider()
    local name = Config.Gif and Config.Gif.provider
    return (name == 'giphy' or name == 'tenor') and name or nil
end

local function apiKey(name)
    local keys = ServerConfig and ServerConfig.Gif or {}
    local key = name == 'giphy' and keys.giphyKey or keys.tenorKey
    return type(key) == 'string' and key ~= '' and key or nil
end

local function limit()
    return math.max(4, math.min(50, math.floor(tonumber(Config.Gif and Config.Gif.limit) or 24)))
end

local function encode(text)
    return (text:gsub('[^%w%-_%.~]', function(char)
        return ('%%%02X'):format(char:byte())
    end))
end

local function buildUrl(name, key, query)
    if name == 'giphy' then
        local base = query and 'https://api.giphy.com/v1/gifs/search' or 'https://api.giphy.com/v1/gifs/trending'
        return ('%s?api_key=%s&limit=%d&rating=pg-13%s'):format(base, key, limit(), query and '&q=' .. encode(query) or '')
    end
    local base = query and 'https://tenor.googleapis.com/v2/search' or 'https://tenor.googleapis.com/v2/featured'
    return ('%s?key=%s&limit=%d&media_filter=gif,tinygif&contentfilter=medium%s')
        :format(base, key, limit(), query and '&q=' .. encode(query) or '')
end

local function isHttps(value)
    return type(value) == 'string' and value:match('^https://[^%s"\'<>]+$') ~= nil
end

-- Both providers become { url = full gif, preview = small gif }.
local function parse(name, body)
    local ok, decoded = pcall(json.decode, body or '')
    if not ok or type(decoded) ~= 'table' then return nil end

    local gifs = {}
    local items = name == 'giphy' and decoded.data or decoded.results
    for _, item in ipairs(type(items) == 'table' and items or {}) do
        local url, preview
        if name == 'giphy' then
            local images = type(item.images) == 'table' and item.images or {}
            url = (images.downsized or images.original or {}).url
            preview = (images.fixed_width or images.downsized or {}).url
        else
            local formats = type(item.media_formats) == 'table' and item.media_formats or {}
            url = (formats.gif or {}).url
            preview = (formats.tinygif or formats.gif or {}).url
        end
        if isHttps(url) then
            gifs[#gifs + 1] = { url = url, preview = isHttps(preview) and preview or url }
        end
    end
    return gifs
end

lib.callback.register('SY_SmartPhone:server:gif:search', function(source, query)
    local name = provider()
    local key = name and apiKey(name)
    if not key then
        return { ok = false, error = 'GIFs are not set up on this server.' }
    end

    if TooSoon(source, 'gifSearch', 300) then
        return { ok = false, error = 'Slow down.' }
    end

    local text = type(query) == 'string' and query:gsub('^%s+', ''):gsub('%s+$', ''):sub(1, 60) or ''
    local pending = promise.new()
    PerformHttpRequest(buildUrl(name, key, text ~= '' and text or nil), function(status, body)
        if pending.state == 0 then pending:resolve({ status = status, body = body }) end
    end, 'GET')
    SetTimeout(TIMEOUT_MS, function()
        if pending.state == 0 then pending:resolve({ status = 0 }) end
    end)

    local response = Citizen.Await(pending)
    local gifs = response.status == 200 and parse(name, response.body)
    if not gifs then
        return { ok = false, error = 'Could not load GIFs.' }
    end
    return { ok = true, provider = name, gifs = gifs }
end)

-- Lets clients hide the GIF button when no API key is set (the key itself stays here).
CreateThread(function()
    local name = provider()
    GlobalState.phoneGifReady = name ~= nil and apiKey(name) ~= nil
end)
