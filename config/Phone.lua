-- Device ownership, accounts, number formats, profile images, Face Pass and battery.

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

Config.PhoneNumberColumn   = 'phone_number'
Config.PhoneNumberMaxTries = 50

Config.DefaultProfilePhoto = 'https://raw.githubusercontent.com/mantinedev/mantine/master/.demo/avatars/avatar-9.png'
Config.DefaultBannerPhoto  = './img/backgrounds/sy_aurora.webp' -- Behind the header of Framez profiles

-- Allow players with a PIN to enable Face Pass in Settings.
Config.FacePass            = true

-- Players with the sy_phone.admin ACE open any phone without its passcode.
-- add_ace group.admin sy_phone.admin allow
Config.AdminBypassLock     = false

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
