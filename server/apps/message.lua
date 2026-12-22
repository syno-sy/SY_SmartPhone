local DEFAULT_CHANNELS_TABLE = 'sy_smartphone_message_channels'
local DEFAULT_MEMBERS_TABLE = 'sy_smartphone_message_members'
local DEFAULT_MESSAGES_TABLE = 'sy_smartphone_messages'
local MAX_MONEY_AMOUNT = 1000000
local TRANSFERS_TABLE = 'sy_smartphone_bank_transactions'

local CHANNELS_TABLE = DEFAULT_CHANNELS_TABLE
local MEMBERS_TABLE = DEFAULT_MEMBERS_TABLE
local MESSAGES_TABLE = DEFAULT_MESSAGES_TABLE

local toCleanString = ToCleanString
local toPhoneKey = ToPhoneKey
local toOptionalString = ToOptionalString
local sanitizeTableName = SanitizeTableName
local normalizeLimit = NormalizeLimit
local normalizeChannelType = NormalizeChannelType
local normalizeMessageType = NormalizeMessageType
local contentLimit = MessageContentLimit
local normalizeBoolean = NormalizeMessageFlag
local normalizeTimestamp = NormalizeTimestamp







---@param src integer Server player ID.
---@return string?
local function getPlayerIdentifier(src)
    return SySmartPhone and SySmartPhone.PhoneOwner(src) or nil
end

local getPhoneBySource = SySmartPhone.GetPhoneBySource

local getSourceByPhoneNumber = GetSourceByPhoneNumber

---@param channels table
---@return number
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

-- Columns added after the first release; older databases get them here.
-- cleared_message_id: messages up to this id are deleted for this member.
-- hidden: the conversation is deleted from this member's inbox until a new message.
-- reactions (messages): JSON object of phone -> emoji, one reaction per person.
--- Initialize message and channel storage.
local function ensureTables()
    MySQL.query.await(([[
        CREATE TABLE IF NOT EXISTS `%s` (
            `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            `from_phone` VARCHAR(50) NOT NULL,
            `to_phone` VARCHAR(50) NOT NULL,
            `amount` INT UNSIGNED NOT NULL,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            KEY `idx_from` (`from_phone`, `id`),
            KEY `idx_to` (`to_phone`, `id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ]]):format(TRANSFERS_TABLE))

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
            `cleared_message_id` BIGINT UNSIGNED NULL DEFAULT NULL,
            `hidden` TINYINT(1) NOT NULL DEFAULT 0,
            `role` VARCHAR(16) NOT NULL DEFAULT 'member',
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

    EnsureColumns(MEMBERS_TABLE, {
        cleared_message_id = 'BIGINT UNSIGNED NULL DEFAULT NULL',
        hidden = 'TINYINT(1) NOT NULL DEFAULT 0',
        role = "VARCHAR(16) NOT NULL DEFAULT 'member'"
    })
    EnsureColumns(MESSAGES_TABLE, { reactions = 'TEXT NULL DEFAULT NULL' })
end

local REACTIONS = { ['❤️'] = true, ['👍'] = true, ['👎'] = true, ['😂'] = true, ['😮'] = true, ['😢'] = true }

-- Stored as { [phone] = emoji }; sent to the UI as a list.
---@param value any
---@return table
local function decodeReactions(value)
    if type(value) ~= 'string' or value == '' then return {} end
    local ok, decoded = pcall(json.decode, value)
    if not ok or type(decoded) ~= 'table' then return {} end
    local list = {}
    for phone, emoji in pairs(decoded) do
        if REACTIONS[emoji] then list[#list + 1] = { phone = tostring(phone), emoji = emoji } end
    end
    return list
end

local MESSAGE_COLUMNS = '`id`, `channel_id`, `sender_phone`, `content`, `type`, `is_deleted`, `created_at`, `reply_to_id`, `forwarded`, `reactions`'

-- One shape for every message. Sent to clients, a deleted message keeps only its place;
-- `stored` keeps its content and reactions for server checks.
--- Convert a database row into a message with deletion rules applied.
---@param row table
---@param fallbackChannelId? integer
---@param stored? boolean
---@return table
local function toMessage(row, fallbackChannelId, stored)
    local messageType = normalizeMessageType(row.type)
    local deleted = tonumber(row.is_deleted) == 1
    local hidden = deleted and not stored
    return {
        id = tonumber(row.id) or 0,
        channel_id = tonumber(row.channel_id) or fallbackChannelId or 0,
        sender_phone = toOptionalString(row.sender_phone, 50) or '',
        content = not hidden and toOptionalString(row.content, contentLimit(messageType)) or nil,
        type = messageType,
        is_deleted = deleted and 1 or 0,
        created_at = normalizeTimestamp(row.created_at),
        reply_to_id = tonumber(row.reply_to_id),
        forwarded = tonumber(row.forwarded) == 1 and 1 or 0,
        reactions = not hidden and decodeReactions(row.reactions) or {}
    }
end

---@param channelId integer Conversation ID.
---@param phoneNumber SYPhoneNumber
---@return table?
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
            `channels`.`created_at`,
            (
                SELECT `other`.`phone_number` FROM `%s` AS `other`
                WHERE `other`.`channel_id` = `channels`.`id` AND `other`.`phone_number` <> ?
                LIMIT 1
            ) AS `other_phone`
        FROM `%s` AS `channels`
        INNER JOIN `%s` AS `member`
            ON `member`.`channel_id` = `channels`.`id`
            AND `member`.`phone_number` = ?
        WHERE `channels`.`id` = ?
        LIMIT 1
    ]]):format(MEMBERS_TABLE, CHANNELS_TABLE, MEMBERS_TABLE), { phone, phone, safeChannelId })

    if type(row) ~= 'table' then
        return nil
    end

    return {
        id = tonumber(row.id) or safeChannelId,
        type = normalizeChannelType(row.type),
        name = toOptionalString(row.name, 120)
            or (normalizeChannelType(row.type) == 'private' and toOptionalString(row.other_phone, 120) or nil),
        avatar = toOptionalString(row.avatar, 255),
        created_at = normalizeTimestamp(row.created_at)
    }
end

