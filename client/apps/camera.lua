local frontCam = false

RegisterNuiCallback('takePhoto', function(_, cb)
    StopAnimForCamera()
    SetNuiFocus(false, false)
    CreateMobilePhone(1)
    CellCamActivate(true, true)
    local takePhoto = true
    while takePhoto do
        if IsControlJustPressed(1, 27) then
            frontCam = not frontCam
            CellFrontCamActivate(frontCam)
        elseif IsControlJustPressed(1, 177) then
            DestroyMobilePhone()
            CellCamActivate(false, false)
            cb(json.encode({ url = nil }))
            -- OpenNui(true)
            break
        elseif IsControlJustPressed(1, 176) then
            local hook = lib.callback.await('SY_SmartPhone:server:GetCameraWebhook', false)
            if not hook then
                ShowNotification('No webhook found!', 'error', false, false, 3000)
                return
            end
            exports['screenshot-basic']:requestScreenshotUpload(tostring(hook), 'files[]', function(data)
                local image = json.decode(data)
                DestroyMobilePhone()
                CellCamActivate(false, false)
                TriggerServerEvent('qb-phone:server:addImageToGallery', image.attachments[1].proxy_url)
                Wait(400)
                print(json.encode(image.attachments[1].proxy_url))
                cb(json.encode(image.attachments[1].proxy_url))
                takePhoto = false
            end)
        end
        HideHudComponentThisFrame(7)
        HideHudComponentThisFrame(8)
        HideHudComponentThisFrame(9)
        HideHudComponentThisFrame(6)
        HideHudComponentThisFrame(19)
        HideHudAndRadarThisFrame()
        EnableAllControlActions(0)
        Wait(0)
    end
    Wait(1000)
    SetNuiFocus(true, true)
    StartAnimForCamera()
end)


function CellFrontCamActivate(activate)
    return Citizen.InvokeNative(0x2491A93618B7D838, activate)
end

function StopAnimForCamera()
    SetTimeout(400, function()
        StopAnimTask(PlayerPedId(), PhoneData.AnimationData.lib, PhoneData.AnimationData.anim, 2.5)
        deletePhone()
        PhoneData.AnimationData.lib = nil
        PhoneData.AnimationData.anim = nil
    end)
end

function StartAnimForCamera()
    if not PhoneData.CallData.InCall then
        DoPhoneAnimation('cellphone_text_in')
    else
        DoPhoneAnimation('cellphone_call_to_text')
    end
end
