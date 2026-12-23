local DELIVERY_FEE = Config.Valet.DeliveryFee
local VAT = math.floor(DELIVERY_FEE * Config.Valet.VAT + 0.5)
local TOTAL_COST = DELIVERY_FEE + VAT
local RETURN_FEE = tonumber(Config.Valet.ReturnFee) or 0
local RETURN_TOTAL = RETURN_FEE + math.floor(RETURN_FEE * Config.Valet.VAT + 0.5)
-- A delivery can be called off while the valet is still driving (the client gives up after 3 minutes).
local DELIVERY_MS = 180000
---@type table<integer, { plate: string, ends: integer }>
local deliveries = {}
---@param coords vector3
---@param bucket integer
---@param entities integer[]
---@return boolean
local function occupied(coords, bucket, entities)
  for _, entity in ipairs(entities) do
    if DoesEntityExist(entity) and GetEntityRoutingBucket(entity) == bucket
      and #(GetEntityCoords(entity) - coords) <= VALET_SPAWN.clearance then
      return true
    end
  end
  return false
end

---@param src integer
---@return table[]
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
      coords = car.coords,
    }
  end
  return cars
end)

---@param src integer
---@return string?
lib.callback.register('valet:playerName', function(src)
  return Framework and Framework.GetPlayerName and Framework.GetPlayerName(src, nil) or nil
end)

--- Validate the requested delivery point against the player position.
---@param src integer Server player ID.
---@param spawn table
---@return vector3? coords, number? heading
local function validSpawn(src, spawn)
  if type(spawn) ~= 'table' then return nil end
  local x, y, z, h = tonumber(spawn.x), tonumber(spawn.y), tonumber(spawn.z), tonumber(spawn.h)
  if not x or not y or not z or not (math.abs(x)<100000 and math.abs(y)<100000 and math.abs(z)<100000 and math.abs(h or 0)<=360) then return nil end
  local coords = vector3(x, y, z)
  local range = Config.Valet.ValetDrive and VALET_SPAWN.driven or VALET_SPAWN.nearby
  local distance = #(coords - GetEntityCoords(GetPlayerPed(src)))
  if distance < range.min or distance > range.max then return nil end
  return coords, h or 0.0
end

---@param src integer
---@param plate string
---@param spawn table
---@return table
lib.callback.register('valet:requestVehicle', function(src, plate, spawn)
  if not Config.Valet.RequestVehicle or type(plate) ~= 'string' or not plate:find('%S') then
    return { ok = false }
  end
  if TooSoon(src, 'valetRequest', 3000) then return { ok = false } end

  local coords, heading = validSpawn(src, spawn)
  if not coords or not heading then return { ok = false, error = 'valet.tooFar' } end

  if (Framework.GetBankBalance(src) or 0) < TOTAL_COST then
    return { ok = false, error = 'valet.insufficientFunds' }
  end

  local props, err, reservation = PhoneGarage.take(src, plate)
  if not props or not reservation then return { ok = false, error = err } end

  -- The car is out now; charge, or park it again.
  if Framework.GetCharacterId(src) ~= reservation.owner then
    PhoneGarage.restore(reservation, plate)
    return { ok = false, error = 'valet.requestFailed' }
  end
  local bucket = GetPlayerRoutingBucket(src)
  if not validSpawn(src, spawn) or occupied(coords, bucket, GetAllVehicles()) or occupied(coords, bucket, GetAllPeds()) then
    PhoneGarage.restore(reservation, plate)
    return { ok = false, error = 'valet.tooFar' }
  end
  if (Framework.GetBankBalance(src) or 0) < TOTAL_COST or not Framework.RemoveBankMoney(src, TOTAL_COST, 'Valet delivery') then
    PhoneGarage.restore(reservation, plate)
    return { ok = false, error = 'valet.insufficientFunds' }
  end
  PhoneLog('valet', src, 'Delivery paid: ' .. plate)

  local result = { ok = true, plate = plate, props = props, x = coords.x, y = coords.y, z = coords.z, h = heading }
  if Config.Valet.ServerSideSpawn then
    result.netId, result.driverNetId = PhoneGarage.spawn(props, plate, coords, heading, Config.Valet.ValetDrive, bucket, src)
    if not result.netId then
      PhoneGarage.restore(reservation, plate)
      Framework.RefundBank(src, reservation.owner, TOTAL_COST, 'Valet refund')
      return { ok = false, error = 'valet.requestFailed' }
    end
  end

  deliveries[src] = { plate = plate, ends = GetGameTimer() + DELIVERY_MS }
  TriggerClientEvent('valet:notify', src, Locale.t('valet.paid', { amount = Config.Currency .. TOTAL_COST }))
  return result
end)

--- Sends a car that is out back to the garage, for Config.Valet.ReturnFee.
---@param src integer
---@param plate string
---@return table
lib.callback.register('valet:returnVehicle', function(src, plate)
  if type(plate) ~= 'string' or not plate:find('%S') or TooSoon(src, 'valetReturn', 3000) then
    return { ok = false }
  end
  local owner = Framework.GetCharacterId(src)
  if not owner then return { ok = false } end
  if RETURN_TOTAL > 0 and not Framework.RemoveBankMoney(src, RETURN_TOTAL, 'Valet return') then
    return { ok = false, error = 'valet.insufficientFunds' }
  end
  local parked, err = PhoneGarage.park(src, plate)
  if not parked then
    if RETURN_TOTAL > 0 then Framework.RefundBank(src, owner, RETURN_TOTAL, 'Valet refund') end
    return { ok = false, error = err }
  end
  PhoneLog('valet', src, 'Sent back to the garage: ' .. plate)
  return { ok = true }
end)

--- Calls off the player's delivery that is still on its way: the car goes back to the garage.
--- The delivery fee is not refunded.
---@param src integer
---@param plate string
---@return table
lib.callback.register('valet:cancelDelivery', function(src, plate)
  local delivery = deliveries[src]
  if not delivery or delivery.plate ~= plate or delivery.ends < GetGameTimer() then
    return { ok = false }
  end
  deliveries[src] = nil
  local parked, err = PhoneGarage.park(src, plate)
  return { ok = parked == true, error = err }
end)

AddEventHandler('playerDropped', function()
  deliveries[source] = nil
end)
