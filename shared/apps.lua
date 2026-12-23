-- The app list and App Store catalogue (config/*.json, which the web UI is built from too),
-- and lookups over them. See Readme.md for the configuration index.

--- Decode a catalogue from the resource configuration directory.
---@param name string
---@return table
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
---@param value any
---@return string?
function ResolvePhoneApp(value)
    local key = ToStrictString(value, 64)
    if not key then return nil end
    key = key:lower()
    if key:sub(1, 1) == '/' then return routes[key] end
    return key
end

--- Check whether the app permits notifications in the default catalogue.
---@param id? string
---@return boolean
function PhoneNotificationsAllowed(id)
    return notifications[id] ~= false
end
