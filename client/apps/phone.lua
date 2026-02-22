local DEFAULT_CALL_REPEATS = 10
local DEFAULT_REPEAT_TIMEOUT = 2500

local function toCleanString(value)
    return ToCleanString(value)
end

local function normalizeContactNumber(value)
    local cleaned = toCleanString(value)
    if not cleaned then
        return nil
    end

    local digitsOnly = cleaned:gsub('%D', '')
    if digitsOnly ~= '' then
        return digitsOnly
    end

    return cleaned
end

local function normalizeContactFlag(value)
    if value == nil then
        return false
    end

    if value == true then
        return true
    end

    if value == false then
        return false
    end

    local asNumber = tonumber(value)
    if asNumber ~= nil then
        return asNumber >= 1
    end

    local asText = toCleanString(value)
    if asText then
        asText = asText:lower()
        return asText == '1' or asText == 'true' or asText == 'yes' or asText == 'on'
    end

    return false
end

local function normalizeContactEntry(raw)
    if type(raw) ~= 'table' then
        return nil
    end

    local number = normalizeContactNumber(raw.number or raw.target_phone)
    if not number then
        return nil
    end

    return {
        name = toCleanString(raw.name) or number,
        number = number,
        anonymous = raw.anonymous == true,
        favorite = normalizeContactFlag(raw.favorite ~= nil and raw.favorite or raw.fav),
        blocked = normalizeContactFlag(raw.blocked ~= nil and raw.blocked or raw.block)
    }
end

