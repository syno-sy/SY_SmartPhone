local DELIVERY_FEE = 120
local VAT = 2
local TOTAL_COST = DELIVERY_FEE + VAT

RegisterNetEvent('valet:getVehicles')
AddEventHandler('valet:getVehicles', function()
  local src = source
  if not Framework or not Framework.GetPlayerIdentifier then
    return
  end

  local identifier = Framework.GetPlayerIdentifier(src)
  if not identifier then
    return
  end

  local result = MySQL.query.await('SELECT * FROM owned_vehicles WHERE owner = ?', { identifier })
  if not result or #result == 0 then
    TriggerClientEvent('valet:showUI', src, {})
    return
  end

  local vehicles = {}
  for _, v in ipairs(result) do
    local vehicleProps = json.decode(v.vehicle)
    vehicles[#vehicles + 1] = {
      plate = v.plate,
      vehicle = vehicleProps,
      stored = v.stored,
    }
  end

  TriggerClientEvent('valet:showUI', src, vehicles)
end)

RegisterNetEvent('valet:requestVehicle')
AddEventHandler('valet:requestVehicle', function(plate)
  local src = source
  if not Framework or not Framework.GetPlayerObject or not Framework.GetPlayerIdentifier then
    return
  end
  if not plate or type(plate) ~= 'string' or plate == '' then
    return
  end

  local xPlayer = Framework.GetPlayerObject(src)
  local identifier = Framework.GetPlayerIdentifier(src)
  if not xPlayer or not identifier then
    return
  end

  local result = MySQL.query.await('SELECT * FROM owned_vehicles WHERE owner = ? AND plate = ? LIMIT 1', { identifier, plate })
  if not result or #result == 0 then
    TriggerClientEvent('valet:notify', src, '~r~Vehicle not found.')
    return
  end

  local v = result[1]
  if v.stored ~= 1 then
    TriggerClientEvent('valet:notify', src, '~r~That vehicle is not in the garage.')
    return
  end

  local vehicleProps = json.decode(v.vehicle)
  if not vehicleProps then
    TriggerClientEvent('valet:notify', src, '~r~Could not load vehicle data.')
    return
  end

  local bankBalance = xPlayer.getAccount and xPlayer.getAccount('bank') and xPlayer.getAccount('bank').money or 0
  if bankBalance < TOTAL_COST then
    TriggerClientEvent('valet:notify', src, '~r~Insufficient funds. Need $' .. TOTAL_COST .. ' in bank.')
    return
  end

  xPlayer.removeAccountMoney('bank', TOTAL_COST)

  MySQL.update.await('UPDATE owned_vehicles SET stored = 0 WHERE owner = ? AND plate = ?', { identifier, plate })

  TriggerClientEvent('valet:spawnVehicle', src, {
    plate = plate,
    props = vehicleProps,
  })

  TriggerClientEvent('valet:notify', src, '~g~$' .. TOTAL_COST .. ' deducted from bank.')
end)
