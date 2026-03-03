local ESX = exports['es_extended']:getSharedObject()
local spawnedVehicle = nil
local spawnedPlate = nil

local function notify(message, isError)
  local text = type(message) == 'string' and message:gsub('~%w~', '') or message
  if lib and lib.notify then
    lib.notify({ type = isError and 'error' or 'success', description = text })
  elseif ESX and ESX.ShowNotification then
    ESX.ShowNotification(message)
  end
end

RegisterNUICallback('getVehicles', function(_, cb)
  TriggerServerEvent('valet:getVehicles')
  cb({ ok = true })
end)

RegisterNUICallback('getPlayerName', function(_, cb)
  local name = 'Bank Account'
  local xPlayer = ESX.GetPlayerData()
  if xPlayer and xPlayer.firstName and xPlayer.lastName then
    name = xPlayer.firstName .. ' ' .. xPlayer.lastName
  elseif xPlayer and xPlayer.name then
    name = xPlayer.name
  end
  cb({ name = name })
end)

RegisterNUICallback('requestVehicle', function(data, cb)
  if spawnedVehicle and DoesEntityExist(spawnedVehicle) then
    notify(Locale and type(Locale.t) == 'function' and Locale.t('valet.alreadyHaveVehicle') or 'You already have a valet vehicle out!', true)
    cb({ ok = false })
    return
  end
  TriggerServerEvent('valet:requestVehicle', data.plate)
  cb({ ok = true })
end)

RegisterNUICallback('trackVehicle', function(data, cb)
  local plate = data.plate
  local found = false
  local vehicles = GetGamePool('CVehicle')
  local searchPlate = plate and string.gsub(plate, '%s+', '') or ''
  for _, veh in ipairs(vehicles) do
    local vehPlate = string.gsub(GetVehicleNumberPlateText(veh), '%s+', '')
    if string.upper(vehPlate) == string.upper(searchPlate) then
      local coords = GetEntityCoords(veh)
      SetNewWaypoint(coords.x, coords.y)
      found = true
      break
    end
  end
  if not found then
    notify(Locale and type(Locale.t) == 'function' and Locale.t('valet.couldNotLocate') or 'Could not locate vehicle on map.', true)
  else
    notify(Locale and type(Locale.t) == 'function' and Locale.t('valet.waypointSet') or 'Waypoint set to your vehicle!', false)
  end
  cb({ ok = true, found = found })
end)

RegisterNUICallback('closeApp', function(_, cb)
  SetNuiFocus(false, false)
  cb({ ok = true })
end)

RegisterNetEvent('valet:showUI')
AddEventHandler('valet:showUI', function(vehicles)
  if not vehicles or #vehicles == 0 then
    SendNUIMessage({ action = 'setVehicles', data = {} })
    return
  end

  local uiVehicles = {}
  for i, v in ipairs(vehicles) do
    local props = v.vehicle or {}
    local bodyHealth = math.floor(((props.bodyHealth or 1000) / 1000) * 100)
    local engineHealth = math.floor(((props.engineHealth or 1000) / 1000) * 100)
    local fuel = math.floor(props.fuelLevel or 100)

    uiVehicles[#uiVehicles + 1] = {
      id = i,
      make = GetMakeNameFromVehicleModel(props.model),
      model = GetDisplayNameFromVehicleModel(props.model),
      plate = v.plate,
      state = 'San Andreas',
      city = 'Los Santos',
      inGarage = (v.stored == 1),
      bodyHealth = bodyHealth,
      engineHealth = engineHealth,
      fuel = fuel,
    }
  end

  SendNUIMessage({ action = 'setVehicles', data = uiVehicles })
end)

RegisterNetEvent('valet:spawnVehicle')
AddEventHandler('valet:spawnVehicle', function(data)
  if spawnedVehicle and DoesEntityExist(spawnedVehicle) then
    notify(Locale and type(Locale.t) == 'function' and Locale.t('valet.alreadyHaveVehicle') or 'You already have a valet vehicle out!', true)
    return
  end

  local playerPed = PlayerPedId()
  local coords = GetEntityCoords(playerPed)

  ESX.Game.SpawnVehicle(data.props.model, coords, GetEntityHeading(playerPed), function(vehicle)
    ESX.Game.SetVehicleProperties(vehicle, data.props)
    SetVehicleNumberPlateText(vehicle, data.plate)
    SetVehicleOnGroundProperly(vehicle)
    SetEntityAsMissionEntity(vehicle, true, true)
    TaskWarpPedIntoVehicle(playerPed, vehicle, -1)

    spawnedVehicle = vehicle
    spawnedPlate = data.plate

    SendNUIMessage({ action = 'closeUI', data = {} })
    if type(phoneNotification) == 'function' then
      phoneNotification(
        Locale and type(Locale.t) == 'function' and Locale.t('valet.title') or 'Valet',
        Locale and type(Locale.t) == 'function' and Locale.t('valet.vehicleDelivered') or 'Vehicle delivered!',
        'garages'
      )
    end
  end)
end)

RegisterNetEvent('valet:notify')
AddEventHandler('valet:notify', function(msg)
  notify(msg, msg and msg:find('~r~'))
end)
