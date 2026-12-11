Config = {}

-- Framework: 'esx' | 'qbcore' | 'qbox'
Config.Framework = 'esx'

Config.DarkMode = false
Config.HomePassword = ''                  -- Up to four digits. Empty disables the lock-screen PIN.
Config.language = 'en'
Config.PhoneNumberColumn = 'phone_number' -- column in ESX `users` table
Config.PhoneNumberFormat = '55XXX'        -- X = random digit
Config.PhoneNumberMaxTries = 50

-- ─────────────────────────────────────────────────────────────────────────────
-- SOUNDS (built in; replaces InteractSound)
-- Files live in web/sounds/<name>.mp3 and must be listed in shared/sounds.lua.
-- ─────────────────────────────────────────────────────────────────────────────
Config.Sounds = {
    ringtoneVolume = 0.5,   -- 0.0 – 1.0, your own phone ringing
    dialToneVolume = 0.25,  -- while your outgoing call rings
    nearbyDistance = 8.0,   -- meters: players closer than this hear your phone ring
    maxLoopSeconds = 60,    -- a looping sound stops by itself after this long
}

-- ─────────────────────────────────────────────────────────────────────────────
-- GIFS (Messages)
-- One provider at a time. Put its API key in server/config.lua (server only).
-- ─────────────────────────────────────────────────────────────────────────────
Config.Gif = {
    enable = true,
    provider = 'tenor', -- 'tenor' | 'giphy'
    limit = 24,         -- GIFs per search (4–50)
}

-- ─────────────────────────────────────────────────────────────────────────────
-- BATTERY SYSTEM
-- The battery drains over time and charges in a vehicle or with a power bank.
-- At 0% the phone will not open or ring. Turn `enable` off to stay at 100%.
-- ─────────────────────────────────────────────────────────────────────────────
Config.Battery = {
    enable = false,

    defaultBattery = 100,           -- level for a player with no saved battery (0–100)
    drainRate = 1,                  -- % lost each drain tick
    drainInterval = 10,             -- minutes between drain ticks

    vehicleCharging = true,         -- charge while sitting in a vehicle
    vehicleChargeRate = 2,          -- % added each vehicle tick
    vehicleChargeInterval = 30,     -- seconds between vehicle ticks

    powerBankItemName = 'powerbank',-- usable item; empty string disables it
    powerBankCharge = 100,          -- total % one power bank can give
    powerBankChargeRate = 10,       -- % added each power bank tick
    powerBankChargeInterval = 10,   -- seconds between power bank ticks
}
