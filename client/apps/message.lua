local toOptionalString = ToOptionalString
local normalizeLimit = NormalizeLimit
local normalizeTimestamp = NormalizeTimestamp
local normalizeChannelType = NormalizeChannelType
local normalizeMessageType = NormalizeMessageType
local normalizeBoolean = NormalizeMessageFlag

--- Normalize one message for the browser inbox.
---@param raw any
---@return table?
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

    local messageType = normalizeMessageType(raw.type)
    return {
        id = id,
        channel_id = channelId,
        sender_phone = senderPhone,
        content = toOptionalString(raw.content, MessageContentLimit(messageType)),
        type = messageType,
        is_deleted = normalizeBoolean(raw.is_deleted) and 1 or 0,
        created_at = normalizeTimestamp(raw.created_at),
        reply_to_id = tonumber(raw.reply_to_id or raw.replyToId),
        forwarded = normalizeBoolean(raw.forwarded) and 1 or 0,
        reactions = type(raw.reactions) == 'table' and raw.reactions or {}
    }
end

---@param rawMessages table
---@return table[]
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

    ---@param a table
    ---@param b table
    ---@return boolean
    table.sort(messages, function(a, b)
        if a.id == b.id then
            return a.created_at < b.created_at
        end

        return a.id < b.id
    end)

    return messages
end

---@param raw any
---@return table?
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
        last_message = toOptionalString(raw.last_message, MessageContentLimit('text')),
        last_message_type = raw.last_message_type and normalizeMessageType(raw.last_message_type) or nil,
        last_message_deleted = normalizeBoolean(raw.last_message_deleted) and 1 or 0,
        last_message_at = normalizeTimestamp(raw.last_message_at or raw.created_at),
        created_at = normalizeTimestamp(raw.created_at),
        unread = unread,
        member_count = math.max(0, math.floor(tonumber(raw.member_count) or 0))
    }
end

---@param rawChannels table
---@return table[]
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

    ---@param a table
    ---@param b table
    ---@return boolean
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

---@param channels table
---@return number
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

---@return table, SYPhoneState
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

-- The inbox fields every server reply carries: channels, unread total and own number.
--- Normalize the channel list, unread count and local phone number.
---@param response table
---@param fallbackSelf? SYPhoneNumber
---@return table[] channels, integer totalUnread, SYPhoneNumber? selfPhone
local function readInbox(response, fallbackSelf)
    local channels = normalizeChannels(response.channels)
    local totalUnread = math.max(0, math.floor(tonumber(response.totalUnread) or countUnread(channels)))
    return channels, totalUnread, toOptionalString(response.selfPhone, 50) or fallbackSelf
end

---@param channels table
---@param totalUnread integer
---@param selfPhone? SYPhoneNumber
---@return table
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

---@param state table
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

---@param state table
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

---@param limit? integer
---@return table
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

    local channels, totalUnread, selfPhone = readInbox(response, state.selfPhone)

    return {
        ok = response.ok ~= false,
        channels = channels,
        totalUnread = totalUnread,
        selfPhone = selfPhone,
        error = toOptionalString(response.error, 250)
    }
end

---@param limit? integer
---@param shouldPush? boolean
---@return table
local function refreshChannels(limit, shouldPush)
    local response = fetchChannelsFromServer(limit)
    local state = ensureMessageState()
    if response.ok ~= false then
        state = setChannelState(response.channels, response.totalUnread, response.selfPhone)
        if shouldPush then pushChannelsToNui(state) end
    end

    return {
        ok = response.ok,
        channels = state.channels,
        totalUnread = state.totalUnread,
        selfPhone = state.selfPhone,
        error = response.error
    }
end

---@param channelId integer Conversation ID.
---@param limit integer
---@param markRead boolean
---@return table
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
    if response.ok == false then return response end

    local channels, totalUnread, selfPhone = readInbox(response, state.selfPhone)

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

---@param payload table
local function sendMessageNotification(payload)
    local data = type(payload) == 'table' and payload or {}
    if data.notify ~= true then
        return
    end

    local message = toOptionalString(data.preview, 500) or 'You received a new message.'
    local senderPhone = toOptionalString(data.senderPhone, 120)
    -- Saved contact name when there is one (phone.lua defines the lookup).
    local senderName = senderPhone
    if senderPhone and type(GetPhoneContactName) == 'function' then
        senderName = GetPhoneContactName(senderPhone) or senderPhone
    end

    local title = senderName or 'Messages'
    local groupName = toOptionalString(data.groupName, 60)
    if groupName then
        title = groupName
        if senderName then
            message = ('%s: %s'):format(senderName, message)
        end
    end

    phoneNotification(title, message, 'message', nil, 'message', data.notificationId)
