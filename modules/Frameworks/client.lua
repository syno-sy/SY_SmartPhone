PhoneFramework = {}

---@param initPhoneSystem fun()
---@param unloadPhone fun()
function PhoneFramework.bindSession(initPhoneSystem, unloadPhone)
    if Config.Framework == 'esx' then
        RegisterNetEvent('esx:onPlayerLogout', unloadPhone)
        RegisterNetEvent('esx:playerLoaded', initPhoneSystem)

        SetTimeout(5000, function()
            if GetResourceState('es_extended') ~= 'started' then
                return
            end

            local ESX = exports['es_extended']:getSharedObject()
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
    if Config.Framework == 'esx' and GetResourceState('es_extended') == 'started' then
        exports['es_extended']:getSharedObject().Game.SetVehicleProperties(vehicle, props)
    elseif Config.Framework == 'qbcore' and GetResourceState('qb-core') == 'started' then
        exports['qb-core']:GetCoreObject().Functions.SetVehicleProperties(vehicle, props)
    else
        lib.setVehicleProperties(vehicle, props)
    end
end

---@return table
local function playerData()
    if Config.Framework == 'esx' then
        if GetResourceState('es_extended') ~= 'started' then
            return {}
        end
        return exports.es_extended:getSharedObject().GetPlayerData() or {}
    end
    if Config.Framework == 'qbox' then
        if GetResourceState('qbx_core') ~= 'started' then
            return {}
        end
        return exports.qbx_core:GetPlayerData() or {}
    end
    if GetResourceState('qb-core') ~= 'started' then
        return {}
    end
    return exports['qb-core']:GetCoreObject().Functions.GetPlayerData() or {}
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

---@param measure fun(key:string,value:any)
function PhoneFramework.measureVitals(measure)
    local metadata = playerData().metadata or {}
    for _, key in ipairs({ 'Hunger', 'Thirst', 'Stress' }) do
        local name = key:lower()
        local value = tonumber(LocalPlayer.state[name] or metadata[name])
        if Config.Framework == 'esx' and GetResourceState('esx_status') == 'started' then
            ---@param status table?
            TriggerEvent('esx_status:getStatus', name, function(status)
                if status and status.getPercent then
                    value = status.getPercent()
                end
            end)
        end
        measure(key, value)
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
