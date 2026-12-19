---@param data table
---@param cb SYNuiReply
RegisterNUICallback('events:list', function(data, cb)
    local ok, result = pcall(lib.callback.await, 'SY_SmartPhone:events', false, data)
    cb(ok and result or { error = true })
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('fetch:list', function(data, cb)
    local ok, result = pcall(lib.callback.await, 'SY_SmartPhone:fetch', false, data)
    cb(ok and result or { error = true })
end)

local installed = {}
---@param data table
---@param cb SYNuiReply
RegisterNUICallback('community:apps', function(data, cb)
    installed = data
    cb({})
end)

---@param title string
RegisterNetEvent('SY_SmartPhone:eventReminder', function(title)
    if installed.events then phoneNotification(Locale.t('apps.events'), title, 'events') end
end)

local options = Config.Health
local profile, storage, day
local stats = {}
--- Persist the activity profile when a storage key is available.
local function save()
    if storage then SetResourceKvp(storage, json.encode(profile)) end
end

--- Restore saved activity for the current profile.
---@return boolean
local function loadActivity()
    local number = EnsurePhoneData().PlayerData.charinfo.phone
    if not number or number == '' then return false end
    local key = 'health:' .. number
    local year, month, date = GetLocalTime()
    local today = ('%04d-%02d-%02d'):format(year, month, date)
    if storage == key and day == today then return true end
    save()
    storage, day = key, today
    profile = json.decode(GetResourceKvpString(key) or '{}')
    profile.history = profile.history or {}
    profile.goal = profile.goal or options.StepGoal
    if profile.alerts == nil then profile.alerts = true end
    stats = profile.history[today] or { steps = 0, meters = 0, seconds = 0, ascent = 0, swim = 0 }
    profile.history[today] = stats
    local dates = {}
    for keyDate in pairs(profile.history) do dates[#dates + 1] = keyDate end
    table.sort(dates)
    for i = 1, #dates - 7 do profile.history[dates[i]] = nil end
    return true
end

---@param name string
AddEventHandler('onResourceStop', function(name)
    if name == GetCurrentResourceName() then save() end
end)
local lastAlert = {}
---@param key string
---@param value any
local function measure(key, value)
    if type(value) ~= 'number' then return end
    stats[key] = math.max(0, math.min(100, math.floor(value)))
    if profile.alerts and options.Alerts[key] and value <= options[key .. 'Threshold'] then
        local now = GetGameTimer()
        if not lastAlert[key] or now - lastAlert[key] >= options.AlertCooldown * 1000 then
            lastAlert[key] = now
            phoneNotification(Locale.t('apps.health'), Locale.t('health.' .. key) .. ' ' .. stats[key] .. '%', 'health')
        end
    end
end

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('health:stats', function(data, cb)
    if not loadActivity() then return cb({}) end
    if data.goal or data.alerts ~= nil then
        profile.goal = math.min(50000, math.max(500, tonumber(data.goal) or profile.goal))
        profile.alerts = ToBoolean(data.alerts, profile.alerts)
        save()
    end
    cb(profile)
end)

CreateThread(function()
    local previous, fraction, nextSave = nil, 0, 0
    while true do
        Wait(1000)
        if installed.health and loadActivity() then
            local ped = PlayerPedId()
            local pos = GetEntityCoords(ped)
            if previous and IsPedSwimming(ped) and #(pos - previous) < 12 then
                stats.swim = stats.swim + #(pos - previous)
                stats.seconds = stats.seconds + 1
            elseif previous and IsPedOnFoot(ped) and not IsPedSwimming(ped) and not IsPedFalling(ped) then
                local distance = #(pos - previous)
                if distance > 0.2 and distance < 12 then
                    stats.meters = stats.meters + distance
                    stats.ascent = stats.ascent + math.max(0, pos.z - previous.z)
                    stats.seconds = stats.seconds + 1
                    local stride = (IsPedRunning(ped) or IsPedSprinting(ped)) and options.StrideRun or options.StrideWalk
                    fraction = fraction + distance / math.max(0.1, stride)
                    stats.steps = stats.steps + math.floor(fraction)
                    fraction = fraction % 1
                end
            end
            previous = pos
            if GetGameTimer() >= nextSave then
                save()
                nextSave = GetGameTimer() + 30000
            end
            measure('Armour', GetPedArmour(ped))
            measure('Stamina', GetPlayerSprintStaminaRemaining(PlayerId()))
            measure('Oxygen', GetPlayerUnderwaterTimeRemaining(PlayerId()) * 10)
            measure('Stress', LocalPlayer.state.stress)
            measure('Health', (GetEntityHealth(ped) - 100) * 100 / math.max(1, GetEntityMaxHealth(ped) - 100))
            for _, key in ipairs({ 'Hunger', 'Thirst' }) do
                if GetResourceState('esx_status') == 'started' then
                    TriggerEvent('esx_status:getStatus', key:lower(), function(status)
                        if status and status.getPercent then measure(key, status.getPercent()) end
                    end)
                else
                    measure(key, LocalPlayer.state[key:lower()])
                end
            end
        else
            if previous then save() end
            previous = nil
        end
    end
end)