end

---@param payload table
local function refreshAfterServerEvent(payload)
    local updated = refreshChannels(120, true)

    SendNUIMessage({
        action = 'message:refresh',
        data = {
            channelId = math.floor(tonumber(type(payload) == 'table' and payload.channelId or 0) or 0),
            totalUnread = updated.totalUnread
        }
    })

    sendMessageNotification(payload)
end

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('message:getChannels', function(data, cb)
    local payload = type(data) == 'table' and data or {}
    local response = refreshChannels(payload.limit, false)

    cb({
        ok = response.ok ~= false,
        channels = response.channels,
        totalUnread = response.totalUnread,
        selfPhone = response.selfPhone,
        error = response.error
    })
end)

---@param data table
---@param cb SYNuiReply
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

    if response.ok ~= false then
        pushChannelsToNui(state)
    end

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

---@param data table
---@param cb SYNuiReply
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

-- Calls a server callback that writes a message and answers the NUI with the
-- updated channel and thread.
---@param callbackName string
---@param payload table
---@param cb SYNuiReply
local function sendThroughServer(callbackName, payload, cb)
    if not (lib and lib.callback and lib.callback.await) then
        cb({
            ok = false,
            error = 'Messaging backend is unavailable.'
        })
        return
    end

    local ok, response = pcall(function()
        return lib.callback.await(callbackName, false, payload)
    end)

    if not ok or type(response) ~= 'table' or response.ok ~= true then
        cb({
            ok = false,
            error = ok and type(response) == 'table' and toOptionalString(response.error, 250) or 'Failed to send message.'
        })
        return
    end

    local state = setChannelState(readInbox(response))
    pushChannelsToNui(state)

    cb({
        ok = true,
        message = normalizeMessageRow(response.message),
        channel = normalizeChannelRow(response.channel),
        channelId = tonumber(response.channelId),
        channels = state.channels,
        messages = normalizeMessages(response.messages),
        totalUnread = state.totalUnread,
        selfPhone = state.selfPhone,
        balance = tonumber(response.balance)
    })
end

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('message:send', function(data, cb)
    sendThroughServer('SY_SmartPhone:server:message:Send', type(data) == 'table' and data or {}, cb)
end)

