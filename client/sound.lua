-- Phone sounds, played by the NUI page (web/sounds/<name>.mp3, or .wav where shared/sounds.lua says so).
-- Built in so the phone does not need InteractSound. Differences:
--   * a looping sound (ringtone, dial tone) is started once and stopped once,
--     instead of being re-sent every few seconds;
--   * the server sends a nearby sound only to players in range, not to everyone;
--   * nearby volume follows the distance to the phone while it plays;
--   * only names listed in shared/sounds.lua can be played.

---@class SYPhoneSound
PhoneSound = {}

local clampVolume = ClampVolume

---@return number
local function maxLoopMs()
    local seconds = tonumber(Config.Notifications.RingtoneTtl) or 60
    return math.max(5, seconds) * 1000
end

-- Silent mode (Quick Controls) turns rings and alerts into the vibration.
local SILENCED = { phone_ringtone = true, phone_notification = true }
---@param name string
---@return string
local function audible(name)
    local quick = LocalPlayer.state.phoneQuick
    if SILENCED[name] and type(quick) == 'table' and quick.silentMode then return 'phone_vibration' end
    return name
end

-- url: another player's custom ringtone (Config.CustomMp3). remote: how a nearby phone sounds.
---@param id string
---@param name string
---@param volume? number
---@param loop? boolean
---@param url? string
---@param remote? table
---@return boolean
local function play(id, name, volume, loop, url, remote)
    if type(id) ~= 'string' or not PhoneSounds[name] then return false end
    SendNUIMessage({
        action = 'sound:play',
        data = {
            id = id, file = name, ext = PhoneSounds[name] == 'wav' and 'wav' or nil,
            volume = clampVolume(volume), loop = loop == true, maxMs = maxLoopMs(),
            url = Config.CustomMp3 and type(url) == 'string' and url:find('^https://') and url or nil,
            remote = remote,
        }
    })
    return true
end

--- Plays a sound for this player only. A new sound with the same id replaces the old one.
---@param id string
---@param name string
---@param volume? number
---@param loop? boolean
---@return boolean
function PhoneSound.Play(id, name, volume, loop)
    return play(id, audible(name), volume, loop)
end

---@param id string
function PhoneSound.Stop(id)
    if type(id) ~= 'string' then return end
    SendNUIMessage({ action = 'sound:stop', data = { id = id } })
end

---@param id string
---@param volume number
---@param remote? table
local function setVolume(id, volume, remote)
    SendNUIMessage({ action = 'sound:volume', data = { id = id, volume = clampVolume(volume), remote = remote } })
end

--- Plays a sound here and for players near this one.
---@param id string
---@param name string
---@param volume? number
---@param loop? boolean
---@return boolean
function PhoneSound.PlayNearby(id, name, volume, loop)
    name = audible(name)
    if not PhoneSound.Play(id, name, volume, loop) then return false end
    TriggerServerEvent('SY_SmartPhone:server:sound:nearby', id, name, clampVolume(volume), loop == true)
    return true
end

--- Stop the sound on this phone and on nearby clients.
---@param id string
function PhoneSound.StopNearby(id)
    PhoneSound.Stop(id)
    TriggerServerEvent('SY_SmartPhone:server:sound:stopNearby', id)
end

-- Sounds coming from other players' phones.
local remote = {}
local tracking = false

---@return boolean
local function inCall()
    return PhoneData and PhoneData.CallData and PhoneData.CallData.InCall == true
end

-- How another player's phone sounds here (Config.Notifications): the volume by distance,
-- lowered while you are on a call (DuckLowerLevel), panned to its side (SpatialEnabled) and
-- muffled through a car's body (MuffleInVehicle, LowpassEnabled, LowpassCutoff).
---@param entry table
---@return number volume, integer? ped, integer? listener
local function nearbyVolume(entry)
    local player = GetPlayerFromServerId(entry.source)
    if player == -1 then return 0 end
    local ped = GetPlayerPed(player)
    if ped == 0 then return 0 end
    local me = PlayerPedId()
    local distance = #(GetEntityCoords(me) - GetEntityCoords(ped))
    if distance >= entry.maxDistance then return 0 end
    -- Quieter with distance; the curve keeps it audible until near the edge.
    local falloff = 1 - (distance / entry.maxDistance)
    local volume = entry.volume * falloff * falloff
    if inCall() then volume = volume * clampVolume(Config.Notifications.DuckLowerLevel) end
    return volume, ped, me
