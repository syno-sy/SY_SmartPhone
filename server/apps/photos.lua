local MEDIA_TABLE = 'sy_smartphone_media'
local ALBUMS_TABLE = 'sy_smartphone_albums'
local ALBUM_PHOTOS_TABLE = 'sy_smartphone_album_photos'

---@param src integer Server player ID.
---@return string?
local function getPlayerIdentifier(src)
    return SySmartPhone and SySmartPhone.GetPlayerIdentifier(src) or nil
end

local toCleanString = ToCleanString
local toOptionalString = ToOptionalString

CreateThread(function()
    MySQL.query.await([[
        CREATE TABLE IF NOT EXISTS `sy_smartphone_media` (
            `id` INT(11) NOT NULL AUTO_INCREMENT,
            `identifier` VARCHAR(64) NOT NULL,
            `src` TEXT NOT NULL,
            `type` VARCHAR(20) NOT NULL DEFAULT 'image',
            `source` VARCHAR(32) DEFAULT 'other',
            `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            INDEX `idx_identifier` (`identifier`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ]])
    EnsureColumns(MEDIA_TABLE, { favourite = 'TINYINT(1) NOT NULL DEFAULT 0' })
    MySQL.query.await([[
        CREATE TABLE IF NOT EXISTS `sy_smartphone_albums` (
            `id` INT(11) NOT NULL AUTO_INCREMENT,
            `identifier` VARCHAR(64) NOT NULL,
            `name` VARCHAR(120) NOT NULL,
            `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            INDEX `idx_identifier` (`identifier`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ]])
    MySQL.query.await([[
        CREATE TABLE IF NOT EXISTS `sy_smartphone_album_photos` (
            `album_id` INT(11) NOT NULL,
            `media_id` INT(11) NOT NULL,
            PRIMARY KEY (`album_id`, `media_id`),
            FOREIGN KEY (`album_id`) REFERENCES `sy_smartphone_albums` (`id`) ON DELETE CASCADE,
            FOREIGN KEY (`media_id`) REFERENCES `sy_smartphone_media` (`id`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ]])
end)

---@param v any
---@return string
local function normalizeMediaType(v)
    local t = toCleanString(v)
    if t == 'video' then return 'video' end
    return 'image'
end

---@param v any
---@return string
local function normalizeMediaSource(v)
    local t = toCleanString(v)
    if t == 'camera' or t == 'messages' or t == 'instagram' then return t end
    return 'other'
end

--- Save a capture to the current character’s photo library.
---@param player integer
---@param url string
---@param mediaType string
---@param mediaSource? string
---@return boolean
local function addMedia(player, url, mediaType, mediaSource)
    local identifier = getPlayerIdentifier(player)
    if not identifier then return false end

    local normalizedUrl = toOptionalString(url, 2048)
    if not normalizedUrl then return false end

    local id = MySQL.insert.await(
        'INSERT INTO `' .. MEDIA_TABLE .. '` (`identifier`, `src`, `type`, `source`) VALUES (?, ?, ?, ?)',
        {
            identifier,
            normalizedUrl,
            normalizeMediaType(mediaType),
            normalizeMediaSource(mediaSource),
        }
    )
    if not id then return false end

    if getPlayerIdentifier(player) == identifier then
        TriggerClientEvent('SY_SmartPhone:client:photos:MediaAdded', player)
    end

    return true
end

---@param player integer
---@param url string
---@param kind string
---@return boolean
lib.callback.register('SY_SmartPhone:server:photos:SaveCapture', function(player, url, kind)
    if kind ~= 'image' and kind ~= 'video' then return false end
    if not IsCaptureUrl(url) then return false end
    if TooSoon(player, 'cameraSave', 1000) then return false end

    return addMedia(player, url, kind, 'camera')
end)

---@param player integer
---@param url string
---@param mediaType string
---@return boolean
lib.callback.register('SY_SmartPhone:server:photos:AddMediaByUrl', function(player, url, mediaType)
    return addMedia(player, url, mediaType, 'other')
end)

-- A database time as the web UI expects it ("2026-12-09T10:00:00").
local toIsoTime = NormalizeTimestamp

---@param identifier string Persistent owner key.
---@param albumId integer
---@return boolean
local function ownsAlbum(identifier, albumId)
    return MySQL.single.await('SELECT `id` FROM `' .. ALBUMS_TABLE .. '` WHERE `id` = ? AND `identifier` = ?',
        { albumId, identifier }) ~= nil
end

---@param source integer
---@return table[]
function SySmartPhone.GetMedia(source)
    local identifier = getPlayerIdentifier(source)
    if not identifier then return {} end

    local rows = MySQL.query.await(
        'SELECT `id`, `src`, `type`, `source`, `favourite`, `created_at` FROM `' ..
        MEDIA_TABLE .. '` WHERE `identifier` = ? ORDER BY `created_at` DESC', { identifier })
    if type(rows) ~= 'table' then return {} end

    local media = {}
    for _, r in ipairs(rows) do
        media[#media + 1] = {
            id = tostring(r.id),
            src = tostring(r.src or ''),
            type = r.type == 'video' and 'video' or 'image',
            source = toCleanString(r.source) or 'other',
            favourite = tonumber(r.favourite) == 1,
            createdAt = toIsoTime(r.created_at),
        }
    end
    return media
end

lib.callback.register('SY_SmartPhone:server:photos:GetMedia', SySmartPhone.GetMedia)

---@param source integer
---@return table[]
lib.callback.register('SY_SmartPhone:server:photos:GetAlbums', function(source)
    local identifier = getPlayerIdentifier(source)
    if not identifier then return {} end

    local rows = MySQL.query.await(([[
        SELECT albums.id, albums.name, albums.created_at, links.media_id
        FROM `%s` AS albums
        LEFT JOIN `%s` AS links ON links.album_id = albums.id
        WHERE albums.identifier = ?
        ORDER BY albums.created_at DESC, albums.id DESC, links.media_id
    ]]):format(ALBUMS_TABLE, ALBUM_PHOTOS_TABLE), { identifier })
    if type(rows) ~= 'table' then return {} end

    local albums = {}
    local album
    for _, row in ipairs(rows) do
        local id = tostring(row.id)
        if not album or album.id ~= id then
            album = {
                id = id,
                name = tostring(row.name or ''),
                photoIds = {},
                createdAt = toIsoTime(row.created_at),
            }
            albums[#albums + 1] = album
        end
        if row.media_id then
            album.photoIds[#album.photoIds + 1] = tostring(row.media_id)
        end
    end
    return albums
end)

---@param source integer
---@param name string
---@return string?
lib.callback.register('SY_SmartPhone:server:photos:CreateAlbum', function(source, name)
    local identifier = getPlayerIdentifier(source)
    if not identifier then return nil end

    local albumName = toOptionalString(name, 120)
    if not albumName then return nil end

    local id = MySQL.insert.await('INSERT INTO `' .. ALBUMS_TABLE .. '` (`identifier`, `name`) VALUES (?, ?)',
        { identifier, albumName })
    return id and tostring(id) or nil
end)

---@param source integer
---@param albumId integer
---@param photoIds table
---@return boolean
lib.callback.register('SY_SmartPhone:server:photos:AddPhotosToAlbum', function(source, albumId, photoIds)
    if type(photoIds) ~= 'table' then return false end

    local identifier = getPlayerIdentifier(source)
    if not identifier then return false end

    local aid = tonumber(albumId)
    if not aid or aid < 1 then return false end

    if not ownsAlbum(identifier, aid) then return false end

    for _, pid in ipairs(photoIds) do
        local mid = tonumber(pid)
        if mid and mid >= 1 then
            local mediaOwner = MySQL.single.await(
                'SELECT `id` FROM `' .. MEDIA_TABLE .. '` WHERE `id` = ? AND `identifier` = ?', { mid, identifier })
            if mediaOwner then
                MySQL.insert.await(
                    'INSERT IGNORE INTO `' .. ALBUM_PHOTOS_TABLE .. '` (`album_id`, `media_id`) VALUES (?, ?)',
                    { aid, mid })
            end
        end
    end
    return true
end)

---@param source integer
---@param albumId integer
---@param photoId integer
---@return boolean
lib.callback.register('SY_SmartPhone:server:photos:RemovePhotoFromAlbum', function(source, albumId, photoId)
    local identifier = getPlayerIdentifier(source)
    if not identifier then return false end

    local aid = tonumber(albumId)
    local mid = tonumber(photoId)
    if not aid or aid < 1 or not mid or mid < 1 then return false end

    if not ownsAlbum(identifier, aid) then return false end

    MySQL.update.await('DELETE FROM `' .. ALBUM_PHOTOS_TABLE .. '` WHERE `album_id` = ? AND `media_id` = ?', { aid, mid })
    return true
end)

---@param source integer
---@param albumId integer
---@return boolean
lib.callback.register('SY_SmartPhone:server:photos:DeleteAlbum', function(source, albumId)
    local identifier = getPlayerIdentifier(source)
    if not identifier then return false end

    local aid = tonumber(albumId)
    if not aid or aid < 1 then return false end

    MySQL.update.await('DELETE FROM `' .. ALBUMS_TABLE .. '` WHERE `id` = ? AND `identifier` = ?', { aid, identifier })
    return true
end)

---@param player integer
---@param targetServerId integer
---@param mediaUrl string
---@param mediaType string
---@return boolean
lib.callback.register('SY_SmartPhone:server:photos:ShareMediaToPlayer', function(player, targetServerId, mediaUrl, mediaType)
    local target = tonumber(targetServerId)
    if not target or not CanShareWith(player, target) then return false end

    local url = toOptionalString(mediaUrl, 2048)
    if not url then return false end

    local item = { url = url, type = normalizeMediaType(mediaType) }
    return OfferSDrop(player, target, 'photo', item, function()
        addMedia(target, item.url, item.type, 'other')
    end)
end)

---@param source integer
---@param mediaId integer
---@return boolean
lib.callback.register('SY_SmartPhone:server:photos:DeleteMedia', function(source, mediaId)
    local identifier = getPlayerIdentifier(source)
    if not identifier then return false end

    local mid = tonumber(mediaId)
    if not mid or mid < 1 then return false end

    MySQL.update.await('DELETE FROM `' .. MEDIA_TABLE .. '` WHERE `id` = ? AND `identifier` = ?', { mid, identifier })
    return true
end)

---@param source integer
---@param mediaIds table
---@param favourite boolean
---@return boolean
lib.callback.register('SY_SmartPhone:server:photos:SetFavourite', function(source, mediaIds, favourite)
    if type(mediaIds) ~= 'table' or #mediaIds > 500 then return false end

    local identifier = getPlayerIdentifier(source)
    if not identifier then return false end

    local value = favourite == true and 1 or 0
    for _, id in ipairs(mediaIds) do
        local mid = tonumber(id)
        if mid and mid >= 1 then
            MySQL.update.await(
                'UPDATE `' .. MEDIA_TABLE .. '` SET `favourite` = ? WHERE `id` = ? AND `identifier` = ?',
                { value, mid, identifier })
        end
    end
    return true
end)
