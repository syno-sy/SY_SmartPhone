local notificationIdCounter = 0

function ToCleanString(value)
    if value == nil then return nil end
    local text = tostring(value):gsub('^%s+', ''):gsub('%s+$', '')
    return text ~= '' and text or nil
end

function ToOptionalString(value, maxLen)
    local text = ToCleanString(value)
    if not text then return nil end
    if type(maxLen) == 'number' and maxLen > 0 and #text > maxLen then
        text = text:sub(1, maxLen)
    end
    return text
end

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

    local ok, data = pcall(function()
        return lib.callback.await('SY_SmartPhone:server:GetSelfPhoneData', false)
    end)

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
