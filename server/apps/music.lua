local cfg = Config.Music
if not cfg.Enabled then
    return
end

local ready = false
MySQL.ready(function()
    MySQL.query.await([[CREATE TABLE IF NOT EXISTS sy_phone_music_lists (
 id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, owner VARCHAR(64) NOT NULL, title VARCHAR(96) NOT NULL,
 cover TEXT, songs LONGTEXT NOT NULL, revision INT DEFAULT 0, INDEX(owner)
 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4]])
    MySQL.query.await([[CREATE TABLE IF NOT EXISTS sy_phone_music_likes (
 owner VARCHAR(64) NOT NULL, list_id INT UNSIGNED NOT NULL, PRIMARY KEY(owner,list_id),
 FOREIGN KEY(list_id) REFERENCES sy_phone_music_lists(id) ON DELETE CASCADE
 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4]])
    MySQL.query.await([[CREATE TABLE IF NOT EXISTS sy_phone_music_tracks (
 owner VARCHAR(64) NOT NULL, url_hash BINARY(32) NOT NULL, song TEXT NOT NULL,
 added TIMESTAMP DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(owner,url_hash)
 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4]])
    ready = true
end)

---@param value any
---@return string?
local function https(value)
    if type(value) == 'string' and #value <= 1024 and value:match('^https://[%w%.%-]+/[^%s]+$') then
        return value
    end
end

---@param raw any
---@return table?
local function track(raw)
    if type(raw) ~= 'table' then
        return
    end
    local url = https(raw.url)
    local title = ToStrictString(raw.title, 120)
    local artist = ToStrictString(raw.artist, 96) or ''
    if not url or not title or PhoneTextBlocked('music', title .. ' ' .. artist) then
        return
    end
    local id = url:match('^https://youtu%.be/([%w_%-]+)$')
    if id and #id ~= 11 then
        return
    end
    return { url = url, title = title, artist = artist, artwork = https(raw.artwork), video = id }
end

---@param owner string
---@return table
local function library(owner)
    local lists = MySQL.query.await(
        [[SELECT p.id,p.title,p.cover,p.owner,p.songs,
            COALESCE(r.likes,0) AS likes, (mine.owner IS NOT NULL) AS liked
        FROM sy_phone_music_lists p
        LEFT JOIN (SELECT list_id,COUNT(*) AS likes FROM sy_phone_music_likes GROUP BY list_id) r
            ON r.list_id=p.id
        LEFT JOIN sy_phone_music_likes mine ON mine.list_id=p.id AND mine.owner=?
        WHERE p.owner=? OR mine.owner IS NOT NULL OR p.id IN (
            SELECT id FROM (
                SELECT l.id FROM sy_phone_music_lists l LEFT JOIN sy_phone_music_likes k ON k.list_id=l.id
                GROUP BY l.id ORDER BY COUNT(k.owner) DESC,l.id DESC LIMIT 50
            ) popular
        )
        ORDER BY likes DESC,p.id DESC]],
        { owner, owner }
    )
    local keys = {}
    for _, row in ipairs(lists) do
        keys[#keys + 1] = row.owner
    end
    local profiles = GetPhoneProfiles(keys)
    for _, row in ipairs(lists) do
        row.author = (profiles[row.owner] or {}).name
        row.mine = row.owner == owner
        row.owner = nil
        row.liked = row.liked == 1 or row.liked == true
        row.songs = SySmartPhone.DecodeJsonTable(row.songs) or {}
    end
    local liked = {}
    for _, row in
        ipairs(MySQL.query.await('SELECT song FROM sy_phone_music_tracks WHERE owner=? ORDER BY added DESC', { owner }))
    do
        liked[#liked + 1] = SySmartPhone.DecodeJsonTable(row.song)
    end
    return { lists = lists, liked = liked }
end

---@param src integer
---@param data table
---@return table
lib.callback.register('SY_SmartPhone:music', function(src, data)
    local owner = GetOwnPhoneKey(src)
    if
        not ready
        or not owner
        or type(data) ~= 'table'
        or PhoneBatteryIsDead(src)
        or PhoneQuick(src, 'airplaneMode')
        or TooSoon(src, 'music', 100)
    then
        return { error = 'error' }
    end
    local action, id = data.action, ToPositiveInt(data.id)
    if action == 'create' or action == 'rename' then
        local title = ToStrictString(data.title, 64)
        if not title or PhoneTextBlocked('music', title) then
            return { error = 'invalid' }
        end
        if action == 'create' then
            MySQL.insert.await("INSERT INTO sy_phone_music_lists(owner,title,songs) VALUES (?,?,'[]')", { owner, title })
        elseif id then
            MySQL.update.await('UPDATE sy_phone_music_lists SET title=? WHERE id=? AND owner=?', { title, id, owner })
        end
    elseif action == 'heart' then
        local song = track(data.song)
        if not song then
            return { error = 'invalid' }
        end
        if data.on == true then
            MySQL.insert.await(
                'INSERT IGNORE INTO sy_phone_music_tracks(owner,url_hash,song) VALUES (?,UNHEX(SHA2(?,256)),?)',
                { owner, song.url, json.encode(song) }
            )
        else
            MySQL.update.await(
                'DELETE FROM sy_phone_music_tracks WHERE owner=? AND url_hash=UNHEX(SHA2(?,256))',
                { owner, song.url }
            )
        end
    elseif id and action == 'favorite' then
        if data.on == true then
            MySQL.insert.await(
                'INSERT IGNORE INTO sy_phone_music_likes(owner,list_id) SELECT ?,id FROM sy_phone_music_lists WHERE id=?',
                { owner, id }
            )
        else
            MySQL.update.await('DELETE FROM sy_phone_music_likes WHERE owner=? AND list_id=?', { owner, id })
        end
    elseif id and action == 'delete' then
        MySQL.update.await('DELETE FROM sy_phone_music_lists WHERE id=? AND owner=?', { id, owner })
    elseif id and action == 'cover' then
        local url = https(data.cover)
            or (type(data.cover) == 'string' and data.cover:match('^%./img/backgrounds/[%w_%-]+%.webp$'))
        if not url then
            return { error = 'invalid' }
        end
        MySQL.update.await('UPDATE sy_phone_music_lists SET cover=? WHERE id=? AND owner=?', { url, id, owner })
    elseif id and (action == 'add' or action == 'remove') then
        local row =
            MySQL.single.await('SELECT songs,revision FROM sy_phone_music_lists WHERE owner=? AND id=?', { owner, id })
        local song = track(data.song)
        if not row or not song then
            return { error = 'invalid' }
        end
        local songs = SySmartPhone.DecodeJsonTable(row.songs) or {}
        for i, item in ipairs(songs) do
            if item.url == song.url then
                if action == 'add' then
                    return { error = 'duplicate' }
                end
                table.remove(songs, i)
                break
            end
        end
        if action == 'add' then
            if #songs >= cfg.MaxSongsPerPlaylist then
                return { error = 'full' }
            end
            songs[#songs + 1] = song
        end
        if
            MySQL.update.await(
                'UPDATE sy_phone_music_lists SET songs=?,revision=revision+1 WHERE id=? AND owner=? AND revision=?',
                { json.encode(songs), id, owner, row.revision }
            ) ~= 1
        then
            return { error = 'error' }
        end
    elseif action ~= 'view' then
        return { error = 'invalid' }
    end
    return library(owner)
end)

local playing = {}
local previous = {}
---@param data table?
RegisterNetEvent('SY_SmartPhone:musicSpeaker', function(data)
    local src = source
    if not data then
        playing[src] = nil
        return
    end
    if TooSoon(src, 'musicSpeaker', 100) or type(data) ~= 'table' or not GetOwnPhoneKey(src) then
        return
    end
    local url = https(data.url)
    if not url then
        return
    end
    local host = url:match('^https://([^/]+)/')
    -- A YouTube song is shared only as the app's own short link: https://youtu.be/<11-character id>.
    local allowed = cfg.SpeakerYouTube == true and #url == 28 and url:match('^https://youtu%.be/[%w_%-]+$') ~= nil
    for _, name in ipairs(cfg.SpeakerHosts) do
        if host == name then
            allowed = true
        end
    end
    if allowed then
        playing[src] = {
            url = url,
            volume = ClampVolume(data.volume),
            position = math.max(0, math.min(86400, tonumber(data.position) or 0)),
            stamp = GetGameTimer(),
        }
    end
end)

---@param src integer
AddEventHandler('SY_SmartPhone:sessionEnded', function(src)
    playing[src] = nil
    previous[src] = nil
end)

CreateThread(function()
    while true do
        Wait(cfg.ServerUpdateInterval)
        local current = {}
        local now = GetGameTimer()
        for src, item in pairs(playing) do
            local age = now - item.stamp
            if
                age > cfg.ServerUpdateInterval * 3
                or PhoneBatteryIsDead(src)
                or PhoneQuick(src, 'airplaneMode')
            then
                playing[src] = nil
            else
                for _, target in ipairs(SySmartPhone.SoundListeners(src, cfg.Distance)) do
                    current[target] = current[target] or {}
                    table.insert(
                        current[target],
                        { src = src, url = item.url, volume = item.volume, position = item.position + age / 1000 }
                    )
                end
            end
        end
        for target in pairs(previous) do
            if not current[target] then
                TriggerClientEvent('SY_SmartPhone:musicNearby', target, {})
            end
        end
        for target, items in pairs(current) do
            TriggerClientEvent('SY_SmartPhone:musicNearby', target, items)
        end
        previous = current
    end
end)
