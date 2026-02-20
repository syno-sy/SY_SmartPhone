local ESX = exports['es_extended']:getSharedObject()

local DEFAULT_CHANNELS_TABLE = 'sy_smartphone_message_channels'
local DEFAULT_MEMBERS_TABLE = 'sy_smartphone_message_members'
local DEFAULT_MESSAGES_TABLE = 'sy_smartphone_messages'

local CHANNELS_TABLE = DEFAULT_CHANNELS_TABLE
local MEMBERS_TABLE = DEFAULT_MEMBERS_TABLE
local MESSAGES_TABLE = DEFAULT_MESSAGES_TABLE

local invalidPhoneColumns = {}
local disableDbPhoneLookup = false
local phoneCache = {}

local ALLOWED_CHANNEL_TYPES = {
    private = true,
    group = true
}

local ALLOWED_MESSAGE_TYPES = {
    text = true,
    media = true,
    audio = true,
    file = true,
    audiofile = true,
    contact = true,
    location = true,
    money = true,
    notes = true
}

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

local function toPhoneKey(value)
    local text = toCleanString(value)
    if not text then
        return nil
    end

    local digitsOnly = text:gsub('%D', '')
    if digitsOnly ~= '' then
        return digitsOnly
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

local function sanitizeTableName(value, fallback)
    if type(value) ~= 'string' or value == '' then
        return fallback
    end

    if value:match('^[%w_]+$') then
        return value
    end

    print(('[SY_SmartPhone] Invalid table name "%s". Using fallback "%s".'):format(value, fallback))
    return fallback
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

local function normalizeChannelType(value)
    local channelType = toCleanString(value)
    if not channelType then
        return 'private'
    end

    channelType = channelType:lower()
    if ALLOWED_CHANNEL_TYPES[channelType] then
        return channelType
    end

    return 'private'
end

local function normalizeMessageType(value)
    local messageType = toCleanString(value)
    if not messageType then
        return 'text'
    end

    messageType = messageType:lower()
    if ALLOWED_MESSAGE_TYPES[messageType] then
        return messageType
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

local function getPlayerIdentifier(src)
    local xPlayer = ESX.GetPlayerFromId(src)
    if xPlayer then
        if type(xPlayer.identifier) == 'string' and xPlayer.identifier ~= '' then
            return xPlayer.identifier
        end

        if type(xPlayer.getIdentifier) == 'function' then
            local ok, identifier = pcall(xPlayer.getIdentifier, xPlayer)
            if ok and type(identifier) == 'string' and identifier ~= '' then
                return identifier
            end
        end
    end

    for _, identifier in ipairs(GetPlayerIdentifiers(src)) do
        if identifier:find('license:', 1, true) == 1 then
            return identifier
        end
    end

    return nil
end

