local frontCam = false

local HUD_COMPONENTS = { 7, 8, 9, 6, 19 }

local function hideCameraHud()
    for i = 1, #HUD_COMPONENTS do
        HideHudComponentThisFrame(HUD_COMPONENTS[i])
    end
    HideHudAndRadarThisFrame()
end

local function closeMobileCamera(result, cb)
    DestroyMobilePhone()
    CellCamActivate(false, false)
    cb(result)
end

RegisterNUICallback('takePhoto', function(_, cb)
    stopAnimForCamera()
    SetNuiFocus(false, false)
    CreateMobilePhone(1)
    CellCamActivate(true, true)
    local takePhoto = true
    local uploading = false

    while takePhoto do
        if IsControlJustPressed(1, 27) then
            frontCam = not frontCam
            CellFrontCamActivate(frontCam)
        elseif IsControlJustPressed(1, 177) then
            closeMobileCamera(json.encode({ url = nil }), cb)
            break
        elseif not uploading and IsControlJustPressed(1, 176) then
            uploading = true
            PlaySoundFrontend(-1, 'Camera_Shoot', 'Phone_SoundSet_Default')
            exports['fivecdn-sdk']:takeImage({}, function(result)
                if result.success and result.url then
                    TriggerServerEvent('SY_SmartPhone:server:AddMedia', result.url, 'image', 'camera')
                elseif result.error then
                    ShowNotification(result.error or 'Upload failed', 'error', false, false, 3000)
                end
                Wait(400)
                closeMobileCamera(json.encode({ url = result.url }), cb)
                takePhoto = false
                cb(json.encode({ url = result.url }))
            end)
        end
        hideCameraHud()
        EnableAllControlActions(0)
        Wait(0)
    end

    Wait(1000)
    SetNuiFocus(true, true)
    startAnimForCamera()
end)


function CellFrontCamActivate(activate)
    return Citizen.InvokeNative(0x2491A93618B7D838, activate)
end

function stopAnimForCamera()
    local phoneData = EnsurePhoneData()
    SetTimeout(400, function()
        if phoneData.AnimationData.lib and phoneData.AnimationData.anim then
            StopAnimTask(PlayerPedId(), phoneData.AnimationData.lib, phoneData.AnimationData.anim, 2.5)
        end
        deletePhone()
        phoneData.AnimationData.lib = nil
        phoneData.AnimationData.anim = nil
    end)
end

function startAnimForCamera()
    local phoneData = EnsurePhoneData()
    if not phoneData.CallData.InCall then
        DoPhoneAnimation('cellphone_text_in')
    else
        DoPhoneAnimation('cellphone_call_to_text')
    end
end
