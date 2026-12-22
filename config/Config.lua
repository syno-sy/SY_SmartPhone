-- SY_SmartPhone configuration: every setting lives in this one file.
-- Players download it (it is a shared script), so it holds no secrets. API keys, tokens,
-- passwords and webhooks are server convars, or entries in the git-ignored
-- server/config_local.json on a local server; each setting below names its convar.
-- The app list and App Store catalogue stay in config/DefaultPhoneData.json and
-- config/AppStore.json, because the web UI is built from them too.

---@class SYPhoneConfig
---@field Music table
---@field Cards table
---@field Hive table
---@field Jobby table
---@field MessageChannelsTableName? string
---@field MessageMembersTableName? string
---@field MessagesTableName? string
---@field PhoneRecentCallsTableName? string
---@field NotificationTableName? string
---@field Framework 'esx'|'qbcore'|'qbox'
---@field Locale string
---@field Currency string
---@field Inventory string
---@field InventoryImages string
---@field ItemName string
---@field VoiceSettings table
---@field PhoneCases table
---@field PhoneProps table
---@field OpenPhoneKey string
---@field Services table<string, SYService>
---@field Voicemail table
---@field CameraFreeze table
---@field CameraRoll table
---@field CameraFilters table[]
---@field FrameworkAdmin table<string, boolean>
---@field UniquePhone boolean
---@field ItemRequired boolean
---@field AllowStolenPhones boolean
---@field Domain string
---@field SecurityAnswer string
---@field PhoneNumberPrefix string[]
---@field PhoneFormatType string
---@field PhoneNumberFormats SYPhoneFormat[]
---@field DefaultProfilePhoto string
---@field DefaultBannerPhoto string
---@field FacePass boolean
---@field AdminBypassLock boolean
---@field CustomMp3 boolean
---@field Clock table
---@field Health table
---@field Browser table
---@field Weather table
---@field NoMaskDrawables table
---@field BatterySystem table
---@field Events table
---@field Fetch table
---@field Valet table
---@field Notifications table
---@field Bank table
---@field DisabledApps table
---@field Home table
---@field Calendar table
---@field Maps table
---@field PhoneNumberColumn string
---@field PhoneNumberMaxTries number
---@field HomePassword string
---@field Sounds table
---@field Gif table
---@field Billing SYBankRules
---@field Cleanup table
---@field Upload table
---@field VideoCall table
---@field DiscordLogs table
---@field BlackWords string[]
---@field TurkishCharMap table
---@field FilterText table
---@field CellTower table
---@field ActivePhoneFormat? SYPhoneFormat
---@field DefaultPhoneData table
---@field AppStore table
---@field Android? table
---@field PhoneColumn? string
---@field CallRepeats? integer
---@field RepeatTimeout? integer
Config                    = {}

Config.Framework          = 'esx' -- esx, qbcore, qbox

Config.Locale             =
'en'                            -- en, es, fr, de, bs, hu, pt-br, sv (locales/<code>.json); players can change it in Settings > Language

Config.Currency           = '$' -- Shown before every amount on the phone (Banking, Bills, Valet, wallet widget)

-- Inventory for the phone item check and the power bank (modules/inventory/server.lua):
-- 'auto', 'ox_inventory', 'codem-inventoryv2', 'qs-inventory', 'codem-inventory',
-- 'tgiann-inventory', 'qb-inventory', or 'framework' for the framework's own inventory.
Config.Inventory          = 'auto'

-- Item picture link, with %s for the item name (e.g. 'nui://ox_inventory/web/images/%s.png').
-- Empty: the picture folder of the inventory in use.
Config.InventoryImages    = ''

Config.ItemName           = 'phone'

Config.VoiceSettings      = {
    -- Voice resource for calls (modules/voice/client.lua): 'auto', 'pma', 'salty', 'toko' or 'mumble'.
    -- Muting one caller and the speaker volume need pma-voice or mumble-voip.
    VoiceScript = 'auto',
}

Config.PhoneCases         = {

    enable = true,

    default = 'black',

    items = {
        ['phone']            = 'default',
        ['black_phone']      = 'black',
        ['white_phone']      = 'white',
        ['cream_phone']      = 'cream',
        ['mint_phone']       = 'mint',
        ['rose_phone']       = 'rose',
        ['fuchsia_phone']    = 'fuchsia',
        ['lightgreen_phone'] = 'lightgreen',
        ['orange_phone']     = 'orange',
    },
}

