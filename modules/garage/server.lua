-- Garage bridge for Valet (Config.Valet.GarageScript). 'auto' picks the first supported
-- garage script that is running; without one, the framework's own vehicle table is used.
-- Most providers use the framework vehicle table. Garages v2 provides its own vehicle exports.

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
local v2 = 'codem-garagesv2'
SYSTEMS[v2] = { column = 'state', parked = 1, out = 0, impoundValue = 2 }
SYSTEMS['codem-garage'] = { column = 'stored', parked = 1, out = 0 }
SYSTEMS.mGarage = SYSTEMS['codem-garage']
SYSTEMS.mgarage = SYSTEMS['codem-garage']
SYSTEMS['qbx_garages'] = { column = 'state', parked = 1, out = 0, impoundValue = 2 }
SYSTEMS.loaf_garage = {}
SYSTEMS['tgiann-realparking'] = {}
local DETECT_ORDER = {
    v2,
    'codem-garage',
    'mGarage',
    'mgarage',
    'loaf_garage',
    'tgiann-realparking',
    'qbx_garages',
    'jg-advancedgarages',
    'cd_garage',
    'qs-advancedgarages',
    'okokGarage',
    'op-garages',
    'qb-garages',
    'esx_garage',
}

-- The framework's own vehicle table, used when no garage script is found.
---@return table
local function frameworkTable()
    if Config.Framework == 'esx' then
        return {
            table = 'owned_vehicles',
            owner = 'owner',
            props = 'vehicle',
            column = 'stored',
            parked = 1,
            out = 0,
        }
    end
    return {
        table = 'player_vehicles',
        owner = 'citizenid',
        props = 'mods',
        column = 'state',
        parked = 1,
        out = 0,
        impoundValue = 2,
    }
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
            print(
                ('^3[SY_SmartPhone] Config.Valet.GarageScript "%s" is not supported; using the %s vehicle table.^0'):format(
                    wanted,
                    Config.Framework
                )
            )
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
        for key, value in pairs(SYSTEMS[name]) do
            system[key] = value
        end
        if SYSTEMS[name].column then
            system.impoundValue = SYSTEMS[name].impoundValue
        end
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
local function resetGarage(resource)
    if SYSTEMS[resource] then
        active = nil
    end
end
AddEventHandler('onResourceStart', resetGarage)
AddEventHandler('onResourceStop', resetGarage)

---@param system table
---@param row table
---@return boolean
local function isParked(system, row)
    if
        system.name == 'tgiann-realparking'
        and not exports['tgiann-realparking']:IsVehicleParkedAnyGarage(row.plate)
    then
        return false
    end
    local value = row[system.column]
    if system.parked == false then
        return value ~= nil and value ~= system.out
    end
    return tonumber(value) == system.parked or (value == true and system.parked == 1)
end

---@param system table
---@param row table
---@param outside integer?
---@return boolean
local function isImpounded(system, row, outside)
    if system.column == 'stored' and type(row.pound) == 'string' and row.pound ~= '' then
        return true
    end
    if system.name == 'esx_garage' then
        return not outside and not isParked(system, row)
    end
    if system.impound then
        return row[system.impound] == true or (tonumber(row[system.impound]) or 0) ~= 0
    end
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
        if DoesEntityExist(vehicle) then
            plates[plateKey(GetVehicleNumberPlateText(vehicle))] = vehicle
        end
    end
    return plates
end

---@param system table
---@param row table
---@return table?
local function decodeProps(system, row)
    if system.name == v2 then
        local props = type(row.props) == 'table' and row.props or {}
        props.model = props.model or row.model
        return props.model and props or nil
    end
    local ok, props = pcall(json.decode, row[system.props] or '')
    if not ok or type(props) ~= 'table' then
        return nil
    end
    props.model = props.model or tonumber(row.hash)
    if not props.model then
        return nil
    end
    return props
end

---@param value any
---@param scale number
---@return number?
local function percent(value, scale)
    value = tonumber(value)
    if not value then
        return nil
    end
    return math.max(0, math.min(100, math.floor(value / scale + 0.5)))
end

---@class SYPhoneGarage
PhoneGarage = {}

--- The garage in use: a resource name, or 'default' for the framework table.
---@return string
function PhoneGarage.name()
    return garage().name
end

