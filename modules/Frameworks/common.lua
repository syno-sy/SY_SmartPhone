---@class SYIdentity
---@field firstname string?
---@field lastname string?
---@field dob string?
---@field gender 'male'|'female'?
---@field nationality string?
---@field height number?

---@class SYLicense
---@field type string
---@field label string?

---@class SYFramework
---@field GetIdentity fun(src: integer?, identifier?: string): SYIdentity?
---@field GetLicenses fun(src: integer?, identifier?: string): SYLicense[]
---@field AssignOffline fun(src:integer,boss:SYCharacter,member:table,job:string,grade:integer):boolean
---@field SetDuty fun(src:integer, value:boolean):boolean
---@field FindCharacter fun(identifier:string):integer?
---@field PhoneCharacterId fun(src:integer):string?,integer?
---@field PhoneCharacter fun(src:integer):SYCharacter?,integer?
---@field PhoneBankBalance fun(src:integer):number?
---@field PhoneRemoveBank fun(src:integer, amount:number, reason:string):boolean
---@field IsAdmin fun(src:integer, ace:string):boolean
---@field OfflineCharacter fun(identifier:string):table?
---@field CountJob fun(job:string):integer
---@field GetPhoneByIdentifier fun(identifier:string):string?
---@field AssignJob fun(src:integer, job:string, grade:number, previous:string):boolean
---@field GetCharacterId fun(src: integer, player?: table): string?
---@field GetCharacter fun(src: integer): SYCharacter?
---@field ChangeSociety fun(job:string,delta:number):boolean
---@field SocietyBalance fun(job:string):number?
---@field SocietyAvailable fun(): boolean
---@field CreditSociety fun(job: string?, amount: number): boolean
---@field AddOfflineBankMoney fun(phone: SYPhoneNumber, amount: number): boolean
---@field RefundBank fun(src: integer, identifier: string?, amount: number, reason: string): boolean
---@field GetPlayerObject fun(src: integer): table?
---@field GetPlayerIdentifier fun(src: integer): string?
---@field GetPhoneBySource fun(src: integer): string?
---@field GetPlayerName fun(src: integer, fallback?: string): string
---@field GetJobs fun(): table<string, table>
---@field GetBankBalance fun(src: integer): number?
---@field AddBankMoney fun(src: integer, amount: number, reason: string): boolean
---@field RemoveBankMoney fun(src: integer, amount: number, reason: string): boolean
---@field RegisterUsableItem fun(name: string, onUse: fun(src: integer, item?:table))
---@field RemoveItem fun(src: integer, name: string, count?: integer): boolean

-- Account-scoped phone records keep their original keys. Jobs and vehicles belong to characters.
--- Resolve character ownership independently of the phone profile key.
---@param src integer Server player ID.
---@param player? table
---@return string?
function Framework.GetCharacterId(src, player)
    player = player or Framework.GetPlayerObject(src)
    if not player then
        return
    end
    if player.PlayerData then
        return ToStrictString(player.PlayerData.citizenid)
    end
    return ToStrictString(player.identifier) or Framework.GetPlayerIdentifier(src)
end

--- Snapshot the current character, active job and duty state.
---@param src integer Server player ID.
---@return SYCharacter?
function Framework.GetCharacter(src)
    local player = Framework.GetPlayerObject(src)
    if not player then
        return
    end
    local identifier = Framework.GetCharacterId(src, player)
    if not identifier then
        return
    end
    local job = player.PlayerData and player.PlayerData.job or player.getJob and player.getJob()
    if not job or not job.name then
        return
    end
    local grade = type(job.grade) == 'table' and job.grade or {}
    return {
        grade = tonumber(grade.level or job.grade) or 0,
        role = job.grade_label or grade.name or job.label or job.name,
        salary = tonumber(job.grade_salary or job.payment or grade.payment) or 0,
        identifier = identifier,
        name = Framework.GetPlayerName(src),
        job = job.name,
        label = job.label or job.name,
        boss = job.name ~= 'unemployed' and (job.isboss == true or job.grade_name == 'boss'),
        duty = job.onduty ~= false and job.onDuty ~= false,
    }
