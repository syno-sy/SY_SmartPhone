local DELIVERY_FEE = Config.Valet.DeliveryFee
local VAT = math.floor(DELIVERY_FEE * Config.Valet.VAT + 0.5)
local TOTAL_COST = DELIVERY_FEE + VAT

RegisterNetEvent('valet:getVehicles')
AddEventHandler('valet:getVehicles', function()
  local src = source
  if Config.Framework ~= 'esx' then return end

  if not Framework or not Framework.GetPlayerIdentifier then
    return
  end

  local identifier = Framework.GetPlayerIdentifier(src)
  if not identifier then
    return
  end

  local result = MySQL.query.await('SELECT plate, vehicle, stored FROM owned_vehicles WHERE owner = ?', { identifier })
  if Framework.GetPlayerIdentifier(src) ~= identifier then return end

  if not result or #result == 0 then
    TriggerClientEvent('valet:showUI', src, {})
    return
  end

  local vehicles = {}
  for _, v in ipairs(result) do
    local decoded, props = pcall(json.decode, v.vehicle)
    if decoded and type(props) == 'table' and props.model then
      vehicles[#vehicles + 1] = { plate = v.plate, vehicle = props, stored = v.stored }
    end
  end

  TriggerClientEvent('valet:showUI', src, vehicles)
end)

lib.callback.register('valet:requestVehicle', function(src, plate)
  if not Config.Valet.RequestVehicle or Config.Framework ~= 'esx' or type(plate) ~= 'string' or not plate:find('%S') then
    return { ok = false }
  end

  if not Framework or not Framework.GetPlayerObject or not Framework.GetPlayerIdentifier then
    return { ok = false }
  end

  local xPlayer = Framework.GetPlayerObject(src)
  local identifier = Framework.GetPlayerIdentifier(src)
  if not xPlayer or not identifier or not xPlayer.getAccount or not xPlayer.removeAccountMoney then
    return { ok = false }
  end

  local vehicle = MySQL.single.await(
    'SELECT vehicle, stored FROM owned_vehicles WHERE owner = ? AND plate = ? LIMIT 1',
    { identifier, plate }
  )
  if not vehicle then
    return { ok = false, error = 'Vehicle not found.' }
  end

  if vehicle.stored ~= 1 then
    return { ok = false, error = 'That vehicle is not in the garage.' }
  end

  local decoded, vehicleProps = pcall(json.decode, vehicle.vehicle)
  if not decoded or type(vehicleProps) ~= 'table' or not vehicleProps.model then
    return { ok = false, error = 'Could not load vehicle data.' }
  end

  local bank = xPlayer.getAccount('bank')
  local insufficientFunds = 'Insufficient funds. Need $' .. TOTAL_COST .. ' in bank.'
  if not bank or (tonumber(bank.money) or 0) < TOTAL_COST then
    return { ok = false, error = insufficientFunds }
  end

  local updated = MySQL.update.await(
    'UPDATE owned_vehicles SET stored = 0 WHERE owner = ? AND plate = ? AND stored = 1 LIMIT 1',
    { identifier, plate }
  )
  if updated ~= 1 then
    return { ok = false, error = 'That vehicle is no longer in the garage.' }
  end

  local currentPlayer = Framework.GetPlayerObject(src)
  local currentBank = currentPlayer == xPlayer and currentPlayer.getAccount('bank')
  if not currentBank or (tonumber(currentBank.money) or 0) < TOTAL_COST then
    MySQL.update.await(
      'UPDATE owned_vehicles SET stored = 1 WHERE owner = ? AND plate = ? AND stored = 0 LIMIT 1',
      { identifier, plate }
    )
    return { ok = false, error = insufficientFunds }
  end

  xPlayer.removeAccountMoney('bank', TOTAL_COST)
  PhoneLog('valet', src, 'Delivery paid')

  TriggerClientEvent('valet:spawnVehicle', src, {
    plate = plate,
    props = vehicleProps,
  })

  TriggerClientEvent('valet:notify', src, '~g~$' .. TOTAL_COST .. ' deducted from bank.')
  return { ok = true }
end)
