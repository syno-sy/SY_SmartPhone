local function pushPhotosToNui(media, albums)
    SendNUIMessage({
        action = 'photos:libraryUpdate',
        data = {
            media = type(media) == 'table' and media or {},
            albums = type(albums) == 'table' and albums or {},
        },
    })
end

RegisterNUICallback('photos:getLibrary', function(_, cb)
    if not (lib and lib.callback and lib.callback.await) then
        cb({ media = {}, albums = {} })
        return
    end

    local ok, media = pcall(function()
        return lib.callback.await('SY_SmartPhone:server:photos:GetMedia', false)
    end)
    local ok2, albums = pcall(function()
        return lib.callback.await('SY_SmartPhone:server:photos:GetAlbums', false)
    end)

    media = (ok and type(media) == 'table') and media or {}
    albums = (ok2 and type(albums) == 'table') and albums or {}

    cb({ media = media, albums = albums })
end)

RegisterNUICallback('photos:createAlbum', function(data, cb)
    local payload = type(data) == 'table' and data or {}
    local name = type(payload.name) == 'string' and payload.name:gsub('^%s+', ''):gsub('%s+$', '') or ''

    if not (lib and lib.callback and lib.callback.await) then
        cb({ ok = false })
        return
    end

    local ok, albumId = pcall(function()
        return lib.callback.await('SY_SmartPhone:server:photos:CreateAlbum', false, name)
    end)

    if not ok or not albumId then
        cb({ ok = false })
        return
    end

    local _, albums = pcall(function()
        return lib.callback.await('SY_SmartPhone:server:photos:GetAlbums', false)
    end)
    local _, media = pcall(function()
        return lib.callback.await('SY_SmartPhone:server:photos:GetMedia', false)
    end)

    pushPhotosToNui(media or {}, albums or {})

    cb({ ok = true, albumId = albumId })
end)

RegisterNUICallback('photos:addPhotosToAlbum', function(data, cb)
    local payload = type(data) == 'table' and data or {}
    local albumId = payload.albumId
    local photoIds = type(payload.photoIds) == 'table' and payload.photoIds or {}

    if not albumId or #photoIds == 0 then
        cb({ ok = false })
        return
    end

    if not (lib and lib.callback and lib.callback.await) then
        cb({ ok = false })
        return
    end

    local ok, success = pcall(function()
        return lib.callback.await('SY_SmartPhone:server:photos:AddPhotosToAlbum', false, albumId, photoIds)
    end)

    if not ok or not success then
        cb({ ok = false })
        return
    end

    local _, albums = pcall(function()
        return lib.callback.await('SY_SmartPhone:server:photos:GetAlbums', false)
    end)
    local _, media = pcall(function()
        return lib.callback.await('SY_SmartPhone:server:photos:GetMedia', false)
    end)

    pushPhotosToNui(media or {}, albums or {})

    cb({ ok = true })
end)

RegisterNUICallback('photos:removePhotoFromAlbum', function(data, cb)
    local payload = type(data) == 'table' and data or {}
    local albumId = payload.albumId
    local photoId = payload.photoId

    if not albumId or not photoId then
        cb({ ok = false })
        return
    end

    if not (lib and lib.callback and lib.callback.await) then
        cb({ ok = false })
        return
    end

    local ok, success = pcall(function()
        return lib.callback.await('SY_SmartPhone:server:photos:RemovePhotoFromAlbum', false, albumId, photoId)
    end)

    if not ok or not success then
        cb({ ok = false })
        return
    end

    local _, albums = pcall(function()
        return lib.callback.await('SY_SmartPhone:server:photos:GetAlbums', false)
    end)
    local _, media = pcall(function()
        return lib.callback.await('SY_SmartPhone:server:photos:GetMedia', false)
    end)

    pushPhotosToNui(media or {}, albums or {})

    cb({ ok = true })
end)

RegisterNUICallback('photos:deleteAlbum', function(data, cb)
    local payload = type(data) == 'table' and data or {}
    local albumId = payload.albumId

    if not albumId then
        cb({ ok = false })
        return
    end

    if not (lib and lib.callback and lib.callback.await) then
        cb({ ok = false })
        return
    end

    local ok, success = pcall(function()
        return lib.callback.await('SY_SmartPhone:server:photos:DeleteAlbum', false, albumId)
    end)

    if not ok or not success then
        cb({ ok = false })
        return
    end

    local _, albums = pcall(function()
        return lib.callback.await('SY_SmartPhone:server:photos:GetAlbums', false)
    end)
    local _, media = pcall(function()
        return lib.callback.await('SY_SmartPhone:server:photos:GetMedia', false)
    end)

    pushPhotosToNui(media or {}, albums or {})

    cb({ ok = true })
end)

RegisterNetEvent('SY_SmartPhone:client:photos:MediaAdded', function()
    if not (lib and lib.callback and lib.callback.await) then return end
    local _, media = pcall(function()
        return lib.callback.await('SY_SmartPhone:server:photos:GetMedia', false)
    end)
    local _, albums = pcall(function()
        return lib.callback.await('SY_SmartPhone:server:photos:GetAlbums', false)
    end)
    pushPhotosToNui(media or {}, albums or {})
end)

RegisterNUICallback('photos:deleteMedia', function(data, cb)
    local payload = type(data) == 'table' and data or {}
    local mediaId = payload.mediaId

    if not mediaId then
        cb({ ok = false })
        return
    end

    if not (lib and lib.callback and lib.callback.await) then
        cb({ ok = false })
        return
    end

    local ok, success = pcall(function()
        return lib.callback.await('SY_SmartPhone:server:photos:DeleteMedia', false, mediaId)
    end)

    if not ok or not success then
        cb({ ok = false })
        return
    end

    local _, albums = pcall(function()
        return lib.callback.await('SY_SmartPhone:server:photos:GetAlbums', false)
    end)
    local _, media = pcall(function()
        return lib.callback.await('SY_SmartPhone:server:photos:GetMedia', false)
    end)

    pushPhotosToNui(media or {}, albums or {})

    cb({ ok = true })
end)
