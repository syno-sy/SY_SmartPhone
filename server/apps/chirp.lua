-- Chirp: short public posts, replies, reposts, quotes, follows and direct messages.
-- An account is a @handle with a password; it is owned by the phone that created it, which gets
-- its notifications and password reset codes. Other players only ever see account ids and handles.
local ACCOUNTS, SESSIONS, POSTS = 'sy_phone_chirp_accounts', 'sy_phone_chirp_sessions', 'sy_phone_chirp_posts'
local LIKES, REPOSTS, FOLLOWS = 'sy_phone_chirp_likes', 'sy_phone_chirp_reposts', 'sy_phone_chirp_follows'
local BLOCKS, TAGS, MESSAGES, ACTIVITY = 'sy_phone_chirp_blocks', 'sy_phone_chirp_tags', 'sy_phone_chirp_messages', 'sy_phone_chirp_activity'
local options = Config.Chirp
local PAGE, BIO_LIMIT, NAME_LIMIT, DM_LIMIT = 20, 160, 40, 500
local BADGES = { public = true, company = true, gov = true }
local ready = promise.new()
local selected, resets = {}, {}

MySQL.ready(function()
    local queries = {
        [[CREATE TABLE IF NOT EXISTS %s (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, handle VARCHAR(15) NOT NULL UNIQUE,
            name VARCHAR(40) NOT NULL, bio VARCHAR(160) NOT NULL DEFAULT '', avatar VARCHAR(2048),
            banner VARCHAR(2048), badge VARCHAR(8), private TINYINT(1) NOT NULL DEFAULT 0,
            phone VARCHAR(32) NOT NULL, password_hash VARCHAR(255) NOT NULL, created INT UNSIGNED NOT NULL,
            INDEX (phone)
        ) CHARACTER SET utf8mb4]],
        [[CREATE TABLE IF NOT EXISTS %s (
            phone VARCHAR(32) NOT NULL, account INT UNSIGNED NOT NULL, active TINYINT(1) NOT NULL DEFAULT 0,
            PRIMARY KEY (phone, account), INDEX (account)
        )]],
        [[CREATE TABLE IF NOT EXISTS %s (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, author INT UNSIGNED NOT NULL,
            body VARCHAR(1200) NOT NULL DEFAULT '', media VARCHAR(2048), kind VARCHAR(8),
            reply_to BIGINT UNSIGNED, quote_of BIGINT UNSIGNED, created INT UNSIGNED NOT NULL,
            INDEX (author, id), INDEX (reply_to), INDEX (quote_of)
        ) CHARACTER SET utf8mb4]],
        [[CREATE TABLE IF NOT EXISTS %s (
            post BIGINT UNSIGNED NOT NULL, account INT UNSIGNED NOT NULL, created INT UNSIGNED NOT NULL,
            PRIMARY KEY (post, account), INDEX (account)
        )]],
        [[CREATE TABLE IF NOT EXISTS %s (
            post BIGINT UNSIGNED NOT NULL, account INT UNSIGNED NOT NULL, created INT UNSIGNED NOT NULL,
            PRIMARY KEY (post, account), INDEX (account, created)
        )]],
        [[CREATE TABLE IF NOT EXISTS %s (
            follower INT UNSIGNED NOT NULL, following INT UNSIGNED NOT NULL,
            pending TINYINT(1) NOT NULL DEFAULT 0, PRIMARY KEY (follower, following), INDEX (following)
        )]],
        [[CREATE TABLE IF NOT EXISTS %s (
            blocker INT UNSIGNED NOT NULL, blocked INT UNSIGNED NOT NULL, PRIMARY KEY (blocker, blocked),
            INDEX (blocked)
        )]],
        [[CREATE TABLE IF NOT EXISTS %s (
            post BIGINT UNSIGNED NOT NULL, tag VARCHAR(30) NOT NULL, created INT UNSIGNED NOT NULL,
            PRIMARY KEY (post, tag), INDEX (tag, created)
        ) CHARACTER SET utf8mb4]],
        [[CREATE TABLE IF NOT EXISTS %s (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, sender INT UNSIGNED NOT NULL,
            recipient INT UNSIGNED NOT NULL, kind VARCHAR(8) NOT NULL, body VARCHAR(2048) NOT NULL,
            created INT UNSIGNED NOT NULL, sender_hidden TINYINT(1) NOT NULL DEFAULT 0,
            recipient_hidden TINYINT(1) NOT NULL DEFAULT 0,
            INDEX (sender, recipient, id), INDEX (recipient, sender, id)
        ) CHARACTER SET utf8mb4]],
        [[CREATE TABLE IF NOT EXISTS %s (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, account INT UNSIGNED NOT NULL,
            actor INT UNSIGNED NOT NULL, kind VARCHAR(10) NOT NULL, post BIGINT UNSIGNED,
            created INT UNSIGNED NOT NULL, INDEX (account, id)
        )]],
    }
    local names = { ACCOUNTS, SESSIONS, POSTS, LIKES, REPOSTS, FOLLOWS, BLOCKS, TAGS, MESSAGES, ACTIVITY }
    for i, query in ipairs(queries) do MySQL.query.await(query:format(names[i])) end
    ready:resolve(true)
end)

---@class ChirpSession
---@field phone string
---@field id integer

---@param key? string
---@return table
local function fail(key)
    return { ok = false, error = key or 'chirp.errors.failed' }
end

local toId = ToPositiveInt

-- Trimmed, filtered text of at most `limit` characters ('' allowed); nil when too long or blocked.
---@param value any
---@param limit integer
---@return string?
local function toText(value, limit)
    if value == nil then return '' end
    if type(value) ~= 'string' or #value > limit * 4 then return nil end
    local text = ToCleanString(value) or ''
    local length = utf8.len(text)
    if not length or length > limit or PhoneTextBlocked('chirp', text) then return nil end
    return text
