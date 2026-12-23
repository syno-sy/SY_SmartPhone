GarageClient = {}
local spawnedVehicle
---@type { plate: string, state: 'driving'|'arrived'|'failed'|'cancelled', distance: number?, eta: number?, cancelled: boolean? }?
local delivery
local DRIVE_SPEED = 17.0 -- m/s, also the speed the app's ETA assumes
local DRIVER_MODEL = `s_m_y_xmech_01`

---@param plate string
---@return string
local function plateKey(plate)
  return tostring(plate or ''):gsub('%s+', ''):upper()
end

---@param name string
---@return string?
local function label(name)
  local text = GetLabelText(name)
  return text ~= 'NULL' and text or name
end

---@param value any
---@param fallback any
---@return number?
local function percentOr(value, fallback)
  return type(value) == 'number' and value or fallback
end

---@param coords vector3?
---@return string?
local function streetAt(coords)
  if not coords then return nil end
  local street = GetStreetNameAtCoord(coords.x, coords.y, coords.z)
  local name = GetStreetNameFromHashKey(street)
  return name ~= '' and name or nil
end

---@param cars table[]
---@return table[]
function GarageClient.EnrichVehicles(cars)
  local uiVehicles = {}
  for i, car in ipairs(cars) do
    uiVehicles[#uiVehicles + 1] = {
      class = GetVehicleClassFromName(car.model),
      street = not car.inGarage and streetAt(car.coords) or nil,
      id = i,
      make = label(GetMakeNameFromVehicleModel(car.model)),
      model = label(GetDisplayNameFromVehicleModel(car.model)),
      plate = car.plate,
      state = 'San Andreas',
      city = car.garage or 'Los Santos',
      status = car.impounded and 'Impounded' or nil,
      inGarage = car.inGarage == true,
      bodyHealth = percentOr(car.body, 100),
      engineHealth = percentOr(car.engine, 100),
      fuel = percentOr(car.fuel, 100),
    }
  end
  return uiVehicles
end

---@param plate string
---@return integer?
function GarageClient.FindVehicleByPlate(plate)
  local searchPlate = plateKey(plate)
  for _, veh in ipairs(GetGamePool('CVehicle')) do
    if plateKey(GetVehicleNumberPlateText(veh)) == searchPlate then return veh end
  end
end

--- The delivery on its way, for the Valet app.
---@return table?
function GarageClient.Delivery()
  return delivery
end

---@param state 'driving'|'arrived'|'failed'|'cancelled'
---@param distance number?
local function sendDelivery(state, distance)
  if not delivery then return end
  delivery.state = state
  delivery.distance = distance and math.floor(distance + 0.5) or nil
  delivery.eta = distance and math.ceil(distance / DRIVE_SPEED) or nil
  SendNUIMessage({ action = 'valetDelivery', data = delivery })
  if state ~= 'driving' then delivery = nil end
end

--- Stops the valet driving; the server takes the car back to the garage.
---@param plate string
---@return boolean
function GarageClient.CancelDelivery(plate)
  if not delivery or delivery.plate ~= plate or delivery.state ~= 'driving' then return false end
  delivery.cancelled = true
  return true
end

---@return boolean
function GarageClient.HasDelivery()
  return spawnedVehicle ~= nil and DoesEntityExist(spawnedVehicle)
end

---@param point table|vector3
---@return boolean
local function clearSpawn(point)
  local radius = VALET_SPAWN.clearance
  return not IsAnyVehicleNearPoint(point.x, point.y, point.z, radius)
    and not IsAnyPedNearPoint(point.x, point.y, point.z, radius)
end

---@return table?
function GarageClient.FindSpawnLocation()
  local origin = GetEntityCoords(cache.ped)
  local driven = Config.Valet.ValetDrive
  local range = driven and VALET_SPAWN.driven or VALET_SPAWN.nearby
  local angle = math.random() * math.pi * 2
  local radius = driven and (range.min + range.max) / 2 or 0
  for i = 0, (driven and 11 or 0) do
    local direction = angle + i * math.pi / 6
    local x, y = origin.x + math.cos(direction) * radius, origin.y + math.sin(direction) * radius
    for nth = 1, (driven and 5 or 32) do
      local found, node, heading = GetNthClosestVehicleNodeWithHeading(x, y, origin.z, nth, 0, 0, 0)
      if not found then break end
      local distance = #(origin - node)
      if distance >= range.min and distance <= range.max and clearSpawn(node) then
        return { x = node.x, y = node.y, z = node.z, h = heading }
      end
    end
  end
  return nil
