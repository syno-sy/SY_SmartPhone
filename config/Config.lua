-- Framework, inventory, models, permissions, housing and disabled apps.
-- Load first. See Readme.md for the settings index. All config files are public to players.

---@class SYPhoneConfig
---@field Music table
---@field Cards table
---@field Huddle table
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
---@field News table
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

-- Allow framework admins in addition to explicit ACE grants per permission.
Config.FrameworkAdmin     = { ['sy_phone.events.create'] = true, ['sy_phone.billing.admin'] = true, ['sy_phone.admin'] = true, ['sy_phone.news.publish'] = true, ['sy_phone.chirp.verify'] = true }

-- Auto selects one running housing provider. Pin its resource name when running multiple systems.
Config.Home                = { enable = true, provider = 'auto' }

Config.HomePassword = ''

Config.DisabledApps        = {

}
