local ESX = exports['es_extended']:getSharedObject()

local TABLE_NAME = 'sy_smartphone_config'
local DEFAULT_NOTIFICATION_TABLE_NAME = 'sy_smartphone_notifications'
local NOTIFICATION_TABLE_NAME = DEFAULT_NOTIFICATION_TABLE_NAME
local PIN_LENGTH = 4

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

local function toOptionalString(value, maxLen)
    if type(value) ~= 'string' then
        return nil
    end

    local trimmed = value:gsub('^%s+', ''):gsub('%s+$', '')
    if trimmed == '' then
        return nil
    end

    if type(maxLen) == 'number' and maxLen > 0 and #trimmed > maxLen then
        trimmed = trimmed:sub(1, maxLen)
    end

    return trimmed
end

local function toRequiredString(value, fallback, maxLen)
    local result = toOptionalString(value, maxLen)
    if result then
        return result
    end

    local safeFallback = type(fallback) == 'string' and fallback or ''
    if type(maxLen) == 'number' and maxLen > 0 and #safeFallback > maxLen then
        safeFallback = safeFallback:sub(1, maxLen)
    end

    return safeFallback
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

local function normalizeNotificationPayload(payload)
    if type(payload) ~= 'table' then
        return nil
    end

    local notificationId = toOptionalString(payload.id, 80)
        or toOptionalString(payload.notificationId, 80)
        or ('notif_%d_%d'):format(os.time(), math.random(100000, 999999))

    local appId = toOptionalString(payload.appId, 64)
        or toOptionalString(payload.app, 64)
        or toOptionalString(payload.openApp, 64)

    local title = toRequiredString(payload.title, 'Notification', 120)
    local message = toRequiredString(payload.message, '', 3000)
    local iconUrl = toOptionalString(payload.iconUrl, 500)

    return {
        notificationId = notificationId,
        appId = appId,
        title = title,
        message = message,
        iconUrl = iconUrl,
        rawPayload = payload
    }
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

local function ensureNotificationTable()
    MySQL.query.await(([[
        CREATE TABLE IF NOT EXISTS `%s` (
            `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            `identifier` VARCHAR(64) NOT NULL,
            `notification_id` VARCHAR(80) NOT NULL,
            `app_id` VARCHAR(64) NULL,
            `title` VARCHAR(120) NOT NULL,
            `message` TEXT NOT NULL,
            `icon_url` VARCHAR(500) NULL,
            `payload` LONGTEXT NULL,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            UNIQUE KEY `uniq_identifier_notification` (`identifier`, `notification_id`),
            KEY `idx_identifier_created` (`identifier`, `created_at`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ]]):format(NOTIFICATION_TABLE_NAME))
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

local function saveNotificationByIdentifier(identifier, payload)
    local normalized = normalizeNotificationPayload(payload)
    if not normalized then
        return false
    end

    MySQL.update.await(
        ([[
            INSERT INTO `%s` (
                `identifier`,
                `notification_id`,
                `app_id`,
                `title`,
                `message`,
                `icon_url`,
                `payload`
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
                `app_id` = VALUES(`app_id`),
                `title` = VALUES(`title`),
                `message` = VALUES(`message`),
                `icon_url` = VALUES(`icon_url`),
                `payload` = VALUES(`payload`),
                `updated_at` = CURRENT_TIMESTAMP
        ]]):format(NOTIFICATION_TABLE_NAME),
        {
            identifier,
            normalized.notificationId,
            normalized.appId,
            normalized.title,
            normalized.message,
            normalized.iconUrl,
            json.encode(normalized.rawPayload)
        }
    )

    return true
end

CreateThread(function()
    NOTIFICATION_TABLE_NAME = sanitizeTableName(Config.NotificationTableName, DEFAULT_NOTIFICATION_TABLE_NAME)
    ensureTable()
    ensureNotificationTable()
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

lib.callback.register('sy_smartphone:saveNotification', function(source, payload)
    local identifier = getPlayerIdentifier(source)
    if not identifier then
        return false
    end

    local ok = saveNotificationByIdentifier(identifier, payload)
    return ok == true
end)
