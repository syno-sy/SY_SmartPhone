local ESX = exports['es_extended']:getSharedObject()

local invalidPhoneColumns = {}
local disableDbPhoneLookup = false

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

local function getPlayerIdentifier(src)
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

local function getPlayerName(src, fallback)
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
    local seen = {}
    local columns = {}

    local function add(column)
        local clean = toCleanString(column)
        if not clean or seen[clean] then
            return
        end

        seen[clean] = true
        columns[#columns + 1] = clean
    end

    add(Config.PhoneNumberColumn)
    add(Config.PhoneColumn)
    add('phone_number')
    add('phone')

    return columns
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
    local xPlayer = ESX.GetPlayerFromId(src)
    local phone = readPhoneFromPlayer(src, xPlayer)
    if phone then
        return phone
    end

    return tostring(src)
end

if not _G.SYSmartPhoneSelfDataCallbackRegistered then
    _G.SYSmartPhoneSelfDataCallbackRegistered = true

    lib.callback.register('SY_SmartPhone:server:GetSelfPhoneData', function(source)
        local number = getPhoneBySource(source)
        return {
            number = number,
            name = getPlayerName(source, number)
        }
    end)
end