end

--- Request a valid vehicle model before spawning it.
---@param model integer|string
---@return integer|string|nil
local function loadModel(model)
  model = type(model) == 'string' and joaat(model) or model
  if not IsModelInCdimage(model) then return nil end
  return lib.requestModel(model, 10000) and model or nil
end

---@param entity integer
---@return boolean
local function takeControl(entity)
  local deadline = GetGameTimer() + 5000
  while not NetworkHasControlOfEntity(entity) and GetGameTimer() < deadline do
    NetworkRequestControlOfEntity(entity)
    Wait(100)
  end
  return NetworkHasControlOfEntity(entity)
end

---@param netId integer
---@return number?
local function fromNetId(netId)
  local deadline = GetGameTimer() + 10000
  while not NetworkDoesNetworkIdExist(netId) and GetGameTimer() < deadline do Wait(100) end
  return NetworkDoesNetworkIdExist(netId) and NetworkGetEntityFromNetworkId(netId) or nil
end

---@param vehicle integer
---@param fuel number|string|nil
local function setFuel(vehicle, fuel)
  fuel = tonumber(fuel)
  if not fuel then return end
  if GetResourceState('ox_fuel') == 'started' then
    Entity(vehicle).state:set('fuel', fuel + 0.0, true)
  elseif GetResourceState('LegacyFuel') == 'started' then
    exports.LegacyFuel:SetFuel(vehicle, fuel + 0.0)
  elseif GetResourceState('lc_fuel') == 'started' then
    exports.lc_fuel:SetFuel(vehicle, fuel + 0.0)
  end
  SetVehicleFuelLevel(vehicle, fuel + 0.0)
end

---@param vehicle integer
---@param plate string
local function giveKeys(vehicle, plate)
  if GetResourceState('qb-vehiclekeys') == 'started' then
    TriggerEvent('vehiclekeys:client:SetOwner', plate)
  elseif not Config.Valet.ServerSideSpawn and GetResourceState('qbx_vehiclekeys') == 'started' then
    TriggerServerEvent('qb-vehiclekeys:server:AcquireVehicleKeys', plate)
  elseif GetResourceState('wasabi_carlock') == 'started' then
    exports.wasabi_carlock:GiveKey(plate)
  end
  SetVehicleNeedsToBeHotwired(vehicle, false)
end

---@param data table
---@return number?
local function getVehicle(data)
  if data.netId then
    local vehicle = fromNetId(data.netId)
    return vehicle and takeControl(vehicle) and vehicle or nil
  end
  local model = loadModel(data.props.model)
  if not model then return nil end
  if not clearSpawn(data) then
    SetModelAsNoLongerNeeded(model)
    return nil
  end
  local vehicle = CreateVehicle(model, data.x, data.y, data.z, data.h or 0.0, true, false)
  SetModelAsNoLongerNeeded(model)
  return DoesEntityExist(vehicle) and vehicle or nil
end

---@param vehicle integer
---@param data table
---@return number?
local function getDriver(vehicle, data)
  if not Config.Valet.ValetDrive then return nil end
  local driver = data.driverNetId and fromNetId(data.driverNetId)
  if driver and takeControl(driver) then return driver end
  local model = loadModel(DRIVER_MODEL)
  if not model then return nil end
  driver = CreatePedInsideVehicle(vehicle, 4, model, -1, true, false)
  SetModelAsNoLongerNeeded(model)
  return DoesEntityExist(driver) and driver or nil
end

-- The valet drives on roads at city speed and stops short of the player.
local DRIVING_STYLE = 786603
local STOP_RANGE = 12.0
local ARRIVED = 15.0
local REPATH_MS = 8000
local GIVE_UP_MS = 180000

