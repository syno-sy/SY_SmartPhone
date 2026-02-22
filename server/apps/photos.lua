local MEDIA_TABLE = 'sy_smartphone_media'
local ALBUMS_TABLE = 'sy_smartphone_albums'
local ALBUM_PHOTOS_TABLE = 'sy_smartphone_album_photos'

local function getPlayerIdentifier(src)
    return SySmartPhone and SySmartPhone.GetPlayerIdentifier(src) or nil
end

local function toCleanString(value)
    if value == nil then return nil end
    local text = tostring(value):gsub('^%s+', ''):gsub('%s+$', '')
    return text ~= '' and text or nil
end

local function toOptionalString(value, maxLen)
    local text = toCleanString(value)
    if not text then return nil end
    if type(maxLen) == 'number' and maxLen > 0 and #text > maxLen then
        text = text:sub(1, maxLen)
    end
    return text
end

CreateThread(function()
    MySQL.query([[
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
    MySQL.query([[
        CREATE TABLE IF NOT EXISTS `sy_smartphone_albums` (
            `id` INT(11) NOT NULL AUTO_INCREMENT,
            `identifier` VARCHAR(64) NOT NULL,
            `name` VARCHAR(120) NOT NULL,
            `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            INDEX `idx_identifier` (`identifier`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ]])
    MySQL.query([[
        CREATE TABLE IF NOT EXISTS `sy_smartphone_album_photos` (
            `album_id` INT(11) NOT NULL,
            `media_id` INT(11) NOT NULL,
            PRIMARY KEY (`album_id`, `media_id`),
            FOREIGN KEY (`album_id`) REFERENCES `sy_smartphone_albums` (`id`) ON DELETE CASCADE,
            FOREIGN KEY (`media_id`) REFERENCES `sy_smartphone_media` (`id`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ]])
end)

local function normalizeMediaType(v)
    local t = toCleanString(v)
    if t == 'video' then return 'video' end
    return 'image'
end

local function normalizeMediaSource(v)
    local t = toCleanString(v)
    if t == 'camera' or t == 'messages' or t == 'instagram' then return t end
    return 'other'
end

-- Add media from external sources (camera, messages, etc.)
RegisterNetEvent('SY_SmartPhone:server:AddMedia', function(src_url, mediaType, mediaSource)
    local src = source
    local identifier = getPlayerIdentifier(src)
    if not identifier then return end

    local url = toOptionalString(src_url, 2048)
    if not url then return end

    local mType = normalizeMediaType(mediaType or 'image')
    local mSource = normalizeMediaSource(mediaSource or 'other')

    MySQL.insert('INSERT INTO `' .. MEDIA_TABLE .. '` (`identifier`, `src`, `type`, `source`) VALUES (?, ?, ?, ?)', {
        identifier,
        url,
        mType,
        mSource,
    })
    TriggerClientEvent('SY_SmartPhone:client:photos:MediaAdded', src)
end)

lib.callback.register('SY_SmartPhone:server:photos:GetMedia', function(source)
    local identifier = getPlayerIdentifier(source)
    if not identifier then return {} end

    local rows = MySQL.query.await(
        'SELECT `id`, `src`, `type`, `source`, `created_at` FROM `' ..
        MEDIA_TABLE .. '` WHERE `identifier` = ? ORDER BY `created_at` DESC', { identifier })
    if type(rows) ~= 'table' then return {} end

    local media = {}
    for _, r in ipairs(rows) do
        media[#media + 1] = {
            id = tostring(r.id),
            src = tostring(r.src or ''),
            type = r.type == 'video' and 'video' or 'image',
            source = toCleanString(r.source) or 'other',
            createdAt = r.created_at and tostring(r.created_at):gsub(' ', 'T') or os.date('!%Y-%m-%dT%H:%M:%SZ'),
        }
    end
    return media
end)

lib.callback.register('SY_SmartPhone:server:photos:GetAlbums', function(source)
    local identifier = getPlayerIdentifier(source)
    if not identifier then return {} end

    local rows = MySQL.query.await(
        'SELECT `id`, `name`, `created_at` FROM `' ..
        ALBUMS_TABLE .. '` WHERE `identifier` = ? ORDER BY `created_at` DESC',
        { identifier })
    if type(rows) ~= 'table' then return {} end

    local albums = {}
    for _, r in ipairs(rows) do
        local aid = r.id
        local photoRows = MySQL.query.await('SELECT `media_id` FROM `' .. ALBUM_PHOTOS_TABLE .. '` WHERE `album_id` = ?',
            { aid })
        local photoIds = {}
        if type(photoRows) == 'table' then
            for _, pr in ipairs(photoRows) do
                photoIds[#photoIds + 1] = tostring(pr.media_id)
            end
        end

        albums[#albums + 1] = {
            id = tostring(aid),
            name = tostring(r.name or ''),
            photoIds = photoIds,
            createdAt = r.created_at and tostring(r.created_at):gsub(' ', 'T') or os.date('!%Y-%m-%dT%H:%M:%SZ'),
        }
    end
    return albums
end)

lib.callback.register('SY_SmartPhone:server:photos:CreateAlbum', function(source, name)
    local identifier = getPlayerIdentifier(source)
    if not identifier then return nil end

    local albumName = toOptionalString(name, 120)
    if not albumName then return nil end

    local id = MySQL.insert.await('INSERT INTO `' .. ALBUMS_TABLE .. '` (`identifier`, `name`) VALUES (?, ?)',
        { identifier, albumName })
    return id and tostring(id) or nil
end)

lib.callback.register('SY_SmartPhone:server:photos:AddPhotosToAlbum', function(source, albumId, photoIds)
    local identifier = getPlayerIdentifier(source)
    if not identifier then return false end

    local aid = tonumber(albumId)
    if not aid or aid < 1 then return false end

    local owner = MySQL.single.await('SELECT `id` FROM `' .. ALBUMS_TABLE .. '` WHERE `id` = ? AND `identifier` = ?',
        { aid, identifier })
    if not owner then return false end

    for _, pid in ipairs(photoIds or {}) do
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

lib.callback.register('SY_SmartPhone:server:photos:RemovePhotoFromAlbum', function(source, albumId, photoId)
    local identifier = getPlayerIdentifier(source)
    if not identifier then return false end

    local aid = tonumber(albumId)
    local mid = tonumber(photoId)
    if not aid or aid < 1 or not mid or mid < 1 then return false end

    local owner = MySQL.single.await('SELECT `id` FROM `' .. ALBUMS_TABLE .. '` WHERE `id` = ? AND `identifier` = ?',
        { aid, identifier })
    if not owner then return false end

    MySQL.update.await('DELETE FROM `' .. ALBUM_PHOTOS_TABLE .. '` WHERE `album_id` = ? AND `media_id` = ?', { aid, mid })
    return true
end)

lib.callback.register('SY_SmartPhone:server:photos:DeleteAlbum', function(source, albumId)
    local identifier = getPlayerIdentifier(source)
    if not identifier then return false end

    local aid = tonumber(albumId)
    if not aid or aid < 1 then return false end

    MySQL.update.await('DELETE FROM `' .. ALBUMS_TABLE .. '` WHERE `id` = ? AND `identifier` = ?', { aid, identifier })
    return true
end)

RegisterNetEvent('SY_SmartPhone:server:ShareMediaToPlayer', function(targetServerId, mediaUrl, mediaType)
    local src = source
    local target = tonumber(targetServerId)
    if not target or target < 1 then return end

    local url = toOptionalString(mediaUrl, 2048)
    if not url then return end

    local mType = normalizeMediaType(mediaType or 'image')
    local targetIdentifier = getPlayerIdentifier(target)
    if not targetIdentifier then return end

    MySQL.insert('INSERT INTO `' .. MEDIA_TABLE .. '` (`identifier`, `src`, `type`, `source`) VALUES (?, ?, ?, ?)', {
        targetIdentifier,
        url,
        mType,
        'other',
    })
    TriggerClientEvent('SY_SmartPhone:client:photos:MediaAdded', target)
end)

lib.callback.register('SY_SmartPhone:server:photos:DeleteMedia', function(source, mediaId)
    local identifier = getPlayerIdentifier(source)
    if not identifier then return false end

    local mid = tonumber(mediaId)
    if not mid or mid < 1 then return false end

    MySQL.update.await('DELETE FROM `' .. MEDIA_TABLE .. '` WHERE `id` = ? AND `identifier` = ?', { mid, identifier })
    return true
end)
