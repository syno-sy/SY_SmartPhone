-- Phone sounds, played by the NUI page (web/sounds/<name>.mp3).
-- Built in so the phone does not need InteractSound. Differences:
--   * a looping sound (ringtone, dial tone) is started once and stopped once,
--     instead of being re-sent every few seconds;
--   * the server sends a nearby sound only to players in range, not to everyone;
--   * nearby volume follows the distance to the phone while it plays;
--   * only names listed in shared/sounds.lua can be played.

PhoneSound = {}

local clampVolume = ClampVolume

local function maxLoopMs()
    local seconds = tonumber(Config.Sounds and Config.Sounds.maxLoopSeconds) or 60
    return math.max(5, seconds) * 1000
end

-- Silent mode (Quick Controls) turns rings and alerts into the vibration.
local SILENCED = { phone_ringtone = true, phone_notification = true }
local function audible(name)
    local quick = LocalPlayer.state.phoneQuick
    if SILENCED[name] and type(quick) == 'table' and quick.silentMode then return 'phone_vibration' end
    return name
end

local function play(id, name, volume, loop)
    if type(id) ~= 'string' or not PhoneSounds[name] then return false end
    SendNUIMessage({
        action = 'sound:play',
        data = { id = id, file = name, volume = clampVolume(volume), loop = loop == true, maxMs = maxLoopMs() }
    })
    return true
end

--- Plays a sound for this player only. A new sound with the same id replaces the old one.
function PhoneSound.Play(id, name, volume, loop)
    return play(id, audible(name), volume, loop)
end

function PhoneSound.Stop(id)
    if type(id) ~= 'string' then return end
    SendNUIMessage({ action = 'sound:stop', data = { id = id } })
end

local function setVolume(id, volume)
    SendNUIMessage({ action = 'sound:volume', data = { id = id, volume = clampVolume(volume) } })
end

--- Plays a sound here and for players near this one.
function PhoneSound.PlayNearby(id, name, volume, loop)
    name = audible(name)
    if not PhoneSound.Play(id, name, volume, loop) then return false end
    TriggerServerEvent('SY_SmartPhone:server:sound:nearby', id, name, clampVolume(volume), loop == true)
    return true
end

function PhoneSound.StopNearby(id)
    PhoneSound.Stop(id)
    TriggerServerEvent('SY_SmartPhone:server:sound:stopNearby', id)
end

-- Sounds coming from other players' phones.
local remote = {}
local tracking = false

local function nearbyVolume(entry)
    local player = GetPlayerFromServerId(entry.source)
    if player == -1 then return 0 end
    local ped = GetPlayerPed(player)
    if ped == 0 then return 0 end
    local distance = #(GetEntityCoords(PlayerPedId()) - GetEntityCoords(ped))
    if distance >= entry.maxDistance then return 0 end
    -- Quieter with distance; the curve keeps it audible until near the edge.
    local falloff = 1 - (distance / entry.maxDistance)
    return entry.volume * falloff * falloff
end

-- One thread for every remote looping sound, only while there are any.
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
                    local volume = nearbyVolume(entry)
                    if math.abs(volume - entry.current) >= 0.02 then
                        entry.current = volume
                        setVolume(key, volume)
                    end
                end
            end
            Wait(250)
        end
        tracking = false
    end)
end

local function remoteKey(source, id)
    return ('remote:%s:%s'):format(source, id)
end

RegisterNetEvent('SY_SmartPhone:client:sound:nearby', function(source, id, name, volume, loop, maxDistance)
    if type(id) ~= 'string' or not PhoneSounds[name] then return end
    local key = remoteKey(source, id)
    local entry = {
        source = source,
        volume = clampVolume(volume),
        maxDistance = math.max(1.0, tonumber(maxDistance) or 8.0),
        current = 0,
        expires = GetGameTimer() + maxLoopMs()
    }
    entry.current = nearbyVolume(entry)
    play(key, name, entry.current, loop)

    if loop then
        remote[key] = entry
        startTracking()
    end
end)

RegisterNetEvent('SY_SmartPhone:client:sound:stopNearby', function(source, id)
    local key = remoteKey(source, id)
    remote[key] = nil
    PhoneSound.Stop(key)
end)

-- For other resources:
--   exports.SY_SmartPhone:PlaySound('phone_notification', 0.5)
--   exports.SY_SmartPhone:PlaySoundNearby('phone_ringtone', 0.5)
exports('PlaySound', function(name, volume)
    return PhoneSound.Play(('export:%s'):format(name), name, volume, false)
end)

exports('PlaySoundNearby', function(name, volume)
    return PhoneSound.PlayNearby(('export:%s'):format(name), name, volume, false)
end)