end

---@return string?
local function societyResource()
    local pinned = Config.Jobby and Config.Jobby.SocietyResource
    if pinned and pinned ~= 'auto' then
        if GetResourceState(pinned) == 'started' then
            return pinned
        end
        return
    end
    local primary = Config.Framework == 'esx' and 'esx_addonaccount' or 'qb-banking'
    if GetResourceState(primary) == 'started' then
        return primary
    end
    if GetResourceState('Renewed-Banking') == 'started' then
        return 'Renewed-Banking'
    end
end

---@return boolean
function Framework.SocietyAvailable()
    return societyResource() ~= nil
end

---@param job string
---@return table?
local function esxAccount(job)
    local society
    TriggerEvent('esx_addonaccount:getSharedAccount', 'society_' .. job, function(account)
        society = account
    end)
    return society
end

---@param job string
---@return number?
function Framework.SocietyBalance(job)
    local resource = societyResource()
    if resource == 'esx_addonaccount' then
        local account = esxAccount(job)
        return account and tonumber(account.money)
    elseif resource == 'qb-banking' then
        return tonumber(exports['qb-banking']:GetAccountBalance(job))
    elseif resource == 'Renewed-Banking' then
        return tonumber(exports['Renewed-Banking']:getAccountMoney(job))
    end
end

---@param job string
---@param delta number
---@return boolean
function Framework.ChangeSociety(job, delta)
    local resource = societyResource()
    if resource == 'esx_addonaccount' then
        local account = esxAccount(job)
        if not account then
            return false
        end
        if delta > 0 then
            return account.addMoney(delta) ~= false
        end
        return account.money >= -delta and account.removeMoney(-delta) ~= false
    elseif resource == 'qb-banking' then
        if delta > 0 then
            return exports['qb-banking']:AddMoney(job, delta, 'Phone deposit') == true
        end
        return exports['qb-banking']:RemoveMoney(job, -delta, 'Phone withdrawal') == true
    elseif resource == 'Renewed-Banking' then
        if delta > 0 then
            return exports['Renewed-Banking']:addAccountMoney(job, delta) == true
        end
        return exports['Renewed-Banking']:removeAccountMoney(job, -delta) == true
    end
    return false
end

---@param job? string
---@param amount number
---@return boolean
function Framework.CreditSociety(job, amount)
    return job ~= nil and amount > 0 and Framework.ChangeSociety(job, amount)
end

-- Refuse ambiguous destinations. Keep the ownership and number checks in the write itself.
local esx = Config.Framework == 'esx'
local accounts = esx and 'users' or 'players'
local owner = esx and 'identifier' or 'citizenid'
local wallet = esx and 'accounts' or 'money'
local number = esx and ('`%s`'):format(SanitizeTableName(Config.PhoneNumberColumn, 'phone_number'))
    or "JSON_UNQUOTE(JSON_EXTRACT(charinfo, '$.phone'))"

if not esx then
    --- Resolve an offline character without generating or assigning a phone number.
    ---@param identifier string
    ---@return string?
    function Framework.GetPhoneByIdentifier(identifier)
        local id = ToStrictString(identifier)
        if not id then
            return nil
        end
        local sql = ('SELECT %s FROM %s WHERE %s = ? LIMIT 1'):format(number, accounts, owner)
        return ToOptionalString(MySQL.scalar.await(sql, { id }))
    end
end

local offlineCredit = ([[
    UPDATE %s AS account
    JOIN (
        SELECT MIN(%s) AS recipient FROM %s
        WHERE REGEXP_REPLACE(%s, '[^0-9]', '') = ?
        HAVING COUNT(*) = 1
    ) AS destination ON account.%s = destination.recipient
    SET account.%s = JSON_SET(account.%s, '$.bank',
        COALESCE(JSON_EXTRACT(account.%s, '$.bank'), 0) + ?)
    WHERE REGEXP_REPLACE(%s, '[^0-9]', '') = ?
]]):format(accounts, owner, accounts, number, owner, wallet, wallet, wallet, number)

