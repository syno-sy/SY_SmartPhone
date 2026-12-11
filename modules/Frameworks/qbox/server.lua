if Config.Framework ~= 'qbox' then return end

Framework = {}

function Framework.GetPlayerIdentifier(src)
    local Player = exports.qbx_core:GetPlayer(src)
    if Player then
        local license = Player.PlayerData and Player.PlayerData.license
        if type(license) == 'string' and license ~= '' then
            return license
        end
    end
    return GetLicenseIdentifier(src)
end

function Framework.GetPlayerName(src, fallback)
    local Player = exports.qbx_core:GetPlayer(src)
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

function Framework.GetPlayerObject(src)
    return exports.qbx_core:GetPlayer(src)
end

function Framework.GetPhoneBySource(src)
    local Player = exports.qbx_core:GetPlayer(src)
    if Player and Player.PlayerData and Player.PlayerData.charinfo then
        local phone = Player.PlayerData.charinfo.phone
        if type(phone) == 'string' and phone:gsub('%s', '') ~= '' then
            return phone
        end
    end
    return tostring(src)
end

-- Bank helpers used by the Messages money transfer.
function Framework.GetBankBalance(src)
    local Player = exports.qbx_core:GetPlayer(src)
    local money = Player and Player.PlayerData and Player.PlayerData.money
    return money and math.floor(tonumber(money.bank) or 0) or nil
end

function Framework.RemoveBankMoney(src, amount, reason)
    return exports.qbx_core:RemoveMoney(src, 'bank', amount, reason) == true
end

function Framework.AddBankMoney(src, amount, reason)
    return exports.qbx_core:AddMoney(src, 'bank', amount, reason) == true
end

-- An offline player's bank is `players`.`money` (JSON) until they log in again.
function Framework.AddOfflineBankMoney(phone, amount)
    local changed = MySQL.update.await([[
        UPDATE `players` SET `money` = JSON_SET(`money`, '$.bank', COALESCE(JSON_EXTRACT(`money`, '$.bank'), 0) + ?)
        WHERE JSON_UNQUOTE(JSON_EXTRACT(`charinfo`, '$.phone')) = ? LIMIT 1
    ]], { amount, phone })
    return (tonumber(changed) or 0) > 0
end

-- Usable items (the phone power bank). Qbox uses ox_inventory.
function Framework.RegisterUsableItem(name, onUse)
    exports.qbx_core:CreateUseableItem(name, function(src) onUse(src) end)
end

function Framework.RemoveItem(src, name, count)
    return exports.ox_inventory:RemoveItem(src, name, count or 1) == true
end
