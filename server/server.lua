ESX = exports['es_extended']:getSharedObject()

local TABLE_NAME = 'sy_smartphone_config'
local PIN_LENGTH = 6
local DEFAULT_CONFIG = {
    wallpaperSrc = './img/backgrounds/b7.png',
    brightness = 100,
    phonePosition = { x = 1, y = 1 },
    darkMode = Config.DarkMode == true,
    homePassword = type(Config.HomePassword) == 'string'
        and (Config.HomePassword:gsub('%D', '')):sub(1, PIN_LENGTH)
        or '',
    homeLayout = nil
}

local function clamp(v, min, max)
    if v < min then return min end
    if v > max then return max end
    return v
end

local function shallowCopy(tbl)
    local out = {}
    for k, v in pairs(tbl) do
        out[k] = v
    end
    return out
end

local function getPlayerIdentifier(src)
    local xPlayer = ESX.GetPlayerFromId(src)
    if xPlayer and xPlayer.identifier then
        return xPlayer.identifier
    end

    for _, identifier in ipairs(GetPlayerIdentifiers(src)) do
        if identifier:find('license:', 1, true) == 1 then
            return identifier
        end
    end

    return nil
end

local function normalizePhonePosition(value)
    local fallback = DEFAULT_CONFIG.phonePosition
    if type(value) ~= 'table' then
        return { x = fallback.x, y = fallback.y }
    end

    local x = tonumber(value.x) or fallback.x
    local y = tonumber(value.y) or fallback.y
    return { x = x, y = y }
end

local function normalizeDarkMode(value)
    if type(value) == 'boolean' then
        return value
    end

    if type(value) == 'number' then
        return value ~= 0
    end

    if type(value) == 'string' then
        local lower = value:lower()
        if lower == 'true' or lower == '1' then
            return true
        end
        if lower == 'false' or lower == '0' then
            return false
        end
    end

    return DEFAULT_CONFIG.darkMode == true
end

local function normalizeHomePassword(value, fallback)
    local base = type(fallback) == 'string' and fallback or ''

    if type(value) ~= 'string' then
        return base
    end

    local digits = value:gsub('%D', '')
    return digits:sub(1, PIN_LENGTH)
end

local function normalizeConfig(value)
    local cfg = shallowCopy(DEFAULT_CONFIG)

    if type(value) ~= 'table' then
        cfg.phonePosition = normalizePhonePosition(nil)
        return cfg
    end

    if type(value.wallpaperSrc) == 'string' and value.wallpaperSrc ~= '' then
        cfg.wallpaperSrc = value.wallpaperSrc
    end

    cfg.brightness = clamp(math.floor(tonumber(value.brightness) or cfg.brightness), 10, 100)
    cfg.phonePosition = normalizePhonePosition(value.phonePosition)
    cfg.darkMode = normalizeDarkMode(value.darkMode)
    cfg.homePassword = normalizeHomePassword(value.homePassword, cfg.homePassword)
    cfg.homeLayout = type(value.homeLayout) == 'table' and value.homeLayout or nil

    return cfg
end

local function mergePatch(base, patch)
    local merged = shallowCopy(base)
    if type(patch) ~= 'table' then
        return normalizeConfig(merged)
    end

    for k, v in pairs(patch) do
        merged[k] = v
    end

    return normalizeConfig(merged)
end

local function ensureTable()
    MySQL.query.await(([[
        CREATE TABLE IF NOT EXISTS `%s` (
            `identifier` VARCHAR(64) NOT NULL,
            `data` LONGTEXT NOT NULL,
            `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (`identifier`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ]]):format(TABLE_NAME))
end

local function getConfigByIdentifier(identifier)
    local row = MySQL.single.await(
        ('SELECT `data` FROM `%s` WHERE `identifier` = ?'):format(TABLE_NAME),
        { identifier }
    )

    if not row or type(row.data) ~= 'string' then
        return normalizeConfig(nil)
    end

    local decoded = json.decode(row.data)
    return normalizeConfig(decoded)
end

local function saveConfigByIdentifier(identifier, config)
    local normalized = normalizeConfig(config)

    MySQL.update.await(
        ([[
            INSERT INTO `%s` (`identifier`, `data`)
            VALUES (?, ?)
            ON DUPLICATE KEY UPDATE
                `data` = VALUES(`data`),
                `updated_at` = CURRENT_TIMESTAMP
        ]]):format(TABLE_NAME),
        { identifier, json.encode(normalized) }
    )

    return true, normalized
end

CreateThread(function()
    ensureTable()
end)

lib.callback.register('sy_smartphone:getPhoneUiConfig', function(source)
    local identifier = getPlayerIdentifier(source)
    if not identifier then
        return normalizeConfig(nil)
    end

    local config = getConfigByIdentifier(identifier)
    return config
end)

lib.callback.register('sy_smartphone:updatePhoneUiConfig', function(source, patch)
    local identifier = getPlayerIdentifier(source)
    if not identifier then
        return false
    end

    local current = getConfigByIdentifier(identifier)
    local merged = mergePatch(current, patch)
    local ok = saveConfigByIdentifier(identifier, merged)
    return ok == true
end)
