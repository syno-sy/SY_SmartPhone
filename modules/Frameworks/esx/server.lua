if Config.Framework ~= 'esx' then return end

local ESX = exports['es_extended']:getSharedObject()

---@class SYESXAdapter: SYFramework
local adapter = {}
Framework = adapter

--- Resolve the existing phone profile key for a loaded player.
---@param src integer Server player ID.
---@return string?
function adapter.GetPlayerIdentifier(src)
    local xPlayer = ESX.GetPlayerFromId(src)
    if xPlayer then
        if type(xPlayer.identifier) == 'string' and xPlayer.identifier ~= '' then
            return xPlayer.identifier
        end
        if type(xPlayer.getIdentifier) == 'function' then
            local ok, identifier = pcall(xPlayer.getIdentifier)
            if ok and type(identifier) == 'string' and identifier ~= '' then
                return identifier
            end
        end
    end
    return nil
end

--- Read the job registry used by recurring business taxes.
---@return table<string,table>
function adapter.GetJobs()
    return ESX.GetJobs()
end

--- Resolve the roleplay name, using the supplied fallback when unavailable.
---@param src integer Server player ID.
---@param fallback? string
---@return string
function adapter.GetPlayerName(src, fallback)
    local xPlayer = ESX.GetPlayerFromId(src)
    if xPlayer then
        if type(xPlayer.getName) == 'function' then
            local ok, name = pcall(xPlayer.getName)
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

--- Look up the live framework player for this server session.
---@param src integer Server player ID.
---@return table?
function adapter.GetPlayerObject(src)
    return ESX.GetPlayerFromId(src)
end

local invalidPhoneColumns = {}
local disableDbPhoneLookup = false

local toOptionalString = ToStrictString

--- List configured and legacy phone columns in lookup order.
---@return string[]
local function getPhoneColumnCandidates()
    local seen, columns = {}, {}
    ---@param col string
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

--- Read a saved ESX number from the first supported column.
---@param identifier string Persistent owner key.
---@return string?
function adapter.GetPhoneByIdentifier(identifier)
    if not ToStrictString(identifier) then return nil end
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

---@param phone SYPhoneNumber
---@return boolean
local function phoneExistsInUsers(phone)
    local col = SanitizeTableName(Config.PhoneNumberColumn, 'phone_number')
    return MySQL.single.await(([[SELECT 1 FROM `users` WHERE REGEXP_REPLACE(`%s`, '[^0-9]', '') = ? LIMIT 1]]):format(col), { ToPhoneKey(phone) }) ~= nil
end

---@param phone SYPhoneNumber
---@return boolean
local function phoneExistsInSmartphoneData(phone)
    return MySQL.single.await(('SELECT 1 FROM `%s` WHERE `phone_number` = ? LIMIT 1'):format(TABLE_NAME), { phone }) ~= nil
end

--- Generate an unused number within the configured retry limit.
---@return string?
local function generateUniquePhone()
    local format = assert(Config.ActivePhoneFormat, 'Unknown PhoneFormatType')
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

--- Assign a number only if the database row still has none.
---@param identifier string Persistent owner key.
---@return string?
local function ensurePhoneInUsers(identifier)
    local col = SanitizeTableName(Config.PhoneNumberColumn, 'phone_number')
    local row = MySQL.single.await(('SELECT `%s` AS `phone` FROM `users` WHERE `identifier` = ? LIMIT 1'):format(col), { identifier })
    if not row then return end
    local existing = toOptionalString(row.phone, 20)
    if existing then return existing end
    local newPhone = generateUniquePhone()
    if not newPhone then return nil end
    local changed = MySQL.update.await(([[UPDATE users SET `%s` = ? WHERE identifier = ?
        AND (`%s` IS NULL OR TRIM(`%s`) = '')]]):format(col, col, col), { newPhone, identifier })
    if changed == 1 then return newPhone end
    return adapter.GetPhoneByIdentifier(identifier)
end