-- Sends the player's current position; the street name is read here because
-- only the client can resolve it.
---@param data table
---@param cb SYNuiReply
RegisterNUICallback('message:sendLocation', function(data, cb)
    if not Config.Maps.FriendLocationSharing then
        cb({ ok = false })
        return
    end
    local payload = type(data) == 'table' and data or {}
    local coords = GetEntityCoords(PlayerPedId())
    local street, crossing = GetPhoneStreet(coords)

    sendThroughServer('SY_SmartPhone:server:message:Send', {
        channelId = payload.channelId,
        targetPhone = payload.targetPhone,
        type = 'location',
        content = json.encode({
            x = coords.x,
            y = coords.y,
            z = coords.z,
            street = street ~= '' and street or nil,
            area = GetPhoneZone(coords) or crossing
        })
    }, cb)
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('message:markLocation', function(data, cb)
    local x = tonumber(type(data) == 'table' and data.x)
    local y = tonumber(type(data) == 'table' and data.y)
    if not x or not y then
        cb({ ok = false })
        return
    end

    SetNewWaypoint(x + 0.0, y + 0.0)
    cb({ ok = true })
end)

---@param cb SYNuiReply
RegisterNUICallback('message:getBalance', function(_, cb)
    local ok, response = pcall(lib.callback.await, 'SY_SmartPhone:server:message:GetBalance', false)
    cb(ok and type(response) == 'table' and response or { ok = false })
end)

---@param cb SYNuiReply
RegisterNUICallback('bank:getData', function(_, cb)
    local ok, response = pcall(lib.callback.await, 'SY_SmartPhone:server:bank:GetData', false)
    cb(ok and type(response) == 'table' and response or { ok = false })
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('bank:transfer', function(data, cb)
    local payload = type(data) == 'table' and data or {}
    local ok, response = pcall(lib.callback.await, 'SY_SmartPhone:server:bank:Transfer', false, {
        target = payload.target,
        amount = payload.amount
    })
    cb(ok and type(response) == 'table' and response or { ok = false })
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('message:sendMoney', function(data, cb)
    local payload = type(data) == 'table' and data or {}
    sendThroughServer('SY_SmartPhone:server:message:SendMoney', {
        channelId = payload.channelId,
        targetPhone = payload.targetPhone,
        amount = payload.amount,
        kind = payload.kind
    }, cb)
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('message:deleteMessage', function(data, cb)
    local payload = type(data) == 'table' and data or {}
    sendThroughServer('SY_SmartPhone:server:message:DeleteMessage', { messageId = payload.messageId }, cb)
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('message:react', function(data, cb)
    local payload = type(data) == 'table' and data or {}
    sendThroughServer('SY_SmartPhone:server:message:React', { messageId = payload.messageId, emoji = payload.emoji }, cb)
end)

---@param cb SYNuiReply
RegisterNUICallback('message:gifConfig', function(_, cb)
    local gif = Config.Gif or {}
    cb({ enable = gif.enable ~= false and GlobalState.phoneGifReady == true, provider = gif.provider })
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('message:searchGifs', function(data, cb)
    local query = type(data) == 'table' and data.query or ''
    local ok, response = pcall(lib.callback.await, 'SY_SmartPhone:server:gif:search', false, query)
    cb(ok and type(response) == 'table' and response or { ok = false, error = 'Could not load GIFs.' })
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('message:deleteChannels', function(data, cb)
    local payload = type(data) == 'table' and data or {}
    local ids = {}
    if type(payload.channelIds) == 'table' then
        for _, value in ipairs(payload.channelIds) do
            local id = math.floor(tonumber(value) or 0)
            if id > 0 then ids[#ids + 1] = id end
        end
    end

    local ok, response = pcall(lib.callback.await, 'SY_SmartPhone:server:message:DeleteChannels', false, {
        channelIds = ids
    })
    if not ok or type(response) ~= 'table' or response.ok ~= true then
        cb({ ok = false, error = 'Failed to delete conversations.' })
        return
    end

    local state = setChannelState(response.channels, response.totalUnread, response.selfPhone)
    pushChannelsToNui(state)
    cb({
        ok = true,
        channels = state.channels,
        totalUnread = state.totalUnread,
        selfPhone = state.selfPhone
    })
end)

-- Group calls pass their payload to the server and refresh the inbox when the
-- answer carries the channel list.
---@param nuiName string
---@param callbackName string
local function forwardToServer(nuiName, callbackName)
    ---@param data table
    ---@param cb SYNuiReply
    RegisterNUICallback(nuiName, function(data, cb)
        local ok, response = pcall(lib.callback.await, callbackName, false, type(data) == 'table' and data or {})
        if not ok or type(response) ~= 'table' then
            cb({ ok = false, error = 'Request failed.' })
            return
        end

        if response.ok == true and type(response.channels) == 'table' then
            local state = setChannelState(response.channels, response.totalUnread, response.selfPhone)
            pushChannelsToNui(state)
            response.channels = state.channels
        end
        if type(response.channel) == 'table' then
            response.channel = normalizeChannelRow(response.channel)
        end
        cb(response)
    end)
end

forwardToServer('message:openPrivate', 'SY_SmartPhone:server:message:OpenPrivate')
forwardToServer('message:createGroup', 'SY_SmartPhone:server:message:CreateGroup')
forwardToServer('message:getGroupInfo', 'SY_SmartPhone:server:message:GetGroupInfo')
forwardToServer('message:updateGroup', 'SY_SmartPhone:server:message:UpdateGroup')
forwardToServer('message:addGroupMembers', 'SY_SmartPhone:server:message:AddGroupMembers')
forwardToServer('message:removeGroupMember', 'SY_SmartPhone:server:message:RemoveGroupMember')
forwardToServer('message:leaveGroup', 'SY_SmartPhone:server:message:LeaveGroup')
forwardToServer('message:deleteGroup', 'SY_SmartPhone:server:message:DeleteGroup')
forwardToServer('message:forward', 'SY_SmartPhone:server:message:Forward')

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('message:payRequest', function(data, cb)
    local payload = type(data) == 'table' and data or {}
    sendThroughServer('SY_SmartPhone:server:message:PayRequest', { messageId = payload.messageId }, cb)
end)

---@param payload table
RegisterNetEvent('SY_SmartPhone:client:message:refresh', function(payload)
    refreshAfterServerEvent(payload)
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('message:shareContact', function(data, cb)
    local target = type(data) == 'table' and data.targetServerId
    local ok, success = pcall(lib.callback.await, 'SY_SmartPhone:server:message:ShareContact', false, target)
    cb({ ok = ok and success == true })
end)

CreateThread(function()
    Wait(1000)
    refreshChannels(80, true)
end)

RegisterNetEvent(Config.Framework == 'esx' and 'esx:playerLoaded' or 'QBCore:Client:OnPlayerLoaded', function()
    CreateThread(function()
        Wait(500)
        refreshChannels(80, true)
    end)
end)
