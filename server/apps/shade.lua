-- Shade: anonymous group chat rooms joined by invite code. A phone picks a @handle; other
-- players only ever see handles, never the phone number behind them.
local USERS, ROOMS, MEMBERS, MESSAGES = 'sy_phone_shade_users', 'sy_phone_shade_rooms', 'sy_phone_shade_members', 'sy_phone_shade_messages'
local options = Config.Shade
local NAME_LIMIT, CODE_LENGTH, PAGE = 30, 6, 100
local CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
local ready = promise.new()
-- One collation for every Shade table: the chat queries compare their phone columns.
local COLLATION = 'utf8mb4_unicode_ci'
local CHARSET = ' CHARACTER SET utf8mb4 COLLATE ' .. COLLATION

MySQL.ready(function()
    MySQL.query.await(([[CREATE TABLE IF NOT EXISTS %s (
        phone VARCHAR(32) NOT NULL PRIMARY KEY, handle VARCHAR(20) NOT NULL UNIQUE,
        created INT UNSIGNED NOT NULL
    )]] .. CHARSET):format(USERS))
    MySQL.query.await(([[CREATE TABLE IF NOT EXISTS %s (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, name VARCHAR(30) NOT NULL,
        code VARCHAR(8) NOT NULL UNIQUE, owner VARCHAR(32) NOT NULL, created INT UNSIGNED NOT NULL
    )]] .. CHARSET):format(ROOMS))
    MySQL.query.await(([[CREATE TABLE IF NOT EXISTS %s (
        room INT UNSIGNED NOT NULL, phone VARCHAR(32) NOT NULL, joined INT UNSIGNED NOT NULL,
        seen BIGINT UNSIGNED NOT NULL DEFAULT 0, PRIMARY KEY (room, phone), INDEX (phone)
    )]] .. CHARSET):format(MEMBERS))
    MySQL.query.await(([[CREATE TABLE IF NOT EXISTS %s (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, room INT UNSIGNED NOT NULL,
        sender VARCHAR(32) NOT NULL, handle VARCHAR(20) NOT NULL, kind VARCHAR(10) NOT NULL,
        body VARCHAR(2048) NOT NULL, created INT UNSIGNED NOT NULL, INDEX (room, id)
    )]] .. CHARSET):format(MESSAGES))
    -- Older installs made these tables with mixed collations ("Illegal mix of collations").
    local mixed = MySQL.query.await([[SELECT DISTINCT TABLE_NAME AS name FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN (?, ?, ?, ?)
        AND COLLATION_NAME IS NOT NULL AND COLLATION_NAME <> ?]], { USERS, ROOMS, MEMBERS, MESSAGES, COLLATION }) or {}
    for _, row in ipairs(mixed) do
        MySQL.query.await(('ALTER TABLE `%s` CONVERT TO' .. CHARSET):format(row.name))
    end
    ready:resolve(true)
end)

---@class ShadeMe
---@field phone string
---@field handle string

---@class ShadeRoom
---@field id integer
---@field name string
---@field code string
---@field owner string

---@param key? string
---@return table
local function fail(key)
    return { ok = false, error = key or 'shade.errors.failed' }
end

local toId = ToPositiveInt

---@param value any
---@return string?
local function toHandle(value)
    if type(value) ~= 'string' then return end
    local handle = value:gsub('^@', ''):lower()
    if #handle >= 3 and #handle <= 20 and handle:match('^[a-z0-9_.]+$') and not PhoneTextBlocked('shade', handle) then
        return handle
    end
end

