-- Framez
-- A player's account is their phone number. Other players only ever see the profile id and
-- username, so a feed never gives away a number.
local PROFILES = 'sy_smartphone_framez_profiles'
local POSTS = 'sy_smartphone_framez_posts'
local LIKES = 'sy_smartphone_framez_likes'
local COMMENTS = 'sy_smartphone_framez_comments'
local FOLLOWS = 'sy_smartphone_framez_follows'

local STORIES = 'sy_smartphone_framez_stories'
local VIEWS = 'sy_smartphone_framez_story_views'
local DMS = 'sy_smartphone_framez_messages'
local selected, broadcasts = {}, {}
local leave
local ready = promise.new()
local PAGE = 20
local CAPTION_LIMIT, COMMENT_LIMIT, BIO_LIMIT = 500, 300, 150

CreateThread(function()
    local queries = {
        ([[CREATE TABLE IF NOT EXISTS `%s` (
            `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
            `phone` VARCHAR(50) NOT NULL,
            `username` VARCHAR(20) NOT NULL,
            `bio` VARCHAR(150) NOT NULL DEFAULT '',
            PRIMARY KEY (`id`),
            UNIQUE KEY `uniq_phone` (`phone`),
            UNIQUE KEY `uniq_username` (`username`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4]]):format(PROFILES),
        ([[CREATE TABLE IF NOT EXISTS `%s` (
            `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            `profile_id` INT UNSIGNED NOT NULL,
            `image` VARCHAR(2048) NOT NULL,
            `caption` VARCHAR(500) NOT NULL DEFAULT '',
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            KEY `idx_profile` (`profile_id`, `id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4]]):format(POSTS),
        ([[CREATE TABLE IF NOT EXISTS `%s` (
            `post_id` BIGINT UNSIGNED NOT NULL,
            `profile_id` INT UNSIGNED NOT NULL,
            PRIMARY KEY (`post_id`, `profile_id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4]]):format(LIKES),
        ([[CREATE TABLE IF NOT EXISTS `%s` (
            `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            `post_id` BIGINT UNSIGNED NOT NULL,
            `profile_id` INT UNSIGNED NOT NULL,
            `text` VARCHAR(300) NOT NULL,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            KEY `idx_post` (`post_id`, `id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4]]):format(COMMENTS),
        ([[CREATE TABLE IF NOT EXISTS `%s` (
            `follower_id` INT UNSIGNED NOT NULL,
            `following_id` INT UNSIGNED NOT NULL,
            PRIMARY KEY (`follower_id`, `following_id`),
            KEY `idx_following` (`following_id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4]]):format(FOLLOWS),
    }
    queries[#queries+1] = ([[CREATE TABLE IF NOT EXISTS %s (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, author INT UNSIGNED NOT NULL,
        src VARCHAR(2048) NOT NULL, kind VARCHAR(8) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, KEY(created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4]]):format(STORIES)
    -- Who watched a story, for its author. Gone with the story.
    queries[#queries+1] = ([[CREATE TABLE IF NOT EXISTS %s (
        story_id BIGINT UNSIGNED NOT NULL, viewer INT UNSIGNED NOT NULL,
        viewed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (story_id, viewer)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4]]):format(VIEWS)
    queries[#queries+1] = ([[CREATE TABLE IF NOT EXISTS %s (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, sender INT UNSIGNED NOT NULL,
        recipient INT UNSIGNED NOT NULL, body VARCHAR(500) NOT NULL, image VARCHAR(2048),
        post_id BIGINT UNSIGNED, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        sender_hidden TINYINT DEFAULT 0, recipient_hidden TINYINT DEFAULT 0,
        KEY(sender,recipient,id), KEY(recipient,sender,id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4]]):format(DMS)
    for i = 1, #queries do
        MySQL.query.await(queries[i])
    end
    EnsureColumns(PROFILES, {
        password_hash = "VARCHAR(255) DEFAULT NULL",
        displayName = "VARCHAR(40) DEFAULT ''", avatar = 'VARCHAR(2048)',
        badge = 'VARCHAR(16)', locked = 'TINYINT DEFAULT 0', owner_id = 'INT UNSIGNED',
        -- On the phone's own (primary) row: the profile it is signed in as, NULL once it logs out.
        signed_in = 'INT UNSIGNED DEFAULT NULL'
    })
    EnsureColumns(FOLLOWS, { pending = 'TINYINT NOT NULL DEFAULT 0' })
    EnsureColumns(STORIES, { caption = "VARCHAR(500) NOT NULL DEFAULT ''" })
    EnsureColumns(DMS, { media_type = "VARCHAR(8) DEFAULT 'image'" })
    EnsureColumns(COMMENTS, { image = 'VARCHAR(2048)' })
    EnsureColumns(POSTS, { street = "VARCHAR(120)", kind = "VARCHAR(8) DEFAULT 'image'" })
    ready:resolve(true)
    while true do
        MySQL.query.await(('DELETE FROM %s WHERE created_at < NOW() - INTERVAL 1 DAY'):format(STORIES))
        MySQL.query.await(('DELETE v FROM %s v LEFT JOIN %s s ON s.id = v.story_id WHERE s.id IS NULL'):format(VIEWS, STORIES))
        Wait(3600000)
    end
end)

---@param key? string
---@return table
local function fail(key)
    return { ok = false, error = key or 'framez.errors.failed' }
end

-- A whole number above zero, or nil.
---@param value any
---@return number?
local function toId(value)
    local id = tonumber(value)
    if not id or id < 1 or id % 1 ~= 0 then return nil end
    return id
end

-- Trimmed text of at most `limit` characters; nil when it is not a string or too long.
---@param value any
---@param limit integer
---@return string?
local function toText(value, limit)
    -- The byte check keeps a huge client string away from the trim.
    if type(value) ~= 'string' or #value > limit * 4 then return nil end
    local text = ToCleanString(value) or ''
    if PhoneTextBlocked('framez', text) then return nil end
    local length = utf8.len(text)
    if not length or length > limit then return nil end
    return text
end

-- Saves which profile the phone is signed in as, so a rejoin or restart keeps it until logout.
---@param primary integer
---@param id integer
local function remember(primary, id)
    MySQL.update.await(('UPDATE %s SET signed_in=? WHERE id=?'):format(PROFILES), { id, primary })
end

---@param source integer Server player ID.
---@return {phone: string, primary: integer, id: integer}?
local function sessionOf(source)
    local account = selected[source]
    local phone = GetOwnPhoneKey(source)
    if account and account.phone == phone then return account end
    selected[source] = nil
    if not phone then return end
    Citizen.Await(ready) -- the signed_in column is added at start
    -- Nothing in memory (rejoin or resource restart): take the saved sign-in back.
    local row = MySQL.single.await(([[
        SELECT p.id, s.id AS active FROM %s p
        JOIN %s s ON s.id = p.signed_in AND (s.id = p.id OR s.owner_id = p.id)
        WHERE p.phone = ? AND p.password_hash IS NOT NULL
    ]]):format(PROFILES, PROFILES), { phone })
    if not row then return end
    selected[source] = { phone = phone, primary = row.id, id = row.active }
    return selected[source]
end

--- Validate and normalize a Framez username.
---@param value any
---@return string?
local function validUsername(value)
    local name = toText(value, 20)
    name = name and name:lower()
    if name and #name >= 3 and name:match('^[a-z0-9_.]+$') then return name end
end

---@param source integer Server player ID.
---@param id integer
---@param video? boolean
---@return string? url, string? kind
local function capture(source, id, video)
    if not toId(id) then return end
    local row = MySQL.single.await('SELECT src, type FROM sy_smartphone_media WHERE id = ? AND identifier = ?',
        { id, SySmartPhone.GetPlayerIdentifier(source) })
    if row and IsCaptureUrl(row.src) and (row.type == 'image' or (video and row.type == 'video')) then
        return row.src, row.type
    end
end

---@param source integer Server player ID.
---@param data table
---@param video? boolean
---@return string? url, string? kind
local function attachment(source,data,video)
    local gif = data.gif
    if type(gif)=='string' and #gif<=2048 and (gif:match('^https://media%d*%.giphy%.com/') or gif:match('^https://media%d*%.tenor%.com/')) then return gif end
    return capture(source,data.photoId,video)
end

--- Read profile details in the context of the signed-in account.
---@param me integer
---@param id integer
---@return table?
local function profileOf(me, id)
    local row = MySQL.single.await(([[
        SELECT p.id, p.username, p.bio, p.avatar, p.displayName, p.badge, p.locked,
            EXISTS (SELECT 1 FROM %s WHERE follower_id = ? AND following_id = p.id AND pending = 1) AS requested,
            (SELECT COUNT(*) FROM `%s` WHERE `profile_id` = p.`id`) AS `posts`,
            (SELECT COUNT(*) FROM `%s` WHERE `following_id` = p.`id` AND pending = 0) AS `followers`,
            (SELECT COUNT(*) FROM `%s` WHERE `follower_id` = p.`id` AND pending = 0) AS `following`,
            EXISTS (SELECT 1 FROM `%s` WHERE `follower_id` = ? AND `following_id` = p.`id` AND pending = 0) AS `followed`
        FROM `%s` p WHERE p.`id` = ?
    ]]):format(FOLLOWS, POSTS, FOLLOWS, FOLLOWS, FOLLOWS, PROFILES), { me, me, id })
    if not row then return nil end

    row.requested = NormalizeMessageFlag(row.requested)
    row.followed = NormalizeMessageFlag(row.followed)
    row.mine = row.id == me
    if row.mine then
        row.requests = MySQL.scalar.await(('SELECT COUNT(*) FROM %s WHERE following_id=? AND pending=1'):format(FOLLOWS), { me })
    end
    return row
end

local visible = ('(u.locked = 0 OR u.id = ? OR EXISTS (SELECT 1 FROM %s f WHERE f.follower_id = ? AND f.following_id = u.id AND f.pending = 0))'):format(FOLLOWS)

-- A page of posts, newest first: everyone's, or one profile's.
--- Read a page of posts visible to the signed-in account.
---@param me integer
---@param profileId? integer
---@param beforeId? integer Exclusive post cursor.
---@return table[] posts, boolean hasMore
local function postsOf(me, profileId, beforeId)
    local where, params = { visible }, { me, me, me }
    if profileId then
        where[#where + 1] = 'p.`profile_id` = ?'
        params[#params + 1] = profileId
    end
    if beforeId then
        where[#where + 1] = 'p.`id` < ?'
        params[#params + 1] = beforeId
    end
    params[#params + 1] = PAGE

    local rows = MySQL.query.await(([[
        SELECT p.`id`, p.`profile_id` AS `profileId`, u.username, u.avatar, u.badge, p.kind, p.street, p.image, p.`caption`,
            UNIX_TIMESTAMP(p.`created_at`) AS `date`,
            (SELECT COUNT(*) FROM `%s` WHERE `post_id` = p.`id`) AS `likes`,
            (SELECT COUNT(*) FROM `%s` WHERE `post_id` = p.`id`) AS `comments`,
            EXISTS (SELECT 1 FROM `%s` WHERE `post_id` = p.`id` AND `profile_id` = ?) AS `liked`
        FROM `%s` p JOIN `%s` u ON u.`id` = p.`profile_id`
        %s ORDER BY p.`id` DESC LIMIT ?
    ]]):format(LIKES, COMMENTS, LIKES, POSTS, PROFILES,
        #where > 0 and 'WHERE ' .. table.concat(where, ' AND ') or ''), params) or {}

    for i = 1, #rows do
        rows[i].liked = NormalizeMessageFlag(rows[i].liked)
        rows[i].mine = rows[i].profileId == me
    end
    return rows, #rows == PAGE
end

-- Every endpoint gets the caller's profile id and a table of arguments the client chose.
---@param name string
---@param throttle integer|false Cooldown in milliseconds or false to disable.
---@param handler fun(profile: integer, data: table, source: integer): table
local function endpoint(name, throttle, handler)
    ---@param source integer
    ---@param data table
    ---@return table
    lib.callback.register('SY_SmartPhone:server:framez:' .. name, function(source, data)
        if throttle and TooSoon(source, 'framez:' .. name, throttle) then return fail('framez.errors.slow') end
        local account = sessionOf(source)
        if not account then return fail('framez.login') end
        return handler(account.id, type(data) == 'table' and data or {}, source)
    end)
end

---@param me integer
---@param data table
---@return table
endpoint('getFeed', false, function(me, data)
    local posts, more = postsOf(me, nil, toId(data.beforeId))
    return { ok = true, posts = posts, more = more }
end)

---@param me integer
---@param data table
---@return table
endpoint('getProfile', false, function(me, data)
    local profile = profileOf(me, toId(data.id) or me)
    if not profile then return fail() end
    local posts, more = postsOf(me, profile.id, toId(data.beforeId))
    return { ok = true, profile = profile, posts = posts, more = more }
end)

---@param me integer
---@param data table
---@return table
endpoint('search', false, function(me, data)
    local query = toText(data.query, 20)
    if not query then return fail() end
    local like = query:lower():gsub('[%%_\\]', '\\%0') .. '%'
    local people = MySQL.query.await(
        ('SELECT id, username, bio, displayName, avatar, badge FROM `%s` WHERE `username` LIKE ? AND `id` <> ? ORDER BY `username` LIMIT 30')
        :format(PROFILES), { like, me }) or {}
    return { ok = true, people = people }
end)

---@param me integer
---@param data table
---@param source integer
---@return table
endpoint('saveProfile', 1000, function(me, data, source)
    local username = validUsername(data.username)
    if not username then return fail('framez.errors.username') end
    local bio = toText(data.bio, BIO_LIMIT)
    if not bio then return fail() end

    local display = toText(data.displayName or '', 40)
    local avatar = capture(source, data.photoId)
    if not display or (data.photoId and not avatar) then return fail() end
    -- The unique key is the check, so two players cannot take one name at once.
    local saved, changed = pcall(MySQL.update.await,
        ('UPDATE `%s` SET username = ?, bio = ?, displayName = ?, avatar = COALESCE(NULLIF(?, ""), avatar) WHERE id = ?'):format(PROFILES), { username, bio, display, avatar or "", me })
    if not saved or changed == nil then return fail('framez.errors.taken') end
    return { ok = true }
end)

-- The client names a photo in the player's own library, never a URL.
---@param me integer
---@param data table
---@param source integer
---@return table
endpoint('createPost', 5000, function(me, data, source)
    local photoId, caption = toId(data.photoId), toText(data.caption or '', CAPTION_LIMIT)
    if not photoId or not caption then return fail() end

    local street = data.shareLocation == true and toText(data.street, 120) or ''
    if data.shareLocation == true and street == '' then return fail('framez.noStreet') end
    local image, kind = capture(source, photoId, true)
    if not IsCaptureUrl(image) then return fail('framez.errors.photo') end

    MySQL.insert.await(('INSERT INTO `%s` (profile_id, image, caption, kind, street) VALUES (?, ?, ?, ?, ?)'):format(POSTS),
        { me, image, caption, kind, street })
    return { ok = true }
end)

---@param me integer
---@param id? integer
---@return boolean?
local function postExists(me, id)
    return id and MySQL.scalar.await(('SELECT 1 FROM %s p JOIN %s u ON u.id=p.profile_id WHERE p.id=? AND ' .. visible):format(POSTS, PROFILES), { id, me, me }) ~= nil
end

---@param me integer
---@param data table
---@return table
endpoint('like', 300, function(me, data)
    local postId = toId(data.postId)
    if not postExists(me, postId) then return fail() end

    local query = data.liked == true
        and 'INSERT IGNORE INTO `%s` (`post_id`, `profile_id`) VALUES (?, ?)'
        or 'DELETE FROM `%s` WHERE `post_id` = ? AND `profile_id` = ?'
    MySQL.query.await(query:format(LIKES), { postId, me })
    return { ok = true }
end)

---@param me integer
---@param data table
---@return table
endpoint('getComments', false, function(me, data)
    local postId = toId(data.postId)
    if not postExists(me, postId) then return fail() end

    -- shortcut: the newest 100; page them if a post ever gets more.
    local rows = MySQL.query.await(([[
        SELECT c.`id`, c.`profile_id` AS `profileId`, u.username, u.avatar, u.badge, c.image, c.text,
            UNIX_TIMESTAMP(c.`created_at`) AS `date`, p.`profile_id` AS `owner`
        FROM `%s` c
        JOIN `%s` u ON u.`id` = c.`profile_id`
        JOIN `%s` p ON p.`id` = c.`post_id`
        WHERE c.`post_id` = ? ORDER BY c.`id` DESC LIMIT 100
    ]]):format(COMMENTS, PROFILES, POSTS), { postId }) or {}

    local comments = {}
    for i = #rows, 1, -1 do
        local row = rows[i]
        row.canDelete = row.profileId == me or row.owner == me
        row.owner = nil
        comments[#comments + 1] = row
    end
    return { ok = true, comments = comments }
end)

---@param me integer
---@param data table
---@param source integer
---@return table
endpoint('addComment', 2000, function(me, data, source)
    local image = attachment(source,data)
    local postId, text = toId(data.postId), toText(data.text, COMMENT_LIMIT)
    if not text or (text == '' and not image) or not postExists(me, postId) then return fail() end

    MySQL.insert.await(('INSERT INTO `%s` (post_id, profile_id, text, image) VALUES (?, ?, ?, NULLIF(?, ""))'):format(COMMENTS),
        { postId, me, text, image or "" })
    return { ok = true }
end)

---@param me integer
---@param data table
---@return table
endpoint('delete', 500, function(me, data)
    local id = toId(data.id)
    if not id then return fail() end

    if data.kind == 'comment' then
        -- The writer may remove it, and so may the owner of the post.
        local changed = MySQL.update.await(([[
            DELETE c FROM `%s` c JOIN `%s` p ON p.`id` = c.`post_id`
            WHERE c.`id` = ? AND (c.`profile_id` = ? OR p.`profile_id` = ?)
        ]]):format(COMMENTS, POSTS), { id, me, me })
        return changed > 0 and { ok = true } or fail()
    end

    local changed = MySQL.update.await(
        ('DELETE FROM `%s` WHERE `id` = ? AND `profile_id` = ?'):format(POSTS), { id, me })
    if changed == 0 then return fail() end
    MySQL.query.await(('DELETE FROM `%s` WHERE `post_id` = ?'):format(LIKES), { id })
    MySQL.query.await(('DELETE FROM `%s` WHERE `post_id` = ?'):format(COMMENTS), { id })
    return { ok = true }
end)

---@param me integer
---@param data table
---@return table
endpoint('follow', 500, function(me, data)
    local id = toId(data.id)
    if not id or id == me then return fail() end
    if data.follow == true then
        MySQL.query.await(('INSERT IGNORE INTO %s (follower_id,following_id,pending) SELECT ?,id,locked FROM %s WHERE id=?'):format(FOLLOWS,PROFILES), {me,id})
    else
        MySQL.query.await(('DELETE FROM %s WHERE follower_id=? AND following_id=?'):format(FOLLOWS), {me,id})
    end
    return {ok=true, profile=profileOf(me,id)}
end)

local person = 'u.id,u.username,u.displayName,u.avatar,u.badge,u.bio'

---@param me integer
---@param data table
---@return table
endpoint('connections', false, function(me, data)
    local id = toId(data.id)
    local requests = data.mode == 'requests'
    if not id or (requests and id ~= me) then return fail() end
    local left, right = 'following_id', 'follower_id'
    if data.mode == 'following' then left, right = right, left end
    local rows = MySQL.query.await(([[
        SELECT %s, COALESCE(m.pending, -1) AS relation
        FROM %s f JOIN %s u ON u.id=f.%s
        LEFT JOIN %s m ON m.follower_id=? AND m.following_id=u.id
        WHERE f.%s=? AND f.pending=? AND u.id>? ORDER BY u.id LIMIT 50
    ]]):format(person,FOLLOWS,PROFILES,right,FOLLOWS,left), {me,id,requests and 1 or 0,toId(data.after) or 0})
    for _, row in ipairs(rows) do
        row.followed = row.relation == 0
        row.requested = row.relation == 1
        row.mine = row.id == me
        row.relation = nil
    end
    return {ok=true, people=rows, more=#rows==50}
end)

---@param me integer
---@param data table
---@return table
endpoint('approve', 250, function(me,data)
    local id = toId(data.id)
    if not id then return fail() end
    local query = data.accept and 'UPDATE %s SET pending=0' or 'DELETE FROM %s'
    MySQL.update.await((query .. ' WHERE following_id=? AND follower_id=? AND pending=1'):format(FOLLOWS), {me,id})
    return {ok=true}
end)

---@param me integer
---@param data table
---@return table
endpoint('privacy', 500, function(me,data)
    if type(data.locked) ~= 'boolean' then return fail() end
    MySQL.update.await(('UPDATE %s SET locked=? WHERE id=?'):format(PROFILES), {data.locked,me})
    return {ok=true}
end)

---@param me integer
---@param data table
---@param source integer
---@return table
endpoint('verify', 500, function(me,data,source)
    if data.badge ~= '' then
        if not ({public=true,company=true,government=true})[data.badge] then return fail() end
        if not IsPlayerAceAllowed(source,'framez.verify') then return fail('framez.permission') end
    end
    MySQL.update.await(("UPDATE %s SET badge=NULLIF(?,'') WHERE id=?"):format(PROFILES), {data.badge,me})
    return {ok=true}
end)

---@param me integer
---@param source integer
---@return table
endpoint('accounts', false, function(me,_,source)
    local primary = selected[source].primary
    if not primary then return fail() end
    local rows = MySQL.query.await(('SELECT %s FROM %s u WHERE id=? OR owner_id=? ORDER BY id'):format(person,PROFILES), {primary,primary})
    return {ok=true,people=rows,active=me}
end)

---@param data table
---@param source integer
---@return table
endpoint('switch', 500, function(_,data,source)
    local primary = selected[source].primary
    local id = toId(data.id)
    if not primary then return fail() end
    if data.create then
        -- The unique phone key reserves two additional slots without changing existing primary keys.
        for slot=2,3 do
            local key = ('alias:%d:%d'):format(primary,slot)
            local changed = MySQL.update.await(('INSERT IGNORE INTO %s (phone,owner_id,username) VALUES (?,?,?)'):format(PROFILES),
                {key,primary,('user%08d'):format(math.random(0,99999999))})
            if changed == 1 then
                id = MySQL.scalar.await(('SELECT id FROM %s WHERE phone=?'):format(PROFILES),{key})
                break
            end
        end
    end
    if not id or not MySQL.scalar.await(('SELECT 1 FROM %s WHERE id=? AND (id=? OR owner_id=?)'):format(PROFILES),{id,primary,primary}) then return fail() end
    leave(source)
    selected[source].id = id
    remember(primary, id)
    return {ok=true}
end)

---@param me integer
---@param data table
---@param source integer
---@return table
endpoint('story', 2000, function(me,data,source)
    local caption = toText(data.caption or '', CAPTION_LIMIT)
    if not caption then return fail() end
    local src,kind = capture(source,data.photoId,true)
    if not src then return fail('framez.errors.photo') end
    MySQL.insert.await(('INSERT INTO %s (author,src,kind,caption) VALUES (?,?,?,?)'):format(STORIES),{me,src,kind,caption})
    return {ok=true}
end)

---@param me integer
---@return table
endpoint('stories', false, function(me)
    local rows = MySQL.query.await(([[
        SELECT %s,s.id AS storyId,s.src,s.kind,s.caption,UNIX_TIMESTAMP(s.created_at) AS date FROM %s s JOIN %s u ON u.id=s.author
        WHERE s.created_at > NOW() - INTERVAL 1 DAY AND %s
        ORDER BY (u.id=?) DESC,s.id DESC LIMIT 150
    ]]):format(person,STORIES,PROFILES,visible),{me,me,me})
    local live = {}
    for id in pairs(broadcasts) do
        local row = MySQL.single.await(('SELECT %s FROM %s u JOIN %s f ON f.following_id=u.id WHERE u.id=? AND f.follower_id=? AND f.pending=0'):format(person,PROFILES,FOLLOWS),{id,me})
        if row then live[#live+1]=row end
    end
    return {ok=true,stories=rows,live=live}
end)

-- A viewer watched someone else's story they are allowed to see.
---@param me integer
---@param data table
---@return table
endpoint('storySeen', false, function(me, data)
    local id = toId(data.id)
    if not id then return fail() end
    MySQL.query.await(([[
        INSERT IGNORE INTO %s (story_id, viewer)
        SELECT s.id, ? FROM %s s JOIN %s u ON u.id = s.author
        WHERE s.id = ? AND s.author <> ? AND s.created_at > NOW() - INTERVAL 1 DAY AND %s
    ]]):format(VIEWS, STORIES, PROFILES, visible), { me, id, me, me, me })
    return { ok = true }
end)

-- Who watched one of the caller's own stories, latest first.
---@param me integer
---@param data table
---@return table
endpoint('storyViewers', false, function(me, data)
    local id = toId(data.id)
    if not id or not MySQL.scalar.await(('SELECT 1 FROM %s WHERE id = ? AND author = ?'):format(STORIES), { id, me }) then
        return fail()
    end
    local rows = MySQL.query.await(([[
        SELECT %s, UNIX_TIMESTAMP(v.viewed_at) AS date FROM %s v JOIN %s u ON u.id = v.viewer
        WHERE v.story_id = ? ORDER BY v.viewed_at DESC LIMIT 200
    ]]):format(person, VIEWS, PROFILES), { id }) or {}
    return { ok = true, viewers = rows }
end)

---@param id integer
---@return string?
local function ownerPhone(id)
    return MySQL.scalar.await(('SELECT COALESCE(o.phone,p.phone) FROM %s p LEFT JOIN %s o ON o.id=p.owner_id WHERE p.id=?'):format(PROFILES,PROFILES),{id})
end

---@param me integer
---@param data table
---@param source integer
---@return table
endpoint('send', 500, function(me,data,source)
    local id, body = toId(data.id), toText(data.body or '',500)
    if not id or id==me or not body then return fail() end
    local recipient = ownerPhone(id)
    if not recipient or PhoneIsBlocked(recipient,GetOwnPhoneKey(source)) then return fail() end
    local image, mediaType = attachment(source,data,true)
    if data.photoId and not image then return fail('framez.errors.photo') end
    local post = toId(data.postId)
    if post and (not postExists(me,post) or not postExists(id,post)) then return fail('framez.unavailable') end
    if not image and not post and body=='' then return fail() end
    MySQL.insert.await(("INSERT INTO %s (sender,recipient,body,image,post_id,media_type) VALUES (?,?,?,NULLIF(?,''),NULLIF(?,0),?)"):format(DMS),{me,id,body,image or '',post or 0,mediaType or 'image'})
    PhoneLog('framez', source, 'Direct message sent')
    if recipient ~= GetOwnPhoneKey(source) then
        SendPhoneNotification(recipient, 'Framez', body ~= '' and body or 'New message', 'framez')
    end
    return {ok=true}
end)

---@param me integer
---@return table
endpoint('inbox', false, function(me)
    local rows=MySQL.query.await(([[
        SELECT %s,d.body,d.post_id AS postId,d.image,d.media_type AS mediaType,UNIX_TIMESTAMP(d.created_at) AS date
        FROM (SELECT IF(sender=?,recipient,sender) AS peer,MAX(id) AS lastId FROM %s
            WHERE (sender=? AND sender_hidden=0) OR (recipient=? AND recipient_hidden=0) GROUP BY peer) x
        JOIN %s u ON u.id=x.peer JOIN %s d ON d.id=x.lastId ORDER BY d.id DESC LIMIT 100
    ]]):format(person,DMS,PROFILES,DMS),{me,me,me})
    return {ok=true,people=rows}
end)

---@param me integer
---@param data table
---@return table
endpoint('chat', false, function(me,data)
    local id=toId(data.id)
    if not id then return fail() end
    local rows=MySQL.query.await(([[
        SELECT d.id,d.sender,d.body,d.image,d.media_type AS mediaType,d.post_id AS postId,UNIX_TIMESTAMP(d.created_at) AS date,
            p.image AS cover,p.kind,p.caption,u.username,u.avatar,u.badge
        FROM %s d LEFT JOIN %s p ON p.id=d.post_id
        LEFT JOIN %s u ON u.id=p.profile_id
        WHERE ((d.sender=? AND d.recipient=? AND d.sender_hidden=0)
        OR (d.sender=? AND d.recipient=? AND d.recipient_hidden=0))
        AND d.id < ? AND (u.id IS NULL OR %s) ORDER BY d.id DESC LIMIT 100
    ]]):format(DMS,POSTS,PROFILES,visible),{me,id,id,me,toId(data.beforeId) or 9007199254740991,me,me})
    return {ok=true,messages=rows}
end)

---@param me integer
---@param data table
---@return table
endpoint('clearChat', 500, function(me,data)
    local id=toId(data.id)
    if not id then return fail() end
    MySQL.update.await(('UPDATE %s SET sender_hidden=1 WHERE sender=? AND recipient=?'):format(DMS),{me,id})
    MySQL.update.await(('UPDATE %s SET recipient_hidden=1 WHERE sender=? AND recipient=?'):format(DMS),{id,me})
    return {ok=true}
end)

---@param target integer
---@param kind string
---@param id integer
---@param sdp table|string|nil
local function signal(target,kind,id,sdp)
    TriggerClientEvent('SY_SmartPhone:client:framez:live', target, {kind=kind,id=id,sdp=sdp})
end

-- Comments, joins, hearts and the viewer count go to the host and every viewer.
---@param room table
---@param payload table
local function tell(room,payload)
    TriggerClientEvent('SY_SmartPhone:client:framez:live', room.host, payload)
    for _,viewer in pairs(room.viewers) do TriggerClientEvent('SY_SmartPhone:client:framez:live', viewer, payload) end
end

---@param room table
---@return number
local function tellCount(room)
    local count=0
    for _ in pairs(room.viewers) do count=count+1 end
    tell(room,{kind='count',count=count})
    return count
end

---@param me integer
---@return table
local function speaker(me)
    return MySQL.single.await(('SELECT username,avatar FROM %s WHERE id=?'):format(PROFILES),{me}) or {}
end

---@param source integer Server player ID.
leave = function(source)
    for id,room in pairs(broadcasts) do
        if room.host==source then
            for _,viewer in pairs(room.viewers) do signal(viewer,'stop',id) end
            broadcasts[id]=nil
        else
            for peer,viewer in pairs(room.viewers) do
                if viewer==source then
                    room.viewers[peer]=nil
                    signal(room.host,'leave',peer)
                    tellCount(room)
                end
            end
        end
    end
end

AddEventHandler('playerDropped',function()
    leave(source)
    selected[source]=nil

end)

-- The primary profile and its switchable aliases share one phone-bound password.
---@param source integer
---@param data table
---@return table
lib.callback.register('SY_SmartPhone:server:framez:session', function(source, data)
    Citizen.Await(ready)
    local action = type(data) == 'table' and data.action
    if action == 'logout' then
        leave(source)
        selected[source] = nil
        local phone = GetOwnPhoneKey(source)
        if phone then
            MySQL.update.await(('UPDATE %s SET signed_in=NULL WHERE phone=?'):format(PROFILES), { phone })
        end
        return { ok = true }
    end
    if sessionOf(source) then return { ok = true, authenticated = true } end
    local phone = GetOwnPhoneKey(source)
    if not phone then return fail() end
    local row = MySQL.single.await(('SELECT id, username, displayName, password_hash FROM %s WHERE phone=?'):format(PROFILES), {phone})
    if action == 'check' then
        if row and not row.password_hash then
            return { ok = true, legacy = { username = row.username, displayName = row.displayName } }
        end
        return { ok = true }
    end
    if action ~= 'signup' and action ~= 'login' then return fail() end
    if TooSoon(source, 'framez:auth', 1500) then return fail('framez.errors.slow') end
    local username = validUsername(data.username)
    if not username then return fail('framez.errors.username') end
    local password = data.password
    if type(password) ~= 'string' or #password > 72 or password:find('%z') or (utf8.len(password) or 0) < 8 then
        return fail('framez.passwordRule')
    end

    local primary, id
    if action == 'signup' then
        if row and row.password_hash then return fail('framez.registered') end
        local display = toText(data.displayName, 40)
        if not display or display == '' then return fail('framez.nameRequired') end
        local hash = GetPasswordHash(password)
        if not hash or hash == '' then return fail() end
        if row then
            local ok, changed = pcall(MySQL.update.await,
                ('UPDATE %s SET username=?,displayName=?,password_hash=? WHERE id=? AND password_hash IS NULL'):format(PROFILES),
                {username,display,hash,row.id})
            if not ok or changed ~= 1 then return fail('framez.errors.taken') end
            primary = row.id
        else
            local ok, created = pcall(MySQL.insert.await,
                ('INSERT INTO %s (phone,username,displayName,password_hash) VALUES (?,?,?,?)'):format(PROFILES),
                {phone,username,display,hash})
            if not ok or not created then return fail('framez.errors.taken') end
            primary = created
        end
        id = primary
    else
        if not row or not row.password_hash or not VerifyPasswordHash(password, row.password_hash) then
            return fail('framez.invalidLogin')
        end
        primary = row.id
        id = MySQL.scalar.await(('SELECT id FROM %s WHERE username=? AND (id=? OR owner_id=?)'):format(PROFILES),
            {username,primary,primary})
        if not id then return fail('framez.invalidLogin') end
    end
    if GetOwnPhoneKey(source) ~= phone then return fail() end
    selected[source] = {phone=phone,primary=primary,id=id}
    remember(primary, id)
    return {ok=true,authenticated=true}
end)

---@param me integer
---@param data table
---@param source integer
---@return table
endpoint('live',false,function(me,data,source)
    leave(source)
    if data.stop then return {ok=true} end
    local id=toId(data.id)
    local room=id and broadcasts[id]
    local host=id and room and profileOf(me,id)
    if id and (not host or not host.followed) then return fail('framez.unavailable') end
    local config=PhoneVideoConfig(source,true)
    if not config.iceServers then return fail('framez.videoOff') end
    if id then
        if not room or broadcasts[id]~=room then return fail('framez.unavailable') end
        room.viewers[me]=source
        signal(room.host,'join',me)
        local who=speaker(me)
        tell(room,{kind='chat',username=who.username,avatar=who.avatar,joined=true})
        return {ok=true,config=config,host=host,viewers=tellCount(room),hearts=room.hearts}
    end
    broadcasts[me]={host=source,viewers={},hearts=0}
    return {ok=true,config=config}
end)

-- A comment or a heart on a live video, from its host or a viewer.
---@param me integer
---@param data table
---@param source integer
---@return table
endpoint('liveSay',400,function(me,data,source)
    local id=toId(data.id) or me
    local room=id and broadcasts[id]
    if not room or (room.host~=source and room.viewers[me]~=source) then return fail('framez.unavailable') end
    if data.heart==true then
        room.hearts=room.hearts+1
        tell(room,{kind='heart',hearts=room.hearts})
        return {ok=true}
    end
    local text=toText(data.text,120)
    if not text or text=='' then return fail() end
    local who=speaker(me)
    tell(room,{kind='chat',username=who.username,avatar=who.avatar,text=text})
    return {ok=true}
end)

---@param me integer
---@param data table
---@param source integer
---@return table
endpoint('relay',false,function(me,data,source)
    local id=toId(data.id)
    if not id or type(data.sdp)~='string' or #data.sdp>20000 then return fail() end
    local room=broadcasts[me]
    if room and room.host==source and room.viewers[id] then
        signal(room.viewers[id],'offer',me,data.sdp)
    elseif broadcasts[id] and broadcasts[id].viewers[me]==source then
        signal(broadcasts[id].host,'answer',me,data.sdp)
    else
        return fail()
    end
    return {ok=true}
end)
