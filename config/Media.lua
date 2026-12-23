-- Camera, uploads, video calls, voicemail, GIFs and music.

Config.CameraFreeze       = { Enabled = true, Key = 'X', MaxDistance = 10.0, MaxTime = 60 }
Config.CameraRoll         = { Enabled = true, LeftKey = 'Z', RightKey = 'C' }
Config.CameraFilters      = {
    { label = 'Normal' },
    { label = 'Vintage', modifier = 'NG_filmic02', strength = 0.95 },
    { label = 'Light',   modifier = 'NG_filmic03', strength = 0.95 },
    { label = 'Mono',    modifier = 'NG_filmic04', strength = 0.95 },
    { label = '80s',     modifier = 'NG_filmic19', strength = 0.95 },
    { label = 'Night',   modifier = 'NG_filmic01', strength = 0.6 },
    { label = 'Cinema',  modifier = 'NG_filmic21', strength = 0.95 },
    { label = 'Horror',  modifier = 'NG_filmic11', strength = 0.95 },
}

-- ─────────────────────────────────────────────────────────────────────────────
-- CAMERA UPLOADS (FiveManage)
-- The upload token is private: server convar sy_phone_fivemanage_token
-- (or uploadToken in server/config_local.json).
-- ─────────────────────────────────────────────────────────────────────────────
Config.Upload = {
    enabled = true,
    presignedEndpoint = 'https://api.fivemanage.com/api/v3/file/presigned-url',
    maxSizeMB = { image = 25, video = 25, audio = 15 },
    expiresSeconds = 120,
    timeoutMs = 8000,
    cooldownMs = 2000,
}

-- ─────────────────────────────────────────────────────────────────────────────
-- VIDEO CALLS
-- Each caller's phone camera, sent to the other caller during a 1:1 call. Video goes
-- browser to browser (WebRTC). A TURN relay carries it when players' networks cannot
-- connect directly, and with hideIp = true it always does, so players never see each other's IP.
-- ─────────────────────────────────────────────────────────────────────────────
Config.VideoCall = {
    enabled = true,

    -- 'cloudflare': Cloudflare TURN, free up to 1,000 GB a month.
    --     Dashboard > Calls / Realtime > TURN Keys > Create. Private: server convars
    --     sy_phone_cloudflare_key_id and sy_phone_cloudflare_api_token
    --     (or keyId and apiToken in server/config_local.json).
    -- 'coturn':     your own coturn server (https://github.com/coturn/coturn), urls below.
    --     Its fixed user (turnserver.conf: lt-cred-mech, user=name:password) is private:
    --     server convars sy_phone_coturn_username and sy_phone_coturn_credential.
    -- 'public':     free public servers (Google STUN + PeerJS TURN), no setup. Shared and with
    --               no guarantee; hideIp is ignored because the relay is not yours.
    provider = 'cloudflare',

    -- Always relay the video, so callers never learn each other's IP address.
    hideIp = true,

    coturn = {
        urls = { 'turn:turn.example.com:3478', 'turns:turn.example.com:5349' },
    },
}

Config.Voicemail          = { Enabled = true, MaxSeconds = 60 }

-- GIF picker in Messages. The API key is private: set the server convar sy_phone_tenor_key or
-- sy_phone_giphy_key (or tenorKey / giphyKey in server/config_local.json).
--   Tenor: https://developers.google.com/tenor/guides/quickstart
--   Giphy: https://developers.giphy.com/dashboard/
Config.Gif = {
    enable = true,
    provider = 'tenor', -- 'tenor' | 'giphy'
    limit = 24,         -- GIFs per search (4–50)
}

Config.Music = {
    Enabled = true,
    Distance = 8.0,
    TimeUpdateInterval = 200,
    TimeDriftThreshold = 2.0,
    NearbyCheckInterval = 2000,
    NearbyVolumeUpdateInterval = 200,
    ServerUpdateInterval = 1000,
    MaxSongsPerPlaylist = 20,
    WindowEffect = { Enabled = true, ClosedWindowMultiplier = 0.35 },
    SpatialAudio = {
        Enabled = true,
        MuffledEffect = true,
        ReverbEffect = true,
        DopplerEffect = true,
        MuffledClosedWindow = 0.75,
        MuffledOpenWindow = 0.30,
        MuffledDistanceScale = 0.50,
        MuffledMax = 0.95,
        ReverbStartDistance = 1.5,
        ReverbMax = 0.25,
        DopplerSpeedOfSound = 80.0,
        DopplerMin = 0.75,
        DopplerMax = 1.50,
        DopplerMinDistance = 0.5,
    },
    -- Only trusted HTTPS audio hosts can autoplay on other players' devices.
    SpeakerHosts = { 'cdn.pixabay.com', 'www.soundhelix.com' },
    -- Nearby players also hear YouTube songs on Speaker, through a hidden YouTube player:
    -- distance and windows set the volume; panning, muffling, echo and Doppler need audio files.
    SpeakerYouTube = true,
}
