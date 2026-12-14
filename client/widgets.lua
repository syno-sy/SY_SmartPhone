local gta = GetGameName() == 'gta5'
local lastStation

local conditions = {
    [`EXTRASUNNY`] = 'clear', [`CLEAR`] = 'clear', [`NEUTRAL`] = 'clear',
    [`CLOUDS`] = 'clouds', [`OVERCAST`] = 'clouds', [`CLEARING`] = 'clouds',
    [`SMOG`] = 'haze', [`FOGGY`] = 'haze', [`HALLOWEEN`] = 'haze',
    [`RAIN`] = 'rain', [`THUNDER`] = 'storm',
    [`SNOW`] = 'snow', [`SNOWLIGHT`] = 'snow', [`BLIZZARD`] = 'snow', [`XMAS`] = 'snow',
}

local function stationName(value)
    local name = ToStrictString(value)
    if name and name ~= 'OFF' and name ~= 'RADIO_OFF' then return name end
end

local function radioState(vehicle)
    local station = vehicle and stationName(GetPlayerRadioStationName())
    local label = station and GetLabelText(station)
    return {
        inVehicle = vehicle ~= nil and vehicle ~= false,
        canTune = vehicle and GetPedInVehicleSeat(vehicle, -1) == cache.ped or false,
        station = station and (label and label ~= 'NULL' and label ~= '' and label or station) or nil,
    }
end

RegisterNUICallback('widgets:read', function(data, cb)
    local result = {}
    if gta and type(data) == 'table' then
        if data.weather == true and cache.ped then
            result.weather = {
                condition = conditions[GetPrevWeatherTypeHashName()] or 'unknown',
                nextCondition = conditions[GetNextWeatherTypeHashName()],
                wind = GetWindSpeed() * 3.6,
                rain = GetRainLevel(),
                hour = GetClockHours(),
                zone = GetPhoneZone(GetEntityCoords(cache.ped)),
            }
        end
        if data.music == true then result.radio = radioState(cache.vehicle) end
    end
    cb(result)
end)

RegisterNUICallback('widgets:radio', function(data, cb)
    local vehicle = gta and cache.vehicle
    if not vehicle or GetPedInVehicleSeat(vehicle, -1) ~= cache.ped or type(data) ~= 'table' then
        cb({ ok = false })
        return
    end

    local action = data.action
    if action ~= 'toggle' and action ~= 'next' and action ~= 'previous' then
        cb({ ok = false })
        return
    end

    local current = stationName(GetPlayerRadioStationName())
    if action == 'toggle' and current then
        lastStation = current
        SetVehRadioStation(vehicle, 'OFF')
        cb({ ok = true })
        return
    end

    local count = GetNumUnlockedRadioStations()
    local index = current and GetPlayerRadioStationIndex() or nil
    local direction = action == 'previous' and -1 or 1
    local start = index and index < count and index or (direction == 1 and -1 or 0)
    if action == 'toggle' and lastStation then
        SetVehRadioStation(vehicle, lastStation)
        cb({ ok = true })
        return
    end

    for offset = 1, count do
        local station = stationName(GetRadioStationName((start + direction * offset) % count))
        if station then
            SetVehRadioStation(vehicle, station)
            cb({ ok = true })
            return
        end
    end
    cb({ ok = false })
end)
