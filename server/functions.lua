math.randomseed(GetGameTimer())

-- Private values: never in config/, which every player downloads. A server convar
-- wins; on a local server they can also sit in the git-ignored server/config_local.json.
local localSecrets = {}
do
    local raw = LoadResourceFile(GetCurrentResourceName(), 'server/config_local.json')
    local ok, decoded = pcall(json.decode, raw or '{}')
    if ok and type(decoded) == 'table' then localSecrets = decoded end
end

---@param convar string
---@param key string
---@return string
local function secret(convar, key)
    return GetConvar(convar, ToStrictString(localSecrets[key]) or '')
end

local localWebhooks = type(localSecrets.webhooks) == 'table' and localSecrets.webhooks or {}

---@class SYServerSecrets
---@field uploadToken string
---@field tenorKey string
---@field giphyKey string
---@field cloudflareKeyId string
---@field cloudflareApiToken string
---@field coturnUsername string
---@field coturnCredential string
---@field googleSearchKey string
---@field webhooks table<string,string>
Secrets = {
    uploadToken = secret('sy_phone_fivemanage_token', 'uploadToken'),
    tenorKey = secret('sy_phone_tenor_key', 'tenorKey'),
    giphyKey = secret('sy_phone_giphy_key', 'giphyKey'),
    cloudflareKeyId = secret('sy_phone_cloudflare_key_id', 'keyId'),
    cloudflareApiToken = secret('sy_phone_cloudflare_api_token', 'apiToken'),
    coturnUsername = secret('sy_phone_coturn_username', 'coturnUsername'),
    coturnCredential = secret('sy_phone_coturn_credential', 'coturnCredential'),
    googleSearchKey = secret('sy_phone_google_key', 'googleKey'),
    webhooks = {},
}
for category in pairs(Config.DiscordLogs.categories) do
    Secrets.webhooks[category] = GetConvar('sy_phone_log_' .. category, ToStrictString(localWebhooks[category]) or '')
end

--- Percent-encodes text for a URL query.
---@param text string
---@return string
function UrlEncode(text)
    return (tostring(text):gsub('[^%w%-_%.~]', function(char)
        return ('%%%02X'):format(char:byte())
    end))
end

--- An HTTP request that waits for the answer: status, body, headers (names in lower case).
--- The status is 0 when there is no answer within timeoutMs.
---@param url string
---@param method? string
---@param timeoutMs? integer Request timeout in milliseconds.
---@return integer status, string? body, table? headers
function HttpRequestAwait(url, method, timeoutMs)
    local pending = promise.new()
    ---@param status integer
    ---@param body string
    ---@param headers table
    PerformHttpRequest(url, function(status, body, headers)
        if pending.state ~= 0 then return end
        local lower = {}
        for name, value in pairs(type(headers) == 'table' and headers or {}) do
            lower[tostring(name):lower()] = value
        end
        pending:resolve({ status = status, body = body, headers = lower })
    end, method or 'GET')
    SetTimeout(timeoutMs or 8000, function()
        if pending.state == 0 then pending:resolve({ status = 0, headers = {} }) end
    end)
    local response = Citizen.Await(pending)
    return response.status, response.body, response.headers
end

--- Posts one line to the category's Discord webhook (Config.DiscordLogs).
---@param category string
---@param player integer|string
---@param action string
function PhoneLog(category, player, action)
    local logs = Config.DiscordLogs
    local webhook = Secrets.webhooks[category]
    if not logs.enabled or not logs.categories[category] or not webhook or webhook == '' then return end
    ---@param status integer
    PerformHttpRequest(webhook, function(status)
        if status < 200 or status >= 300 then
            print(('[SY_SmartPhone] %s log failed (%s)'):format(category, status))
        end
    end, 'POST', json.encode({
        username = logs.defaultUsername,
        content = ('[%s] Player %s: %s'):format(category, player, action),
        allowed_mentions = { parse = {} }
    }), { ['Content-Type'] = 'application/json' }, { followLocation = false })
end

-- Word filter (Config.BlackWords). Text is folded first, so look-alike characters still match.
---@param text string
---@return string
local function foldText(text)
    for char, replacement in pairs(Config.TurkishCharMap) do
        text = text:gsub(char, replacement)
    end
    return text:lower()
end

local blockedWords = {}
for _, word in ipairs(Config.BlackWords) do blockedWords[foldText(word)] = true end

--- True when the app filters text (Config.FilterText) and the text has a blocked word.
---@param app string
---@param text? string
---@return boolean
function PhoneTextBlocked(app, text)
    if not Config.FilterText[app] or type(text) ~= 'string' then return false end
    for word in foldText(text):gmatch('[%w_]+') do
        if blockedWords[word] then return true end
    end
    return false
end

--- Trimmed, filtered text of at most `limit` characters; nil when too long, blocked, or empty
--- unless `allowEmpty`.
---@param app string Config.FilterText key.
---@param value any
---@param limit integer Characters.
---@param allowEmpty? boolean
---@return string?
function PhoneText(app, value, limit, allowEmpty)
    if type(value) ~= 'string' or #value > limit * 4 then return nil end
    local text = ToCleanString(value) or ''
    local length = utf8.len(text)
    if (text == '' and not allowEmpty) or not length or length > limit or PhoneTextBlocked(app, text) then return nil end
    return text
end