-- The phone model in the player's hand, streamed by the SY_Assets resource. A case colour
-- uses its own model; a model the game doesn't have falls back to default, then to the GTA phone.
Config.PhoneProps         = {
    default = 'sy_phone',
    -- Where an SY model sits in the right hand (metres and degrees). The GTA phone ignores these.
    offset = vec3(0.0, 0.0, 0.01),
    rotation = vec3(100.0, 0.0, 0.0),
    -- With the phone open, /phoneprop (F8 console) moves it in your hand with the keyboard and copies the
    -- values to paste above. Only changes your own phone; turn it off once the phone sits right.
    tune = false,
    cases = {
        black      = 'sy_phone_black',
        white      = 'sy_phone_white',
        cream      = 'sy_phone_cream',
        mint       = 'sy_phone_mint',
        rose       = 'sy_phone_rose',
        fuchsia    = 'sy_phone_fuchsia',
        lightgreen = 'sy_phone_lightgreen',
        orange     = 'sy_phone_orange',
    },
}

Config.OpenPhoneKey       = 'F1' -- Key to open/close

-- Jobby uses the active job and the same business vault as Bills.
Config.Jobby              = {
    SocietyResource = 'auto',  -- esx_addonaccount, qb-banking or Renewed-Banking
    VaultProvider = 'billing', -- billing or society (esx_addonaccount / qb-banking)
    AllowOfflineManagement = true,
    AllowRecruit = true,
    AllowQuit = true,
    AllowManagement = true,
    AllowVault = true,
    DisabledJobs = { unemployed = true },
}

-- Job names must match the framework. Availability here never overrides off-duty status.
Config.Services           = {
    police = { name = 'Los Santos Police', category = 'Public safety', icon = 'solar:shield-star-bold', color = '#3979df', x = 441.2, y = -981.9 },
    ambulance = { name = 'Pillbox Medical', category = 'Healthcare', icon = 'solar:heart-pulse-bold', color = '#ed5266', x = 298.4, y = -584.6 },
    mechanic = { name = 'Los Santos Customs', category = 'Automotive', icon = 'bxs:car-mechanic', color = '#e28a2f', x = -337.1, y = -136.8 },
    taxi = { name = 'Downtown Cab Co.', category = 'Transport', icon = 'solar:wheel-bold', color = '#9870eb', x = 895.3, y = -179.3 },
}

Config.Voicemail          = { Enabled = true, MaxSeconds = 60 }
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

-- Allow framework admins in addition to explicit ACE grants per permission.
Config.FrameworkAdmin     = { ['sy_phone.events.create'] = false, ['sy_phone.billing.admin'] = false, ['sy_phone.admin'] = false }

Config.UniquePhone        = true

Config.ItemRequired       = true

Config.AllowStolenPhones  = true

Config.Domain             = '@sy.com'

Config.SecurityAnswer     = 'What is the name of your first pet?'

Config.PhoneNumberPrefix  = {
    "591",
    "592",
    "593",
    "594",
    "595",
    "596",
    "597",
    "598",
    "599",
}

Config.PhoneFormatType    = "standard"

Config.PhoneNumberFormats = {
    {
        type = "standard",
        pattern = "{prefix}-{digits}",
        digitGroups = { 3, 4 }, -- 555-4545
        separator = "-"
    },
    {
        type = "extended",
        pattern = "{prefix}-{digits}-{digits}",
        digitGroups = { 3, 3, 4 }, -- 555-444-5887
        separator = "-"
    },
    {
        type = "double",
        pattern = "{prefix}-{digits}-{digits}",
        digitGroups = { 3, 2, 4 }, -- 555-00-4486
        separator = "-"
    },
    {
        type = "american",
        pattern = "({prefix}) {digits}-{digits}",
        digitGroups = { 3, 3, 4 }, -- (555) 444-5887
        separator = "-"
    },
}

for _, format in ipairs(Config.PhoneNumberFormats) do
    if format.type == Config.PhoneFormatType then
        Config.ActivePhoneFormat = format
        break
    end
end

Config.DefaultProfilePhoto = './img/app_details/default.png'
Config.DefaultBannerPhoto  = './img/backgrounds/sy_aurora.webp' -- Behind the header of Framez profiles

-- Allow players with a PIN to enable Face Pass in Settings.
Config.FacePass            = true

-- Players with the sy_phone.admin ACE open any phone without its passcode.
-- add_ace group.admin sy_phone.admin allow
Config.AdminBypassLock     = false

-- Players can add ringtones from https MP3 links (Settings > Ringtones); nearby players hear them.
Config.CustomMp3           = true