end

---@param ped? integer
---@param me? integer
---@return table
local function remoteEffects(ped, me)
    local options = Config.Notifications
    local effects = {}
    if options.SpatialEnabled and ped then
        local offset = GetOffsetFromEntityGivenWorldCoords(me, GetEntityCoords(ped))
        local length = math.max(1.0, #vector2(offset.x, offset.y))
        effects.pan = math.max(-1.0, math.min(1.0, offset.x / length))
    end
    if options.LowpassEnabled and options.MuffleInVehicle and ped then
        local myCar, theirCar = GetVehiclePedIsIn(me, false), GetVehiclePedIsIn(ped, false)
        if myCar ~= theirCar and (myCar ~= 0 or theirCar ~= 0) then
            effects.lowpass = math.max(200, tonumber(options.LowpassCutoff) or 1400)
        end
    end
    return effects
end

---@return number
local function checkInterval()
    return math.max(100, tonumber(Config.Notifications.DistanceCheckInterval) or 250)
end

-- One thread for every remote looping sound, only while there are any.
--- Track remote sounds until none remain.
local function startTracking()
    if tracking then return end
    tracking = true
    CreateThread(function()
        while next(remote) do
            local now = GetGameTimer()
            for key, entry in pairs(remote) do
                if now > entry.expires then
                    remote[key] = nil
                    PhoneSound.Stop(key)
                else
                    local volume, ped, me = nearbyVolume(entry)
                    local effects = remoteEffects(ped, me)
                    local pan, lowpass = effects.pan or 0, effects.lowpass or 0
                    if math.abs(volume - entry.current) >= 0.02 or math.abs(pan - entry.pan) >= 0.1 or lowpass ~= entry.lowpass then
                        entry.current, entry.pan, entry.lowpass = volume, pan, lowpass
                        setVolume(key, volume, effects)
                    end
                end
            end
            Wait(checkInterval())
        end
        tracking = false
    end)
end

---@param source integer Server player ID.
---@param id string
---@return string
local function remoteKey(source, id)
    return ('remote:%s:%s'):format(source, id)
end

---@param source integer
---@param id string
---@param name string
---@param volume number
---@param loop boolean
---@param maxDistance number
---@param url string
RegisterNetEvent('SY_SmartPhone:client:sound:nearby', function(source, id, name, volume, loop, maxDistance, url)
    if type(id) ~= 'string' or not PhoneSounds[name] then return end
    local key = remoteKey(source, id)
    local entry = {
        source = source,
        volume = clampVolume(volume),
        maxDistance = math.max(1.0, tonumber(maxDistance) or 8.0),
        current = 0,
        expires = GetGameTimer() + maxLoopMs()
    }
    local current, ped, me = nearbyVolume(entry)
    local effects = remoteEffects(ped, me)
    entry.current, entry.pan, entry.lowpass = current, effects.pan or 0, effects.lowpass or 0
    play(key, name, entry.current, loop, url, effects)

    if loop then
        remote[key] = entry
        startTracking()
    end
end)

---@param source integer
---@param id string
RegisterNetEvent('SY_SmartPhone:client:sound:stopNearby', function(source, id)
    local key = remoteKey(source, id)
    remote[key] = nil
    PhoneSound.Stop(key)
end)

-- For other resources:
--   exports.SY_SmartPhone:PlaySound('phone_notification', 0.5)
--   exports.SY_SmartPhone:PlaySoundNearby('phone_ringtone', 0.5)
---@param name string
---@param volume number
---@return boolean
exports('PlaySound', function(name, volume)
    return PhoneSound.Play(('export:%s'):format(name), name, volume, false)
end)

---@param name string
---@param volume number
---@return boolean
exports('PlaySoundNearby', function(name, volume)
    return PhoneSound.PlayNearby(('export:%s'):format(name), name, volume, false)
end)
