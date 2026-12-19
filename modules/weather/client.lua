-- In-game weather for the Weather app and widget. The region is Config.Weather.City or
-- Config.Weather.County, by where the player stands. Weather sync scripts that publish
-- GlobalState.weather (Renewed-Weathersync and others) also give the minutes to the next change.

local CONDITIONS = {
    [`EXTRASUNNY`] = 'clear', [`CLEAR`] = 'clear', [`NEUTRAL`] = 'clear',
    [`CLOUDS`] = 'clouds', [`OVERCAST`] = 'clouds', [`CLEARING`] = 'clouds',
    [`SMOG`] = 'haze', [`FOGGY`] = 'haze', [`HALLOWEEN`] = 'haze',
    [`RAIN`] = 'rain', [`RAIN_HALLOWEEN`] = 'rain', [`THUNDER`] = 'storm',
    [`SNOW`] = 'snow', [`SNOWLIGHT`] = 'snow', [`BLIZZARD`] = 'snow', [`XMAS`] = 'snow',
    [`SNOW_HALLOWEEN`] = 'snow',
}

local CITY_AREA = `city`

---@return table?
local function upcomingChange()
    local state = GlobalState.weather
    if type(state) ~= 'table' or type(state.time) ~= 'number' then return nil end
    if state.time <= 0 or state.time >= 100000 then return nil end
    local name = type(state.weather) == 'string' and GetHashKey(state.weather:upper()) or nil
    return { condition = name and CONDITIONS[name], minutes = math.ceil(state.time) }
end

---@class SYPhoneWeather
PhoneWeather = {}

--- Build the current location and weather snapshot for the phone.
---@param ped integer
---@return table
function PhoneWeather.read(ped)
    local coords = GetEntityCoords(ped)
    local options = Config.Weather
    local inCity = GetHashOfMapAreaAtCoords(coords.x, coords.y, coords.z) == CITY_AREA
    local upcoming = upcomingChange()
    return {
        condition = CONDITIONS[GetPrevWeatherTypeHashName()] or 'unknown',
        nextCondition = upcoming and upcoming.condition or CONDITIONS[GetNextWeatherTypeHashName()],
        nextInMinutes = upcoming and upcoming.minutes or nil,
        wind = GetWindSpeed() * 3.6,
        rain = GetRainLevel(),
        hour = GetClockHours(),
        zone = GetPhoneZone(coords),
        region = ToCleanString(inCity and options.City or options.County),
    }
end
