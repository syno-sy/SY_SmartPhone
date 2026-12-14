Config                     = {}

Config.Framework           = 'esx' -- esx, qbcore, qbox

Config.Debug               = false -- Enable debug printouts for RPC calls (server-side)

Config.Locale              = 'en'

Config.Currency            = '$'

Config.Inventory           = ''

Config.InventoryImages     = ''

Config.ItemName            = 'phone'

Config.VoiceSettings       = {
    VoiceScript = 'pma', -- pma, salty , toko , mumble
}

Config.PhoneCases          = {

    enable = false,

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

Config.OpenPhoneKey        = 'F1' -- Key to open/close
Config.Voicemail           = { Enabled = true, MaxSeconds = 60 }
Config.CameraFreeze        = { Enabled = true, Key = 'X', MaxDistance = 10.0, MaxTime = 60 }
Config.CameraRoll          = { Enabled = true, LeftKey = 'Z', RightKey = 'C' }
Config.CameraFilters       = {
    { label = 'Normal' },
    { label = 'Vintage', modifier = 'NG_filmic02', strength = 0.95 },
    { label = 'Light',   modifier = 'NG_filmic03', strength = 0.95 },
    { label = 'Mono',    modifier = 'NG_filmic04', strength = 0.95 },
    { label = '80s',     modifier = 'NG_filmic19', strength = 0.95 },
    { label = 'Night',   modifier = 'NG_filmic01', strength = 0.6 },
    { label = 'Cinema',  modifier = 'NG_filmic21', strength = 0.95 },
    { label = 'Horror',  modifier = 'NG_filmic11', strength = 0.95 },
}

Config.UniquePhone         = true

Config.ItemRequired        = false

Config.AllowStolenPhones   = true

Config.Domain              = '@sy.com'

Config.SecurityAnswer      = 'What is the name of your first pet?'

Config.PhoneNumberPrefix   = {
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

Config.PhoneFormatType     = "standard"

Config.PhoneNumberFormats  = {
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

Config.DefaultProfilePhoto = './img/app_details/default.png'
Config.DefaultBannerPhoto  = './img/backgrounds/b7.png'

Config.FacePass            = true

Config.AdminBypassLock     = false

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
    GoogleCX           = '',
    SearchUrl          = 'https://yep.com/web?q=%s',
    MaxTabs            = 6,
    HistoryLimit       = 150,
    ProbeSites         = true,
    WhitelistedDomains = {},
    BlacklistedDomains = {},
    DefaultBookmarks   = {
        { title = 'Yep',       url = 'https://yep.com' },
        { title = 'Wikipedia', url = 'https://wikipedia.org' },
    },
}

Config.Weather             = {
    City    = 'Los Santos',
    County  = 'Blaine County',
    Units   = 'metric',
    Sunrise = { hour = 6, minute = 0 },
    Sunset  = { hour = 20, minute = 30 },
}

Config.NoMaskDrawables     = {
    male = { -- mp_m_freemode_01
        0,
    },
    female = { -- mp_f_freemode_01
        0,
    },
}

Config.BatterySystem       = {
    enable = false,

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

Config.Valet               = {

    GarageScript = "auto",

    RequestVehicle = true,

    ValetDrive = true,

    ServerSideSpawn = true,

    DeliveryFee = 2500,

    VAT = 0.02,
}

Config.Notifications       = {

    Enabled = true,

    MaxDistance = 10.0,

    NearbyVolumeMultiplier = 0.6,

    NearbyVolumeCap = 0.30,

    DuckLowerLevel = 0.15,

    RingtoneTtl = 60,

    DistanceCheckInterval = 1000,

    LowpassEnabled = true,

    LowpassCutoff = 1400,

    MuffleInVehicle = true,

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

function Config.GetAndroidItems()
    return Config.Android and Config.Android.Items or {}
end

function Config.IsAndroidItem(name)
    return Config.GetAndroidItems()[name] ~= nil
end

function Config.IsPhoneItem(name)
    if not name then return false end
    if name == Config.ItemName then return true end
    if Config.IsAndroidItem(name) then return true end
    if Config.PhoneCases and Config.PhoneCases.enable and Config.PhoneCases.items then
        return Config.PhoneCases.items[name] ~= nil
    end
    return false
end

function Config.GetCaseForItem(name)
    if not name or not Config.PhoneCases or not Config.PhoneCases.enable then return nil end
    local items = Config.PhoneCases.items or {}
    local mapped = items[name] or Config.GetAndroidItems()[name]
    if mapped then
        if mapped == 'default' and Config.PhoneCases.default and Config.PhoneCases.default ~= 'default' then
            return Config.PhoneCases.default
        end
        return mapped
    end
    for _, caseName in pairs(items) do
        if caseName == name then return name end
    end
    return nil
end

function Config.GetAllPhoneItemNames()
    local list = {}
    local seen = {}
    if Config.ItemName then
        list[#list + 1] = Config.ItemName
        seen[Config.ItemName] = true
    end
    for itemName in pairs(Config.GetAndroidItems()) do
        if not seen[itemName] then
            list[#list + 1] = itemName
            seen[itemName] = true
        end
    end
    if Config.PhoneCases and Config.PhoneCases.enable and Config.PhoneCases.items then
        for itemName in pairs(Config.PhoneCases.items) do
            if not seen[itemName] then
                list[#list + 1] = itemName
                seen[itemName] = true
            end
        end
    end
    return list
end

Config.Calendar = {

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

Config.Maps = {

    FriendLocationSharing = true,
}



Config.PhoneNumberColumn = 'phone_number'
Config.PhoneNumberMaxTries = 50
Config.HomePassword = ''
Config.Sounds = {
    ringtoneVolume = 0.5,  -- 0.0 – 1.0, your own phone ringing
    dialToneVolume = 0.25, -- while your outgoing call rings
}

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

Config.Home = Config.Home or { enable = false }

function Config.DebugPrint(msg)
    if Config and Config.Debug then
        print('^3[SY_SmartPhone:] ' .. tostring(msg) .. '^7')
    end
end
