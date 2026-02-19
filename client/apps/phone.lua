local DEFAULT_CALL_REPEATS = 10
local DEFAULT_REPEAT_TIMEOUT = 2500

local function ensurePhoneData()
    PhoneData = PhoneData or {}
    PhoneData.isOpen = PhoneData.isOpen == true
    PhoneData.AnimationData = PhoneData.AnimationData or { lib = nil, anim = nil }
    PhoneData.CallData = PhoneData.CallData or {
        InCall = false,
        CallType = nil,
        AnsweredCall = false,
        TargetData = {},
        CallId = nil
    }
    PhoneData.PlayerData = PhoneData.PlayerData or {}
    PhoneData.PlayerData.charinfo = PhoneData.PlayerData.charinfo or { phone = '' }
    PhoneData.Contacts = type(PhoneData.Contacts) == 'table' and PhoneData.Contacts or {}
    PhoneData.RecentCalls = type(PhoneData.RecentCalls) == 'table' and PhoneData.RecentCalls or {}
    return PhoneData
end

local function getCallRepeats()
    local repeats = tonumber(Config.CallRepeats)
    if not repeats or repeats < 1 then
        return DEFAULT_CALL_REPEATS
    end

    return math.floor(repeats)
end

local function getRepeatTimeout()
    local timeout = tonumber(Config.RepeatTimeout)
    if not timeout or timeout < 250 then
        return DEFAULT_REPEAT_TIMEOUT
    end

    return math.floor(timeout)
end

local function safeRemoveFromVoiceCall(callId)
    if not callId then
        return
    end

    if GetResourceState('pma-voice') ~= 'started' then
        return
    end

    pcall(function()
        exports['pma-voice']:removePlayerFromCall(callId)
    end)
end

local function safeAddToVoiceCall(callId)
    if not callId then
        return
    end

    if GetResourceState('pma-voice') ~= 'started' then
        return
    end

    pcall(function()
        exports['pma-voice']:addPlayerToCall(callId)
    end)
end

local function sendCallEndedNotification()
    if type(phoneNotification) == 'function' then
        phoneNotification('Phone', 'The call has been ended', 'phone')
    else
        SendNUIMessage({
            action = 'phoneNotification',
            data = {
                visible = true,
                title = 'Phone',
                message = 'The call has been ended',
                appId = 'phone',
                durationMs = 4000
            }
        })
    end

    SendNUIMessage({
        action = 'PhoneNotification',
        PhoneNotify = {
            title = 'Phone',
            text = 'The call has been ended',
            icon = 'fas fa-phone',
            color = '#e84118',
        },
    })
end

local function hasPhoneItem()
    if not (lib and lib.callback and lib.callback.await) then
        return true
    end

    local ok, result = pcall(function()
        return lib.callback.await('SY_SmartPhone:server:has_phone', false)
    end)
    if not ok then
        return true
    end

    if type(result) == 'boolean' then
        return result
    end

    return true
end

local function refreshOwnPhoneNumber()
    local phoneData = ensurePhoneData()
    if not (lib and lib.callback and lib.callback.await) then
        return phoneData.PlayerData.charinfo.phone or ''
    end

    local ok, data = pcall(function()
        return lib.callback.await('SY_SmartPhone:server:GetSelfPhoneData', false)
    end)
    if not ok or type(data) ~= 'table' then
        return phoneData.PlayerData.charinfo.phone or ''
    end

    if data.number ~= nil then
        local number = tostring(data.number)
        if number ~= '' then
            phoneData.PlayerData.charinfo.phone = number
        end
    end

    if type(data.name) == 'string' and data.name ~= '' then
        phoneData.PlayerData.name = data.name
    end

    return phoneData.PlayerData.charinfo.phone or ''
end

local function toNumberSeed(value)
    local text = tostring(value or ''):gsub('%D', '')
    if text == '' then
        return nil
    end

    return tonumber(text)
end

local function pushRecentCallsToNui()
    local phoneData = ensurePhoneData()
    SendNUIMessage({
        action = 'phone:recentCallsUpdate',
        data = phoneData.RecentCalls
    })
end

-- NUI callbacks
RegisterNUICallback('CancelOutgoingCall', function(_, cb)
    CancelCall()
    cb('ok')
end)

RegisterNUICallback('DenyIncomingCall', function(_, cb)
    CancelCall()
    cb('ok')
end)

RegisterNUICallback('CancelOngoingCall', function(_, cb)
    CancelCall()
    cb('ok')
end)

