---@param action string
---@param ... any
---@return table|boolean|string|nil
local function callPhotos(action, ...)
    local ok, result = pcall(lib.callback.await, 'SY_SmartPhone:server:photos:' .. action, false, ...)
    if ok then
        return result
    end
end

---@param action string
---@return table[]?
local function getEntries(action)
    local entries = callPhotos(action)
    if type(entries) == 'table' then
        return entries
    end
end

---@param data table
local function pushPhotosToNui(data)
    if not data.media and not data.albums then return end

    SendNUIMessage({ action = 'photos:libraryUpdate', data = data })
end

---@param action string
---@param cb SYNuiReply
---@param ... any
local function updateAlbums(action, cb, ...)
    local success = callPhotos(action, ...) == true
    if success then
        pushPhotosToNui({ albums = getEntries('GetAlbums') })
    end
    cb({ ok = success })
end

---@param cb SYNuiReply
RegisterNUICallback('photos:getLibrary', function(_, cb)
    cb({ media = getEntries('GetMedia'), albums = getEntries('GetAlbums') })
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('photos:createAlbum', function(data, cb)
    local name = type(data) == 'table' and type(data.name) == 'string' and ToCleanString(data.name)
    if not name then
        cb({ ok = false })
        return
    end

    local albumId = callPhotos('CreateAlbum', name)
    if type(albumId) ~= 'string' then
        cb({ ok = false })
        return
    end

    pushPhotosToNui({ albums = getEntries('GetAlbums') })
    cb({ ok = true, albumId = albumId })
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('photos:addPhotosToAlbum', function(data, cb)
    local payload = type(data) == 'table' and data or {}
    local photoIds = payload.photoIds
    if not payload.albumId or type(photoIds) ~= 'table' or #photoIds == 0 then
        cb({ ok = false })
        return
    end

    updateAlbums('AddPhotosToAlbum', cb, payload.albumId, photoIds)
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('photos:removePhotoFromAlbum', function(data, cb)
    local payload = type(data) == 'table' and data or {}
    if not payload.albumId or not payload.photoId then
        cb({ ok = false })
        return
    end

    updateAlbums('RemovePhotoFromAlbum', cb, payload.albumId, payload.photoId)
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('photos:deleteAlbum', function(data, cb)
    local albumId = type(data) == 'table' and data.albumId
    if not albumId then
        cb({ ok = false })
        return
    end

    updateAlbums('DeleteAlbum', cb, albumId)
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('photos:addMediaByUrl', function(data, cb)
    local payload = type(data) == 'table' and data or {}
    local url = type(payload.url) == 'string' and ToCleanString(payload.url)
    if not url then
        cb({ ok = false })
        return
    end

    local mediaType = payload.type == 'video' and 'video' or 'image'
    cb({ ok = callPhotos('AddMediaByUrl', url, mediaType) == true })
end)

RegisterNetEvent('SY_SmartPhone:client:photos:MediaAdded', function()
    pushPhotosToNui({ media = getEntries('GetMedia') })
end)

---@param cb SYNuiReply
RegisterNUICallback('photos:getNearbyPlayers', function(_, cb)
    local result = {}
    local ped = PlayerPedId()
    if not ped or ped == 0 then
        cb(result)
        return
    end

    local nearby = lib.getNearbyPlayers(GetEntityCoords(ped), SHARE_NEARBY_RANGE, false)
    for _, player in ipairs(nearby) do
        local serverId = GetPlayerServerId(player.id)
        if serverId and serverId >= 1 then
            local name = GetPlayerName(player.id)
            result[#result + 1] = { serverId = serverId, name = name or ('Player %s'):format(serverId) }
        end
    end

    cb(result)
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('photos:shareToNearby', function(data, cb)
    local payload = type(data) == 'table' and data or {}
    local targetServerId = tonumber(payload.targetServerId) or 0
    local mediaUrl = type(payload.mediaUrl) == 'string' and ToCleanString(payload.mediaUrl)
    if targetServerId < 1 or not mediaUrl then
        cb({ ok = false })
        return
    end

    local mediaType = payload.mediaType == 'video' and 'video' or 'image'
    cb({ ok = callPhotos('ShareMediaToPlayer', targetServerId, mediaUrl, mediaType) == true })
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('photos:deleteMedia', function(data, cb)
    local mediaId = type(data) == 'table' and data.mediaId
    if not mediaId then
        cb({ ok = false })
        return
    end

    local success = callPhotos('DeleteMedia', mediaId) == true
    if success then
        pushPhotosToNui({ media = getEntries('GetMedia'), albums = getEntries('GetAlbums') })
    end
    cb({ ok = success })
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('photos:setFavourite', function(data, cb)
    local payload = type(data) == 'table' and data or {}
    if type(payload.mediaIds) ~= 'table' or #payload.mediaIds == 0 then
        cb({ ok = false })
        return
    end

    local success = callPhotos('SetFavourite', payload.mediaIds, payload.favourite == true) == true
    if success then
        pushPhotosToNui({ media = getEntries('GetMedia') })
    end
    cb({ ok = success })
end)