local function normalizeContacts(rawContacts)
    if type(rawContacts) ~= 'table' then
        return {}
    end

    local contacts = {}
    local seen = {}
    for _, value in pairs(rawContacts) do
        local normalized = normalizeContactEntry(value)
        if normalized then
            local key = normalized.number
            if not seen[key] then
                seen[key] = true
                contacts[#contacts + 1] = normalized
            end
        end
    end

    table.sort(contacts, function(a, b)
        local favA = a.favorite == true and 1 or 0
        local favB = b.favorite == true and 1 or 0
        if favA ~= favB then
            return favA > favB
        end

        local nameA = (a.name or ''):lower()
        local nameB = (b.name or ''):lower()
        if nameA == nameB then
            return (a.number or '') < (b.number or '')
        end
        return nameA < nameB
    end)

    return contacts
end

local function upsertContact(contacts, payload)
    local normalized = normalizeContactEntry(payload)
    local list = normalizeContacts(contacts)
    if not normalized then
        return list, nil
    end

    local replaced = false
    for i = 1, #list do
        if list[i].number == normalized.number then
            local preserveFavorite = type(payload) == 'table' and payload.favorite == nil and payload.fav == nil
            local preserveBlocked = type(payload) == 'table' and payload.blocked == nil and payload.block == nil
            local preserveAnonymous = type(payload) == 'table' and payload.anonymous == nil

            if preserveFavorite then
                normalized.favorite = list[i].favorite == true
            end
            if preserveBlocked then
                normalized.blocked = list[i].blocked == true
            end
            if preserveAnonymous then
                normalized.anonymous = list[i].anonymous == true
            end

            list[i] = normalized
            replaced = true
            break
        end
    end

    if not replaced then
        list[#list + 1] = normalized
    end

    return normalizeContacts(list), normalized
end

local function updateContactInList(contacts, currentNumber, updates)
    local normalizedCurrentNumber = normalizeContactNumber(currentNumber)
    local list = normalizeContacts(contacts)
    if not normalizedCurrentNumber then
        return list, nil, 'Invalid contact number.'
    end

    local index = nil
    for i = 1, #list do
        if list[i].number == normalizedCurrentNumber then
            index = i
            break
        end
    end

    if not index then
        return list, nil, 'Contact not found.'
    end

    local existing = list[index]
    local nextNumber = normalizeContactNumber(type(updates) == 'table' and updates.number or nil) or existing.number
    local nextName = toCleanString(type(updates) == 'table' and updates.name or nil) or existing.name or nextNumber
    local nextFavorite = existing.favorite == true
    local nextBlocked = existing.blocked == true
    local nextAnonymous = existing.anonymous == true

    if type(updates) == 'table' then
        if updates.favorite ~= nil then
            nextFavorite = normalizeContactFlag(updates.favorite)
        end
        if updates.blocked ~= nil then
            nextBlocked = normalizeContactFlag(updates.blocked)
        end
        if updates.anonymous ~= nil then
            nextAnonymous = updates.anonymous == true
        end
    end

    local normalized = normalizeContactEntry({
        name = nextName,
        number = nextNumber,
        favorite = nextFavorite,
        blocked = nextBlocked,
        anonymous = nextAnonymous
    })

    if not normalized then
        return list, nil, 'Invalid contact data.'
    end

    for i = 1, #list do
        if i ~= index and list[i].number == normalized.number then
            return list, nil, 'A contact with this number already exists.'
        end
    end

    list[index] = normalized
    return normalizeContacts(list), normalized, nil
end

local function removeContactByNumber(contacts, number)
    local normalizedNumber = normalizeContactNumber(number)
    local list = normalizeContacts(contacts)
    if not normalizedNumber then
        return list, false
    end

    local filtered = {}
    local removed = false
    for i = 1, #list do
        if list[i].number == normalizedNumber then
            removed = true
        else
            filtered[#filtered + 1] = list[i]
        end
    end

    return normalizeContacts(filtered), removed
end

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
    local phoneTitle = Locale and type(Locale.t) == 'function' and Locale.t('phone.title') or 'Phone'
    local callEndedMsg = Locale and type(Locale.t) == 'function' and Locale.t('phone.callEnded') or 'The call has been ended'
    if type(phoneNotification) == 'function' then
        phoneNotification(phoneTitle, callEndedMsg, 'phone')
    else
        SendNUIMessage({
            action = 'phoneNotification',
            data = {
                visible = true,
                title = phoneTitle,
                message = callEndedMsg,
                appId = 'phone',
                durationMs = 4000
            }
        })
    end

    SendNUIMessage({
        action = 'PhoneNotification',
        PhoneNotify = {
            title = phoneTitle,
            text = callEndedMsg,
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

local function pushContactsToNui()
    local phoneData = ensurePhoneData()
    SendNUIMessage({
        action = 'phone:contactsUpdate',
        data = phoneData.Contacts
    })
end

local function refreshContactsFromServer()
    local phoneData = ensurePhoneData()

    if lib and lib.callback and lib.callback.await then
        local ok, serverContacts = pcall(function()
            return lib.callback.await('SY_SmartPhone:server:GetContacts', false)
        end)

        if ok and type(serverContacts) == 'table' then
            phoneData.Contacts = normalizeContacts(serverContacts)
        else
            phoneData.Contacts = normalizeContacts(phoneData.Contacts)
        end
    else
        phoneData.Contacts = normalizeContacts(phoneData.Contacts)
    end

    pushContactsToNui()
    return phoneData.Contacts
end

local function syncCallDataToNui(phoneData)
    SendNUIMessage({
        action = 'SetupHomeCall',
        data = phoneData.CallData,
        CallData = phoneData.CallData,
    })
end

local function sendCancelOutgoingToNui()
    SendNUIMessage({
        action = 'CancelOutgoingCall',
        data = {},
    })
end

local function sendIncomingCallAlert(targetData, canceled, anonymousCall)
    local safeTargetData = type(targetData) == 'table' and targetData or {}
    local isCanceled = canceled == true
    local isAnonymous = anonymousCall == true

    SendNUIMessage({
        action = 'IncomingCallAlert',
        data = {
            CallData = safeTargetData,
            Canceled = isCanceled,
            AnonymousCall = isAnonymous,
        },
        CallData = safeTargetData,
        Canceled = isCanceled,
        AnonymousCall = isAnonymous,
    })
end

local function resetCallData(phoneData)
    phoneData.CallData.CallType = nil
    phoneData.CallData.InCall = false
    phoneData.CallData.AnsweredCall = false
    phoneData.CallData.TargetData = {}
    phoneData.CallData.CallId = nil
    phoneData.CallData.CallTime = 0
end

local function stopPhoneAnimationAndPropIfClosed(phoneData)
    if phoneData.isOpen then
        return
    end

    local animationLib = phoneData.AnimationData.lib
    local animationName = phoneData.AnimationData.anim
    if type(animationLib) == 'string' and type(animationName) == 'string' then
        StopAnimTask(PlayerPedId(), animationLib, animationName, 2.5)
    end
    deletePhone()
end

local function clearAnimationState(phoneData)
    phoneData.AnimationData.lib = nil
    phoneData.AnimationData.anim = nil
end

local function notifyMissedIncomingCall(phoneData, callData, anonymousCall)
    sendIncomingCallAlert(phoneData.CallData.TargetData, true, anonymousCall)
    TriggerServerEvent('SY_SmartPhone:server:AddRecentCall', 'missed', callData)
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
    cb(refreshContactsFromServer())
end)

RegisterNUICallback('phone:addContact', function(data, cb)
    local phoneData = ensurePhoneData()
    local payload = type(data) == 'table' and data or {}
    local number = normalizeContactNumber(payload.number)
    local name = toCleanString(payload.name)

    if not number then
        cb({
            ok = false,
            error = 'Phone number is required.'
        })
        return
    end

    local displayName = name or number

    if lib and lib.callback and lib.callback.await then
        local ok, response = pcall(function()
            return lib.callback.await('SY_SmartPhone:server:AddContact', false, {
                name = displayName,
                number = number
            })
        end)

        if ok and type(response) == 'table' then
            if response.ok == true then
                if type(response.contacts) == 'table' then
                    phoneData.Contacts = normalizeContacts(response.contacts)
                else
                    local updatedContacts = upsertContact(phoneData.Contacts, {
                        name = displayName,
                        number = number
                    })
                    phoneData.Contacts = updatedContacts
                end

                local addedContact = normalizeContactEntry(response.contact) or {
                    name = displayName,
                    number = number,
                    favorite = false,
                    blocked = false
                }

                pushContactsToNui()

                cb({
                    ok = true,
                    contact = addedContact,
                    contacts = phoneData.Contacts
                })
                return
            end

            cb({
                ok = false,
                error = toCleanString(response.error) or 'Failed to save contact.'
            })
            return
        end
    end

    local updatedContacts, addedContact = upsertContact(phoneData.Contacts, {
        name = displayName,
        number = number
    })
    phoneData.Contacts = updatedContacts
    pushContactsToNui()

    cb({
        ok = true,
        contact = addedContact or {
            name = displayName,
            number = number,
            favorite = false,
            blocked = false
        },
        contacts = phoneData.Contacts
    })
end)

RegisterNUICallback('phone:updateContact', function(data, cb)
    local phoneData = ensurePhoneData()
    local payload = type(data) == 'table' and data or {}
    local currentNumber = normalizeContactNumber(payload.currentNumber or payload.number or payload.target_phone)
    local nextNumber = normalizeContactNumber(payload.number or payload.target_phone)
    local nextName = toCleanString(payload.name)

    if not currentNumber then
        cb({
            ok = false,
            error = 'Contact number is required.'
        })
        return
    end

    local updatePayload = {
        currentNumber = currentNumber,
        number = nextNumber,
        name = nextName,
        favorite = payload.favorite,
        blocked = payload.blocked
    }

    if lib and lib.callback and lib.callback.await then
        local ok, response = pcall(function()
            return lib.callback.await('SY_SmartPhone:server:UpdateContact', false, updatePayload)
        end)

        if ok and type(response) == 'table' then
            if response.ok == true then
                local updatedContact = normalizeContactEntry(response.contact)
                if type(response.contacts) == 'table' then
                    phoneData.Contacts = normalizeContacts(response.contacts)
                else
                    local updatedContacts, localUpdatedContact, localError = updateContactInList(
                        phoneData.Contacts,
                        currentNumber,
                        updatePayload
                    )
                    if localError then
                        cb({
                            ok = false,
                            error = localError
                        })
                        return
                    end
                    phoneData.Contacts = updatedContacts
                    if not updatedContact then
                        updatedContact = localUpdatedContact
                    end
                end

                if not updatedContact then
                    local _, localUpdatedContact = updateContactInList(phoneData.Contacts, currentNumber, updatePayload)
                    updatedContact = localUpdatedContact
                end

                pushContactsToNui()

                cb({
                    ok = true,
                    contact = updatedContact,
                    contacts = phoneData.Contacts
                })
                return
            end

            cb({
                ok = false,
                error = toCleanString(response.error) or 'Failed to update contact.'
            })
            return
        end
    end

    local updatedContacts, updatedContact, localError = updateContactInList(
        phoneData.Contacts,
        currentNumber,
        updatePayload
    )
    if localError then
        cb({
            ok = false,
            error = localError
        })
        return
    end

    phoneData.Contacts = updatedContacts
    pushContactsToNui()

    cb({
        ok = true,
        contact = updatedContact,
        contacts = phoneData.Contacts
    })
end)

RegisterNUICallback('phone:deleteContact', function(data, cb)
    local phoneData = ensurePhoneData()
    local payload = type(data) == 'table' and data or {}
    local number = normalizeContactNumber(payload.number or payload.target_phone)

    if not number then
        cb({
            ok = false,
            error = 'Contact number is required.'
        })
        return
    end

    if lib and lib.callback and lib.callback.await then
        local ok, response = pcall(function()
            return lib.callback.await('SY_SmartPhone:server:DeleteContact', false, {
                number = number
            })
        end)

        if ok and type(response) == 'table' then
            if response.ok == true then
                if type(response.contacts) == 'table' then
                    phoneData.Contacts = normalizeContacts(response.contacts)
                else
                    local filteredContacts, removed = removeContactByNumber(phoneData.Contacts, number)
                    if not removed then
                        cb({
                            ok = false,
                            error = 'Contact not found.'
                        })
                        return
                    end
                    phoneData.Contacts = filteredContacts
                end

                pushContactsToNui()

                cb({
                    ok = true,
                    contacts = phoneData.Contacts
                })
                return
            end

            cb({
                ok = false,
                error = toCleanString(response.error) or 'Failed to delete contact.'
            })
            return
        end
    end

    local filteredContacts, removed = removeContactByNumber(phoneData.Contacts, number)
    if not removed then
        cb({
            ok = false,
            error = 'Contact not found.'
        })
        return
    end

    phoneData.Contacts = filteredContacts
    pushContactsToNui()

    cb({
        ok = true,
        contacts = phoneData.Contacts
    })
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
    syncCallDataToNui(phoneData)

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

    resetCallData(phoneData)
    stopPhoneAnimationAndPropIfClosed(phoneData)
    clearAnimationState(phoneData)

    TriggerServerEvent('SY_SmartPhone:server:SetCallState', false)
    sendCallEndedNotification()
    syncCallDataToNui(phoneData)
    sendCancelOutgoingToNui()
end

function AnswerCall(skipServerSync)
    local phoneData = ensurePhoneData()
    local hasIncomingOrOutgoing = phoneData.CallData.CallType == 'incoming' or phoneData.CallData.CallType == 'outgoing'
    if hasIncomingOrOutgoing and phoneData.CallData.InCall and not phoneData.CallData.AnsweredCall then
        phoneData.CallData.CallType = 'ongoing'
        phoneData.CallData.AnsweredCall = true
        phoneData.CallData.CallTime = 0

        SendNUIMessage({ action = 'AnswerCall', data = phoneData.CallData, CallData = phoneData.CallData })
        syncCallDataToNui(phoneData)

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

    resetCallData(phoneData)

    local phoneTitle = Locale and type(Locale.t) == 'function' and Locale.t('phone.title') or 'Phone'
    local noIncomingMsg = Locale and type(Locale.t) == 'function' and Locale.t('phone.noIncomingCall') or "You don't have an incoming call..."
    if type(phoneNotification) == 'function' then
        phoneNotification(phoneTitle, noIncomingMsg, 'phone')
    else
        SendNUIMessage({
            action = 'phoneNotification',
            data = {
                visible = true,
                title = phoneTitle,
                message = noIncomingMsg,
                appId = 'phone',
                durationMs = 3500
            }
        })
    end

    SendNUIMessage({
        action = 'PhoneNotification',
        PhoneNotify = {
            title = phoneTitle,
            text = noIncomingMsg,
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

    resetCallData(phoneData)
    stopPhoneAnimationAndPropIfClosed(phoneData)
    clearAnimationState(phoneData)

    TriggerServerEvent('SY_SmartPhone:server:SetCallState', false)
    sendCallEndedNotification()
    syncCallDataToNui(phoneData)
    sendCancelOutgoingToNui()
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

    syncCallDataToNui(phoneData)

    local repeats = getCallRepeats()
    local timeout = getRepeatTimeout()

    for _ = 1, repeats + 1 do
        if phoneData.CallData.AnsweredCall then
            break
        end

        if repeatCount + 1 == repeats + 1 then
            notifyMissedIncomingCall(phoneData, callData, anonymousCall)
            resetCallData(phoneData)
            TriggerServerEvent('SY_SmartPhone:server:SetCallState', false)
            syncCallDataToNui(phoneData)
            break
        end

        if not phoneData.CallData.InCall then
            notifyMissedIncomingCall(phoneData, callData, anonymousCall)
            break
        end

        if hasPhoneItem() then
            repeatCount = repeatCount + 1
            TriggerServerEvent('InteractSound_SV:PlayOnSource', 'ringing', 0.2)

            if not phoneData.isOpen then
                sendIncomingCallAlert(phoneData.CallData.TargetData, false, anonymousCall)
            end
        end

        Wait(timeout)
    end
end)
