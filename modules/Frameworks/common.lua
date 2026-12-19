---@class SYFramework
---@field GetCharacterId fun(src: integer, player?: table): string?
---@field GetCharacter fun(src: integer): SYCharacter?
---@field SocietyAvailable fun(): boolean
---@field CreditSociety fun(job: string?, amount: number): boolean
---@field AddOfflineBankMoney fun(phone: SYPhoneNumber, amount: number): boolean
---@field RefundBank fun(src: integer, identifier: string, amount: number, reason: string): boolean
---@field GetPlayerObject fun(src: integer): table?
---@field GetPlayerIdentifier fun(src: integer): string?
---@field GetPhoneBySource fun(src: integer): string?
---@field GetPlayerName fun(src: integer, fallback?: string): string
---@field GetJobs fun(): table<string, table>
---@field GetBankBalance fun(src: integer): number?
---@field AddBankMoney fun(src: integer, amount: number, reason: string): boolean
---@field RemoveBankMoney fun(src: integer, amount: number, reason: string): boolean
---@field RegisterUsableItem fun(name: string, onUse: fun(src: integer))
---@field RemoveItem fun(src: integer, name: string, count?: integer): boolean

-- Account-scoped phone records keep their original keys. Jobs and vehicles belong to characters.
--- Resolve character ownership independently of the phone profile key.
---@param src integer Server player ID.
---@param player? table
---@return string?
function Framework.GetCharacterId(src, player)
    player = player or Framework.GetPlayerObject(src)
    if not player then return end
    if player.PlayerData then return ToStrictString(player.PlayerData.citizenid) end
    return ToStrictString(player.identifier) or Framework.GetPlayerIdentifier(src)
end

--- Snapshot the current character, active job and duty state.
---@param src integer Server player ID.
---@return SYCharacter?
function Framework.GetCharacter(src)
    local player = Framework.GetPlayerObject(src)
    if not player then return end
    local identifier = Framework.GetCharacterId(src, player)
    if not identifier then return end
    local job = player.PlayerData and player.PlayerData.job or player.getJob and player.getJob()
    if not job or not job.name then return end
    return {
        identifier = identifier,
        name = Framework.GetPlayerName(src),
        job = job.name,
        label = job.label or job.name,
        boss = job.name ~= 'unemployed' and (job.isboss == true or job.grade_name == 'boss'),
        duty = job.onduty ~= false and job.onDuty ~= false
    }
end

--- Check whether the configured framework has a running society provider.
---@return boolean
function Framework.SocietyAvailable()
    local resource = Config.Framework == 'esx' and 'esx_addonaccount' or 'qb-banking'
    return GetResourceState(resource) == 'started'
end

--- Deposit a job payout in the external society account.
---@param job? string
---@param amount number
---@return boolean
function Framework.CreditSociety(job, amount)
    if not Framework.SocietyAvailable() then return false end
    if Config.Framework ~= 'esx' then
        return exports['qb-banking']:AddMoney(job, amount, 'Phone billing payout') == true
    end
    local society
    TriggerEvent('esx_addonaccount:getSharedAccount', 'society_' .. job, function(account) society = account end)
    if not society or not society.addMoney then return false end
    return society.addMoney(amount) ~= false
end


-- Refuse ambiguous destinations. Keep the ownership and number checks in the write itself.
local esx = Config.Framework == 'esx'
local accounts = esx and 'users' or 'players'
local owner = esx and 'identifier' or 'citizenid'
local wallet = esx and 'accounts' or 'money'
local number = esx and ('`%s`'):format(SanitizeTableName(Config.PhoneNumberColumn, 'phone_number'))
    or "JSON_UNQUOTE(JSON_EXTRACT(charinfo, '$.phone'))"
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
    if not key or not key:match('^%d+$') or not math.tointeger(amount) or amount <= 0 then return false end
    local online, ambiguous = GetSourceByPhoneNumber(key)
    if online or ambiguous then return false end
    return MySQL.update.await(offlineCredit, {key, amount, key}) == 1
end

-- A failed operation can resume after its source has switched character or disconnected.
--- Reverse a failed debit without crediting a replacement character.
---@param src integer Server player ID.
---@param identifier string Persistent owner key.
---@param amount number
---@param reason string Transaction description.
---@return boolean
function Framework.RefundBank(src, identifier, amount, reason)
    if not identifier then return false end
    if Framework.GetCharacterId(src) == identifier then
        return Framework.AddBankMoney(src, amount, reason)
    end
    for _, id in ipairs(GetPlayers()) do
        local player = tonumber(id)
        if player and Framework.GetCharacterId(player) == identifier then
            return Framework.AddBankMoney(player, amount, reason)
        end
    end
    local sql = ([[UPDATE %s SET %s = JSON_SET(%s, '$.bank',
        COALESCE(JSON_EXTRACT(%s, '$.bank'), 0) + ?) WHERE %s = ?]]):format(accounts, wallet, wallet, wallet, owner)
    return MySQL.update.await(sql, {amount, identifier}) == 1
end
