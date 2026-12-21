if Config.Framework ~= 'qbcore' then return end

local QBCore = exports['qb-core']:GetCoreObject()

---@class SYQBCOREAdapter: SYFramework
local adapter = {}
Framework = adapter

--- Resolve the existing phone profile key for a loaded player.
---@param src integer Server player ID.
---@return string?
function adapter.GetPlayerIdentifier(src)
    local Player = QBCore.Functions.GetPlayer(src)
    if Player then
        local license = Player.PlayerData and Player.PlayerData.license
        if type(license) == 'string' and license ~= '' then
            return license
        end
    end
    return nil
end

--- Read the job registry used by recurring business taxes.
---@return table<string,table>
function adapter.GetJobs()
    return QBCore.Shared.Jobs
end

--- Resolve the roleplay name, using the supplied fallback when unavailable.
---@param src integer Server player ID.
---@param fallback? string
---@return string
function adapter.GetPlayerName(src, fallback)
    local Player = QBCore.Functions.GetPlayer(src)
    if Player then
        local charinfo = Player.PlayerData and Player.PlayerData.charinfo
        if type(charinfo) == 'table' then
            local first = charinfo.firstname or ''
            local last = charinfo.lastname or ''
            local full = (first .. ' ' .. last):gsub('^%s+', ''):gsub('%s+$', '')
            if full ~= '' then return full end
        end
    end
    return fallback or ('Player %s'):format(src)
end

--- Look up the live framework player for this server session.
---@param src integer Server player ID.
---@return table?
function adapter.GetPlayerObject(src)
    return QBCore.Functions.GetPlayer(src)
end

--- Resolve a real phone number, returning nil if none is available.
---@param src integer Server player ID.
---@return string?
function adapter.GetPhoneBySource(src)
    local Player = QBCore.Functions.GetPlayer(src)
    if Player and Player.PlayerData and Player.PlayerData.charinfo then
        local phone = Player.PlayerData.charinfo.phone
        if type(phone) == 'string' and phone:gsub('%s', '') ~= '' then
            return phone
        end
    end
    return nil
end

-- Bank helpers used by the Messages money transfer.
--- Read the whole-unit bank balance of an online character.
---@param src integer Server player ID.
---@return number?
function adapter.GetBankBalance(src)
    local Player = QBCore.Functions.GetPlayer(src)
    local money = Player and Player.PlayerData and Player.PlayerData.money
    return money and math.floor(tonumber(money.bank) or 0) or nil
end

--- Debit the online character and report whether the provider accepted it.
---@param src integer Server player ID.
---@param amount number
---@param reason string Transaction description.
---@return boolean
function adapter.RemoveBankMoney(src, amount, reason)
    local Player = QBCore.Functions.GetPlayer(src)
    return Player and Player.Functions.RemoveMoney('bank', amount, reason) == true or false
end

--- Credit the online character through the active bank provider.
---@param src integer Server player ID.
---@param amount number
---@param reason string Transaction description.
---@return boolean
function adapter.AddBankMoney(src, amount, reason)
    local Player = QBCore.Functions.GetPlayer(src)
    return Player and Player.Functions.AddMoney('bank', amount, reason) == true or false
end

-- Usable items (the phone power bank).
--- Bind the item action to the player using it.
---@param name string
---@param onUse fun(src: integer, item?:table)
function adapter.RegisterUsableItem(name, onUse)
    QBCore.Functions.CreateUseableItem(name, function(src,item) onUse(src,item) end)
end

--- Remove the requested quantity from the active inventory.
---@param src integer Server player ID.
---@param name string
---@param count? integer
---@return boolean
function adapter.RemoveItem(src, name, count)
    local Player = QBCore.Functions.GetPlayer(src)
    return Player ~= nil and Player.Functions.RemoveItem(name, count or 1) == true
end
