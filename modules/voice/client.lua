---@param name string
---@return table
local function voiceExport(name)
    return exports[PhoneVoiceResources[name]]
end

---@class SYPhoneVoice
PhoneVoice = {}

--- Connect the local player to the active phone voice channel.
---@param callId integer
function PhoneVoice.join(callId)
    local script = callId and GetPhoneVoiceScript()
    if not script then return end
    pcall(function()
        if script == 'pma' or script == 'mumble' then
            voiceExport(script):addPlayerToCall(callId)
        elseif script == 'toko' then
            voiceExport(script):addPlayerToRadio(callId)
        elseif script == 'salty' then
            TriggerServerEvent('SY_SmartPhone:server:voiceCall', callId, true)
        end
    end)
end

--- Disconnect the player from the phone voice channel.
---@param callId? integer
function PhoneVoice.leave(callId)
    local script = callId and GetPhoneVoiceScript()
    if not script then return end
    pcall(function()
        if script == 'pma' then
            voiceExport(script):removePlayerFromCall(callId)
        elseif script == 'mumble' then
            voiceExport(script):removePlayerFromCall()
        elseif script == 'toko' then
            voiceExport(script):removePlayerFromRadio(callId)
        elseif script == 'salty' then
            TriggerServerEvent('SY_SmartPhone:server:voiceCall', callId, false)
        end
    end)
end

--- Read the local talking state from the selected voice provider.
---@return boolean
function PhoneVoice.isTalking()
    local script = GetPhoneVoiceScript()
    if script == 'pma' or script == 'mumble' then
        return MumbleIsPlayerTalking(PlayerId())
    end
    return NetworkIsPlayerTalking(PlayerId())
end

--- True when the voice script can mute a single caller and change call volume.
---@return boolean
function PhoneVoice.isMumble()
    local script = GetPhoneVoiceScript()
    return script == 'pma' or script == 'mumble'
end

--- Mutes or unmutes one caller for this player only (Mumble scripts). With setVolume the
--- caller's volume is set too: silent when muted, the call volume when not.
---@param id integer
---@param muted boolean
---@param setVolume? boolean
function PhoneVoice.setPeerMuted(id, muted, setVolume)
    if not PhoneVoice.isMumble() then return end
    pcall(function()
        local volume = 1.0
        if GetPhoneVoiceScript() == 'pma' then
            local voice = voiceExport('pma')
            if (voice:isPlayerMuted(id) == true) ~= muted then voice:toggleMutePlayer(id) end
            volume = voice:getCallVolume() / 100
        end
        if setVolume then MumbleSetVolumeOverrideByServerId(id, muted and 0.0 or volume) end
    end)
end

--- The call volume in percent, or nil when the voice script has none.
---@return number?
function PhoneVoice.getCallVolume()
    if GetPhoneVoiceScript() ~= 'pma' then return nil end
    local ok, volume = pcall(function() return voiceExport('pma'):getCallVolume() end)
    return ok and volume or nil
end

---@param percent number
---@return boolean, string?
function PhoneVoice.setCallVolume(percent)
    if GetPhoneVoiceScript() ~= 'pma' then return false end
    return pcall(function() voiceExport('pma'):setCallVolume(percent) end)
end
