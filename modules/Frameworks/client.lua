PhoneFramework = {}

local CORE_RESOURCE = ({ esx = 'es_extended', qbcore = 'qb-core' })[Config.Framework]
local coreObject

--- The ESX or QBCore object, fetched once: an export call copies the whole object each time.
---@return table?
local function core()
    if not coreObject and CORE_RESOURCE and GetResourceState(CORE_RESOURCE) == 'started' then
        coreObject = Config.Framework == 'esx' and exports.es_extended:getSharedObject()
            or exports['qb-core']:GetCoreObject()
    end
    return coreObject
end

---@param name string
AddEventHandler('onClientResourceStart', function(name)
    if name == CORE_RESOURCE then coreObject = nil end
end)

---@param initPhoneSystem fun()
---@param unloadPhone fun()
function PhoneFramework.bindSession(initPhoneSystem, unloadPhone)
    if Config.Framework == 'esx' then
        RegisterNetEvent('esx:onPlayerLogout', unloadPhone)
        RegisterNetEvent('esx:playerLoaded', initPhoneSystem)

        SetTimeout(5000, function()
            local ESX = core()
            local player = ESX and ESX.GetPlayerData()
            if player and (player.identifier or player.source) then
                initPhoneSystem()
            end
        end)
    end

    if Config.Framework == 'qbcore' or Config.Framework == 'qbox' then
        local logout = Config.Framework == 'qbox' and 'qbx_core:client:playerLoggedOut'
            or 'QBCore:Client:OnPlayerUnload'
        RegisterNetEvent(logout, unloadPhone)
        RegisterNetEvent('QBCore:Client:OnPlayerLoaded', initPhoneSystem)

        -- Resource restarted while already logged in.
        SetTimeout(5000, function()
            if LocalPlayer.state.isLoggedIn then
                initPhoneSystem()
            end
        end)
    end
end

---@param vehicle integer
---@param props table
function PhoneFramework.setVehicleProperties(vehicle, props)
    local object = core()
    if object and Config.Framework == 'esx' then
        object.Game.SetVehicleProperties(vehicle, props)
    elseif object then
        object.Functions.SetVehicleProperties(vehicle, props)
    else
        lib.setVehicleProperties(vehicle, props)
    end
end

---@return table
local function playerData()
    if Config.Framework == 'esx' then
        local ESX = core()
        return ESX and ESX.GetPlayerData() or {}
    end
    if Config.Framework == 'qbox' then
        if GetResourceState('qbx_core') ~= 'started' then
            return {}
        end
        return exports.qbx_core:GetPlayerData() or {}
    end
    local QBCore = core()
    return QBCore and QBCore.Functions.GetPlayerData() or {}
end

---@return boolean
function PhoneFramework.canOpen()
    local data = playerData()
    local m = data.metadata or data
    local state = LocalPlayer.state
    return not (
        IsEntityDead(cache.ped)
        or IsPedCuffed(cache.ped)
        or data.dead
        or data.isDead
        or m.ishandcuffed
        or m.isdead
        or m.isDead
        or m.dead
        or state.dead
        or state.inlaststand
        or state.ishandcuffed
        or m.inlaststand
        or state.isDead
        or state.isHandcuffed
    )
end

-- esx_status sends every status on each tick, as esx_hud reads it: no per-second lookups.
local esxStatus = {}
if Config.Framework == 'esx' then
    ---@param data { name: string, percent: number }[]
    AddEventHandler('esx_status:onTick', function(data)
        for i = 1, #data do esxStatus[data[i].name] = data[i].percent end
    end)
end

---@param measure fun(key:string,value:any)
function PhoneFramework.measureVitals(measure)
    local metadata = Config.Framework ~= 'esx' and playerData().metadata or {}
    for _, key in ipairs({ 'Hunger', 'Thirst', 'Stress' }) do
        local name = key:lower()
        measure(key, tonumber(esxStatus[name] or LocalPlayer.state[name] or metadata[name]))
    end
end

local pending = {}
---@param action string
local function refresh(action)
    if pending[action] then
        return
    end
    pending[action] = true
    SetTimeout(400, function()
        pending[action] = nil
        SendNUIMessage({ action = action, data = true })
    end)
end

---@param account string|table
local function moneyChanged(account)
    if account == 'bank' or type(account) == 'table' and account.name == 'bank' then
        refresh('bank:refresh')
    end
end

local function jobChanged()
    refresh('job:refresh')
end

if Config.Framework == 'esx' then
    RegisterNetEvent('esx:setAccountMoney', moneyChanged)
    RegisterNetEvent('esx:setJob', jobChanged)
else
    RegisterNetEvent('QBCore:Client:OnMoneyChange', moneyChanged)
    RegisterNetEvent('QBCore:Client:OnJobUpdate', jobChanged)
    RegisterNetEvent('QBCore:Client:SetDuty', jobChanged)
end
RegisterNetEvent('SY_SmartPhone:client:jobChanged', jobChanged)