RegisterNUICallback('AnswerCall', function(_, cb)
    AnswerCall(false)
    cb('ok')
end)

RegisterNUICallback('CallContact', function(data, cb)
    local phoneData = ensurePhoneData()
    local payload = type(data) == 'table' and data or {}
    local contactData = type(payload.ContactData) == 'table' and payload.ContactData or {}

    lib.callback('SY_SmartPhone:server:GetCallState', false, function(canCall, isOnline)
        local status = {
            CanCall = canCall == true,
            IsOnline = isOnline == true,
            InCall = phoneData.CallData.InCall == true,
        }

        cb(status)

        local targetNumber = tostring(contactData.number or '')
        local ownNumber = tostring(phoneData.PlayerData.charinfo.phone or '')
        if status.CanCall and not status.InCall and targetNumber ~= '' and targetNumber ~= ownNumber then
            CallContact(contactData, payload.Anonymous == true)
        end
    end, contactData)
end)

RegisterNUICallback('phone:getRecentCalls', function(data, cb)
    local phoneData = ensurePhoneData()
    local payload = type(data) == 'table' and data or {}
    local limit = math.floor(tonumber(payload.limit) or 30)
    if limit < 1 then
        limit = 1
    elseif limit > 100 then
        limit = 100
    end

    local recentCalls = phoneData.RecentCalls
    if lib and lib.callback and lib.callback.await then
        local ok, serverCalls = pcall(function()
            return lib.callback.await('SY_SmartPhone:server:GetRecentCalls', false, limit)
        end)

        if ok and type(serverCalls) == 'table' then
            phoneData.RecentCalls = serverCalls
            recentCalls = serverCalls
        end
    end

    cb(recentCalls)
    pushRecentCallsToNui()
end)

RegisterNUICallback('phone:getContacts', function(_, cb)
    local phoneData = ensurePhoneData()
    cb(phoneData.Contacts)
end)

-- functions
function GenerateCallId(caller, target)
    local callerSeed = toNumberSeed(caller) or (GetPlayerServerId(PlayerId()) or 0)
    local targetSeed = toNumberSeed(target) or 0
    local timeSeed = GetGameTimer() % 100000
    local callId = math.floor((callerSeed * 31 + targetSeed * 17 + timeSeed) % 2147483647)

    if callId < 10000 then
        callId = callId + 10000
    end

    return callId
end

function CallContact(callData, anonymousCall)
    local phoneData = ensurePhoneData()
    local targetData = type(callData) == 'table' and callData or {}
    if targetData.number == nil then
        return
    end

    local ownPhoneNumber = refreshOwnPhoneNumber()
    phoneData.CallData.CallType = 'outgoing'
    phoneData.CallData.InCall = true
    phoneData.CallData.TargetData = targetData
    phoneData.CallData.AnsweredCall = false
    phoneData.CallData.CallId = GenerateCallId(ownPhoneNumber, targetData.number)
    SendNUIMessage({
        action = 'SetupHomeCall',
        data = phoneData.CallData,
        CallData = phoneData.CallData,
    })

    TriggerServerEvent('SY_SmartPhone:server:CallContact', phoneData.CallData.TargetData, phoneData.CallData.CallId,
        anonymousCall == true)
    TriggerServerEvent('SY_SmartPhone:server:SetCallState', true)

    local repeats = getCallRepeats()
    local timeout = getRepeatTimeout()
    local repeatCount = 0

    for _ = 1, repeats + 1 do
        if phoneData.CallData.AnsweredCall then
            break
        end

        if repeatCount + 1 == repeats + 1 then
            CancelCall()
            break
        end

        if not phoneData.CallData.InCall then
            break
        end

        repeatCount = repeatCount + 1
        TriggerServerEvent('InteractSound_SV:PlayOnSource', 'demo', 0.1)
        Wait(timeout)
    end
end

