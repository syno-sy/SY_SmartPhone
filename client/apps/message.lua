local function toCleanString(value)
    if value == nil then
        return nil
    end

    local text = tostring(value):gsub('^%s+', ''):gsub('%s+$', '')
    if text == '' then
        return nil
    end

    return text
end

local function toOptionalString(value, maxLen)
    local text = toCleanString(value)
    if not text then
        return nil
    end

    if type(maxLen) == 'number' and maxLen > 0 and #text > maxLen then
        text = text:sub(1, maxLen)
    end

    return text
end

local function normalizeLimit(value, minValue, maxValue, fallback)
    local safeMin = tonumber(minValue) or 1
    local safeMax = tonumber(maxValue) or 100
    local safeFallback = tonumber(fallback) or safeMax

    local parsed = math.floor(tonumber(value) or safeFallback)
    if parsed < safeMin then
        parsed = safeMin
    elseif parsed > safeMax then
        parsed = safeMax
    end

    return parsed
end

local function normalizeTimestamp(value)
    local text = toCleanString(value)
    if not text then
        return os.date('!%Y-%m-%dT%H:%M:%SZ')
    end

    if text:find('T', 1, true) then
        return text
    end

    return (text:gsub(' ', 'T', 1))
end

local function normalizeChannelType(value)
    local text = toCleanString(value)
    if not text then
        return 'private'
    end

    text = text:lower()
    if text == 'group' then
        return 'group'
    end

    return 'private'
end

local function normalizeMessageType(value)
    local text = toCleanString(value)
    if not text then
        return 'text'
    end

    text = text:lower()
    if text == 'media' or text == 'audio' or text == 'file' or text == 'audiofile' or text == 'contact' or text == 'location' or text == 'money' or text == 'notes' then
        return text
    end

    return 'text'
end

local function normalizeBoolean(value)
    if value == true then
        return true
    end

    if value == false or value == nil then
        return false
    end

    local asNumber = tonumber(value)
    if asNumber ~= nil then
        return asNumber >= 1
    end

    local asText = toCleanString(value)
    if asText then
        asText = asText:lower()
        return asText == '1' or asText == 'true' or asText == 'yes' or asText == 'on'
    end

    return false
end

local function normalizeMessageRow(raw)
    if type(raw) ~= 'table' then
        return nil
    end

    local id = math.floor(tonumber(raw.id) or 0)
    local channelId = math.floor(tonumber(raw.channel_id or raw.channelId) or 0)
    local senderPhone = toOptionalString(raw.sender_phone or raw.senderPhone, 50)

    if id < 1 or channelId < 1 or not senderPhone then
        return nil
    end

    return {
        id = id,
        channel_id = channelId,
        sender_phone = senderPhone,
        content = toOptionalString(raw.content, 3000),
        type = normalizeMessageType(raw.type),
        is_deleted = normalizeBoolean(raw.is_deleted) and 1 or 0,
        created_at = normalizeTimestamp(raw.created_at),
        reply_to_id = tonumber(raw.reply_to_id or raw.replyToId),
        forwarded = normalizeBoolean(raw.forwarded) and 1 or 0
    }
end

