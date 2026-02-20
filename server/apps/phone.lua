local ESX = exports['es_extended']:getSharedObject()

local callStates = {}
local activeCalls = {}
local phoneCache = {}
local invalidPhoneColumns = {}
local disableDbPhoneLookup = false
local RECENT_CALLS_TABLE = 'sy_smartphone_recent_calls'
local RECENT_CALLS_STORAGE = 'legacy'
local RECENT_CALLS_COLUMNS = {}
local CONTACTS_TABLE = 'sy_smartphone_contacts'
local CONTACT_NAME_MAX_LENGTH = 50
local CONTACT_PHONE_MAX_LENGTH = 50
local getPlayerIdentifier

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

local function toCallIdKey(value)
    return toCleanString(value)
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

local function formatRecentCallLabel(createdAt)
    if type(createdAt) == 'string' and #createdAt >= 16 then
        return createdAt:sub(12, 16)
    end

    return ('%s:%s'):format(os.date('%H'), os.date('%M'))
end

local function toTrimmedLimitedString(value, maxLen)
    local text = toCleanString(value)
    if not text then
        return nil
    end

    if type(maxLen) == 'number' and maxLen > 0 and #text > maxLen then
        text = text:sub(1, maxLen)
    end

    return text
end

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

local function normalizeContactName(value, fallback)
    local name = toTrimmedLimitedString(value, CONTACT_NAME_MAX_LENGTH)
    if name then
        return name
    end

    return toTrimmedLimitedString(fallback, CONTACT_NAME_MAX_LENGTH)
end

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

local function normalizeRecentCallsLimit(limit)
    local safeLimit = math.floor(tonumber(limit) or 30)
    if safeLimit < 1 then
        safeLimit = 1
    elseif safeLimit > 100 then
        safeLimit = 100
    end
    return safeLimit
end

local function buildPhoneSearchValues(value)
    local values = {}
    local seen = {}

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

local function getRecentCallsByIdentifier(identifier, limit)
    if not identifier then
        return {}
    end

    local safeLimit = normalizeRecentCallsLimit(limit)

    local rows = MySQL.query.await(
        ('SELECT `phone_number`, `display_name`, `call_type`, `anonymous`, `created_at` FROM `%s` WHERE `identifier` = ? ORDER BY `id` DESC LIMIT ?')
        :format(RECENT_CALLS_TABLE),
        { identifier, safeLimit }
    ) or {}

    local recentCalls = {}
    for i = 1, #rows do
        local row = rows[i]
        local number = toCleanString(row.phone_number)
        if number then
            recentCalls[#recentCalls + 1] = {
                name = toCleanString(row.display_name) or number,
                number = number,
                type = normalizeCallType(row.call_type),
                anonymous = tonumber(row.anonymous) == 1,
                time = formatRecentCallLabel(row.created_at)
            }
        end
    end

    return recentCalls
end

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
                time = formatRecentCallLabel(timeSource)
            }
        end
    end

    return recentCalls
end

local function getRecentCallsBySource(src, limit)
    if RECENT_CALLS_STORAGE == 'history' then
        local ownerPhone = getPhoneBySource(src) or tostring(src)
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

getPlayerIdentifier = function(src)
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

local function getPlayerNameBySource(src, fallback)
    local xPlayer = ESX.GetPlayerFromId(src)
    if xPlayer then
        if type(xPlayer.getName) == 'function' then
            local ok, name = pcall(xPlayer.getName, xPlayer)
            if ok and type(name) == 'string' and name ~= '' then
                return name
            end
        end

        if type(xPlayer.name) == 'string' and xPlayer.name ~= '' then
            return xPlayer.name
        end
    end

    return fallback or ('Player %s'):format(src)
end