---@return string
local function newCode()
    while true do
        local code = {}
        for i = 1, CODE_LENGTH do
            local n = math.random(1, #CODE_CHARS)
            code[i] = CODE_CHARS:sub(n, n)
        end
        local text = table.concat(code)
        if not MySQL.scalar.await(('SELECT 1 FROM %s WHERE code = ?'):format(ROOMS), { text }) then return text end
    end
end

--- The room, when `me` is in it.
---@param me ShadeMe
---@param value any
---@return ShadeRoom?
local function roomOf(me, value)
    local id = toId(value)
    if not id then return end
    return MySQL.single.await(([[SELECT r.id, r.name, r.code, r.owner FROM %s r
        JOIN %s m ON m.room = r.id AND m.phone = ? WHERE r.id = ?]]):format(ROOMS, MEMBERS), { me.phone, id })
end

---@param room integer
local function dropRoom(room)
    MySQL.query.await(('DELETE FROM %s WHERE room = ?'):format(MESSAGES), { room })
    MySQL.query.await(('DELETE FROM %s WHERE room = ?'):format(MEMBERS), { room })
    MySQL.query.await(('DELETE FROM %s WHERE id = ?'):format(ROOMS), { room })
end

--- Takes `phone` out of the room; an owner hands the room to the longest-standing member,
--- and a room nobody is left in is deleted.
---@param room ShadeRoom
---@param phone string
local function leave(room, phone)
    MySQL.query.await(('DELETE FROM %s WHERE room = ? AND phone = ?'):format(MEMBERS), { room.id, phone })
    if room.owner ~= phone then return end
    local heir = MySQL.scalar.await(('SELECT phone FROM %s WHERE room = ? ORDER BY joined, phone LIMIT 1')
        :format(MEMBERS), { room.id })
    if heir then
        MySQL.update.await(('UPDATE %s SET owner = ? WHERE id = ?'):format(ROOMS), { heir, room.id })
    else
        dropRoom(room.id)
    end
end

--- Saves a message and tells the room's other members.
---@param source integer
---@param me ShadeMe
---@param room ShadeRoom
---@param kind string
---@param body string
---@param preview string
---@return table
local function post(source, me, room, kind, body, preview)
    MySQL.insert.await(('INSERT INTO %s (room, sender, handle, kind, body, created) VALUES (?, ?, ?, ?, ?, ?)')
        :format(MESSAGES), { room.id, me.phone, me.handle, kind, body, os.time() })
    local phones = MySQL.query.await(('SELECT phone FROM %s WHERE room = ? AND phone <> ?'):format(MEMBERS),
        { room.id, me.phone }) or {}
    local text = ('@%s: %s'):format(me.handle, preview)
    for _, row in ipairs(phones) do SendPhoneNotification(row.phone, room.name, text, 'shade') end
    PhoneLog('shade', source, ('Message sent in %s'):format(room.name))
    return { ok = true }
end

local public, actions = {}, {}

function public.me(_, _, me)
    return { ok = true, handle = me and me.handle or false }
end

function public.register(source, phone, me, data)
    if me then return { ok = true, handle = me.handle } end
    local handle = toHandle(data.handle)
    if not handle then return fail('shade.errors.handle') end
    if MySQL.scalar.await(('SELECT 1 FROM %s WHERE handle = ?'):format(USERS), { handle }) then
        return fail('shade.errors.taken')
    end
    MySQL.insert.await(('INSERT INTO %s (phone, handle, created) VALUES (?, ?, ?)'):format(USERS),
        { phone, handle, os.time() })
    PhoneLog('shade', source, ('Handle @%s created'):format(handle))
    return { ok = true, handle = handle }
end

function actions.logout(source, me)
    local rooms = MySQL.query.await(([[SELECT r.id, r.name, r.code, r.owner FROM %s r
        JOIN %s m ON m.room = r.id WHERE m.phone = ?]]):format(ROOMS, MEMBERS), { me.phone }) or {}
    for _, room in ipairs(rooms) do leave(room, me.phone) end
    MySQL.query.await(('DELETE FROM %s WHERE phone = ?'):format(USERS), { me.phone })
    PhoneLog('shade', source, ('Handle @%s released'):format(me.handle))
    return { ok = true }
end

function actions.rooms(_, me)
    local rows = MySQL.query.await(([[SELECT r.id, r.name, r.owner, x.kind, x.body, x.handle,
            COALESCE(x.created, m.joined) AS time,
            (SELECT COUNT(*) FROM %s u WHERE u.room = r.id AND u.id > m.seen AND u.sender <> m.phone) AS unread
        FROM %s m JOIN %s r ON r.id = m.room
        LEFT JOIN %s x ON x.id = (SELECT MAX(id) FROM %s WHERE room = r.id)
        WHERE m.phone = ? ORDER BY time DESC LIMIT 100]]):format(MESSAGES, MEMBERS, ROOMS, MESSAGES, MESSAGES),
        { me.phone }) or {}
    for _, row in ipairs(rows) do
        row.owner = row.owner == me.phone
        if row.kind and row.kind ~= 'text' then row.body = '' end
    end
    return { ok = true, rooms = rows }
end

function actions.create(source, me, data)
    local name = PhoneText('shade', data.name, NAME_LIMIT)
    if not name then return fail('shade.errors.name') end
    local count = MySQL.scalar.await(('SELECT COUNT(*) FROM %s WHERE phone = ?'):format(MEMBERS), { me.phone })
    if (count or 0) >= options.MaxRooms then return fail('shade.errors.full') end
    local code = newCode()
    local id = MySQL.insert.await(('INSERT INTO %s (name, code, owner, created) VALUES (?, ?, ?, ?)'):format(ROOMS),
        { name, code, me.phone, os.time() })
    MySQL.insert.await(('INSERT INTO %s (room, phone, joined) VALUES (?, ?, ?)'):format(MEMBERS),
        { id, me.phone, os.time() })
    PhoneLog('shade', source, ('Room %s created'):format(name))
    return { ok = true, room = { id = id, name = name, owner = true } }
end

function actions.join(source, me, data)
    local code = type(data.code) == 'string' and data.code:upper():gsub('%s', '') or ''
    local room = #code == CODE_LENGTH and MySQL.single.await(('SELECT id, name FROM %s WHERE code = ?'):format(ROOMS),
        { code })
    if not room then return fail('shade.errors.code') end
    if MySQL.scalar.await(('SELECT 1 FROM %s WHERE room = ? AND phone = ?'):format(MEMBERS), { room.id, me.phone }) then
        return fail('shade.errors.joined')
    end
    local count = MySQL.scalar.await(('SELECT COUNT(*) FROM %s WHERE phone = ?'):format(MEMBERS), { me.phone })
    if (count or 0) >= options.MaxRooms then return fail('shade.errors.full') end
    MySQL.insert.await(('INSERT INTO %s (room, phone, joined) VALUES (?, ?, ?)'):format(MEMBERS),
        { room.id, me.phone, os.time() })
    PhoneLog('shade', source, ('Joined %s'):format(room.name))
    return { ok = true, room = { id = room.id, name = room.name, owner = false } }
