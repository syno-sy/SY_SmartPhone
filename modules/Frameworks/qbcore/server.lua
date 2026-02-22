if Config.Framework ~= 'qbcore' then return end

local QBCore = exports['qb-core']:GetCoreObject()

Framework = {}

function Framework.GetPlayerIdentifier(src)
    local Player = QBCore.Functions.GetPlayer(src)
    if Player then
        local license = Player.PlayerData.license
        if type(license) == 'string' and license ~= '' then
            return license
        end
    end
    for _, identifier in ipairs(GetPlayerIdentifiers(src)) do
        if identifier:find('license:', 1, true) == 1 then
            return identifier
        end
    end
    return nil
end

function Framework.GetPlayerName(src, fallback)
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

function Framework.GetPlayerObject(src)
    return QBCore.Functions.GetPlayer(src)
end

function Framework.GetPhoneBySource(src)
    local Player = QBCore.Functions.GetPlayer(src)
    if Player and Player.PlayerData and Player.PlayerData.charinfo then
        local phone = Player.PlayerData.charinfo.phone
        if type(phone) == 'string' and phone:gsub('%s', '') ~= '' then
            return phone
        end
    end
    return tostring(src)
end