local function getPhoneColumnCandidates()
    local candidates = {}
    local seen = {}

    local function addCandidate(column)
        local clean = toCleanString(column)
        if not clean or seen[clean] then
            return
        end

        seen[clean] = true
        candidates[#candidates + 1] = clean
    end

    addCandidate(Config.PhoneNumberColumn)
    addCandidate(Config.PhoneColumn)
    addCandidate('phone_number')
    addCandidate('phone')

    return candidates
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
    end

    return phone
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

local function setSourceCallState(src, inCall)
    local identifier = getPlayerIdentifier(src)
    if not identifier then
        return
    end

    callStates[identifier] = inCall == true
end

local function clearActiveCallBySource(src)
    for key, call in pairs(activeCalls) do
        if call.caller == src or call.target == src then
            activeCalls[key] = nil
        end
    end
end

local function getCounterpartySource(src, callData)
    if type(callData) == 'table' then
        local callIdKey = toCallIdKey(callData.CallId)
        if callIdKey then
            local active = activeCalls[callIdKey]
            if active then
                if active.caller == src then
                    return active.target
                end
                if active.target == src then
                    return active.caller
                end
            end
        end

        local targetData = type(callData.TargetData) == 'table' and callData.TargetData or callData
        local targetSource = getSourceByPhoneNumber(targetData.number)
        if targetSource and targetSource ~= src then
            return targetSource
        end
    end

    return nil
end

RegisterNetEvent('SY_SmartPhone:server:CancelCall', function(contactData)
    local src = source
    local targetSource = getCounterpartySource(src, contactData)

    if targetSource then
        TriggerClientEvent('SY_SmartPhone:client:CancelCall', targetSource)
    end

    local callIdKey = type(contactData) == 'table' and toCallIdKey(contactData.CallId) or nil
    if callIdKey then
        activeCalls[callIdKey] = nil
    else
        clearActiveCallBySource(src)
    end
end)

RegisterNetEvent('SY_SmartPhone:server:SetCallState', function(inCall)
    setSourceCallState(source, inCall == true)
end)

RegisterNetEvent('SY_SmartPhone:server:AddRecentCall', function(callType, data)
    local src = source
    local payload = type(data) == 'table' and data or {}
    local label = ('%s:%s'):format(os.date('%H'), os.date('%M'))
    local normalizedType = normalizeCallType(callType)

    TriggerClientEvent('SY_SmartPhone:client:AddRecentCall', src, payload, label, normalizedType)
    saveRecentCallBySource(src, normalizedType, payload)

    local targetSource = getSourceByPhoneNumber(payload.number)
    if not targetSource or targetSource == src then
        return
    end

    local callerNumber = getPhoneBySource(src) or tostring(src)
    local callerName = getPlayerNameBySource(src, callerNumber)
    local targetPayload = {
        name = callerName,
        number = callerNumber,
        anonymous = payload.anonymous == true
    }

    TriggerClientEvent('SY_SmartPhone:client:AddRecentCall', targetSource, targetPayload, label, 'outgoing')
    saveRecentCallBySource(targetSource, 'outgoing', targetPayload)
end)

RegisterNetEvent('SY_SmartPhone:server:CallContact', function(targetData, callId, anonymousCall)
    local src = source
    local payload = type(targetData) == 'table' and targetData or {}
    local targetSource = getSourceByPhoneNumber(payload.number)

    if not targetSource or targetSource == src then
        return
    end

    local callerNumber = getPhoneBySource(src) or tostring(src)
    local safeCallId = tonumber(callId) or math.random(100000, 999999)
    local callIdKey = toCallIdKey(safeCallId)
    if callIdKey then
        activeCalls[callIdKey] = {
            caller = src,
            target = targetSource
        }
    end

    TriggerClientEvent('SY_SmartPhone:client:GetCalled', targetSource, callerNumber, safeCallId, anonymousCall == true)
end)

RegisterNetEvent('SY_SmartPhone:server:AnswerCall', function(callData)
    local src = source
    local targetSource = getCounterpartySource(src, callData)
    if not targetSource then
        return
    end

    TriggerClientEvent('SY_SmartPhone:client:AnswerCall', targetSource)
end)

lib.callback.register('SY_SmartPhone:server:GetCallState', function(source, contactData)
    local payload = type(contactData) == 'table' and contactData or {}
    local targetSource = getSourceByPhoneNumber(payload.number)
    if not targetSource then
        return false, false
    end

    if targetSource == source then
        return false, true
    end

    local targetIdentifier = getPlayerIdentifier(targetSource)
    if targetIdentifier and callStates[targetIdentifier] then
        return false, true
    end

    return true, true
end)

lib.callback.register('SY_SmartPhone:server:has_phone', function(source)
    local itemName = toCleanString(Config.PhoneItem)
    if not itemName then
        return true
    end

    if GetResourceState('ox_inventory') ~= 'started' then
        return true
    end

    local ok, count = pcall(function()
        return exports.ox_inventory:Search(source, 'count', itemName)
    end)

    if not ok then
        return true
    end

    return (tonumber(count) or 0) > 0
end)

lib.callback.register('SY_SmartPhone:server:GetRecentCalls', function(source, limit)
    return getRecentCallsBySource(source, limit)
end)

lib.callback.register('SY_SmartPhone:server:GetContacts', function(source)
    local ownerPhone = getPhoneBySource(source) or tostring(source)
    local ok, contactsOrError = pcall(function()
        return getContactsByOwnerPhone(ownerPhone)
    end)

    if not ok then
        print(('[SY_SmartPhone] Failed to fetch contacts for source %s: %s'):format(source, tostring(contactsOrError)))
        return {}
    end

    return contactsOrError
end)

lib.callback.register('SY_SmartPhone:server:AddContact', function(source, data)
    local payload = type(data) == 'table' and data or {}
    local ownerPhone = getPhoneBySource(source) or tostring(source)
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

lib.callback.register('SY_SmartPhone:server:UpdateContact', function(source, data)
    local payload = type(data) == 'table' and data or {}
    local ownerPhone = getPhoneBySource(source) or tostring(source)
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

lib.callback.register('SY_SmartPhone:server:DeleteContact', function(source, data)
    local payload = type(data) == 'table' and data or {}
    local ownerPhone = getPhoneBySource(source) or tostring(source)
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

if not _G.SYSmartPhoneSelfDataCallbackRegistered then
    _G.SYSmartPhoneSelfDataCallbackRegistered = true

    lib.callback.register('SY_SmartPhone:server:GetSelfPhoneData', function(source)
        local number = getPhoneBySource(source) or tostring(source)
        return {
            number = number,
            name = getPlayerNameBySource(source, number)
        }
    end)
end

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
end)

AddEventHandler('playerDropped', function()
    local src = source
    local identifier = getPlayerIdentifier(src)
    if identifier then
        callStates[identifier] = nil
        phoneCache[identifier] = nil
    end

    clearActiveCallBySource(src)
end)
