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

RegisterNUICallback('photos:addMediaByUrl', function(data, cb)
    local payload = type(data) == 'table' and data or {}
    local url = type(payload.url) == 'string' and payload.url:gsub('^%s+', ''):gsub('%s+$', '') or ''
    local mediaType = payload.type == 'video' and 'video' or 'image'

    if url == '' then
        cb({ ok = false })
        return
    end

    TriggerServerEvent('SY_SmartPhone:server:AddMedia', url, mediaType, 'other')

    if lib and lib.callback and lib.callback.await then
        local _, media = pcall(function()
            return lib.callback.await('SY_SmartPhone:server:photos:GetMedia', false)
        end)
        local _, albums = pcall(function()
            return lib.callback.await('SY_SmartPhone:server:photos:GetAlbums', false)
        end)
        pushPhotosToNui(media or {}, albums or {})
    end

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

local SHARE_NEARBY_RANGE = 10.0

RegisterNUICallback('photos:getNearbyPlayers', function(_, cb)
    local result = {}
    local ped = PlayerPedId()
    if not ped or ped == 0 then
        cb(result)
        return
    end

    local coords = GetEntityCoords(ped)
    local nearby = {}

    if lib and lib.getNearbyPlayers then
        nearby = lib.getNearbyPlayers(coords, SHARE_NEARBY_RANGE, false)
    else
        local players = GetActivePlayers()
        for _, pid in ipairs(players) do
            if pid ~= PlayerId() then
                local targetPed = GetPlayerPed(pid)
                if targetPed and targetPed ~= 0 then
                    local targetCoords = GetEntityCoords(targetPed)
                    local dist = #(coords - targetCoords)
                    if dist <= SHARE_NEARBY_RANGE then
                        local serverId = GetPlayerServerId(pid)
                        nearby[#nearby + 1] = { id = serverId, ped = targetPed, coords = targetCoords }
                    end
                end
            end
        end
    end

    for _, p in ipairs(nearby) do
        local serverId = tonumber(p.id)
        if not serverId or serverId < 1 then
            -- skip
        else
            local name = 'Player'
            local pid = GetPlayerFromServerId(serverId)
            if pid and pid >= 0 then
                name = GetPlayerName(pid) or ('Player ' .. tostring(serverId))
            else
                name = 'Player ' .. tostring(serverId)
            end
            result[#result + 1] = { serverId = serverId, name = name }
        end
    end

    cb(result)
end)

RegisterNUICallback('photos:shareToNearby', function(data, cb)
    local payload = type(data) == 'table' and data or {}
    local targetServerId = tonumber(payload.targetServerId) or 0
    local mediaUrl = type(payload.mediaUrl) == 'string' and payload.mediaUrl:gsub('^%s+', ''):gsub('%s+$', '') or ''
    local mediaType = payload.mediaType == 'video' and 'video' or 'image'

    if targetServerId < 1 or mediaUrl == '' then
        cb({ ok = false })
        return
    end

    TriggerServerEvent('SY_SmartPhone:server:ShareMediaToPlayer', targetServerId, mediaUrl, mediaType)
    cb({ ok = true })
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
