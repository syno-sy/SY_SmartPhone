-- Call voice for every supported voice resource (Config.VoiceSettings.VoiceScript).
-- 'auto' picks the first one that is running. Peer mute and speaker volume need a
-- Mumble based script (pma-voice, mumble-voip); the others still join and leave calls.

PhoneVoiceResources = {
    pma = 'pma-voice',
    mumble = 'mumble-voip',
    salty = 'saltychat',
    toko = 'tokovoip_script',
}
local DETECT_ORDER = { 'pma', 'salty', 'toko', 'mumble' }

---@return string?
function GetPhoneVoiceScript()
    local wanted = tostring(Config.VoiceSettings.VoiceScript or 'auto'):lower()
    if wanted ~= 'auto' then
        return PhoneVoiceResources[wanted] and GetResourceState(PhoneVoiceResources[wanted]) == 'started' and wanted or nil
    end
    for _, name in ipairs(DETECT_ORDER) do
        if GetResourceState(PhoneVoiceResources[name]) == 'started' then return name end
    end
    return nil
end
