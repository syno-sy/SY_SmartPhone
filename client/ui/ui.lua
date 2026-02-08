local SetResourceKvp       = SetResourceKvp
local GetResourceKvpString = GetResourceKvpString
local json_encode          = json.encode
local json_decode          = json.decode

-- KVP keys
local KVP_PHONE_POS        = 'sy_phone_ui_pos'


--island Notification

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

RegisterNUICallback('setPhonePosition', function(data, cb)
    SendNUIMessage({
        action = 'setPhonePosition',
        data = {
            isDraggable = true
        }
    })
    cb('ok')
end)


-- Phone Position Handler
local function saveUiPosition(kvpKey, x, y)
    SetResourceKvp(kvpKey, json_encode({ x = x, y = y }))
end

local function loadUiPosition(kvpKey)
    local posStr = GetResourceKvpString(kvpKey)
    if not posStr then return nil end

    local pos = json_decode(posStr)
    if not pos or not pos.x or not pos.y then return nil end

    return pos
end

RegisterNUICallback('setPhonePositionData', function(data, cb)
    print('Saving phone position:', data.x, data.y)
    saveUiPosition(KVP_PHONE_POS, data.x, data.y)
    cb('ok')
end)

RegisterNUICallback('getPhonePosition', function(_, cb)
    cb(1)

    local pos = loadUiPosition(KVP_PHONE_POS)
    if not pos then return end

    SendNUIMessage({
        action = 'getPhonePosition',
        data = {
            x = pos.x,
            y = pos.y
        }
    })
end)


-- Phone wallpaper
local key = "wallpaperSrc"

RegisterNUICallback("wallpaper:get", function(_, cb)
    local src = GetResourceKvpString(key)
    cb({ src = src })
end)

RegisterNUICallback("wallpaper:set", function(data, cb)
    if data and data.src then
        SetResourceKvp(key, tostring(data.src))
    end
    cb({ ok = true })
end)
