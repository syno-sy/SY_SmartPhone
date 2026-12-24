CreateThread(function()
    math.randomseed(GetGameTimer())
    math.random()
    math.random()
    math.random()
end)

local lockScreenTorchEnabled = false
---@return vector3
local function getCameraForwardVector()
    local rotation = GetGameplayCamRot(2)
    local pitch = math.rad(rotation.x)
    local yaw = math.rad(rotation.z)
    local cosPitch = math.cos(pitch)

    return vector3(
        -math.sin(yaw) * cosPitch,
        math.cos(yaw) * cosPitch,
        math.sin(pitch)
    )
end

---@return vector3
local function getPedHandPosition()
    local ped = PlayerPedId()
    local handBone = GetPedBoneIndex(ped, 28422)
    if handBone and handBone ~= -1 then
        return GetWorldPositionOfEntityBone(ped, handBone)
    end

    return GetEntityCoords(ped)
end

---@return vector3 origin, vector3 forward
local function getTorchTransform()
    local origin, forward = GetPhoneTorchTransform()
    if origin and forward then
        return origin, forward
    end

    return getPedHandPosition(), getCameraForwardVector()
end

---@param value any
---@param minValue integer
---@param maxValue integer
---@return number
local function clamp(value, minValue, maxValue)
    if value < minValue then
        return minValue
    end

    if value > maxValue then
        return maxValue
    end

    return value
end

---@param origin vector3
---@param forward vector3
---@return vector3?
local function getTorchGroundTarget(origin, forward)
    local castDir = vector3(forward.x * 0.45, forward.y * 0.45, -0.9)
    local dirLength = math.sqrt(castDir.x * castDir.x + castDir.y * castDir.y + castDir.z * castDir.z)
    if dirLength <= 0.001 then
        castDir = vector3(0.0, 0.0, -1.0)
        dirLength = 1.0
    end

    local invDirLength = 1.0 / dirLength
    castDir = vector3(castDir.x * invDirLength, castDir.y * invDirLength, castDir.z * invDirLength)

    local maxDistance = 30.0
    local castEnd = vector3(
        origin.x + castDir.x * maxDistance,
        origin.y + castDir.y * maxDistance,
        origin.z + castDir.z * maxDistance
    )

    local rayHandle = StartShapeTestRay(
        origin.x, origin.y, origin.z,
        castEnd.x, castEnd.y, castEnd.z,
        17,
        PlayerPedId(),
        7
    )

    local _, hit, endCoords = GetShapeTestResult(rayHandle)
    if hit == 1 and endCoords then
        return endCoords
    end

    local hasGround, groundZ = GetGroundZFor_3dCoord(origin.x, origin.y, origin.z + 0.25, false)
    if hasGround then
        return vector3(origin.x, origin.y, groundZ)
    end

    return nil
end

CreateThread(function()
    while true do
        if lockScreenTorchEnabled then
            local origin, forward = getTorchTransform()
            local groundTarget = getTorchGroundTarget(origin, forward)

            if groundTarget then
                local diffX = groundTarget.x - origin.x
                local diffY = groundTarget.y - origin.y
                local diffZ = groundTarget.z - origin.z
                local distance = math.sqrt(diffX * diffX + diffY * diffY + diffZ * diffZ)

                if distance < 0.05 then
                    distance = 0.05
                end

                local invDistance = 1.0 / distance
                local dirX = diffX * invDistance
                local dirY = diffY * invDistance
                local dirZ = diffZ * invDistance

                local beamDistance = clamp(distance + 0.45, 1.5, 25.0)
                local beamRadius = clamp(distance * 0.6, 1.0, 10.0)
                local beamIntensity = clamp(7.0 + (distance * 0.45), 6.0, 18.0)
                local groundRadius = clamp(distance * 0.75, 1.2, 14.0)

                DrawSpotLight(
                    origin.x, origin.y, origin.z,
                    dirX, dirY, dirZ,
                    255, 248, 210,
                    beamDistance,
                    beamIntensity,
                    2.0,
                    beamRadius,
                    1.0
                )

                DrawLightWithRange(
                    groundTarget.x,
                    groundTarget.y,
                    groundTarget.z + 0.03,
                    255,
                    248,
                    210,
                    groundRadius,
                    beamIntensity * 0.75
                )
            else
                local lightX = origin.x + forward.x * 0.08
                local lightY = origin.y + forward.y * 0.08
                local lightZ = origin.z + forward.z * 0.08
                DrawLightWithRange(lightX, lightY, lightZ, 255, 248, 210, 5.0, 12.0)
            end

            Wait(0)
        else
            Wait(200)
        end
    end
end)

