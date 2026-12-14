if Config.Framework ~= 'esx' then return end

local ESX = exports['es_extended']:getSharedObject()

Framework = {}

function Framework.GetPlayerIdentifier(src)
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
    return GetLicenseIdentifier(src)
end

function Framework.GetPlayerName(src, fallback)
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

function Framework.GetPlayerObject(src)
    return ESX.GetPlayerFromId(src)
end

local invalidPhoneColumns = {}
local disableDbPhoneLookup = false

local toOptionalString = ToStrictString

local function getPhoneColumnCandidates()
    local seen, columns = {}, {}
    local function add(col)
        local clean = type(col) == 'string' and col:gsub('^%s+', ''):gsub('%s+$', '')
        if clean and clean ~= '' and not seen[clean] then
            seen[clean] = true
            columns[#columns + 1] = clean
        end
    end
    add(Config.PhoneNumberColumn or 'phone_number')
    if Config.PhoneColumn then add(Config.PhoneColumn) end
    add('phone_number')
    add('phone')
    return columns
end

local function readPhoneFromDatabase(identifier)
    if disableDbPhoneLookup then return nil end
    for _, col in ipairs(getPhoneColumnCandidates()) do
        if not invalidPhoneColumns[col] then
            local ok, row = pcall(function()
                return MySQL.single.await(('SELECT `%s` AS `phone` FROM `users` WHERE `identifier` = ? LIMIT 1'):format(col), { identifier })
            end)
            if not ok then
                invalidPhoneColumns[col] = true
                if tostring(row or ''):find('Table') and tostring(row or ''):find('users') then
                    disableDbPhoneLookup = true
                    break
                end
            elseif row and row.phone then
                local phone = toOptionalString(row.phone, 20)
                if phone then return phone end
            end
        end
    end
    return nil
end

local TABLE_NAME = 'sy_smartphone_data'

local function phoneExistsInUsers(phone)
    local col = type(Config.PhoneNumberColumn) == 'string' and Config.PhoneNumberColumn or 'phone_number'
    return MySQL.single.await(([[SELECT 1 FROM `users` WHERE REGEXP_REPLACE(`%s`, '[^0-9]', '') = ? LIMIT 1]]):format(col), { ToPhoneKey(phone) }) ~= nil
end

local function phoneExistsInSmartphoneData(phone)
    return MySQL.single.await(('SELECT 1 FROM `%s` WHERE `phone_number` = ? LIMIT 1'):format(TABLE_NAME), { phone }) ~= nil
end

local function generateUniquePhone()
    local format
    for _, choice in ipairs(Config.PhoneNumberFormats) do
        if choice.type == Config.PhoneFormatType then format = choice end
    end
    assert(format, 'Unknown PhoneFormatType')
    local tries = math.floor(tonumber(Config.PhoneNumberMaxTries) or 50)
    for _ = 1, tries do
        local prefix = Config.PhoneNumberPrefix[math.random(#Config.PhoneNumberPrefix)]
        local group = 1
        local phone = format.pattern:gsub('{prefix}', prefix):gsub('{digits}', function()
            group = group + 1
            local size = format.digitGroups[group]
            return ('%0' .. size .. 'd'):format(math.random(0, 10 ^ size - 1))
        end)
        if not phoneExistsInUsers(phone) and not phoneExistsInSmartphoneData(phone) then
            return phone
        end
    end
    return nil
end

local function ensurePhoneInUsers(identifier)
    local col = type(Config.PhoneNumberColumn) == 'string' and Config.PhoneNumberColumn or 'phone_number'
    local row = MySQL.single.await(('SELECT `%s` AS `phone` FROM `users` WHERE `identifier` = ? LIMIT 1'):format(col), { identifier })
    local existing = row and toOptionalString(row.phone, 20)
    if existing then return existing end
    local newPhone = generateUniquePhone()
    if not newPhone then return nil end
    MySQL.update.await(('UPDATE `users` SET `%s` = ? WHERE `identifier` = ?'):format(col), { newPhone, identifier })
    return newPhone
end

local dbPhoneByIdentifier = {}

local function readPhoneFromPlayer(src, xPlayer)
    if not xPlayer then return nil end
    for _, v in ipairs({ xPlayer.phone, xPlayer.phoneNumber, xPlayer.phone_number }) do
        local phone = toOptionalString(v, 20)
        if phone then return phone end
    end
    if type(xPlayer.get) == 'function' then
        for _, key in ipairs({ 'phone_number', 'phone', 'phoneNumber' }) do
            local ok, val = pcall(xPlayer.get, xPlayer, key)
            if ok then local phone = toOptionalString(val, 20); if phone then return phone end end
        end
    end
    local identifier = Framework.GetPlayerIdentifier(src)
    if not identifier then return nil end
    -- Stock ESX keeps no phone on xPlayer, so without this every phone callback ran a `users`
    -- query. shortcut: a number another resource changes in `users` mid-session shows once this
    -- resource restarts; clear the entry from that resource's event if one ever does.
    if dbPhoneByIdentifier[identifier] then return dbPhoneByIdentifier[identifier] end
    local phone = readPhoneFromDatabase(identifier) or ensurePhoneInUsers(identifier)
    dbPhoneByIdentifier[identifier] = phone
    return phone
end

function Framework.GetPhoneBySource(src)
    local xPlayer = ESX.GetPlayerFromId(src)
    local phone = readPhoneFromPlayer(src, xPlayer)
    if phone then return phone end
    return tostring(src)
end

-- Bank helpers used by the Messages money transfer.
function Framework.GetBankBalance(src)
    local xPlayer = ESX.GetPlayerFromId(src)
    local account = xPlayer and xPlayer.getAccount and xPlayer.getAccount('bank')
    return account and math.floor(tonumber(account.money) or 0) or nil
end

function Framework.RemoveBankMoney(src, amount, reason)
    local xPlayer = ESX.GetPlayerFromId(src)
    if not xPlayer or not xPlayer.removeAccountMoney then return false end
    xPlayer.removeAccountMoney('bank', amount, reason)
    return true
end

function Framework.AddBankMoney(src, amount, reason)
    local xPlayer = ESX.GetPlayerFromId(src)
    if not xPlayer or not xPlayer.addAccountMoney then return false end
    xPlayer.addAccountMoney('bank', amount, reason)
    return true
end

-- An offline player's bank is `users`.`accounts` (JSON) until they log in again.
function Framework.AddOfflineBankMoney(phone, amount)
    local col = SanitizeTableName(Config.PhoneNumberColumn, 'phone_number')
    local changed = MySQL.update.await(([[
        UPDATE `users` SET `accounts` = JSON_SET(`accounts`, '$.bank', COALESCE(JSON_EXTRACT(`accounts`, '$.bank'), 0) + ?)
        WHERE REGEXP_REPLACE(`%s`, '[^0-9]', '') = ? LIMIT 1
    ]]):format(col), { amount, ToPhoneKey(phone) })
    return (tonumber(changed) or 0) > 0
end

-- Usable items (the phone power bank).
function Framework.RegisterUsableItem(name, onUse)
    ESX.RegisterUsableItem(name, function(src) onUse(src) end)
end

function Framework.RemoveItem(src, name, count)
    local xPlayer = ESX.GetPlayerFromId(src)
    if not xPlayer then return false end
    local item = xPlayer.getInventoryItem and xPlayer.getInventoryItem(name)
    if item and (tonumber(item.count) or 0) < (count or 1) then return false end
    xPlayer.removeInventoryItem(name, count or 1)
    return true
end
