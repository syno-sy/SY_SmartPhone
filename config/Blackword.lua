Config = Config or {}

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

Config.FilterText = { events = Config.Events.EnableBlackWord, message = true, framez = true }

local function fold(text)
    for char, replacement in pairs(Config.TurkishCharMap) do
        text = text:gsub(char, replacement)
    end
    return text:lower()
end

local blocked = {}
for _, word in ipairs(Config.BlackWords) do blocked[fold(word)] = true end

function PhoneTextBlocked(app, text)
    if not Config.FilterText[app] or type(text) ~= 'string' then return false end
    for word in fold(text):gmatch('[%w_]+') do
        if blocked[word] then return true end
    end
    return false
end
