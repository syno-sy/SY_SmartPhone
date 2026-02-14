-- island Notification
function islandNotification()
    SendNUIMessage({
        action = 'islandNotification',
        data = {
            title = 'Call',
            message = 'Incoming call',
            iconUrl = './img/app_details/default.png'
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
    print('updateConfig result:', json.encode(data))
    cb({ ok = ok == true })
end)
