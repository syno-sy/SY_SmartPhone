-- Sparkd: a dating app. Profiles are keyed by phone number, which never reaches another
-- player's UI: people are shown by profile id and chats by match id.
local PROFILES, SWIPES, MATCHES, MESSAGES = 'sy_phone_sparkd_profiles', 'sy_phone_sparkd_swipes', 'sy_phone_sparkd_matches',
    'sy_phone_sparkd_messages'
local GENDERS = { male = true, female = true }
local INTERESTS = { male = true, female = true, both = true }
local MAX_PHOTOS, MIN_PHOTOS = 6, 2
local ready = promise.new()
local fail = { ok = false }

MySQL.ready(function()
    MySQL.query.await(([[CREATE TABLE IF NOT EXISTS %s (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, phone VARCHAR(32) NOT NULL UNIQUE,
        name VARCHAR(24) NOT NULL, age TINYINT UNSIGNED NOT NULL, job VARCHAR(40) NOT NULL,
        gender VARCHAR(8) NOT NULL, interest VARCHAR(8) NOT NULL, photos TEXT NOT NULL,
        created INT UNSIGNED NOT NULL
    ) CHARACTER SET utf8mb4]]):format(PROFILES))
    MySQL.query.await(([[CREATE TABLE IF NOT EXISTS %s (
        profile INT UNSIGNED NOT NULL, target INT UNSIGNED NOT NULL, liked TINYINT(1) NOT NULL,
        PRIMARY KEY (profile, target), INDEX (target)
    )]]):format(SWIPES))
    MySQL.query.await(([[CREATE TABLE IF NOT EXISTS %s (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, a INT UNSIGNED NOT NULL, b INT UNSIGNED NOT NULL,
        created INT UNSIGNED NOT NULL, UNIQUE (a, b), INDEX (b)
    )]]):format(MATCHES))
    MySQL.query.await(([[CREATE TABLE IF NOT EXISTS %s (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, match_id INT UNSIGNED NOT NULL,
        sender INT UNSIGNED NOT NULL, kind VARCHAR(10) NOT NULL, body VARCHAR(2000) NOT NULL,
        created INT UNSIGNED NOT NULL, INDEX (match_id, id)
    ) CHARACTER SET utf8mb4]]):format(MESSAGES))
    ready:resolve(true)
end)

---@class SparkdProfile
---@field id integer
---@field phone string
---@field name string
---@field age integer
---@field job string
---@field gender string
---@field interest string
---@field photos string[]

local toId = ToPositiveInt

---@param value any
---@param limit integer
---@return string?
local function toText(value, limit) return PhoneText('sparkd', value, limit) end

