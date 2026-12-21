GarageClient = {}
local spawnedVehicle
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

---@param cars table[]
---@return table[]
function GarageClient.EnrichVehicles(cars)
  local uiVehicles = {}
  for i, car in ipairs(cars) do
    uiVehicles[#uiVehicles + 1] = {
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

---@return boolean
function GarageClient.HasDelivery()
  return spawnedVehicle ~= nil and DoesEntityExist(spawnedVehicle)
end

-- Where the car appears: a road node out of sight when a valet drives it over, else next to the player.
---@return table
function GarageClient.FindSpawnLocation()
  local ped = cache.ped
  local coords = GetEntityCoords(ped)
  if not Config.Valet.ValetDrive then
    return { x = coords.x, y = coords.y, z = coords.z, h = GetEntityHeading(ped) }
  end
  local minDistance = math.random(75, 150)
  for nth = 1, 60 do
    local found, position, heading = GetNthClosestVehicleNodeWithHeading(coords.x, coords.y, coords.z, nth, 0, 0, 0)
    if not found then break end
    if #(coords - position) >= minDistance then
      return { x = position.x, y = position.y, z = position.z, h = heading }
    end
  end
  return { x = coords.x, y = coords.y, z = coords.z, h = GetEntityHeading(ped) }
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
local DRIVE_SPEED = 17.0
local STOP_RANGE = 12.0
local ARRIVED = 15.0
local REPATH_MS = 8000
local GIVE_UP_MS = 180000

---@param driver integer
---@param vehicle integer
---@param blip integer
local function driveToPlayer(driver, vehicle, blip)
  SetBlockingOfNonTemporaryEvents(driver, true)
  SetPedKeepTask(driver, true)
  SetDriverAbility(driver, 1.0)
  SetDriverAggressiveness(driver, 0.0)

  local nextPath, deadline = 0, GetGameTimer() + GIVE_UP_MS
  while GetGameTimer() < deadline and DoesEntityExist(vehicle) and DoesEntityExist(driver) do
    local target = GetEntityCoords(cache.ped)
    local carCoords = GetEntityCoords(vehicle)
    SetBlipCoords(blip, carCoords.x, carCoords.y, carCoords.z)
    if #(carCoords - target) <= ARRIVED then break end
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
    TaskLeaveVehicle(driver, vehicle, 0)
    Wait(3000)
    TaskWanderStandard(driver, 10.0, 10)
    SetPedAsNoLongerNeeded(driver)
  end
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
  if not driver then
    TaskWarpPedIntoVehicle(cache.ped, vehicle, -1)
    phoneNotification(Locale.t('valet.title'), Locale.t('valet.vehicleDelivered'), 'valet')
    return
  end

  SetVehicleEngineOn(vehicle, true, true, true)
  local blip = AddBlipForEntity(vehicle)
  SetBlipSprite(blip, 225)
  SetBlipColour(blip, 5)
  BeginTextCommandSetBlipName('STRING')
  AddTextComponentSubstringPlayerName(Locale.t('valet.title') .. ' - ' .. data.plate)
  EndTextCommandSetBlipName(blip)

  driveToPlayer(driver, vehicle, blip)
  if DoesBlipExist(blip) then RemoveBlip(blip) end
  phoneNotification(Locale.t('valet.title'), Locale.t('valet.vehicleDelivered'), 'valet')
end