---@param phoneNumber SYPhoneNumber
---@param limit integer
---@return table[]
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
            `last_message`.`type` AS `last_message_type`,
            `last_message`.`created_at` AS `last_message_at`,
            `last_message`.`is_deleted` AS `last_message_deleted`,
            (
                SELECT COUNT(1)
                FROM `%s` AS `unread_message`
                WHERE
                    `unread_message`.`channel_id` = `channels`.`id`
                    AND `unread_message`.`is_deleted` = 0
                    AND `unread_message`.`id` > COALESCE(`member`.`last_read_message_id`, 0)
                    AND `unread_message`.`sender_phone` <> ?
            ) AS `unread_count`,
            (
                SELECT COUNT(1) FROM `%s` AS `member_count`
                WHERE `member_count`.`channel_id` = `channels`.`id`
            ) AS `member_count`,
            (
                SELECT `other`.`phone_number` FROM `%s` AS `other`
                WHERE `other`.`channel_id` = `channels`.`id` AND `other`.`phone_number` <> ?
                LIMIT 1
            ) AS `other_phone`
        FROM `%s` AS `channels`
        INNER JOIN `%s` AS `member`
            ON `member`.`channel_id` = `channels`.`id`
        LEFT JOIN `%s` AS `last_message`
            ON `last_message`.`id` = (
                SELECT `inner_message`.`id`
                FROM `%s` AS `inner_message`
                WHERE
                    `inner_message`.`channel_id` = `channels`.`id`
                ORDER BY `inner_message`.`id` DESC
                LIMIT 1
            )
        WHERE `member`.`phone_number` = ? AND `member`.`hidden` = 0
        ORDER BY COALESCE(`last_message`.`id`, 0) DESC, `channels`.`id` DESC
        LIMIT ?
    ]]):format(MESSAGES_TABLE, MEMBERS_TABLE, MEMBERS_TABLE, CHANNELS_TABLE, MEMBERS_TABLE, MESSAGES_TABLE, MESSAGES_TABLE), {
        phone,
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
            local lastType = row.last_message_type and normalizeMessageType(row.last_message_type) or nil
            local lastDeleted = tonumber(row.last_message_deleted) == 1
            channels[#channels + 1] = {
                id = channelId,
                type = normalizeChannelType(row.type),
                -- A private chat has no name of its own: it is the other member's number.
                name = toOptionalString(row.name, 120)
                    or (normalizeChannelType(row.type) == 'private' and toOptionalString(row.other_phone, 120) or nil),
                avatar = toOptionalString(row.avatar, 255),
                -- Attachments carry JSON or base64; the inbox only needs their type.
                last_message = (lastType == nil or lastType == 'text') and not lastDeleted
                    and toOptionalString(row.last_message, contentLimit('text')) or nil,
                last_message_type = lastType,
                last_message_deleted = lastDeleted and 1 or 0,
                last_message_at = normalizeTimestamp(lastMessageAt),
                created_at = normalizeTimestamp(row.created_at),
                unread = math.max(0, math.floor(tonumber(row.unread_count) or 0)),
                member_count = math.max(0, math.floor(tonumber(row.member_count) or 0))
            }
        end
    end

    return channels
end

-- phoneNumber (optional) hides the messages that member deleted.
---@param channelId integer Conversation ID.
---@param limit integer
---@param phoneNumber SYPhoneNumber
---@return table[]
local function fetchMessagesByChannel(channelId, limit, phoneNumber)
    local safeChannelId = math.floor(tonumber(channelId) or 0)
    if safeChannelId < 1 then
        return {}
    end

    local safeLimit = normalizeLimit(limit, 1, 600, 300)

    local rows = MySQL.query.await(([[
        SELECT ]] .. MESSAGE_COLUMNS .. [[ FROM `%s`
        WHERE `channel_id` = ?
            AND `id` > COALESCE((
                SELECT `cleared_message_id` FROM `%s`
                WHERE `channel_id` = ? AND `phone_number` = ?
            ), 0)
        ORDER BY `id` ASC
        LIMIT ?
    ]]):format(MESSAGES_TABLE, MEMBERS_TABLE), { safeChannelId, safeChannelId, toCleanString(phoneNumber) or '', safeLimit }) or {}

    local messages = {}
    for i = 1, #rows do
        messages[#messages + 1] = toMessage(rows[i], safeChannelId)
    end

    return messages
end

---@param channelId integer Conversation ID.
---@param phoneNumber SYPhoneNumber
---@return boolean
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

---@param channelId integer Conversation ID.
---@param phoneNumber SYPhoneNumber
---@return boolean updated, integer latestId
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

---@param phoneA SYPhoneNumber
---@param phoneB SYPhoneNumber
---@return number?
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

---@param channelId integer Conversation ID.
---@param phoneNumber SYPhoneNumber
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

---@param phoneA SYPhoneNumber
---@param phoneB SYPhoneNumber
---@return number?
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

---@param sourcePhone SYPhoneNumber
---@param payload table
---@return integer? channelId, string? error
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

---@param messageId integer
---@return table?
local function fetchMessageById(messageId)
    local safeMessageId = math.floor(tonumber(messageId) or 0)
    if safeMessageId < 1 then
        return nil
    end

    local row = MySQL.single.await(([[
        SELECT ]] .. MESSAGE_COLUMNS .. [[ FROM `%s`
        WHERE `id` = ?
        LIMIT 1
    ]]):format(MESSAGES_TABLE), { safeMessageId })

    return type(row) == 'table' and toMessage(row, nil, true) or nil
end

---@param value any
---@return table?
local function decodeObject(value)
    if type(value) == 'table' then return value end
    if type(value) ~= 'string' or value:sub(1, 1) ~= '{' then return nil end
    local ok, decoded = pcall(json.decode, value)
    return ok and type(decoded) == 'table' and decoded or nil
end

---@param value any
---@return boolean
local function isHttpUrl(value)
    return type(value) == 'string' and value:match('^https?://[^%s"\'<>]+$') ~= nil
end

---@param value any
---@return number
local function roundCoord(value)
    return math.floor(value * 100 + 0.5) / 100
end

-- Checks the content a client sent for a message type and rewrites it into the
-- stored shape. Returns nil when the content is not valid for that type.
---@param messageType string
---@param rawContent string|table
---@return string?
local function sanitizeContent(messageType, rawContent)
    if messageType == 'text' or messageType == 'notes' or messageType == 'file' or messageType == 'audiofile' then
        return toOptionalString(rawContent, contentLimit('text'))
    end

    if messageType == 'media' then
        local url = toOptionalString(rawContent, 2048)
        return isHttpUrl(url) and url or nil
    end

    if messageType == 'location' then
        local data = decodeObject(rawContent)
        local x, y, z = tonumber(data and data.x), tonumber(data and data.y), tonumber(data and data.z)
        if not data or not x or not y or math.abs(x) > 20000 or math.abs(y) > 20000 then return nil end
        return json.encode({
            x = roundCoord(x),
            y = roundCoord(y),
            z = roundCoord(z or 0),
            street = toOptionalString(data.street, 120),
            area = toOptionalString(data.area, 120)
        })
    end

    if messageType == 'contact' then
        local data = decodeObject(rawContent)
        local number = toOptionalString(data and data.number or rawContent, 50)
        if not number or not toPhoneKey(number) then return nil end
        return json.encode({ number = number, name = toOptionalString(data and data.name, 80) })
    end

    if messageType == 'audio' then
        local data = decodeObject(rawContent)
        local src = data and toOptionalString(data.src, contentLimit('audio') - 200)
        if not data or not src then return nil end
        local isData = src:match('^data:audio/[%w%-%.%+]+[%w;=%-%.]*;base64,[%w%+/=]+$') ~= nil
        if not isData and not isHttpUrl(src) then return nil end
        local duration = math.max(0, math.min(600, math.floor(tonumber(data.duration) or 0)))
        return json.encode({ src = src, duration = duration })
    end

    -- Money messages are only written by the money callbacks below.
    return nil
end

local getPrivatePeer

---@param channelId integer Conversation ID.
---@param senderPhone SYPhoneNumber
---@param payload table
---@param trusted? boolean
---@return table?, string?
local function writeMessage(channelId, senderPhone, payload, trusted)
    local safeChannelId = math.floor(tonumber(channelId) or 0)
    local sender = toCleanString(senderPhone)
    if safeChannelId < 1 or not sender then
        return nil, 'Invalid channel or sender.'
    end

    local data = type(payload) == 'table' and payload or {}
    local messageType = normalizeMessageType(data.type)
    local content
    if trusted then
        content = toOptionalString(data.content, contentLimit(messageType))
    else
        content = sanitizeContent(messageType, data.content)
    end
    if messageType == 'text' and PhoneTextBlocked('message', content) then
        return nil, 'Message contains a blocked word.'
    end
    local replyToId = math.floor(tonumber(data.replyToId or data.reply_to_id) or 0)
    if replyToId > 0 then
        local replyChannel = MySQL.scalar.await(
            ('SELECT `channel_id` FROM `%s` WHERE `id` = ?'):format(MESSAGES_TABLE),
            { replyToId }
        )
        if tonumber(replyChannel) ~= safeChannelId then replyToId = 0 end
    end
    local forwarded = normalizeBoolean(data.forwarded) and 1 or 0

    if not content then
        return nil, messageType == 'text' and 'Message content is required.' or 'Invalid attachment.'
    end

    local peer = getPrivatePeer(safeChannelId, sender)
    if peer and PhoneIsBlocked(peer, sender) then
        return nil, 'Message could not be delivered.'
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

    -- A new message brings the conversation back for members who deleted it.
    MySQL.update.await(
        ('UPDATE `%s` SET `hidden` = 0 WHERE `channel_id` = ? AND `hidden` = 1'):format(MEMBERS_TABLE),
        { safeChannelId }
    )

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

-- silent = refresh members without a notification (e.g. after a delete).
---@param channelId integer Conversation ID.
---@param senderSource integer
---@param senderPhone SYPhoneNumber
---@param preview? string
---@param silent? boolean
local function notifyChannelMembers(channelId, senderSource, senderPhone, preview, silent)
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

    -- Group notifications are titled with the group's name.
    local channelRow = MySQL.single.await(
        ('SELECT `type`, `name` FROM `%s` WHERE `id` = ?'):format(CHANNELS_TABLE),
        { safeChannelId }
    )
    local groupName = channelRow and channelRow.type == 'group' and toOptionalString(channelRow.name, 60) or nil

    for i = 1, #members do
        local row = members[i]
        local memberPhone = toCleanString(row.phone_number)
        if memberPhone then
            local targetSource = getSourceByPhoneNumber(memberPhone)
            local shouldNotify = not silent and (not senderSource or targetSource ~= senderSource)
                and toPhoneKey(memberPhone) ~= toPhoneKey(safeSenderPhone)
            local notificationId
            if shouldNotify then
                notificationId = QueuePhoneNotification(memberPhone, {
                    appId = 'message',
                    title = groupName or safeSenderPhone,
                    message = groupName and (safeSenderPhone .. ': ' .. safePreview) or safePreview
                })
            end
            if targetSource then

                TriggerClientEvent('SY_SmartPhone:client:message:refresh', targetSource, {
                    channelId = safeChannelId,
                    senderPhone = safeSenderPhone,
                    preview = safePreview,
                    groupName = groupName,
                    notificationId = notificationId,
                    notify = shouldNotify
                })
            end
        end
    end
end

local PREVIEW_LABELS = {
    media = 'Photo',
    audio = 'Voice Message',
    file = 'File',
    audiofile = 'Audio',
    contact = 'Contact',
    location = 'Location',
    notes = 'Note'
}

---@param messageRow table
---@return string
local function previewFor(messageRow)
    if messageRow.type == 'text' then
        return toOptionalString(messageRow.content, 500) or ''
    end

    if messageRow.type == 'money' then
        local data = decodeObject(messageRow.content) or {}
        local amount = math.floor(tonumber(data.amount) or 0)
        return (data.kind == 'request' and 'Payment request: $%d' or 'Sent you $%d'):format(amount)
    end

    return PREVIEW_LABELS[messageRow.type] or 'Attachment'
end

-- trusted = the content was built on the server and skips sanitizeContent.
---@param source integer Server player ID.
---@param payload table
---@param senderPhone? SYPhoneNumber
---@param trusted? boolean
---@return table
local function sendMessageForSource(source, payload, senderPhone, trusted)
    if PhoneQuick(source, 'airplaneMode') then
        return { ok = false, error = 'Turn off Airplane Mode to send messages.' }
    end
    senderPhone = senderPhone or getPhoneBySource(source)
    if not senderPhone then return { ok = false, error = 'Phone unavailable.' } end
    local channelId, channelError = resolveChannelForSend(senderPhone, payload)
    if not channelId then
        return {
            ok = false,
            error = channelError or 'Invalid channel.'
        }
    end

    local messageRow, writeError = writeMessage(channelId, senderPhone, payload, trusted)
    if not messageRow then
        return {
            ok = false,
            error = writeError or 'Failed to send message.'
        }
    end

    PhoneLog('message', source, 'Message sent')
    notifyChannelMembers(channelId, source, senderPhone, previewFor(messageRow))

    local channels = fetchChannelsByPhone(senderPhone, 80)
    local messages = fetchMessagesByChannel(channelId, 300, senderPhone)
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

--- Require a routable phone before dispatching a Messages request.
---@param action string
---@param handler fun(source: integer, payload: table, phone: SYPhoneNumber): table
local function registerPhoneCallback(action, handler)
    ---@param source integer
    ---@param payload table
    ---@return table
    lib.callback.register('SY_SmartPhone:server:message:' .. action, function(source, payload)
        local phone = getPhoneBySource(source)
        if not phone then return { ok = false, error = 'Phone unavailable.' } end
        return handler(source, payload, phone)
    end)
end

---@param source integer
---@param payload table
---@param phone SYPhoneNumber
---@return table
registerPhoneCallback('GetChannels', function(source, payload, phone)
    local data = type(payload) == 'table' and payload or {}

    local channels = fetchChannelsByPhone(phone, data.limit)

    return {
        ok = true,
        channels = channels,
        totalUnread = countUnread(channels),
        selfPhone = phone
    }
end)

---@param source integer
---@param payload table
---@param phone SYPhoneNumber
---@return table
registerPhoneCallback('GetMessages', function(source, payload, phone)
    local data = type(payload) == 'table' and payload or {}
    local channelId = math.floor(tonumber(data.channelId or data.channel_id) or 0)
    if channelId < 1 then
        return {
            ok = false,
            error = 'Invalid channel.'
        }
    end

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
    local messages = fetchMessagesByChannel(channelId, data.limit, phone)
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

---@param source integer
---@param payload table
---@param phone SYPhoneNumber
---@return table
registerPhoneCallback('MarkRead', function(source, payload, phone)
    local data = type(payload) == 'table' and payload or {}
    local channelId = math.floor(tonumber(data.channelId or data.channel_id) or 0)
    if channelId < 1 then
        return {
            ok = false,
            error = 'Invalid channel.'
        }
    end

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

---@param source integer
---@param payload table
---@return table
lib.callback.register('SY_SmartPhone:server:message:Send', function(source, payload)
    return sendMessageForSource(source, payload)
end)

---@param source integer
---@param target integer
---@return boolean
lib.callback.register('SY_SmartPhone:server:message:ShareContact', function(source, target)
    if not CanShareWith(source, target) then return false end
    if not getPlayerIdentifier(source) or not getPlayerIdentifier(target) then return false end

    local senderPhone = getPhoneBySource(source)
    local targetPhone = getPhoneBySource(target)
    if not senderPhone or not targetPhone then return false end

    return OfferSDrop(source, target, 'contact', {}, function()
        sendMessageForSource(source, {
            targetPhone = targetPhone,
            content = senderPhone,
            type = 'contact'
        }, senderPhone)
    end)
end)

-- Money ----------------------------------------------------------------------

---@return boolean
local function bankAvailable()
    return Framework ~= nil and Framework.GetBankBalance ~= nil
        and Framework.RemoveBankMoney ~= nil and Framework.AddBankMoney ~= nil
end

--- Read the bank balance and handle provider failures.
---@param src integer Server player ID.
---@return number?
local function getBankBalance(src)
    if not bankAvailable() then return nil end
    local ok, balance = pcall(Framework.GetBankBalance, src)
    return ok and tonumber(balance) or nil
end

-- Moves bank money from an online player to a phone number's owner: online through the
-- framework, offline straight into their saved bank (Framework.AddOfflineBankMoney). Refunds on failure.
-- shortcut: an owner who logs in mid-transfer can have the offline credit overwritten by their
-- first save; rare, upgrade by queueing credits for login if it ever matters.
--- Debit the sender, credit the destination and reverse failed credits.
---@param fromSrc integer
---@param toPhone SYPhoneNumber
---@param amount number
---@param reason string Transaction description.
---@param sender string
---@param phone SYPhoneNumber
---@return boolean, string?
local function performTransfer(fromSrc, toPhone, amount, reason, sender, phone)
    local toSrc, ambiguous = getSourceByPhoneNumber(toPhone,true)
    if ambiguous or toSrc == fromSrc or Framework.GetCharacterId(fromSrc) ~= sender or ToPhoneKey(Framework.GetPhoneBySource(fromSrc)) ~= phone then
        return false, 'The recipient is not available.'
    end
    if not toSrc and not Framework.AddOfflineBankMoney then return false, 'The recipient is not available.' end

    local balance = getBankBalance(fromSrc)
    if not balance then return false, 'Bank is unavailable.' end
    if balance < amount then return false, 'Insufficient funds.' end

    local okRemove, removed = pcall(Framework.RemoveBankMoney, fromSrc, amount, reason)
    if not okRemove or not removed then return false, 'Payment failed.' end

    local okAdd, added
    if toSrc then
        okAdd, added = pcall(Framework.AddBankMoney, toSrc, amount, reason)
    else
        okAdd, added = pcall(Framework.AddOfflineBankMoney, toPhone, amount)
    end
    if not okAdd or not added then
        local ok, refunded = pcall(Framework.RefundBank, fromSrc, sender, amount, reason)
        if not ok or not refunded then print('[SY_SmartPhone] Failed transfer needs refund reconciliation') end
        return false, 'Payment failed.'
    end

    PhoneLog('bank', fromSrc, 'Transfer completed: ' .. amount)
    -- The Bank app's history. A failed log must not undo money that already moved.
    local logged, logError = pcall(MySQL.insert.await,
        ('INSERT INTO `%s` (`from_phone`, `to_phone`, `amount`) VALUES (?, ?, ?)'):format(TRANSFERS_TABLE),
        { phone, toPhoneKey(toPhone), amount })
    if not logged then print(('[SY_SmartPhone] Bank history not saved: %s'):format(logError)) end

    return true, nil
end

local transferring = {}
---@param fromSrc integer
---@param toPhone SYPhoneNumber
---@param amount integer
---@param reason string Transaction description.
---@return boolean, string?
local function transferBank(fromSrc, toPhone, amount, reason)
    local phone = ToPhoneKey(Framework.GetPhoneBySource(fromSrc))
    local sender = Framework.GetCharacterId(fromSrc)
    if not sender or not phone or transferring[phone] then return false, 'Bank is unavailable.' end
    transferring[phone] = true
    local ok, paid, err = pcall(function()
        local limits = Config.Bank.TransferLimits
        if limits.daily.enabled or limits.weekly.enabled then
            local totals = MySQL.single.await(([=[
                SELECT COALESCE(SUM(IF(created_at >= CURDATE(), amount, 0)),0) AS daily,
                       COALESCE(SUM(amount),0) AS weekly
                FROM `%s` WHERE from_phone = ? AND created_at >= DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) DAY)
            ]=]):format(TRANSFERS_TABLE), { phone })
            for period, limit in pairs(limits) do
                if limit.enabled and tonumber(totals[period]) + amount > limit.amount then
                    return false, 'Transfer exceeds the ' .. period .. ' limit.'
                end
            end
        end
        if ToPhoneKey(Framework.GetPhoneBySource(fromSrc)) ~= phone then return false, 'Bank is unavailable.' end
        return performTransfer(fromSrc, toPhone, amount, reason, sender, phone)
    end)
    transferring[phone] = nil
    if not ok then return false, 'Bank is unavailable.' end
    return paid, err
end

--- Reject amounts outside the supported transfer range.
---@param value any
---@return number?
local function normalizeAmount(value)
    local amount = math.floor(tonumber(value) or 0)
    if amount < 1 or amount > MAX_MONEY_AMOUNT then return nil end
    return amount
end

-- Returns the other member of a private channel, or nil for groups.
--- Resolve the other member of a private conversation.
---@param channelId integer Conversation ID.
---@param phone SYPhoneNumber
---@return string?
function getPrivatePeer(channelId, phone)
    local channel = MySQL.single.await(
        ('SELECT `type` FROM `%s` WHERE `id` = ? LIMIT 1'):format(CHANNELS_TABLE),
        { channelId }
    )
    if not channel or normalizeChannelType(channel.type) ~= 'private' then return nil end

    local rows = MySQL.query.await(
        ('SELECT `phone_number` FROM `%s` WHERE `channel_id` = ?'):format(MEMBERS_TABLE),
        { channelId }
    ) or {}
    local selfKey = toPhoneKey(phone)
    for i = 1, #rows do
        local member = toCleanString(rows[i].phone_number)
        if member and toPhoneKey(member) ~= selfKey then
            return member
        end
    end
    return nil
end

---@param source integer
---@return table
lib.callback.register('SY_SmartPhone:server:message:GetBalance', function(source)
    local balance = getBankBalance(source)
    return { ok = balance ~= nil, balance = balance }
end)

-- Bank app. shortcut: history holds phone transfers only (not ATM, salary or other resources),
-- newest 100; add paging or a framework hook if players need more.
---@param source integer
---@return table
lib.callback.register('SY_SmartPhone:server:bank:GetData', function(source)
    local balance = getBankBalance(source)
    if not balance then return { ok = false } end
    local phone = ToPhoneKey(Framework.GetPhoneBySource(source))
    -- Balance is available before phone setup. Transfers require a real number.
    if not phone then return { ok = true, balance = balance, history = {} } end

    local rows = MySQL.query.await(([[
        SELECT `id`, `from_phone`, `to_phone`, `amount`, UNIX_TIMESTAMP(`created_at`) AS `date`
        FROM `%s` WHERE `from_phone` = ? OR `to_phone` = ? ORDER BY `id` DESC LIMIT 100
    ]]):format(TRANSFERS_TABLE), { phone, phone }) or {}

    local history = {}
    for i = 1, #rows do
        local row = rows[i]
        local sent = row.from_phone == phone
        history[i] = {
            id = tonumber(row.id),
            number = sent and row.to_phone or row.from_phone,
            amount = sent and -row.amount or row.amount,
            date = tonumber(row.date)
        }
    end

    return { ok = true, balance = balance, history = history }
end)

---@param source integer
---@param payload table
---@return table
lib.callback.register('SY_SmartPhone:server:bank:Transfer', function(source, payload)
    if TooSoon(source, 'bankTransfer', 1000) then return { ok = false, error = 'Payment failed.' } end

    local data = type(payload) == 'table' and payload or {}
    local amount = normalizeAmount(data.amount)
    if not amount then return { ok = false, error = 'Enter an amount.' } end
    if not bankAvailable() then return { ok = false, error = 'Bank is unavailable.' } end

    local target = type(data.target) == 'string' and data.target:gsub('%D', '') or ''
    if #target < 3 or #target > 20 then return { ok = false, error = 'The recipient is not available.' } end
    if target == toPhoneKey(Framework.GetPhoneBySource(source)) then
        return { ok = false, error = 'The recipient is not available.' }
    end

    local ok, transferError = transferBank(source, target, amount, 'Phone transfer')
    if not ok then return { ok = false, error = transferError } end

    return { ok = true, balance = getBankBalance(source) }
end)

---@param source integer
---@param payload table
---@return table
lib.callback.register('SY_SmartPhone:server:message:SendMoney', function(source, payload)
    if PhoneInventory.borrowed(source) then return { ok = false, error = 'Bank is unavailable.' } end
    local data = type(payload) == 'table' and payload or {}
    local kind = data.kind == 'request' and 'request' or 'send'
    local amount = normalizeAmount(data.amount)
    if not amount then
        return { ok = false, error = 'Enter an amount.' }
    end
    if not bankAvailable() then
        return { ok = false, error = 'Bank is unavailable.' }
    end

    local senderPhone = getPhoneBySource(source)
    if not senderPhone then return { ok = false, error = 'Phone unavailable.' } end
    local channelId, channelError = resolveChannelForSend(senderPhone, data)
    if not channelId then
        return { ok = false, error = channelError or 'Invalid channel.' }
    end

    local peerPhone = getPrivatePeer(channelId, senderPhone)
    if not peerPhone then
        return { ok = false, error = 'Money can only be sent in a private chat.' }
    end

    if kind == 'send' then
        local ok, transferError = transferBank(source, peerPhone, amount, 'Phone transfer')
        if not ok then
            return { ok = false, error = transferError }
        end
    end

    local response = sendMessageForSource(source, {
        channelId = channelId,
        type = 'money',
        content = json.encode({ kind = kind, amount = amount, status = kind == 'send' and 'paid' or 'pending' })
    }, senderPhone, true)

    response.balance = getBankBalance(source)
    return response
end)

---@param source integer
---@param payload table
---@return table
lib.callback.register('SY_SmartPhone:server:message:PayRequest', function(source, payload)
    if PhoneInventory.borrowed(source) then return { ok = false, error = 'Bank is unavailable.' } end
    local data = type(payload) == 'table' and payload or {}
    local row = fetchMessageById(data.messageId)
    if not row or row.type ~= 'money' or row.is_deleted == 1 then
        return { ok = false, error = 'Request not found.' }
    end

    local request = decodeObject(row.content)
    local amount = request and normalizeAmount(request.amount)
    if not request or not amount or request.kind ~= 'request' then
        return { ok = false, error = 'Request not found.' }
    end
    if request.status ~= 'pending' then
        return { ok = false, error = 'This request was already paid.' }
    end

    local payerPhone = getPhoneBySource(source)
    if not payerPhone then return { ok = false, error = 'Phone unavailable.' } end
    if not isChannelMember(row.channel_id, payerPhone) or toPhoneKey(payerPhone) == toPhoneKey(row.sender_phone) then
        return { ok = false, error = 'You cannot pay this request.' }
    end

    local balance = getBankBalance(source)
    if not balance or balance < amount then
        return { ok = false, error = balance and 'Insufficient funds.' or 'Bank is unavailable.' }
    end

    -- Claim the request first so two payments cannot both go through.
    local paidContent = json.encode({ kind = 'request', amount = amount, status = 'paid', paidBy = payerPhone })
    local claimed = MySQL.update.await(
        ('UPDATE `%s` SET `content` = ? WHERE `id` = ? AND `content` = ?'):format(MESSAGES_TABLE),
        { paidContent, row.id, row.content }
    )
    if (tonumber(claimed) or 0) < 1 then
        return { ok = false, error = 'This request was already paid.' }
    end

    local ok, transferError = transferBank(source, row.sender_phone, amount, 'Phone payment request')
    if not ok then
        MySQL.update.await(
            ('UPDATE `%s` SET `content` = ? WHERE `id` = ?'):format(MESSAGES_TABLE),
            { row.content, row.id }
        )
        return { ok = false, error = transferError }
    end

    notifyChannelMembers(row.channel_id, source, payerPhone, ('Paid $%d'):format(amount))

    local channels = fetchChannelsByPhone(payerPhone, 80)
    return {
        ok = true,
        channelId = row.channel_id,
        message = fetchMessageById(row.id),
        channels = channels,
        messages = fetchMessagesByChannel(row.channel_id, 300, payerPhone),
        totalUnread = countUnread(channels),
        selfPhone = payerPhone,
        balance = getBankBalance(source)
    }
end)

-- Delete ---------------------------------------------------------------------

-- Removes one of your own messages for everyone in the chat.
-- After a message is edited: refresh the other members quietly and answer with the thread and inbox.
---@param source integer Server player ID.
---@param phone SYPhoneNumber
---@param channelId integer Conversation ID.
---@return table
local function refreshThread(source, phone, channelId)
    notifyChannelMembers(channelId, source, phone, nil, true)

    local channels = fetchChannelsByPhone(phone, 80)
    return {
        ok = true,
        channelId = channelId,
        channels = channels,
        messages = fetchMessagesByChannel(channelId, 300, phone),
        totalUnread = countUnread(channels),
        selfPhone = phone
    }
end

---@param source integer
---@param payload table
---@param phone SYPhoneNumber
---@return table
registerPhoneCallback('DeleteMessage', function(source, payload, phone)
    local data = type(payload) == 'table' and payload or {}
    local row = fetchMessageById(data.messageId)
    if not row or row.is_deleted == 1 or toPhoneKey(row.sender_phone) ~= toPhoneKey(phone) then
        return { ok = false, error = 'You can only delete your own messages.' }
    end

    -- A request that was already paid stays as the record of the payment.
    if row.type == 'money' then
        local money = decodeObject(row.content)
        if money and money.kind == 'request' and money.status == 'paid' then
            return { ok = false, error = 'A paid request cannot be deleted.' }
        end
    end

    MySQL.update.await(
        ('UPDATE `%s` SET `is_deleted` = 1 WHERE `id` = ? AND `sender_phone` = ?'):format(MESSAGES_TABLE),
        { row.id, row.sender_phone }
    )

    return refreshThread(source, phone, row.channel_id)
end)

-- Reactions -------------------------------------------------------------------

-- One reaction per person: the same emoji again removes it, another replaces it.
---@param source integer
---@param payload table
---@param phone SYPhoneNumber
---@return table
registerPhoneCallback('React', function(source, payload, phone)
    local data = type(payload) == 'table' and payload or {}
    local emoji = data.emoji
    local row = fetchMessageById(data.messageId)
    if not REACTIONS[emoji] or not row or row.is_deleted == 1 then
        return { ok = false, error = 'Cannot react to this message.' }
    end
    if not isChannelMember(row.channel_id, phone) then
        return { ok = false, error = 'Channel not found.' }
    end

    if TooSoon(source, 'messageReact', 300) then
        return { ok = false, error = 'Slow down.' }
    end

    -- One statement, so two people reacting at once cannot overwrite each other.
    -- NULL, empty or broken JSON counts as no reactions, as decodeReactions shows it.
    local path = ('$."%s"'):format((phone:gsub('["\\]', '')))
    MySQL.update.await(([[
        UPDATE `%s`
        SET `reactions` = CASE
            WHEN JSON_UNQUOTE(JSON_EXTRACT(IF(JSON_VALID(`reactions`), `reactions`, '{}'), ?)) = ?
                THEN JSON_REMOVE(`reactions`, ?)
            ELSE JSON_SET(IF(JSON_VALID(`reactions`), `reactions`, '{}'), ?, ?)
        END
        WHERE `id` = ?
    ]]):format(MESSAGES_TABLE), { path, emoji, path, path, emoji, row.id })

    return refreshThread(source, phone, row.channel_id)
end)

-- Forward ---------------------------------------------------------------------

local MAX_FORWARD_TARGETS = 10

-- Copies a message into other conversations of yours, marked as forwarded.
---@param source integer
---@param payload table
---@param phone SYPhoneNumber
---@return table
registerPhoneCallback('Forward', function(source, payload, phone)
    local data = type(payload) == 'table' and payload or {}
    local row = fetchMessageById(data.messageId)
    if not row or row.is_deleted == 1 or row.type == 'money' or not row.content then
        return { ok = false, error = 'This message cannot be forwarded.' }
    end
    if not isChannelMember(row.channel_id, phone) then
        return { ok = false, error = 'Channel not found.' }
    end
    if TooSoon(source, 'messageForward', 1000) then
        return { ok = false, error = 'Slow down.' }
    end
    if PhoneQuick(source, 'airplaneMode') then
        return { ok = false, error = 'Turn off Airplane Mode to send messages.' }
    end

    local targets = {}
    if type(data.channelIds) == 'table' then
        for _, value in ipairs(data.channelIds) do
            local id = math.floor(tonumber(value) or 0)
            if id > 0 and #targets < MAX_FORWARD_TARGETS and isChannelMember(id, phone) then
                targets[#targets + 1] = id
            end
        end
    end
    if #targets == 0 then
        return { ok = false, error = 'Choose a conversation.' }
    end

    for _, channelId in ipairs(targets) do
        -- The content was checked when it was first sent, so it is written as is.
        local copy = writeMessage(channelId, phone, { type = row.type, content = row.content, forwarded = true }, true)
        if copy then notifyChannelMembers(channelId, source, phone, previewFor(copy)) end
    end

    local channels = fetchChannelsByPhone(phone, 80)
    return { ok = true, channels = channels, totalUnread = countUnread(channels), selfPhone = phone }
end)

-- Deletes conversations from your inbox, with their history, for you only.
-- The other members keep theirs; a new message brings the conversation back empty.
---@param source integer
---@param payload table
---@param phone SYPhoneNumber
---@return table
registerPhoneCallback('DeleteChannels', function(source, payload, phone)
    local data = type(payload) == 'table' and payload or {}
    local ids = type(data.channelIds) == 'table' and data.channelIds or {}

    for i = 1, math.min(#ids, 100) do
        local channelId = math.floor(tonumber(ids[i]) or 0)
        if channelId > 0 and isChannelMember(channelId, phone) then
            local lastId = tonumber(MySQL.scalar.await(
                ('SELECT MAX(`id`) FROM `%s` WHERE `channel_id` = ?'):format(MESSAGES_TABLE),
                { channelId }
            )) or 0
            MySQL.update.await(([[
                UPDATE `%s`
                SET `hidden` = 1, `cleared_message_id` = ?, `last_read_message_id` = ?
                WHERE `channel_id` = ? AND `phone_number` = ?
            ]]):format(MEMBERS_TABLE), { lastId, lastId, channelId, phone })
        end
    end

    local channels = fetchChannelsByPhone(phone, 80)
    return {
        ok = true,
        channels = channels,
        totalUnread = countUnread(channels),
        selfPhone = phone
    }
end)

-- Groups ---------------------------------------------------------------------

local MAX_GROUP_MEMBERS = 32

---@param channelId integer Conversation ID.
---@return table[]
local function getMemberRows(channelId)
    return MySQL.query.await(([[
        SELECT `phone_number`, `role`, `joined_at`
        FROM `%s`
        WHERE `channel_id` = ?
        ORDER BY `role` = 'admin' DESC, `joined_at` ASC, `id` ASC
    ]]):format(MEMBERS_TABLE), { channelId }) or {}
end

---@param channelId integer Conversation ID.
---@param phone SYPhoneNumber
---@return string?
local function getMemberRole(channelId, phone)
    local role = MySQL.scalar.await(
        ('SELECT `role` FROM `%s` WHERE `channel_id` = ? AND `phone_number` = ? LIMIT 1'):format(MEMBERS_TABLE),
        { channelId, phone }
    )
    return role
end

---@param channelId integer Conversation ID.
---@return boolean
local function isGroup(channelId)
    local channelType = MySQL.scalar.await(
        ('SELECT `type` FROM `%s` WHERE `id` = ? LIMIT 1'):format(CHANNELS_TABLE),
        { channelId }
    )
    return normalizeChannelType(channelType) == 'group'
end

-- Cleans a list of phone numbers: no blanks, no duplicates, not the sender.
---@param list table
---@param selfPhone? SYPhoneNumber
---@return string[]
local function cleanPhoneList(list, selfPhone)
    local result, seen = {}, { [toPhoneKey(selfPhone) or ''] = true }
    if type(list) ~= 'table' then return result end
    for _, value in ipairs(list) do
        local phone = toOptionalString(value, 50)
        local key = phone and toPhoneKey(phone)
        if key and not seen[key] then
            seen[key] = true
            result[#result + 1] = phone
        end
    end
    return result
end

---@param channelId integer Conversation ID.
---@param phone SYPhoneNumber
---@return table?
local function groupInfo(channelId, phone)
    local channel = fetchChannelForPhone(channelId, phone)
    if not channel then return nil end

    local members = {}
    local rows = getMemberRows(channelId)
    for i = 1, #rows do
        members[#members + 1] = {
            phone = toCleanString(rows[i].phone_number),
            role = rows[i].role == 'admin' and 'admin' or 'member'
        }
    end

    channel.member_count = #members
    return {
        ok = true,
        channel = channel,
        members = members,
        isAdmin = getMemberRole(channelId, phone) == 'admin',
        selfPhone = phone
    }
end

---@param phones SYPhoneNumber[]
---@param exceptSource? integer
---@param channelId integer Conversation ID.
local function refreshPhones(phones, exceptSource, channelId)
    for _, memberPhone in ipairs(phones) do
        local target = getSourceByPhoneNumber(memberPhone)
        if target and target ~= exceptSource then
            TriggerClientEvent('SY_SmartPhone:client:message:refresh', target, {
                channelId = channelId,
                notify = false
            })
        end
    end
end

-- Returns a private chat with a number, creating it when needed (no message sent).
---@param source integer
---@param payload table
---@param phone SYPhoneNumber
---@return table
registerPhoneCallback('OpenPrivate', function(source, payload, phone)
    local data = type(payload) == 'table' and payload or {}
    local channelId, channelError = resolveChannelForSend(phone, { targetPhone = data.targetPhone })
    if not channelId then
        return { ok = false, error = channelError }
    end

    MySQL.update.await(
        ('UPDATE `%s` SET `hidden` = 0 WHERE `channel_id` = ? AND `phone_number` = ?'):format(MEMBERS_TABLE),
        { channelId, phone }
    )

    local channels = fetchChannelsByPhone(phone, 80)
    return {
        ok = true,
        channelId = channelId,
        channels = channels,
        totalUnread = countUnread(channels),
        selfPhone = phone
    }
end)

---@param source integer
---@param payload table
---@param phone SYPhoneNumber
---@return table
registerPhoneCallback('CreateGroup', function(source, payload, phone)
    local data = type(payload) == 'table' and payload or {}
    local members = cleanPhoneList(data.members, phone)
    if #members < 2 then
        return { ok = false, error = 'Add at least two people to make a group.' }
    end
    if #members + 1 > MAX_GROUP_MEMBERS then
        return { ok = false, error = ('A group can have up to %d people.'):format(MAX_GROUP_MEMBERS) }
    end

    local name = toOptionalString(data.name, 60) or 'Group'
    local avatar = isHttpUrl(data.avatar) and toOptionalString(data.avatar, 255) or nil
    local channelId = tonumber(MySQL.insert.await(
        ('INSERT INTO `%s` (`type`, `name`, `avatar`) VALUES (?, ?, ?)'):format(CHANNELS_TABLE),
        { 'group', name, avatar }
    ))
    if not channelId or channelId < 1 then
        return { ok = false, error = 'Failed to create the group.' }
    end

    MySQL.insert.await(
        ('INSERT INTO `%s` (`channel_id`, `phone_number`, `role`) VALUES (?, ?, ?)'):format(MEMBERS_TABLE),
        { channelId, phone, 'admin' }
    )
    for _, member in ipairs(members) do
        addChannelMember(channelId, member)
    end

    refreshPhones(members, source, channelId)

    local channels = fetchChannelsByPhone(phone, 80)
    return {
        ok = true,
        channelId = channelId,
        channel = fetchChannelForPhone(channelId, phone),
        channels = channels,
        totalUnread = countUnread(channels),
        selfPhone = phone
    }
end)

---@param source integer
---@param payload table
---@param phone SYPhoneNumber
---@return table
registerPhoneCallback('GetGroupInfo', function(source, payload, phone)
    local data = type(payload) == 'table' and payload or {}
    local channelId = math.floor(tonumber(data.channelId) or 0)
    if channelId < 1 or not isGroup(channelId) then
        return { ok = false, error = 'Group not found.' }
    end
    return groupInfo(channelId, phone) or { ok = false, error = 'Group not found.' }
end)

-- Admin only: rename the group or change its photo.
-- After a group is edited: refresh the members quietly and answer with the group and inbox.
--- Reload group details after a membership change.
---@param source integer Server player ID.
---@param phone SYPhoneNumber
---@param channelId integer Conversation ID.
---@return table
local function refreshGroup(source, phone, channelId)
    notifyChannelMembers(channelId, source, phone, nil, true)
    local info = groupInfo(channelId, phone)
    if not info then return { ok = false } end
    info.channels = fetchChannelsByPhone(phone, 80)
    return info
end

---@param source integer
---@param payload table
---@param phone SYPhoneNumber
---@return table
registerPhoneCallback('UpdateGroup', function(source, payload, phone)
    local data = type(payload) == 'table' and payload or {}
    local channelId = math.floor(tonumber(data.channelId) or 0)
    if channelId < 1 or not isGroup(channelId) or getMemberRole(channelId, phone) ~= 'admin' then
        return { ok = false, error = 'Only the group admin can change the group.' }
    end

    if data.name ~= nil then
        local name = toOptionalString(data.name, 60)
        if not name then return { ok = false, error = 'Enter a group name.' } end
        MySQL.update.await(('UPDATE `%s` SET `name` = ? WHERE `id` = ?'):format(CHANNELS_TABLE), { name, channelId })
    end

    if data.avatar ~= nil then
        local avatar = toOptionalString(data.avatar, 255)
        if avatar and not isHttpUrl(avatar) then return { ok = false, error = 'Invalid image.' } end
        MySQL.update.await(('UPDATE `%s` SET `avatar` = ? WHERE `id` = ?'):format(CHANNELS_TABLE), { avatar, channelId })
    end

    return refreshGroup(source, phone, channelId)
end)

-- Admin only: add people to the group.
---@param source integer
---@param payload table
---@param phone SYPhoneNumber
---@return table
registerPhoneCallback('AddGroupMembers', function(source, payload, phone)
    local data = type(payload) == 'table' and payload or {}
    local channelId = math.floor(tonumber(data.channelId) or 0)
    if channelId < 1 or not isGroup(channelId) or getMemberRole(channelId, phone) ~= 'admin' then
        return { ok = false, error = 'Only the group admin can add people.' }
    end

    local additions = cleanPhoneList(data.members, phone)
    local current = getMemberRows(channelId)
    if #current + #additions > MAX_GROUP_MEMBERS then
        return { ok = false, error = ('A group can have up to %d people.'):format(MAX_GROUP_MEMBERS) }
    end
    for _, member in ipairs(additions) do
        addChannelMember(channelId, member)
    end

    return refreshGroup(source, phone, channelId)
end)

-- Admin only: remove another member from the group.
---@param source integer
---@param payload table
---@param phone SYPhoneNumber
---@return table
registerPhoneCallback('RemoveGroupMember', function(source, payload, phone)
    local data = type(payload) == 'table' and payload or {}
    local channelId = math.floor(tonumber(data.channelId) or 0)
    if channelId < 1 or not isGroup(channelId) or getMemberRole(channelId, phone) ~= 'admin' then
        return { ok = false, error = 'Only the group admin can remove people.' }
    end

    local target = toOptionalString(data.phone, 50)
    if not target or toPhoneKey(target) == toPhoneKey(phone) or not isChannelMember(channelId, target) then
        return { ok = false, error = 'That person is not in the group.' }
    end

    MySQL.query.await(
        ('DELETE FROM `%s` WHERE `channel_id` = ? AND `phone_number` = ?'):format(MEMBERS_TABLE),
        { channelId, target }
    )
    refreshPhones({ target }, source, channelId)

    return refreshGroup(source, phone, channelId)
end)

---@param channelId integer Conversation ID.
local function deleteChannelCompletely(channelId)
    MySQL.query.await(('DELETE FROM `%s` WHERE `channel_id` = ?'):format(MESSAGES_TABLE), { channelId })
    MySQL.query.await(('DELETE FROM `%s` WHERE `channel_id` = ?'):format(MEMBERS_TABLE), { channelId })
    MySQL.query.await(('DELETE FROM `%s` WHERE `id` = ?'):format(CHANNELS_TABLE), { channelId })
end

-- Leave a group. The next member becomes admin; an empty group is deleted.
---@param source integer
---@param payload table
---@param phone SYPhoneNumber
---@return table
registerPhoneCallback('LeaveGroup', function(source, payload, phone)
    local data = type(payload) == 'table' and payload or {}
    local channelId = math.floor(tonumber(data.channelId) or 0)
    if channelId < 1 or not isGroup(channelId) or not isChannelMember(channelId, phone) then
        return { ok = false, error = 'Group not found.' }
    end

    local wasAdmin = getMemberRole(channelId, phone) == 'admin'
    MySQL.query.await(
        ('DELETE FROM `%s` WHERE `channel_id` = ? AND `phone_number` = ?'):format(MEMBERS_TABLE),
        { channelId, phone }
    )

    local rest = getMemberRows(channelId)
    if #rest == 0 then
        deleteChannelCompletely(channelId)
    else
        if wasAdmin then
            MySQL.update.await(
                ('UPDATE `%s` SET `role` = ? WHERE `channel_id` = ? AND `phone_number` = ?'):format(MEMBERS_TABLE),
                { 'admin', channelId, rest[1].phone_number }
            )
        end
        notifyChannelMembers(channelId, source, phone, nil, true)
    end

    local channels = fetchChannelsByPhone(phone, 80)
    return { ok = true, channels = channels, totalUnread = countUnread(channels), selfPhone = phone }
end)

-- Admin only: delete the group and its messages for everyone.
---@param source integer
---@param payload table
---@param phone SYPhoneNumber
---@return table
registerPhoneCallback('DeleteGroup', function(source, payload, phone)
    local data = type(payload) == 'table' and payload or {}
    local channelId = math.floor(tonumber(data.channelId) or 0)
    if channelId < 1 or not isGroup(channelId) or getMemberRole(channelId, phone) ~= 'admin' then
        return { ok = false, error = 'Only the group admin can delete the group.' }
    end

    local phones = {}
    for _, row in ipairs(getMemberRows(channelId)) do
        phones[#phones + 1] = row.phone_number
    end
    deleteChannelCompletely(channelId)
    refreshPhones(phones, source, channelId)

    local channels = fetchChannelsByPhone(phone, 80)
    return { ok = true, channels = channels, totalUnread = countUnread(channels), selfPhone = phone }
end)

---@param payload table
RegisterNetEvent('SY_SmartPhone:server:message:Send', function(payload)
    sendMessageForSource(source, payload)
end)

CreateThread(function()
    CHANNELS_TABLE = sanitizeTableName(Config.MessageChannelsTableName, DEFAULT_CHANNELS_TABLE)
    MEMBERS_TABLE = sanitizeTableName(Config.MessageMembersTableName, DEFAULT_MEMBERS_TABLE)
    MESSAGES_TABLE = sanitizeTableName(Config.MessagesTableName, DEFAULT_MESSAGES_TABLE)
    ensureTables()
end)

