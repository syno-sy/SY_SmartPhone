---@class Locale
Locale = Locale or {}

Locale._data = {}

---Load locale JSON for the current language (Config.language or 'en').
function Locale.Load()
    local res = GetCurrentResourceName()
    local lang = (type(Config) == 'table' and type(Config.language) == 'string' and Config.language) or 'en'
    local json = LoadResourceFile(res, ('locales/%s.json'):format(lang))
    if not json or json == '' then
        json = LoadResourceFile(res, 'locales/en.json')
    end
    if json and json ~= '' then
        local raw = json
        local ok, data = pcall(function()
            return json.decode(raw)
        end)
        if ok and type(data) == 'table' then
            Locale._data = data
            return true
        end
    end
    return false
end

---Translate a key. Supports {{var}} interpolation.
---@param key string
---@param vars table<string, string|number>|nil
---@return string
function Locale.t(key, vars)
    local s = Locale._data[key]
    if type(s) ~= 'string' then
        return key
    end
    if type(vars) == 'table' then
        for k, v in pairs(vars) do
            s = (s):gsub('{{' .. tostring(k) .. '}}', tostring(v))
        end
    end
    return s
end