--- Credit a unique offline account by normalized phone number.
---@param phone SYPhoneNumber
---@param amount number
---@return boolean
function Framework.AddOfflineBankMoney(phone, amount)
    local key = ToPhoneKey(phone)
    if not key or not key:match('^%d+$') or not math.tointeger(amount) or amount <= 0 then
        return false
    end
    local online, ambiguous = GetSourceByPhoneNumber(key)
    if online or ambiguous then
        return false
    end
    return MySQL.update.await(offlineCredit, { key, amount, key }) == 1
end

-- A failed operation can resume after its source has switched character or disconnected.
--- Reverse a failed debit without crediting a replacement character.
---@param src integer Server player ID.
---@param identifier string? Persistent owner key; nil refunds nothing.
---@param amount number
---@param reason string Transaction description.
---@return boolean
function Framework.RefundBank(src, identifier, amount, reason)
    if not identifier then
        return false
    end
    if Framework.GetCharacterId(src) == identifier then
        return Framework.AddBankMoney(src, amount, reason)
    end
    local online = Framework.FindCharacter(identifier)
    if online then
        return Framework.AddBankMoney(online, amount, reason)
    end
    local sql = ([[UPDATE %s SET %s = JSON_SET(%s, '$.bank',
        COALESCE(JSON_EXTRACT(%s, '$.bank'), 0) + ?) WHERE %s = ?]]):format(
        accounts,
        wallet,
        wallet,
        wallet,
        owner
    )
    return MySQL.update.await(sql, { amount, identifier }) == 1
end

-- The bank of the phone's owner (Framework.PhoneCharacterId). Credit it with Framework.RefundBank.
-- shortcut: an offline owner's bank is the saved `bank` value; a banking resource with its own ledger is missed,
-- and an owner who logs in mid-payment can have it overwritten by their first save, as with RefundBank.
---@param src integer Server player ID.
---@return number?
function Framework.PhoneBankBalance(src)
    local id, online = Framework.PhoneCharacterId(src)
    if online then
        return Framework.GetBankBalance(online)
    end
    if not id then
        return
    end
    local sql = ("SELECT JSON_EXTRACT(%s, '$.bank') FROM %s WHERE %s = ?"):format(wallet, accounts, owner)
    local value = tonumber(MySQL.scalar.await(sql, { id }))
    return value and math.floor(value) or nil
end

--- Debit the phone owner's bank; refuses when it holds less than `amount`.
---@param src integer Server player ID.
---@param amount number
---@param reason string Transaction description.
---@return boolean
function Framework.PhoneRemoveBank(src, amount, reason)
    local id, online = Framework.PhoneCharacterId(src)
    if online then
        return Framework.RemoveBankMoney(online, amount, reason)
    end
    if not id then
        return false
    end
    local sql = ([[UPDATE %s SET %s = JSON_SET(%s, '$.bank', JSON_EXTRACT(%s, '$.bank') - ?)
        WHERE %s = ? AND JSON_EXTRACT(%s, '$.bank') + 0 >= ?]]):format(accounts, wallet, wallet, wallet, owner, wallet)
    return MySQL.update.await(sql, { amount, id, amount }) == 1
end

---@param identifier string
---@return integer?
function Framework.FindCharacter(identifier)
    for _, value in ipairs(GetPlayers()) do
        local id = tonumber(value)
        if id and Framework.GetCharacterId(id) == identifier then
            return id
        end
    end
end

---@param job string
---@return integer
function Framework.CountJob(job)
    local count = 0
    for _, value in ipairs(GetPlayers()) do
        local id = tonumber(value)
        local member = id and Framework.GetCharacter(id)
        if member and member.job == job then
            count = count + 1
        end
    end
    return count
end

