local cfg = Config.Music
---@param _ table
---@param cb SYNuiReply
RegisterNUICallback('music:config', function(_, cb)
    cb(cfg)
end)
if not cfg.Enabled then
    return
end

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('music:request', function(data, cb)
    local ok, result = pcall(lib.callback.await, 'SY_SmartPhone:music', false, data)
    cb(ok and result or { error = 'error' })
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('music:speaker', function(data, cb)
    TriggerServerEvent('SY_SmartPhone:musicSpeaker', data.url and data or false)
    cb({})
end)

---@param vehicle integer
---@return boolean
local function closed(vehicle)
    return vehicle ~= 0 and IsVehicleWindowIntact(vehicle, 0) and IsVehicleWindowIntact(vehicle, 1)
end

---@param item table
---@param me integer
---@param ped integer
---@param age number
---@return table?
local function spatial(item, me, ped, age)
    local delta = GetEntityCoords(ped) - GetEntityCoords(me)
    local distance = #delta
    if distance >= cfg.Distance then
        return
    end
    local car, other = GetVehiclePedIsIn(me, false), GetVehiclePedIsIn(ped, false)
    local separated = car ~= other
    local shut = separated and (closed(car) or closed(other))
    local ratio = distance / cfg.Distance
    local volume = item.volume * (1 - ratio)
    if shut and cfg.WindowEffect.Enabled then
        volume = volume * cfg.WindowEffect.ClosedWindowMultiplier
    end
    local a = cfg.SpatialAudio
    local out = {
        src = item.src,
        url = item.url,
        position = item.position + age / 1000,
        volume = volume,
        pan = 0,
        muffle = 0,
        reverb = 0,
        rate = 1,
    }
    if not a.Enabled then
        return out
    end
    local heading = math.rad(GetGameplayCamRot(2).z)
    out.pan = (delta.x * math.cos(heading) + delta.y * math.sin(heading)) / math.max(distance, 0.1)
    if a.MuffledEffect then
        local window = separated and (shut and a.MuffledClosedWindow or a.MuffledOpenWindow) or 0
        out.muffle = math.min(a.MuffledMax, window + ratio * a.MuffledDistanceScale)
    end
    if a.ReverbEffect and distance > a.ReverbStartDistance then
        out.reverb = a.ReverbMax * (distance - a.ReverbStartDistance) / (cfg.Distance - a.ReverbStartDistance)
    end
    if a.DopplerEffect and distance > a.DopplerMinDistance then
        local v = GetEntityVelocity(ped) - GetEntityVelocity(me)
        local radial = (v.x * delta.x + v.y * delta.y + v.z * delta.z) / distance
        out.rate = math.max(
            a.DopplerMin,
            math.min(a.DopplerMax, a.DopplerSpeedOfSound / math.max(1, a.DopplerSpeedOfSound + radial))
        )
    end
    return out
end

local nearby, stamp, running = {}, 0, false
---@param items table
RegisterNetEvent('SY_SmartPhone:musicNearby', function(items)
    nearby = items
    stamp = GetGameTimer()
    if running then
        return
    end
    running = true
    while true do
        local age = GetGameTimer() - stamp
        if age > cfg.NearbyCheckInterval + cfg.ServerUpdateInterval then
            nearby = {}
        end
        local mix = {}
        for _, item in ipairs(nearby) do
            local player = GetPlayerFromServerId(item.src)
            if player ~= -1 then
                mix[#mix + 1] = spatial(item, PlayerPedId(), GetPlayerPed(player), age)
            end
        end
        SendNUIMessage({ action = 'music:nearby', data = { items = mix, drift = cfg.TimeDriftThreshold } })
        if #nearby == 0 then
            break
        end
        Wait(cfg.NearbyVolumeUpdateInterval)
    end
    running = false
end)
