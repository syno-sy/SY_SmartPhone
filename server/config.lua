-- Server-only settings. This file is never sent to players, so keys stay private.

local privateJson = LoadResourceFile(GetCurrentResourceName(), 'server/config_local.json')
local parsed, localConfig = pcall(json.decode, privateJson or '{}')
localConfig = parsed and type(localConfig) == 'table' and localConfig or {}

ServerConfig = { uploadToken = GetConvar('sy_phone_fivemanage_token', localConfig.uploadToken or '') }

-- GIF picker keys (the provider is chosen with Config.Gif.provider in config/Config.lua).
--   Tenor: https://developers.google.com/tenor/guides/quickstart
--   Giphy: https://developers.giphy.com/dashboard/
ServerConfig.Gif = {
    tenorKey = '',
    giphyKey = '',
}

-- Video calls: each caller's phone camera, sent to the other caller during a 1:1 call.
-- Video goes browser to browser (WebRTC). A TURN relay carries it when players' networks cannot
-- connect directly, and with hideIp = true it always does, so players never see each other's IP.
ServerConfig.VideoCall = {
    enabled = true,

    -- 'cloudflare': Cloudflare TURN, free up to 1,000 GB a month.
    --     Dashboard > Calls / Realtime > TURN Keys > Create: save the key ID and API token in the local configuration.
    -- 'coturn':     your own coturn server (https://github.com/coturn/coturn), settings below.
    -- 'public':     free public servers (Google STUN + PeerJS TURN), no setup. Shared and with
    --               no guarantee; hideIp is ignored because the relay is not yours.
    provider = 'cloudflare',

    -- Always relay the video, so callers never learn each other's IP address.
    hideIp = true,

    cloudflare = {
        keyId = GetConvar('sy_phone_cloudflare_key_id', ToStrictString(localConfig.keyId) or ''),
        apiToken = GetConvar('sy_phone_cloudflare_api_token', ToStrictString(localConfig.apiToken) or ''),
    },

    -- coturn with a fixed user (turnserver.conf: lt-cred-mech, user=name:password).
    coturn = {
        urls = { 'turn:turn.example.com:3478', 'turns:turn.example.com:5349' },
        username = '',
        credential = '',
    },
}