---@param identifier string
---@return table?
function Framework.OfflineCharacter(identifier)
    if not ToStrictString(identifier) or Framework.FindCharacter(identifier) then
        return
    end
    local sql = esx
            and [[SELECT identifier, CONCAT_WS(' ',firstname,lastname) AS name, job, job_grade AS grade
        FROM users WHERE identifier=?]]
        or [[SELECT citizenid AS identifier,
        CONCAT_WS(' ',JSON_UNQUOTE(JSON_EXTRACT(charinfo,'$.firstname')),JSON_UNQUOTE(JSON_EXTRACT(charinfo,'$.lastname'))) AS name,
        JSON_UNQUOTE(JSON_EXTRACT(job,'$.name')) AS job, JSON_UNQUOTE(JSON_EXTRACT(job,'$.grade.level')) AS grade
        FROM players WHERE citizenid=?]]
    local row = MySQL.single.await(sql, { identifier })
    if row then
        row.grade = tonumber(row.grade)
    end
    return row
end

--- An offline character shaped like Framework.GetCharacter, off duty.
---@param identifier string
---@return SYCharacter?
local function offlineProfile(identifier)
    local row = Framework.OfflineCharacter(identifier)
    if not row or not row.job then
        return
    end
    local def = Framework.GetJobs()[row.job] or {}
    local grades = def.grades or {}
    local grade = row.grade or 0
    local rank = grades[grade] or grades[tostring(grade)] or {}
    return {
        grade = grade,
        role = rank.label or rank.name or def.label or row.job,
        salary = tonumber(rank.salary or rank.payment) or 0,
        identifier = row.identifier,
        name = ToCleanString(row.name) or row.identifier,
        job = row.job,
        label = def.label or row.job,
        boss = row.job ~= 'unemployed' and (rank.isboss == true or rank.name == 'boss'),
        duty = false,
    }
end

--- The character a phone belongs to: an unlocked borrowed handset's owner, else the player.
--- Personal apps and the bank show that character; job changes stay with the player holding it.
---@param src integer Server player ID.
---@return string? character
---@return integer? online That character's server ID, nil while they are offline.
function Framework.PhoneCharacterId(src)
    local device = PhoneInventory.borrowed(src)
    if not device then
        return Framework.GetCharacterId(src), src
    end
    return device.character, Framework.FindCharacter(device.character)
end

--- Framework.GetCharacter for the phone's owner, read from the database while they are offline.
---@param src integer Server player ID.
---@return SYCharacter? character
---@return integer? online
function Framework.PhoneCharacter(src)
    local id, online = Framework.PhoneCharacterId(src)
    if online then
        return Framework.GetCharacter(online), online
    end
    return id and offlineProfile(id) or nil, nil
end

---@param src integer
---@param ace string
---@return boolean
function Framework.IsAdmin(src, ace)
    if IsPlayerAceAllowed(src, ace) then
        return true
    end
    if not Config.FrameworkAdmin or not Config.FrameworkAdmin[ace] then
        return false
    end
    if esx then
        local player = Framework.GetPlayerObject(src)
        local group = player and player.getGroup and player.getGroup()
        return group == 'admin' or group == 'superadmin'
    end
    if Config.Framework == 'qbox' then
        return IsPlayerAceAllowed(src, 'group.admin')
    end
    return exports['qb-core']:GetCoreObject().Functions.HasPermission(src, 'admin') == true
end

---@param src integer
---@param value boolean
---@return boolean
function Framework.SetDuty(src, value)
    local player = Framework.GetPlayerObject(src)
    if not player then
        return false
    end
    if esx then
        local job = player.getJob()
        if not job or job.onDuty == nil then
            return false
        end
        player.setJob(job.name, job.grade, value)
    elseif Config.Framework == 'qbox' then
        exports.qbx_core:SetJobDuty(src, value)
    else
        player.Functions.SetJobDuty(value)
    end
    local current = Framework.GetCharacter(src)
    return current ~= nil and current.duty == value
end

