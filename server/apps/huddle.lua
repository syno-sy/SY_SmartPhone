-- Huddle: community servers with text channels, roles, replies, pins and reactions. An account is a
-- username with a password; the phones signed in to it get its mentions and replies. Other players
-- only ever see account ids, usernames and display names, never a phone number.
local ACCOUNTS, SESSIONS, SERVERS = 'sy_phone_huddle_accounts', 'sy_phone_huddle_sessions', 'sy_phone_huddle_servers'
local MEMBERS, ROLES, CHANNELS = 'sy_phone_huddle_members', 'sy_phone_huddle_roles', 'sy_phone_huddle_channels'
local MESSAGES, REACTIONS, READS = 'sy_phone_huddle_messages', 'sy_phone_huddle_reactions', 'sy_phone_huddle_reads'
local options = Config.Huddle
local NAME_LIMIT, SERVER_LIMIT, CHANNEL_LIMIT, ROLE_LIMIT, PAGE, CODE_LENGTH = 30, 40, 24, 20, 50, 6
local CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
local EMOJIS = { ['👍'] = true, ['❤️'] = true, ['😂'] = true, ['🔥'] = true, ['👀'] = true, ['✅'] = true }
local ready = promise.new()
local selected = {}

MySQL.ready(function()
    local queries = {
        [[CREATE TABLE IF NOT EXISTS %s (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, username VARCHAR(20) NOT NULL UNIQUE,
            name VARCHAR(30) NOT NULL, avatar VARCHAR(2048), password_hash VARCHAR(255) NOT NULL,
            created INT UNSIGNED NOT NULL
        ) CHARACTER SET utf8mb4]],
        [[CREATE TABLE IF NOT EXISTS %s (
            phone VARCHAR(32) NOT NULL PRIMARY KEY, account INT UNSIGNED NOT NULL, INDEX (account)
        )]],
        [[CREATE TABLE IF NOT EXISTS %s (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, name VARCHAR(40) NOT NULL, badge VARCHAR(8),
            color VARCHAR(7) NOT NULL, icon VARCHAR(2048), code VARCHAR(8) NOT NULL UNIQUE,
            owner INT UNSIGNED NOT NULL, created INT UNSIGNED NOT NULL
        ) CHARACTER SET utf8mb4]],
        [[CREATE TABLE IF NOT EXISTS %s (
            server INT UNSIGNED NOT NULL, account INT UNSIGNED NOT NULL, role INT UNSIGNED,
            joined INT UNSIGNED NOT NULL, PRIMARY KEY (server, account), INDEX (account)
        )]],
        [[CREATE TABLE IF NOT EXISTS %s (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, server INT UNSIGNED NOT NULL, name VARCHAR(20) NOT NULL,
            color VARCHAR(7) NOT NULL, manage TINYINT(1) NOT NULL DEFAULT 0,
            moderate TINYINT(1) NOT NULL DEFAULT 0, INDEX (server)
        ) CHARACTER SET utf8mb4]],
        [[CREATE TABLE IF NOT EXISTS %s (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, server INT UNSIGNED NOT NULL, name VARCHAR(24) NOT NULL,
            INDEX (server)
        ) CHARACTER SET utf8mb4]],
        [[CREATE TABLE IF NOT EXISTS %s (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, channel INT UNSIGNED NOT NULL,
            sender INT UNSIGNED NOT NULL, kind VARCHAR(8) NOT NULL, body VARCHAR(2048) NOT NULL,
            reply_to BIGINT UNSIGNED, pinned TINYINT(1) NOT NULL DEFAULT 0, created INT UNSIGNED NOT NULL,
            INDEX (channel, id)
        ) CHARACTER SET utf8mb4]],
        [[CREATE TABLE IF NOT EXISTS %s (
            message BIGINT UNSIGNED NOT NULL, account INT UNSIGNED NOT NULL, emoji VARCHAR(16) NOT NULL,
            PRIMARY KEY (message, account, emoji)
        ) CHARACTER SET utf8mb4]],
        [[CREATE TABLE IF NOT EXISTS %s (
            account INT UNSIGNED NOT NULL, channel INT UNSIGNED NOT NULL, seen BIGINT UNSIGNED NOT NULL,
            PRIMARY KEY (account, channel)
        )]],
    }
    local names = { ACCOUNTS, SESSIONS, SERVERS, MEMBERS, ROLES, CHANNELS, MESSAGES, REACTIONS, READS }
    for i, query in ipairs(queries) do MySQL.query.await(query:format(names[i])) end
    ready:resolve(true)
end)

