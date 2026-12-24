-- Job, Services, Clock, Health, Browser, Weather, Events, Calendar, Maps and Cards.

-- The Job app uses the active job and the same business vault as Bills.
Config.Jobby              = {
    SocietyResource = 'auto',  -- esx_addonaccount, qb-banking or Renewed-Banking
    VaultProvider = 'society', -- society: the Job app and Bills use the job account (falls back to billing while it is stopped)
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

-- Cards: the ID card, licences and job card come from the framework; tickets and coupons are
-- passes other resources issue with exports.SY_SmartPhone:AddWalletPass(src, pass).
Config.Cards = {
    Enabled = true,
    MaxPasses = 50, -- tickets and coupons a character can hold
}
