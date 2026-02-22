CreateThread(function()
    math.randomseed(GetGameTimer())
    math.random()
    math.random()
    math.random()
end)

local lockScreenTorchEnabled = false
local notificationIdCounter = 0

local function generateNotificationId(prefix)
    if type(GenerateNotificationId) == 'function' then
        return GenerateNotificationId(prefix)
    end
end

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

local function getPedHandPosition()
    local ped = PlayerPedId()
    local handBone = GetPedBoneIndex(ped, 28422)
    if handBone and handBone ~= -1 then
        return GetWorldPositionOfEntityBone(ped, handBone)
    end

    return GetEntityCoords(ped)
end

local function getTorchTransform()
    if type(GetPhoneTorchTransform) == 'function' then
        local origin, forward = GetPhoneTorchTransform()
        if origin and forward then
            return origin, forward
        end
    end

    return getPedHandPosition(), getCameraForwardVector()
end

local function clamp(value, minValue, maxValue)
    if value < minValue then
        return minValue
    end

    if value > maxValue then
        return maxValue
    end

    return value
end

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

-- island Notification
function islandNotification()
    SendNUIMessage({
        action = 'islandNotification',
        data = {
            title = Locale and type(Locale.t) == 'function' and Locale.t('phone.title') or 'Call',
            message = Locale and type(Locale.t) == 'function' and Locale.t('phone.incomingCall') or 'Incoming call',
            iconUrl = './img/app_details/default.png'
        }
    })
end

function phoneNotification(title, message, app)
    local notificationId = generateNotificationId('notif')
    local safeTitle = type(title) == 'string' and title or (Locale and type(Locale.t) == 'function' and Locale.t('common.notification') or 'Notification')
    local safeMessage = type(message) == 'string' and message or ''
    local safeApp = type(app) == 'string' and app or nil

    SendNUIMessage({
        action = 'phoneNotification',
        data = {
            visible = true,
            id = notificationId,
            title = safeTitle,
            message = safeMessage,
            iconUrl = './img/app_details/default.png',
            appId = safeApp,
            durationMs = 7000
        }
    })
end

-- Phone Config
RegisterNUICallback('setPhonePosition', function(_, cb)
    SendNUIMessage({
        action = 'setPhonePosition',
        data = {
            isDraggable = true
        }
    })
    cb({ ok = true })
end)

RegisterNUICallback('phoneUi:getConfig', function(_, cb)
    local config = lib.callback.await('sy_smartphone:getPhoneUiConfig', false)
    if type(config) ~= 'table' then
        cb({})
        return
    end

    cb(config)
end)

RegisterNUICallback('phoneUi:updateConfig', function(data, cb)
    local ok = lib.callback.await('sy_smartphone:updatePhoneUiConfig', false, data)
    cb({ ok = ok == true })
end)

RegisterNUICallback('phoneUi:setupCreateAccount', function(data, cb)
    local response = lib.callback.await('sy_smartphone:setupCreateAccount', false, data)
    if type(response) ~= 'table' then
        cb({ ok = false, error = 'Invalid server response' })
        return
    end

    cb(response)
end)

RegisterNUICallback('phoneUi:setupLogin', function(data, cb)
    local response = lib.callback.await('sy_smartphone:setupLogin', false, data)
    if type(response) ~= 'table' then
        cb({ ok = false, error = 'Invalid server response' })
        return
    end

    cb(response)
end)

RegisterNUICallback('phoneUi:setupComplete', function(data, cb)
    local response = lib.callback.await('sy_smartphone:setupComplete', false, data)
    if type(response) ~= 'table' then
        cb({ ok = false, error = 'Invalid server response' })
        return
    end

    cb(response)
end)

RegisterNUICallback('phoneNotification:save', function(data, cb)
    local ok = lib.callback.await('sy_smartphone:saveNotification', false, data)
    cb({ ok = ok == true })
end)

RegisterNUICallback('lockScreen:toggleTorch', function(data, cb)
    if type(data) == 'table' and type(data.enabled) == 'boolean' then
        lockScreenTorchEnabled = data.enabled
    else
        lockScreenTorchEnabled = not lockScreenTorchEnabled
    end

    cb({ ok = true, enabled = lockScreenTorchEnabled })
end)
