DiscordLogs = {
    enabled = true,
    defaultUsername = 'SY SmartPhone',
    categories = {
        message = { enabled = true, webhook = GetConvar('sy_phone_log_message', '') },
        framez = { enabled = true, webhook = GetConvar('sy_phone_log_framez', '') },
        bank = { enabled = true, webhook = GetConvar('sy_phone_log_bank', '') },
        camera = { enabled = true, webhook = GetConvar('sy_phone_log_camera', '') },
        valet = { enabled = true, webhook = GetConvar('sy_phone_log_valet', '') },
    },
}

function PhoneLog(category, player, action)
    local channel = DiscordLogs.categories[category]
    if not DiscordLogs.enabled or not channel or not channel.enabled or channel.webhook == '' then return end
    PerformHttpRequest(channel.webhook, function(status)
        if status < 200 or status >= 300 then
            print(('[SY_SmartPhone] %s log failed (%s)'):format(category, status))
        end
    end, 'POST', json.encode({
        username = DiscordLogs.defaultUsername,
        content = ('[%s] Player %s: %s'):format(category, player, action),
        allowed_mentions = { parse = {} }
    }), { ['Content-Type'] = 'application/json' }, { followLocation = false })
end
