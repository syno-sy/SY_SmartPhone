-- Phone battery (Config.BatterySystem). The server owns the level: it drains it,
-- charges it in vehicles and from power banks, and saves it per character.

local TICK_SECONDS = 5
local SAVE_EVERY_SECONDS = 60

local batteries = {} -- [source] = state

---@return table
local function cfg()
    return Config.BatterySystem or {}
end

---@return boolean
local function enabled()
    return cfg().enable == true
end

---@param value any
---@return number
local function clampLevel(value)
    return math.max(0, math.min(100, math.floor(tonumber(value) or 0)))
end

---@param source integer Server player ID.
---@return string?
local function storageKey(source)
    local identifier = SySmartPhone and SySmartPhone.GetPlayerIdentifier(source)
    return identifier and ('battery:%s'):format(identifier) or nil
end

---@param state SYBatteryState
local function save(state)
    if state.key and state.dirty then
        -- Stored +1 so a missing key (0) can be told apart from an empty battery.
        SetResourceKvpInt(state.key, state.level + 1)
        state.dirty = false
    end
end

---@param source integer Server player ID.
---@param state SYBatteryState
local function push(source, state)
    TriggerClientEvent('SY_SmartPhone:client:battery', source, state.level, state.charging)
end

---@param source integer Server player ID.
---@return SYBatteryState
local function load(source)
    local state = batteries[source]
    local key = storageKey(source)
    if state and state.key == key then return state end
    if state then save(state) end
    local stored = key and GetResourceKvpInt(key) or 0
    state = {
        key = key,
        level = stored > 0 and clampLevel(stored - 1) or clampLevel(cfg().defaultBattery or 100),
        charging = false,
        drainAcc = 0,
        vehicleAcc = 0,
        bankAcc = 0,
        bankLeft = 0,
        dirty = false,
    }
    batteries[source] = state
    return state
end

---@param state SYBatteryState
---@param level number
---@return boolean
local function setLevel(state, level)
    level = clampLevel(level)
    if level == state.level then return false end
    state.level = level
    state.dirty = true
    return true
end

---@param source integer Server player ID.
---@return boolean
local function inVehicle(source)
    local ped = GetPlayerPed(source)
    return ped and ped ~= 0 and GetVehiclePedIsIn(ped, false) ~= 0
end

---@param source integer Server player ID.
---@param state SYBatteryState
local function tick(source, state)
    local c = cfg()
    local changed = false
    local wasCharging = state.charging

    if state.bankLeft > 0 and state.level < 100 then
        state.charging = true
        state.bankAcc = state.bankAcc + TICK_SECONDS
        local interval = math.max(1, tonumber(c.powerBankChargeInterval) or 10)
        while state.bankAcc >= interval and state.bankLeft > 0 do
            state.bankAcc = state.bankAcc - interval
            local add = math.min(math.max(1, tonumber(c.powerBankChargeRate) or 10), state.bankLeft, 100 - state.level)
            state.bankLeft = state.bankLeft - add
            changed = setLevel(state, state.level + add) or changed
            if state.level >= 100 then state.bankLeft = 0 end
        end
    elseif c.vehicleCharging ~= false and state.level < 100 and inVehicle(source) then
        state.bankLeft = 0
        state.charging = true
        state.vehicleAcc = state.vehicleAcc + TICK_SECONDS
        local interval = math.max(1, tonumber(c.vehicleChargeInterval) or 30)
        if state.vehicleAcc >= interval then
            state.vehicleAcc = state.vehicleAcc - interval
            changed = setLevel(state, state.level + math.max(1, tonumber(c.vehicleChargeRate) or 2)) or changed
        end
    else
        state.bankLeft = 0
        state.charging = false
        state.vehicleAcc = 0
        state.drainAcc = state.drainAcc + TICK_SECONDS
        local interval = math.max(1, tonumber(c.drainInterval) or 10) * 60
        if state.drainAcc >= interval then
            state.drainAcc = state.drainAcc - interval
            changed = setLevel(state, state.level - math.max(0, tonumber(c.drainRate) or 1)) or changed
        end
    end

    if changed or wasCharging ~= state.charging then
        push(source, state)
    end
end

CreateThread(function()
    if not enabled() then return end
    local sinceSave = 0
    while true do
        Wait(TICK_SECONDS * 1000)
        sinceSave = sinceSave + TICK_SECONDS
        for source, state in pairs(batteries) do
            if GetPlayerPing(source) > 0 then
                tick(source, state)
            end
        end
        if sinceSave >= SAVE_EVERY_SECONDS then
            sinceSave = 0
            for _, state in pairs(batteries) do save(state) end
        end
    end
end)

--- true when the battery system is on and this player's phone is at 0%.
---@param source integer Server player ID.
---@return boolean
function PhoneBatteryIsDead(source)
    if not enabled() then return false end
    local state = batteries[tonumber(source)]
    return state ~= nil and state.level <= 0
end

---@param source integer
---@return table
lib.callback.register('SY_SmartPhone:server:battery:get', function(source)
    if not enabled() then
        return { enabled = false, level = 100, charging = false }
    end
    local state = load(source)
    return { enabled = true, level = state.level, charging = state.charging }
end)

---@param source integer Server player ID.
---@return boolean
local function usePowerBank(source)
    if not enabled() then return false end
    local c = cfg()
    local state = load(source)
    if state.level >= 100 then
        TriggerClientEvent('ox_lib:notify', source, { type = 'inform', description = Locale.t('battery.full') })
        return false
    end
    if state.bankLeft > 0 then
        TriggerClientEvent('ox_lib:notify', source, { type = 'inform', description = Locale.t('battery.alreadyCharging') })
        return false
    end
    if not PhoneInventory.remove(source, c.powerBankItemName, 1) then
        return false
    end
    state.bankLeft = clampLevel(c.powerBankCharge or 100)
    state.bankAcc = 0
    state.charging = true
    push(source, state)
    if state.level > 0 then
        -- On the phone, with the power bank's picture from the inventory.
        TriggerClientEvent('SY_SmartPhone:client:notification', source, {
            title = Locale.t('battery.powerBank'),
            message = Locale.t('battery.powerBankUsed'),
            appId = 'settings',
            iconUrl = PhoneInventory.image(c.powerBankItemName),
        })
    else
        -- A dead phone shows no notifications.
        TriggerClientEvent('ox_lib:notify', source, { type = 'success', description = Locale.t('battery.powerBankUsed') })
    end
    return true
end

CreateThread(function()
    local itemName = cfg().powerBankItemName
    if not enabled() or type(itemName) ~= 'string' or itemName == '' then return end
    if Framework and Framework.RegisterUsableItem then
        Framework.RegisterUsableItem(itemName, usePowerBank)
    end
end)

-- For other resources: exports.SY_SmartPhone:GetBattery(source), SetBattery(source, level)
---@param source integer
---@return number
exports('GetBattery', function(source)
    if not enabled() then return 100 end
    local target = tonumber(source)
    return target and load(target).level or 100
end)

---@param source integer
---@param level number
---@return boolean
exports('SetBattery', function(source, level)
    if not enabled() then return false end
    local target = tonumber(source)
    if not target then return false end
    local state = load(target)
    if setLevel(state, level) then push(target, state) end
    return true
end)

---@param src integer
AddEventHandler('SY_SmartPhone:sessionEnded', function(src)
    local state = batteries[src]
    if state then save(state) end
    batteries[src] = nil
end)

---@param resource string
AddEventHandler('onResourceStop', function(resource)
    if resource ~= GetCurrentResourceName() then return end
    for _, state in pairs(batteries) do save(state) end
end)
