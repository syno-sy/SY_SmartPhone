-- Run in a separate Lua 5.4 process from the resource root.
dofile('shared/utils.lua')
local handlers, notices, events = {}, {}, {}
local data = { metadata = { hunger = 64, thirst = 50, stress = 35 } }
local function read()
    return data
end
exports = {
    es_extended = {
        getSharedObject = function()
            return { GetPlayerData = read }
        end,
    },
    qbx_core = { GetPlayerData = read },
    ['qb-core'] = {
        GetCoreObject = function()
            return { Functions = { GetPlayerData = read } }
        end,
    },
}
cache = { ped = 1 }
LocalPlayer = { state = {} }
function GetResourceState()
    return 'started'
end
function IsEntityDead()
    return false
end
function IsPedCuffed()
    return false
end
function AddEventHandler(name, handler)
    events[name] = handler
end
function RegisterNetEvent(name, handler)
    handlers[name] = handler
end
function SendNUIMessage(message)
    notices[message.action] = true
end
function SetTimeout(_, fn)
    fn()
end
for _, core in ipairs({ 'esx', 'qbox', 'qbcore' }) do
    Config = { Framework = core }
    handlers, notices, events = {}, {}, {}
    dofile('modules/Frameworks/client.lua')
    local loaded = false
    PhoneFramework.bindSession(function()
        loaded = true
    end, function()
        loaded = false
    end)
    local esx = core == 'esx'
    handlers[esx and 'esx:playerLoaded' or 'QBCore:Client:OnPlayerLoaded']()
    assert(loaded and PhoneFramework.canOpen())
    for _, flag in ipairs({ 'isdead', 'inlaststand', 'ishandcuffed' }) do
        data.metadata[flag] = true
        assert(not PhoneFramework.canOpen())
        data.metadata[flag] = nil
    end
    data.dead = true
    assert(not PhoneFramework.canOpen())
    data.dead = nil
    if esx then
        events['esx_status:onTick']({
            { name = 'hunger', percent = 75 },
            { name = 'thirst', percent = 50 },
            { name = 'stress', percent = 35 },
        })
    end
    local stats = {}
    PhoneFramework.measureVitals(function(key, value)
        stats[key] = value
    end)
    assert(stats.Hunger == (esx and 75 or 64) and stats.Thirst == 50 and stats.Stress == 35)
    local bank = handlers[esx and 'esx:setAccountMoney' or 'QBCore:Client:OnMoneyChange']
    bank('cash')
    assert(not notices['bank:refresh'])
    bank(esx and { name = 'bank' } or 'bank')
    handlers[esx and 'esx:setJob' or 'QBCore:Client:OnJobUpdate']()
    assert(notices['bank:refresh'] and notices['job:refresh'])
    handlers[esx and 'esx:onPlayerLogout' or core == 'qbox' and 'qbx_core:client:playerLoggedOut' or 'QBCore:Client:OnPlayerUnload']()
    assert(not loaded)
    print(core .. ' lifecycle, phone restrictions, health and refresh checks passed')
end

local file = assert(io.open('modules/weather/client.lua'))
local hashes = { CLEAR = 1, RAIN = 2, THUNDER = 3, city = 4 }
local nextHash = 5
local source = file:read('*a'):gsub('`([%w_]+)`', function(key)
    if not hashes[key] then
        hashes[key] = nextHash
        nextHash = nextHash + 1
    end
    return tostring(hashes[key])
end)
file:close()
assert(load(source))()
Config.Weather = { City = 'City', County = 'County' }
GlobalState = {}
function GetEntityCoords()
    return { x = 0, y = 0, z = 0 }
end
function GetHashOfMapAreaAtCoords()
    return hashes.city
end
function GetWeatherTypeTransition()
    return hashes.CLEAR, hashes.RAIN, 0.5
end
function GetMillisecondsPerGameMinute()
    return 2000
end
function GetClockMinutes()
    return 50
end
function GetClockHours()
    return 23
end
function GetWindSpeed()
    return 10
end
function GetRainLevel()
    return 0
end
function GetPhoneZone()
    return 'Downtown'
end
function GetHashKey(key)
    return hashes[key]
end
local weather = PhoneWeather.read(1)
assert(
    weather.condition == 'clear'
        and weather.nextCondition == 'rain'
        and weather.progress == 0.5
        and weather.wind == 36
)
GlobalState.weather = { weather = 'thunder', time = 2 }
weather = PhoneWeather.read(1)
assert(weather.nextCondition == 'storm' and weather.nextInMinutes == 2 and weather.nextGameMinutes == 60)
print('Weather transition and synced forecast checks passed')