local dbPhoneByIdentifier = {}
---@param src integer
AddEventHandler('SY_SmartPhone:sessionEnded',function(src)
    local id=adapter.GetPlayerIdentifier(src)
    if id then dbPhoneByIdentifier[id]=nil end
end)

---@param src integer Server player ID.
---@param xPlayer? table
---@return string?
local function readPhoneFromPlayer(src, xPlayer)
    if not xPlayer then return nil end
    for _, key in ipairs({ 'phone_number', 'phone', 'phoneNumber' }) do
        local phone = toOptionalString(xPlayer[key], 20)
        if phone then return phone end
    end
    if type(xPlayer.get) == 'function' then
        for _, key in ipairs({ 'phone_number', 'phone', 'phoneNumber' }) do
            local ok, val = pcall(xPlayer.get, key)
            if ok then local phone = toOptionalString(val, 20); if phone then return phone end end
        end
    end
    local identifier = Framework.GetPlayerIdentifier(src)
    if not identifier then return nil end
    -- Stock ESX keeps no phone on xPlayer, so without this every phone callback ran a `users`
    -- query. shortcut: a number another resource changes in `users` mid-session shows once this
    -- resource restarts; clear the entry from that resource's event if one ever does.
    if dbPhoneByIdentifier[identifier] then return dbPhoneByIdentifier[identifier] end
    local phone = adapter.GetPhoneByIdentifier(identifier) or ensurePhoneInUsers(identifier)
    dbPhoneByIdentifier[identifier] = phone
    return phone
end

--- Resolve a real phone number, returning nil if none is available.
---@param src integer Server player ID.
---@return string?
function adapter.GetPhoneBySource(src)
    local xPlayer = ESX.GetPlayerFromId(src)
    return readPhoneFromPlayer(src, xPlayer)
end

-- Bank helpers used by the Messages money transfer.
--- Read the whole-unit bank balance of an online character.
---@param src integer Server player ID.
---@return number?
function adapter.GetBankBalance(src)
    local xPlayer = ESX.GetPlayerFromId(src)
    local account = xPlayer and xPlayer.getAccount and xPlayer.getAccount('bank')
    return account and math.floor(tonumber(account.money) or 0) or nil
end

--- Debit the online character and report whether the provider accepted it.
---@param src integer Server player ID.
---@param amount number
---@param reason string Transaction description.
---@return boolean
function adapter.RemoveBankMoney(src, amount, reason)
    local xPlayer = ESX.GetPlayerFromId(src)
    if not xPlayer or not xPlayer.removeAccountMoney or (Framework.GetBankBalance(src) or 0) < amount then return false end
    return xPlayer.removeAccountMoney('bank', amount, reason) ~= false
end

--- Credit the online character through the active bank provider.
---@param src integer Server player ID.
---@param amount number
---@param reason string Transaction description.
---@return boolean
function adapter.AddBankMoney(src, amount, reason)
    local xPlayer = ESX.GetPlayerFromId(src)
    if not xPlayer or not xPlayer.addAccountMoney or not xPlayer.getAccount('bank') then return false end
    return xPlayer.addAccountMoney('bank', amount, reason) ~= false
end

-- Usable items (the phone power bank).
--- Bind the item action to the player using it.
---@param name string
---@param onUse fun(src: integer, item?:table)
function adapter.RegisterUsableItem(name, onUse)
    ESX.RegisterUsableItem(name, function(src,_,item) onUse(src,item) end)
end

--- Remove the requested quantity from the active inventory.
---@param src integer Server player ID.
---@param name string
---@param count? integer
---@return boolean
function adapter.RemoveItem(src, name, count)
    local xPlayer = ESX.GetPlayerFromId(src)
    if not xPlayer then return false end
    local item = xPlayer.getInventoryItem and xPlayer.getInventoryItem(name)
    if not item or (tonumber(item.count) or 0) < (count or 1) then return false end
    xPlayer.removeInventoryItem(name, count or 1)
    return true
end
