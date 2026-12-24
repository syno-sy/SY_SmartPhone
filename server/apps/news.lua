local options = Config.News
local ready = false
local jobs = {}
for _, job in ipairs(options.Jobs) do jobs[job] = true end
local viewed = {}

MySQL.ready(function()
    MySQL.query.await([[
        CREATE TABLE IF NOT EXISTS sy_phone_news_articles (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            owner VARCHAR(100) NOT NULL,
            phone VARCHAR(50),
            author VARCHAR(100) NOT NULL,
            title VARCHAR(120) NOT NULL,
            body TEXT NOT NULL,
            photos TEXT NOT NULL,
            video VARCHAR(11),
            breaking BOOLEAN NOT NULL DEFAULT FALSE,
            views INT UNSIGNED NOT NULL DEFAULT 0,
            created INT UNSIGNED NOT NULL,
            INDEX (owner)
        ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
    ]])
    MySQL.query.await([[
        CREATE TABLE IF NOT EXISTS sy_phone_news_likes (
            article INT UNSIGNED NOT NULL,
            owner VARCHAR(100) NOT NULL,
            PRIMARY KEY (article, owner)
        ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
    ]])
    ready = true
end)

---@param src integer
AddEventHandler('SY_SmartPhone:sessionEnded', function(src) viewed[src] = nil end)

---@param src integer
---@return boolean
local function isAdmin(src)
    return options.AdminCanPost == true and Framework.IsAdmin(src, 'sy_phone.news.publish')
end

---@param src integer
---@return boolean
local function canPost(src)
    local character = Framework.PhoneCharacter(src)
    return character ~= nil and jobs[character.job] == true or isAdmin(src)
end

--- Notifies every other online phone of a breaking article.
---@param src integer
---@param title string
local function broadcast(src, title)
    local heading = Locale.t('news.breaking')
    for _, id in ipairs(GetPlayers()) do
        local target = tonumber(id)
        local phone = target and target ~= src and SySmartPhone.GetPhoneBySource(target)
        if phone then SendPhoneNotification(phone, heading, title, 'news') end
    end
end

---@param src integer
---@param owner string
---@param data table
---@return string? reason
local function save(src, owner, data)
    if not canPost(src) then return 'news.noPermission' end
    local title = ToStrictString(data.title)
    local body = ToStrictString(data.body)
    local photos = CaptureList(data.photos, options.MaxPhotos)
    local video = ToStrictString(data.video)
    if not title or (utf8.len(title) or 121) > 120 or not body or #body > 8000 then return 'news.invalidText' end
    if not photos then return 'news.invalidPhotos' end
    if video and not (#video == 11 and video:match('^[%w_-]+$')) then return 'news.invalidVideo' end
    if PhoneTextBlocked('news', title .. ' ' .. body) then return 'news.blockedText' end
    local id = tonumber(data.id)
    if id then
        local changed = MySQL.update.await([[
            UPDATE sy_phone_news_articles SET title = ?, body = ?, photos = ?, video = ?
            WHERE id = ? AND (owner = ? OR ?)
        ]], { title, body, json.encode(photos), video, id, owner, isAdmin(src) })
        if changed ~= 1 then return 'news.saveFailed' end
        PhoneLog('news', src, ('Edited article #%d: %s'):format(id, title))
        return
    end
    if TooSoon(src, 'newsPublish', 5000) then return 'news.tooFast' end
    local breaking = data.breaking == true
    if breaking and TooSoon(src, 'newsBreaking', options.BreakingCooldownMinutes * 60000) then
        return 'news.breakingCooldown'
    end
    MySQL.insert.await([[
        INSERT INTO sy_phone_news_articles (owner, phone, author, title, body, photos, video, breaking, created)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ]], { owner, GetOwnPhoneKey(src), (Framework.PhoneCharacter(src) or {}).name or SySmartPhone.GetPlayerName(src), title, body, json.encode(photos), video,
        breaking, os.time() })
    PhoneLog('news', src, (breaking and 'Published breaking: %s' or 'Published: %s'):format(title))
    if breaking then broadcast(src, title) end
end

---@param src integer
---@param data table
---@return table
lib.callback.register('SY_SmartPhone:news', function(src, data)
    if not ready or type(data) ~= 'table' then return { error = true } end
    local owner = Framework.PhoneCharacterId(src)
    if not owner or TooSoon(src, 'news', 200) then return { error = true } end
    local id = tonumber(data.id)
    local reason

    if data.action == 'save' then
        reason = save(src, owner, data)
    elseif data.action == 'delete' and id then
        if MySQL.update.await('DELETE FROM sy_phone_news_articles WHERE id = ? AND (owner = ? OR ?)',
                { id, owner, isAdmin(src) }) == 1 then
            MySQL.update.await('DELETE FROM sy_phone_news_likes WHERE article = ?', { id })
            PhoneLog('news', src, ('Deleted article #%d'):format(id))
        else
            reason = 'news.saveFailed'
        end
    elseif data.action == 'like' and id then
        if MySQL.update.await('DELETE FROM sy_phone_news_likes WHERE article = ? AND owner = ?', { id, owner }) == 0 then
            MySQL.insert.await([[
                INSERT IGNORE INTO sy_phone_news_likes (article, owner)
                SELECT id, ? FROM sy_phone_news_articles WHERE id = ?
            ]], { owner, id })
        end
    elseif data.action == 'view' and id then
        local seen = viewed[src] or {}
        viewed[src] = seen
        if not seen[id] then
            seen[id] = true
            MySQL.update.await('UPDATE sy_phone_news_articles SET views = views + 1 WHERE id = ?', { id })
        end
    end

    local rows = MySQL.query.await([[
        SELECT a.id, a.phone, a.author, a.title, a.body, a.photos, a.video, a.breaking, a.views, a.created,
            a.owner = ? AS mine, COUNT(l.owner) AS likes, COALESCE(MAX(l.owner = ?), 0) AS liked
        FROM sy_phone_news_articles a LEFT JOIN sy_phone_news_likes l ON l.article = a.id
        GROUP BY a.id ORDER BY a.id DESC LIMIT 100
    ]], { owner, owner })
    local phones = {}
    for i, row in ipairs(rows) do phones[i] = row.phone end
    local profiles = GetPhoneProfiles(phones)
    local admin = isAdmin(src)
    for _, row in ipairs(rows) do
        local profile = profiles[ToPhoneKey(row.phone)]
        row.phone = nil -- the byline shows the photo, never the number
        row.avatar = profile and profile.avatar
        row.photos = json.decode(row.photos) or {}
        row.breaking = row.breaking == true or row.breaking == 1
        row.mine = row.mine == 1 or admin
        row.liked = row.liked == 1
    end
    return { articles = rows, canPost = canPost(src), maxPhotos = options.MaxPhotos, error = reason ~= nil, reason = reason }
end)