Config.Clock               = {
    MaxAlarms     = 20,
    SnoozeMinutes = 9,
    RingSeconds   = 60,
}

Config.Health              = {
    StepGoal        = 6000,
    StrideWalk      = 0.76,
    StrideRun       = 1.05,
    AlertCooldown   = 300,
    HungerThreshold = 25,
    ThirstThreshold = 25,
    HealthThreshold = 40,
    Alerts          = {
        Hunger = true,
        Thirst = true,
        Health = true,
    },
}

Config.Browser             = {
    -- Google Programmable Search engine id. With it and the server convar sy_phone_google_key
    -- (googleKey in server/config_local.json), searches show Google results.
    GoogleCX           = '',
    SearchUrl          = 'https://yep.com/web?q=%s',
    MaxTabs            = 6,
    HistoryLimit       = 150,
    ProbeSites         = true, -- Check a site allows being shown in the phone before opening it
    WhitelistedDomains = {},
    BlacklistedDomains = {},
    DefaultBookmarks   = {
        { title = 'Yep',       url = 'https://yep.com' },
        { title = 'Wikipedia', url = 'https://wikipedia.org' },
    },
}

Config.Weather             = {
    -- The region the Weather app shows: City inside Los Santos, County outside it.
    City    = 'Los Santos',
    County  = 'Blaine County',
    Units   = 'metric', -- Default temperature unit: 'metric' (°C) or 'imperial' (°F)
    Sunrise = { hour = 6, minute = 0 },
    Sunset  = { hour = 20, minute = 30 },
}

-- Allowed mask drawables (component 1) for Face Pass. Other models require a PIN.
Config.NoMaskDrawables     = {
    male = { -- mp_m_freemode_01
        0,
    },
    female = { -- mp_f_freemode_01
        0,
    },
}

Config.BatterySystem       = {
    enable = true,

    drainRate = 1,

    drainInterval = 10,

    defaultBattery = 100,
    vehicleCharging = true,
    vehicleChargeRate = 2,
    vehicleChargeInterval = 30,

    powerBankItemName = 'powerbank',

    powerBankCharge = 100,

    powerBankChargeRate = 10,

    powerBankChargeInterval = 10,
}

Config.Events              = {

    EnableBlackWord = true,

    OnlyAdminCreateEvent = false,

    AutoDeletePastEventsMinutes = 15,

    AutoDeleteCheckIntervalMinutes = 5,

    StatusUpdateIntervalMinutes = 1,

    EnableReminders = true,
    ReminderMinutesBefore = 5,
    ReminderCheckIntervalMinutes = 1,
}

-- Fetch: buy-and-sell posts. A new post costs PostFee plus VAT from the bank; edits are free.
Config.Fetch               = {

    EnableBlackWord = true,

    PostFee = 500,

    VAT = 0.05,

    -- Category ids; each needs a 'fetch.category.<id>' entry in locales/en.json.
    Categories = { 'vehicles', 'items', 'property', 'services', 'ads' },

    MaxPhotos = 6,

    PostCooldownSeconds = 30,

    -- Posts older than this are deleted. 0 keeps them.
    ExpireDays = 7,
}

-- Shade: anonymous chat rooms joined by invite code.
Config.Shade               = {
    -- Rooms one phone can be in at once.
    MaxRooms = 20,

    -- Characters in one message.
    MessageLimit = 500,
}

-- Hive: community servers with channels and roles, joined by invite code.
Config.Hive                = {
    -- Servers one account can be in at once.
    MaxServers = 25,

    -- Channels and roles one server can have.
    MaxChannels = 20,
    MaxRoles = 10,

    -- Characters in one message.
    MessageLimit = 1000,
}

-- Chirp: short public posts. Verified badges need the ace `chirp.verify`.
Config.Chirp               = {

    PostLimit = 280,

    -- Accounts one phone can keep signed in and switch between.
    MaxAccounts = 3,

    -- Minutes a password reset code stays valid.
    ResetCodeMinutes = 10,
}

Config.Valet               = {

    -- Garage for Valet (modules/garage/server.lua): 'auto', 'jg-advancedgarages', 'cd_garage',
    -- 'qs-advancedgarages', 'okokGarage', 'op-garages', 'qb-garages', 'esx_garage', or 'default'
    -- for the framework's own vehicle table.
    GarageScript = "auto",

    RequestVehicle = true,

    -- A valet NPC drives the car to the player. Off: the car appears next to the player.
    ValetDrive = true,

    -- The server creates the car (and the valet). Off: the player's game does.
    ServerSideSpawn = true,

    DeliveryFee = 2500,

    VAT = 0.02,
}