local function getPhoneColumnCandidates()
    local seen = {}
    local columns = {}

    local function addCandidate(column)
        local clean = toCleanString(column)
        if not clean or seen[clean] then
            return
        end

        seen[clean] = true
        columns[#columns + 1] = clean
    end

    addCandidate(Config.PhoneNumberColumn)
    addCandidate(Config.PhoneColumn)
    addCandidate('phone_number')
    addCandidate('phone')

    return columns
end

local function readPhoneFromDatabase(identifier)
    if disableDbPhoneLookup then
        return nil
    end

    for _, column in ipairs(getPhoneColumnCandidates()) do
        if not invalidPhoneColumns[column] then
            local sql = ('SELECT `%s` AS `phone` FROM `users` WHERE `identifier` = ? LIMIT 1'):format(column)
            local ok, rowOrErr = pcall(function()
                return MySQL.single.await(sql, { identifier })
            end)

            if not ok then
                invalidPhoneColumns[column] = true
                local errorText = tostring(rowOrErr)
                if errorText:find('Table', 1, true) and errorText:find('users', 1, true) then
                    disableDbPhoneLookup = true
                    break
                end
            else
                local row = rowOrErr
                local phone = toCleanString(row and row.phone or nil)
                if phone then
                    return phone
                end
            end
        end
    end

    return nil
end

local function readPhoneFromPlayer(src, xPlayer)
    if not xPlayer then
        return nil
    end

    local directCandidates = {
        xPlayer.phone,
        xPlayer.phoneNumber,
        xPlayer.phone_number
    }

    for i = 1, #directCandidates do
        local phone = toCleanString(directCandidates[i])
        if phone then
            return phone
        end
    end

    if type(xPlayer.get) == 'function' then
        local keys = { 'phone_number', 'phone', 'phoneNumber' }
        for i = 1, #keys do
            local ok, value = pcall(xPlayer.get, xPlayer, keys[i])
            if ok then
                local phone = toCleanString(value)
                if phone then
                    return phone
                end
            end
        end
    end

    local identifier = getPlayerIdentifier(src)
    if not identifier then
        return nil
    end

    return readPhoneFromDatabase(identifier)
end

local function getPhoneBySource(src)
    local identifier = getPlayerIdentifier(src)
    if not identifier then
        return nil
    end

    local cached = phoneCache[identifier]
    if cached then
        return cached
    end

    local xPlayer = ESX.GetPlayerFromId(src)
    local phone = readPhoneFromPlayer(src, xPlayer)
    if phone then
        phoneCache[identifier] = phone
        return phone
    end

    return nil
end

local function getSourceByPhoneNumber(phoneNumber)
    local targetKey = toPhoneKey(phoneNumber)
    if not targetKey then
        return nil
    end

    for _, playerId in ipairs(GetPlayers()) do
        local src = tonumber(playerId)
        if src then
            local phone = getPhoneBySource(src)
            if phone and toPhoneKey(phone) == targetKey then
                return src
            end
        end
    end

    return nil
end

local function countUnread(channels)
    if type(channels) ~= 'table' then
        return 0
    end

    local total = 0
    for i = 1, #channels do
        local channel = channels[i]
        total = total + math.max(0, math.floor(tonumber(channel and channel.unread or 0) or 0))
    end

    return total
end

local function ensureTables()
    MySQL.query.await(([[
        CREATE TABLE IF NOT EXISTS `%s` (
            `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            `type` VARCHAR(16) NOT NULL DEFAULT 'private',
            `name` VARCHAR(120) NULL,
            `avatar` VARCHAR(255) NULL,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            KEY `idx_type_created` (`type`, `created_at`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ]]):format(CHANNELS_TABLE))

    MySQL.query.await(([[
        CREATE TABLE IF NOT EXISTS `%s` (
            `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            `channel_id` BIGINT UNSIGNED NOT NULL,
            `phone_number` VARCHAR(50) NOT NULL,
            `last_read_message_id` BIGINT UNSIGNED NULL DEFAULT NULL,
            `joined_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            UNIQUE KEY `uniq_channel_phone` (`channel_id`, `phone_number`),
            KEY `idx_phone_channel` (`phone_number`, `channel_id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ]]):format(MEMBERS_TABLE))

    MySQL.query.await(([[
        CREATE TABLE IF NOT EXISTS `%s` (
            `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            `channel_id` BIGINT UNSIGNED NOT NULL,
            `sender_phone` VARCHAR(50) NOT NULL,
            `content` TEXT NULL,
            `type` VARCHAR(32) NOT NULL DEFAULT 'text',
            `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
            `reply_to_id` BIGINT UNSIGNED NULL DEFAULT NULL,
            `forwarded` TINYINT(1) NOT NULL DEFAULT 0,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            KEY `idx_channel_created` (`channel_id`, `id`),
            KEY `idx_channel_sender` (`channel_id`, `sender_phone`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ]]):format(MESSAGES_TABLE))
end

local function fetchChannelForPhone(channelId, phoneNumber)
    local safeChannelId = math.floor(tonumber(channelId) or 0)
    if safeChannelId < 1 then
        return nil
    end

    local phone = toCleanString(phoneNumber)
    if not phone then
        return nil
    end

    local row = MySQL.single.await(([[
        SELECT
            `channels`.`id`,
            `channels`.`type`,
            `channels`.`name`,
            `channels`.`avatar`,
            `channels`.`created_at`
        FROM `%s` AS `channels`
        INNER JOIN `%s` AS `member`
            ON `member`.`channel_id` = `channels`.`id`
            AND `member`.`phone_number` = ?
        WHERE `channels`.`id` = ?
        LIMIT 1
    ]]):format(CHANNELS_TABLE, MEMBERS_TABLE), { phone, safeChannelId })

    if type(row) ~= 'table' then
        return nil
    end

    return {
        id = tonumber(row.id) or safeChannelId,
        type = normalizeChannelType(row.type),
        name = toOptionalString(row.name, 120),
        avatar = toOptionalString(row.avatar, 255),
        created_at = normalizeTimestamp(row.created_at)
    }
end

local function fetchChannelsByPhone(phoneNumber, limit)
    local phone = toCleanString(phoneNumber)
    if not phone then
        return {}
    end

    local safeLimit = normalizeLimit(limit, 1, 200, 60)

    local rows = MySQL.query.await(([[
        SELECT
            `channels`.`id`,
            `channels`.`type`,
            `channels`.`name`,
            `channels`.`avatar`,
            `channels`.`created_at`,
            `last_message`.`content` AS `last_message`,
            `last_message`.`created_at` AS `last_message_at`,
            (
                SELECT COUNT(1)
                FROM `%s` AS `unread_message`
                WHERE
                    `unread_message`.`channel_id` = `channels`.`id`
                    AND `unread_message`.`is_deleted` = 0
                    AND `unread_message`.`id` > COALESCE(`member`.`last_read_message_id`, 0)
                    AND `unread_message`.`sender_phone` <> ?
            ) AS `unread_count`
        FROM `%s` AS `channels`
        INNER JOIN `%s` AS `member`
            ON `member`.`channel_id` = `channels`.`id`
        LEFT JOIN `%s` AS `last_message`
            ON `last_message`.`id` = (
                SELECT `inner_message`.`id`
                FROM `%s` AS `inner_message`
                WHERE
                    `inner_message`.`channel_id` = `channels`.`id`
                    AND `inner_message`.`is_deleted` = 0
                ORDER BY `inner_message`.`id` DESC
                LIMIT 1
            )
        WHERE `member`.`phone_number` = ?
        ORDER BY COALESCE(`last_message`.`id`, 0) DESC, `channels`.`id` DESC
        LIMIT ?
    ]]):format(MESSAGES_TABLE, CHANNELS_TABLE, MEMBERS_TABLE, MESSAGES_TABLE, MESSAGES_TABLE), {
        phone,
        phone,
        safeLimit
    }) or {}

    local channels = {}

    for i = 1, #rows do
        local row = rows[i]
        local channelId = tonumber(row.id)
        if channelId and channelId > 0 then
            local lastMessageAt = row.last_message_at or row.created_at
            channels[#channels + 1] = {
                id = channelId,
                type = normalizeChannelType(row.type),
                name = toOptionalString(row.name, 120),
                avatar = toOptionalString(row.avatar, 255),
                last_message = toOptionalString(row.last_message, 3000),
                last_message_at = normalizeTimestamp(lastMessageAt),
                created_at = normalizeTimestamp(row.created_at),
                unread = math.max(0, math.floor(tonumber(row.unread_count) or 0))
            }
        end
    end

    return channels
end

local function fetchMessagesByChannel(channelId, limit)
    local safeChannelId = math.floor(tonumber(channelId) or 0)
    if safeChannelId < 1 then
        return {}
    end

    local safeLimit = normalizeLimit(limit, 1, 600, 300)

    local rows = MySQL.query.await(([[
        SELECT
            `id`,
            `channel_id`,
            `sender_phone`,
            `content`,
            `type`,
            `is_deleted`,
            `created_at`,
            `reply_to_id`,
            `forwarded`
        FROM `%s`
        WHERE `channel_id` = ? AND `is_deleted` = 0
        ORDER BY `id` ASC
        LIMIT ?
    ]]):format(MESSAGES_TABLE), { safeChannelId, safeLimit }) or {}

    local messages = {}
    for i = 1, #rows do
        local row = rows[i]
        messages[#messages + 1] = {
            id = tonumber(row.id) or 0,
            channel_id = tonumber(row.channel_id) or safeChannelId,
            sender_phone = toOptionalString(row.sender_phone, 50) or '',
            content = toOptionalString(row.content, 3000),
            type = normalizeMessageType(row.type),
            is_deleted = tonumber(row.is_deleted) == 1 and 1 or 0,
            created_at = normalizeTimestamp(row.created_at),
            reply_to_id = tonumber(row.reply_to_id),
            forwarded = tonumber(row.forwarded) == 1 and 1 or 0
        }
    end

    return messages
end

local function isChannelMember(channelId, phoneNumber)
    local safeChannelId = math.floor(tonumber(channelId) or 0)
    if safeChannelId < 1 then
        return false
    end

    local phone = toCleanString(phoneNumber)
    if not phone then
        return false
    end

    local row = MySQL.single.await(
        ('SELECT `id` FROM `%s` WHERE `channel_id` = ? AND `phone_number` = ? LIMIT 1'):format(MEMBERS_TABLE),
        { safeChannelId, phone }
    )

    return type(row) == 'table'
end

local function markChannelAsRead(channelId, phoneNumber)
    local safeChannelId = math.floor(tonumber(channelId) or 0)
    if safeChannelId < 1 then
        return false, 0
    end

    local phone = toCleanString(phoneNumber)
    if not phone then
        return false, 0
    end

    if not isChannelMember(safeChannelId, phone) then
        return false, 0
    end

    local latest = MySQL.single.await(
        ('SELECT MAX(`id`) AS `id` FROM `%s` WHERE `channel_id` = ? AND `is_deleted` = 0'):format(MESSAGES_TABLE),
        { safeChannelId }
    )

    local latestId = math.floor(tonumber(latest and latest.id or 0) or 0)
    if latestId > 0 then
        MySQL.update.await(([[
            UPDATE `%s`
            SET `last_read_message_id` = CASE
                WHEN `last_read_message_id` IS NULL THEN ?
                WHEN `last_read_message_id` < ? THEN ?
                ELSE `last_read_message_id`
            END
            WHERE `channel_id` = ? AND `phone_number` = ?
        ]]):format(MEMBERS_TABLE), { latestId, latestId, latestId, safeChannelId, phone })
    end

    return true, latestId
end

local function findPrivateChannel(phoneA, phoneB)
    local a = toCleanString(phoneA)
    local b = toCleanString(phoneB)
    if not a or not b then
        return nil
    end

    local row = MySQL.single.await(([[
        SELECT `channels`.`id`
        FROM `%s` AS `channels`
        INNER JOIN `%s` AS `member_a`
            ON `member_a`.`channel_id` = `channels`.`id`
            AND `member_a`.`phone_number` = ?
        INNER JOIN `%s` AS `member_b`
            ON `member_b`.`channel_id` = `channels`.`id`
            AND `member_b`.`phone_number` = ?
        WHERE
            `channels`.`type` = 'private'
            AND (
                SELECT COUNT(1)
                FROM `%s` AS `member_count`
                WHERE `member_count`.`channel_id` = `channels`.`id`
            ) = 2
        ORDER BY `channels`.`id` DESC
        LIMIT 1
    ]]):format(CHANNELS_TABLE, MEMBERS_TABLE, MEMBERS_TABLE, MEMBERS_TABLE), { a, b })

    local channelId = tonumber(row and row.id)
    if channelId and channelId > 0 then
        return channelId
    end

    return nil
end

local function addChannelMember(channelId, phoneNumber)
    local safeChannelId = math.floor(tonumber(channelId) or 0)
    local phone = toCleanString(phoneNumber)
    if safeChannelId < 1 or not phone then
        return
    end

    MySQL.update.await(([[
        INSERT INTO `%s` (`channel_id`, `phone_number`)
        VALUES (?, ?)
        ON DUPLICATE KEY UPDATE `channel_id` = `channel_id`
    ]]):format(MEMBERS_TABLE), { safeChannelId, phone })
end

local function createPrivateChannel(phoneA, phoneB)
    local a = toCleanString(phoneA)
    local b = toCleanString(phoneB)
    if not a or not b then
        return nil
    end

    local insertedId = MySQL.insert.await(
        ('INSERT INTO `%s` (`type`) VALUES (?)'):format(CHANNELS_TABLE),
        { 'private' }
    )

    local channelId = tonumber(insertedId)
    if not channelId or channelId < 1 then
        return nil
    end

    addChannelMember(channelId, a)
    addChannelMember(channelId, b)

    return channelId
end

local function resolveChannelForSend(sourcePhone, payload)
    local senderPhone = toCleanString(sourcePhone)
    if not senderPhone then
        return nil, 'Sender phone is unavailable.'
    end

    local data = type(payload) == 'table' and payload or {}
    local requestedChannelId = math.floor(tonumber(data.channelId or data.channel_id) or 0)

    if requestedChannelId > 0 then
        if not isChannelMember(requestedChannelId, senderPhone) then
            return nil, 'You are not a member of this channel.'
        end

        return requestedChannelId, nil
    end

    local targetPhone = toCleanString(data.targetPhone or data.target_phone or data.number)
    if not targetPhone then
        return nil, 'Target phone is required.'
    end

    local senderKey = toPhoneKey(senderPhone)
    local targetKey = toPhoneKey(targetPhone)
    if senderKey and targetKey and senderKey == targetKey then
        return nil, 'Cannot message your own number.'
    end

    local channelId = findPrivateChannel(senderPhone, targetPhone)
    if channelId then
        return channelId, nil
    end

    channelId = createPrivateChannel(senderPhone, targetPhone)
    if not channelId then
        return nil, 'Failed to create a private channel.'
    end

    return channelId, nil
end

local function fetchMessageById(messageId)
    local safeMessageId = math.floor(tonumber(messageId) or 0)
    if safeMessageId < 1 then
        return nil
    end

    local row = MySQL.single.await(([[
        SELECT
            `id`,
            `channel_id`,
            `sender_phone`,
            `content`,
            `type`,
            `is_deleted`,
            `created_at`,
            `reply_to_id`,
            `forwarded`
        FROM `%s`
        WHERE `id` = ?
        LIMIT 1
    ]]):format(MESSAGES_TABLE), { safeMessageId })

    if type(row) ~= 'table' then
        return nil
    end

    return {
        id = tonumber(row.id) or safeMessageId,
        channel_id = tonumber(row.channel_id) or 0,
        sender_phone = toOptionalString(row.sender_phone, 50) or '',
        content = toOptionalString(row.content, 3000),
        type = normalizeMessageType(row.type),
        is_deleted = tonumber(row.is_deleted) == 1 and 1 or 0,
        created_at = normalizeTimestamp(row.created_at),
        reply_to_id = tonumber(row.reply_to_id),
        forwarded = tonumber(row.forwarded) == 1 and 1 or 0
    }
end

local function writeMessage(channelId, senderPhone, payload)
    local safeChannelId = math.floor(tonumber(channelId) or 0)
    local sender = toCleanString(senderPhone)
    if safeChannelId < 1 or not sender then
        return nil, 'Invalid channel or sender.'
    end

    local data = type(payload) == 'table' and payload or {}
    local messageType = normalizeMessageType(data.type)
    local content = toOptionalString(data.content, 3000)
    local replyToId = math.floor(tonumber(data.replyToId or data.reply_to_id) or 0)
    local forwarded = normalizeBoolean(data.forwarded) and 1 or 0

    if not content then
        return nil, 'Message content is required.'
    end

    local insertedId = MySQL.insert.await(([[
        INSERT INTO `%s` (`channel_id`, `sender_phone`, `content`, `type`, `reply_to_id`, `forwarded`)
        VALUES (?, ?, ?, ?, ?, ?)
    ]]):format(MESSAGES_TABLE), {
        safeChannelId,
        sender,
        content,
        messageType,
        replyToId > 0 and replyToId or nil,
        forwarded
    })

    local messageId = tonumber(insertedId)
    if not messageId or messageId < 1 then
        return nil, 'Failed to save message.'
    end

    MySQL.update.await(([[
        UPDATE `%s`
        SET `last_read_message_id` = CASE
            WHEN `last_read_message_id` IS NULL THEN ?
            WHEN `last_read_message_id` < ? THEN ?
            ELSE `last_read_message_id`
        END
        WHERE `channel_id` = ? AND `phone_number` = ?
    ]]):format(MEMBERS_TABLE), { messageId, messageId, messageId, safeChannelId, sender })

    local row = fetchMessageById(messageId)
    return row, nil
end

local function notifyChannelMembers(channelId, senderSource, senderPhone, preview)
    local safeChannelId = math.floor(tonumber(channelId) or 0)
    if safeChannelId < 1 then
        return
    end

    local members = MySQL.query.await(
        ('SELECT `phone_number` FROM `%s` WHERE `channel_id` = ?'):format(MEMBERS_TABLE),
        { safeChannelId }
    ) or {}

    local safeSenderPhone = toCleanString(senderPhone) or ''
    local safePreview = toOptionalString(preview, 500) or 'You received a new message.'

    for i = 1, #members do
        local row = members[i]
        local memberPhone = toCleanString(row.phone_number)
        if memberPhone then
            local targetSource = getSourceByPhoneNumber(memberPhone)
            if targetSource then
                local shouldNotify = senderSource == nil or targetSource ~= senderSource

                TriggerClientEvent('SY_SmartPhone:client:message:refresh', targetSource, {
                    channelId = safeChannelId,
                    senderPhone = safeSenderPhone,
                    preview = safePreview,
                    notify = shouldNotify
                })
            end
        end
    end
end

local function sendMessageForSource(source, payload)
    local senderPhone = getPhoneBySource(source) or tostring(source)
    local channelId, channelError = resolveChannelForSend(senderPhone, payload)
    if not channelId then
        return {
            ok = false,
            error = channelError or 'Invalid channel.'
        }
    end

    local messageRow, writeError = writeMessage(channelId, senderPhone, payload)
    if not messageRow then
        return {
            ok = false,
            error = writeError or 'Failed to send message.'
        }
    end

    local preview = toOptionalString(messageRow.content, 500) or ('[%s]'):format(messageRow.type)
    notifyChannelMembers(channelId, source, senderPhone, preview)

    local channels = fetchChannelsByPhone(senderPhone, 80)
    local messages = fetchMessagesByChannel(channelId, 300)
    local channel = fetchChannelForPhone(channelId, senderPhone)

    return {
        ok = true,
        channelId = channelId,
        message = messageRow,
        channel = channel,
        channels = channels,
        messages = messages,
        totalUnread = countUnread(channels),
        selfPhone = senderPhone
    }
end

lib.callback.register('SY_SmartPhone:server:message:GetChannels', function(source, payload)
    local data = type(payload) == 'table' and payload or {}
    local phone = getPhoneBySource(source) or tostring(source)

    local channels = fetchChannelsByPhone(phone, data.limit)

    return {
        ok = true,
        channels = channels,
        totalUnread = countUnread(channels),
        selfPhone = phone
    }
end)

lib.callback.register('SY_SmartPhone:server:message:GetMessages', function(source, payload)
    local data = type(payload) == 'table' and payload or {}
    local channelId = math.floor(tonumber(data.channelId or data.channel_id) or 0)
    if channelId < 1 then
        return {
            ok = false,
            error = 'Invalid channel.'
        }
    end

    local phone = getPhoneBySource(source) or tostring(source)
    if not isChannelMember(channelId, phone) then
        return {
            ok = false,
            error = 'Channel not found.'
        }
    end

    local shouldMarkRead = data.markRead ~= false
    if shouldMarkRead then
        markChannelAsRead(channelId, phone)
    end

    local channel = fetchChannelForPhone(channelId, phone)
    local messages = fetchMessagesByChannel(channelId, data.limit)
    local channels = fetchChannelsByPhone(phone, 80)

    return {
        ok = true,
        channel = channel,
        messages = messages,
        channels = channels,
        totalUnread = countUnread(channels),
        selfPhone = phone
    }
end)

lib.callback.register('SY_SmartPhone:server:message:MarkRead', function(source, payload)
    local data = type(payload) == 'table' and payload or {}
    local channelId = math.floor(tonumber(data.channelId or data.channel_id) or 0)
    if channelId < 1 then
        return {
            ok = false,
            error = 'Invalid channel.'
        }
    end

    local phone = getPhoneBySource(source) or tostring(source)
    local ok = markChannelAsRead(channelId, phone)
    if not ok then
        return {
            ok = false,
            error = 'Unable to mark channel as read.'
        }
    end

    local channels = fetchChannelsByPhone(phone, 80)
    return {
        ok = true,
        channels = channels,
        totalUnread = countUnread(channels),
        selfPhone = phone
    }
end)

lib.callback.register('SY_SmartPhone:server:message:Send', function(source, payload)
    return sendMessageForSource(source, payload)
end)

RegisterNetEvent('SY_SmartPhone:server:message:Send', function(payload)
    sendMessageForSource(source, payload)
end)

CreateThread(function()
    CHANNELS_TABLE = sanitizeTableName(Config.MessageChannelsTableName, DEFAULT_CHANNELS_TABLE)
    MEMBERS_TABLE = sanitizeTableName(Config.MessageMembersTableName, DEFAULT_MEMBERS_TABLE)
    MESSAGES_TABLE = sanitizeTableName(Config.MessagesTableName, DEFAULT_MESSAGES_TABLE)
    ensureTables()
end)

AddEventHandler('playerDropped', function()
    local identifier = getPlayerIdentifier(source)
    if identifier then
        phoneCache[identifier] = nil
    end
end)
