local function readConfig(name)
    local raw = LoadResourceFile(GetCurrentResourceName(), 'config/' .. name .. '.json')
    local data = raw and json.decode(raw)
    assert(type(data) == 'table', 'Invalid phone configuration: ' .. name)
    return data
end

Config.DefaultPhoneData = readConfig('DefaultPhoneData')
Config.AppStore = readConfig('AppStore')
Config.language = Config.Locale
Config.OpenPhone = Config.OpenPhoneKey
Config.DarkMode = Config.DefaultPhoneData.darkMode
Config.Battery = Config.BatterySystem
Config.Sounds.nearbyDistance = Config.Notifications.MaxDistance
Config.Sounds.maxLoopSeconds = Config.Notifications.RingtoneTtl

local routes, notifications = {}, {}
for _, app in ipairs(Config.DefaultPhoneData.myapps) do
    local id = app.name
    if app.path then
        local path = app.path:lower()
        routes[path] = routes[path] or id
    end
    notifications[id] = app.notification ~= false
end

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