--- The player's cars: { plate, props, inGarage, impounded, garage, engine, body, fuel, coords }.
---@param src integer Server player ID.
---@return table[]
function PhoneGarage.list(src)
    local identifier = Framework.GetCharacterId(src)
    if not identifier then
        return {}
    end

    local system = garage()
    local rows
    if system.name == v2 then
        rows = exports[v2]:GetPlayerVehicles(identifier) or {}
    else
        rows = MySQL.query.await(
            ('SELECT * FROM `%s` WHERE `%s` = ?'):format(system.table, system.owner),
            { identifier }
        ) or {}
    end
    local outside = spawnedPlates()
    local cars = {}
    for _, row in ipairs(rows) do
        local props = decodeProps(system, row)
        if props and row.plate then
            local spawned = outside[plateKey(row.plate)]
            local impounded = isImpounded(system, row, spawned)
            cars[#cars + 1] = {
                plate = row.plate,
                props = props,
                inGarage = not impounded and not spawned and isParked(system, row),
                impounded = impounded,
                garage = row.garageLabel
                    or row.garage_id
                    or row.parking
                    or (system.column ~= 'garage' and row.garage)
                    or nil,
                engine = system.name == v2 and percent(row.engine, 1)
                    or percent(props.engineHealth or row.engine, 10),
                body = system.name == v2 and percent(row.body, 1) or percent(props.bodyHealth or row.body, 10),
                fuel = percent(props.fuelLevel or props.fuel or row.fuel, 1),
                coords = spawned and GetEntityCoords(spawned) or nil,
            }
        end
    end
    return cars
end

local reserved = {}

--- Takes a parked car out of the garage. Gives its props, or nil and a locale key.
--- Only one request can win: the row changes only while the car is still parked.
---@param src integer Server player ID.
---@param plate string
---@return table? properties, string? error, SYGarageReservation? reservation
function PhoneGarage.take(src, plate)
    local identifier = Framework.GetCharacterId(src)
    if not identifier then
        return nil, 'valet.requestFailed'
    end

    local system = garage()
    if system.name == v2 then
        local row = exports[v2]:GetVehicle(plate)
        if not row or plateKey(row.plate) ~= plateKey(plate) then
            return nil, 'valet.notFound'
        end
        local access = row.citizenId == identifier
        for _, id in ipairs(row.shared or {}) do
            if id == identifier then
                access = true
            end
        end
        if not access then
            return nil, 'valet.notFound'
        end
        if isImpounded(system, row) then
            return nil, 'valet.impoundedError'
        end
        local key = plateKey(plate)
        if not isParked(system, row) or spawnedPlates()[key] or (reserved[key] or 0) > GetGameTimer() then
            return nil, 'valet.notInGarage'
        end
        local props = decodeProps(system, row)
        if not props then
            return nil, 'valet.noVehicleData'
        end
        reserved[key] = GetGameTimer() + 30000
        SetTimeout(31000, function()
            if (reserved[key] or 0) <= GetGameTimer() then
                reserved[key] = nil
            end
        end)
        return props, nil, { owner = identifier, parked = 1, system = system }
    end
    local row = MySQL.single.await(
        ('SELECT * FROM `%s` WHERE `%s` = ? AND plate = ? LIMIT 1'):format(system.table, system.owner),
        { identifier, plate }
    )
    if not row then
        return nil, 'valet.notFound'
    end
    local spawned = spawnedPlates()[plateKey(plate)]
    if isImpounded(system, row, spawned) then
        return nil, 'valet.impoundedError'
    end
    if not isParked(system, row) or spawned then
        return nil, 'valet.notInGarage'
    end

    local props = decodeProps(system, row)
    if not props then
        return nil, 'valet.noVehicleData'
    end

    local updated = MySQL.update.await(
        ('UPDATE `%s` SET `%s` = ? WHERE `%s` = ? AND plate = ? AND `%s` = ?'):format(
            system.table,
            system.column,
            system.owner,
            system.column
        ),
        { system.out, identifier, plate, row[system.column] }
    )
    if updated ~= 1 then
        return nil, 'valet.notInGarage'
    end
    return props, nil, { owner = identifier, parked = row[system.column], system = system }
end

-- Garages that keep parked state outside the vehicle table, or need a garage name to park.
local PARK_UNSUPPORTED = { [v2] = true, ['qs-advancedgarages'] = true, ['tgiann-realparking'] = true }