---@param driver integer
---@param vehicle integer
---@return boolean
local function driveToPlayer(driver, vehicle)
  SetBlockingOfNonTemporaryEvents(driver, true)
  SetPedKeepTask(driver, true)
  SetDriverAbility(driver, 1.0)
  SetDriverAggressiveness(driver, 0.0)

  local arrived = false
  local nextPath, nextUpdate, deadline = 0, 0, GetGameTimer() + GIVE_UP_MS
  while GetGameTimer() < deadline and DoesEntityExist(vehicle) and DoesEntityExist(driver) do
    if delivery and delivery.cancelled then return false end
    local target = GetEntityCoords(cache.ped)
    local carCoords = GetEntityCoords(vehicle)
    local distance = #(carCoords - target)
    if distance <= ARRIVED then
      arrived = true
      break
    end
    if GetGameTimer() >= nextUpdate then
      sendDelivery('driving', distance)
      nextUpdate = GetGameTimer() + 1000
    end
    if GetGameTimer() >= nextPath then
      local found, node = GetClosestVehicleNode(target.x, target.y, target.z, 1, 3.0, 0)
      if found then target = node end
      TaskVehicleDriveToCoordLongrange(driver, vehicle, target.x, target.y, target.z, DRIVE_SPEED, DRIVING_STYLE, STOP_RANGE)
      nextPath = GetGameTimer() + REPATH_MS
    end
    Wait(250)
  end

  if DoesEntityExist(vehicle) then
    SetVehicleEngineOn(vehicle, false, true, true)
    SetVehicleDoorsLocked(vehicle, 0)
  end
  if DoesEntityExist(driver) then
    if DoesEntityExist(vehicle) then TaskLeaveVehicle(driver, vehicle, 0) end
    Wait(3000)
    TaskWanderStandard(driver, 10.0, 10)
    SetPedAsNoLongerNeeded(driver)
  end
  return arrived
end

---@param data table
function GarageClient.SpawnAndDeliver(data)
  local vehicle = getVehicle(data)
  if not vehicle then
    lib.notify({ type = 'error', description = Locale.t('valet.requestFailed') })
    return
  end

  PhoneFramework.setVehicleProperties(vehicle, data.props)
  SetVehicleNumberPlateText(vehicle, data.plate)
  SetVehicleOnGroundProperly(vehicle)
  SetEntityAsMissionEntity(vehicle, true, true)
  SetVehicleDirtLevel(vehicle, 0.0)
  SetVehRadioStation(vehicle, 'OFF')
  setFuel(vehicle, data.props.fuelLevel or data.props.fuel)
  giveKeys(vehicle, data.plate)
  spawnedVehicle = vehicle

  local driver = getDriver(vehicle, data)
  delivery = { plate = data.plate, state = 'driving' }
  if not driver then
    sendDelivery('arrived')
    SetVehicleDoorsLocked(vehicle, 0)
    phoneNotification(Locale.t('valet.title'), Locale.t('valet.vehicleDelivered'), 'valet')
    return
  end

  SetVehicleEngineOn(vehicle, true, true, true)
  local blip = AddBlipForEntity(vehicle)
  SetBlipSprite(blip, 225)
  SetBlipColour(blip, 5)
  SetBlipRoute(blip, true)
  SetBlipRouteColour(blip, 5)
  BeginTextCommandSetBlipName('STRING')
  AddTextComponentSubstringPlayerName(Locale.t('valet.title') .. ' - ' .. data.plate)
  EndTextCommandSetBlipName(blip)

  local arrived = driveToPlayer(driver, vehicle)
  if DoesBlipExist(blip) then
    SetBlipRoute(blip, false)
    RemoveBlip(blip)
  end
  if delivery and delivery.cancelled then
    sendDelivery('cancelled')
    return
  end
  sendDelivery(arrived and 'arrived' or 'failed')
  phoneNotification(Locale.t('valet.title'), Locale.t(arrived and 'valet.vehicleDelivered' or 'valet.requestFailed'), 'valet')
end