end

function actions.messages(_, me, data)
    local room = roomOf(me, data.room)
    if not room then return fail('shade.errors.gone') end
    local rows = MySQL.query.await(([[SELECT id, sender, handle, kind, body, created FROM %s
        WHERE room = ? ORDER BY id DESC LIMIT ?]]):format(MESSAGES), { room.id, PAGE }) or {}
    for _, row in ipairs(rows) do
        row.mine = row.sender == me.phone
        row.sender = nil
    end
    if rows[1] then
        MySQL.update.await(('UPDATE %s SET seen = ? WHERE room = ? AND phone = ?'):format(MEMBERS),
            { rows[1].id, room.id, me.phone })
    end
    return { ok = true, messages = rows, room = { id = room.id, name = room.name, code = room.code,
        owner = room.owner == me.phone } }
end

function actions.send(source, me, data)
    local room = roomOf(me, data.room)
    if not room then return fail('shade.errors.gone') end
    local url, kind = PhoneAttachment(source, data, true)
    if url then return post(source, me, room, kind == 'video' and 'video' or 'image', url, '📷') end
    if data.photoId or data.gif then return fail('shade.errors.photo') end
    local body = PhoneText('shade', data.body, options.MessageLimit)
    if not body then return fail('shade.errors.text') end
    return post(source, me, room, 'text', body, body)