--- Parks a car that is out in the world: saves its damage and fuel, then removes it.
--- Gives true, or nil and a locale key.
---@param src integer Server player ID.
---@param plate string
---@return boolean? parked, string? error
function PhoneGarage.park(src, plate)
    local identifier = Framework.GetCharacterId(src)
    local system = garage()
    if not identifier then
        return nil, 'valet.requestFailed'
    end
    if PARK_UNSUPPORTED[system.name] then
        return nil, 'valet.returnUnsupported'
    end
    local row = MySQL.single.await(
        ('SELECT * FROM `%s` WHERE `%s` = ? AND plate = ? LIMIT 1'):format(system.table, system.owner),
        { identifier, plate }
    )
    if not row then
        return nil, 'valet.notFound'
    end
    local vehicle = spawnedPlates()[plateKey(plate)]
    if not vehicle then
        return nil, 'valet.couldNotLocate'
    end
    if isImpounded(system, row, vehicle) then
        return nil, 'valet.impoundedError'
    end
    for _, id in ipairs(GetPlayers()) do
        if GetVehiclePedIsIn(GetPlayerPed(id), false) == vehicle then
            return nil, 'valet.vehicleOccupied'
        end
    end

    -- Keep the damage it has now, so sending it back never repairs it.
    local props = decodeProps(system, row) or {}
    props.engineHealth = GetVehicleEngineHealth(vehicle)
    props.bodyHealth = GetVehicleBodyHealth(vehicle)
    props.fuelLevel = tonumber(Entity(vehicle).state.fuel) or props.fuelLevel
    local updated = MySQL.update.await(
        ('UPDATE `%s` SET `%s` = ?, `%s` = ? WHERE `%s` = ? AND plate = ?'):format(
            system.table,
            system.column,
            system.props,
            system.owner
        ),
        { system.parked, json.encode(props), identifier, plate }
    )
    if (updated or 0) < 1 then
        return nil, 'valet.requestFailed'
    end
    for _, ped in ipairs(GetAllPeds()) do
        if not IsPedAPlayer(ped) and GetVehiclePedIsIn(ped, false) == vehicle then
            DeleteEntity(ped)
        end
    end
    DeleteEntity(vehicle)
    return true
end

--- Parks a car again after a delivery failed.
---@param reservation SYGarageReservation Original garage state returned by take.
---@param plate string
function PhoneGarage.restore(reservation, plate)
    local system = reservation.system or garage()
    if system.name == v2 then
        reserved[plateKey(plate)] = nil
        return
    end
    MySQL.update.await(
        ('UPDATE `%s` SET `%s` = ? WHERE `%s` = ? AND plate = ? AND `%s` = ?'):format(
            system.table,
            system.column,
            system.owner,
            system.column
        ),
        { reservation.parked, reservation.owner, plate, system.out }
    )
end

---@param entity integer
---@return boolean
local function waitForEntity(entity)
    local deadline = GetGameTimer() + 5000
    while entity ~= 0 and not DoesEntityExist(entity) and GetGameTimer() < deadline do
        Wait(0)
    end
    return entity ~= 0 and DoesEntityExist(entity)
end

--- Spawns a networked car (and its valet driver) on the server. Gives their net ids.
---@param props table
---@param plate string
---@param coords vector3 World coordinates.
---@param heading number
---@param withDriver boolean
---@param bucket? integer
---@param recipient? integer
---@return integer? netId, integer? driverNetId
function PhoneGarage.spawn(props, plate, coords, heading, withDriver, bucket, recipient)
    local model = type(props.model) == 'string' and joaat(props.model) or props.model
    local vehicle = CreateVehicle(model, coords.x, coords.y, coords.z, heading or 0.0, true, true)
    if not waitForEntity(vehicle) then
        return nil
    end
    if bucket then
        SetEntityRoutingBucket(vehicle, bucket)
    end
    local netId = NetworkGetNetworkIdFromEntity(vehicle)
    if not netId or netId == 0 then
        DeleteEntity(vehicle)
        return nil
    end
    SetVehicleNumberPlateText(vehicle, plate)
    SetEntityIgnoreRequestControlFilter(vehicle, true)
    if SetEntityDistanceCullingRadius then
        SetEntityDistanceCullingRadius(vehicle, 2000.0)
    end

    local driver
    if withDriver then
        driver = CreatePedInsideVehicle(vehicle, 4, `s_m_y_xmech_01`, -1, true, true)
        if waitForEntity(driver) then
            if bucket then
                SetEntityRoutingBucket(driver, bucket)
            end
            SetEntityIgnoreRequestControlFilter(driver, true)
            if SetEntityDistanceCullingRadius then
                SetEntityDistanceCullingRadius(driver, 2000.0)
            end
        else
            driver = nil
        end
    end
    if recipient and GetResourceState('qbx_vehiclekeys') == 'started' then
        local ok = pcall(function()
            exports.qbx_vehiclekeys:GiveKeys(recipient, vehicle, true)
        end)
        if not ok then
            print('[Valet] qbx_vehiclekeys failed for ' .. plate)
        end
    end
    if garage().name == 'op-garages' then
        pcall(function()
            exports['op-garages']:setVehicleOutside(plate, netId)
        end)
    end
    return netId, driver and NetworkGetNetworkIdFromEntity(driver) or nil
end