---@param raw string?
---@return string[]
local function decodePhotos(raw)
    local ok, list = pcall(json.decode, raw or '[]')
    local photos = {}
    if not ok or type(list) ~= 'table' then return photos end
    for _, url in ipairs(list) do
        if IsCaptureUrl(url) then photos[#photos + 1] = url end
    end
    return photos
end

---@param row table?
---@return SparkdProfile?
local function toProfile(row)
    if not row then return end
    local raw = row.photos --[[@as string?]]
    row.photos = decodePhotos(raw)
    return row
end

---@param source integer
---@return SparkdProfile?, string? phone
local function ownProfile(source)
    local phone = GetOwnPhoneKey(source)
    if not phone then return end
    Citizen.Await(ready)
    return toProfile(MySQL.single.await(('SELECT * FROM %s WHERE phone = ?'):format(PROFILES), { phone })), phone
end

--- What another player may see of a profile: never the phone number.
---@param p SparkdProfile
---@return table
local function public(p)
    return { id = p.id, name = p.name, age = p.age, job = p.job, photos = p.photos }
end

-- `interest` likes `gender` when it names it or is 'both'.
local SHOWN = 'p.gender IN (?, ?) AND (p.interest = ? OR p.interest = \'both\')'

---@param me SparkdProfile
---@return string first, string second
local function wanted(me)
    if me.interest == 'both' then return 'male', 'female' end
    return me.interest, me.interest
end

---@param me SparkdProfile
---@param id any
---@return {id: integer, a: integer, b: integer, peer: integer}?
local function matchOf(me, id)
    id = toId(id)
    if not id then return end
    local row = MySQL.single.await(('SELECT id, a, b FROM %s WHERE id = ? AND (a = ? OR b = ?)'):format(MATCHES),
        { id, me.id, me.id })
    if row then row.peer = row.a == me.id and row.b or row.a end
    return row
end

---@param id integer
---@return string?
local function phoneOf(id)
    return MySQL.scalar.await(('SELECT phone FROM %s WHERE id = ?'):format(PROFILES), { id })
end

-- Tells a matched player about something new, unless they are the sender.
---@param peer integer
---@param message string
local function notify(peer, message)
    local phone = phoneOf(peer)
    if phone then SendPhoneNotification(phone, 'Sparkd', message, 'sparkd') end
end

---@param source integer
---@param data table
---@param old string[]
---@return string[]?
local function photosFrom(source, data, old)
    if type(data.photos) ~= 'table' then return end
    local kept, out = {}, {}
    for _, url in ipairs(old) do kept[url] = true end
    for i, item in ipairs(data.photos) do
        if i > MAX_PHOTOS or type(item) ~= 'table' then return end
        local url = item.id and PhoneCapture(source, item.id) or (kept[item.src] and item.src)
        if not url then return end
        out[#out + 1] = url
    end
    if #out < MIN_PHOTOS then return end
    return out
end

---@type table<string, fun(source: integer, me: SparkdProfile?, data: table, phone: string): table>
local actions = {}

function actions.me(_, me)
    return { ok = true, profile = me and {
        id = me.id, name = me.name, age = me.age, job = me.job,
        gender = me.gender, interest = me.interest, photos = me.photos,
    } or false }
end

function actions.save(source, me, data, phone)
    local name, job = toText(data.name, 24), toText(data.job, 40)
    local age = tonumber(data.age)
    if not name or not job or not age or age % 1 ~= 0 or age < 18 or age > 99
        or not GENDERS[data.gender] or not INTERESTS[data.interest] then return fail end
    local photos = photosFrom(source, data, me and me.photos or {})
    if not photos then return { ok = false, error = 'sparkd.errors.photos' } end
    MySQL.insert.await(([[INSERT INTO %s (phone, name, age, job, gender, interest, photos, created)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE name = VALUES(name), age = VALUES(age),
        job = VALUES(job), gender = VALUES(gender), interest = VALUES(interest), photos = VALUES(photos)]])
        :format(PROFILES), { phone, name, age, job, data.gender, data.interest, json.encode(photos), os.time() })
    PhoneLog('sparkd', source, me and 'Profile updated' or 'Profile created')
    local saved = ownProfile(source)
    return actions.me(source, saved, data, phone)
end

function actions.deck(_, me)
    if not me then return fail end
    local first, second = wanted(me)
    local rows = MySQL.query.await(([[SELECT p.* FROM %s p
        WHERE p.id <> ? AND ]] .. SHOWN .. [[
        AND NOT EXISTS (SELECT 1 FROM %s s WHERE s.profile = ? AND s.target = p.id)
        ORDER BY RAND() LIMIT 20]]):format(PROFILES, SWIPES), { me.id, first, second, me.gender, me.id }) or {}
    local deck = {}
    for _, row in ipairs(rows) do deck[#deck + 1] = public(toProfile(row) --[[@as SparkdProfile]]) end
    return { ok = true, deck = deck }
end

function actions.swipe(source, me, data)
    local target = toId(data.id)
    if not me or not target or target == me.id then return fail end
    local liked = data.like == true
    local first, second = wanted(me)
    local other = toProfile(MySQL.single.await(('SELECT p.* FROM %s p WHERE p.id = ? AND ' .. SHOWN):format(PROFILES),
        { target, first, second, me.gender }))
    if not other then return fail end
    MySQL.insert.await(('INSERT IGNORE INTO %s (profile, target, liked) VALUES (?, ?, ?)'):format(SWIPES),
        { me.id, target, liked })
    if not liked or not MySQL.scalar.await(('SELECT 1 FROM %s WHERE profile = ? AND target = ? AND liked = 1')
            :format(SWIPES), { target, me.id }) then
        return { ok = true }
    end
    local a, b = math.min(me.id, target), math.max(me.id, target)
    MySQL.insert.await(('INSERT IGNORE INTO %s (a, b, created) VALUES (?, ?, ?)'):format(MATCHES), { a, b, os.time() })
    local id = MySQL.scalar.await(('SELECT id FROM %s WHERE a = ? AND b = ?'):format(MATCHES), { a, b })
    PhoneLog('sparkd', source, 'New match')
    notify(target, ('You matched with %s'):format(me.name))
    return { ok = true, match = { id = id, peer = public(other) } }
end

function actions.matches(_, me)
    if not me then return fail end
    local rows = MySQL.query.await(([[SELECT m.id, m.created, p.id AS peer, p.name, p.age, p.job, p.photos,
            x.kind, x.body, x.sender, x.created AS last
        FROM %s m JOIN %s p ON p.id = IF(m.a = ?, m.b, m.a)
        LEFT JOIN %s x ON x.id = (SELECT MAX(id) FROM %s WHERE match_id = m.id)
        WHERE m.a = ? OR m.b = ? ORDER BY COALESCE(x.created, m.created) DESC LIMIT 100]])
        :format(MATCHES, PROFILES, MESSAGES, MESSAGES), { me.id, me.id, me.id }) or {}
    for _, row in ipairs(rows) do
        row.peer = public(toProfile({ id = row.peer, name = row.name, age = row.age, job = row.job,
            photos = row.photos }) --[[@as SparkdProfile]])
        row.name, row.age, row.job, row.photos = nil, nil, nil, nil
        row.mine = row.sender == me.id
        row.sender = nil
        if row.kind == 'location' then row.body = '' end
    end
    return { ok = true, matches = rows }
end

function actions.chat(_, me, data)
    local match = me and matchOf(me, data.match)
    if not match then return fail end
    local rows = MySQL.query.await(([[SELECT id, sender, kind, body, created FROM %s
        WHERE match_id = ? ORDER BY id DESC LIMIT 100]]):format(MESSAGES), { match.id }) or {}
    for _, row in ipairs(rows) do row.mine = row.sender == me.id; row.sender = nil end
    return { ok = true, messages = rows }
end

---@param source integer
---@param me SparkdProfile
---@param match {id: integer, peer: integer}
---@param kind string
---@param body string
---@param preview string
---@return table
local function post(source, me, match, kind, body, preview)
    local peer = phoneOf(match.peer)
    if not peer or PhoneIsBlocked(peer, me.phone) then return fail end
    MySQL.insert.await(('INSERT INTO %s (match_id, sender, kind, body, created) VALUES (?, ?, ?, ?, ?)')
        :format(MESSAGES), { match.id, me.id, kind, body, os.time() })
    PhoneLog('sparkd', source, 'Message sent')
    notify(match.peer, ('%s: %s'):format(me.name, preview))
    return { ok = true }
end

function actions.send(source, me, data)
    local match = me and matchOf(me, data.match)
    if not match then return fail end
    local url, kind = PhoneAttachment(source, data, true)
    if url then return post(source, me, match, kind == 'video' and 'video' or 'image', url, '📷') end
    if data.photoId or data.gif then return { ok = false, error = 'sparkd.errors.photo' } end
    local body = toText(data.body, 500)
    if not body then return fail end
    return post(source, me, match, 'text', body, body)
end

function actions.location(source, me, data)
    local match = me and matchOf(me, data.match)
    local x, y, z = tonumber(data.x), tonumber(data.y), tonumber(data.z)
    if not match or not x or not y then return fail end
    local where = json.encode({
        x = x, y = y, z = z,
        street = ToOptionalString(data.street, 80),
        area = ToOptionalString(data.area, 80),
    })
    return post(source, me, match, 'location', where, '📍')
end

function actions.unmatch(source, me, data)
    local match = me and matchOf(me, data.match)
    if not match then return fail end
    MySQL.query.await(('DELETE FROM %s WHERE match_id = ?'):format(MESSAGES), { match.id })
    MySQL.query.await(('DELETE FROM %s WHERE id = ?'):format(MATCHES), { match.id })
    PhoneLog('sparkd', source, 'Unmatched')
    return { ok = true }
end

function actions.delete(source, me)
    if not me then return fail end
    MySQL.query.await(('DELETE x FROM %s x JOIN %s m ON m.id = x.match_id WHERE m.a = ? OR m.b = ?')
        :format(MESSAGES, MATCHES), { me.id, me.id })
    MySQL.query.await(('DELETE FROM %s WHERE a = ? OR b = ?'):format(MATCHES), { me.id, me.id })
    MySQL.query.await(('DELETE FROM %s WHERE profile = ? OR target = ?'):format(SWIPES), { me.id, me.id })
    MySQL.query.await(('DELETE FROM %s WHERE id = ?'):format(PROFILES), { me.id })
    PhoneLog('sparkd', source, 'Profile deleted')
    return { ok = true }
end

-- Writes wait a moment between calls; reads do not.
local THROTTLE = { save = 1500, swipe = 250, send = 500, location = 2000, unmatch = 1000, delete = 3000 }

---@param source integer
---@param data table
---@return table
lib.callback.register('SY_SmartPhone:server:sparkd:request', function(source, data)
    data = type(data) == 'table' and data or {}
    local handler = actions[data.action]
    if not handler then return fail end
    local wait = THROTTLE[data.action]
    if wait and TooSoon(source, 'sparkd:' .. data.action, wait) then return { ok = false, error = 'sparkd.errors.slow' } end
    local me, phone = ownProfile(source)
    if not phone then return fail end
    return handler(source, me, data, phone)
end)