Config.Notifications       = {

    Enabled = true,

    MaxDistance = 10.0,

    NearbyVolumeMultiplier = 0.6,

    NearbyVolumeCap = 0.30,

    -- Other players' ringing phones while you are on a call play at this share of their volume.
    DuckLowerLevel = 0.15,

    RingtoneTtl = 60,

    -- How often (ms) a nearby ringing phone's volume, side and muffle are updated.
    DistanceCheckInterval = 1000,

    -- A phone ringing through a car's body sounds muffled: a low-pass filter at LowpassCutoff Hz.
    LowpassEnabled = true,

    LowpassCutoff = 1400,

    MuffleInVehicle = true,

    -- A nearby phone sounds from its side (left or right).
    SpatialEnabled = true,
}

Config.Bank                = {
    TransferLimits = {

        daily = {
            enabled = true,
            amount = 5000,
        },

        weekly = {
            enabled = true,
            amount = 25000,
        },
    }
}

Config.DisabledApps        = {

}

-- Auto selects one running housing provider. Pin its resource name when running multiple systems.
Config.Home                = { enable = true, provider = 'auto' }

Config.Calendar            = {

    MaxEntries                   = 200,

    MaxTitleLength               = 120,
    MaxNoteLength                = 500,

    EnableBlackWord              = true,

    ShowEvents                   = true,

    ReminderCheckIntervalMinutes = 1,

    ReminderChoices              = { 0, 5, 15, 30, 60, 120, 1440 },

    Colors                       = {
        coral  = '#ff6b5b',
        amber  = '#f7b955',
        mint   = '#3ecf8e',
        sky    = '#4aa8ff',
        violet = '#a87dff',
        slate  = '#8b93a7',
    },
}

Config.Maps                = {

    -- Players can send their location to friends (Maps and Messages).
    FriendLocationSharing = true,
}



Config.PhoneNumberColumn = 'phone_number'
Config.PhoneNumberMaxTries = 50
Config.HomePassword = ''
Config.Sounds = {
    ringtoneVolume = 0.5,  -- 0.0 – 1.0, your own phone ringing
    dialToneVolume = 0.25, -- while your outgoing call rings
}

-- GIF picker in Messages. The API key is private: set the server convar sy_phone_tenor_key or
-- sy_phone_giphy_key (or tenorKey / giphyKey in server/config_local.json).
--   Tenor: https://developers.google.com/tenor/guides/quickstart
--   Giphy: https://developers.giphy.com/dashboard/
Config.Gif = {
    enable = true,
    provider = 'tenor', -- 'tenor' | 'giphy'
    limit = 24,         -- GIFs per search (4–50)
}



Config.Billing = {
    OverdueDate = 2, -- Days from issue or installment release. Double once.
    MaxInstallments = 12,
    MaxInstallmentIntervalDays = 30,
    TaxRate = 0.15, -- VAT excluded from commissions and vault credits.
    DisableTaxesJobs = { 'police', 'ambulance', 'news' },
    CommissionSystem = {
        enabled = true,
        jobs = { police = 10, ambulance = 15, mechanic = 25, lawyer = 30 },
    },
    DefaultTaxes = {
        VehicleTax = true,
        VehicleTaxAmount = 50,
        VehicleTaxHours = 24,
        VehicleTaxMinutes = 0,
        DisableVehicleModal = {
            joaat('police'), joaat('police1'), joaat('police2'), joaat('police3'),
            joaat('police4'), joaat('policeb'), joaat('policet'), joaat('ambulance'),
        },
        PropertyTax = true,
        PropertyTaxAmount = 100,
        PropertyTaxHours = 24,
        PropertyTaxMinutes = 0,
    },
}

