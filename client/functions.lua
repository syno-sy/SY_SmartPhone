local notificationIdCounter = 0

--- Read the localized GTA zone at the supplied position.
---@param coords vector3 World coordinates.
---@return string?
function GetPhoneZone(coords)
    local zone = GetLabelText(GetNameOfZone(coords.x, coords.y, coords.z))
    return zone and zone ~= 'NULL' and zone ~= '' and zone or nil
end

---@param cb SYNuiReply
RegisterNUICallback('maps:position', function(_, cb)
    local ped = cache.ped
    if not ped then return cb({}) end
    local coords = GetEntityCoords(ped)
    cb({ x = coords.x, y = coords.y, heading = GetEntityHeading(ped), area = GetPhoneZone(coords) })
end)

-- The area name at a spot picked on the phone map (Events location picker).
---@param data table
---@param cb SYNuiReply
RegisterNUICallback('maps:area', function(data, cb)
    local x, y = tonumber(data and data.x), tonumber(data and data.y)
    if not x or not y then return cb({}) end
    local coords = vector3(x, y, GetHeightmapTopZForPosition(x, y))
    cb({ area = GetPhoneZone(coords) or GetPhoneStreet(coords) })
end)

--- Initialize missing client state while preserving the active session.
---@return SYPhoneState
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

--- Refresh the local character name and number from the server.
---@return string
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

--- Build a session-specific notification key for the UI.
---@param prefix? string
---@return string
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

--- Resolve the street and optional crossing at a world position.
---@param coords vector3 World coordinates.
---@return string street, string? crossing
function GetPhoneStreet(coords)
    local streetHash, crossingHash = GetStreetNameAtCoord(coords.x, coords.y, coords.z)
    local street = GetStreetNameFromHashKey(streetHash)
    local crossing = crossingHash ~= 0 and GetStreetNameFromHashKey(crossingHash) or nil

    return street, crossing
end

---@return boolean
function HasPhoneItem()
    if not Config.ItemRequired then return true end
    local ok, allowed, itemName = pcall(lib.callback.await, 'SY_SmartPhone:server:has_phone', false)
    -- The case colour of the phone in use: the frame on screen and the prop in the player's hand.
    local phoneCase = ok and GetPhoneCase(itemName) or nil
    if phoneCase ~= PhoneData.phoneCase then
        SendNUIMessage({ action = 'phone:case', data = { case = phoneCase, choose = false } })
    end
    PhoneData.phoneCase = phoneCase
    return ok and allowed == true
end