function CancelCall()
    local phoneData = ensurePhoneData()
    TriggerServerEvent('SY_SmartPhone:server:CancelCall', phoneData.CallData)

    if phoneData.CallData.CallType == 'ongoing' then
        safeRemoveFromVoiceCall(phoneData.CallData.CallId)
    end

    phoneData.CallData.CallType = nil
    phoneData.CallData.InCall = false
    phoneData.CallData.AnsweredCall = false
    phoneData.CallData.TargetData = {}
    phoneData.CallData.CallId = nil

    if not phoneData.isOpen then
        local animationLib = phoneData.AnimationData.lib
        local animationName = phoneData.AnimationData.anim
        if type(animationLib) == 'string' and type(animationName) == 'string' then
            StopAnimTask(PlayerPedId(), animationLib, animationName, 2.5)
        end
        deletePhone()
    end

    phoneData.AnimationData.lib = nil
    phoneData.AnimationData.anim = nil

    TriggerServerEvent('SY_SmartPhone:server:SetCallState', false)
    sendCallEndedNotification()

    SendNUIMessage({
        action = 'SetupHomeCall',
        data = phoneData.CallData,
        CallData = phoneData.CallData,
    })

    SendNUIMessage({
        action = 'CancelOutgoingCall',
        data = {},
    })
end

function AnswerCall(skipServerSync)
    local phoneData = ensurePhoneData()
    local hasIncomingOrOutgoing = phoneData.CallData.CallType == 'incoming' or phoneData.CallData.CallType == 'outgoing'
    if hasIncomingOrOutgoing and phoneData.CallData.InCall and not phoneData.CallData.AnsweredCall then
        phoneData.CallData.CallType = 'ongoing'
        phoneData.CallData.AnsweredCall = true
        phoneData.CallData.CallTime = 0

        SendNUIMessage({ action = 'AnswerCall', data = phoneData.CallData, CallData = phoneData.CallData })
        SendNUIMessage({ action = 'SetupHomeCall', data = phoneData.CallData, CallData = phoneData.CallData })

        TriggerServerEvent('SY_SmartPhone:server:SetCallState', true)

        if phoneData.isOpen then
            DoPhoneAnimation('cellphone_text_to_call')
        else
            DoPhoneAnimation('cellphone_call_listen_base')
        end

        CreateThread(function()
            while phoneData.CallData.AnsweredCall do
                phoneData.CallData.CallTime = (phoneData.CallData.CallTime or 0) + 1
                SendNUIMessage({
                    action = 'UpdateCallTime',
                    data = {
                        Time = phoneData.CallData.CallTime,
                        Name = phoneData.CallData.TargetData.name,
                    },
                    Time = phoneData.CallData.CallTime,
                    Name = phoneData.CallData.TargetData.name,
                })

                Wait(1000)
            end
        end)

        if not skipServerSync then
            TriggerServerEvent('SY_SmartPhone:server:AnswerCall', phoneData.CallData)
        end

        safeAddToVoiceCall(phoneData.CallData.CallId)
        return
    end

    phoneData.CallData.InCall = false
    phoneData.CallData.CallType = nil
    phoneData.CallData.AnsweredCall = false

    if type(phoneNotification) == 'function' then
        phoneNotification('Phone', "You don't have an incoming call...", 'phone')
    else
        SendNUIMessage({
            action = 'phoneNotification',
            data = {
                visible = true,
                title = 'Phone',
                message = "You don't have an incoming call...",
                appId = 'phone',
                durationMs = 3500
            }
        })
    end

    SendNUIMessage({
        action = 'PhoneNotification',
        PhoneNotify = {
            title = 'Phone',
            text = "You don't have an incoming call...",
            icon = 'fas fa-phone',
            color = '#e84118',
        },
    })
end

function IsNumberInContacts(num)
    local phoneData = ensurePhoneData()
    local fallback = num
    for _, contact in pairs(phoneData.Contacts) do
        if num == contact.number then
            fallback = contact.name
            break
        end
    end

    return fallback
end

-- events
RegisterNetEvent('SY_SmartPhone:client:AnswerCall', function()
    AnswerCall(true)
end)

RegisterNetEvent('SY_SmartPhone:client:CancelCall', function()
    local phoneData = ensurePhoneData()
    if phoneData.CallData.CallType == 'ongoing' then
        SendNUIMessage({ action = 'CancelOngoingCall', data = {} })
        safeRemoveFromVoiceCall(phoneData.CallData.CallId)
    end

    phoneData.CallData.CallType = nil
    phoneData.CallData.InCall = false
    phoneData.CallData.AnsweredCall = false
    phoneData.CallData.TargetData = {}

    if not phoneData.isOpen then
        local animationLib = phoneData.AnimationData.lib
        local animationName = phoneData.AnimationData.anim
        if type(animationLib) == 'string' and type(animationName) == 'string' then
            StopAnimTask(PlayerPedId(), animationLib, animationName, 2.5)
        end
        deletePhone()
    end

    phoneData.AnimationData.lib = nil
    phoneData.AnimationData.anim = nil

    TriggerServerEvent('SY_SmartPhone:server:SetCallState', false)
    sendCallEndedNotification()

    SendNUIMessage({
        action = 'SetupHomeCall',
        data = phoneData.CallData,
        CallData = phoneData.CallData,
    })

    SendNUIMessage({
        action = 'CancelOutgoingCall',
        data = {},
    })
end)

