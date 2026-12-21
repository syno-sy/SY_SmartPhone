---@return table[]
lib.callback.register('SY_SmartPhone:homes:origen', function()
    local homes = {}
    for _, h in pairs(exports.origen_housing:getPlayerHouses() or {}) do
        local door = exports.origen_housing:getHouseDoor(h.id)
        local state = (h.doors or {})[tostring(door)] or {}
        homes[#homes + 1] = {
            id = h.id,
            owner = h.owner or h.citizenid,
            label = h.label or h.name,
            keyholders = h.holders,
            locked = state.locked,
            coords = h.position or h.coords,
        }
    end
    return homes
end)

local pending = false
local function refreshHomes()
    if pending then
        return
    end
    pending = true
    SetTimeout(850, function()
        pending = false
        SendNUIMessage({ action = 'homes:refresh', data = true })
    end)
end
RegisterNetEvent('SY_SmartPhone:client:homesChanged', refreshHomes)
RegisterNetEvent('qb-houses:client:setHouses', refreshHomes)
RegisterNetEvent('ps-housing:client:updateProperty', refreshHomes)

---@param data table
---@return table
local function request(data)
    local event = 'SY_SmartPhone:server:homes'
    local result = lib.callback.await(event, false, data)
    local relay = result.relay
    if not relay then
        return result
    end
    if relay.provider == 'origen_housing' then
        if data.action == 'lock' then
            local door = exports.origen_housing:getHouseDoor(relay.id)
            if not door then
                return { error = 'failed' }
            end
            exports.origen_housing:toggleDoor(relay.id, door)
        elseif data.action == 'add' then
            if exports.origen_housing:addKeyHolder(relay.id, relay.target) == false then
                return { error = 'failed' }
            end
        elseif data.action == 'remove' then
            if exports.origen_housing:removeKeyHolder(relay.id, relay.target) == false then
                return { error = 'failed' }
            end
        end
    elseif data.action == 'lock' then
        TriggerServerEvent('qb-houses:server:lockHouse', data.locked, relay.id)
    else
        local prefix = relay.provider == 'qs-housing' and 'housing:server:' or 'qb-houses:server:'
        if data.action == 'add' then
            TriggerServerEvent(prefix .. 'giveHouseKey', data.target, relay.id)
        else
            TriggerServerEvent(
                prefix .. 'removeHouseKey',
                relay.id,
                { citizenid = relay.target, firstname = '', lastname = '' }
            )
        end
    end
    Wait(500)
    result = lib.callback.await(event, false, { action = 'list' })
    result.pending = true
    return result
end

---@param data table
---@param cb fun(result:table)
RegisterNUICallback('homes:request', function(data, cb)
    local ok, result = pcall(request, data)
    cb(ok and result or { error = 'failed' })
end)