--- iconUrl and idPrefix are optional: the app's icon in the player's icon set, and 'notif'.
---@param title? string
---@param message? string
---@param app? string
---@param iconUrl? string
---@param idPrefix? string
---@param notificationId? string
function phoneNotification(title, message, app, iconUrl, idPrefix, notificationId)
    -- A phone with a dead battery shows nothing.
    if PhoneBattery and PhoneBattery.IsDead() then return end

    local safeTitle = type(title) == 'string' and title or Locale.t('common.notification')
    local safeMessage = type(message) == 'string' and message or ''
    local safeApp = ResolvePhoneApp(app)
    if not PhoneNotificationsAllowed(safeApp) then return end

    SendNUIMessage({
        action = 'phoneNotification',
        data = {
            visible = true,
            id = notificationId or GenerateNotificationId(idPrefix or 'notif'),
            title = safeTitle,
            message = safeMessage,
            -- No icon: the web UI shows the app's icon in the player's icon set.
            iconUrl = iconUrl,
            appId = safeApp,
            durationMs = 7000
        }
    })
end

-- For other resources:
--   exports.SY_SmartPhone:SendNotification('Bank', 'You received $500', 'banking')
--   exports.SY_SmartPhone:PeekPhone(4000) -- slide the phone up for 4 s
---@param title string
---@param message string
---@param app string
exports('SendNotification', function(title, message, app)
    phoneNotification(title, message, app)
end)

---@param durationMs integer
exports('PeekPhone', function(durationMs)
    SendNUIMessage({
        action = 'peekPhone',
        data = { durationMs = tonumber(durationMs) }
    })
end)

