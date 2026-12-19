-- Garage bridge for Valet (Config.Valet.GarageScript). 'auto' picks the first supported
-- garage script that is running; without one, the framework's own vehicle table is used.
-- Every garage script keeps the player's cars in the framework table and only differs in
-- the column that says whether a car is parked, so each one is described by that column.

-- column: the "parked" column. parked/out: its value for a parked car and for a car out.
-- parked = false: any value but `out` means parked (qs-advancedgarages names the garage).
local SYSTEMS = {
    ['jg-advancedgarages'] = { column = 'in_garage', parked = 1, out = 0, impound = 'impound' },
    ['cd_garage'] = { column = 'in_garage', parked = 1, out = 0 },
    ['qs-advancedgarages'] = { column = 'garage', parked = false, out = 'out' },
    ['okokGarage'] = { column = 'state', parked = 1, out = 0 },
    ['op-garages'] = { column = 'state', parked = 0, out = 1 },
    ['qb-garages'] = { column = 'state', parked = 1, out = 0, impoundValue = 2 },
    ['esx_garage'] = { column = 'stored', parked = 1, out = 0 },
}
local DETECT_ORDER = { 'jg-advancedgarages', 'cd_garage', 'qs-advancedgarages', 'okokGarage', 'op-garages', 'qb-garages', 'esx_garage' }

-- The framework's own vehicle table, used when no garage script is found.
---@return table
local function frameworkTable()
    if Config.Framework == 'esx' then
        return { table = 'owned_vehicles', owner = 'owner', props = 'vehicle', column = 'stored', parked = 1, out = 0 }
    end
    return { table = 'player_vehicles', owner = 'citizenid', props = 'mods', column = 'state', parked = 1, out = 0, impoundValue = 2 }
end

local active

---@return table
local function detect()
    local wanted = ToCleanString(Config.Valet.GarageScript) or 'auto'
    local name
    if wanted ~= 'auto' then
        if SYSTEMS[wanted] then
            name = wanted
        elseif wanted ~= 'default' then
            print(('^3[SY_SmartPhone] Config.Valet.GarageScript "%s" is not supported; using the %s vehicle table.^0'):format(wanted, Config.Framework))
        end
    else
        for _, resource in ipairs(DETECT_ORDER) do
            if GetResourceState(resource) == 'started' then
                name = resource
                break
            end
        end
    end

    local system = frameworkTable()
    if name then
        for key, value in pairs(SYSTEMS[name]) do system[key] = value end
        system.impoundValue = SYSTEMS[name].impoundValue
    end
    system.name = name or 'default'
    return system
end

---@return table
local function garage()
    active = active or detect()
    return active
end

---@param resource string
AddEventHandler('onResourceStart', function(resource)
    if SYSTEMS[resource] then active = nil end
end)

---@param system table
---@param row table
---@return boolean
local function isParked(system, row)
    local value = row[system.column]
    if system.impound and (tonumber(row[system.impound]) or 0) ~= 0 then return false end
    if system.parked == false then return value ~= nil and value ~= system.out end
    return tonumber(value) == system.parked or (value == true and system.parked == 1)
end

---@param system table
---@param row table
---@return boolean
local function isImpounded(system, row)
    if system.impound then return (tonumber(row[system.impound]) or 0) ~= 0 end
    return system.impoundValue ~= nil and tonumber(row[system.column]) == system.impoundValue
end

---@param plate string
---@return string
local function plateKey(plate)
    return tostring(plate or ''):gsub('%s+', ''):upper()
end

--- Plates of every car in the world, so a car that is out never reads as parked.
---@return table<string,integer>
local function spawnedPlates()
    local plates = {}
    for _, vehicle in ipairs(GetAllVehicles()) do
        if DoesEntityExist(vehicle) then plates[plateKey(GetVehicleNumberPlateText(vehicle))] = vehicle end
    end
    return plates
end

---@param system table
---@param row table
---@return table?
local function decodeProps(system, row)
    local ok, props = pcall(json.decode, row[system.props] or '')
    if not ok or type(props) ~= 'table' then return nil end
    props.model = props.model or tonumber(row.hash)
    if not props.model then return nil end
    return props
end

---@param value any
---@param scale number
---@return number?
local function percent(value, scale)
    value = tonumber(value)
    if not value then return nil end
    return math.max(0, math.min(100, math.floor(value / scale + 0.5)))
end

---@class SYPhoneGarage
PhoneGarage = {}

--- The garage in use: a resource name, or 'default' for the framework table.
---@return string
function PhoneGarage.name()
    return garage().name
end