end

---@param value any
---@return string?
local function toHandle(value)
    if type(value) ~= 'string' then return end
    local handle = value:gsub('^@', ''):lower()
    if #handle >= 3 and #handle <= 15 and handle:match('^[a-z0-9_]+$') then return handle end
end

---@param value any
---@return string?
local function toPassword(value)
    if type(value) == 'string' and #value <= 72 and not value:find('%z') and (utf8.len(value) or 0) >= 8 then
        return value
    end
end

---@param id integer
---@return string?
local function phoneOf(id)
    return MySQL.scalar.await(('SELECT phone FROM %s WHERE id = ?'):format(ACCOUNTS), { id })
end

--- The account this phone is signed in as, from memory or the saved active session.
---@param source integer
---@return ChirpSession?
local function sessionOf(source)
    local phone = GetOwnPhoneKey(source)
    local cached = selected[source]
    if cached and cached.phone == phone then return cached end
    selected[source] = nil
    if not phone then return end
    Citizen.Await(ready)
    local id = MySQL.scalar.await(('SELECT account FROM %s WHERE phone = ? AND active = 1'):format(SESSIONS), { phone })
    if not id then return end
    selected[source] = { phone = phone, id = id }
    return selected[source]
end

--- Signs the phone in as `id`, keeping its other accounts signed in behind it.
---@param source integer
---@param phone string
---@param id integer
local function activate(source, phone, id)
    MySQL.update.await(('UPDATE %s SET active = 0 WHERE phone = ?'):format(SESSIONS), { phone })
    MySQL.insert.await(('INSERT INTO %s (phone, account, active) VALUES (?, ?, 1) ON DUPLICATE KEY UPDATE active = 1')
        :format(SESSIONS), { phone, id })
    selected[source] = { phone = phone, id = id }
end

local PERSON = 'a.id, a.handle, a.name, a.avatar, a.badge, a.private, a.bio'

---@param row table
---@return table
local function person(row)
    return {
        id = row.id, handle = row.handle, name = row.name, avatar = row.avatar, badge = row.badge,
        private = NormalizeMessageFlag(row.private), bio = row.bio,
    }
end

-- An account `me` may read: public, their own or followed, and no block either way. Takes me ×4.
local VISIBLE = ([[(a.private = 0 OR a.id = ? OR EXISTS (SELECT 1 FROM %s f WHERE f.follower = ? AND f.following = a.id
    AND f.pending = 0)) AND NOT EXISTS (SELECT 1 FROM %s b WHERE (b.blocker = a.id AND b.blocked = ?)
    OR (b.blocker = ? AND b.blocked = a.id))]]):format(FOLLOWS, BLOCKS)

-- Takes me ×2 (liked, reposted) before the WHERE parameters.
local POST_SELECT = ([[SELECT p.id, p.body, p.media, p.kind, p.created, p.reply_to, p.quote_of,
    a.id AS a_id, a.handle, a.name, a.avatar, a.badge,
    (SELECT x.handle FROM %s rp JOIN %s x ON x.id = rp.author WHERE rp.id = p.reply_to) AS reply_handle,
    (SELECT COUNT(*) FROM %s WHERE post = p.id) AS likes,
    (SELECT COUNT(*) FROM %s WHERE post = p.id) AS reposts,
    (SELECT COUNT(*) FROM %s c WHERE c.reply_to = p.id) AS replies,
    (SELECT COUNT(*) FROM %s q WHERE q.quote_of = p.id) AS quotes,
    EXISTS (SELECT 1 FROM %s WHERE post = p.id AND account = ?) AS liked,
    EXISTS (SELECT 1 FROM %s WHERE post = p.id AND account = ?) AS reposted
    FROM %s p JOIN %s a ON a.id = p.author]]):format(POSTS, ACCOUNTS, LIKES, REPOSTS, POSTS, POSTS, LIKES, REPOSTS,
    POSTS, ACCOUNTS)

---@param me integer
---@param row table
---@return table
local function shape(me, row)
    return {
        id = row.id, body = row.body, media = row.media, kind = row.kind, created = row.created,
        author = { id = row.a_id, handle = row.handle, name = row.name, avatar = row.avatar, badge = row.badge },
        replyTo = row.reply_to and { id = row.reply_to, handle = row.reply_handle } or nil,
        quoteOf = row.quote_of,
        likes = row.likes, reposts = row.reposts, replies = row.replies, quotes = row.quotes,
        liked = NormalizeMessageFlag(row.liked), reposted = NormalizeMessageFlag(row.reposted),
        mine = row.a_id == me,
    }
end