-- Browser: Google results and the site check are answered by the server (server/browser.lua).
---@param data table
---@param cb SYNuiReply
RegisterNUICallback('calendar:checkText', function(data, cb)
    local text = type(data) == 'table' and data.text or nil
    local ok, blocked = pcall(lib.callback.await, 'SY_SmartPhone:server:calendarTextBlocked', false, text)
    cb({ blocked = ok and blocked == true })
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('browser:search', function(data, cb)
    local query = type(data) == 'table' and data.query or nil
    local ok, response = pcall(lib.callback.await, 'SY_SmartPhone:server:browser:search', false, query)
    cb(ok and type(response) == 'table' and response or { ok = false })
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('browser:probe', function(data, cb)
    local url = type(data) == 'table' and data.url or nil
    local ok, response = pcall(lib.callback.await, 'SY_SmartPhone:server:browser:probe', false, url)
    cb({ embeddable = not ok or type(response) ~= 'table' or response.embeddable ~= false })
end)

---@param cb SYNuiReply
RegisterNUICallback('phoneUi:publicConfig', function(_, cb)
    cb({
        phoneFormat = Config.ActivePhoneFormat,
        defaultProfilePhoto = Config.DefaultProfilePhoto,
        defaultBannerPhoto = Config.DefaultBannerPhoto,
        currency = Config.Currency,
        domain = Config.Domain,
        securityQuestion = Config.SecurityAnswer,
        customMp3 = Config.CustomMp3 == true,
        facePass = Config.FacePass == true,
        adminBypassLock = Config.AdminBypassLock and lib.callback.await('sy_smartphone:canBypassLock', false) == true,
        defaults = Config.DefaultPhoneData,
        catalog = Config.AppStore,
        disabled = Config.DisabledApps,
        clock = Config.Clock,
        freeze = Config.CameraFreeze,
        cameraFilters = Config.CameraFilters,
        eventInterval = Config.Events.StatusUpdateIntervalMinutes,
        showEvents = Config.Calendar.ShowEvents,
        roll = Config.CameraRoll,
        browser = Config.Browser,
        googleSearch = GlobalState.phoneGoogleSearch == true,
        calendar = Config.Calendar,
        weather = Config.Weather,
        valet = { fee = Config.Valet.DeliveryFee, returnFee = Config.Valet.ReturnFee or 0, vat = Config.Valet.VAT },
        fetch = { fee = Config.Fetch.PostFee, vat = Config.Fetch.VAT, categories = Config.Fetch.Categories, maxPhotos = Config.Fetch.MaxPhotos },
        maps = Config.Maps,
    })
end)

---@param cb SYNuiReply
RegisterNUICallback('lockScreen:facePass', function(_, cb)
    if not Config.FacePass then return cb(false) end
    local ped = PlayerPedId()
    local model = GetEntityModel(ped)
    local gender = model == joaat('mp_m_freemode_01') and 'male'
        or model == joaat('mp_f_freemode_01') and 'female'
    local allowed = gender and Config.NoMaskDrawables[gender]
    if not allowed then return cb(false) end

    local mask = GetPedDrawableVariation(ped, 1)
    for _, drawable in ipairs(allowed) do
        if drawable == mask then
            local ok = lib.callback.await('sy_smartphone:facePass', false)
            return cb(ok == true and ped == PlayerPedId() and GetPedDrawableVariation(ped, 1) == mask)
        end
    end
    cb(false)
end)

---@param cb SYNuiReply
RegisterNUICallback('phoneUi:getConfig', function(_, cb)
    local config = lib.callback.await('sy_smartphone:getPhoneUiConfig', false)
    if type(config) ~= 'table' then
        cb({})
        return
    end

    cb(config)
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('phoneUi:updateConfig', function(data, cb)
    local ok = lib.callback.await('sy_smartphone:updatePhoneUiConfig', false, data)
    if ok and PhoneCaseChoosable() and IsPhoneCase(data.phoneCase) and data.phoneCase ~= PhoneData.phoneCase then
        PhoneData.phoneCase = data.phoneCase
        if PhoneData.isOpen then CreateThread(NewPhoneProp) end -- the hand prop in the new colour
    end
    cb({ ok = ok == true })
end)

--- Forward an NUI request to an ox_lib server callback.
---@param nuiName string
---@param callbackName string
local function forwardUiCallback(nuiName, callbackName)
    ---@param data table
    ---@param cb SYNuiReply
    RegisterNUICallback(nuiName, function(data, cb)
        local ok, response = pcall(lib.callback.await, callbackName, false, data)
        if not ok or type(response) ~= 'table' then
            cb({ ok = false, error = 'Invalid server response' })
            return
        end

        cb(response)
    end)
end

forwardUiCallback('services:request', 'sy_smartphone:services')
forwardUiCallback('news:request', 'SY_SmartPhone:news')

for _, action in ipairs({ 'setupCreateAccount', 'setupLogin', 'setupResetPassword', 'setupComplete' }) do
    forwardUiCallback('phoneUi:' .. action, 'sy_smartphone:' .. action)
end

for _, action in ipairs({ 'list', 'send', 'lookup', 'read', 'delete' }) do
    forwardUiCallback('mail:' .. action, 'sy_smartphone:mail:' .. action)
end

for _, action in ipairs({ 'list', 'save', 'delete', 'share' }) do
    local name = 'notes:' .. action
    forwardUiCallback(name, 'sy_smartphone:' .. name)
end

for _, action in ipairs({ 'list', 'rename', 'delete' }) do
    local name = 'voicememo:' .. action
    forwardUiCallback(name, 'sy_smartphone:' .. name)
end

-- A new recording is tagged with the area the player stood in.
---@param data table
---@param cb SYNuiReply
RegisterNUICallback('voicememo:save', function(data, cb)
    local payload = type(data) == 'table' and data or {}
    payload.location = GetPhoneZone(GetEntityCoords(PlayerPedId()))
    local ok, response = pcall(lib.callback.await, 'sy_smartphone:voicememo:save', false, payload)
    cb(ok and type(response) == 'table' and response or { ok = false })
end)

---@param payload table
RegisterNetEvent('SY_SmartPhone:client:notification', function(payload)
    phoneNotification(payload.title, payload.message, payload.appId, payload.iconUrl, nil, payload.id)
end)

for _, action in ipairs({ 'list', 'dismiss' }) do
    forwardUiCallback('phoneNotification:' .. action, 'sy_smartphone:notifications:' .. action)
end

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('phoneNotification:save', function(data, cb)
    local ok = lib.callback.await('sy_smartphone:saveNotification', false, data)
    cb({ ok = ok == true })
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('lockScreen:toggleTorch', function(data, cb)
    if type(data) == 'table' and type(data.enabled) == 'boolean' then
        lockScreenTorchEnabled = data.enabled
    else
        lockScreenTorchEnabled = not lockScreenTorchEnabled
    end

    cb({ ok = true, enabled = lockScreenTorchEnabled })
end)

-- How long the island shows an SDrop request (web Island SDROP_OFFER_MS).
local SDROP_PEEK_MS = 10000

---@param offer table
RegisterNetEvent('SY_SmartPhone:client:SDropOffer', function(offer)
    if type(offer) ~= 'table' or type(offer.items) ~= 'table' then return end

    SetPeekFocus(SDROP_PEEK_MS)

    SendNUIMessage({
        action = 'sdropOffer',
        data = {
            kind = offer.kind,
            name = GetPhoneContactName(offer.phone) or offer.phone,
            items = offer.items,
        },
    })
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('sdrop:respond', function(data, cb)
    local accept = type(data) == 'table' and data.accept == true
    SetPeekFocus(0)
    local ok, result = pcall(lib.callback.await, 'SY_SmartPhone:server:RespondSDrop', false, accept)
    cb({ ok = ok and result == true })
end)
