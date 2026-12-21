-- In-game weather for the Weather app and widget. The region is Config.Weather.City or
-- Config.Weather.County, by where the player stands. Weather sync scripts that publish
-- GlobalState.weather (Renewed-Weathersync and others) also give the minutes to the next change.

local CONDITIONS = {
    [`EXTRASUNNY`] = 'clear',
    [`CLEAR`] = 'clear',
    [`NEUTRAL`] = 'clear',
    [`CLOUDS`] = 'clouds',
    [`OVERCAST`] = 'clouds',
    [`CLEARING`] = 'clouds',
    [`SMOG`] = 'haze',
    [`FOGGY`] = 'haze',
    [`HALLOWEEN`] = 'haze',
    [`RAIN`] = 'rain',
    [`RAIN_HALLOWEEN`] = 'rain',
    [`THUNDER`] = 'storm',
    [`SNOW`] = 'snow',
    [`SNOWLIGHT`] = 'snow',
    [`BLIZZARD`] = 'snow',
    [`XMAS`] = 'snow',
    [`SNOW_HALLOWEEN`] = 'snow',
}

local CITY_AREA = `city`

---@param hash integer
---@return string?
local function condition(hash)
    return hash and (CONDITIONS[hash] or CONDITIONS[hash & 0xffffffff] or CONDITIONS[hash - 0x100000000])
end

---@return table?
local function upcomingChange()
    local state = GlobalState.weather
    if type(state) ~= 'table' or type(state.time) ~= 'number' then
        return nil
    end
    if state.time <= 0 or state.time >= 100000 then
        return nil
    end
    local name = type(state.weather) == 'string' and GetHashKey(state.weather:upper()) or nil
    return { condition = name and condition(name), minutes = math.ceil(state.time) }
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
    local current, following, progress = GetWeatherTypeTransition()
    local ms = GetMillisecondsPerGameMinute()
    if current == following then
        progress = 0
    end
    local nextMinutes = upcoming and upcoming.condition and upcoming.minutes or nil
    return {
        progress = math.max(0, math.min(1, tonumber(progress) or 0)),
        condition = condition(current) or condition(GetPrevWeatherTypeHashName()) or 'unknown',
        nextCondition = upcoming and upcoming.condition or condition(following) or condition(
            GetNextWeatherTypeHashName()
        ),
        nextInMinutes = nextMinutes,
        nextGameMinutes = nextMinutes and ms > 0 and nextMinutes * 60000 / ms or nil,
        minute = GetClockMinutes(),
        wind = GetWindSpeed() * 3.6,
        rain = GetRainLevel(),
        hour = GetClockHours(),
        zone = GetPhoneZone(coords),
        region = ToCleanString(inCity and options.City or options.County),
    }
end