RegisterNetEvent('SY_SmartPhone:client:AddRecentCall', function(data, time, callType)
    local phoneData = ensurePhoneData()
    local payload = type(data) == 'table' and data or {}
    phoneData.RecentCalls[#phoneData.RecentCalls + 1] = {
        name = IsNumberInContacts(payload.number),
        time = time,
        type = callType,
        number = payload.number,
        anonymous = payload.anonymous
    }

    if type(Config.PhoneApplications) == 'table' and type(Config.PhoneApplications.phone) == 'table' then
        local alerts = tonumber(Config.PhoneApplications.phone.Alerts) or 0
        Config.PhoneApplications.phone.Alerts = alerts + 1
        SendNUIMessage({
            action = 'RefreshAppAlerts',
            AppData = Config.PhoneApplications
        })
    end

    pushRecentCallsToNui()
end)

RegisterNetEvent('SY_SmartPhone:client:GetCalled', function(callerNumber, callId, anonymousCall)
    local phoneData = ensurePhoneData()
    local repeatCount = 0
    local callData = {
        number = callerNumber,
        name = IsNumberInContacts(callerNumber),
        anonymous = anonymousCall == true
    }

    if anonymousCall then
        callData.name = 'Anonymous'
    end

    phoneData.CallData.CallType = 'incoming'
    phoneData.CallData.InCall = true
    phoneData.CallData.AnsweredCall = false
    phoneData.CallData.TargetData = callData
    phoneData.CallData.CallId = callId

    TriggerServerEvent('SY_SmartPhone:server:SetCallState', true)

    SendNUIMessage({
        action = 'SetupHomeCall',
        data = phoneData.CallData,
        CallData = phoneData.CallData,
    })

    local repeats = getCallRepeats()
    local timeout = getRepeatTimeout()

    for _ = 1, repeats + 1 do
        if phoneData.CallData.AnsweredCall then
            break
        end

        if repeatCount + 1 == repeats + 1 then
            SendNUIMessage({
                action = 'IncomingCallAlert',
                data = {
                    CallData = phoneData.CallData.TargetData,
                    Canceled = true,
                    AnonymousCall = anonymousCall,
                },
                CallData = phoneData.CallData.TargetData,
                Canceled = true,
                AnonymousCall = anonymousCall,
            })
            TriggerServerEvent('SY_SmartPhone:server:AddRecentCall', 'missed', callData)

            phoneData.CallData.CallType = nil
            phoneData.CallData.InCall = false
            phoneData.CallData.AnsweredCall = false
            phoneData.CallData.TargetData = {}
            phoneData.CallData.CallId = nil

            TriggerServerEvent('SY_SmartPhone:server:SetCallState', false)
            SendNUIMessage({
                action = 'SetupHomeCall',
                data = phoneData.CallData,
                CallData = phoneData.CallData,
            })
            break
        end

        if not phoneData.CallData.InCall then
            SendNUIMessage({
                action = 'IncomingCallAlert',
                data = {
                    CallData = phoneData.CallData.TargetData,
                    Canceled = true,
                    AnonymousCall = anonymousCall,
                },
                CallData = phoneData.CallData.TargetData,
                Canceled = true,
                AnonymousCall = anonymousCall,
            })
            TriggerServerEvent('SY_SmartPhone:server:AddRecentCall', 'missed', callData)
            break
        end

        if hasPhoneItem() then
            repeatCount = repeatCount + 1
            TriggerServerEvent('InteractSound_SV:PlayOnSource', 'ringing', 0.2)

            if not phoneData.isOpen then
                SendNUIMessage({
                    action = 'IncomingCallAlert',
                    data = {
                        CallData = phoneData.CallData.TargetData,
                        Canceled = false,
                        AnonymousCall = anonymousCall,
                    },
                    CallData = phoneData.CallData.TargetData,
                    Canceled = false,
                    AnonymousCall = anonymousCall,
                })
            end
        end

        Wait(timeout)
    end
end)
