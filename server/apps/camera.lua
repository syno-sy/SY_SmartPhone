lib.callback.register('SY_SmartPhone:server:GetCameraWebhook', function()
    if Config.CameraWebHook ~= '' then
        return Config.CameraWebHook
    else
        print(
            'Set your webhook to ensure that your camera will work!!!!!! Set this on line 10 of the server sided script!!!!!')
        return nil
    end
end)
