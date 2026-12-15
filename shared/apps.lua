-- The app list and App Store catalogue (config/*.json, which the web UI is built from too),
-- and lookups over them. Settings are in config/Config.lua.

local function readConfig(name)
    local raw = LoadResourceFile(GetCurrentResourceName(), 'config/' .. name .. '.json')
    local data = raw and json.decode(raw)
    assert(type(data) == 'table', 'Invalid phone configuration: ' .. name)
    return data
end

Config.DefaultPhoneData = readConfig('DefaultPhoneData')
Config.AppStore = readConfig('AppStore')

local routes, notifications = {}, {}
for _, app in ipairs(Config.DefaultPhoneData.myapps) do
    local id = app.name
    if app.path then
        local path = app.path:lower()
        routes[path] = routes[path] or id
    end
    notifications[id] = app.notification ~= false
end

--- The app id for an id or a route such as '/messages'; nil when it is neither.
function ResolvePhoneApp(value)
    local key = ToStrictString(value, 64)
    if not key then return nil end
    key = key:lower()
    if key:sub(1, 1) == '/' then return routes[key] end
    return key
end

function PhoneNotificationsAllowed(id)
    return notifications[id] ~= false
end