--- The player's cars: { plate, props, inGarage, impounded, garage, engine, body, fuel }.
---@param src integer Server player ID.
---@return table[]
function PhoneGarage.list(src)
    local identifier = Framework.GetCharacterId(src)
    if not identifier then return {} end

    local system = garage()
    local rows = MySQL.query.await(('SELECT * FROM `%s` WHERE `%s` = ?'):format(system.table, system.owner), { identifier }) or {}
    local outside = spawnedPlates()
    local cars = {}
    for _, row in ipairs(rows) do
        local props = decodeProps(system, row)
        if props and row.plate then
            cars[#cars + 1] = {
                plate = row.plate,
                props = props,
                inGarage = isParked(system, row) and not outside[plateKey(row.plate)],
                impounded = isImpounded(system, row),
                garage = row.garage_id or row.parking or (system.column ~= 'garage' and row.garage) or nil,
                engine = percent(props.engineHealth or row.engine, 10),
                body = percent(props.bodyHealth or row.body, 10),
                fuel = percent(props.fuelLevel or props.fuel or row.fuel, 1),
            }
        end
    end
    return cars
end

--- Takes a parked car out of the garage. Gives its props, or nil and a locale key.
--- Only one request can win: the row changes only while the car is still parked.
---@param src integer Server player ID.
---@param plate string
---@return table? properties, string? error, SYGarageReservation? reservation
function PhoneGarage.take(src, plate)
    local identifier = Framework.GetCharacterId(src)
    if not identifier then return nil, 'valet.requestFailed' end

    local system = garage()
    local row = MySQL.single.await(
        ('SELECT * FROM `%s` WHERE `%s` = ? AND plate = ? LIMIT 1'):format(system.table, system.owner),
        { identifier, plate }
    )
    if not row then return nil, 'valet.notFound' end
    if isImpounded(system, row) then return nil, 'valet.impoundedError' end
    if not isParked(system, row) or spawnedPlates()[plateKey(plate)] then return nil, 'valet.notInGarage' end

    local props = decodeProps(system, row)
    if not props then return nil, 'valet.noVehicleData' end

    local updated = MySQL.update.await(
        ('UPDATE `%s` SET `%s` = ? WHERE `%s` = ? AND plate = ? AND `%s` = ?'):format(system.table, system.column, system.owner, system.column),
        { system.out, identifier, plate, row[system.column] }
    )
    if updated ~= 1 then return nil, 'valet.notInGarage' end
    return props, nil, { owner = identifier, parked = row[system.column] }
end

--- Parks a car again after a delivery failed.
---@param reservation SYGarageReservation Original garage state returned by take.
---@param plate string
function PhoneGarage.restore(reservation, plate)
    local system = garage()
    MySQL.update.await(
        ('UPDATE `%s` SET `%s` = ? WHERE `%s` = ? AND plate = ? AND `%s` = ?'):format(system.table, system.column, system.owner, system.column),
        { reservation.parked, reservation.owner, plate, system.out }
    )
end

---@param entity integer
---@return boolean
local function waitForEntity(entity)
    local deadline = GetGameTimer() + 5000
    while entity ~= 0 and not DoesEntityExist(entity) and GetGameTimer() < deadline do Wait(0) end
    return entity ~= 0 and DoesEntityExist(entity)
end

--- Spawns a networked car (and its valet driver) on the server. Gives their net ids.
---@param props table
---@param plate string
---@param coords vector3 World coordinates.
---@param heading number
---@param withDriver boolean
---@return integer? netId, integer? driverNetId
function PhoneGarage.spawn(props, plate, coords, heading, withDriver)
    local model = type(props.model) == 'string' and joaat(props.model) or props.model
    local vehicle = CreateVehicle(model, coords.x, coords.y, coords.z, heading or 0.0, true, true)
    if not waitForEntity(vehicle) then return nil end
    SetVehicleNumberPlateText(vehicle, plate)
    SetEntityIgnoreRequestControlFilter(vehicle, true)
    if SetEntityDistanceCullingRadius then SetEntityDistanceCullingRadius(vehicle, 2000.0) end

    local driver
    if withDriver then
        driver = CreatePedInsideVehicle(vehicle, 4, `s_m_y_xmech_01`, -1, true, true)
        if waitForEntity(driver) then
            SetEntityIgnoreRequestControlFilter(driver, true)
            if SetEntityDistanceCullingRadius then SetEntityDistanceCullingRadius(driver, 2000.0) end
        else
            driver = nil
        end
    end
    return NetworkGetNetworkIdFromEntity(vehicle), driver and NetworkGetNetworkIdFromEntity(driver) or nil
end