-- ─────────────────────────────────────────────────────────────────────────────
-- DATA CLEANUP
-- Old rows the server deletes on a timer.
-- ─────────────────────────────────────────────────────────────────────────────
Config.Cleanup = {
    Enabled = true,
    IntervalHours = 24,
    BatchSize = 250,
    -- Zero disables a rule. Positive values are retention periods in days.
    Rules = { notifications = 30, voicemails = 0 },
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

-- ─────────────────────────────────────────────────────────────────────────────
-- DISCORD LOGS
-- Each webhook URL is private: server convar sy_phone_log_<category>,
-- for example sy_phone_log_message (or webhooks.<category> in server/config_local.json).
-- ─────────────────────────────────────────────────────────────────────────────
Config.DiscordLogs = {
    enabled = true,
    defaultUsername = 'SY SmartPhone',
    categories = {
        message = true,
        framez = true,
        sparkd = true,
        chirp = true,
        shade = true,
        hive = true,
        bank = true,
        camera = true,
        valet = true,
    },
}

-- ─────────────────────────────────────────────────────────────────────────────
-- WORD FILTER
-- Messages, Framez and Events refuse text with one of these words.
-- ─────────────────────────────────────────────────────────────────────────────
Config.BlackWords = {
    'nigga',
    'nigger',
    'fuck',
    'fucking',
    'bitch',
    'asshole',
    'shit',
    'dick',
    'pussy',
    'cunt',
    'whore',
    'slut',
    'bastard',
    'retard',
    'faggot',
    'motherfucker',
    'damn',
    'hell',
    'piss',
    'cock',
    'amk',
    'aq',
    'orospu',
    'siktir',
    'sikerim',
    'sik',
    'göt',
    'yarrak',
    'am',
    'am1na',
    'amc1k',
    'pezevenk',
    'kahpe',
    'piç',
    'anan',
    'kürt',
    'n1gga',
    'n!gga',
    'n i g g a',
    'f*ck',
    'f**k',
    'fck',
    'b1tch',
    'sh1t',
    'a m k',
    'a.m.k',
    'o r o s p u',
    's i k t i r',
}

Config.TurkishCharMap = {
    ['1'] = 'i',
    ['_'] = 's',
    ['ğ'] = 'g',
    ['ü'] = 'u',
    ['ö'] = 'o',
    ['ç'] = 'c',
    ['0'] = 'i',
    ['^'] = 's',
}

Config.FilterText = {
    jobby = true,
    events = Config.Events.EnableBlackWord,
    calendar = Config.Calendar.EnableBlackWord,
    message = true,
    mail = true,
    services = true,
    framez = true,
    sparkd = true,
    chirp = true,
    shade = true,
    hive = true,
    fetch = Config.Fetch.EnableBlackWord,
}

-- ─────────────────────────────────────────────────────────────────────────────
-- CELL SIGNAL
-- The status bar shows 0-4 bars from the distance to the nearest tower below.
-- Dead zones (tunnels, subway, mines) take bars away. Turn `enable` off for
-- full bars everywhere.
-- ─────────────────────────────────────────────────────────────────────────────
Config.CellTower = {
    enable = true,
    checkInterval = 2000, -- ms between signal checks

    -- Max distance (meters) to the nearest tower for each bar level
    bars = {
        [4] = 160.0,
        [3] = 280.0,
        [2] = 500.0,
        [1] = 800.0,
    },

    -- Fewest bars an app needs to reach the server. Below it (or in Airplane mode) its
    -- requests are refused with a "No Signal" banner. Keys are app ids; leave one out to never block it.
    apps = {
        phone = 1, -- calls and voicemail
        message = 2,
        mail = 2,
        music = 2,
        services = 2,
        banking = 1, -- money sent and requested in Messages
        valet = 1,
        framez = 2,
        fetch = 2,
        cards = 1,
        hive = 2,
    },

    -- Map overlays shown from the start. The command below shows or hides them all.
    map = {
        blip = false,      -- an icon on every tower
        coverage = false,  -- a ring for each tower's 1-bar range
        deadzones = false, -- an icon and ring on every dead zone
        blipSprite = 459,  -- tower icon: any id from docs.fivem.net/docs/game-references/blips
        blipColour = 3,
    },

    command = 'signal', -- toggles the map overlays; false turns the command off
    -- Prints the signal and how it was worked out, and the origin of any interior that is not
    -- a dead zone yet, ready to paste into deadZones below. For setting up tunnels; keep it off.
    debug = false,
}

-- Dead zones. Player inside a zone → zone.penalty subtracted from bars.
-- Types:
--   mlo    — matches player's current interior origin. origin = {x, y, z}
--   sphere — matches player position within radius from center. center = vec3(...), radius = N
-- penalty: 1=light, 2=tunnel, 3=subway/mine, 4+=no service
Config.CellTower.deadZones = {
    -- Subway / metro stations
    { type = "mlo", origin = { -1045.8938, -2751.5435, 8.380022 },  penalty = 3, name = "LSIA Terminal Subway" },
    { type = "mlo", origin = { -939.78406, -2343.2712, 1.920776 },  penalty = 3, name = "LSIA Park Subway" },
    { type = "mlo", origin = { -490.29465, -714.5948, 25.967104 },  penalty = 3, name = "Little Seoul Subway" },
    { type = "mlo", origin = { -1361.089, -522.07776, 26.064453 },  penalty = 3, name = "Del Perro Subway" },
    { type = "mlo", origin = { -247.47086, -322.48444, 24.962181 }, penalty = 3, name = "Burton Subway" },

    -- Del Perro highway tunnels
    { type = "mlo", origin = { -1531.5619, -762.3905, 13.845123 },  penalty = 2, name = "Del Perro Tunnel 1" },
    { type = "mlo", origin = { -1411.9701, -759.51807, 14.045486 }, penalty = 2, name = "Del Perro Tunnel 2" },
    { type = "mlo", origin = { -1292.5018, -730.766, 13.298706 },   penalty = 2, name = "Del Perro Tunnel 3" },
    { type = "mlo", origin = { -1190.7303, -685.51587, 13.296875 }, penalty = 2, name = "Del Perro Tunnel 4" },

    -- LSIA highway tunnels
    { type = "mlo", origin = { 926.42816, -488.7372, 32.356445 },   penalty = 2, name = "LSIA Tunnel 1" },
    { type = "mlo", origin = { 1083.2495, -502.54214, 34.74117 },   penalty = 2, name = "LSIA Tunnel 2" },
    { type = "mlo", origin = { 1213.4468, -597.7991, 37.661026 },   penalty = 2, name = "LSIA Tunnel 3" },
    { type = "mlo", origin = { 1248.4438, -773.60095, 46.21247 },   penalty = 2, name = "LSIA Tunnel 4" },
    { type = "mlo", origin = { 1314.4827, -904.19214, 55.066833 },  penalty = 2, name = "LSIA Tunnel 5" },

    -- Vespucci tunnels
    { type = "mlo", origin = { -1680.3511, -928.96185, 0.0 },       penalty = 2, name = "Vespucci Tunnel 1" },
    { type = "mlo", origin = { -1562.1555, -876.8003, 0.0 },        penalty = 2, name = "Vespucci Tunnel 2" },
    { type = "mlo", origin = { -1429.2864, -822.6564, 0.0 },        penalty = 2, name = "Vespucci Tunnel 3" },
    { type = "mlo", origin = { -1316.896, -843.51514, 0.0 },        penalty = 2, name = "Vespucci Tunnel 4" },
    { type = "mlo", origin = { -1249.6685, -896.2704, 0.0 },        penalty = 2, name = "Vespucci Tunnel 5" },

    -- Paleto / North tunnels
    { type = "mlo", origin = { 2341.3538, 5814.8867, 47.84822 },    penalty = 2, name = "Paleto Tunnel 1" },
    { type = "mlo", origin = { 2250.4387, 5915.552, 50.29889 },     penalty = 2, name = "Paleto Tunnel 2" },
    { type = "mlo", origin = { 2159.8167, 5995.8594, 52.280823 },   penalty = 2, name = "Paleto Tunnel 3" },

    -- Rail tunnels
    { type = "mlo", origin = { -441.9593, 4061.6692, 85.867 },      penalty = 2, name = "Rail Tunnel 1" },
    { type = "mlo", origin = { -457.84894, 4125.5117, 85.867 },     penalty = 2, name = "Rail Tunnel 2" },
    { type = "mlo", origin = { -476.02515, 4201.551, 87.92519 },    penalty = 2, name = "Rail Tunnel 3" },
    { type = "mlo", origin = { -493.61407, 4275.5527, 89.102104 },  penalty = 2, name = "Rail Tunnel 4" },
    { type = "mlo", origin = { 2570.8496, 3907.9458, 43.1604 },     penalty = 2, name = "Rail Tunnel 5" },

    -- Great Ocean Hwy tunnels
    { type = "mlo", origin = { -2582.9526, 3268.0618, 14.799343 },  penalty = 2, name = "Great Ocean Tunnel 1" },
    { type = "mlo", origin = { -2596.724, 3088.8577, 15.966675 },   penalty = 2, name = "Great Ocean Tunnel 2" },

    -- Mine
    { type = "mlo", origin = { -592.81287, 2077.3113, 132.01192 },  penalty = 3, name = "Mine" },

    -- Strawberry / south LS road tunnels
    { type = "mlo", origin = { 319.32114, -1896.9698, 20.90857 },   penalty = 2, name = "Strawberry Tunnel 1" },
    { type = "mlo", origin = { 406.8031, -1978.2761, 19.708618 },   penalty = 2, name = "Strawberry Tunnel 2" },
    { type = "mlo", origin = { 465.13873, -2025.4861, 18.366089 },  penalty = 2, name = "Strawberry Tunnel 2b" },
    { type = "mlo", origin = { 513.91406, -2009.821, 19.64856 },    penalty = 2, name = "Strawberry Tunnel 2b End" },
    { type = "mlo", origin = { 434.30133, -1945.3098, 19.644802 },  penalty = 2, name = "Strawberry Tunnel 3" },
    { type = "mlo", origin = { 512.41156, -1908.551, 19.708618 },   penalty = 2, name = "Strawberry Tunnel 3b" },
    { type = "mlo", origin = { 569.67334, -1920.1726, 19.600866 },  penalty = 2, name = "Strawberry Tunnel 3b End" },
    { type = "mlo", origin = { 558.50977, -1486.6243, 22.736649 },  penalty = 2, name = "Strawberry Tunnel Short" },

    -- Little Seoul road tunnel / carpark
    { type = "mlo", origin = { -675.7747, -606.4055, 26.74733 },    penalty = 2, name = "Little Seoul Carpark" },
    { type = "mlo", origin = { -573.6203, -580.9265, 25.944855 },   penalty = 2, name = "Little Seoul Roadtunnel" },

    -- Extra tunnels (detected via debug log)
    { type = "mlo", origin = { 204.92, -601.57, 29.42 },            penalty = 2, name = "Pillbox Hill Tunnel" },
    { type = "mlo", origin = { 538.02, -659.76, 17.43 },            penalty = 3, name = "La Mesa Subway" },
    { type = "mlo", origin = { 141.20, -717.22, 34.77 },            penalty = 1, name = "La Mesa Subway" },

    -- Custom sphere zones (uncomment / add your own)
    -- { type = "sphere", center = vec3(-2050, 3050, 30), radius = 300, penalty = 4, name = "Fort Zancudo" },
    -- { type = "sphere", center = vec3(3550, 3670, 25), radius = 100, penalty = 3, name = "Humane Labs" },
}

-- Cell tower positions
Config.CellTower.towers = {
    vector3(-338.79, -579.62, 48.09),
    vector3(-293.02, -632.12, 47.43),
    vector3(-269.23, -962.78, 143.51),
    vector3(98.89, -870.87, 136.92),
    vector3(-214.62, -744.65, 219.44),
    vector3(-166.72, -590.67, 199.08),
    vector3(124.30, -654.87, 261.86),
    vector3(149.28, -769.01, 261.86),
    vector3(580.18, 89.59, 117.33),
    vector3(423.65, 15.57, 151.92),
    vector3(424.92, 18.59, 151.93),
    vector3(552.00, -28.20, 93.86),
    vector3(305.86, -284.85, 68.30),
    vector3(299.49, -313.95, 68.30),
    vector3(1240.90, -1090.10, 44.36),
    vector3(-418.45, -2804.49, 14.81),
    vector3(802.34, -2996.21, 27.37),
    vector3(253.30, -3145.93, 39.41),
    vector3(207.65, -3145.93, 39.41),
    vector3(207.65, -3307.40, 39.52),
    vector3(247.34, -3307.40, 39.52),
    vector3(484.29, -2178.58, 40.25),
    vector3(548.35, -2219.76, 67.95),
    vector3(-701.22, 58.91, 68.69),
    vector3(-696.77, 208.70, 139.77),
    vector3(-769.82, 255.01, 134.74),
    vector3(-150.32, -150.25, 96.15),
    vector3(-202.97, -327.19, 65.05),
    vector3(-1913.77, -3031.85, 22.59),
    vector3(-1918.88, -3028.62, 22.61),
    vector3(-1039.82, -2385.44, 27.40),
    vector3(-1042.58, -2390.23, 27.40),
    vector3(-1583.46, -3216.81, 28.63),
    vector3(-1590.37, -3212.55, 28.66),
    vector3(-1308.23, -2626.37, 36.09),
    vector3(-1312.00, -2624.59, 36.12),
    vector3(-984.67, -2778.28, 48.29),
    vector3(-991.58, -2774.02, 48.31),
    vector3(-556.70, -119.85, 50.99),
    vector3(-619.08, -106.58, 51.01),
    vector3(-1167.27, -575.03, 40.20),
    vector3(-1152.41, -443.97, 42.89),
    vector3(-1156.08, -498.81, 49.32),
    vector3(-1290.01, -445.24, 106.47),
    vector3(-928.51, -383.13, 135.27),
    vector3(-902.81, -443.05, 170.82),
    vector3(-770.08, -786.34, 83.83),
    vector3(-824.31, -719.18, 120.25),
    vector3(-598.83, -917.81, 35.84),
    vector3(-678.52, -717.01, 54.10),
    vector3(-669.46, -804.25, 31.88),
    vector3(-1463.99, -526.12, 83.58),
    vector3(-1525.90, -596.80, 66.52),
    vector3(-1375.13, -465.26, 83.51),
    vector3(-1711.98, 478.33, 127.19),
    vector3(-2311.60, 335.44, 187.60),
    vector3(-2214.42, 342.21, 198.10),
    vector3(-2234.36, 187.02, 193.60),
    vector3(202.69, 1204.00, 230.26),
    vector3(217.06, 1140.44, 230.26),
    vector3(758.47, 1273.72, 405.94),
    vector3(668.78, 590.32, 136.99),
    vector3(722.25, 562.27, 134.29),
    vector3(838.17, 510.11, 138.66),
    vector3(773.17, 575.36, 138.42),
    vector3(735.45, 232.00, 145.14),
    vector3(450.93, 5566.45, 795.44),
    vector3(-449.06, 6019.92, 35.57),
    vector3(-142.56, 6286.78, 39.26),
    vector3(-368.05, 6105.01, 38.43),
    vector3(2792.25, 5996.05, 355.19),
    vector3(2796.77, 5992.87, 354.99),
    vector3(3460.88, 3653.53, 51.17),
    vector3(3459.18, 3659.83, 51.19),
    vector3(3615.94, 3642.95, 51.19),
    vector3(3614.59, 3636.56, 51.17),
    vector3(-2180.79, 3252.70, 54.33),
    vector3(-2124.38, 3219.85, 54.33),
    vector3(-2050.94, 3178.41, 54.33),
    vector3(1858.30, 3694.04, 37.91),
    vector3(1695.49, 3614.86, 37.80),
    vector3(715.30, 2582.81, 81.21),
    vector3(1692.83, 2532.07, 60.34),
    vector3(1692.83, 2647.94, 60.34),
    vector3(1824.35, 2574.39, 60.56),
    vector3(1407.91, 2117.49, 104.10),
    vector3(-886.51, -1920.89, 24.42),
    vector3(-320.3847, -1975.3879, 66.7448),
    vector3(2579.5579, 410.2249, 108.4568),
    vector3(2690.3967, 1642.7449, 24.5805),
    vector3(2255.2349, -527.5021, 95.5090),
    vector3(1182.3922, 6411.7212, 48.5860),
    vector3(-1356.5483, 4849.8281, 138.0838),
    vector3(-3008.5544, 1704.0256, 44.6332),
    vector3(-3094.9658, 863.9202, 36.5924),
    vector3(-1260.5933, -1533.5509, 4.3108),
    vector3(-836.7013, 850.1918, 202.8860),
    vector3(2026.7595, 4729.8237, 41.6302),
    vector3(2016.9045, 6270.7261, 46.3074),
    vector3(2601.1360, 5032.5552, 44.8804),
    vector3(2828.8787, 4156.5957, 48.2632),
    vector3(2467.6133, 3038.7227, 46.0666),
    vector3(1571.0028, 1233.8522, 96.9722),
    vector3(2598.7710, 1015.1808, 66.0674),
    vector3(963.7183, -1400.9333, 32.0790),
    vector3(1361.7966, -2325.5366, 62.3288),
    vector3(-2686.3491, 2308.4270, 19.2207),
    vector3(238.9034, 3375.5171, 39.9582),

    -- Zeu Adalar
    vector3(-3803.21, -2598.58, 5.99),
    vector3(-3460.9, -3920.16, 5.87),
    vector3(-1917.83, -4676.57, 5.86),
    vector3(-119.08, -4461.6, 18.47),
    vector3(1775.69, -4325.58, 9.26),
    vector3(3392.3, -4013.95, 14.98),
    vector3(4631.85, -3643.85, 10.44),
    vector3(4049.85, -1431.71, 10.22),
    vector3(3989.01, -493.19, 10.79),
    vector3(3954.93, 643.18, 10.8),
}

-- Cards: the ID card, licences and job card come from the framework; tickets and coupons are
-- passes other resources issue with exports.SY_SmartPhone:AddWalletPass(src, pass).
Config.Cards = {
    Enabled = true,
    MaxPasses = 50, -- tickets and coupons a character can hold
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
