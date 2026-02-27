local ESX = exports["es_extended"]:getSharedObject()
local spawnedVehicle = nil
local spawnedPlate   = nil
local categories = {}
local vehiclesByModel = {}

RegisterNUICallback("getVehicles", function(data, cb)
    TriggerServerEvent("valet:getVehicles")
    cb({ ok = true })
end)

RegisterNUICallback("getPlayerName", function(data, cb)
    local xPlayer = ESX.GetPlayerData()
    local name = "Bank Account"
    if xPlayer and xPlayer.firstName and xPlayer.lastName then
        name = xPlayer.firstName .. " " .. xPlayer.lastName
    elseif xPlayer and xPlayer.name then
        name = xPlayer.name
    end
    cb({ name = name })
end)

RegisterNUICallback("requestVehicle", function(data, cb)
    if spawnedVehicle and DoesEntityExist(spawnedVehicle) then
        ESX.ShowNotification("~r~You already have a valet vehicle out!")
        cb({ ok = false })
        return
    end
    TriggerServerEvent("valet:requestVehicle", data.plate)
    cb({ ok = true })
end)

RegisterNUICallback("trackVehicle", function(data, cb)
    -- Set a waypoint on the map to the vehicle's location
    local plate = data.plate
    local found = false
    local vehicles = GetGamePool('CVehicle')
    for _, veh in ipairs(vehicles) do
        local vehPlate = string.gsub(GetVehicleNumberPlateText(veh), "%s+", "")
        local searchPlate = string.gsub(plate, "%s+", "")
        if string.upper(vehPlate) == string.upper(searchPlate) then
            local coords = GetEntityCoords(veh)
            SetNewWaypoint(coords.x, coords.y)
            found = true
            break
        end
    end
    if not found then
        ESX.ShowNotification("~r~Could not locate vehicle on map.")
    else
        ESX.ShowNotification("~g~Waypoint set to your vehicle!")
    end
    cb({ ok = true, found = found })
end)

RegisterNUICallback("closeApp", function(data, cb)
    SetNuiFocus(false, false)
    cb({ ok = true })
end)

RegisterNetEvent("valet:showUI")
AddEventHandler("valet:showUI", function(vehicles)
    if #vehicles == 0 then
        SendNUIMessage({ action = "setVehicles", vehicles = {} })
        return
    end

    local uiVehicles = {}
    for _, v in ipairs(vehicles) do
        local props = v.vehicle
        local bodyHealth   = math.floor(((props.bodyHealth   or 1000) / 1000) * 100)
        local engineHealth = math.floor(((props.engineHealth or 1000) / 1000) * 100)
        local fuel         = math.floor(props.fuelLevel or 100)

        table.insert(uiVehicles, {
            id           = #uiVehicles + 1,
            make         = GetMakeNameFromVehicleModel(props.model),
            model        = GetDisplayNameFromVehicleModel(props.model),
            plate        = v.plate,
            state        = "San Andreas",
            city         = "Los Santos",
            inGarage     = (v.stored == 1),
            bodyHealth   = bodyHealth,
            engineHealth = engineHealth,
            fuel         = fuel,
        })
    end

    print(uiVehicles[1].make)
    SendNUIMessage({ action = "setVehicles", vehicles = uiVehicles })
end)

RegisterNetEvent("valet:spawnVehicle")
AddEventHandler("valet:spawnVehicle", function(data)
    if spawnedVehicle and DoesEntityExist(spawnedVehicle) then
        ESX.ShowNotification("~r~You already have a valet vehicle out!")
        return
    end

    local playerPed = PlayerPedId()
    local coords    = GetEntityCoords(playerPed)

    ESX.Game.SpawnVehicle(data.props.model, coords, GetEntityHeading(playerPed), function(vehicle)
        ESX.Game.SetVehicleProperties(vehicle, data.props)
        SetVehicleNumberPlateText(vehicle, data.plate)
        SetVehicleOnGroundProperly(vehicle)
        SetEntityAsMissionEntity(vehicle, true, true)
        TaskWarpPedIntoVehicle(playerPed, vehicle, -1)

        spawnedVehicle = vehicle
        spawnedPlate   = data.plate

        SendNUIMessage({ action = "closeUI" })
        phoneNotification("Valet", "Vehicle delivered!", "garages")
    end)
end)

RegisterNetEvent("valet:notify")
AddEventHandler("valet:notify", function(msg)
    ESX.ShowNotification(msg)
end)