---@class HuddleSession
---@field phone string
---@field id integer

---@class HuddleServer
---@field id integer
---@field name string
---@field owner integer
---@field code string

---@class HuddleRights
---@field owner boolean
---@field manage boolean server settings, channels, roles
---@field moderate boolean pins, deleting others' messages, removing members

---@param key? string
---@return table
local function fail(key)
    return { ok = false, error = key or 'huddle.errors.failed' }
end

local toId = ToPositiveInt

---@param value any
---@return string?
local function toUsername(value)
    if type(value) ~= 'string' then return end
    local name = value:gsub('^@', ''):lower()
    if #name >= 3 and #name <= 20 and name:match('^[a-z0-9_.]+$') and not PhoneTextBlocked('huddle', name) then
        return name
    end
end

---@param value any
---@return string?
local function toPassword(value)
    if type(value) == 'string' and #value <= 72 and not value:find('%z') and (utf8.len(value) or 0) >= 8 then
        return value
    end
end

---@param value any
---@return string?
local function toColor(value)
    return type(value) == 'string' and value:match('^#%x%x%x%x%x%x$') and value:lower() or nil
end

--- A short badge for a server with no icon: up to two characters (an emoji counts as one).
---@param value any
---@return string?
local function toBadge(value)
    if type(value) ~= 'string' or #value > 8 then return end
    local text = ToCleanString(value)
    if text and (utf8.len(text) or 3) <= 2 and not PhoneTextBlocked('huddle', text) then return text end
end

---@param value any
---@return boolean
local function toFlag(value)
    return value == true or value == 1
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
        if not MySQL.scalar.await(('SELECT 1 FROM %s WHERE code = ?'):format(SERVERS), { text }) then return text end
    end
end

--- The account this phone is signed in to, from memory or the saved session.
---@param source integer
---@return HuddleSession?
local function sessionOf(source)
    local phone = GetOwnPhoneKey(source)
    local cached = selected[source]
    if cached and cached.phone == phone then return cached end
    selected[source] = nil
    if not phone then return end
    Citizen.Await(ready)
    local id = MySQL.scalar.await(('SELECT account FROM %s WHERE phone = ?'):format(SESSIONS), { phone })
    if not id then return end
    selected[source] = { phone = phone, id = id }
    return selected[source]
end

---@param source integer
---@param phone string
---@param id integer
local function activate(source, phone, id)
    MySQL.insert.await(('INSERT INTO %s (phone, account) VALUES (?, ?) ON DUPLICATE KEY UPDATE account = ?')
        :format(SESSIONS), { phone, id, id })
    selected[source] = { phone = phone, id = id }
end

---@param id integer
---@return table?
local function account(id)
    return MySQL.single.await(('SELECT id, username, name, avatar FROM %s WHERE id = ?'):format(ACCOUNTS), { id })
end

--- The server, when `me` is a member, with what `me` may do in it.
---@param me integer
---@param value any
---@return HuddleServer?, HuddleRights?
local function serverOf(me, value)
    local id = toId(value)
    if not id then return end
    local row = MySQL.single.await(([[SELECT s.id, s.name, s.owner, s.code, r.manage, r.moderate FROM %s s
        JOIN %s m ON m.server = s.id AND m.account = ? LEFT JOIN %s r ON r.id = m.role WHERE s.id = ?]])
        :format(SERVERS, MEMBERS, ROLES), { me, id })
    if not row then return end
    local owner = row.owner == me
    local manage = owner or toFlag(row.manage)
    return { id = row.id, name = row.name, owner = row.owner, code = row.code },
        { owner = owner, manage = manage, moderate = manage or toFlag(row.moderate) }
end

--- The channel and its server, when `me` is a member of that server.
---@param me integer
---@param value any
---@return table?, HuddleServer?, HuddleRights?
local function channelOf(me, value)
    local id = toId(value)
    local row = id and MySQL.single.await(('SELECT id, server, name FROM %s WHERE id = ?'):format(CHANNELS), { id })
    if not row then return end
    local server, rights = serverOf(me, row.server)
    if not server then return end
    return row, server, rights
end

