-- Phone camera: a scripted camera fills the game view while the phone stays open, and the web UI
-- draws a crop of the game view on the phone screen (Camera app preview, video call self view).
-- The phone keeps NUI focus with game input (client.lua), so the player walks with W/S and turns
-- with A/D; the web UI sends flip, freeze and zoom.

local camera
local eyeHeight = 0.62

-- Field of view per zoom step the web UI sends (0.5, 1, 2, 5).
---@param zoom number
---@return number
local function fovFor(zoom)
    zoom = tonumber(zoom) or 1
    if zoom <= 0.5 then return 90.0 end
    return math.max(8.0, 60.0 / zoom)
end

---@param ped integer
local function placeCamera(ped)
    local heading = GetEntityHeading(ped)
    local forward = GetEntityForwardVector(ped)
    local origin = GetEntityCoords(ped)
    -- Rear camera just ahead of the face; the front (selfie) camera at arm's length, facing back.
    local reach = camera.front and 0.75 or 0.3
    SetCamCoord(camera.cam, origin.x + forward.x * reach, origin.y + forward.y * reach, origin.z + eyeHeight)
    SetCamRot(camera.cam, camera.front and -4.0 or 0.0, 0.0, camera.front and heading + 180.0 or heading, 2)
end

--- Release the active camera and restore gameplay controls.
local function closeCamera()
    if not camera then return end
    if camera.filter then ClearExtraTimecycleModifier() end
    local cam = camera.cam
    camera = nil
    PhoneData.isCameraOpen = false

    RenderScriptCams(false, false, 0, true, false)
    DestroyCam(cam, false)
end

---@param front boolean
---@return boolean
local function openCamera(front)
    if camera or not PhoneData.isOpen or IsEntityDead(PlayerPedId()) then return false end

    camera = {
        cam = CreateCam('DEFAULT_SCRIPTED_CAMERA', true),
        front = front == true,
        frozen = false,
    }
    PhoneData.isCameraOpen = true
    SetCamFov(camera.cam, fovFor(1))
    placeCamera(PlayerPedId())
    RenderScriptCams(true, false, 0, true, false)

    local current = camera
    CreateThread(function()
        while camera == current do
            local ped = PlayerPedId()
            if not PhoneData.isOpen or IsEntityDead(ped) then
                closeCamera()
                SendNUIMessage({ action = 'camera:closed' })
                break
            end

            HideHudAndRadarThisFrame()
            DisableControlAction(0, 1, true)   -- look left/right
            DisableControlAction(0, 2, true)   -- look up/down
            DisableControlAction(0, 24, true)  -- attack
            DisableControlAction(0, 25, true)  -- aim
            DisableControlAction(0, 26, true)  -- C: look behind (rotates the phone)
            DisableControlAction(0, 30, true)  -- A/D strafe: they turn the player instead
            DisableControlAction(0, 34, true)
            DisableControlAction(0, 35, true)
            DisableControlAction(0, 37, true)  -- weapon wheel
            DisableControlAction(0, 73, true)  -- X: freezes the camera
            DisableControlAction(0, 140, true)
            DisableControlAction(0, 141, true)
            DisableControlAction(0, 142, true)

            local turn = (IsDisabledControlPressed(0, 34) and 1 or 0) - (IsDisabledControlPressed(0, 35) and 1 or 0)
            if turn ~= 0 then
                SetEntityHeading(ped, GetEntityHeading(ped) + turn * 90.0 * GetFrameTime())
            end
            -- W/S walk where the camera looks.
            SetGameplayCamRelativeHeading(0.0)

            if current.frozen and (GetGameTimer() >= current.freezeUntil
                or #(GetEntityCoords(ped) - GetCamCoord(current.cam)) > Config.CameraFreeze.MaxDistance) then
                current.frozen = false
                SendNUIMessage({ action = 'camera:unfreeze' })
            end
            if not current.frozen then placeCamera(ped) end
            Wait(0)
        end
    end)
    return true
end

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('camera:open', function(data, cb)
    cb({ ok = openCamera(type(data) == 'table' and data.front == true) })
end)

---@param cb SYNuiReply
RegisterNUICallback('camera:close', function(_, cb)
    closeCamera()
    cb({})
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('camera:control', function(data, cb)
    cb({})
    if not camera or type(data) ~= 'table' then return end

    if type(data.filter) == 'number' then
        local filter = Config.CameraFilters[data.filter]
        if camera.filter then ClearExtraTimecycleModifier() end
        camera.filter = filter and filter.modifier
        if camera.filter then
            SetExtraTimecycleModifier(camera.filter)
            SetExtraTimecycleModifierStrength(filter.strength or 1.0)
        end
    end
    if data.front ~= nil then camera.front = data.front == true end
    if data.frozen ~= nil then
        camera.frozen = Config.CameraFreeze.Enabled and data.frozen == true
        camera.freezeUntil = GetGameTimer() + Config.CameraFreeze.MaxTime * 1000
    end
    if data.zoom ~= nil then SetCamFov(camera.cam, fovFor(data.zoom)) end
    if not camera.frozen then placeCamera(PlayerPedId()) end
end)

---@param kind 'image'|'video'|'audio'
---@param size? integer
---@return table
local function uploadTarget(kind, size)
    local ok, target = pcall(lib.callback.await, 'SY_SmartPhone:server:camera:UploadTarget', false, kind, size)
    return ok and type(target) == 'table' and target or {}
end

---@param url string
---@param kind 'image'|'video'|'audio'
---@return boolean
local function saveCapture(url, kind)
    local ok, saved = pcall(lib.callback.await, 'SY_SmartPhone:server:photos:SaveCapture', false, url, kind)
    return ok and saved == true
end

---@param data table
---@return string
local function captureKind(data)
    return type(data) == 'table' and data.kind == 'video' and 'video' or 'image'
end

-- Camera app captures: only while the camera is open.
---@param data table
---@param cb SYNuiReply
RegisterNUICallback('camera:uploadTarget', function(data, cb)
    if not camera then return cb({}) end
    cb(uploadTarget(captureKind(data), type(data) == 'table' and data.size or nil))
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('camera:save', function(data, cb)
    local url = type(data) == 'table' and type(data.url) == 'string' and data.url or nil
    cb({ ok = url ~= nil and saveCapture(url, captureKind(data)) })
end)

-- Voice Memos recordings: uploaded the same way, as audio.
---@param data table
---@param cb SYNuiReply
RegisterNUICallback('voicememo:uploadTarget', function(data, cb)
    cb(uploadTarget('audio', type(data) == 'table' and data.size or nil))
end)

-- Screenshots (Action Button): the web UI draws the phone, uploads it like a photo, then saves it here.
---@param data table
---@param cb SYNuiReply
RegisterNUICallback('screenshot:uploadTarget', function(data, cb)
    cb(uploadTarget('image', type(data) == 'table' and data.size or nil))
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('screenshot:result', function(data, cb)
    local url = type(data) == 'table' and type(data.url) == 'string' and data.url or nil
    local saved = url ~= nil and saveCapture(url, 'image')
    cb({ ok = saved })
    if saved then return end

    local errorKey = type(data) == 'table' and data.error
    local key = url and 'saveFailed'
        or (errorKey == 'notConfigured' or errorKey == 'tooLarge' or errorKey == 'uploadFailed') and errorKey
        or 'captureFailed'
    lib.notify({ type = 'error', description = Locale.t('camera.' .. key) })
end)

---@param resource string
AddEventHandler('onResourceStop', function(resource)
    if resource == GetCurrentResourceName() then closeCamera() end
end)