--- An app account password: 8 to 72 bytes (the hash's limit), no NUL; nil otherwise.
---@param value any
---@return string?
function PasswordText(value)
    if type(value) == 'string' and #value <= 72 and not value:find('%z') and (utf8.len(value) or 0) >= 8 then
        return value
    end
end

local CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
--- A random invite code of `length` characters that no row of `tableName` uses yet.
---@param tableName string A table with a `code` column.
---@param length integer
---@return string
function NewInviteCode(tableName, length)
    while true do
        local code = {}
        for i = 1, length do
            local n = math.random(1, #CODE_CHARS)
            code[i] = CODE_CHARS:sub(n, n)
        end
        local text = table.concat(code)
        if not MySQL.scalar.await(('SELECT 1 FROM %s WHERE code = ?'):format(tableName), { text }) then return text end
    end
end

-- Calendar entries stay on the phone, so the phone asks before saving one.
---@param source integer
---@param text string
---@return boolean
lib.callback.register('SY_SmartPhone:server:calendarTextBlocked', function(source, text)
    if TooSoon(source, 'calendarText', 250) then return true end
    return PhoneTextBlocked('calendar', type(text) == 'string' and text:sub(1, 2000) or nil)
end)
local MIN_SCALE = 0.8
local MAX_SCALE = 1.1

---@param src integer Server player ID.
---@return string?
local function getPlayerIdentifier(src)
    if Framework and Framework.GetPlayerIdentifier then
        return Framework.GetPlayerIdentifier(src)
    end
    return GetLicenseIdentifier(src)
end

---@param src integer Server player ID.
---@param fallback? string
---@return string
local function getPlayerName(src, fallback)
    if Framework and Framework.GetPlayerName then
        return Framework.GetPlayerName(src, fallback)
    end
    return fallback or ('Player %s'):format(src)
end

--- Look up a routable number for the connected player.
---@param src integer Server player ID.
---@return string?
local function getPhoneBySource(src)
    local device = PhoneInventory.borrowed(src)
    if device then return device.number end
    if Framework and Framework.GetPhoneBySource then
        return Framework.GetPhoneBySource(src)
    end
    return nil
end
--- Personal apps follow the unlocked device. Framework identity stays with the holder.
---@param src integer
---@return string?
local function phoneOwner(src)
    local device = PhoneInventory.borrowed(src)
    if device then return device.owner end
    return getPlayerIdentifier(src)
end
local TABLE_NAME = 'sy_phone_data'
local DEFAULT_NOTIFICATION_TABLE_NAME = 'sy_phone_notifications'
local NOTIFICATION_TABLE_NAME = DEFAULT_NOTIFICATION_TABLE_NAME
local PIN_LENGTH = 4

---@class SYLockClock The lock-screen clock look (web/src/utils/lockClock.ts)
---@field font string classic, rounded, serif or stencil
---@field weight integer 300 to 700
---@field color string #rrggbb

---@class SYPhoneSettings
---@field storeApps string[]
---@field valetFavourites string[] Plates starred in Valet
---@field servicesFavourites string[] Jobs starred in Services
---@field customRingtones? {id:string,name:string,url:string}[]
---@field ringtone? string
---@field wallpaperSrc string
---@field brightness number
---@field volume number
---@field phoneScale number
---@field phoneLang string
---@field timeDisplay string
---@field timeFormat string
---@field dateFormat string long or short
---@field appearanceAuto boolean
---@field notificationSound boolean
---@field notificationsOff boolean
---@field appNotifications table<string,string>
---@field iconSet string
---@field actionButton string
---@field customIcons table<string,string>
---@field alarms table[]
---@field widgets table<string, boolean>
---@field lockClock SYLockClock
---@field phonePosition { x: number, y: number }
---@field facePass boolean
---@field islandZoo boolean
---@field islandZooAnimal string
---@field phoneCase string The case colour picked in Settings (see PhoneCaseChoosable)
---@field darkMode boolean
---@field homePassword string
---@field homeLayout? table|string
---@field setupFinished boolean
---@field setupHasCredentials boolean
---@field setupEmail string
---@field quickControls table<string, boolean>
---@field phoneAccount SYPhoneAccount
local BASE_DEFAULT_CONFIG = {
    wallpaperSrc = './img/backgrounds/sy_aurora.webp',
    brightness = 100,
    volume = 100,
    phoneScale = 0.9,
    phoneLang = Config.Locale or 'en',
    timeDisplay = 'local',
    timeFormat = '24',
    dateFormat = 'long',
    appearanceAuto = false,
    notificationSound = true,
    notificationsOff = false,
    appNotifications = {},
    iconSet = 'prism',
    actionButton = 'silent',
    customIcons = {},
    alarms = {},
    widgets = { weather = true, clock = false, calendar = false, music = false, wallet = false, battery = false },
    lockClock = { font = 'classic', weight = 500, color = '#ffffff' },
    phonePosition = { x = 1, y = 1 },
    facePass = false,
    islandZoo = true,
    islandZooAnimal = 'cat',
    phoneCase = IsPhoneCase(Config.PhoneCases and Config.PhoneCases.default) and Config.PhoneCases.default or 'rose',
    darkMode = Config.DefaultPhoneData.darkMode == true,
    homePassword = type(Config.HomePassword) == 'string'
        and (Config.HomePassword:gsub('%D', '')):sub(1, PIN_LENGTH)
        or '',
    homeLayout = nil,
    setupFinished = false,
    setupHasCredentials = false,
    setupEmail = '',
    quickControls = {
        airplaneMode = false,
        sdrop = true,
        silentMode = false,
        streamerMode = false,
        hideNumber = false,
    },
    phoneAccount = {
        avatar = Config.DefaultProfilePhoto,
        name = 'SY User',
        number = '',
        mail = ''
    }
}

for key, value in pairs(Config.DefaultPhoneData) do
    if BASE_DEFAULT_CONFIG[key] ~= nil and type(BASE_DEFAULT_CONFIG[key]) == type(value) then
        BASE_DEFAULT_CONFIG[key] = value
    end
end

---@param v any
---@param min number
---@param max number
---@return number
local function clamp(v, min, max)
    if v < min then return min end
    if v > max then return max end
    return v
end

---@param tbl table
---@return table
local function shallowCopy(tbl)
    local out = {}
    for k, v in pairs(tbl) do
        out[k] = v
    end
    return out
end

--- Recursively copy nested tables and pass scalar values through unchanged.
---@generic T
---@param value T
---@return T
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

local sanitizeTableName = SanitizeTableName
local toOptionalString = ToStrictString

---@param value any
---@param fallback any
---@param maxLen? integer Maximum byte length.
---@return string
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

local toBoolean = ToBoolean


---@param value any
---@param fallback any
---@return number
local function normalizePhoneScale(value, fallback)
    local num = tonumber(value)
    if not num or num ~= num then
        return fallback or BASE_DEFAULT_CONFIG.phoneScale
    end
    return clamp(math.floor(num * 100) / 100, MIN_SCALE, MAX_SCALE)
end

---@param value any
---@param fallback any
---@return 'game'|'local'
local function normalizeTimeDisplay(value, fallback)
    if value == 'local' or value == 'game' then
        return value
    end
    return fallback == 'game' and 'game' or 'local'
end

---@param value any
---@param fallback any
---@return string
local function normalizePhoneLang(value, fallback)
    local str = toOptionalString(value, 20)
    if str then
        return str
    end
    return type(fallback) == 'string' and fallback ~= '' and fallback or BASE_DEFAULT_CONFIG.phoneLang
end

---@param value any
---@param fallback any
---@return { x: number, y: number }
local function normalizePhonePosition(value, fallback)
    local fallbackPos = type(fallback) == 'table' and fallback or BASE_DEFAULT_CONFIG.phonePosition

    if type(value) ~= 'table' then
        local fx = tonumber(fallbackPos.x)
        local fy = tonumber(fallbackPos.y)
        return {
            x = clamp((fx ~= nil) and fx or 0, 0, 1),
            y = clamp((fy ~= nil) and fy or 0, 0, 1)
        }
    end

    local x = tonumber(value.x)
    local y = tonumber(value.y)
    local xVal = (x ~= nil) and x or fallbackPos.x
    local yVal = (y ~= nil) and y or fallbackPos.y
    return { x = clamp(xVal, 0, 1), y = clamp(yVal, 0, 1) }
end

---@param value any
---@param fallback any
---@return string
local function normalizeHomePassword(value, fallback)
    local base = type(fallback) == 'string' and fallback or ''

    if type(value) ~= 'string' then
        return base
    end

    local digits = value:gsub('%D', '')
    return digits:sub(1, PIN_LENGTH)
end

---@param value any
---@param fallback any
---@return table
local function normalizePhoneAccount(value, fallback)
    local base = type(fallback) == 'table' and fallback or BASE_DEFAULT_CONFIG.phoneAccount
    local account = {
        avatar = toRequiredString(base.avatar, Config.DefaultProfilePhoto, 500),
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
---@param value any
---@param fallback any
---@param defaults table
---@return table
local function normalizeToggles(value, fallback, defaults)
    local base = type(fallback) == 'table' and fallback or defaults
    local source = type(value) == 'table' and value or {}
    local out = {}
    for key, default in pairs(defaults) do
        out[key] = toBoolean(source[key], toBoolean(base[key], default))
    end
    return out
end

local ICON_STYLES = { prism = true, frost = true, onyx = true }
local APP_NOTIFICATION_MODES = { silent = true, off = true }
local ACTION_MODES = { silent = true, screenshot = true, fastshare = true, flashlight = true, flightmode = true, camera = true }

--- A map of app id -> choice, keeping only allowed choices (Settings: icons, notifications).
---@param value any
---@param fallback? table
---@param allowed table
---@return table
local function normalizeChoiceMap(value, fallback, allowed)
    if type(value) ~= 'table' then return fallback or {} end

    local out = {}
    for key, choice in pairs(value) do
        if type(key) == 'string' and #key <= 32 and allowed[choice] then
            out[key] = choice
        end
    end
    return out
end

local MAX_ALARMS = Config.Clock.MaxAlarms

---@param value any
---@param min number
---@param max number
---@return number?
local function toIntIn(value, min, max)
    local number = math.tointeger(tonumber(value))
    if number and number >= min and number <= max then return number end
end

--- Clock alarms: { id, hour, minute, label, days (0 = Sunday), enabled }; bad entries are dropped.
---@param value any
---@param fallback any
---@return table[]
local function normalizeAlarms(value, fallback)
    if type(value) ~= 'table' then return fallback or {} end

    local out = {}
    for _, alarm in ipairs(value) do
        if #out >= MAX_ALARMS then break end

        local id = type(alarm) == 'table' and ToStrictString(alarm.id, 32)
        local hour = id and toIntIn(alarm.hour, 0, 23)
        local minute = id and toIntIn(alarm.minute, 0, 59)

        if hour and minute then
            local days, seen = {}, {}
            for _, day in ipairs(type(alarm.days) == 'table' and alarm.days or {}) do
                day = toIntIn(day, 0, 6)
                if day and not seen[day] then
                    seen[day] = true
                    days[#days + 1] = day
                end
            end
            table.sort(days)

            out[#out + 1] = {
                id = id,
                hour = hour,
                minute = minute,
                label = ToStrictString(alarm.label, 40) or '',
                days = days,
                enabled = alarm.enabled ~= false,
                tone = ToStrictString(alarm.tone, 32) or 'default',
            }
        end
    end
    return out
end

--- Additional phone Settings preferences.
-- Config.CustomMp3: up to 10 ringtones from https links, and the one in use.
local MAX_CUSTOM_RINGTONES = 10

---@param value any
---@param fallback any
---@return table[]
local function normalizeCustomRingtones(value, fallback)
    if not Config.CustomMp3 then return {} end
    if type(value) ~= 'table' then return type(fallback) == 'table' and fallback or {} end
    local list, seen = {}, {}
    for _, tone in ipairs(value) do
        local id = type(tone) == 'table' and toOptionalString(tone.id, 32)
        local name = id and toOptionalString(tone.name, 40)
        local url = name and toOptionalString(tone.url, 500)
        if id and url and url:find('^https://') and not seen[id] then
            seen[id] = true
            list[#list + 1] = { id = id, name = name, url = url }
            if #list >= MAX_CUSTOM_RINGTONES then break end
        end
    end
    return list
end

---@param value any
---@param fallback any
---@param custom table
---@return string
local function normalizeRingtone(value, fallback, custom)
    local id = type(value) == 'string' and value or fallback
    if id ~= 'default' then
        for _, tone in ipairs(custom) do
            if tone.id == id then return id end
        end
    end
    return 'default'
end

local LOCK_CLOCK_FONTS = { classic = true, rounded = true, serif = true, stencil = true }

--- The lock-screen clock font, weight and colour; anything invalid keeps the fallback.
---@param value any
---@param fallback? SYLockClock
---@return SYLockClock
local function normalizeLockClock(value, fallback)
    fallback = type(fallback) == 'table' and fallback or BASE_DEFAULT_CONFIG.lockClock
    if type(value) ~= 'table' then value = {} end
    local weight = type(value.weight) == 'number' and math.tointeger(value.weight)
    local color = type(value.color) == 'string' and value.color:match('^#%x%x%x%x%x%x$')
    return {
        font = LOCK_CLOCK_FONTS[value.font] and value.font or fallback.font,
        weight = weight and weight >= 300 and weight <= 700 and weight % 100 == 0 and weight or fallback.weight,
        color = color and color:lower() or fallback.color,
    }
end

---@param base table
---@param value any
local function normalizePrefs(base, value)
    base.timeFormat = (value.timeFormat == '12' or value.timeFormat == '24') and value.timeFormat or base.timeFormat or
        '24'
    base.dateFormat = (value.dateFormat == 'long' or value.dateFormat == 'short') and value.dateFormat
        or base.dateFormat or 'long'
    base.appearanceAuto = toBoolean(value.appearanceAuto, base.appearanceAuto == true)
    base.notificationSound = toBoolean(value.notificationSound, base.notificationSound ~= false)
    base.notificationsOff = toBoolean(value.notificationsOff, base.notificationsOff == true)
    base.appNotifications = normalizeChoiceMap(value.appNotifications, base.appNotifications, APP_NOTIFICATION_MODES)
    base.iconSet = (value.iconSet == 'custom' or ICON_STYLES[value.iconSet]) and value.iconSet or base.iconSet or 'prism'
    base.customIcons = normalizeChoiceMap(value.customIcons, base.customIcons, ICON_STYLES)
    base.actionButton = ACTION_MODES[value.actionButton] and value.actionButton or base.actionButton or 'silent'
    base.alarms = normalizeAlarms(value.alarms, base.alarms)
    base.customRingtones = normalizeCustomRingtones(value.customRingtones, base.customRingtones)
    base.ringtone = normalizeRingtone(value.ringtone, base.ringtone, base.customRingtones)
    base.lockClock = normalizeLockClock(value.lockClock, base.lockClock)
end

--- Up to 100 strings of at most `maxLength` characters from a saved list; anything else is dropped.
---@param list any
---@param maxLength integer
---@return string[]
local function stringList(list, maxLength)
    local out = {}
    if type(list) ~= 'table' then return out end
    for _, item in ipairs(list) do
        if type(item) == 'string' and #item <= maxLength and #out < 100 then out[#out + 1] = item end
    end
    return out
end

--- Validate saved settings and fill missing values from the fallback.
---@param value any
---@param fallback? SYPhoneSettings
---@return SYPhoneSettings
local function normalizeConfig(value, fallback)
    local base = deepCopy(type(fallback) == 'table' and fallback or BASE_DEFAULT_CONFIG)
    local patch = type(value) == 'table' and value or {}
    base.quickControls = normalizeToggles(patch.quickControls, base.quickControls, BASE_DEFAULT_CONFIG.quickControls)
    base.widgets = normalizeToggles(patch.widgets, base.widgets, BASE_DEFAULT_CONFIG.widgets)
    if type(value) ~= 'table' then
        base.brightness = clamp(math.floor(tonumber(base.brightness) or 100), 10, 100)
        base.volume = clamp(math.floor(tonumber(base.volume) or 100), 0, 100)
        base.phoneScale = normalizePhoneScale(base.phoneScale, BASE_DEFAULT_CONFIG.phoneScale)
        base.phoneLang = normalizePhoneLang(base.phoneLang, BASE_DEFAULT_CONFIG.phoneLang)
        base.timeDisplay = normalizeTimeDisplay(base.timeDisplay, BASE_DEFAULT_CONFIG.timeDisplay)
        base.phonePosition = normalizePhonePosition(base.phonePosition, BASE_DEFAULT_CONFIG.phonePosition)
        base.darkMode = toBoolean(base.darkMode, BASE_DEFAULT_CONFIG.darkMode)
        base.islandZoo = toBoolean(base.islandZoo, true)
        base.islandZooAnimal = toRequiredString(base.islandZooAnimal, 'cat', 32)
        base.phoneCase = IsPhoneCase(base.phoneCase) and base.phoneCase or BASE_DEFAULT_CONFIG.phoneCase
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

    -- The old b1-b31 wallpapers were removed; anyone still on one gets the default.
    if type(value.wallpaperSrc) == 'string' and value.wallpaperSrc ~= ''
        and not value.wallpaperSrc:find('^%./img/backgrounds/b%d+%.png$') then
        base.wallpaperSrc = value.wallpaperSrc
    end

    base.brightness = clamp(math.floor(tonumber(value.brightness) or base.brightness), 10, 100)
    base.volume = clamp(math.floor(tonumber(value.volume) or base.volume or 100), 0, 100)
    base.phoneScale = normalizePhoneScale(value.phoneScale, base.phoneScale)
    base.phoneLang = normalizePhoneLang(value.phoneLang, base.phoneLang)
    base.timeDisplay = normalizeTimeDisplay(value.timeDisplay, base.timeDisplay)
    normalizePrefs(base, value)
    base.phonePosition = normalizePhonePosition(value.phonePosition, base.phonePosition)
    base.darkMode = toBoolean(value.darkMode, base.darkMode)
    base.islandZoo = toBoolean(value.islandZoo, base.islandZoo)
    base.islandZooAnimal = toRequiredString(value.islandZooAnimal, base.islandZooAnimal, 32)
    if IsPhoneCase(value.phoneCase) then base.phoneCase = value.phoneCase end
    base.homePassword = normalizeHomePassword(value.homePassword, base.homePassword)
    base.facePass = base.homePassword ~= '' and toBoolean(value.facePass, base.facePass)
    base.storeApps = {}
    if type(value.storeApps) == 'table' then
        for _, id in ipairs(value.storeApps) do
            if type(id) == 'string' and #id <= 64 then
                base.storeApps[#base.storeApps + 1] = id
            end
        end
    end
    base.valetFavourites = stringList(value.valetFavourites, 16)
    base.servicesFavourites = stringList(value.servicesFavourites, 64)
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

--- Merge changed preferences into the current normalized phone settings.
---@param base table
---@param patch table
---@return SYPhoneSettings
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

--- Validate incoming notification data before storing it.
---@param payload table
---@return table?
local function normalizeNotificationPayload(payload)
    if type(payload) ~= 'table' then
        return nil
    end

    local notificationId = toOptionalString(payload.id, 80)
        or toOptionalString(payload.notificationId, 80)
        or ('notif_%d_%d'):format(os.time(), math.random(100000, 999999))

    local appId = ResolvePhoneApp(payload.appId) or ResolvePhoneApp(payload.app)
        or ResolvePhoneApp(payload.openApp) or ResolvePhoneApp(payload.path)
    if not PhoneNotificationsAllowed(appId) then return nil end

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

---@param raw any
---@return table?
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

---@param config table
---@return string
local function encodeConfig(config)
    return json.encode(normalizeConfig(config, BASE_DEFAULT_CONFIG))
end

---@param value any
---@return string?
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

---@param source integer Server player ID.
---@param phoneNumber? SYPhoneNumber
---@return SYPhoneSettings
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

--- Initialize phone storage.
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
            `emailpassword` VARCHAR(100) NULL DEFAULT NULL COLLATE 'utf8mb4_unicode_ci',
            `securityanswer` VARCHAR(100) NULL DEFAULT NULL COLLATE 'utf8mb4_unicode_ci',
            `ringtones` LONGTEXT NULL DEFAULT NULL COLLATE 'utf8mb4_unicode_ci',
            `myapps` LONGTEXT NULL DEFAULT NULL COLLATE 'utf8mb4_unicode_ci',
            PRIMARY KEY (`id`) USING BTREE,
            UNIQUE INDEX `uk_phone_number` (`phone_number`) USING BTREE,
            INDEX `idx_last_update` (`last_update`) USING BTREE,
            INDEX `idx_owner` (`owner`) USING BTREE
        )
        COLLATE='utf8mb4_unicode_ci'
        ENGINE=InnoDB;
    ]=]):format(TABLE_NAME))

    -- Older tables: nothing searches `settings`, but its index was rewritten on every save,
    -- and every load looks the row up by `owner`.
    ---@param name string
    ---@return boolean
    local function hasIndex(name)
        return (tonumber(MySQL.scalar.await([[
            SELECT COUNT(1) FROM information_schema.STATISTICS
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?
        ]], { TABLE_NAME, name })) or 0) > 0
    end
    if hasIndex('idx_settings') then
        MySQL.query.await(('ALTER TABLE `%s` DROP INDEX `idx_settings`'):format(TABLE_NAME))
    end
    if not hasIndex('idx_owner') then
        MySQL.query.await(('ALTER TABLE `%s` ADD INDEX `idx_owner` (`owner`)'):format(TABLE_NAME))
    end
    -- Older tables: CHAR(50) is too short for the password and answer hashes.
    local short = tonumber(MySQL.scalar.await([[
        SELECT COUNT(1) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?
        AND COLUMN_NAME IN ('emailpassword', 'securityanswer') AND CHARACTER_MAXIMUM_LENGTH < 100
    ]], { TABLE_NAME })) or 0
    if short > 0 then
        MySQL.query.await(([[ALTER TABLE `%s`
            MODIFY `emailpassword` VARCHAR(100) NULL DEFAULT NULL COLLATE 'utf8mb4_unicode_ci',
            MODIFY `securityanswer` VARCHAR(100) NULL DEFAULT NULL COLLATE 'utf8mb4_unicode_ci']]):format(TABLE_NAME))
    end
end

--- Initialize persistent notification storage.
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

---@param id string|integer
---@return SYPhoneRow?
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

---@param owner string
---@return SYPhoneRow?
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

---@param phoneNumber SYPhoneNumber
---@return SYPhoneRow?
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

---@param email string
---@return SYPhoneRow?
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

---@param row? SYPhoneRow
---@param fallbackConfig SYPhoneSettings
---@return SYPhoneSettings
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
    local hasCredentials = rowEmail ~= nil and toOptionalString(row and row.emailpassword or nil, 100) ~= nil

    config.setupFinished = setupFinished
    config.setupHasCredentials = hasCredentials
    config.setupEmail = rowEmail or ''

    return normalizeConfig(config, fallbackConfig)
end

---@param row? SYPhoneRow
---@param owner? string
---@param phoneNumber? SYPhoneNumber
---@return SYPhoneRow?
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

---@param payload table
---@return SYPhoneRow?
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
    local emailPassword = toOptionalString(payload.emailPassword, 100)
    local securityAnswer = toOptionalString(payload.securityAnswer, 100)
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

---@param row SYPhoneRow
---@param payload table
---@return SYPhoneRow?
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
    local emailPassword = payload.emailPassword ~= nil and toOptionalString(payload.emailPassword, 100)
        or toOptionalString(row.emailpassword, 100)
    local securityAnswer = payload.securityAnswer ~= nil and toOptionalString(payload.securityAnswer, 100)
        or toOptionalString(row.securityanswer, 100)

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
--- Load or initialize settings for the active phone owner.
---@param source integer Server player ID.
---@return SYPhoneSettings? settings, SYPhoneRow? account, string? owner
local function getOrCreatePhoneData(source)
    local device = PhoneInventory.borrowed(source)
    if device then
        local row=selectRowByPhoneNumber(device.number)
        if not row or row.owner~=device.owner or PhoneInventory.borrowed(source)~=device then return nil end
        local config=buildConfigFromRow(row,BASE_DEFAULT_CONFIG)
        config.homePassword=''
        config.facePass=false
        return config,row,device.owner
    end
    local identifier = getPlayerIdentifier(source)
    local owner = toOptionalString(identifier, 100)
    if not owner then
        return nil, nil, nil
    end

    local phoneNumber = getPhoneBySource(source)
    if not phoneNumber then return nil end
    local fallbackConfig = buildDefaultConfig(source, phoneNumber)

    local row = selectRowByOwner(owner)
    if not row and phoneNumber then
        row = selectRowByPhoneNumber(phoneNumber)
    end

    if not row then
        row = insertRow({
            owner = owner,
            phoneNumber = phoneNumber,
            config = fallbackConfig,
            setupFinished = false,
            email = nil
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

--- The https link of the ringtone a player picked (Config.CustomMp3), or nil for the built-in one.
---@param source integer Server player ID.
---@return string?
function PhoneRingtoneUrl(source)
    if not Config.CustomMp3 then return nil end
    local config = getOrCreatePhoneData(source)
    if type(config) ~= 'table' then return nil end
    for _, tone in ipairs(type(config.customRingtones) == 'table' and config.customRingtones or {}) do
        if tone.id == config.ringtone then return tone.url end
    end
    return nil
end

---@param source integer Server player ID.
---@param row SYPhoneRow
---@param owner string
---@param nextConfig SYPhoneSettings
---@param options? table
---@return boolean saved, SYPhoneSettings? settings
local function saveConfigForSource(source, row, owner, nextConfig, options)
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
        effectivePassword = toOptionalString(opts.emailPassword, 100)
    else
        effectivePassword = toOptionalString(row.emailpassword, 100)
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

---@param identifier string Persistent owner key.
---@param payload table
---@param modes? table
---@return string|false
local function saveNotificationByIdentifier(identifier, payload, modes)
    local normalized = normalizeNotificationPayload(payload)
    if not normalized or (type(modes) == 'table' and modes[normalized.appId] == 'off') then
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

    return normalized.notificationId
end

-- A player may be disconnected when the event arrives. Resolve the registered phone owner.
--- Persist a notification for delivery even if its owner is offline.
---@param number SYPhoneNumber
---@param payload table
---@return string|false|nil
function QueuePhoneNotification(number, payload)
    local key = ToPhoneKey(number)
    if not key or type(payload) ~= 'table' then return end
    local row = selectRowByPhoneNumber(number)
    if not row and key:match('^%d+$') then
        row = MySQL.single.await(([=[
            SELECT owner, settings FROM `%s`
            WHERE REGEXP_REPLACE(phone_number, '[^0-9]', '') = ? LIMIT 1
        ]=]):format(TABLE_NAME), { key })
    end
    if not row or not row.owner then return end
    local config = decodeJsonTable(row.settings)
    local modes = config and config.appNotifications
    return saveNotificationByIdentifier(row.owner, payload, modes)
end

--- Queue the notification and notify a connected recipient.
---@param number SYPhoneNumber
---@param title string
---@param message string
---@param appId? string
---@return boolean
function SendPhoneNotification(number, title, message, appId)
    local payload = { title = title, message = message, appId = appId }
    local id = QueuePhoneNotification(number, payload)
    if not id then return false end
    payload.id = id
    local target = GetSourceByPhoneNumber(number)
    if target then TriggerClientEvent('SY_SmartPhone:client:notification', target, payload) end
    return true
end

exports('SendNotification', SendPhoneNotification)

-- The answer to Config.SecurityAnswer, compared without case or extra spaces.
---@param value any
---@return string?
local function normalizeSecurityAnswer(value)
    local answer = toOptionalString(value, 50)
    return answer and answer:lower():gsub('%s+', ' ') or nil
end

--- Whether a typed password or answer matches the saved one. Accounts made before 1.1.1 saved
--- plain text; the caller re-saves those hashed (legacy = true).
---@param stored string?
---@param given string?
---@return boolean matches, boolean legacy
local function matchesSecret(stored, given)
    if not stored or not given then return false, false end
    if stored:sub(1, 2) == '$2' then return VerifyPasswordHash(given, stored) == true, false end
    return stored == given, true
end

---@param payload table
---@return table?, string?
local function parseLoginPayload(payload)
    if type(payload) ~= 'table' then
        return nil, 'errors.invalidRequest'
    end

    local email = toOptionalString(payload.email, 50)
    local password = toOptionalString(payload.password, 50)

    if not email then
        return nil, 'errors.emailRequired'
    end

    if not password then
        return nil, 'errors.passwordRequired'
    end

    return {
        email = email,
        password = password
    }
end

---@param payload table
---@return table?, string?
local function parseCreateAccountPayload(payload)
    if type(payload) ~= 'table' then
        return nil, 'errors.invalidRequest'
    end

    local name = toOptionalString(payload.name, 60)
    if not name then
        return nil, 'errors.nameRequired'
    end

    local login, loginError = parseLoginPayload(payload)
    if not login then
        return nil, loginError
    end

    local securityAnswer = normalizeSecurityAnswer(payload.securityAnswer)
    if not securityAnswer then
        return nil, 'errors.securityAnswer'
    end

    return {
        name = name,
        avatar = toOptionalString(payload.avatar, 500) or Config.DefaultProfilePhoto,
        email = login.email,
        password = login.password,
        securityAnswer = securityAnswer
    }
end
CreateThread(function()
    NOTIFICATION_TABLE_NAME = sanitizeTableName(Config.NotificationTableName, DEFAULT_NOTIFICATION_TABLE_NAME)
    ensureTable()
    ensureNotificationTable()
    local cleanup = Config.Cleanup
    if cleanup.Enabled then
        CreateThread(function()
            local tables = { notifications = NOTIFICATION_TABLE_NAME, voicemails = 'sy_phone_voicemails' }
            while true do
                Wait(math.max(1, cleanup.IntervalHours) * 3600000)
                for rule, name in pairs(tables) do
                    local days = math.floor(cleanup.Rules[rule] or 0)
                    if days > 0 then
                        local sql = ('DELETE FROM `%s` WHERE created_at < DATE_SUB(NOW(), INTERVAL ? DAY) ORDER BY created_at LIMIT %d')
                            :format(name, clamp(math.floor(cleanup.BatchSize), 1, 1000))
                        MySQL.update.await(sql, { days })
                    end
                end
            end
        end)
    end
end)

-- Quick Controls live in the phone settings; a state bag lets the other server files check them cheaply.
---@param source integer Server player ID.
---@param config table
local function publishQuickControls(source, config)
    Player(source).state:set('phoneQuick', config.quickControls, true)
end

--- A Quick Control of a player (airplaneMode, sdrop, silentMode, streamerMode, hideNumber).
---@param source integer Server player ID.
---@param key string
---@return boolean
function PhoneQuick(source, key)
    local quick = Player(source).state.phoneQuick
    if type(quick) ~= 'table' or quick[key] == nil then
        return BASE_DEFAULT_CONFIG.quickControls[key] == true
    end
    return quick[key] == true
end

---@param source integer
---@return boolean
lib.callback.register('sy_smartphone:facePass', function(source)
    if not Config.FacePass or not SySmartPhone.HasPhone(source, true) then return false end
    local owner = getPlayerIdentifier(source)
    local row = owner and selectRowByOwner(owner)
    if not row then return false end
    local config = buildConfigFromRow(row, BASE_DEFAULT_CONFIG)
    return config.facePass == true and config.homePassword ~= ''
end)

-- Config.AdminBypassLock: players with the sy_phone.admin ACE open any phone without its passcode.
---@param source integer
---@return boolean
lib.callback.register('sy_smartphone:canBypassLock', function(source)
    return Config.AdminBypassLock == true and Framework.IsAdmin(source, 'sy_phone.admin')
end)

---@param source integer
---@return table
lib.callback.register('sy_smartphone:getPhoneUiConfig', function(source)
    local config = getOrCreatePhoneData(source)
    if type(config) ~= 'table' then
        return normalizeConfig(nil, BASE_DEFAULT_CONFIG)
    end

    publishQuickControls(source, config)
    return config
end)

---@param source integer
---@param patch table
---@return boolean
lib.callback.register('sy_smartphone:updatePhoneUiConfig', function(source, patch)
    if PhoneInventory.borrowed(source) then return false end
    local current, row, owner = getOrCreatePhoneData(source)
    if type(current) ~= 'table' or not row or not owner then
        return false
    end

    local merged = mergePatch(current, patch)
    -- Identity is assigned by setup, never by a settings patch.
    merged.phoneAccount.name = current.phoneAccount.name
    merged.phoneAccount.mail = current.phoneAccount.mail
    merged.phoneAccount.number = current.phoneAccount.number
    merged.setupEmail = current.setupEmail
    merged.setupFinished = current.setupFinished

    local ok, saved = saveConfigForSource(source, row, owner, merged, {
        setupFinished = current.setupFinished,
        email = current.phoneAccount.mail
    })
    if ok and saved then publishQuickControls(source, saved) end

    return ok == true
end)

---@param source integer
---@param payload table
---@return table
lib.callback.register('sy_smartphone:setupCreateAccount', function(source, payload)
    if PhoneInventory.borrowed(source) then return { ok = false, error = 'errors.locked' } end
    local parsed, parseError = parseCreateAccountPayload(payload)
    if not parsed then
        return { ok = false, error = parseError }
    end

    local current, row, owner = getOrCreatePhoneData(source)
    if type(current) ~= 'table' or not row or not owner then
        return { ok = false, error = 'errors.loadFailed' }
    end

    if current.setupHasCredentials or current.setupFinished then
        return { ok = false, error = 'errors.accountExists' }
    end

    local existingEmailRow = selectRowByEmail(parsed.email)
    if existingEmailRow and tostring(existingEmailRow.id) ~= tostring(row.id) then
        return { ok = false, error = 'errors.emailTaken' }
    end

    current.phoneAccount.name = parsed.name
    current.phoneAccount.avatar = parsed.avatar
    current.phoneAccount.mail = parsed.email
    current.setupFinished = false

    local ok, config = saveConfigForSource(source, row, owner, current, {
        setupFinished = false,
        email = parsed.email,
        emailPassword = GetPasswordHash(parsed.password),
        securityAnswer = GetPasswordHash(parsed.securityAnswer)
    })

    if not ok or type(config) ~= 'table' then
        return { ok = false, error = 'errors.createAccountFailed' }
    end

    return {
        ok = true,
        config = config
    }
end)

---@param source integer
---@param payload table
---@return table
lib.callback.register('sy_smartphone:setupLogin', function(source, payload)
    if PhoneInventory.borrowed(source) then return { ok = false, error = 'errors.locked' } end
    if TooSoon(source, 'setupLogin', 1500) then return { ok = false, error = 'errors.tryAgain' } end
    local parsed, parseError = parseLoginPayload(payload)
    if not parsed then
        return { ok = false, error = parseError }
    end

    local current, row, owner = getOrCreatePhoneData(source)
    if type(current) ~= 'table' or not row or not owner then
        return { ok = false, error = 'errors.loadFailed' }
    end

    local storedEmail = toOptionalString(row.email, 50)
    local storedPassword = toOptionalString(row.emailpassword, 100)

    if not storedEmail or not storedPassword then
        return { ok = false, error = 'errors.noAccount' }
    end

    local matches, legacy = matchesSecret(storedPassword, parsed.password)
    if storedEmail:lower() ~= parsed.email:lower() or not matches then
        return { ok = false, error = 'errors.wrongLogin' }
    end

    current.phoneAccount.mail = storedEmail
    current.setupFinished = false

    local ok, config = saveConfigForSource(source, row, owner, current, {
        setupFinished = false,
        email = storedEmail,
        emailPassword = legacy and GetPasswordHash(parsed.password) or nil
    })

    if not ok or type(config) ~= 'table' then
        return { ok = false, error = 'errors.setupFailed' }
    end

    return {
        ok = true,
        config = config
    }
end)

-- A forgotten Fruit ID password: the security answer sets a new one.
---@param source integer
---@param payload table
---@return table
lib.callback.register('sy_smartphone:setupResetPassword', function(source, payload)
    if PhoneInventory.borrowed(source) then return { ok = false, error = 'errors.locked' } end
    if TooSoon(source, 'setupResetPassword', 3000) then
        return { ok = false, error = 'errors.tryAgain' }
    end
    local parsed, parseError = parseLoginPayload(payload)
    if not parsed then
        return { ok = false, error = parseError }
    end

    local current, row, owner = getOrCreatePhoneData(source)
    if type(current) ~= 'table' or not row or not owner then
        return { ok = false, error = 'errors.loadFailed' }
    end

    local storedEmail = toOptionalString(row.email, 50)
    local storedAnswer = toOptionalString(row.securityanswer, 100)
    if storedAnswer and storedAnswer:sub(1, 2) ~= '$2' then storedAnswer = normalizeSecurityAnswer(storedAnswer) end
    local answer = normalizeSecurityAnswer(type(payload) == 'table' and payload.securityAnswer)
    if not storedEmail or storedEmail:lower() ~= parsed.email:lower() or not matchesSecret(storedAnswer, answer) then
        return { ok = false, error = 'errors.wrongAnswer' }
    end

    current.phoneAccount.mail = storedEmail
    current.setupFinished = false
    local ok, config = saveConfigForSource(source, row, owner, current, {
        setupFinished = false,
        email = storedEmail,
        emailPassword = GetPasswordHash(parsed.password),
        securityAnswer = answer and GetPasswordHash(answer) or nil
    })
    if not ok or type(config) ~= 'table' then
        return { ok = false, error = 'errors.resetFailed' }
    end
    return { ok = true, config = config }
end)

---@param source integer
---@param payload table
---@return table
lib.callback.register('sy_smartphone:setupComplete', function(source, payload)
    if PhoneInventory.borrowed(source) then return { ok = false, error = 'errors.locked' } end
    local current, row, owner = getOrCreatePhoneData(source)
    if type(current) ~= 'table' or not row or not owner then
        return { ok = false, error = 'errors.loadFailed' }
    end

    local storedEmail = toOptionalString(row.email, 50)
    local storedPassword = toOptionalString(row.emailpassword, 100)
    if not storedEmail or not storedPassword then
        return { ok = false, error = 'errors.accountFirst' }
    end

    local requestedDarkMode = nil
    local requestedHomePassword = nil
    local requestedLanguage = nil
    if type(payload) == 'table' then
        requestedDarkMode = payload.darkMode
        requestedHomePassword = payload.homePassword
        requestedLanguage = payload.phoneLang
    end

    current.darkMode = toBoolean(requestedDarkMode, current.darkMode)
    current.homePassword = normalizeHomePassword(requestedHomePassword, current.homePassword)
    if requestedLanguage and Locale.Read(requestedLanguage) then
        current.phoneLang = requestedLanguage
    end
    current.phoneAccount.mail = storedEmail
    current.setupFinished = true

    local ok, config = saveConfigForSource(source, row, owner, current, {
        setupFinished = true,
        email = storedEmail
    })

    if not ok or type(config) ~= 'table' then
        return { ok = false, error = 'errors.completeSetupFailed' }
    end

    return {
        ok = true,
        config = config
    }
end)

---@param source integer
---@return table
lib.callback.register('sy_smartphone:notifications:list', function(source)
    local identifier = phoneOwner(source)
    if not identifier then return { ok = false } end
    local items = MySQL.query.await(([=[
        SELECT notification_id AS id, app_id AS appId, title, message, icon_url AS iconUrl,
               UNIX_TIMESTAMP(updated_at) * 1000 AS createdAt
        FROM `%s` n WHERE identifier = ? ORDER BY updated_at DESC, n.id DESC LIMIT 30
    ]=]):format(NOTIFICATION_TABLE_NAME), { identifier })
    return { ok = true, items = items }
end)

---@param source integer
---@param data table
---@return table
lib.callback.register('sy_smartphone:notifications:dismiss', function(source, data)
    local identifier = phoneOwner(source)
    if not identifier or type(data) ~= 'table' then return { ok = false } end
    local query = ('DELETE FROM `%s` WHERE identifier = ?'):format(NOTIFICATION_TABLE_NAME)
    local params = { identifier }
    if data.all ~= true then
        local id = ToStrictString(data.id, 80)
        if not id then return { ok = false } end
        query = query .. ' AND notification_id = ?'
        params[2] = id
    end
    MySQL.update.await(query, params)
    return { ok = true }
end)

---@param source integer
---@param payload table
---@return string|false
lib.callback.register('sy_smartphone:saveNotification', function(source, payload)
    local identifier = phoneOwner(source)
    if not identifier then
        return false
    end

    return saveNotificationByIdentifier(identifier, payload) ~= false
end)

if not _G.SYSmartPhoneSelfDataCallbackRegistered then
    _G.SYSmartPhoneSelfDataCallbackRegistered = true
    ---@param source integer
    ---@return table
    lib.callback.register('SY_SmartPhone:server:GetSelfPhoneData', function(source)
        local number = getPhoneBySource(source)
        return {
            number = number,
            name = getPlayerName(source, number)
        }
    end)
end

--- The online player whose phone number matches (digits compared), or nil.
---@param phoneNumber SYPhoneNumber
---@return integer? source, boolean? ambiguous
---@param accountOnly? boolean Resolve the actual bank account holder for payments.
function GetSourceByPhoneNumber(phoneNumber, accountOnly)
    local targetKey = ToPhoneKey(phoneNumber)
    if not targetKey then return nil end

    local match
    if not accountOnly and PhoneInventory.holder then
        local holder=PhoneInventory.holder(targetKey)
        if holder then return holder end
    end
    for _, playerId in ipairs(GetPlayers()) do
        local src = tonumber(playerId)
        if src and ToPhoneKey(Framework.GetPhoneBySource(src)) == targetKey then
            if match then return nil, true end
            match = src
        end
    end
    return match
end

--- True when `source` may SDrop to `target`: SDrop on, both spawned, same routing bucket, within range.
---@param source integer Server player ID.
---@param target integer
---@return boolean
function CanShareWith(source, target)
    if type(target) ~= 'number' or target < 1 or target % 1 ~= 0 or target == source then return false end
    if not PhoneQuick(target, 'sdrop') then return false end

    local senderPed = GetPlayerPed(source)
    local targetPed = GetPlayerPed(target)
    if senderPed == 0 or targetPed == 0 then return false end
    if GetPlayerRoutingBucket(source) ~= GetPlayerRoutingBucket(target) then return false end
    return #(GetEntityCoords(senderPed) - GetEntityCoords(targetPed)) <= SHARE_NEARBY_RANGE
end

-- SDrop offers waiting for the receiver to accept or decline, by receiver.
local SDROP_OFFER_SECONDS = 30
local SDROP_MAX_ITEMS = 10
local sdropOffers = {}

--- Asks `target` to accept what `source` shares by SDrop. `onAccept` runs only if they accept.
--- Consecutive photos from the same sender join one offer with a combined item count.
---@param kind 'photo'|'contact'|'note'|'card'
---@param item table what the receiver's island shows (a photo: { url, type })
---@param source integer Server player ID.
---@param target integer
---@param onAccept fun() Called once the recipient accepts.
---@return boolean
function OfferSDrop(source, target, kind, item, onAccept)
    local offer = sdropOffers[target]
    if not offer or offer.from ~= source or offer.kind ~= kind or kind ~= 'photo'
        or os.time() - offer.at > SDROP_OFFER_SECONDS then
        offer = { from = source, kind = kind, items = {}, accepts = {} }
        sdropOffers[target] = offer
    end
    if #offer.items >= SDROP_MAX_ITEMS then return false end

    offer.at = os.time()
    offer.items[#offer.items + 1] = item
    offer.accepts[#offer.accepts + 1] = onAccept

    TriggerClientEvent('SY_SmartPhone:client:SDropOffer', target, {
        kind = kind,
        phone = getPhoneBySource(source),
        items = offer.items,
    })
    return true
end

---@param source integer
---@param accept boolean
---@return boolean
lib.callback.register('SY_SmartPhone:server:RespondSDrop', function(source, accept)
    local offer = sdropOffers[source]
    sdropOffers[source] = nil
    if accept ~= true or not offer or os.time() - offer.at > SDROP_OFFER_SECONDS then return false end

    for _, onAccept in ipairs(offer.accepts) do
        onAccept()
    end
    return true
end)

---@class SYSmartPhoneAPI
SySmartPhone = SySmartPhone or {}
SySmartPhone.DecodeJsonTable = decodeJsonTable
SySmartPhone.GetPlayerIdentifier = getPlayerIdentifier
SySmartPhone.PhoneOwner = phoneOwner

---@param number string
---@return string?, string?
function SySmartPhone.DeviceLock(number)
    local row=selectRowByPhoneNumber(number)
    if not row then return nil end
    local config=buildConfigFromRow(row,BASE_DEFAULT_CONFIG)
    if not config.setupFinished then return nil end
    return row.owner,config.homePassword
end
SySmartPhone.AccountByOwner = selectRowByOwner

---@param number string
---@return boolean
function SySmartPhone.HasAirplaneMode(number)
    if not ToPhoneKey(number) then return false end
    local src, ambiguous = GetSourceByPhoneNumber(number)
    if ambiguous then return false end
    if src then return PhoneQuick(src, 'airplaneMode') end
    local row = selectRowByPhoneNumber(number)
    if not row then return false end
    return buildConfigFromRow(row, BASE_DEFAULT_CONFIG).quickControls.airplaneMode == true
end

SySmartPhone.AccountByEmail = selectRowByEmail
SySmartPhone.GetPlayerName = getPlayerName
SySmartPhone.GetPhoneBySource = getPhoneBySource
SySmartPhone.ToCleanString = ToCleanString
SySmartPhone.ToOptionalString = toOptionalString

-- Per-player throttle shared by every callback that needs one.
local lastAction = {}

--- True when `source` did `action` less than `ms` ago; otherwise records now and returns false.
---@param source integer Server player ID.
---@param action string
---@param ms integer
---@return boolean
function TooSoon(source, action, ms)
    local now = GetGameTimer()
    local byPlayer = lastAction[source] or {}
    lastAction[source] = byPlayer
    if byPlayer[action] and now - byPlayer[action] < ms then return true end
    byPlayer[action] = now
    return false
end

---@param src integer
AddEventHandler('SY_SmartPhone:sessionEnded', function(src)
    if GetPlayerName(src) then Player(src).state:set('phoneQuick',nil,true) end
    lastAction[src] = nil
    sdropOffers[src] = nil
    for recipient,offer in pairs(sdropOffers) do
        if offer.from==src then sdropOffers[recipient]=nil end
    end
end)

--- Adds each missing column (name -> SQL definition) to a table made by an older release.
---@param tableName string
---@param columns table<string,string>
function EnsureColumns(tableName, columns)
    for name, definition in pairs(columns) do
        local exists = MySQL.scalar.await([[
            SELECT COUNT(1) FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?
        ]], { tableName, name })
        if (tonumber(exists) or 0) == 0 then
            MySQL.query.await(('ALTER TABLE `%s` ADD COLUMN `%s` %s'):format(tableName, name, definition))
        end
    end
end

--- Use only a real number for routing and saved phone data.
---@param source integer Server player ID.
---@return string?
function GetOwnPhoneKey(source)
    return ToPhoneKey(getPhoneBySource(source))
end

--- The phone profile (Settings > Account name and photo) of each number: { [phoneKey] = { name, avatar } }.
--- For apps with no login of their own. A number with no saved phone is left out.
-- shortcut: matches `phone_number` as stored, so a framework that saves numbers with separators misses; normalise the column if one does.
---@param numbers table<any,SYPhoneNumber>
---@return table<string,{name: string, avatar: string?}>
function GetPhoneProfiles(numbers)
    local keys, seen = {}, {}
    for _, number in pairs(numbers) do
        local key = ToPhoneKey(number)
        if key and not seen[key] then
            seen[key] = true
            keys[#keys + 1] = key
        end
    end
    local profiles = {}
    if #keys == 0 then return profiles end
    -- Keys are digits only; a stored number may keep its dashes ("596-5232").
    local marks = ('?, '):rep(#keys):sub(1, -3)
    local params = table.move(keys, 1, #keys, #keys + 1, table.move(keys, 1, #keys, 1, {}))
    local rows = MySQL.query.await(([[
        SELECT `phone_number`,
            JSON_UNQUOTE(JSON_EXTRACT(`settings`, '$.phoneAccount.name')) AS `name`,
            JSON_UNQUOTE(JSON_EXTRACT(`settings`, '$.phoneAccount.avatar')) AS `avatar`
        FROM `%s` WHERE (`phone_number` IN (%s) OR REGEXP_REPLACE(`phone_number`, '[^0-9]', '') IN (%s))
            AND JSON_VALID(`settings`)
    ]]):format(TABLE_NAME, marks, marks), params) or {}
    for _, row in ipairs(rows) do
        local key = ToPhoneKey(row.phone_number)
        if key then
            profiles[key] = {
                name = toOptionalString(row.name, 60),
                avatar = toOptionalString(row.avatar, 500),
            }
        end
    end
    return profiles
end

--- True for a photo or video the phone camera uploaded, the only hosted URLs safe to show others.
---@param url? string
---@return boolean
function IsCaptureUrl(url)
    return type(url) == 'string' and #url <= 2048
        and url:match('^https://r2%.fivemanage%.com/[^%s"<>]+$') ~= nil
end

--- A post's photo list from the client: at most `max` camera uploads, else nil.
---@param list any
---@param max integer
---@return string[]?
function CaptureList(list, max)
    if type(list) ~= 'table' or #list > max then return nil end
    local photos = {}
    for i = 1, #list do
        if not IsCaptureUrl(list[i]) then return nil end
        photos[i] = list[i]
    end
    return photos
end

--- The camera upload behind one of the player's own gallery items, by its id.
---@param source integer Server player ID.
---@param id any Gallery item id from the client.
---@param video? boolean Allow a video as well as a photo.
---@return string? url, string? kind
function PhoneCapture(source, id, video)
    id = tonumber(id)
    if not id or id < 1 or id % 1 ~= 0 then return end
    local row = MySQL.single.await('SELECT src, type FROM sy_phone_media WHERE id = ? AND identifier = ?',
        { id, phoneOwner(source) })
    if row and IsCaptureUrl(row.src) and (row.type == 'image' or (video and row.type == 'video')) then
        return row.src, row.type
    end
end

--- A chat attachment: a GIPHY or Tenor GIF link, else the player's gallery item `data.photoId`.
---@param source integer Server player ID.
---@param data {gif?: any, photoId?: any}
---@param video? boolean Allow a video as well as a photo.
---@return string? url, string? kind Kind is nil for a GIF.
function PhoneAttachment(source, data, video)
    local gif = data.gif
    if type(gif) == 'string' and #gif <= 2048
        and (gif:match('^https://media%d*%.giphy%.com/') or gif:match('^https://media%d*%.tenor%.com/')) then
        return gif -- no kind: callers store a GIF as an image
    end
    return PhoneCapture(source, data.photoId, video)
end
