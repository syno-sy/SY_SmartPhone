local spawnedVehicle

local function getESX()
  if Config.Framework ~= 'esx' or GetResourceState('es_extended') ~= 'started' then return end

  return exports['es_extended']:getSharedObject()
end

local function notify(message, isError)
  lib.notify({ type = isError and 'error' or 'success', description = message })
end

RegisterNUICallback('getVehicles', function(_, cb)
  if not getESX() then
    SendNUIMessage({ action = 'setVehicles', data = {} })
    cb({ ok = false })
    return
  end

  TriggerServerEvent('valet:getVehicles')
  cb({ ok = true })
end)

RegisterNUICallback('getPlayerName', function(_, cb)
  local name = 'Bank Account'
  local ESX = getESX()
  local xPlayer = ESX and ESX.GetPlayerData()
  if xPlayer and xPlayer.firstName and xPlayer.lastName then
    name = xPlayer.firstName .. ' ' .. xPlayer.lastName
  elseif xPlayer and xPlayer.name then
    name = xPlayer.name
  end
  cb({ name = name })
end)

RegisterNUICallback('requestVehicle', function(data, cb)
  if not getESX() then
    cb({ ok = false })
    return
  end

  if spawnedVehicle and DoesEntityExist(spawnedVehicle) then
    cb({ ok = false, error = 'valet.alreadyHaveVehicle' })
    return
  end

  local plate = type(data) == 'table' and data.plate or nil
  local ok, result = pcall(lib.callback.await, 'valet:requestVehicle', false, plate)
  cb(ok and type(result) == 'table' and result or { ok = false })
end)

RegisterNUICallback('trackVehicle', function(data, cb)
  local plate = type(data) == 'table' and data.plate or nil
  if type(plate) ~= 'string' or not plate:find('%S') then
    cb({ ok = false, found = false })
    return
  end

  local searchPlate = plate:gsub('%s+', ''):upper()
  for _, veh in ipairs(GetGamePool('CVehicle')) do
    local vehPlate = GetVehicleNumberPlateText(veh):gsub('%s+', ''):upper()
    if vehPlate == searchPlate then
      local coords = GetEntityCoords(veh)
      SetNewWaypoint(coords.x, coords.y)
      notify(Locale.t('valet.waypointSet'), false)
      cb({ ok = true, found = true })
      return
    end
  end

  notify(Locale.t('valet.couldNotLocate'), true)
  cb({ ok = true, found = false })
end)

RegisterNetEvent('valet:showUI')
AddEventHandler('valet:showUI', function(vehicles)
  if type(vehicles) ~= 'table' then
    SendNUIMessage({ action = 'setVehicles', data = {} })
    return
  end

  local uiVehicles = {}
  for i, v in ipairs(vehicles) do
    local props = type(v) == 'table' and v.vehicle
    if type(props) == 'table' and props.model then
      uiVehicles[#uiVehicles + 1] = {
        id = i,
        make = GetMakeNameFromVehicleModel(props.model),
        model = GetDisplayNameFromVehicleModel(props.model),
        plate = v.plate,
        state = 'San Andreas',
        city = 'Los Santos',
        inGarage = v.stored == 1,
        bodyHealth = math.floor((props.bodyHealth or 1000) / 10),
        engineHealth = math.floor((props.engineHealth or 1000) / 10),
        fuel = math.floor(props.fuelLevel or 100),
      }
    end
  end

  SendNUIMessage({ action = 'setVehicles', data = uiVehicles })
end)

RegisterNetEvent('valet:spawnVehicle')
AddEventHandler('valet:spawnVehicle', function(data)
  local ESX = getESX()
  if not ESX then return end

  if spawnedVehicle and DoesEntityExist(spawnedVehicle) then
    notify(Locale.t('valet.alreadyHaveVehicle'), true)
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

    SendNUIMessage({ action = 'closeUI', data = {} })
    phoneNotification(Locale.t('valet.title'), Locale.t('valet.vehicleDelivered'), 'garages')
  end)
end)

RegisterNetEvent('valet:notify')
AddEventHandler('valet:notify', function(msg)
  if type(msg) ~= 'string' then return end

  notify(msg:gsub('~%w~', ''), msg:find('~r~', 1, true))
end)
