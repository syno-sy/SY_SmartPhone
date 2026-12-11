Locale = {}
local translations = {}

function Locale.Read(language)
    if type(language) ~= 'string' or #language > 20 then return end
    if not language:match('^[%w_-]+$') then return end

    local raw = LoadResourceFile(GetCurrentResourceName(), ('locales/%s.json'):format(language))
    if not raw then return end

    local ok, data = pcall(json.decode, raw)
    if ok and type(data) == 'table' then
        return data
    end
end

function Locale.Load(language)
    local english = Locale.Read('en')
    local override = language == 'en' and english or Locale.Read(language)
    if not override and Config.language ~= language then
        override = Config.language == 'en' and english or Locale.Read(Config.language)
    end

    translations = english or {}
    if override and override ~= english then
        for key, value in pairs(override) do
            if type(value) == 'string' then
                translations[key] = value
            end
        end
    end

    return translations
end

---@param key string
---@param vars table<string, string|number>|nil
---@return string
function Locale.t(key, vars)
    local text = translations[key]
    if type(text) ~= 'string' then
        return key
    end
    if type(vars) ~= 'table' then
        return text
    end

    return (text:gsub('{{([%w_]+)}}', function(name)
        local value = vars[name]
        if value ~= nil then
            return tostring(value)
        end
    end))
end