end

function actions.location(source, me, data)
    local room = roomOf(me, data.room)
    local x, y, z = tonumber(data.x), tonumber(data.y), tonumber(data.z)
    if not room or not x or not y then return fail() end
    local where = json.encode({
        x = x, y = y, z = z,
        street = ToOptionalString(data.street, 80),
        area = ToOptionalString(data.area, 80),
    })
    return post(source, me, room, 'location', where, '📍')
end

function actions.members(_, me, data)
    local room = roomOf(me, data.room)
    if not room then return fail('shade.errors.gone') end
    local rows = MySQL.query.await(([[SELECT u.handle, m.phone = ? AS mine, m.phone = ? AS admin FROM %s m
        JOIN %s u ON u.phone = m.phone WHERE m.room = ? ORDER BY admin DESC, m.joined]]):format(MEMBERS, USERS),
        { me.phone, room.owner, room.id }) or {}
    for _, row in ipairs(rows) do
        row.mine, row.admin = row.mine == 1 or row.mine == true, row.admin == 1 or row.admin == true
    end
    return { ok = true, members = rows }
end

function actions.rename(source, me, data)
    local room = roomOf(me, data.room)
    if not room or room.owner ~= me.phone then return fail('shade.errors.owner') end
    local name = PhoneText('shade', data.name, NAME_LIMIT)
    if not name then return fail('shade.errors.name') end
    MySQL.update.await(('UPDATE %s SET name = ? WHERE id = ?'):format(ROOMS), { name, room.id })
    PhoneLog('shade', source, ('Room %s renamed to %s'):format(room.name, name))
    return { ok = true }
end

function actions.kick(source, me, data)
    local room = roomOf(me, data.room)
    if not room or room.owner ~= me.phone then return fail('shade.errors.owner') end
    local handle = toHandle(data.handle)
    local phone = handle and MySQL.scalar.await(('SELECT phone FROM %s WHERE handle = ?'):format(USERS), { handle })
    if not phone or phone == me.phone then return fail() end
    MySQL.query.await(('DELETE FROM %s WHERE room = ? AND phone = ?'):format(MEMBERS), { room.id, phone })
    PhoneLog('shade', source, ('Removed @%s from %s'):format(handle, room.name))
    return { ok = true }
end

function actions.leave(source, me, data)
    local room = roomOf(me, data.room)
    if not room then return fail('shade.errors.gone') end
    leave(room, me.phone)
    PhoneLog('shade', source, ('Left %s'):format(room.name))
    return { ok = true }
end

function actions.delete(source, me, data)
    local room = roomOf(me, data.room)
    if not room or room.owner ~= me.phone then return fail('shade.errors.owner') end
    dropRoom(room.id)
    PhoneLog('shade', source, ('Room %s deleted'):format(room.name))
    return { ok = true }
end

-- Writes wait a moment between calls; reads do not.
local THROTTLE = {
    register = 2000, logout = 2000, create = 3000, join = 1500, send = 500, location = 2000,
    rename = 1500, kick = 500, leave = 1000, delete = 2000,
}

---@param source integer
---@param data table
---@return table
lib.callback.register('SY_SmartPhone:server:shade:request', function(source, data)
    data = type(data) == 'table' and data or {}
    local name = data.action
    if type(name) ~= 'string' or (not actions[name] and not public[name]) then return fail() end
    local wait = THROTTLE[name]
    if wait and TooSoon(source, 'shade:' .. name, wait) then return fail('shade.errors.slow') end
    local phone = GetOwnPhoneKey(source)
    if not phone then return fail() end
    Citizen.Await(ready)
    local handle = MySQL.scalar.await(('SELECT handle FROM %s WHERE phone = ?'):format(USERS), { phone })
    ---@type ShadeMe?
    local me = handle and { phone = phone, handle = handle } or nil
    if public[name] then return public[name](source, phone, me, data) end
    if not me then return fail('shade.errors.signedOut') end
    return actions[name](source, me, data)
end)
