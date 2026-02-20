local ESX = exports['es_extended']:getSharedObject()

local callStates = {}
local activeCalls = {}
local phoneCache = {}
local invalidPhoneColumns = {}
local disableDbPhoneLookup = false
local DEFAULT_RECENT_CALLS_TABLE = 'sy_smartphone_recent_calls'
local RECENT_CALLS_TABLE = DEFAULT_RECENT_CALLS_TABLE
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

local function saveRecentCallByIdentifier(identifier, callType, payload)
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

    local safeLimit = math.floor(tonumber(limit) or 30)
    if safeLimit < 1 then
        safeLimit = 1
    elseif safeLimit > 100 then
        safeLimit = 100
    end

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
    local identifier = getPlayerIdentifier(source)
    if not identifier then
        return {}
    end

    return getRecentCallsByIdentifier(identifier, limit)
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
    ensureRecentCallsTable()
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
