-- Phone battery: shows the level the server sends (server/battery.lua) and
-- turns the phone off at 0%.

---@class SYPhoneBattery
---@field enabled boolean
---@field level number
---@field charging boolean
PhoneBattery = { enabled = false, level = 100, charging = false }

--- Send the current battery state to the web UI.
local function pushToNui()
    SendNUIMessage({ action = 'batteryUpdate', data = PhoneBattery.level })
    SendNUIMessage({ action = 'batteryCharging', data = PhoneBattery.charging and 1 or 0 })
end

--- Handle a depleted phone battery.
local function onDead()
    if PhoneData and PhoneData.CallData and PhoneData.CallData.InCall and type(CancelCall) == 'function' then
        CancelCall()
    end
    if PhoneData and PhoneData.isOpen and type(ClosePhone) == 'function' then
        ClosePhone()
    end
end

---@param level number
---@param charging boolean
local function apply(level, charging)
    local wasDead = PhoneBattery.IsDead()
    PhoneBattery.level = math.max(0, math.min(100, math.floor(tonumber(level) or 100)))
    PhoneBattery.charging = charging == true
    pushToNui()
    if PhoneBattery.IsDead() and not wasDead then onDead() end
end

--- true when the battery system is on and the phone is at 0%.
---@return boolean
function PhoneBattery.IsDead()
    return PhoneBattery.enabled and PhoneBattery.level <= 0
end

--- Request the current battery level and charging state.
function PhoneBattery.Refresh()
    local ok, data = pcall(lib.callback.await, 'SY_SmartPhone:server:battery:get', false)
    if not ok or type(data) ~= 'table' then return end
    PhoneBattery.enabled = data.enabled == true
    apply(data.level, data.charging)
end

---@param level number
---@param charging boolean
RegisterNetEvent('SY_SmartPhone:client:battery', function(level, charging)
    PhoneBattery.enabled = true
    apply(level, charging)
end)

---@return number
exports('GetBattery', function()
    return PhoneBattery.level
end)
