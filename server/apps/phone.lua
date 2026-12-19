local callStates = {}
local activeCalls = {}
local DEFAULT_RECENT_CALLS_TABLE = 'sy_smartphone_recent_calls'
local RECENT_CALLS_TABLE = DEFAULT_RECENT_CALLS_TABLE
local RECENT_CALLS_STORAGE = 'legacy'
local RECENT_CALLS_COLUMNS = {}
local CONTACTS_TABLE = 'sy_smartphone_contacts'
local CONTACT_NAME_MAX_LENGTH = 50
local CONTACT_PHONE_MAX_LENGTH = 50

---@param src integer Server player ID.
---@return string?
local function getPlayerIdentifier(src)
    return SySmartPhone and SySmartPhone.GetPlayerIdentifier(src) or nil
end

---@param src integer Server player ID.
---@param fallback? string
---@return string
local function getPlayerNameBySource(src, fallback)
    return SySmartPhone and SySmartPhone.GetPlayerName(src, fallback) or ('Player %s'):format(src)
end

local getPhoneBySource = SySmartPhone.GetPhoneBySource

local toCleanString = ToCleanString
local toPhoneKey = ToPhoneKey

---@param value any
---@return string?
local function toCallIdKey(value)
    return toCleanString(value)
end

local sanitizeTableName = SanitizeTableName

---@param value any
---@return string
local function normalizeCallType(value)
    local callType = toCleanString(value)
    if not callType then
        return 'outgoing'
    end

    callType = callType:lower()
    if callType == 'incoming' or callType == 'outgoing' or callType == 'missed' then
        return callType
    end

    return 'outgoing'
end

---@param createdAt? string|number
---@return string
local function formatRecentCallLabel(createdAt)
    if type(createdAt) == 'string' and #createdAt >= 16 then
        return createdAt:sub(12, 16)
    end

    return ('%s:%s'):format(os.date('%H'), os.date('%M'))
end

local toTrimmedLimitedString = ToOptionalString

---@param value any
---@return string?
local function normalizeContactPhone(value)
    local cleaned = toTrimmedLimitedString(value, CONTACT_PHONE_MAX_LENGTH)
    if not cleaned then
        return nil
    end

    local digitsOnly = cleaned:gsub('%D', '')
    if digitsOnly ~= '' then
        return digitsOnly:sub(1, CONTACT_PHONE_MAX_LENGTH)
    end

    return cleaned
end

---@param value any
---@param fallback? string
---@return string?
local function normalizeContactName(value, fallback)
    local name = toTrimmedLimitedString(value, CONTACT_NAME_MAX_LENGTH)
    if name then
        return name
    end

    return toTrimmedLimitedString(fallback, CONTACT_NAME_MAX_LENGTH)
end

