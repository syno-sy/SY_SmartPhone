local ESX = exports['es_extended']:getSharedObject()
math.randomseed(GetGameTimer())
local TABLE_NAME = 'sy_smartphone_data'
local LEGACY_TABLE_NAME = 'sy_smartphone_config'
local DEFAULT_NOTIFICATION_TABLE_NAME = 'sy_smartphone_notifications'
local NOTIFICATION_TABLE_NAME = DEFAULT_NOTIFICATION_TABLE_NAME
local PIN_LENGTH = 4

local invalidPhoneColumns = {}
local disableDbPhoneLookup = false
local legacyTableChecked = false
local legacyTableAvailable = false
local ensurePhoneInUsers

local BASE_DEFAULT_CONFIG = {
    wallpaperSrc = './img/backgrounds/b7.png',
    brightness = 100,
    phonePosition = { x = 1, y = 1 },
    darkMode = Config.DarkMode == true,
    homePassword = type(Config.HomePassword) == 'string'
        and (Config.HomePassword:gsub('%D', '')):sub(1, PIN_LENGTH)
        or '',
    homeLayout = nil,
    setupFinished = false,
    setupHasCredentials = false,
    setupEmail = '',
    phoneAccount = {
        avatar = './img/app_details/default.png',
        name = 'SY User',
        number = '',
        mail = ''
    }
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

local function deepCopy(value)
    if type(value) ~= 'table' then
        return value
    end

    local out = {}
    for k, v in pairs(value) do
        out[k] = deepCopy(v)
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

local function toBoolean(value, fallback)
    if type(value) == 'boolean' then
        return value
    end

    if type(value) == 'number' then
        return value ~= 0
    end

    if type(value) == 'string' then
        local lowered = value:lower()
        if lowered == 'true' or lowered == '1' then
            return true
        end

        if lowered == 'false' or lowered == '0' then
            return false
        end
    end

    return fallback == true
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
        local clean = toOptionalString(column)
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
                local phone = toOptionalString(row and row.phone or nil, 20)
                if phone then
                    return phone
                end
            end
        end
    end

    return nil
end

local function readPhoneFromPlayer(src)
    local xPlayer = ESX.GetPlayerFromId(src)
    if not xPlayer then
        return nil
    end

    local directCandidates = {
        xPlayer.phone,
        xPlayer.phoneNumber,
        xPlayer.phone_number
    }

    for i = 1, #directCandidates do
        local phone = toOptionalString(directCandidates[i], 20)
        if phone then
            return phone
        end
    end

    if type(xPlayer.get) == 'function' then
        local keys = { 'phone_number', 'phone', 'phoneNumber' }
        for i = 1, #keys do
            local ok, value = pcall(xPlayer.get, xPlayer, keys[i])
            if ok then
                local phone = toOptionalString(value, 20)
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

    local phone = readPhoneFromDatabase(identifier)
    if phone then
        return phone
    end

    -- if missing, generate + persist in users
    return ensurePhoneInUsers(identifier)
end

local function getPhoneBySource(src)
    return readPhoneFromPlayer(src)
end

local function normalizePhonePosition(value, fallback)
    local fallbackPos = type(fallback) == 'table' and fallback or BASE_DEFAULT_CONFIG.phonePosition

    if type(value) ~= 'table' then
        return { x = fallbackPos.x, y = fallbackPos.y }
    end

    local x = tonumber(value.x) or fallbackPos.x
    local y = tonumber(value.y) or fallbackPos.y
    return { x = x, y = y }
end

local function normalizeDarkMode(value, fallback)
    if type(value) == 'boolean' then
        return value
    end

    if type(value) == 'number' then
        return value ~= 0
    end

    if type(value) == 'string' then
        local lowered = value:lower()
        if lowered == 'true' or lowered == '1' then
            return true
        end

        if lowered == 'false' or lowered == '0' then
            return false
        end
    end

    return fallback == true
end

local function normalizeHomePassword(value, fallback)
    local base = type(fallback) == 'string' and fallback or ''

    if type(value) ~= 'string' then
        return base
    end

    local digits = value:gsub('%D', '')
    return digits:sub(1, PIN_LENGTH)
end

local function normalizePhoneAccount(value, fallback)
    local base = type(fallback) == 'table' and fallback or BASE_DEFAULT_CONFIG.phoneAccount
    local account = {
        avatar = toRequiredString(base.avatar, './img/app_details/default.png', 500),
        name = toRequiredString(base.name, 'SY User', 60),
        number = toRequiredString(base.number, '', 20),
        mail = toRequiredString(base.mail, '', 50)
    }

    if type(value) ~= 'table' then
        return account
    end

    account.avatar = toRequiredString(value.avatar, account.avatar, 500)
    account.name = toRequiredString(value.name, account.name, 60)
    account.number = toRequiredString(value.number, account.number, 20)
    account.mail = toRequiredString(value.mail, account.mail, 50)

    return account
end
local function normalizeConfig(value, fallback)
    local base = deepCopy(type(fallback) == 'table' and fallback or BASE_DEFAULT_CONFIG)
    if type(value) ~= 'table' then
        base.brightness = clamp(math.floor(tonumber(base.brightness) or 100), 10, 100)
        base.phonePosition = normalizePhonePosition(base.phonePosition, BASE_DEFAULT_CONFIG.phonePosition)
        base.darkMode = normalizeDarkMode(base.darkMode, BASE_DEFAULT_CONFIG.darkMode)
        base.homePassword = normalizeHomePassword(base.homePassword, BASE_DEFAULT_CONFIG.homePassword)
        base.homeLayout = type(base.homeLayout) == 'table' and base.homeLayout or nil
        base.phoneAccount = normalizePhoneAccount(base.phoneAccount, BASE_DEFAULT_CONFIG.phoneAccount)
        base.setupFinished = toBoolean(base.setupFinished, false)
        base.setupEmail = toRequiredString(base.setupEmail, base.phoneAccount.mail, 50)
        base.setupHasCredentials = toBoolean(base.setupHasCredentials, false)
        if base.setupEmail ~= '' and base.phoneAccount.mail == '' then
            base.phoneAccount.mail = base.setupEmail
        end
        if base.phoneAccount.mail ~= '' and base.setupEmail == '' then
            base.setupEmail = base.phoneAccount.mail
        end
        return base
    end

    if type(value.wallpaperSrc) == 'string' and value.wallpaperSrc ~= '' then
        base.wallpaperSrc = value.wallpaperSrc
    end

    base.brightness = clamp(math.floor(tonumber(value.brightness) or base.brightness), 10, 100)
    base.phonePosition = normalizePhonePosition(value.phonePosition, base.phonePosition)
    base.darkMode = normalizeDarkMode(value.darkMode, base.darkMode)
    base.homePassword = normalizeHomePassword(value.homePassword, base.homePassword)
    base.homeLayout = type(value.homeLayout) == 'table' and value.homeLayout or nil
    base.phoneAccount = normalizePhoneAccount(value.phoneAccount, base.phoneAccount)
    base.setupFinished = toBoolean(value.setupFinished, base.setupFinished)
    base.setupEmail = toRequiredString(value.setupEmail, base.phoneAccount.mail, 50)
    base.setupHasCredentials = toBoolean(value.setupHasCredentials, base.setupHasCredentials)

    if base.setupEmail ~= '' and base.phoneAccount.mail == '' then
        base.phoneAccount.mail = base.setupEmail
    end

    if base.phoneAccount.mail ~= '' and base.setupEmail == '' then
        base.setupEmail = base.phoneAccount.mail
    end

    return base
end

local function mergePatch(base, patch)
    local merged = shallowCopy(base)
    if type(patch) ~= 'table' then
        return normalizeConfig(merged, base)
    end

    for k, v in pairs(patch) do
        merged[k] = v
    end

    return normalizeConfig(merged, base)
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

local function decodeJsonTable(raw)
    if type(raw) ~= 'string' or raw == '' then
        return nil
    end

    local ok, decoded = pcall(json.decode, raw)
    if not ok or type(decoded) ~= 'table' then
        return nil
    end

    return decoded
end

local function encodeConfig(config)
    return json.encode(normalizeConfig(config, BASE_DEFAULT_CONFIG))
end

local function normalizeLongText(value)
    if value == nil then
        return nil
    end

    if type(value) == 'table' then
        return json.encode(value)
    end

    if type(value) == 'string' then
        return value
    end

    return tostring(value)
end

local function buildDefaultConfig(source, phoneNumber)
    local cfg = deepCopy(BASE_DEFAULT_CONFIG)
    cfg.phoneAccount.name = getPlayerName(source, cfg.phoneAccount.name)
    cfg.phoneAccount.number = toRequiredString(phoneNumber, cfg.phoneAccount.number, 20)
    cfg.phoneAccount.mail = ''
    cfg.setupFinished = false
    cfg.setupHasCredentials = false
    cfg.setupEmail = ''
    return normalizeConfig(cfg, BASE_DEFAULT_CONFIG)
end

local function ensureTable()
    MySQL.query.await(([=[
        CREATE TABLE IF NOT EXISTS `%s` (
            `id` INT(11) NOT NULL AUTO_INCREMENT,
            `owner` VARCHAR(100) NULL DEFAULT NULL COLLATE 'utf8mb4_unicode_ci',
            `phone_number` VARCHAR(20) NULL DEFAULT NULL COLLATE 'utf8mb4_unicode_ci',
            `settings` LONGTEXT NULL DEFAULT NULL COLLATE 'utf8mb4_unicode_ci',
            `last_update` TIMESTAMP NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
            `setup_finish` TINYINT(4) NULL DEFAULT '0',
            `email` CHAR(50) NULL DEFAULT NULL COLLATE 'utf8mb4_unicode_ci',
            `emailpassword` CHAR(50) NULL DEFAULT NULL COLLATE 'utf8mb4_unicode_ci',
            `securityanswer` CHAR(50) NULL DEFAULT NULL COLLATE 'utf8mb4_unicode_ci',
            `ringtones` LONGTEXT NULL DEFAULT NULL COLLATE 'utf8mb4_unicode_ci',
            `myapps` LONGTEXT NULL DEFAULT NULL COLLATE 'utf8mb4_unicode_ci',
            PRIMARY KEY (`id`) USING BTREE,
            UNIQUE INDEX `uk_phone_number` (`phone_number`) USING BTREE,
            INDEX `idx_last_update` (`last_update`) USING BTREE,
            INDEX `idx_settings` (`settings`(768)) USING BTREE
        )
        COLLATE='utf8mb4_unicode_ci'
        ENGINE=InnoDB;
    ]=]):format(TABLE_NAME))
end

local function ensureNotificationTable()
    MySQL.query.await(([=[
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
    ]=]):format(NOTIFICATION_TABLE_NAME))
end

local function isLegacyTableAvailable()
    if legacyTableChecked then
        return legacyTableAvailable
    end

    legacyTableChecked = true
    local ok = pcall(function()
        MySQL.single.await(('SELECT `identifier` FROM `%s` LIMIT 1'):format(LEGACY_TABLE_NAME))
    end)
    legacyTableAvailable = ok
    return legacyTableAvailable
end

local function selectRowById(id)
    local numericId = tonumber(id)
    if not numericId or numericId <= 0 then
        return nil
    end

    return MySQL.single.await(
        ('SELECT * FROM `%s` WHERE `id` = ? LIMIT 1'):format(TABLE_NAME),
        { numericId }
    )
end

local function selectRowByOwner(owner)
    local normalizedOwner = toOptionalString(owner, 100)
    if not normalizedOwner then
        return nil
    end

    return MySQL.single.await(
        ('SELECT * FROM `%s` WHERE `owner` = ? LIMIT 1'):format(TABLE_NAME),
        { normalizedOwner }
    )
end

local function selectRowByPhoneNumber(phoneNumber)
    local normalizedPhoneNumber = toOptionalString(phoneNumber, 20)
    if not normalizedPhoneNumber then
        return nil
    end

    return MySQL.single.await(
        ('SELECT * FROM `%s` WHERE `phone_number` = ? LIMIT 1'):format(TABLE_NAME),
        { normalizedPhoneNumber }
    )
end

local function selectRowByEmail(email)
    local normalizedEmail = toOptionalString(email, 50)
    if not normalizedEmail then
        return nil
    end

    return MySQL.single.await(
        ('SELECT * FROM `%s` WHERE LOWER(TRIM(`email`)) = LOWER(TRIM(?)) LIMIT 1'):format(TABLE_NAME),
        { normalizedEmail }
    )
end

local function readLegacyConfigByOwner(owner)
    if not isLegacyTableAvailable() then
        return nil
    end

    local normalizedOwner = toOptionalString(owner, 100)
    if not normalizedOwner then
        return nil
    end

    local row = MySQL.single.await(
        ('SELECT `data` FROM `%s` WHERE `identifier` = ? LIMIT 1'):format(LEGACY_TABLE_NAME),
        { normalizedOwner }
    )

    if not row then
        return nil
    end

    return decodeJsonTable(row.data)
end
local function buildConfigFromRow(row, fallbackConfig)
    local decoded = decodeJsonTable(row and row.settings or nil)
    local config = normalizeConfig(decoded, fallbackConfig)

    local rowPhone = toOptionalString(row and row.phone_number or nil, 20)
    if rowPhone then
        config.phoneAccount.number = rowPhone
    end

    local rowEmail = toOptionalString(row and row.email or nil, 50)
    if rowEmail then
        config.phoneAccount.mail = rowEmail
    end

    local setupFinished = toBoolean(row and row.setup_finish or nil, false)
    local hasCredentials = rowEmail ~= nil and toOptionalString(row and row.emailpassword or nil, 50) ~= nil

    config.setupFinished = setupFinished
    config.setupHasCredentials = hasCredentials
    config.setupEmail = rowEmail or ''

    return normalizeConfig(config, fallbackConfig)
end

local function syncIdentityFields(row, owner, phoneNumber)
    if not row then
        return nil
    end

    local currentOwner = toOptionalString(row.owner, 100)
    local currentPhone = toOptionalString(row.phone_number, 20)

    local desiredOwner = toOptionalString(owner, 100) or currentOwner
    local desiredPhone = toOptionalString(phoneNumber, 20) or currentPhone

    if desiredOwner == currentOwner and desiredPhone == currentPhone then
        return row
    end

    local sql = ('UPDATE `%s` SET `owner` = ?, `phone_number` = ?, `last_update` = CURRENT_TIMESTAMP WHERE `id` = ?')
        :format(TABLE_NAME)
    local ok = pcall(function()
        MySQL.update.await(sql, {
            desiredOwner,
            desiredPhone,
            row.id
        })
    end)

    if not ok and desiredPhone ~= currentPhone then
        pcall(function()
            MySQL.update.await(
                ('UPDATE `%s` SET `owner` = ?, `last_update` = CURRENT_TIMESTAMP WHERE `id` = ?'):format(TABLE_NAME),
                { desiredOwner, row.id }
            )
        end)
    end

    return selectRowById(row.id) or row
end

local function insertRow(payload)
    local settings = encodeConfig(payload.config)

    local sql = ([=[
        INSERT INTO `%s` (
            `owner`,
            `phone_number`,
            `settings`,
            `setup_finish`,
            `email`,
            `emailpassword`,
            `securityanswer`,
            `ringtones`,
            `myapps`
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ]=]):format(TABLE_NAME)

    local owner = toOptionalString(payload.owner, 100)
    local phoneNumber = toOptionalString(payload.phoneNumber, 20)
    local setupFinish = toBoolean(payload.setupFinished, false) and 1 or 0
    local email = toOptionalString(payload.email, 50)
    local emailPassword = toOptionalString(payload.emailPassword, 50)
    local securityAnswer = toOptionalString(payload.securityAnswer, 50)
    local ringtones = normalizeLongText(payload.ringtones)
    local myapps = normalizeLongText(payload.myapps)

    local ok, insertIdOrErr = pcall(function()
        return MySQL.insert.await(sql, {
            owner,
            phoneNumber,
            settings,
            setupFinish,
            email,
            emailPassword,
            securityAnswer,
            ringtones,
            myapps
        })
    end)

    if ok then
        local insertId = tonumber(insertIdOrErr)
        if insertId and insertId > 0 then
            return selectRowById(insertId)
        end
    end

    if phoneNumber then
        local rowByPhone = selectRowByPhoneNumber(phoneNumber)
        if rowByPhone then
            return syncIdentityFields(rowByPhone, owner, phoneNumber)
        end
    end

    if owner then
        local rowByOwner = selectRowByOwner(owner)
        if rowByOwner then
            return rowByOwner
        end
    end

    return nil
end

local function saveRow(row, payload)
    if not row or not row.id then
        return nil
    end

    local config = normalizeConfig(payload.config, BASE_DEFAULT_CONFIG)
    local settings = encodeConfig(config)

    local owner = payload.owner ~= nil and toOptionalString(payload.owner, 100) or toOptionalString(row.owner, 100)
    local phoneNumber = payload.phoneNumber ~= nil and toOptionalString(payload.phoneNumber, 20) or
        toOptionalString(row.phone_number, 20)

    local setupFinish
    if payload.setupFinished ~= nil then
        setupFinish = toBoolean(payload.setupFinished, false) and 1 or 0
    else
        setupFinish = toBoolean(row.setup_finish, false) and 1 or 0
    end

    local email = payload.email ~= nil and toOptionalString(payload.email, 50) or toOptionalString(row.email, 50)
    local emailPassword = payload.emailPassword ~= nil and toOptionalString(payload.emailPassword, 50)
        or toOptionalString(row.emailpassword, 50)
    local securityAnswer = payload.securityAnswer ~= nil and toOptionalString(payload.securityAnswer, 50)
        or toOptionalString(row.securityanswer, 50)

    local ringtones = payload.ringtones ~= nil and normalizeLongText(payload.ringtones)
        or normalizeLongText(row.ringtones)
    local myapps = payload.myapps ~= nil and normalizeLongText(payload.myapps)
        or normalizeLongText(row.myapps)

    local sql = ([=[
        UPDATE `%s`
        SET
            `owner` = ?,
            `phone_number` = ?,
            `settings` = ?,
            `setup_finish` = ?,
            `email` = ?,
            `emailpassword` = ?,
            `securityanswer` = ?,
            `ringtones` = ?,
            `myapps` = ?,
            `last_update` = CURRENT_TIMESTAMP
        WHERE `id` = ?
    ]=]):format(TABLE_NAME)

    local ok = pcall(function()
        MySQL.update.await(sql, {
            owner,
            phoneNumber,
            settings,
            setupFinish,
            email,
            emailPassword,
            securityAnswer,
            ringtones,
            myapps,
            row.id
        })
    end)

    if not ok and phoneNumber ~= toOptionalString(row.phone_number, 20) then
        pcall(function()
            MySQL.update.await(
                ([=[
                    UPDATE `%s`
                    SET
                        `owner` = ?,
                        `settings` = ?,
                        `setup_finish` = ?,
                        `email` = ?,
                        `emailpassword` = ?,
                        `securityanswer` = ?,
                        `ringtones` = ?,
                        `myapps` = ?,
                        `last_update` = CURRENT_TIMESTAMP
                    WHERE `id` = ?
                ]=]):format(TABLE_NAME),
                {
                    owner,
                    settings,
                    setupFinish,
                    email,
                    emailPassword,
                    securityAnswer,
                    ringtones,
                    myapps,
                    row.id
                }
            )
        end)
    end

    return selectRowById(row.id)
end
local function getOrCreatePhoneData(source)
    local identifier = getPlayerIdentifier(source)
    local owner = toOptionalString(identifier, 100)
    if not owner then
        return nil, nil, nil
    end

    local phoneNumber = getPhoneBySource(source)
    local fallbackConfig = buildDefaultConfig(source, phoneNumber)

    local row = selectRowByOwner(owner)
    if not row and phoneNumber then
        row = selectRowByPhoneNumber(phoneNumber)
    end

    if not row then
        local legacyConfig = readLegacyConfigByOwner(owner)
        local setupFinished = false
        local seedConfig = fallbackConfig
        local email = nil

        if type(legacyConfig) == 'table' then
            seedConfig = normalizeConfig(legacyConfig, fallbackConfig)
            setupFinished = true
            seedConfig.setupFinished = true
            seedConfig.setupHasCredentials = false
            seedConfig.setupEmail = toRequiredString(seedConfig.phoneAccount.mail, '', 50)
            email = toOptionalString(seedConfig.phoneAccount.mail, 50)
        end

        row = insertRow({
            owner = owner,
            phoneNumber = phoneNumber,
            config = seedConfig,
            setupFinished = setupFinished,
            email = email
        })
    end

    if not row then
        return fallbackConfig, nil, owner
    end

    row = syncIdentityFields(row, owner, phoneNumber)

    local config = buildConfigFromRow(row, fallbackConfig)

    if config.phoneAccount.number == '' and phoneNumber then
        config.phoneAccount.number = phoneNumber
    end

    if config.phoneAccount.name == '' then
        config.phoneAccount.name = getPlayerName(source, config.phoneAccount.number)
    end

    return config, row, owner
end

local function saveConfigForSource(source, row, owner, nextConfig, options)
    print(json.encode({ source = source, row = row, owner = owner, nextConfig = nextConfig, options = options }), options)
    if not row or not owner then
        return false, nil
    end

    local opts = type(options) == 'table' and options or {}

    local currentPhone = toOptionalString(row.phone_number, 20)
    local sourcePhone = getPhoneBySource(source)
    local effectivePhone = toOptionalString(opts.phoneNumber, 20)
        or currentPhone
        or sourcePhone

    local fallbackConfig = buildDefaultConfig(source, effectivePhone)
    local config = normalizeConfig(nextConfig, fallbackConfig)

    if effectivePhone then
        config.phoneAccount.number = effectivePhone
    end

    local effectiveEmail
    if opts.email ~= nil then
        effectiveEmail = toOptionalString(opts.email, 50)
    else
        effectiveEmail = toOptionalString(config.phoneAccount.mail, 50)
            or toOptionalString(row.email, 50)
    end

    local effectivePassword
    if opts.emailPassword ~= nil then
        effectivePassword = toOptionalString(opts.emailPassword, 50)
    else
        effectivePassword = toOptionalString(row.emailpassword, 50)
    end

    local setupFinishedValue
    if opts.setupFinished ~= nil then
        setupFinishedValue = toBoolean(opts.setupFinished, false)
    else
        setupFinishedValue = toBoolean(config.setupFinished, false)
    end

    config.setupFinished = setupFinishedValue
    config.setupHasCredentials = effectiveEmail ~= nil and effectivePassword ~= nil
    config.setupEmail = effectiveEmail or ''

    if effectiveEmail then
        config.phoneAccount.mail = effectiveEmail
    end

    local savedRow = saveRow(row, {
        owner = owner,
        phoneNumber = effectivePhone,
        config = config,
        setupFinished = setupFinishedValue,
        email = effectiveEmail,
        emailPassword = opts.emailPassword,
        securityAnswer = opts.securityAnswer,
        ringtones = opts.ringtones,
        myapps = opts.myapps
    })

    if not savedRow then
        return false, nil
    end

    local responseConfig = buildConfigFromRow(savedRow, fallbackConfig)
    return true, responseConfig
end

local function saveNotificationByIdentifier(identifier, payload)
    local normalized = normalizeNotificationPayload(payload)
    if not normalized then
        return false
    end

    MySQL.update.await(
        ([=[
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
        ]=]):format(NOTIFICATION_TABLE_NAME),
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

local function parseCreateAccountPayload(payload)
    if type(payload) ~= 'table' then
        return nil, 'Invalid request payload'
    end

    local name = toOptionalString(payload.name, 60)
    local avatar = toOptionalString(payload.avatar, 500) or './img/app_details/default.png'
    local email = toOptionalString(payload.email, 50)
    local password = toOptionalString(payload.password, 50)

    if not name then
        return nil, 'Name is required'
    end

    if not email then
        return nil, 'Email is required'
    end

    if not password then
        return nil, 'Password is required'
    end

    return {
        name = name,
        avatar = avatar,
        email = email,
        password = password,
        securityAnswer = toOptionalString(name:upper(), 50)
    }
end

local function parseLoginPayload(payload)
    if type(payload) ~= 'table' then
        return nil, 'Invalid request payload'
    end

    local email = toOptionalString(payload.email, 50)
    local password = toOptionalString(payload.password, 50)

    if not email then
        return nil, 'Email is required'
    end

    if not password then
        return nil, 'Password is required'
    end

    return {
        email = email,
        password = password
    }
end
CreateThread(function()
    NOTIFICATION_TABLE_NAME = sanitizeTableName(Config.NotificationTableName, DEFAULT_NOTIFICATION_TABLE_NAME)
    ensureTable()
    ensureNotificationTable()
end)

lib.callback.register('sy_smartphone:getPhoneUiConfig', function(source)
    local config = getOrCreatePhoneData(source)
    if type(config) ~= 'table' then
        return normalizeConfig(nil, BASE_DEFAULT_CONFIG)
    end

    return config
end)

lib.callback.register('sy_smartphone:updatePhoneUiConfig', function(source, patch)
    local current, row, owner = getOrCreatePhoneData(source)
    if type(current) ~= 'table' or not row or not owner then
        return false
    end

    local merged = mergePatch(current, patch)
    merged.setupFinished = current.setupFinished

    local ok = saveConfigForSource(source, row, owner, merged, {
        setupFinished = current.setupFinished,
        email = merged.phoneAccount and merged.phoneAccount.mail or current.phoneAccount.mail
    })

    return ok == true
end)

lib.callback.register('sy_smartphone:setupCreateAccount', function(source, payload)
    local parsed, parseError = parseCreateAccountPayload(payload)
    if not parsed then
        return { ok = false, error = parseError }
    end

    local current, row, owner = getOrCreatePhoneData(source)
    if type(current) ~= 'table' or not row or not owner then
        return { ok = false, error = 'Failed to load phone data' }
    end

    local existingEmailRow = selectRowByEmail(parsed.email)
    if existingEmailRow and tostring(existingEmailRow.id) ~= tostring(row.id) then
        return { ok = false, error = 'Email is already taken' }
    end

    current.phoneAccount.name = parsed.name
    current.phoneAccount.avatar = parsed.avatar
    current.phoneAccount.mail = parsed.email
    current.setupFinished = false

    local ok, config = saveConfigForSource(source, row, owner, current, {
        setupFinished = false,
        email = parsed.email,
        emailPassword = parsed.password,
        securityAnswer = parsed.securityAnswer
    })

    if not ok or type(config) ~= 'table' then
        return { ok = false, error = 'Failed to create account' }
    end

    return {
        ok = true,
        config = config
    }
end)

lib.callback.register('sy_smartphone:setupLogin', function(source, payload)
    local parsed, parseError = parseLoginPayload(payload)
    if not parsed then
        return { ok = false, error = parseError }
    end

    local current, row, owner = getOrCreatePhoneData(source)
    if type(current) ~= 'table' or not row or not owner then
        return { ok = false, error = 'Failed to load phone data' }
    end

    local storedEmail = toOptionalString(row.email, 50)
    local storedPassword = toOptionalString(row.emailpassword, 50)

    if not storedEmail or not storedPassword then
        return { ok = false, error = 'No phone account found. Create an account first.' }
    end

    if storedEmail:lower() ~= parsed.email:lower() or storedPassword ~= parsed.password then
        return { ok = false, error = 'Invalid email or password' }
    end

    current.phoneAccount.mail = storedEmail
    current.setupFinished = false

    local ok, config = saveConfigForSource(source, row, owner, current, {
        setupFinished = false,
        email = storedEmail
    })

    if not ok or type(config) ~= 'table' then
        return { ok = false, error = 'Failed to start setup session' }
    end

    return {
        ok = true,
        config = config
    }
end)

lib.callback.register('sy_smartphone:setupComplete', function(source, payload)
    local current, row, owner = getOrCreatePhoneData(source)
    if type(current) ~= 'table' or not row or not owner then
        return { ok = false, error = 'Failed to load phone data' }
    end

    local storedEmail = toOptionalString(row.email, 50)
    local storedPassword = toOptionalString(row.emailpassword, 50)
    if not storedEmail or not storedPassword then
        return { ok = false, error = 'Create an account before finishing setup' }
    end

    local requestedDarkMode = nil
    local requestedHomePassword = nil
    if type(payload) == 'table' then
        requestedDarkMode = payload.darkMode
        requestedHomePassword = payload.homePassword
    end

    current.darkMode = normalizeDarkMode(requestedDarkMode, current.darkMode)
    current.homePassword = normalizeHomePassword(requestedHomePassword, current.homePassword)
    current.phoneAccount.mail = storedEmail
    current.setupFinished = true

    local ok, config = saveConfigForSource(source, row, owner, current, {
        setupFinished = true,
        email = storedEmail
    })

    if not ok or type(config) ~= 'table' then
        return { ok = false, error = 'Failed to complete setup' }
    end

    return {
        ok = true,
        config = config
    }
end)

lib.callback.register('sy_smartphone:saveNotification', function(source, payload)
    local identifier = getPlayerIdentifier(source)
    if not identifier then
        return false
    end

    local ok = saveNotificationByIdentifier(identifier, payload)
    return ok == true
end)


local function generateFromPattern(pattern)
    pattern = type(pattern) == 'string' and pattern or '05XXXXXXXX'
    return (pattern:gsub('X', function()
        return tostring(math.random(0, 9))
    end))
end

local function phoneExistsInUsers(phone)
    local col = toOptionalString(Config.PhoneNumberColumn) or 'phone_number'
    local sql = ('SELECT 1 FROM `users` WHERE `%s` = ? LIMIT 1'):format(col)
    return MySQL.single.await(sql, { phone }) ~= nil
end

local function phoneExistsInSmartphoneData(phone)
    local sql = ('SELECT 1 FROM `%s` WHERE `phone_number` = ? LIMIT 1'):format(TABLE_NAME)
    return MySQL.single.await(sql, { phone }) ~= nil
end

local function generateUniquePhone()
    local pattern = Config.PhoneNumberFormat or '05XXXXXXXX'
    local tries = tonumber(Config.PhoneNumberMaxTries) or 50

    for _ = 1, tries do
        local phone = generateFromPattern(pattern)
        if not phoneExistsInUsers(phone) and not phoneExistsInSmartphoneData(phone) then
            return phone
        end
    end

    return nil
end

ensurePhoneInUsers = function(identifier)
    local col = toOptionalString(Config.PhoneNumberColumn) or 'phone_number'

    -- read current from users
    local readSql = ('SELECT `%s` AS `phone` FROM `users` WHERE `identifier` = ? LIMIT 1'):format(col)
    local row = MySQL.single.await(readSql, { identifier })
    local existing = toOptionalString(row and row.phone or nil, 20)
    if existing then
        return existing
    end

    -- generate and store into users
    local newPhone = generateUniquePhone()
    if not newPhone then
        print('[SY_SmartPhone] Failed to generate unique phone number')
        return nil
    end

    local updateSql = ('UPDATE `users` SET `%s` = ? WHERE `identifier` = ?'):format(col)
    MySQL.update.await(updateSql, { newPhone, identifier })

    return newPhone
end