--- The message and its channel's server, when `me` can read it.
---@param me integer
---@param value any
---@return table?, HuddleServer?, HuddleRights?
local function messageOf(me, value)
    local id = toId(value)
    local row = id and MySQL.single.await(('SELECT id, channel, sender, pinned FROM %s WHERE id = ?'):format(MESSAGES), { id })
    if not row then return end
    local _, server, rights = channelOf(me, row.channel)
    if not server then return end
    return row, server, rights
end

---@param server integer
local function dropServer(server)
    local inChannels = ('SELECT id FROM %s WHERE server = ?'):format(CHANNELS)
    MySQL.query.await(([[DELETE x FROM %s x JOIN %s m ON m.id = x.message JOIN %s c ON c.id = m.channel
        WHERE c.server = ?]]):format(REACTIONS, MESSAGES, CHANNELS), { server })
    MySQL.query.await(('DELETE FROM %s WHERE channel IN (%s)'):format(MESSAGES, inChannels), { server })
    MySQL.query.await(('DELETE FROM %s WHERE channel IN (%s)'):format(READS, inChannels), { server })
    for _, tbl in ipairs({ CHANNELS, ROLES, MEMBERS }) do
        MySQL.query.await(('DELETE FROM %s WHERE server = ?'):format(tbl), { server })
    end
    MySQL.query.await(('DELETE FROM %s WHERE id = ?'):format(SERVERS), { server })
end

--- Takes `id` out of the server; an owner hands it to the longest-standing member, and a server
--- nobody is left in is deleted.
---@param server HuddleServer
---@param id integer
local function leave(server, id)
    MySQL.query.await(('DELETE FROM %s WHERE server = ? AND account = ?'):format(MEMBERS), { server.id, id })
    if server.owner ~= id then return end
    local heir = MySQL.scalar.await(('SELECT account FROM %s WHERE server = ? ORDER BY joined, account LIMIT 1')
        :format(MEMBERS), { server.id })
    if heir then
        MySQL.update.await(('UPDATE %s SET owner = ? WHERE id = ?'):format(SERVERS), { heir, server.id })
    else
        dropServer(server.id)
    end
end