--- Initialize call history storage.
local function ensureRecentCallsTable()
    MySQL.query.await(([[
        CREATE TABLE IF NOT EXISTS `%s` (
            `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            `identifier` VARCHAR(64) NOT NULL,
            `phone_number` VARCHAR(32) NOT NULL,
            `display_name` VARCHAR(120) NULL,
            `call_type` VARCHAR(16) NOT NULL,
            `anonymous` TINYINT(1) NOT NULL DEFAULT 0,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            KEY `idx_identifier_created` (`identifier`, `created_at`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ]]):format(RECENT_CALLS_TABLE))
end

---@return table?
local function getRecentCallsTableColumns()
    local ok, rowsOrError = pcall(function()
        return MySQL.query.await(('SHOW COLUMNS FROM `%s`'):format(RECENT_CALLS_TABLE))
    end)

    if not ok or type(rowsOrError) ~= 'table' then
        return nil
    end

    local columns = {}
    for i = 1, #rowsOrError do
        local row = rowsOrError[i]
        local field = toCleanString(row.Field or row.COLUMN_NAME)
        if field then
            columns[field] = true
        end
    end

    return columns
end

---@return 'legacy'|'history'|'unknown'|nil
local function detectRecentCallsStorage()
    local columns = getRecentCallsTableColumns()
    RECENT_CALLS_COLUMNS = columns or {}

    if not columns then
        return nil
    end

    if columns.identifier and columns.phone_number and columns.call_type then
        return 'legacy'
    end

    if columns.call_id and columns.phone_number and columns.is_outgoing and columns.answer_status then
        return 'history'
    end

    return 'unknown'
end

---@param limit? integer
---@return number
local function normalizeRecentCallsLimit(limit)
    local safeLimit = math.floor(tonumber(limit) or 30)
    if safeLimit < 1 then
        safeLimit = 1
    elseif safeLimit > 100 then
        safeLimit = 100
    end
    return safeLimit
end

---@param value any
---@return string[]
local function buildPhoneSearchValues(value)
    local values = {}
    local seen = {}

    ---@param candidate string|number|nil
    local function push(candidate)
        local clean = toCleanString(candidate)
        if not clean or seen[clean] then
            return
        end

        seen[clean] = true
        values[#values + 1] = clean
    end

    push(value)
    push(normalizeContactPhone(value))
    push(toPhoneKey(value))

    return values
end

---@param row table
---@return string
local function mapHistoryCallType(row)
    local isOutgoing = tonumber(row.is_outgoing) == 1
    if isOutgoing then
        return 'outgoing'
    end

    local joinedRaw = row.joined
    local hasJoinedState = joinedRaw ~= nil
    local joined = joinedRaw == true or tonumber(joinedRaw) == 1
    if hasJoinedState and not joined then
        return 'missed'
    end

    local answerStatus = tonumber(row.answer_status)
    if answerStatus ~= nil and answerStatus <= 0 then
        return 'missed'
    end

    return 'incoming'
end

--- Initialize contact storage.
local function ensureContactsTable()
    MySQL.query.await(([[
        CREATE TABLE IF NOT EXISTS `%s` (
            `id` INT(11) NOT NULL AUTO_INCREMENT,
            `owner_phone` CHAR(50) NOT NULL COLLATE 'utf8mb4_unicode_ci',
            `target_phone` CHAR(50) NOT NULL COLLATE 'utf8mb4_unicode_ci',
            `name` CHAR(50) NOT NULL COLLATE 'utf8mb4_unicode_ci',
            `block` TINYINT(4) NULL DEFAULT NULL,
            `fav` TINYINT(4) NULL DEFAULT NULL,
            PRIMARY KEY (`id`) USING BTREE,
            INDEX `idx_contacts_owner_name` (`owner_phone`, `name`) USING BTREE,
            INDEX `idx_owner_fav` (`fav`) USING BTREE
        )
        COLLATE='utf8mb4_unicode_ci'
        ENGINE=InnoDB;
    ]]):format(CONTACTS_TABLE))
end

---@param identifier string Persistent owner key.
---@param callType string
---@param payload table
---@return boolean
local function saveRecentCallByIdentifier(identifier, callType, payload)
    if RECENT_CALLS_STORAGE ~= 'legacy' then
        return false
    end

    if not identifier or type(payload) ~= 'table' then
        return false
    end

    local targetNumber = toCleanString(payload.number)
    if not targetNumber then
        return false
    end

    local displayName = toCleanString(payload.name)
    local normalizedType = normalizeCallType(callType)
    local anonymous = payload.anonymous == true and 1 or 0

    MySQL.insert.await(
        ('INSERT INTO `%s` (`identifier`, `phone_number`, `display_name`, `call_type`, `anonymous`) VALUES (?, ?, ?, ?, ?)')
        :format(RECENT_CALLS_TABLE),
        { identifier, targetNumber, displayName, normalizedType, anonymous }
    )

    return true
end

---@param src integer Server player ID.
---@param callType string
---@param payload table
---@return boolean
local function saveRecentCallBySource(src, callType, payload)
    if RECENT_CALLS_STORAGE ~= 'legacy' then
        return false
    end

    local identifier = getPlayerIdentifier(src)
    if not identifier then
        return false
    end

    return saveRecentCallByIdentifier(identifier, callType, payload)
end

---@param identifier string Persistent owner key.
---@param limit? integer
---@return table[]
local function getRecentCallsByIdentifier(identifier, limit)
    if not identifier then
        return {}
    end

    local safeLimit = normalizeRecentCallsLimit(limit)

    local rows = MySQL.query.await(
        ('SELECT `id`, `phone_number`, `display_name`, `call_type`, `anonymous`, `created_at`, UNIX_TIMESTAMP(`created_at`) AS `ts` FROM `%s` WHERE `identifier` = ? ORDER BY `id` DESC LIMIT ?')
        :format(RECENT_CALLS_TABLE),
        { identifier, safeLimit }
    ) or {}

    local recentCalls = {}
    for i = 1, #rows do
        local row = rows[i]
        local number = toCleanString(row.phone_number)
        if number then
            recentCalls[#recentCalls + 1] = {
                id = tonumber(row.id),
                name = toCleanString(row.display_name) or number,
                number = number,
                type = normalizeCallType(row.call_type),
                anonymous = tonumber(row.anonymous) == 1,
                time = formatRecentCallLabel(row.created_at),
                date = tonumber(row.ts)
            }
        end
    end

    return recentCalls
end

---@param ownerPhone SYPhoneNumber
---@param limit? integer
---@return table[]
local function getRecentCallsByHistoryNumber(ownerPhone, limit)
    local searchValues = buildPhoneSearchValues(ownerPhone)
    if #searchValues == 0 then
        return {}
    end

    local safeLimit = normalizeRecentCallsLimit(limit)
    local historyOrderColumn = RECENT_CALLS_COLUMNS.id and '`history_peer`.`id`' or '`history_peer`.`created_at`'
    local peerWhere =
    '`history_peer`.`call_id` = `self`.`call_id` AND `history_peer`.`phone_number` <> `self`.`phone_number`'
    if RECENT_CALLS_COLUMNS.is_deleted then
        peerWhere = peerWhere .. ' AND `history_peer`.`is_deleted` = 0'
    end

    local peerPhoneSubquery = ([[(
        SELECT `history_peer`.`phone_number`
        FROM `%s` AS `history_peer`
        WHERE %s
        ORDER BY %s DESC
        LIMIT 1
    ) AS `peer_phone_number`]]):format(RECENT_CALLS_TABLE, peerWhere, historyOrderColumn)

    local selectedColumns = {
        '`self`.`phone_number`',
        '`self`.`is_outgoing`',
        '`self`.`answer_status`',
        '`self`.`created_at`',
        'UNIX_TIMESTAMP(`self`.`created_at`) AS `ts`',
        peerPhoneSubquery
    }

    if RECENT_CALLS_COLUMNS.joined then
        selectedColumns[#selectedColumns + 1] = '`self`.`joined`'
    end
    if RECENT_CALLS_COLUMNS.join_time then
        selectedColumns[#selectedColumns + 1] = '`self`.`join_time`'
    end
    if RECENT_CALLS_COLUMNS.leave_time then
        selectedColumns[#selectedColumns + 1] = '`self`.`leave_time`'
    end

    local placeholders = {}
    for _ = 1, #searchValues do
        placeholders[#placeholders + 1] = '?'
    end

    local orderByColumn = RECENT_CALLS_COLUMNS.id and '`self`.`id`' or '`self`.`created_at`'
    local sql = ('SELECT %s FROM `%s` AS `self` WHERE `self`.`phone_number` IN (%s)')
        :format(table.concat(selectedColumns, ', '), RECENT_CALLS_TABLE, table.concat(placeholders, ', '))

    if RECENT_CALLS_COLUMNS.is_deleted then
        sql = sql .. ' AND `self`.`is_deleted` = 0'
    end

    sql = sql .. (' ORDER BY %s DESC LIMIT ?'):format(orderByColumn)

    local params = {}
    for i = 1, #searchValues do
        params[#params + 1] = searchValues[i]
    end
    params[#params + 1] = safeLimit

    local rows = MySQL.query.await(sql, params) or {}
    local recentCalls = {}
    for i = 1, #rows do
        local row = rows[i]
        local number = toCleanString(row.peer_phone_number) or toCleanString(row.phone_number)
        if number then
            local timeSource = toCleanString(row.leave_time) or toCleanString(row.join_time) or
                toCleanString(row.created_at)
            recentCalls[#recentCalls + 1] = {
                name = number,
                number = number,
                type = mapHistoryCallType(row),
                anonymous = false,
                time = formatRecentCallLabel(timeSource),
                date = tonumber(row.ts)
            }
        end
    end

    return recentCalls
end

---@param src integer Server player ID.
---@param limit? integer
---@return table[]
local function getRecentCallsBySource(src, limit)
    if RECENT_CALLS_STORAGE == 'history' then
        local ownerPhone = getPhoneBySource(src)
        if not ownerPhone then return {} end
        return getRecentCallsByHistoryNumber(ownerPhone, limit)
    end

    if RECENT_CALLS_STORAGE ~= 'legacy' then
        return {}
    end

    local identifier = getPlayerIdentifier(src)
    if not identifier then
        return {}
    end

    return getRecentCallsByIdentifier(identifier, limit)
end

---@param ownerPhone SYPhoneNumber
---@return table[]
local function getContactsByOwnerPhone(ownerPhone)
    local normalizedOwner = normalizeContactPhone(ownerPhone)
    if not normalizedOwner then
        return {}
    end

    local rows = MySQL.query.await(
        ('SELECT `target_phone`, `name`, `fav`, `block` FROM `%s` WHERE `owner_phone` = ? ORDER BY COALESCE(`fav`, 0) DESC, `name` ASC, `id` ASC')
        :format(CONTACTS_TABLE),
        { normalizedOwner }
    ) or {}

    local contacts = {}
    local seenByNumber = {}
    for i = 1, #rows do
        local row = rows[i]
        local number = normalizeContactPhone(row.target_phone)
        if number then
            local key = toPhoneKey(number) or number
            if not seenByNumber[key] then
                seenByNumber[key] = true
                contacts[#contacts + 1] = {
                    name = normalizeContactName(row.name, number) or number,
                    number = number,
                    favorite = tonumber(row.fav) == 1,
                    blocked = tonumber(row.block) == 1
                }
            end
        end
    end

    return contacts
end

---@param contacts table
---@param targetNumber SYPhoneNumber
---@return table?
local function findContactByNumber(contacts, targetNumber)
    local normalizedTarget = normalizeContactPhone(targetNumber)
    if not normalizedTarget then
        return nil
    end

    local targetKey = toPhoneKey(normalizedTarget) or normalizedTarget
    for i = 1, #contacts do
        local contact = contacts[i]
        local number = normalizeContactPhone(type(contact) == 'table' and contact.number or nil)
        if number then
            local key = toPhoneKey(number) or number
            if key == targetKey then
                return contact
            end
        end
    end

    return nil
end

---@param ownerPhone SYPhoneNumber
---@param targetPhone SYPhoneNumber
---@param name string
---@return boolean
local function saveOrUpdateContact(ownerPhone, targetPhone, name)
    local normalizedOwner = normalizeContactPhone(ownerPhone)
    local normalizedTarget = normalizeContactPhone(targetPhone)
    local normalizedName = normalizeContactName(name, normalizedTarget)

    if not normalizedOwner or not normalizedTarget or not normalizedName then
        return false
    end

    local updatedRows = MySQL.update.await(
        ('UPDATE `%s` SET `name` = ? WHERE `owner_phone` = ? AND `target_phone` = ?'):format(CONTACTS_TABLE),
        { normalizedName, normalizedOwner, normalizedTarget }
    )

    if (tonumber(updatedRows) or 0) < 1 then
        MySQL.insert.await(
            ('INSERT INTO `%s` (`owner_phone`, `target_phone`, `name`) VALUES (?, ?, ?)'):format(CONTACTS_TABLE),
            { normalizedOwner, normalizedTarget, normalizedName }
        )
    end

    return true
end

---@param value any
---@param fallback any
---@return 0|1
local function normalizeContactFlag(value, fallback)
    if value == nil then
        return fallback == 1 and 1 or 0
    end

    if value == true then
        return 1
    end

    if value == false then
        return 0
    end

    local number = tonumber(value)
    if number ~= nil then
        return number >= 1 and 1 or 0
    end

    local text = toCleanString(value)
    if text then
        text = text:lower()
        if text == '1' or text == 'true' or text == 'yes' or text == 'on' then
            return 1
        end
    end

    return 0
end

---@param ownerPhone SYPhoneNumber
---@param targetPhone SYPhoneNumber
---@return table?
local function findContactByOwnerAndTarget(ownerPhone, targetPhone)
    local normalizedOwner = normalizeContactPhone(ownerPhone)
    local normalizedTarget = normalizeContactPhone(targetPhone)
    if not normalizedOwner or not normalizedTarget then
        return nil
    end

    return MySQL.single.await(
        ('SELECT `id`, `target_phone`, `name`, `fav`, `block` FROM `%s` WHERE `owner_phone` = ? AND `target_phone` = ? ORDER BY `id` ASC LIMIT 1')
        :format(CONTACTS_TABLE),
        { normalizedOwner, normalizedTarget }
    )
end

---@param ownerPhone SYPhoneNumber
---@param currentTargetPhone SYPhoneNumber
---@param updates table
---@return boolean, string|table
local function updateContactByOwnerPhone(ownerPhone, currentTargetPhone, updates)
    local payload = type(updates) == 'table' and updates or {}
    local normalizedOwner = normalizeContactPhone(ownerPhone)
    local normalizedCurrentTarget = normalizeContactPhone(currentTargetPhone)
    if not normalizedOwner or not normalizedCurrentTarget then
        return false, 'Invalid contact number.'
    end

    local existing = findContactByOwnerAndTarget(normalizedOwner, normalizedCurrentTarget)
    if not existing then
        return false, 'Contact not found.'
    end

    local nextNumber = normalizeContactPhone(payload.number or payload.target_phone or existing.target_phone)
    if not nextNumber then
        return false, 'Invalid phone number.'
    end

    local ownerKey = toPhoneKey(normalizedOwner)
    local targetKey = toPhoneKey(nextNumber)
    if ownerKey and targetKey and ownerKey == targetKey then
        return false, 'You cannot save your own number.'
    end

    local existingNumber = normalizeContactPhone(existing.target_phone) or normalizedCurrentTarget
    local existingKey = toPhoneKey(existingNumber)
    local nextKey = toPhoneKey(nextNumber)
    if nextKey and existingKey and nextKey ~= existingKey then
        local duplicate = findContactByOwnerAndTarget(normalizedOwner, nextNumber)
        if duplicate then
            return false, 'A contact with this number already exists.'
        end
    end

    local nextName = toTrimmedLimitedString(payload.name, CONTACT_NAME_MAX_LENGTH)
    if not nextName then
        nextName = normalizeContactName(existing.name, nextNumber)
    end
    if not nextName then
        nextName = normalizeContactName(nextNumber, nextNumber)
    end

    if not nextName then
        return false, 'Invalid contact name.'
    end

    local nextFavorite = normalizeContactFlag(payload.favorite, tonumber(existing.fav))
    local nextBlocked = normalizeContactFlag(payload.blocked, tonumber(existing.block))

    local updatedRows = MySQL.update.await(
        ('UPDATE `%s` SET `target_phone` = ?, `name` = ?, `fav` = ?, `block` = ? WHERE `id` = ?'):format(CONTACTS_TABLE),
        { nextNumber, nextName, nextFavorite, nextBlocked, existing.id }
    )

    if (tonumber(updatedRows) or 0) < 1 then
        return false, 'Failed to update contact.'
    end

    return true, {
        name = nextName,
        number = nextNumber,
        favorite = nextFavorite == 1,
        blocked = nextBlocked == 1
    }
end

---@param ownerPhone SYPhoneNumber
---@param targetPhone SYPhoneNumber
---@return boolean
local function deleteContactByOwnerPhone(ownerPhone, targetPhone)
    local normalizedOwner = normalizeContactPhone(ownerPhone)
    local normalizedTarget = normalizeContactPhone(targetPhone)
    if not normalizedOwner or not normalizedTarget then
        return false
    end

    local deletedRows = MySQL.update.await(
        ('DELETE FROM `%s` WHERE `owner_phone` = ? AND `target_phone` = ?'):format(CONTACTS_TABLE),
        { normalizedOwner, normalizedTarget }
    )

    return (tonumber(deletedRows) or 0) > 0
end

local getSourceByPhoneNumber = GetSourceByPhoneNumber


local MAX_CALL_MEMBERS = 5
-- Who may leave a voicemail for whom: set when a call starts ringing, cleared when it is answered.
local voicemailAllowed = {}

-- True when `ownerPhone` has blocked `otherPhone` in their contacts.
--- Check whether the owner has blocked the other number.
---@param ownerPhone? SYPhoneNumber
---@param otherPhone? SYPhoneNumber
---@return boolean
function PhoneIsBlocked(ownerPhone, otherPhone)
    local owner = normalizeContactPhone(ownerPhone)
    local other = normalizeContactPhone(otherPhone)
    if not owner or not other then return false end

    local hit = MySQL.scalar.await(
        ('SELECT 1 FROM `%s` WHERE `owner_phone` = ? AND `target_phone` = ? AND `block` = 1 LIMIT 1'):format(CONTACTS_TABLE),
        { owner, other }
    )
    return hit ~= nil
end

---@param t table
---@return number
local function countKeys(t)
    local n = 0
    for _ in pairs(t) do n = n + 1 end
    return n
end

-- Sends every answered member the other people in the call. Server ids are used for voice muting.
---@param key string
---@param call table
local function pushMembers(key, call)
    for src in pairs(call.members) do
        local list = {}
        for _, other in ipairs(call.order) do
            if other ~= src and (call.members[other] or call.ringing[other]) then
                list[#list + 1] = {
                    id = other,
                    number = not call.hidden[other] and getPhoneBySource(other) or nil,
                    live = call.members[other] == true,
                    muted = call.muted[other] == true,
                }
            end
        end
        TriggerClientEvent('SY_SmartPhone:client:CallMembers', src, tonumber(key), list)
    end
end

---@param key string
---@param call table
---@param except? integer
---@param declined? boolean The person rung turned it down: the caller hears the busy message.
local function endCall(key, call, except, declined)
    activeCalls[key] = nil
    for _, src in ipairs(call.order) do
        if src ~= except and (call.members[src] or call.ringing[src]) then
            TriggerClientEvent('SY_SmartPhone:client:CancelCall', src, declined == true)
        end
    end
end

---@param src integer Server player ID.
---@param key string
---@param missed? boolean It rang out on this player's phone, rather than being declined.
local function leaveCall(src, key, missed)
    local call = activeCalls[key]
    if not call then return end

    if call.ringing[src] then
        call.ringing[src] = nil
        -- The person first rung declined or missed it: the call is over.
        if not call.started then return endCall(key, call, src, not missed) end
        return pushMembers(key, call)
    end

    if not call.members[src] then return end
    call.members[src] = nil
    call.muted[src] = nil

    if not call.started or countKeys(call.members) < 2 then
        return endCall(key, call, src)
    end
    pushMembers(key, call)
end

---@param src integer Server player ID.
local function leaveAllCalls(src)
    for key, call in pairs(activeCalls) do
        if call.members[src] or call.ringing[src] then
            leaveCall(src, key, true)
        end
    end
end

---@param callData table
RegisterNetEvent('SY_SmartPhone:server:CancelCall', function(callData)
    local src = source
    local key = type(callData) == 'table' and toCallIdKey(callData.CallId) or nil
    if key and activeCalls[key] then
        return leaveCall(src, key, callData.Missed == true)
    end
    leaveAllCalls(src)
end)

---@param inCall boolean
RegisterNetEvent('SY_SmartPhone:server:SetCallState', function(inCall)
    callStates[source] = inCall == true or nil
end)

---@param callType string
---@param data table
RegisterNetEvent('SY_SmartPhone:server:AddRecentCall', function(callType, data)
    local src = source
    local payload = type(data) == 'table' and data or {}
    local label = ('%s:%s'):format(os.date('%H'), os.date('%M'))
    local normalizedType = normalizeCallType(callType)

    TriggerClientEvent('SY_SmartPhone:client:AddRecentCall', src, payload, label, normalizedType)
    saveRecentCallBySource(src, normalizedType, payload)

    local targetSource = getSourceByPhoneNumber(payload.number)
    if not targetSource or targetSource == src or PhoneBatteryIsDead(targetSource) or PhoneBatteryIsDead(src) then
        return
    end

    local callerNumber = getPhoneBySource(src)
    if not callerNumber then return end
    local hidden = payload.anonymous == true or PhoneQuick(src, 'hideNumber')
    local targetPayload = {
        name = not hidden and getPlayerNameBySource(src, callerNumber) or nil,
        number = not hidden and callerNumber or nil,
        anonymous = hidden
    }

    TriggerClientEvent('SY_SmartPhone:client:AddRecentCall', targetSource, targetPayload, label, 'outgoing')
    saveRecentCallBySource(targetSource, 'outgoing', targetPayload)
end)

---@param targetData table
---@param callId integer|string
---@param anonymousCall boolean
RegisterNetEvent('SY_SmartPhone:server:CallContact', function(targetData, callId, anonymousCall)
    local src = source
    local payload = type(targetData) == 'table' and targetData or {}
    local targetSource = getSourceByPhoneNumber(payload.number)
    local key = toCallIdKey(tonumber(callId))

    if not targetSource or targetSource == src or not key or activeCalls[key] then return end

    local callerNumber = getPhoneBySource(src)
    if not callerNumber then return end
    if PhoneIsBlocked(getPhoneBySource(targetSource), callerNumber) then return end
    if PhoneQuick(src, 'airplaneMode') or PhoneQuick(targetSource, 'airplaneMode') then return end
    anonymousCall = anonymousCall == true or PhoneQuick(src, 'hideNumber')

    activeCalls[key] = {
        caller = src,
        started = false,
        order = { src, targetSource },
        members = { [src] = true },
        ringing = { [targetSource] = true },
        hidden = { [src] = anonymousCall == true or nil },
        muted = {},
    }
    voicemailAllowed[src] = { phone = toPhoneKey(payload.number), expires = os.time() + 300 }

    TriggerClientEvent('SY_SmartPhone:client:GetCalled', targetSource, not anonymousCall and callerNumber or nil, tonumber(key), anonymousCall == true)
end)

---@param callData table
RegisterNetEvent('SY_SmartPhone:server:AnswerCall', function(callData)
    local src = source
    local key = type(callData) == 'table' and toCallIdKey(callData.CallId) or nil
    local call = key and activeCalls[key]
    if not key or not call or not call.ringing[src] then return end

    call.ringing[src] = nil
    call.members[src] = true

    if not call.started then
        call.started = true
        voicemailAllowed[call.caller] = nil
        TriggerClientEvent('SY_SmartPhone:client:AnswerCall', call.caller)
    end
    pushMembers(key, call)
end)

-- Rings another number into a call that is already going. Returns ok, locale key of the error.
---@param source integer
---@param callId integer|string
---@param number SYPhoneNumber
---@return boolean added, string? error
lib.callback.register('SY_SmartPhone:server:AddToCall', function(source, callId, number)
    local key = toCallIdKey(tonumber(callId))
    local call = key and activeCalls[key]
    if not key or not call or not call.started or not call.members[source] then return false, 'phone.unableToCall' end
    if countKeys(call.members) + countKeys(call.ringing) >= MAX_CALL_MEMBERS then return false, 'phone.callFull' end

    local targetSource = getSourceByPhoneNumber(number)
    if not targetSource or PhoneBatteryIsDead(targetSource) or PhoneQuick(targetSource, 'airplaneMode') then
        return false, 'phone.numberOffline'
    end
    if targetSource == source or call.members[targetSource] or call.ringing[targetSource] then
        return false, 'phone.unableToCall'
    end

    if callStates[targetSource] then return false, 'phone.busy' end

    local callerNumber = getPhoneBySource(source)
    if not callerNumber then return false, 'phone.unableToCall' end
    if PhoneIsBlocked(getPhoneBySource(targetSource), callerNumber) then return false, 'phone.unableToCall' end

    call.ringing[targetSource] = true
    call.order[#call.order + 1] = targetSource
    local hidden = call.hidden[source] == true
    TriggerClientEvent('SY_SmartPhone:client:GetCalled', targetSource, not hidden and callerNumber or nil, tonumber(key), hidden)
    pushMembers(key, call)
    return true
end)

-- Voice mute is applied by the other members' clients, so the server only relays it.
---@param callId integer|string
---@param muted boolean
RegisterNetEvent('SY_SmartPhone:server:CallMute', function(callId, muted)
    local src = source
    local key = toCallIdKey(tonumber(callId))
    local call = key and activeCalls[key]
    if not key or not call or not call.members[src] then return end

    call.muted[src] = muted == true or nil
    pushMembers(key, call)
end)

-- SaltyChat joins calls on the server (modules/voice/client.lua asks). Only a member may join.
---@param callId integer|string
---@param joining boolean
RegisterNetEvent('SY_SmartPhone:server:voiceCall', function(callId, joining)
    local src = source
    if GetResourceState('saltychat') ~= 'started' then return end
    local key = toCallIdKey(tonumber(callId))
    if not key then return end
    if joining == true then
        local call = activeCalls[key]
        if not call or not call.members[src] then return end
        exports.saltychat:AddPlayerToCall(tostring(callId), src)
    else
        exports.saltychat:RemovePlayerFromCall(tostring(callId), src)
    end
end)

-- Relays who is talking for the call pill's wave; a muted member reads as silent.
---@param callId integer|string
---@param talking boolean
RegisterNetEvent('SY_SmartPhone:server:CallTalking', function(callId, talking)
    local src = source
    local key = toCallIdKey(tonumber(callId))
    local call = key and activeCalls[key]
    if not key or not call or not call.members[src] then return end
    -- The client sends every 250 ms at most; this only stops a flood.
    if TooSoon(src, 'callTalking', 100) then return end

    local value = talking == true and not call.muted[src]
    for other in pairs(call.members) do
        if other ~= src then
            TriggerClientEvent('SY_SmartPhone:client:CallTalking', other, src, value)
        end
    end
end)

-- reason: why the call cannot go through, for the caller's message (web/sounds/phone_<reason>.wav).
-- A block reads as unavailable.
---@param source integer
---@param contactData table
---@return boolean canCall, boolean online, 'offline'|'busy'|'unavailable'? reason
lib.callback.register('SY_SmartPhone:server:GetCallState', function(source, contactData)
    local payload = type(contactData) == 'table' and contactData or {}
    local targetSource = getSourceByPhoneNumber(payload.number)
    if not targetSource then
        return false, false, 'offline'
    end

    if targetSource == source then
        return false, true
    end

    if PhoneQuick(source, 'airplaneMode') or not getPhoneBySource(source) then
        return false, true
    end

    -- A phone with a dead battery or in airplane mode cannot be reached.
    if PhoneBatteryIsDead(targetSource) or PhoneQuick(targetSource, 'airplaneMode') then
        return false, false, 'offline'
    end

    if PhoneIsBlocked(getPhoneBySource(targetSource), getPhoneBySource(source)) then
        return false, true, 'unavailable'
    end

    if callStates[targetSource] then
        return false, true, 'busy'
    end

    return true, true
end)

---@param source integer Server player ID.
---@param ownerOnly? boolean Require a phone belonging to this player.
---@return boolean
---@return string? itemName The phone item found, which picks the case colour.
function SySmartPhone.HasPhone(source, ownerOnly)
    if not Config.ItemRequired then return true end
    local identifier = SySmartPhone.GetPlayerIdentifier(source)
    if not identifier then return false end
    for _, item in ipairs(PhoneInventory.items(source)) do
        if IsPhoneItem(item.name) then
            if not Config.UniquePhone then return true, item.name end
            local metadata = item.metadata
            local owner = metadata.phoneOwner or metadata.owner
            if not owner then
                -- The first player to use a phone owns it. An inventory without metadata
                -- cannot keep an owner, so every phone there counts as the player's own.
                metadata.phoneOwner = identifier
                PhoneInventory.setMetadata(source, item, metadata)
                return true, item.name
            end
            if owner == identifier or (not ownerOnly and Config.AllowStolenPhones) then return true, item.name end
        end
    end
    return false
end

---@param source integer
---@return boolean
lib.callback.register('SY_SmartPhone:server:has_phone', function(source)
    return SySmartPhone.HasPhone(source, false)
end)

---@param source integer
---@param limit? integer
---@return table[]
lib.callback.register('SY_SmartPhone:server:GetRecentCalls', function(source, limit)
    return getRecentCallsBySource(source, limit)
end)

---@param source integer
---@return table[]
lib.callback.register('SY_SmartPhone:server:GetContacts', function(source)
    local ownerPhone = getPhoneBySource(source)
    if not ownerPhone then return {} end
    local ok, contactsOrError = pcall(function()
        return getContactsByOwnerPhone(ownerPhone)
    end)

    if not ok then
        print(('[SY_SmartPhone] Failed to fetch contacts for source %s: %s'):format(source, tostring(contactsOrError)))
        return {}
    end

    return contactsOrError
end)

---@param source integer
---@param data table
---@return table
lib.callback.register('SY_SmartPhone:server:AddContact', function(source, data)
    local payload = type(data) == 'table' and data or {}
    local ownerPhone = getPhoneBySource(source)
    if not ownerPhone then return { ok = false, error = 'Phone unavailable.' } end
    local targetPhone = normalizeContactPhone(payload.number or payload.target_phone)

    if not targetPhone then
        return {
            ok = false,
            error = 'Invalid phone number.'
        }
    end

    local ownerKey = toPhoneKey(ownerPhone)
    local targetKey = toPhoneKey(targetPhone)
    if ownerKey and targetKey and ownerKey == targetKey then
        return {
            ok = false,
            error = 'You cannot save your own number.'
        }
    end

    local displayName = normalizeContactName(payload.name, targetPhone)
    if not displayName then
        return {
            ok = false,
            error = 'Invalid contact name.'
        }
    end

    local ok, resultOrError = pcall(function()
        saveOrUpdateContact(ownerPhone, targetPhone, displayName)
        return getContactsByOwnerPhone(ownerPhone)
    end)

    if not ok then
        print(('[SY_SmartPhone] Failed to save contact for source %s: %s'):format(source, tostring(resultOrError)))
        return {
            ok = false,
            error = 'Failed to save contact.'
        }
    end

    local addedContact = findContactByNumber(resultOrError, targetPhone) or {
        name = displayName,
        number = targetPhone,
        favorite = false,
        blocked = false
    }

    return {
        ok = true,
        contact = addedContact,
        contacts = resultOrError
    }
end)

---@param source integer
---@param data table
---@return table
lib.callback.register('SY_SmartPhone:server:UpdateContact', function(source, data)
    local payload = type(data) == 'table' and data or {}
    local ownerPhone = getPhoneBySource(source)
    if not ownerPhone then return { ok = false, error = 'Phone unavailable.' } end
    local currentNumber = normalizeContactPhone(payload.currentNumber or payload.number or payload.target_phone)

    if not currentNumber then
        return {
            ok = false,
            error = 'Invalid contact number.'
        }
    end

    local ok, callbackOk, callbackDataOrError = pcall(function()
        local success, result = updateContactByOwnerPhone(ownerPhone, currentNumber, payload)
        if not success then
            return false, result
        end

        return true, {
            contact = result,
            contacts = getContactsByOwnerPhone(ownerPhone)
        }
    end)

    if not ok then
        print(('[SY_SmartPhone] Failed to update contact for source %s: %s'):format(source, tostring(callbackOk)))
        return {
            ok = false,
            error = 'Failed to update contact.'
        }
    end

    if callbackOk ~= true then
        return {
            ok = false,
            error = toCleanString(callbackDataOrError) or 'Failed to update contact.'
        }
    end

    return {
        ok = true,
        contact = callbackDataOrError.contact,
        contacts = callbackDataOrError.contacts
    }
end)

---@param source integer
---@param data table
---@return table
lib.callback.register('SY_SmartPhone:server:DeleteContact', function(source, data)
    local payload = type(data) == 'table' and data or {}
    local ownerPhone = getPhoneBySource(source)
    if not ownerPhone then return { ok = false, error = 'Phone unavailable.' } end
    local targetPhone = normalizeContactPhone(payload.number or payload.target_phone)

    if not targetPhone then
        return {
            ok = false,
            error = 'Invalid contact number.'
        }
    end

    local ok, resultOrError = pcall(function()
        local deleted = deleteContactByOwnerPhone(ownerPhone, targetPhone)
        if not deleted then
            return {
                ok = false,
                error = 'Contact not found.'
            }
        end

        return {
            ok = true,
            contacts = getContactsByOwnerPhone(ownerPhone)
        }
    end)

    if not ok then
        print(('[SY_SmartPhone] Failed to delete contact for source %s: %s'):format(source, tostring(resultOrError)))
        return {
            ok = false,
            error = 'Failed to delete contact.'
        }
    end

    return resultOrError
end)

-- GetSelfPhoneData registered in server/functions.lua

-- Recent calls: delete some or all of your own (only the built-in table supports it).
---@param source integer
---@param ids table
---@return boolean
lib.callback.register('SY_SmartPhone:server:DeleteRecentCalls', function(source, ids)
    local identifier = getPlayerIdentifier(source)
    if RECENT_CALLS_STORAGE ~= 'legacy' or not identifier then return false end

    if ids == 'all' then
        MySQL.update.await(('DELETE FROM `%s` WHERE `identifier` = ?'):format(RECENT_CALLS_TABLE), { identifier })
        return true
    end

    local clean = {}
    for _, value in ipairs(type(ids) == 'table' and ids or {}) do
        local id = math.floor(tonumber(value) or 0)
        if id > 0 and #clean < 200 then clean[#clean + 1] = id end
    end
    if #clean == 0 then return false end

    MySQL.update.await(
        ('DELETE FROM `%s` WHERE `identifier` = ? AND `id` IN (%s)')
            :format(RECENT_CALLS_TABLE, ('?'):rep(#clean, ', ')),
        { identifier, table.unpack(clean) }
    )
    return true
end)

-- Voicemail -------------------------------------------------------------------

local VOICEMAIL_TABLE = 'sy_smartphone_voicemails'
local VOICEMAIL_AUDIO_LIMIT = 400000 -- base64 characters, about 60 s of webm/opus
local MAX_VOICEMAIL_SECONDS = Config.Voicemail.MaxSeconds

--- Initialize voicemail storage.
local function ensureVoicemailTable()
    MySQL.query.await(([[
        CREATE TABLE IF NOT EXISTS `%s` (
            `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            `owner_phone` VARCHAR(50) NOT NULL,
            `caller_phone` VARCHAR(50) NULL,
            `hidden` TINYINT(1) NOT NULL DEFAULT 0,
            `audio` MEDIUMTEXT NOT NULL,
            `duration` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
            `is_read` TINYINT(1) NOT NULL DEFAULT 0,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            KEY `idx_owner` (`owner_phone`, `id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ]]):format(VOICEMAIL_TABLE))
end

---@param phone SYPhoneNumber
---@return table[]
local function getVoicemails(phone)
    local rows = MySQL.query.await(([[
        SELECT `id`, `caller_phone`, `hidden`, `audio`, `duration`, `is_read`, UNIX_TIMESTAMP(`created_at`) AS `ts`
        FROM `%s` WHERE `owner_phone` = ? ORDER BY `id` DESC LIMIT 50
    ]]):format(VOICEMAIL_TABLE), { phone }) or {}

    local list = {}
    for _, row in ipairs(rows) do
        local hidden = tonumber(row.hidden) == 1
        list[#list + 1] = {
            id = tonumber(row.id),
            phone = not hidden and toCleanString(row.caller_phone) or nil,
            hidden = hidden,
            url = row.audio,
            duration = tonumber(row.duration) or 0,
            read = tonumber(row.is_read) == 1,
            date = tonumber(row.ts)
        }
    end
    return list
end

---@param source integer
---@return table[]
lib.callback.register('SY_SmartPhone:server:GetVoicemails', function(source)
    local phone = getPhoneBySource(source)
    return phone and getVoicemails(phone) or {}
end)

-- action: 'read' or 'delete', only on your own voicemails.
---@param source integer
---@param id string|integer
---@param action string
---@return boolean
lib.callback.register('SY_SmartPhone:server:UpdateVoicemail', function(source, id, action)
    local phone = getPhoneBySource(source)
    local safeId = math.floor(tonumber(id) or 0)
    if not phone or safeId < 1 then return false end

    local sql = action == 'delete'
        and 'DELETE FROM `%s` WHERE `id` = ? AND `owner_phone` = ?'
        or 'UPDATE `%s` SET `is_read` = 1 WHERE `id` = ? AND `owner_phone` = ?'
    MySQL.update.await(sql:format(VOICEMAIL_TABLE), { safeId, phone })
    return true
end)

-- Leaves a recorded message for a number that did not answer.
---@param source integer
---@param payload table
---@return boolean
lib.callback.register('SY_SmartPhone:server:LeaveVoicemail', function(source, payload)
    if not Config.Voicemail.Enabled then return false end
    local data = type(payload) == 'table' and payload or {}
    local caller = getPhoneBySource(source)
    local target = normalizeContactPhone(data.number)
    local audio = type(data.audio) == 'string' and data.audio or ''
    local duration = math.floor(tonumber(data.duration) or 0)

    if not caller or not target or toPhoneKey(target) == toPhoneKey(caller) then return false end
    if #audio > VOICEMAIL_AUDIO_LIMIT or not audio:match('^data:audio/[%w%-%.%+]+[%w;=%-%.]*;base64,[%w%+/=]+$') then
        return false
    end
    if duration < 1 or duration > MAX_VOICEMAIL_SECONDS then return false end

    -- Only right after ringing this number without an answer.
    local allowed = voicemailAllowed[source]
    if not allowed or allowed.expires < os.time() or allowed.phone ~= toPhoneKey(target) then return false end
    voicemailAllowed[source] = nil

    MySQL.insert.await(
        ('INSERT INTO `%s` (`owner_phone`, `caller_phone`, `hidden`, `audio`, `duration`) VALUES (?, ?, ?, ?, ?)')
            :format(VOICEMAIL_TABLE),
        { target, caller, data.anonymous == true and 1 or 0, audio, duration }
    )

    SendPhoneNotification(target, 'Voicemail', data.anonymous == true and 'New voicemail' or caller, 'phone')
    local targetSource = getSourceByPhoneNumber(target)
    if targetSource then
        TriggerClientEvent('SY_SmartPhone:client:voicemailsUpdate', targetSource, getVoicemails(target))
    end
    return true
end)

CreateThread(function()
    RECENT_CALLS_TABLE = sanitizeTableName(Config.PhoneRecentCallsTableName, DEFAULT_RECENT_CALLS_TABLE)
    local detectedStorage = detectRecentCallsStorage()
    if detectedStorage ~= 'legacy' and detectedStorage ~= 'history' and RECENT_CALLS_TABLE == DEFAULT_RECENT_CALLS_TABLE then
        ensureRecentCallsTable()
        detectedStorage = detectRecentCallsStorage()
    end

    if detectedStorage == 'history' then
        RECENT_CALLS_STORAGE = 'history'
        print(('[SY_SmartPhone] Using call history schema for recent calls: `%s`.'):format(RECENT_CALLS_TABLE))
    elseif detectedStorage == 'legacy' then
        RECENT_CALLS_STORAGE = 'legacy'
    else
        RECENT_CALLS_STORAGE = 'disabled'
        print(('[SY_SmartPhone] Recent calls storage disabled: `%s` has an unsupported schema.'):format(
            RECENT_CALLS_TABLE))
    end

    ensureContactsTable()
    ensureVoicemailTable()
end)

AddEventHandler('playerDropped', function()
    local src = source
    callStates[src] = nil

    leaveAllCalls(src)
    voicemailAllowed[src] = nil
end)

-- Video calls --------------------------------------------------------------------------------
-- The server never carries video: it hands out ICE servers (Config.VideoCall) and relays
-- the WebRTC handshake between the two members of a live 1:1 call.

local PUBLIC_ICE = {
    { urls = 'stun:stun.l.google.com:19302' },
    { urls = { 'turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478' }, username = 'peerjs', credential = 'peerjsp' },
}
local cloudflareIce, cloudflareIceUntil = nil, 0

---@return table?
local function videoConfig()
    local config = Config.VideoCall
    return type(config) == 'table' and config.enabled == true and config or nil
end

-- Cloudflare TURN: short-lived credentials from the key, shared by everyone for 30 minutes.
---@return table[]?
local function cloudflareIceServers()
    if cloudflareIce and os.time() < cloudflareIceUntil then return cloudflareIce end
    local cloudflare = { keyId = Secrets.cloudflareKeyId, apiToken = Secrets.cloudflareApiToken }
    if cloudflare.keyId == '' or cloudflare.apiToken == '' then
        print('[SY_SmartPhone] Cloudflare video calls need the convars sy_phone_cloudflare_key_id and sy_phone_cloudflare_api_token')
        return nil
    end

    local pending = promise.new()
    PerformHttpRequest(
        ('https://rtc.live.cloudflare.com/v1/turn/keys/%s/credentials/generate-ice-servers'):format(cloudflare.keyId),
        function(status, body)
            if pending.state == 0 then pending:resolve({ status = status, body = body }) end
        end,
        'POST', json.encode({ ttl = 7200 }),
        { Authorization = 'Bearer ' .. cloudflare.apiToken, ['Content-Type'] = 'application/json' }
    )
    SetTimeout(8000, function()
        if pending.state == 0 then pending:resolve({ status = 0 }) end
    end)

    local response = Citizen.Await(pending)
    local ok, decoded = pcall(json.decode, response.body or '')
    local servers = ok and type(decoded) == 'table' and decoded.iceServers or nil
    if response.status ~= 200 and response.status ~= 201 or type(servers) ~= 'table' then
        print(('[SY_SmartPhone] Cloudflare TURN request failed (HTTP %s)'):format(tostring(response.status)))
        return nil
    end
    -- The older endpoint returns one server object, the newer one a list.
    if servers.urls then servers = { servers } end

    cloudflareIce, cloudflareIceUntil = servers, os.time() + 1800
    return servers
end

---@param config table
---@return table[]? servers, boolean? relayOnly
local function iceServers(config)
    if config.provider == 'cloudflare' then return cloudflareIceServers(), config.hideIp == true end
    if config.provider == 'coturn' then
        local coturn = type(config.coturn) == 'table' and config.coturn or {}
        if type(coturn.urls) ~= 'table' or #coturn.urls == 0 then
            print('[SY_SmartPhone] Config.VideoCall.coturn needs urls')
            return nil
        end
        return { { urls = coturn.urls, username = Secrets.coturnUsername, credential = Secrets.coturnCredential } }, config.hideIp == true
    end
    return PUBLIC_ICE, false
end

--- The live call this player is in, and the other member, when it is a 1:1 call.
---@param src integer Server player ID.
---@return number?
local function videoPeer(src)
    for _, call in pairs(activeCalls) do
        if call.started and call.members[src] then
            local other
            for member in pairs(call.members) do
                if member ~= src then
                    if other then return nil end
                    other = member
                end
            end
            return other
        end
    end
end

--- Return video capabilities and authorized ICE server settings.
---@param source integer Server player ID.
---@param authorized boolean|number|nil
---@return table
function PhoneVideoConfig(source, authorized)
    local config = videoConfig()
    if not config or not authorized or TooSoon(source, 'videoIce', 2000) then return { enabled = config ~= nil } end

    local servers, relayOnly = iceServers(config)
    if not servers then return { enabled = false } end
    return { enabled = true, iceServers = servers, relayOnly = relayOnly }
end

---@param source integer
---@return table
lib.callback.register('SY_SmartPhone:server:video:config', function(source)
    return PhoneVideoConfig(source, videoPeer(source))
end)

local VIDEO_SIGNALS = { offer = true, answer = true, ice = true, stop = true }

---@param payload table
RegisterNetEvent('SY_SmartPhone:server:video:signal', function(payload)
    local src = source
    if not videoConfig() or type(payload) ~= 'table' or not VIDEO_SIGNALS[payload.kind] then return end
    if payload.role ~= 'o' and payload.role ~= 'a' then return end
    if payload.data ~= nil and (type(payload.data) ~= 'string' or #payload.data > 20000) then return end

    local other = videoPeer(src)
    if other then
        TriggerClientEvent('SY_SmartPhone:client:video:signal', other, { kind = payload.kind, role = payload.role, data = payload.data })
    end
end)