--- Posts `me` may read, shaped, with their quoted posts filled in (false when hidden or gone).
---@param me integer
---@param where string Extra condition on p and a.
---@param params any[]
---@param tail? string ORDER BY / LIMIT.
---@param tailParams? any[]
---@return table[]
local function queryPosts(me, where, params, tail, tailParams)
    local args = { me, me, me, me, me, me }
    for _, v in ipairs(params) do args[#args + 1] = v end
    for _, v in ipairs(tailParams or {}) do args[#args + 1] = v end
    local rows = MySQL.query.await(POST_SELECT .. ' WHERE ' .. VISIBLE .. (where ~= '' and ' AND ' .. where or '')
        .. ' ' .. (tail or ''), args) or {}
    local posts, quoted = {}, {}
    for i, row in ipairs(rows) do
        posts[i] = shape(me, row)
        if row.quote_of then quoted[#quoted + 1] = row.quote_of end
    end
    if #quoted > 0 then
        local found = {}
        local marks = ('?,'):rep(#quoted):sub(1, -2)
        local qargs = { me, me, me, me, me, me }
        for _, id in ipairs(quoted) do qargs[#qargs + 1] = id end
        for _, row in ipairs(MySQL.query.await(POST_SELECT .. ' WHERE ' .. VISIBLE .. ' AND p.id IN (' .. marks .. ')',
            qargs) or {}) do
            found[row.id] = shape(me, row)
        end
        for _, post in ipairs(posts) do
            if post.quoteOf then post.quote = found[post.quoteOf] or false end
        end
    end
    return posts
end

---@param me integer
---@param id any
---@return table?
local function readablePost(me, id)
    id = toId(id)
    return id and queryPosts(me, 'p.id = ?', { id })[1] or nil
end

---@param me integer
---@param other integer
---@return boolean
local function blockedEither(me, other)
    return MySQL.scalar.await(('SELECT 1 FROM %s WHERE (blocker = ? AND blocked = ?) OR (blocker = ? AND blocked = ?)')
        :format(BLOCKS), { me, other, other, me }) ~= nil
end

--- Records something for `target`'s Activity tab and tells their phone.
---@param target integer
---@param actor integer
---@param kind 'like'|'repost'|'quote'|'reply'|'mention'|'follow'|'request'
---@param post? integer
---@param text string
local function activity(target, actor, kind, post, text)
    if target == actor or blockedEither(target, actor) then return end
    MySQL.insert.await(('INSERT INTO %s (account, actor, kind, post, created) VALUES (?, ?, ?, ?, ?)')
        :format(ACTIVITY), { target, actor, kind, post, os.time() })
    local phone = phoneOf(target)
    if phone and phone ~= phoneOf(actor) then SendPhoneNotification(phone, 'Chirp', text, 'chirp') end
end

---@param id integer
---@return string
local function handleOf(id)
    return '@' .. (MySQL.scalar.await(('SELECT handle FROM %s WHERE id = ?'):format(ACCOUNTS), { id }) or '?')
end

--- Hashtags into the tag table, mentions into Activity.
---@param me integer
---@param post integer
---@param body string
local function index(me, post, body)
    local seen, now = {}, os.time()
    for tag in body:gmatch('#([%w_]+)') do
        tag = tag:lower():sub(1, 30)
        if not seen[tag] then
            seen[tag] = true
            MySQL.insert.await(('INSERT IGNORE INTO %s (post, tag, created) VALUES (?, ?, ?)'):format(TAGS), { post, tag, now })
        end
    end
    local mentioned, name = {}, handleOf(me)
    for handle in body:gmatch('@([%w_]+)') do
        handle = handle:lower()
        if not mentioned[handle] then
            mentioned[handle] = true
            local id = MySQL.scalar.await(('SELECT id FROM %s WHERE handle = ?'):format(ACCOUNTS), { handle })
            if id then activity(id, me, 'mention', post, name .. ' mentioned you') end
        end
    end
end

---@param me integer
---@param id integer
---@return table?
local function profileOf(me, id)
    local row = MySQL.single.await(([[SELECT %s, a.banner, a.created,
        (SELECT COUNT(*) FROM %s WHERE author = a.id AND reply_to IS NULL) AS posts,
        (SELECT COUNT(*) FROM %s WHERE following = a.id AND pending = 0) AS followers,
        (SELECT COUNT(*) FROM %s WHERE follower = a.id AND pending = 0) AS following,
        EXISTS (SELECT 1 FROM %s WHERE follower = ? AND following = a.id AND pending = 0) AS followed,
        EXISTS (SELECT 1 FROM %s WHERE follower = ? AND following = a.id AND pending = 1) AS requested,
        EXISTS (SELECT 1 FROM %s WHERE follower = a.id AND following = ? AND pending = 0) AS followsYou,
        EXISTS (SELECT 1 FROM %s WHERE blocker = ? AND blocked = a.id) AS blocked,
        EXISTS (SELECT 1 FROM %s WHERE blocker = a.id AND blocked = ?) AS blockedMe
        FROM %s a WHERE a.id = ?]]):format(PERSON, POSTS, FOLLOWS, FOLLOWS, FOLLOWS, FOLLOWS, FOLLOWS, BLOCKS, BLOCKS,
        ACCOUNTS), { me, me, me, me, me, id })
    if not row then return end
    local profile = person(row)
    profile.banner, profile.created = row.banner, row.created
    profile.posts, profile.followers, profile.following = row.posts, row.followers, row.following
    for _, key in ipairs({ 'followed', 'requested', 'followsYou', 'blocked', 'blockedMe' }) do
        profile[key] = NormalizeMessageFlag(row[key])
    end
    profile.mine = row.id == me
    -- What a private account hides from people who don't follow it.
    profile.locked = profile.private and not profile.mine and not profile.followed
    if profile.blockedMe then profile.bio, profile.banner, profile.posts = '', nil, 0 end
    return profile
end

---@param me integer
---@return table?
local function account(me)
    local profile = profileOf(me, me)
    if not profile then return end
    profile.requests = MySQL.scalar.await(('SELECT COUNT(*) FROM %s WHERE following = ? AND pending = 1')
        :format(FOLLOWS), { me })
    return profile
end

---@type table<string, fun(source: integer, me: integer, data: table): table>
local actions = {}
---@type table<string, fun(source: integer, phone: string, data: table, session?: ChirpSession): table>
local public = {}

-- Sign in, sign up and password reset --------------------------------------------------------

function public.session(source, _, _, session)
    local me = session and account(session.id)
    if not me then return { ok = true, limit = options.PostLimit } end
    return { ok = true, limit = options.PostLimit, me = me, canVerify = IsPlayerAceAllowed(source, 'chirp.verify') }
end

---@param phone string
---@return boolean
local function roomForAccount(phone)
    return (MySQL.scalar.await(('SELECT COUNT(*) FROM %s WHERE phone = ?'):format(SESSIONS), { phone }) or 0)
        < options.MaxAccounts
end

function public.signUp(source, phone, data)
    local handle, password, name = toHandle(data.handle), toPassword(data.password), toText(data.name, NAME_LIMIT)
    if not handle then return fail('chirp.errors.handle') end
    if not name or name == '' then return fail('chirp.errors.name') end
    if not password then return fail('chirp.errors.password') end
    if not roomForAccount(phone) then return fail('chirp.errors.maxAccounts') end
    local hash = GetPasswordHash(password)
    if not hash or hash == '' then return fail() end
    local ok, id = pcall(MySQL.insert.await, ([[INSERT INTO %s (handle, name, phone, password_hash, created)
        VALUES (?, ?, ?, ?, ?)]]):format(ACCOUNTS), { handle, name, phone, hash, os.time() })
    if not ok or not id then return fail('chirp.errors.taken') end
    activate(source, phone, id)
    PhoneLog('chirp', source, ('Account @%s created'):format(handle))
    return public.session(source, phone, data, selected[source])
end

function public.signIn(source, phone, data)
    local handle, password = toHandle(data.handle), toPassword(data.password)
    local row = handle and password and MySQL.single.await(('SELECT id, password_hash FROM %s WHERE handle = ?')
        :format(ACCOUNTS), { handle })
    if not row or not VerifyPasswordHash(password, row.password_hash) then return fail('chirp.errors.login') end
    local known = MySQL.scalar.await(('SELECT 1 FROM %s WHERE phone = ? AND account = ?'):format(SESSIONS), { phone, row.id })
    if not known and not roomForAccount(phone) then return fail('chirp.errors.maxAccounts') end
    activate(source, phone, row.id)
    PhoneLog('chirp', source, ('Signed in as @%s'):format(handle))
    return public.session(source, phone, data, selected[source])
end

function public.requestReset(_, _, data)
    local handle = toHandle(data.handle)
    if not handle then return fail('chirp.errors.handle') end
    local row = MySQL.single.await(('SELECT id, phone FROM %s WHERE handle = ?'):format(ACCOUNTS), { handle })
    -- The same answer whether or not the handle exists, so it cannot be probed.
    if not row then return { ok = true } end
    local code = ('%06d'):format(math.random(0, 999999))
    resets[handle] = { code = code, expires = os.time() + options.ResetCodeMinutes * 60, tries = 0 }
    SendPhoneNotification(row.phone, 'Chirp', ('Your Chirp reset code for @%s is %s'):format(handle, code), 'chirp')
    return { ok = true }
end

function public.confirmReset(source, _, data)
    local handle, password = toHandle(data.handle), toPassword(data.password)
    if not handle then return fail('chirp.errors.code') end
    local reset = resets[handle]
    if not password then return fail('chirp.errors.password') end
    if not reset or reset.expires < os.time() then return fail('chirp.errors.code') end
    reset.tries = reset.tries + 1
    if reset.tries > 5 then
        resets[handle] = nil
        return fail('chirp.errors.code')
    end
    if tostring(data.code) ~= reset.code then return fail('chirp.errors.code') end
    resets[handle] = nil
    local hash = GetPasswordHash(password)
    if not hash or hash == '' then return fail() end
    MySQL.update.await(('UPDATE %s SET password_hash = ? WHERE handle = ?'):format(ACCOUNTS), { hash, handle })
    PhoneLog('chirp', source, ('Password reset for @%s'):format(handle))
    return { ok = true }
end

function public.trending()
    local rows = MySQL.query.await(([[SELECT tag, COUNT(*) AS posts FROM %s WHERE created > ?
        GROUP BY tag ORDER BY posts DESC LIMIT 10]]):format(TAGS), { os.time() - 7 * 86400 }) or {}
    return { ok = true, tags = rows }
end

function public.accounts(_, phone, _, session)
    local rows = MySQL.query.await(([[SELECT %s, s.active FROM %s s JOIN %s a ON a.id = s.account
        WHERE s.phone = ? ORDER BY a.handle]]):format(PERSON, SESSIONS, ACCOUNTS), { phone }) or {}
    local people = {}
    for i, row in ipairs(rows) do
        people[i] = person(row)
        people[i].active = session and row.id == session.id or false
    end
    return { ok = true, accounts = people, max = options.MaxAccounts }
end

function public.switch(source, phone, data)
    local id = toId(data.id)
    if not id or not MySQL.scalar.await(('SELECT 1 FROM %s WHERE phone = ? AND account = ?'):format(SESSIONS), { phone, id }) then
        return fail()
    end
    activate(source, phone, id)
    return public.session(source, phone, data, selected[source])
end

function public.logout(source, phone, data, session)
    local id = toId(data.id) or (session and session.id)
    if not id then return fail() end
    MySQL.query.await(('DELETE FROM %s WHERE phone = ? AND account = ?'):format(SESSIONS), { phone, id })
    local other = MySQL.scalar.await(('SELECT account FROM %s WHERE phone = ? LIMIT 1'):format(SESSIONS), { phone })
    if session and session.id == id then
        selected[source] = nil
        if other then activate(source, phone, other) end
    end
    return public.session(source, phone, data, selected[source])
end

-- Posts --------------------------------------------------------------------------------------

function actions.feed(_, me, data)
    local offset = math.max(0, math.floor(tonumber(data.offset) or 0))
    local following = data.tab == 'following'
    -- A timeline of posts and reposts; a repost shows the original with who shared it.
    local rows = MySQL.query.await(([[SELECT t.post, t.reposter, t.at FROM (
            SELECT p.id AS post, NULL AS reposter, p.created AS at, p.author AS who FROM %s p WHERE p.reply_to IS NULL
            UNION ALL SELECT r.post, r.account, r.created, r.account FROM %s r
        ) t WHERE %s ORDER BY t.at DESC LIMIT ? OFFSET ?]]):format(POSTS, REPOSTS,
        following and ('(t.who = ? OR t.who IN (SELECT following FROM %s WHERE follower = ? AND pending = 0))'):format(FOLLOWS)
        or ('NOT EXISTS (SELECT 1 FROM %s b WHERE (b.blocker = t.who AND b.blocked = ?) OR (b.blocker = ? AND b.blocked = t.who))')
            :format(BLOCKS)), { me, me, PAGE, offset }) or {}
    if #rows == 0 then return { ok = true, posts = {}, more = false } end
    local ids, byPost = {}, {}
    for _, row in ipairs(rows) do ids[#ids + 1] = row.post end
    for _, post in ipairs(queryPosts(me, 'p.id IN (' .. ('?,'):rep(#ids):sub(1, -2) .. ')', ids)) do byPost[post.id] = post end
    local reposters = {}
    for _, row in ipairs(rows) do if row.reposter then reposters[row.reposter] = true end end
    local names = {}
    for id in pairs(reposters) do
        local who = MySQL.single.await(('SELECT id, handle, name FROM %s WHERE id = ?'):format(ACCOUNTS), { id })
        if who and not blockedEither(me, id) then names[id] = who end
    end
    local posts = {}
    for _, row in ipairs(rows) do
        local post = byPost[row.post]
        if post and (not row.reposter or names[row.reposter]) then
            local item = post
            if row.reposter then
                local copy = {}
                for k, v in pairs(post) do copy[k] = v end
                copy.repostedBy, copy.key = names[row.reposter], ('r%d:%d'):format(row.reposter, row.post)
                item = copy
            end
            posts[#posts + 1] = item
        end
    end
    return { ok = true, posts = posts, more = #rows == PAGE }
end

function actions.post(source, me, data)
    local body = toText(data.body, options.PostLimit)
    if not body then return fail('chirp.errors.text') end
    local media, kind = PhoneAttachment(source, data, true)
    if (data.photoId or data.gif) and not media then return fail('chirp.errors.photo') end
    local replyTo, quoteOf = data.replyTo and readablePost(me, data.replyTo), data.quoteOf and readablePost(me, data.quoteOf)
    if (data.replyTo and not replyTo) or (data.quoteOf and not quoteOf) then return fail('chirp.errors.gone') end
    if body == '' and not media and not quoteOf then return fail('chirp.errors.text') end
    local id = MySQL.insert.await(([[INSERT INTO %s (author, body, media, kind, reply_to, quote_of, created)
        VALUES (?, ?, ?, ?, ?, ?, ?)]]):format(POSTS),
        { me, body, media, media and (kind or 'image') or nil, replyTo and replyTo.id, quoteOf and quoteOf.id, os.time() })
    index(me, id, body)
    local name = handleOf(me)
    if replyTo then activity(replyTo.author.id, me, 'reply', id, name .. ' replied: ' .. body) end
    if quoteOf then activity(quoteOf.author.id, me, 'quote', id, name .. ' quoted your post') end
    PhoneLog('chirp', source, replyTo and 'Reply posted' or 'Post created')
    return { ok = true, post = readablePost(me, id) }
end

function actions.delete(source, me, data)
    local id = toId(data.id)
    if not id or not MySQL.scalar.await(('SELECT 1 FROM %s WHERE id = ? AND author = ?'):format(POSTS), { id, me }) then
        return fail()
    end
    for _, tbl in ipairs({ LIKES, REPOSTS, TAGS, ACTIVITY }) do
        MySQL.query.await(('DELETE FROM %s WHERE post = ?'):format(tbl), { id })
    end
    MySQL.query.await(('DELETE FROM %s WHERE id = ?'):format(POSTS), { id })
    PhoneLog('chirp', source, 'Post deleted')
    return { ok = true }
end

function actions.like(_, me, data)
    local post = readablePost(me, data.id)
    if not post then return fail('chirp.errors.gone') end
    if data.on == false then
        MySQL.query.await(('DELETE FROM %s WHERE post = ? AND account = ?'):format(LIKES), { post.id, me })
    elseif MySQL.insert.await(('INSERT IGNORE INTO %s (post, account, created) VALUES (?, ?, ?)'):format(LIKES),
            { post.id, me, os.time() }) then
        activity(post.author.id, me, 'like', post.id, handleOf(me) .. ' liked your post')
    end
    return { ok = true }
end

function actions.repost(_, me, data)
    local post = readablePost(me, data.id)
    if not post then return fail('chirp.errors.gone') end
    if data.on == false then
        MySQL.query.await(('DELETE FROM %s WHERE post = ? AND account = ?'):format(REPOSTS), { post.id, me })
    elseif MySQL.insert.await(('INSERT IGNORE INTO %s (post, account, created) VALUES (?, ?, ?)'):format(REPOSTS),
            { post.id, me, os.time() }) then
        activity(post.author.id, me, 'repost', post.id, handleOf(me) .. ' reposted your post')
    end
    return { ok = true }
end

function actions.thread(_, me, data)
    local post = readablePost(me, data.id)
    if not post then return fail('chirp.errors.gone') end
    local parent = post.replyTo and readablePost(me, post.replyTo.id) or nil
    local replies = queryPosts(me, 'p.reply_to = ?', { post.id }, 'ORDER BY p.id ASC LIMIT 100')
    return { ok = true, post = post, parent = parent or false, replies = replies }
end

function actions.likedBy(_, me, data)
    local post = readablePost(me, data.id)
    if not post then return fail('chirp.errors.gone') end
    local rows = MySQL.query.await(('SELECT %s FROM %s l JOIN %s a ON a.id = l.account WHERE l.post = ? ORDER BY l.created DESC LIMIT 100')
        :format(PERSON, LIKES, ACCOUNTS), { post.id }) or {}
    for i, row in ipairs(rows) do rows[i] = person(row) end
    return { ok = true, people = rows }
end

function actions.tag(_, me, data)
    local tag = type(data.tag) == 'string' and data.tag:gsub('^#', ''):lower():match('^[%w_]+$')
    if not tag then return fail() end
    local offset = math.max(0, math.floor(tonumber(data.offset) or 0))
    return { ok = true, posts = queryPosts(me, ('p.id IN (SELECT post FROM %s WHERE tag = ?)'):format(TAGS), { tag },
        'ORDER BY p.id DESC LIMIT ? OFFSET ?', { PAGE, offset }) }
end

-- People -------------------------------------------------------------------------------------

function actions.profile(_, me, data)
    local id = toId(data.id) or (data.handle and MySQL.scalar.await(('SELECT id FROM %s WHERE handle = ?'):format(ACCOUNTS),
        { toHandle(data.handle) }))
    local profile = id and profileOf(me, id)
    if not profile then return fail('chirp.errors.noUser') end
    return { ok = true, profile = profile }
end

function actions.posts(_, me, data)
    local profile = profileOf(me, toId(data.id) or me)
    if not profile then return fail() end
    if profile.locked or profile.blockedMe then return { ok = true, posts = {} } end
    local offset = math.max(0, math.floor(tonumber(data.offset) or 0))
    local tail, page = 'ORDER BY p.id DESC LIMIT ? OFFSET ?', { PAGE, offset }
    local where = ({
        replies = 'p.author = ? AND p.reply_to IS NOT NULL',
        media = 'p.author = ? AND p.media IS NOT NULL',
        likes = ('p.id IN (SELECT post FROM %s WHERE account = ?)'):format(LIKES),
    })[data.tab] or 'p.author = ? AND p.reply_to IS NULL'
    return { ok = true, posts = queryPosts(me, where, { profile.id }, tail, page) }
end

function actions.search(_, me, data)
    local q = toText(data.q, 30)
    if not q or q == '' then return { ok = true, people = {}, tags = {} } end
    local like = '%' .. q:lower():gsub('^[@#]', ''):gsub('[%%_\\]', '\\%0') .. '%'
    local people = MySQL.query.await(([[SELECT %s FROM %s a WHERE (a.handle LIKE ? OR LOWER(a.name) LIKE ?)
        AND NOT EXISTS (SELECT 1 FROM %s b WHERE b.blocker = a.id AND b.blocked = ?) ORDER BY a.handle LIMIT 20]])
        :format(PERSON, ACCOUNTS, BLOCKS), { like, like, me }) or {}
    for i, row in ipairs(people) do people[i] = person(row) end
    local tags = MySQL.query.await(('SELECT tag, COUNT(*) AS posts FROM %s WHERE tag LIKE ? GROUP BY tag ORDER BY posts DESC LIMIT 10')
        :format(TAGS), { like }) or {}
    return { ok = true, people = people, tags = tags }
end

function actions.follow(_, me, data)
    local id = toId(data.id)
    if not id or id == me or blockedEither(me, id) then return fail() end
    if data.on == false then
        MySQL.query.await(('DELETE FROM %s WHERE follower = ? AND following = ?'):format(FOLLOWS), { me, id })
        return { ok = true }
    end
    local private = MySQL.scalar.await(('SELECT private FROM %s WHERE id = ?'):format(ACCOUNTS), { id })
    if private == nil then return fail() end
    local pending = NormalizeMessageFlag(private)
    if MySQL.insert.await(('INSERT IGNORE INTO %s (follower, following, pending) VALUES (?, ?, ?)'):format(FOLLOWS),
            { me, id, pending and 1 or 0 }) then
        activity(id, me, pending and 'request' or 'follow', nil,
            handleOf(me) .. (pending and ' asked to follow you' or ' followed you'))
    end
    return { ok = true, pending = pending }
end

function actions.requests(_, me)
    local rows = MySQL.query.await(('SELECT %s FROM %s f JOIN %s a ON a.id = f.follower WHERE f.following = ? AND f.pending = 1')
        :format(PERSON, FOLLOWS, ACCOUNTS), { me }) or {}
    for i, row in ipairs(rows) do rows[i] = person(row) end
    return { ok = true, people = rows }
end

function actions.answer(_, me, data)
    local id = toId(data.id)
    if not id then return fail() end
    if data.accept == true then
        MySQL.update.await(('UPDATE %s SET pending = 0 WHERE follower = ? AND following = ?'):format(FOLLOWS), { id, me })
        activity(id, me, 'follow', nil, handleOf(me) .. ' accepted your follow request')
    else
        MySQL.query.await(('DELETE FROM %s WHERE follower = ? AND following = ? AND pending = 1'):format(FOLLOWS), { id, me })
    end
    return { ok = true }
end

function actions.connections(_, me, data)
    local profile = profileOf(me, toId(data.id) or me)
    if not profile or profile.locked or profile.blockedMe then return { ok = true, people = {} } end
    local followers = data.mode == 'followers'
    local rows = MySQL.query.await(([[SELECT %s FROM %s f JOIN %s a ON a.id = f.%s
        WHERE f.%s = ? AND f.pending = 0 LIMIT 200]]):format(PERSON, FOLLOWS, ACCOUNTS,
        followers and 'follower' or 'following', followers and 'following' or 'follower'), { profile.id }) or {}
    for i, row in ipairs(rows) do rows[i] = person(row) end
    return { ok = true, people = rows }
end

function actions.block(source, me, data)
    local id = toId(data.id)
    if not id or id == me then return fail() end
    if data.on == false then
        MySQL.query.await(('DELETE FROM %s WHERE blocker = ? AND blocked = ?'):format(BLOCKS), { me, id })
    else
        MySQL.insert.await(('INSERT IGNORE INTO %s (blocker, blocked) VALUES (?, ?)'):format(BLOCKS), { me, id })
        MySQL.query.await(('DELETE FROM %s WHERE (follower = ? AND following = ?) OR (follower = ? AND following = ?)')
            :format(FOLLOWS), { me, id, id, me })
        PhoneLog('chirp', source, 'User blocked')
    end
    return { ok = true }
end

function actions.blocked(_, me)
    local rows = MySQL.query.await(('SELECT %s FROM %s b JOIN %s a ON a.id = b.blocked WHERE b.blocker = ?')
        :format(PERSON, BLOCKS, ACCOUNTS), { me }) or {}
    for i, row in ipairs(rows) do rows[i] = person(row) end
    return { ok = true, people = rows }
end

local FILTERS = {
    likes = "a2.kind = 'like'",
    reposts = "a2.kind IN ('repost', 'quote')",
    replies = "a2.kind IN ('reply', 'mention')",
    follows = "a2.kind IN ('follow', 'request')",
}

function actions.activity(_, me, data)
    local rows = MySQL.query.await(([[SELECT a2.id AS act, a2.kind, a2.post, a2.created AS at, %s,
        (SELECT body FROM %s WHERE id = a2.post) AS snippet, (SELECT media FROM %s WHERE id = a2.post) AS thumb
        FROM %s a2 JOIN %s a ON a.id = a2.actor WHERE a2.account = ? %s ORDER BY a2.id DESC LIMIT 60]])
        :format(PERSON, POSTS, POSTS, ACTIVITY, ACCOUNTS, FILTERS[data.filter] and 'AND ' .. FILTERS[data.filter] or ''),
        { me }) or {}
    local items = {}
    for i, row in ipairs(rows) do
        items[i] = { id = row.act, kind = row.kind, post = row.post, created = row.at, actor = person(row),
            snippet = row.snippet, thumb = row.thumb }
    end
    local requests = MySQL.scalar.await(('SELECT COUNT(*) FROM %s WHERE following = ? AND pending = 1'):format(FOLLOWS), { me })
    return { ok = true, items = items, requests = requests }
end

-- Messages -----------------------------------------------------------------------------------

function actions.inbox(_, me)
    local rows = MySQL.query.await(([[SELECT %s, m.kind, m.body, m.created AS at, m.sender = ? AS mine FROM %s m
        JOIN %s a ON a.id = IF(m.sender = ?, m.recipient, m.sender)
        WHERE m.id IN (SELECT MAX(id) FROM %s WHERE (sender = ? AND sender_hidden = 0) OR (recipient = ? AND recipient_hidden = 0)
            GROUP BY LEAST(sender, recipient), GREATEST(sender, recipient))
        ORDER BY m.id DESC LIMIT 50]]):format(PERSON, MESSAGES, ACCOUNTS, MESSAGES), { me, me, me, me }) or {}
    local threads = {}
    for i, row in ipairs(rows) do
        threads[i] = { peer = person(row), kind = row.kind, body = row.kind == 'text' and row.body or '',
            created = row.at, mine = NormalizeMessageFlag(row.mine) }
    end
    return { ok = true, threads = threads }
end

function actions.chat(_, me, data)
    local id = toId(data.id)
    if not id then return fail() end
    local rows = MySQL.query.await(([[SELECT id, sender, kind, body, created FROM %s
        WHERE (sender = ? AND recipient = ? AND sender_hidden = 0) OR (sender = ? AND recipient = ? AND recipient_hidden = 0)
        ORDER BY id DESC LIMIT 100]]):format(MESSAGES), { me, id, id, me }) or {}
    for _, row in ipairs(rows) do row.mine = row.sender == me; row.sender = nil end
    return { ok = true, messages = rows, blocked = blockedEither(me, id), peer = profileOf(me, id) }
end

function actions.send(source, me, data)
    local id = toId(data.id)
    if not id or id == me or blockedEither(me, id) then return fail('chirp.errors.blocked') end
    local phone, mine = phoneOf(id), phoneOf(me)
    if not phone or PhoneIsBlocked(phone, mine) then return fail('chirp.errors.blocked') end
    local media, kind = PhoneAttachment(source, data, true)
    local body = media or toText(data.body, DM_LIMIT)
    if (data.photoId or data.gif) and not media then return fail('chirp.errors.photo') end
    local post = not media and toId(data.post) and readablePost(me, data.post)
    if data.post and not post then return fail('chirp.errors.gone') end
    if not body or (body == '' and not post) then return fail('chirp.errors.text') end
    local stored = media and (kind == 'video' and 'video' or 'image') or post and 'post' or 'text'
    MySQL.insert.await(('INSERT INTO %s (sender, recipient, kind, body, created) VALUES (?, ?, ?, ?, ?)'):format(MESSAGES),
        { me, id, stored, post and tostring(post.id) or body, os.time() })
    if phone ~= mine then
        SendPhoneNotification(phone, 'Chirp', handleOf(me) .. ': ' .. (stored == 'text' and body or '📷'), 'chirp')
    end
    PhoneLog('chirp', source, 'Direct message sent')
    return { ok = true }
end

function actions.clearChat(_, me, data)
    local id = toId(data.id)
    if not id then return fail() end
    MySQL.update.await(('UPDATE %s SET sender_hidden = 1 WHERE sender = ? AND recipient = ?'):format(MESSAGES), { me, id })
    MySQL.update.await(('UPDATE %s SET recipient_hidden = 1 WHERE recipient = ? AND sender = ?'):format(MESSAGES), { me, id })
    return { ok = true }
end

-- A shared post inside a chat, read with the viewer's own visibility.
function actions.shared(_, me, data)
    local post = readablePost(me, data.id)
    return { ok = true, post = post or false }
end

-- Settings -----------------------------------------------------------------------------------

function actions.save(source, me, data)
    local name, bio = toText(data.name, NAME_LIMIT), toText(data.bio, BIO_LIMIT)
    if not name or name == '' then return fail('chirp.errors.name') end
    if not bio then return fail('chirp.errors.text') end
    local avatar = data.avatarId and PhoneCapture(source, data.avatarId)
    local banner = data.bannerId and PhoneCapture(source, data.bannerId)
    if (data.avatarId and not avatar) or (data.bannerId and not banner) then return fail('chirp.errors.photo') end
    MySQL.update.await(([[UPDATE %s SET name = ?, bio = ?,
        avatar = IF(?, NULL, COALESCE(?, avatar)), banner = IF(?, NULL, COALESCE(?, banner)) WHERE id = ?]]):format(ACCOUNTS),
        { name, bio, data.removeAvatar == true, avatar, data.removeBanner == true, banner, me })
    PhoneLog('chirp', source, 'Profile updated')
    return { ok = true, me = account(me) }
end

function actions.privacy(_, me, data)
    local private = data.private == true
    MySQL.update.await(('UPDATE %s SET private = ? WHERE id = ?'):format(ACCOUNTS), { private and 1 or 0, me })
    -- Going public lets everyone who asked in.
    if not private then MySQL.update.await(('UPDATE %s SET pending = 0 WHERE following = ?'):format(FOLLOWS), { me }) end
    return { ok = true }
end

function actions.badge(source, me, data)
    local badge = data.badge
    if badge ~= '' and not BADGES[badge] then return fail() end
    if not IsPlayerAceAllowed(source, 'chirp.verify') then return fail('chirp.errors.permission') end
    MySQL.update.await(("UPDATE %s SET badge = NULLIF(?, '') WHERE id = ?"):format(ACCOUNTS), { badge, me })
    PhoneLog('chirp', source, badge == '' and 'Badge removed' or ('Badge set: %s'):format(badge))
    return { ok = true }
end

---@param me integer
---@param password any
---@return boolean
local function passwordMatches(me, password)
    local hash = MySQL.scalar.await(('SELECT password_hash FROM %s WHERE id = ?'):format(ACCOUNTS), { me })
    return type(password) == 'string' and hash ~= nil and VerifyPasswordHash(password, hash) == true
end

function actions.password(source, me, data)
    local fresh = toPassword(data.next)
    if not passwordMatches(me, data.current) then return fail('chirp.errors.wrongPassword') end
    if not fresh then return fail('chirp.errors.password') end
    local hash = GetPasswordHash(fresh)
    if not hash or hash == '' then return fail() end
    MySQL.update.await(('UPDATE %s SET password_hash = ? WHERE id = ?'):format(ACCOUNTS), { hash, me })
    PhoneLog('chirp', source, 'Password changed')
    return { ok = true }
end

function actions.deleteAccount(source, me, data)
    if not passwordMatches(me, data.password) then return fail('chirp.errors.wrongPassword') end
    local posts = ('SELECT id FROM %s WHERE author = ?'):format(POSTS)
    for _, tbl in ipairs({ LIKES, REPOSTS, TAGS, ACTIVITY }) do
        MySQL.query.await(('DELETE FROM %s WHERE post IN (SELECT id FROM (%s) x)'):format(tbl, posts), { me })
    end
    MySQL.query.await(('DELETE FROM %s WHERE account = ?'):format(LIKES), { me })
    MySQL.query.await(('DELETE FROM %s WHERE account = ?'):format(REPOSTS), { me })
    MySQL.query.await(('DELETE FROM %s WHERE author = ?'):format(POSTS), { me })
    MySQL.query.await(('DELETE FROM %s WHERE follower = ? OR following = ?'):format(FOLLOWS), { me, me })
    MySQL.query.await(('DELETE FROM %s WHERE blocker = ? OR blocked = ?'):format(BLOCKS), { me, me })
    MySQL.query.await(('DELETE FROM %s WHERE sender = ? OR recipient = ?'):format(MESSAGES), { me, me })
    MySQL.query.await(('DELETE FROM %s WHERE account = ? OR actor = ?'):format(ACTIVITY), { me, me })
    MySQL.query.await(('DELETE FROM %s WHERE account = ?'):format(SESSIONS), { me })
    MySQL.query.await(('DELETE FROM %s WHERE id = ?'):format(ACCOUNTS), { me })
    for src, session in pairs(selected) do if session.id == me then selected[src] = nil end end
    PhoneLog('chirp', source, 'Account deleted')
    return { ok = true }
end

-- Writes wait a moment between calls; reads do not.
local THROTTLE = {
    signUp = 3000, signIn = 1500, requestReset = 30000, confirmReset = 1500, switch = 500, logout = 500,
    post = 3000, delete = 500, like = 200, repost = 300, follow = 400, answer = 200, block = 500,
    send = 500, clearChat = 1000, save = 1500, privacy = 1000, badge = 1000, password = 3000, deleteAccount = 5000,
}

---@param source integer
---@param data table
---@return table
lib.callback.register('SY_SmartPhone:server:chirp:request', function(source, data)
    data = type(data) == 'table' and data or {}
    local name = data.action
    if type(name) ~= 'string' or (not actions[name] and not public[name]) then return fail() end
    local wait = THROTTLE[name]
    if wait and TooSoon(source, 'chirp:' .. name, wait) then return fail('chirp.errors.slow') end
    local phone = GetOwnPhoneKey(source)
    if not phone then return fail() end
    local session = sessionOf(source)
    if public[name] then return public[name](source, phone, data, session) end
    if not session then return fail('chirp.errors.signedOut') end
    return actions[name](source, session.id, data)
end)

---@param src integer
AddEventHandler('SY_SmartPhone:sessionEnded', function(src)
    selected[src] = nil
end)
