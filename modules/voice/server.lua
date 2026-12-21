-- SaltyChat joins calls on the server (modules/voice/client.lua asks). Only a member may join.
---@param callId integer|string
---@param joining boolean
RegisterNetEvent('SY_SmartPhone:server:voiceCall', function(callId, joining)
    local src = source
    if GetPhoneVoiceScript() ~= 'salty' then return end
    if type(joining) ~= 'boolean' then return end
    local key = ToCleanString(tonumber(callId))
    if not key then return end
    if joining == true then
        if not SySmartPhone.IsCallMember(src, key) then return end
        exports.saltychat:AddPlayerToCall(key, src)
    else
        exports.saltychat:RemovePlayerFromCall(key, src)
    end
end)
