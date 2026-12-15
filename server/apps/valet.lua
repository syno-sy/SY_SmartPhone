local DELIVERY_FEE = Config.Valet.DeliveryFee
local VAT = math.floor(DELIVERY_FEE * Config.Valet.VAT + 0.5)
local TOTAL_COST = DELIVERY_FEE + VAT
-- The client picks the spawn point (a road node); it must be near the player.
local MAX_SPAWN_DISTANCE = 300.0

lib.callback.register('valet:getVehicles', function(src)
  local cars = {}
  for _, car in ipairs(PhoneGarage.list(src)) do
    cars[#cars + 1] = {
      plate = car.plate,
      model = car.props.model,
      inGarage = car.inGarage,
      impounded = car.impounded,
      garage = car.garage,
      engine = car.engine,
      body = car.body,
      fuel = car.fuel,
    }
  end
  return cars
end)

lib.callback.register('valet:playerName', function(src)
  return Framework and Framework.GetPlayerName and Framework.GetPlayerName(src, nil) or nil
end)

local function validSpawn(src, spawn)
  if type(spawn) ~= 'table' then return nil end
  local x, y, z, h = tonumber(spawn.x), tonumber(spawn.y), tonumber(spawn.z), tonumber(spawn.h)
  if not x or not y or not z then return nil end
  local coords = vector3(x, y, z)
  if #(coords - GetEntityCoords(GetPlayerPed(src))) > MAX_SPAWN_DISTANCE then return nil end
  return coords, h or 0.0
end

lib.callback.register('valet:requestVehicle', function(src, plate, spawn)
  if not Config.Valet.RequestVehicle or type(plate) ~= 'string' or not plate:find('%S') then
    return { ok = false }
  end
  if TooSoon(src, 'valetRequest', 3000) then return { ok = false } end

  local coords, heading = validSpawn(src, spawn)
  if not coords then return { ok = false, error = 'valet.tooFar' } end

  if (Framework.GetBankBalance(src) or 0) < TOTAL_COST then
    return { ok = false, error = 'valet.insufficientFunds' }
  end

  local props, err = PhoneGarage.take(src, plate)
  if not props then return { ok = false, error = err } end

  -- The car is out now; charge, or park it again.
  if (Framework.GetBankBalance(src) or 0) < TOTAL_COST or not Framework.RemoveBankMoney(src, TOTAL_COST, 'Valet delivery') then
    PhoneGarage.restore(src, plate)
    return { ok = false, error = 'valet.insufficientFunds' }
  end
  PhoneLog('valet', src, 'Delivery paid: ' .. plate)

  local result = { ok = true, plate = plate, props = props, x = coords.x, y = coords.y, z = coords.z, h = heading }
  if Config.Valet.ServerSideSpawn then
    result.netId, result.driverNetId = PhoneGarage.spawn(props, plate, coords, heading, Config.Valet.ValetDrive)
    if not result.netId then
      PhoneGarage.restore(src, plate)
      Framework.AddBankMoney(src, TOTAL_COST, 'Valet refund')
      return { ok = false, error = 'valet.requestFailed' }
    end
  end

  TriggerClientEvent('valet:notify', src, Locale.t('valet.paid', { amount = Config.Currency .. TOTAL_COST }))
  return result
end)
