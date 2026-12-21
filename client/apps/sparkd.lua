-- Sends the player's position to a Sparkd match or a Shade room; only the client can read it
-- and its street.
for _, app in ipairs({ 'sparkd', 'shade' }) do
    ---@param data table
    ---@param cb SYNuiReply
    RegisterNUICallback(app .. ':location', function(data, cb)
        if not Config.Maps.FriendLocationSharing then return cb({ ok = false }) end
        data = type(data) == 'table' and data or {}
        local coords = GetEntityCoords(PlayerPedId())
        local street, crossing = GetPhoneStreet(coords)
        local ok, result = pcall(lib.callback.await, ('SY_SmartPhone:server:%s:request'):format(app), false, {
            action = 'location',
            match = data.match,
            room = data.room,
            x = coords.x, y = coords.y, z = coords.z,
            street = street ~= '' and street or nil,
            area = GetPhoneZone(coords) or crossing,
        })
        cb(ok and result or { ok = false })
    end)
end
