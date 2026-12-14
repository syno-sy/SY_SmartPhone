local notificationIdCounter = 0

function GetPhoneZone(coords)
    local zone = GetLabelText(GetNameOfZone(coords.x, coords.y, coords.z))
    return zone and zone ~= 'NULL' and zone ~= '' and zone or nil
end

RegisterNUICallback('maps:position', function(_, cb)
    local ped = cache.ped
    if not ped then return cb({}) end
    local coords = GetEntityCoords(ped)
    cb({ x = coords.x, y = coords.y, heading = GetEntityHeading(ped), area = GetPhoneZone(coords) })
end)

-- The area name at a spot picked on the phone map (Events location picker).
RegisterNUICallback('maps:area', function(data, cb)
    local x, y = tonumber(data and data.x), tonumber(data and data.y)
    if not x or not y then return cb({}) end
    local coords = vector3(x, y, GetHeightmapTopZForPosition(x, y))
    cb({ area = GetPhoneZone(coords) or GetPhoneStreet(coords) })
end)

function EnsurePhoneData()
    PhoneData = PhoneData or {}
    PhoneData.isOpen = PhoneData.isOpen == true
    PhoneData.IsDead = PhoneData.IsDead == true
    PhoneData.AnimationData = PhoneData.AnimationData or { lib = nil, anim = nil }
    PhoneData.CallData = PhoneData.CallData or {
        InCall = false,
        CallType = nil,
        AnsweredCall = false,
        TargetData = {},
        CallId = nil
    }
    PhoneData.PlayerData = PhoneData.PlayerData or {}
    PhoneData.PlayerData.charinfo = PhoneData.PlayerData.charinfo or { phone = '' }
    PhoneData.Contacts = type(PhoneData.Contacts) == 'table' and PhoneData.Contacts or {}
    PhoneData.RecentCalls = type(PhoneData.RecentCalls) == 'table' and PhoneData.RecentCalls or {}
    return PhoneData
end

function SyncSelfPhoneData()
    local phoneData = EnsurePhoneData()

    if not (lib and lib.callback and lib.callback.await) then
        return phoneData.PlayerData.charinfo.phone or ''
    end

    local ok, data = pcall(lib.callback.await, 'SY_SmartPhone:server:GetSelfPhoneData', false)

    if not ok or type(data) ~= 'table' then
        return phoneData.PlayerData.charinfo.phone or ''
    end

    if data.number ~= nil then
        local number = tostring(data.number)
        if number ~= '' then
            phoneData.PlayerData.charinfo.phone = number
        end
    end

    if type(data.name) == 'string' and data.name ~= '' then
        phoneData.PlayerData.name = data.name
    end

    return phoneData.PlayerData.charinfo.phone or ''
end

function GenerateNotificationId(prefix)
    notificationIdCounter = notificationIdCounter + 1

    local safePrefix = type(prefix) == 'string' and prefix or 'notif'
    local serverId = GetPlayerServerId(PlayerId()) or 0
    local gameTime = GetGameTimer()
    local randomPart = math.random(1000, 9999)

    return ('%s_%s_%s_%s_%s'):format(
        safePrefix,
        tostring(serverId),
        tostring(gameTime),
        tostring(notificationIdCounter),
        tostring(randomPart)
    )
end

function GetPhoneStreet(coords)
    local streetHash, crossingHash = GetStreetNameAtCoord(coords.x, coords.y, coords.z)
    local street = GetStreetNameFromHashKey(streetHash)
    local crossing = crossingHash ~= 0 and GetStreetNameFromHashKey(crossingHash) or nil

    return street, crossing
end

function HasPhoneItem()
    if not Config.ItemRequired then return true end
    local ok, allowed = pcall(lib.callback.await, 'SY_SmartPhone:server:has_phone', false)
    return ok and allowed == true
end
