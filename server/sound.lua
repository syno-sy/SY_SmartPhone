-- Relays a phone sound to the players near the player who plays it.
-- Only players in range receive it (InteractSound sends to everyone and lets
-- each client work out the distance). Needs OneSync for server-side coords.

-- A looping sound also reaches players a little further out, so it fades in
-- as they walk closer instead of being silent for them.
local LOOP_REACH = 3.0

local listeners = {} -- [source] = { [id] = { target, ... } }

---@return number
local function maxDistance()
    return math.max(1.0, tonumber(Config.Notifications.MaxDistance) or 8.0)
end

local clampVolume = ClampVolume

---@param id string
---@return boolean
local function validId(id)
    return type(id) == 'string' and #id > 0 and #id <= 32
end

---@param source integer Server player ID.
---@param range number
---@return integer[]
function SySmartPhone.SoundListeners(source, range)
    local ped = GetPlayerPed(source)
    if not ped or ped == 0 then return {} end
    local origin = GetEntityCoords(ped)
    local result = {}
    for _, playerId in ipairs(GetPlayers()) do
        local target = tonumber(playerId)
        if target and target ~= source and GetPlayerRoutingBucket(source) == GetPlayerRoutingBucket(target) then
            local targetPed = GetPlayerPed(target)
            if targetPed and targetPed ~= 0 and #(origin - GetEntityCoords(targetPed)) <= range then
                result[#result + 1] = target
            end
        end
    end
    return result
end

---@param source integer Server player ID.
---@param id string
local function stopFor(source, id)
    local bySource = listeners[source]
    local targets = bySource and bySource[id]
    if not targets then return end
    bySource[id] = nil
    for _, target in ipairs(targets) do
        TriggerClientEvent('SY_SmartPhone:client:sound:stopNearby', target, source, id)
    end
end

--- Plays a whitelisted sound for the players near `source` (not for `source` itself).
---@param source integer Server player ID.
---@param id string
---@param name string
---@param volume number
---@param loop boolean
---@return boolean
local function playNearby(source, id, name, volume, loop)
    if not validId(id) or not PhoneSounds[name] then return false end

    stopFor(source, id)
    local options = Config.Notifications
    if not options.Enabled then return false end
    local nearbyVolume = math.min(clampVolume(volume) * options.NearbyVolumeMultiplier, options.NearbyVolumeCap)
    local range = maxDistance()
    local targets = SySmartPhone.SoundListeners(source, loop and range * LOOP_REACH or range)
    -- Config.CustomMp3: nearby players hear the ringtone the player picked.
    local url = name == 'phone_ringtone' and #targets > 0 and PhoneRingtoneUrl(source) or nil
    for _, target in ipairs(targets) do
        TriggerClientEvent('SY_SmartPhone:client:sound:nearby', target, source, id, name, nearbyVolume, loop, range, url)
    end

    if loop and #targets > 0 then
        listeners[source] = listeners[source] or {}
        listeners[source][id] = targets
    end
    return true
end

---@param id string
---@param name string
---@param volume number
---@param loop boolean
RegisterNetEvent('SY_SmartPhone:server:sound:nearby', function(id, name, volume, loop)
    local src = source
    if TooSoon(src, 'soundNearby', 300) then return end
    playNearby(src, id, name, volume, loop == true)
end)

---@param id string
RegisterNetEvent('SY_SmartPhone:server:sound:stopNearby', function(id)
    if validId(id) then stopFor(source, id) end
end)

---@param src integer
AddEventHandler('SY_SmartPhone:sessionEnded', function(src)
    local bySource = listeners[src]
    if bySource then
        for id in pairs(bySource) do stopFor(src, id) end
    end
    listeners[src] = nil
end)

-- For other resources: exports.SY_SmartPhone:PlaySoundNearby(source, 'phone_notification', 0.5)
-- The sound is played for the players near `source`, and for `source` too.
---@param source integer
---@param name string
---@param volume number
---@return boolean
exports('PlaySoundNearby', function(source, name, volume)
    local target = tonumber(source)
    if not target or not PhoneSounds[name] then return false end
    TriggerClientEvent('SY_SmartPhone:client:sound:nearby', target, target, 'export', name, clampVolume(volume), false, maxDistance())
    return playNearby(target, 'export', name, volume, false)
end)