--- Sends a notification to every phone signed in to these accounts.
---@param accounts integer[]
---@param title string
---@param text string
local function notify(accounts, title, text)
    if #accounts == 0 then return end
    local phones = MySQL.query.await(('SELECT phone FROM %s WHERE account IN (%s)')
        :format(SESSIONS, ('?, '):rep(#accounts):sub(1, -3)), accounts) or {}
    for _, row in ipairs(phones) do SendPhoneNotification(row.phone, title, text, 'huddle') end
end

---@param me integer
---@param id any
---@return table
local function serverInfo(me, id)
    local server, rights = serverOf(me, id)
    if not server or not rights then return fail('huddle.errors.gone') end
    local row = MySQL.single.await(('SELECT id, name, badge, color, icon FROM %s WHERE id = ?'):format(SERVERS), { id })
    row.code = server.code
    row.rights = rights
    row.channels = MySQL.query.await(([[SELECT c.id, c.name,
            (SELECT COUNT(*) FROM %s x JOIN %s m ON m.server = c.server AND m.account = ?
                LEFT JOIN %s r ON r.channel = c.id AND r.account = ?
                WHERE x.channel = c.id AND x.sender <> ? AND x.created >= m.joined AND x.id > COALESCE(r.seen, 0))
            AS unread
        FROM %s c WHERE c.server = ? ORDER BY c.id]]):format(MESSAGES, MEMBERS, READS, CHANNELS),
        { me, me, me, id }) or {}
    row.roles = MySQL.query.await(('SELECT id, name, color, manage, moderate FROM %s WHERE server = ? ORDER BY id')
        :format(ROLES), { id }) or {}
    for _, role in ipairs(row.roles) do role.manage, role.moderate = toFlag(role.manage), toFlag(role.moderate) end
    return { ok = true, server = row }
end

local public, actions = {}, {}

-- Account ----------------------------------------------------------------------------------

function public.session(_, _, _, session)
    local me = session and account(session.id)
    return { ok = true, me = me or false }
end

function public.signUp(source, phone, data)
    local username, password = toUsername(data.username), toPassword(data.password)
    if not username then return fail('huddle.errors.username') end
    if not password then return fail('huddle.errors.password') end
    local name = (data.name == nil or data.name == '') and username or PhoneText('huddle', data.name, NAME_LIMIT)
    if not name then return fail('huddle.errors.name') end
    local hash = GetPasswordHash(password)
    if not hash or hash == '' then return fail() end
    local ok, id = pcall(MySQL.insert.await, ('INSERT INTO %s (username, name, password_hash, created) VALUES (?, ?, ?, ?)')
        :format(ACCOUNTS), { username, name, hash, os.time() })
    if not ok or not id then return fail('huddle.errors.taken') end
    activate(source, phone, id)
    PhoneLog('huddle', source, ('Account @%s created'):format(username))
    return { ok = true, me = account(id) }
end

function public.signIn(source, phone, data)
    local username, password = toUsername(data.username), toPassword(data.password)
    local row = username and password and MySQL.single.await(('SELECT id, password_hash FROM %s WHERE username = ?')
        :format(ACCOUNTS), { username })
    if not row or not VerifyPasswordHash(password, row.password_hash) then return fail('huddle.errors.login') end
    activate(source, phone, row.id)
    PhoneLog('huddle', source, ('Signed in as @%s'):format(username))
    return { ok = true, me = account(row.id) }
end

function actions.logout(source, me)
    local phone = GetOwnPhoneKey(source)
    MySQL.query.await(('DELETE FROM %s WHERE phone = ? AND account = ?'):format(SESSIONS), { phone, me })
    selected[source] = nil
    return { ok = true }
end

function actions.profile(source, me, data)
    local name = PhoneText('huddle', data.name, NAME_LIMIT)
    if not name then return fail('huddle.errors.name') end
    local avatar = data.photoId and PhoneCapture(source, data.photoId)
    if data.photoId and not avatar then return fail('huddle.errors.photo') end
    MySQL.update.await(([[UPDATE %s SET name = ?, avatar = COALESCE(NULLIF(?, ''), avatar) WHERE id = ?]]):format(ACCOUNTS),
        { name, avatar or '', me })
    return { ok = true, me = account(me) }
end

-- Servers ----------------------------------------------------------------------------------

function actions.servers(_, me)
    local rows = MySQL.query.await(([[SELECT s.id, s.name, s.badge, s.color, s.icon,
            (SELECT COUNT(*) FROM %s x JOIN %s c ON c.id = x.channel LEFT JOIN %s r ON r.channel = c.id AND r.account = ?
                WHERE c.server = s.id AND x.sender <> ? AND x.created >= m.joined AND x.id > COALESCE(r.seen, 0))
            AS unread
        FROM %s m JOIN %s s ON s.id = m.server WHERE m.account = ? ORDER BY m.joined]])
        :format(MESSAGES, CHANNELS, READS, MEMBERS, SERVERS), { me, me, me }) or {}
    return { ok = true, servers = rows }
end

---@param me integer
---@return boolean
local function roomForServer(me)
    return (MySQL.scalar.await(('SELECT COUNT(*) FROM %s WHERE account = ?'):format(MEMBERS), { me }) or 0)
        < options.MaxServers
end

function actions.create(source, me, data)
    local name = PhoneText('huddle', data.name, SERVER_LIMIT)
    if not name then return fail('huddle.errors.serverName') end
    if not roomForServer(me) then return fail('huddle.errors.full') end
    local icon = data.photoId and PhoneCapture(source, data.photoId)
    local id = MySQL.insert.await(([[INSERT INTO %s (name, badge, color, icon, code, owner, created)
        VALUES (?, NULLIF(?, ''), ?, NULLIF(?, ''), ?, ?, ?)]])
        :format(SERVERS), { name, toBadge(data.badge) or '', toColor(data.color) or '#f5a524', icon or '', newCode(), me, os.time() })
    MySQL.insert.await(('INSERT INTO %s (server, account, joined) VALUES (?, ?, ?)'):format(MEMBERS), { id, me, os.time() })
    MySQL.insert.await(('INSERT INTO %s (server, name) VALUES (?, ?)'):format(CHANNELS), { id, 'general' })
    PhoneLog('huddle', source, ('Server %s created'):format(name))
    return { ok = true, id = id }
end

function actions.join(source, me, data)
    local code = type(data.code) == 'string' and data.code:upper():gsub('%s', '') or ''
    local row = #code == CODE_LENGTH and MySQL.single.await(('SELECT id, name FROM %s WHERE code = ?'):format(SERVERS),
        { code })
    if not row then return fail('huddle.errors.code') end
    if MySQL.scalar.await(('SELECT 1 FROM %s WHERE server = ? AND account = ?'):format(MEMBERS), { row.id, me }) then
        return fail('huddle.errors.joined')
    end
    if not roomForServer(me) then return fail('huddle.errors.full') end
    MySQL.insert.await(('INSERT INTO %s (server, account, joined) VALUES (?, ?, ?)'):format(MEMBERS),
        { row.id, me, os.time() })
    PhoneLog('huddle', source, ('Joined %s'):format(row.name))
    return { ok = true, id = row.id }
end

function actions.server(_, me, data)
    return serverInfo(me, data.server)
end

function actions.saveServer(source, me, data)
    local server, rights = serverOf(me, data.server)
    if not server or not rights or not rights.manage then return fail('huddle.errors.denied') end
    local name = PhoneText('huddle', data.name, SERVER_LIMIT)
    if not name then return fail('huddle.errors.serverName') end
    local icon = data.photoId and PhoneCapture(source, data.photoId)
    MySQL.update.await(([[UPDATE %s SET name = ?, badge = NULLIF(?, ''), color = COALESCE(NULLIF(?, ''), color),
        icon = CASE WHEN ? THEN NULL ELSE COALESCE(NULLIF(?, ''), icon) END WHERE id = ?]]):format(SERVERS),
        { name, toBadge(data.badge) or '', toColor(data.color) or '', data.removeIcon == true, icon or '', server.id })
    return serverInfo(me, server.id)
end

function actions.newCode(_, me, data)
    local server, rights = serverOf(me, data.server)
    if not server or not rights or not rights.manage then return fail('huddle.errors.denied') end
    MySQL.update.await(('UPDATE %s SET code = ? WHERE id = ?'):format(SERVERS), { newCode(), server.id })
    return serverInfo(me, server.id)
end

function actions.leave(source, me, data)
    local server = serverOf(me, data.server)
    if not server then return fail('huddle.errors.gone') end
    leave(server, me)
    PhoneLog('huddle', source, ('Left %s'):format(server.name))
    return { ok = true }
end

function actions.deleteServer(source, me, data)
    local server, rights = serverOf(me, data.server)
    if not server or not rights or not rights.owner then return fail('huddle.errors.denied') end
    dropServer(server.id)
    PhoneLog('huddle', source, ('Server %s deleted'):format(server.name))
    return { ok = true }
end

-- Channels ---------------------------------------------------------------------------------

---@param value any
---@return string?
local function toChannel(value)
    local name = PhoneText('huddle', value, CHANNEL_LIMIT)
    name = name and name:lower():gsub('%s+', '-'):gsub('[^%w%-_]', '')
    if name and #name >= 1 then return name end
end

function actions.addChannel(_, me, data)
    local server, rights = serverOf(me, data.server)
    if not server or not rights or not rights.manage then return fail('huddle.errors.denied') end
    local name = toChannel(data.name)
    if not name then return fail('huddle.errors.channelName') end
    local count = MySQL.scalar.await(('SELECT COUNT(*) FROM %s WHERE server = ?'):format(CHANNELS), { server.id })
    if (count or 0) >= options.MaxChannels then return fail('huddle.errors.channels') end
    MySQL.insert.await(('INSERT INTO %s (server, name) VALUES (?, ?)'):format(CHANNELS), { server.id, name })
    return serverInfo(me, server.id)
end

function actions.renameChannel(_, me, data)
    local channel, server, rights = channelOf(me, data.channel)
    if not channel or not server or not rights or not rights.manage then return fail('huddle.errors.denied') end
    local name = toChannel(data.name)
    if not name then return fail('huddle.errors.channelName') end
    MySQL.update.await(('UPDATE %s SET name = ? WHERE id = ?'):format(CHANNELS), { name, channel.id })
    return serverInfo(me, server.id)
end

function actions.deleteChannel(_, me, data)
    local channel, server, rights = channelOf(me, data.channel)
    if not channel or not server or not rights or not rights.manage then return fail('huddle.errors.denied') end
    if MySQL.scalar.await(('SELECT COUNT(*) FROM %s WHERE server = ?'):format(CHANNELS), { server.id }) <= 1 then
        return fail('huddle.errors.lastChannel')
    end
    MySQL.query.await(([[DELETE x FROM %s x JOIN %s m ON m.id = x.message WHERE m.channel = ?]])
        :format(REACTIONS, MESSAGES), { channel.id })
    MySQL.query.await(('DELETE FROM %s WHERE channel = ?'):format(MESSAGES), { channel.id })
    MySQL.query.await(('DELETE FROM %s WHERE channel = ?'):format(READS), { channel.id })
    MySQL.query.await(('DELETE FROM %s WHERE id = ?'):format(CHANNELS), { channel.id })
    return serverInfo(me, server.id)
end

-- Members and roles ------------------------------------------------------------------------

function actions.members(_, me, data)
    local server = serverOf(me, data.server)
    if not server then return fail('huddle.errors.gone') end
    local rows = MySQL.query.await(([[SELECT a.id, a.username, a.name, a.avatar, m.role, r.name AS role_name,
            r.color AS role_color, r.manage
        FROM %s m JOIN %s a ON a.id = m.account LEFT JOIN %s r ON r.id = m.role
        WHERE m.server = ? ORDER BY (a.id = ?) DESC, r.manage DESC, r.id IS NULL, m.joined]])
        :format(MEMBERS, ACCOUNTS, ROLES), { server.id, server.owner }) or {}
    for _, row in ipairs(rows) do
        row.owner = row.id == server.owner
        row.mine = row.id == me
        row.manage = toFlag(row.manage)
    end
    return { ok = true, members = rows }
end

--- True when `rights` may act on `target` (not the owner, and only the owner acts on a manager).
---@param server HuddleServer
---@param rights HuddleRights
---@param target integer
---@return table? member
local function outranks(server, rights, target)
    if target == server.owner then return end
    local row = MySQL.single.await(([[SELECT m.account, r.manage FROM %s m LEFT JOIN %s r ON r.id = m.role
        WHERE m.server = ? AND m.account = ?]]):format(MEMBERS, ROLES), { server.id, target })
    if not row or (toFlag(row.manage) and not rights.owner) then return end
    return row
end

function actions.kick(source, me, data)
    local server, rights = serverOf(me, data.server)
    local target = toId(data.account)
    if not server or not rights or not rights.moderate or not target or target == me then
        return fail('huddle.errors.denied')
    end
    if not outranks(server, rights, target) then return fail('huddle.errors.denied') end
    MySQL.query.await(('DELETE FROM %s WHERE server = ? AND account = ?'):format(MEMBERS), { server.id, target })
    PhoneLog('huddle', source, ('Removed account %d from %s'):format(target, server.name))
    return actions.members(source, me, data)
end

function actions.assign(source, me, data)
    local server, rights = serverOf(me, data.server)
    local target = toId(data.account)
    if not server or not rights or not rights.manage or not target then return fail('huddle.errors.denied') end
    if target ~= me and not outranks(server, rights, target) then return fail('huddle.errors.denied') end
    local role = toId(data.role)
    if role then
        local row = MySQL.single.await(('SELECT manage FROM %s WHERE id = ? AND server = ?'):format(ROLES),
            { role, server.id })
        -- Only the owner hands out the Manage permission.
        if not row or (toFlag(row.manage) and not rights.owner) then return fail('huddle.errors.denied') end
    end
    MySQL.update.await(('UPDATE %s SET role = ? WHERE server = ? AND account = ?'):format(MEMBERS),
        { role, server.id, target })
    return actions.members(source, me, data)
end

function actions.saveRole(_, me, data)
    local server, rights = serverOf(me, data.server)
    if not server or not rights or not rights.manage then return fail('huddle.errors.denied') end
    local name, color = PhoneText('huddle', data.name, ROLE_LIMIT), toColor(data.color)
    if not name or not color then return fail('huddle.errors.roleName') end
    local manage = data.manage == true
    if manage and not rights.owner then return fail('huddle.errors.denied') end
    local id = toId(data.role)
    if id then
        local row = MySQL.single.await(('SELECT manage FROM %s WHERE id = ? AND server = ?'):format(ROLES), { id, server.id })
        if not row or (toFlag(row.manage) and not rights.owner) then return fail('huddle.errors.denied') end
        MySQL.update.await(('UPDATE %s SET name = ?, color = ?, manage = ?, moderate = ? WHERE id = ?'):format(ROLES),
            { name, color, manage, data.moderate == true, id })
    else
        local count = MySQL.scalar.await(('SELECT COUNT(*) FROM %s WHERE server = ?'):format(ROLES), { server.id })
        if (count or 0) >= options.MaxRoles then return fail('huddle.errors.roles') end
        MySQL.insert.await(('INSERT INTO %s (server, name, color, manage, moderate) VALUES (?, ?, ?, ?, ?)')
            :format(ROLES), { server.id, name, color, manage, data.moderate == true })
    end
    return serverInfo(me, server.id)
end

function actions.deleteRole(_, me, data)
    local server, rights = serverOf(me, data.server)
    local id = toId(data.role)
    if not server or not rights or not rights.manage or not id then return fail('huddle.errors.denied') end
    local row = MySQL.single.await(('SELECT manage FROM %s WHERE id = ? AND server = ?'):format(ROLES), { id, server.id })
    if not row or (toFlag(row.manage) and not rights.owner) then return fail('huddle.errors.denied') end
    MySQL.update.await(('UPDATE %s SET role = NULL WHERE server = ? AND role = ?'):format(MEMBERS), { server.id, id })
    MySQL.query.await(('DELETE FROM %s WHERE id = ?'):format(ROLES), { id })
    return serverInfo(me, server.id)
end

-- Messages ---------------------------------------------------------------------------------

function actions.messages(_, me, data)
    local channel = channelOf(me, data.channel)
    if not channel then return fail('huddle.errors.gone') end
    local before = toId(data.before)
    local pinned = data.pinned == true
    local rows = MySQL.query.await(([[SELECT x.id, x.sender, x.kind, x.body, x.reply_to, x.pinned, x.created,
            a.username, a.name, a.avatar, r.color AS role_color,
            p.body AS reply_body, p.kind AS reply_kind, pa.name AS reply_name
        FROM %s x JOIN %s a ON a.id = x.sender
        LEFT JOIN %s m ON m.server = ? AND m.account = x.sender LEFT JOIN %s r ON r.id = m.role
        LEFT JOIN %s p ON p.id = x.reply_to LEFT JOIN %s pa ON pa.id = p.sender
        WHERE x.channel = ? AND (? = 0 OR x.id < ?) AND (? = 0 OR x.pinned = 1)
        ORDER BY x.id DESC LIMIT ?]]):format(MESSAGES, ACCOUNTS, MEMBERS, ROLES, MESSAGES, ACCOUNTS),
        { channel.server, channel.id, before or 0, before or 0, pinned and 1 or 0, PAGE + 1 }) or {}
    local more = #rows > PAGE
    if more then rows[#rows] = nil end
    local ids = {}
    for _, row in ipairs(rows) do
        ids[#ids + 1] = row.id
        row.mine = row.sender == me
        row.pinned = toFlag(row.pinned)
        row.reactions = {}
        if row.reply_kind and row.reply_kind ~= 'text' then row.reply_body = '' end
        row.reply_kind = nil
    end
    if #ids > 0 then
        local counts = MySQL.query.await(([[SELECT message, emoji, COUNT(*) AS count, MAX(account = ?) AS mine
            FROM %s WHERE message IN (%s) GROUP BY message, emoji]]):format(REACTIONS, ('?, '):rep(#ids):sub(1, -3)),
            { me, table.unpack(ids) }) or {}
        local byId = {}
        for _, row in ipairs(rows) do byId[row.id] = row end
        for _, c in ipairs(counts) do
            local list = byId[c.message].reactions
            list[#list + 1] = { emoji = c.emoji, count = c.count, mine = toFlag(c.mine) }
        end
        if not before and not pinned then
            MySQL.insert.await(('INSERT INTO %s (account, channel, seen) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE seen = GREATEST(seen, ?)')
                :format(READS), { me, channel.id, ids[1], ids[1] })
        end
    end
    return { ok = true, messages = rows, more = more }
end

function actions.send(source, me, data)
    local channel, server = channelOf(me, data.channel)
    if not channel or not server then return fail('huddle.errors.gone') end
    local reply = toId(data.replyTo)
    local parent = reply and MySQL.single.await(('SELECT id, sender FROM %s WHERE id = ? AND channel = ?'):format(MESSAGES),
        { reply, channel.id })
    local url, kind = PhoneAttachment(source, data, true)
    local body, preview
    if url then
        kind, body, preview = kind == 'video' and 'video' or 'image', url, '📷'
    elseif data.photoId or data.gif then
        return fail('huddle.errors.photo')
    else
        body = PhoneText('huddle', data.body, options.MessageLimit)
        if not body then return fail('huddle.errors.text') end
        kind, preview = 'text', body
    end
    MySQL.insert.await(('INSERT INTO %s (channel, sender, kind, body, reply_to, created) VALUES (?, ?, ?, ?, NULLIF(?, 0), ?)')
        :format(MESSAGES), { channel.id, me, kind, body, parent and parent.id or 0, os.time() })

    -- Replies and @mentions notify the people they are for, if they are still members.
    local sender = account(me) or {}
    local wanted, seen = {}, {}
    if parent and parent.sender ~= me then wanted[#wanted + 1], seen[parent.sender] = parent.sender, true end
    if kind == 'text' then
        for name in body:gmatch('@([%w_%.]+)') do
            local id = MySQL.scalar.await(([[SELECT a.id FROM %s a JOIN %s m ON m.account = a.id AND m.server = ?
                WHERE a.username = ?]]):format(ACCOUNTS, MEMBERS), { server.id, name:lower() })
            if id and id ~= me and not seen[id] then wanted[#wanted + 1], seen[id] = id, true end
            if #wanted >= 10 then break end
        end
    end
    notify(wanted, ('%s · #%s'):format(server.name, channel.name), ('%s: %s'):format(sender.name or '', preview))
    return { ok = true }
end

function actions.react(_, me, data)
    local message = messageOf(me, data.message)
    if not message then return fail('huddle.errors.gone') end
    local emoji = data.emoji
    if type(emoji) ~= 'string' or not EMOJIS[emoji] then return fail() end
    local removed = MySQL.update.await(('DELETE FROM %s WHERE message = ? AND account = ? AND emoji = ?'):format(REACTIONS),
        { message.id, me, emoji })
    if removed == 0 then
        MySQL.insert.await(('INSERT IGNORE INTO %s (message, account, emoji) VALUES (?, ?, ?)'):format(REACTIONS),
            { message.id, me, emoji })
    end
    return { ok = true }
end

function actions.pin(_, me, data)
    local message, _, rights = messageOf(me, data.message)
    if not message or not rights or not rights.moderate then return fail('huddle.errors.denied') end
    MySQL.update.await(('UPDATE %s SET pinned = ? WHERE id = ?'):format(MESSAGES), { not toFlag(message.pinned), message.id })
    return { ok = true }
end

function actions.deleteMessage(source, me, data)
    local message, server, rights = messageOf(me, data.message)
    if not message or not server or not rights then return fail('huddle.errors.gone') end
    if message.sender ~= me and not rights.moderate then return fail('huddle.errors.denied') end
    MySQL.query.await(('DELETE FROM %s WHERE message = ?'):format(REACTIONS), { message.id })
    MySQL.query.await(('DELETE FROM %s WHERE id = ?'):format(MESSAGES), { message.id })
    if message.sender ~= me then PhoneLog('huddle', source, ('Deleted a message in %s'):format(server.name)) end
    return { ok = true }
end

-- Writes wait a moment between calls; reads do not.
local THROTTLE = {
    signUp = 3000, signIn = 1500, logout = 500, profile = 1500, create = 3000, join = 1500, saveServer = 1000,
    newCode = 2000, leave = 1000, deleteServer = 2000, addChannel = 800, renameChannel = 800, deleteChannel = 800,
    kick = 500, assign = 300, saveRole = 800, deleteRole = 800, send = 400, react = 150, pin = 300,
    deleteMessage = 300,
}

---@param source integer
---@param data table
---@return table
lib.callback.register('SY_SmartPhone:server:huddle:request', function(source, data)
    data = type(data) == 'table' and data or {}
    local name = data.action
    if type(name) ~= 'string' or (not actions[name] and not public[name]) then return fail() end
    local wait = THROTTLE[name]
    if wait and TooSoon(source, 'huddle:' .. name, wait) then return fail('huddle.errors.slow') end
    local phone = GetOwnPhoneKey(source)
    if not phone then return fail() end
    Citizen.Await(ready)
    local session = sessionOf(source)
    if public[name] then return public[name](source, phone, data, session) end
    if not session then return fail('huddle.errors.signedOut') end
    return actions[name](source, session.id, data)
end)

---@param src integer
AddEventHandler('SY_SmartPhone:sessionEnded', function(src)
    selected[src] = nil
end)