--- A QB/Qbox JSON column of an offline character.
---@param column 'charinfo'|'metadata'
---@param identifier string
---@return table?
local function offlineColumn(column, identifier)
    local row = MySQL.single.await(('SELECT %s FROM players WHERE citizenid = ?'):format(column), { identifier })
    local ok, value = pcall(json.decode, row and row[column] or '')
    return ok and type(value) == 'table' and value or nil
end

--- The character's identity for the Cards app: QB/Qbox charinfo, or the ESX esx_identity variables.
---@param src integer? Server player ID; nil reads the offline character `identifier`.
---@param identifier? string
---@return SYIdentity?
function Framework.GetIdentity(src, identifier)
    local player = src and Framework.GetPlayerObject(src)
    local info, get
    if player then
        info = player.PlayerData and player.PlayerData.charinfo
        get = IsCallable(player.get) and player.get or nil
    elseif identifier and esx then
        local row = MySQL.single.await(
            'SELECT firstname AS firstName, lastname AS lastName, dateofbirth, sex, height FROM users WHERE identifier = ?',
            { identifier }
        )
        ---@param key string
        ---@return any
        get = row and function(key)
            return row[key]
        end
    elseif identifier then
        info = offlineColumn('charinfo', identifier)
    end
    if type(info) == 'table' then
        local gender = tonumber(info.gender)
        return {
            firstname = ToOptionalString(info.firstname, 40),
            lastname = ToOptionalString(info.lastname, 40),
            dob = ToOptionalString(info.birthdate, 20),
            gender = gender == 0 and 'male' or gender == 1 and 'female' or nil,
            nationality = ToOptionalString(info.nationality, 40),
        }
    end
    if not get then
        return
    end
    local sex = get('sex')
    return {
        firstname = ToOptionalString(get('firstName'), 40),
        lastname = ToOptionalString(get('lastName'), 40),
        dob = ToOptionalString(get('dateofbirth'), 20),
        gender = sex == 'm' and 'male' or sex == 'f' and 'female' or nil,
        height = tonumber(get('height')),
    }
end

--- The licences the character holds: QB/Qbox metadata.licences, or ESX esx_license rows.
---@param src integer? Server player ID; nil reads the offline character `identifier`.
---@param identifier? string
---@return SYLicense[]
function Framework.GetLicenses(src, identifier)
    local list = {}
    local player = src and Framework.GetPlayerObject(src)
    local metadata
    if src and player then
        metadata = player.PlayerData and player.PlayerData.metadata
        identifier = Framework.GetCharacterId(src, player)
    elseif not identifier then
        return list
    elseif not esx then
        metadata = offlineColumn('metadata', identifier)
    end
    if type(metadata) == 'table' then
        local held = metadata.licences or metadata.licenses
        if type(held) == 'table' then
            for name, on in pairs(held) do
                if on == true and type(name) == 'string' then
                    list[#list + 1] = { type = name }
                end
            end
        end
        table.sort(list, function(a, b)
            return a.type < b.type
        end)
        return list
    end
    if GetResourceState('esx_license') ~= 'started' then
        return list
    end
    local rows = MySQL.query.await(
        'SELECT ul.type, l.label FROM user_licenses ul LEFT JOIN licenses l ON l.type = ul.type WHERE ul.owner = ? ORDER BY ul.type',
        { identifier }
    ) or {}
    for _, row in ipairs(rows) do
        local kind = ToOptionalString(row.type, 60)
        if kind then
            list[#list + 1] = { type = kind, label = ToOptionalString(row.label, 60) }
        end
    end
    return list
end

---@param id integer
local function endSession(id)
    local src = tonumber(id)
    if src then
        TriggerEvent('SY_SmartPhone:sessionEnded', src)
    end
end

AddEventHandler('playerDropped', function()
    endSession(source)
end)
if esx then
    AddEventHandler('esx:playerLogout', endSession)
else
    AddEventHandler('QBCore:Server:OnPlayerUnload', endSession)
end