local function normalizeMessages(rawMessages)
    if type(rawMessages) ~= 'table' then
        return {}
    end

    local messages = {}
    for _, value in pairs(rawMessages) do
        local normalized = normalizeMessageRow(value)
        if normalized then
            messages[#messages + 1] = normalized
        end
    end

    table.sort(messages, function(a, b)
        if a.id == b.id then
            return a.created_at < b.created_at
        end

        return a.id < b.id
    end)

    return messages
end

local function normalizeChannelRow(raw)
    if type(raw) ~= 'table' then
        return nil
    end

    local id = math.floor(tonumber(raw.id) or 0)
    if id < 1 then
        return nil
    end

    local unread = math.max(0, math.floor(tonumber(raw.unread) or 0))

    return {
        id = id,
        type = normalizeChannelType(raw.type),
        name = toOptionalString(raw.name, 120),
        avatar = toOptionalString(raw.avatar, 255),
        last_message = toOptionalString(raw.last_message, 3000),
        last_message_at = normalizeTimestamp(raw.last_message_at or raw.created_at),
        created_at = normalizeTimestamp(raw.created_at),
        unread = unread
    }
end

local function normalizeChannels(rawChannels)
    if type(rawChannels) ~= 'table' then
        return {}
    end

    local channels = {}
    for _, value in pairs(rawChannels) do
        local normalized = normalizeChannelRow(value)
        if normalized then
            channels[#channels + 1] = normalized
        end
    end

    table.sort(channels, function(a, b)
        local aTime = tostring(a.last_message_at or a.created_at or '')
        local bTime = tostring(b.last_message_at or b.created_at or '')
        if aTime == bTime then
            return a.id > b.id
        end

        return aTime > bTime
    end)

    return channels
end

local function countUnread(channels)
    if type(channels) ~= 'table' then
        return 0
    end

    local total = 0
    for i = 1, #channels do
        total = total + math.max(0, math.floor(tonumber(channels[i].unread) or 0))
    end

    return total
end

local function ensureMessageState()
    local phoneData = EnsurePhoneData()
    local state = type(phoneData.Messages) == 'table' and phoneData.Messages or {}

    state.channels = type(state.channels) == 'table' and state.channels or {}
    state.totalUnread = math.max(0, math.floor(tonumber(state.totalUnread) or 0))
    state.selfPhone = toOptionalString(state.selfPhone, 50)

    local fallbackPhone = phoneData.PlayerData and phoneData.PlayerData.charinfo and phoneData.PlayerData.charinfo.phone or nil
    if not state.selfPhone then
        state.selfPhone = toOptionalString(fallbackPhone, 50) or tostring(GetPlayerServerId(PlayerId()) or '')
    end

    phoneData.Messages = state
    return state, phoneData
end

local function setChannelState(channels, totalUnread, selfPhone)
    local state = ensureMessageState()

    state.channels = normalizeChannels(channels)
    state.totalUnread = math.max(0, math.floor(tonumber(totalUnread) or countUnread(state.channels)))

    local normalizedSelf = toOptionalString(selfPhone, 50)
    if normalizedSelf then
        state.selfPhone = normalizedSelf
    end

    return state
end

local function pushUnreadToNui(state)
    local messageState = type(state) == 'table' and state or ensureMessageState()
    SendNUIMessage({
        action = 'message:unreadUpdate',
        data = {
            total = messageState.totalUnread,
            channels = messageState.channels
        }
    })
end

local function pushChannelsToNui(state)
    local messageState = type(state) == 'table' and state or ensureMessageState()
    SendNUIMessage({
        action = 'message:channelsUpdate',
        data = {
            channels = messageState.channels,
            totalUnread = messageState.totalUnread,
            selfPhone = messageState.selfPhone
        }
    })

    pushUnreadToNui(messageState)
end

local function fetchChannelsFromServer(limit)
    local state = ensureMessageState()

    if not (lib and lib.callback and lib.callback.await) then
        return {
            ok = true,
            channels = state.channels,
            totalUnread = state.totalUnread,
            selfPhone = state.selfPhone
        }
    end

    local safeLimit = normalizeLimit(limit, 1, 200, 80)

    local ok, response = pcall(function()
        return lib.callback.await('SY_SmartPhone:server:message:GetChannels', false, {
            limit = safeLimit
        })
    end)

    if not ok or type(response) ~= 'table' then
        return {
            ok = false,
            error = 'Failed to fetch channels.',
            channels = state.channels,
            totalUnread = state.totalUnread,
            selfPhone = state.selfPhone
        }
    end

    local channels = normalizeChannels(response.channels)
    local totalUnread = math.max(0, math.floor(tonumber(response.totalUnread) or countUnread(channels)))
    local selfPhone = toOptionalString(response.selfPhone, 50) or state.selfPhone

    return {
        ok = response.ok ~= false,
        channels = channels,
        totalUnread = totalUnread,
        selfPhone = selfPhone,
        error = toOptionalString(response.error, 250)
    }
end

local function refreshChannels(limit, shouldPush)
    local response = fetchChannelsFromServer(limit)
    local state = setChannelState(response.channels, response.totalUnread, response.selfPhone)

    if shouldPush == true then
        pushChannelsToNui(state)
    end

    return {
        ok = response.ok,
        channels = state.channels,
        totalUnread = state.totalUnread,
        selfPhone = state.selfPhone,
        error = response.error
    }
end

local function fetchMessagesFromServer(channelId, limit, markRead)
    local state = ensureMessageState()

    if not (lib and lib.callback and lib.callback.await) then
        return {
            ok = true,
            channel = nil,
            messages = {},
            channels = state.channels,
            totalUnread = state.totalUnread,
            selfPhone = state.selfPhone
        }
    end

    local safeChannelId = math.floor(tonumber(channelId) or 0)
    if safeChannelId < 1 then
        return {
            ok = false,
            error = 'Invalid channel.'
        }
    end

    local safeLimit = normalizeLimit(limit, 1, 600, 300)

    local ok, response = pcall(function()
        return lib.callback.await('SY_SmartPhone:server:message:GetMessages', false, {
            channelId = safeChannelId,
            limit = safeLimit,
            markRead = markRead == true
        })
    end)

    if not ok or type(response) ~= 'table' then
        return {
            ok = false,
            error = 'Failed to fetch messages.'
        }
    end

    local channels = normalizeChannels(response.channels)
    local totalUnread = math.max(0, math.floor(tonumber(response.totalUnread) or countUnread(channels)))
    local selfPhone = toOptionalString(response.selfPhone, 50) or state.selfPhone

    local channel = normalizeChannelRow(response.channel)
    local messages = normalizeMessages(response.messages)

    setChannelState(channels, totalUnread, selfPhone)

    return {
        ok = response.ok ~= false,
        channel = channel,
        messages = messages,
        channels = channels,
        totalUnread = totalUnread,
        selfPhone = selfPhone,
        error = toOptionalString(response.error, 250)
    }
end

local function sendMessageNotification(payload)
    local data = type(payload) == 'table' and payload or {}
    if data.notify ~= true then
        return
    end

    local message = toOptionalString(data.preview, 500) or 'You received a new message.'
    local title = toOptionalString(data.senderPhone, 120) or 'Messages'

    SendNUIMessage({
        action = 'phoneNotification',
        data = {
            visible = true,
            id = type(GenerateNotificationId) == 'function' and GenerateNotificationId('message') or nil,
            title = title,
            message = message,
            iconUrl = 'messages',
            appId = 'message',
            durationMs = 7000
        }
    })
end

local function refreshAfterServerEvent(payload)
    local updated = refreshChannels(80, true)

    SendNUIMessage({
        action = 'message:refresh',
        data = {
            channelId = math.floor(tonumber(type(payload) == 'table' and payload.channelId or 0) or 0),
            totalUnread = updated.totalUnread
        }
    })

    sendMessageNotification(payload)
end

RegisterNUICallback('message:getChannels', function(data, cb)
    local payload = type(data) == 'table' and data or {}
    local response = refreshChannels(payload.limit, true)

    cb({
        ok = response.ok ~= false,
        channels = response.channels,
        totalUnread = response.totalUnread,
        selfPhone = response.selfPhone,
        error = response.error
    })
end)

RegisterNUICallback('message:getMessages', function(data, cb)
    local payload = type(data) == 'table' and data or {}
    local channelId = math.floor(tonumber(payload.channelId or payload.channel_id) or 0)

    if channelId < 1 then
        cb({
            ok = false,
            error = 'Invalid channel.'
        })
        return
    end

    local response = fetchMessagesFromServer(channelId, payload.limit, payload.markRead ~= false)
    local state = ensureMessageState()

    pushChannelsToNui(state)

    cb({
        ok = response.ok ~= false,
        channel = response.channel,
        messages = response.messages,
        channels = state.channels,
        totalUnread = state.totalUnread,
        selfPhone = state.selfPhone,
        error = response.error
    })
end)

RegisterNUICallback('message:markRead', function(data, cb)
    local payload = type(data) == 'table' and data or {}
    local channelId = math.floor(tonumber(payload.channelId or payload.channel_id) or 0)

    if channelId < 1 then
        cb({
            ok = false,
            error = 'Invalid channel.'
        })
        return
    end

    if lib and lib.callback and lib.callback.await then
        pcall(function()
            lib.callback.await('SY_SmartPhone:server:message:MarkRead', false, {
                channelId = channelId
            })
        end)
    end

    local response = refreshChannels(80, true)

    cb({
        ok = response.ok ~= false,
        channels = response.channels,
        totalUnread = response.totalUnread,
        selfPhone = response.selfPhone,
        error = response.error
    })
end)

RegisterNUICallback('message:send', function(data, cb)
    local payload = type(data) == 'table' and data or {}

    if not (lib and lib.callback and lib.callback.await) then
        cb({
            ok = false,
            error = 'Messaging backend is unavailable.'
        })
        return
    end

    local ok, response = pcall(function()
        return lib.callback.await('SY_SmartPhone:server:message:Send', false, payload)
    end)

    if not ok or type(response) ~= 'table' then
        cb({
            ok = false,
            error = 'Failed to send message.'
        })
        return
    end

    local channels = normalizeChannels(response.channels)
    local totalUnread = math.max(0, math.floor(tonumber(response.totalUnread) or countUnread(channels)))
    local selfPhone = toOptionalString(response.selfPhone, 50)

    local state = setChannelState(channels, totalUnread, selfPhone)
    pushChannelsToNui(state)

    cb({
        ok = response.ok == true,
        error = toOptionalString(response.error, 250),
        message = normalizeMessageRow(response.message),
        channel = normalizeChannelRow(response.channel),
        channels = state.channels,
        messages = normalizeMessages(response.messages),
        totalUnread = state.totalUnread,
        selfPhone = state.selfPhone
    })
end)

RegisterNetEvent('SY_SmartPhone:client:message:refresh', function(payload)
    refreshAfterServerEvent(payload)
end)

CreateThread(function()
    Wait(1000)
    refreshChannels(80, true)
end)

RegisterNetEvent('esx:playerLoaded', function()
    CreateThread(function()
        Wait(500)
        refreshChannels(80, true)
    end)
end)
