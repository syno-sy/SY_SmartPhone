local DEFAULT_CALL_REPEATS = 10
local DEFAULT_REPEAT_TIMEOUT = 2500

local toCleanString = ToCleanString

--- Produce a comparable contact number for lookup and deduplication.
---@param value any
---@return string?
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

---@param value any
---@return boolean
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

--- Convert a contact record into the phone contact format.
---@param raw any
---@return table?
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

---@param rawContacts table
---@return table[]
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

    ---@param a table
    ---@param b table
    ---@return boolean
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

---@param contacts table
---@param payload table
---@return table[] contacts, table? contact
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

--- Update a contact unless the new number would duplicate an existing entry.
---@param contacts table
---@param currentNumber SYPhoneNumber
---@param updates table
---@return table[] contacts, table? contact, string? error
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

---@param contacts table
---@param number SYPhoneNumber
---@return table[] contacts, boolean removed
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

local ensurePhoneData = EnsurePhoneData

---@return number
local function getCallRepeats()
    local repeats = tonumber(Config.CallRepeats)
    if not repeats or repeats < 1 then
        return DEFAULT_CALL_REPEATS
    end

    return math.floor(repeats)
end

---@return number
local function getRepeatTimeout()
    local timeout = tonumber(Config.RepeatTimeout)
    if not timeout or timeout < 250 then
        return DEFAULT_REPEAT_TIMEOUT
    end

    return math.floor(timeout)
end

-- Call mute works on the listening side: each member silences a muted peer (modules/voice).
local mutedPeers = {}
local speakerRestore = nil

---@param id integer
---@param muted boolean
---@param inCall boolean
local function setPeerMuted(id, muted, inCall)
    if (mutedPeers[id] == true) == muted then return end
    mutedPeers[id] = muted or nil
    PhoneVoice.setPeerMuted(id, muted, muted or inCall)
end

-- shortcut: speaker only raises the call volume for you, nearby players do not hear the call.
---@param on boolean
---@return boolean
local function setSpeaker(on)
    if on and not speakerRestore then
        local volume = PhoneVoice.getCallVolume()
        if not volume then return false end
        speakerRestore = volume
        PhoneVoice.setCallVolume(100)
    elseif not on and speakerRestore then
        PhoneVoice.setCallVolume(speakerRestore)
        speakerRestore = nil
    end

    -- setCallVolume resets every call volume, so silence muted peers again.
    for id in pairs(mutedPeers) do
        PhoneVoice.setPeerMuted(id, true, true)
    end
    return speakerRestore ~= nil
end

--- Disconnect the voice channel for the current call.
local function clearCallVoice()
    for id in pairs(mutedPeers) do
        setPeerMuted(id, false, false)
    end
    setSpeaker(false)
end

--- Notify the player that the call ended.
local function sendCallEndedNotification()
    phoneNotification(Locale.t('phone.title'), Locale.t('phone.callEnded'), 'phone')
end


local refreshOwnPhoneNumber = SyncSelfPhoneData

---@param value any
---@return number?
local function toNumberSeed(value)
    local text = tostring(value or ''):gsub('%D', '')
    if text == '' then
        return nil
    end

    return tonumber(text)
end

--- Refresh the call history in the web UI.
local function pushRecentCallsToNui()
    local phoneData = ensurePhoneData()
    SendNUIMessage({
        action = 'phone:recentCallsUpdate',
        data = phoneData.RecentCalls
    })
end

--- Refresh the contact list in the web UI.
local function pushContactsToNui()
    local phoneData = ensurePhoneData()
    SendNUIMessage({
        action = 'phone:contactsUpdate',
        data = phoneData.Contacts
    })
end

---@return table[]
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

---@param phoneData SYPhoneState
local function syncCallDataToNui(phoneData)
    SendNUIMessage({
        action = 'SetupHomeCall',
        data = phoneData.CallData,
        CallData = phoneData.CallData,
    })
end

--- Dismiss the outgoing call in the web UI.
local function sendCancelOutgoingToNui()
    SendNUIMessage({
        action = 'CancelOutgoingCall',
        data = {},
    })
end

---@param targetData table
---@param canceled boolean
---@param anonymousCall boolean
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

-- Ringtone / dial tone. One looping sound per call, stopped when the call is answered or ends.
local CALL_SOUND_ID = 'call'
local callSoundNearby = false

---@param incoming boolean
local function startCallSound(incoming)
    local sounds = Config.Sounds or {}
    if incoming then
        callSoundNearby = PhoneSound.PlayNearby(CALL_SOUND_ID, 'phone_ringtone', sounds.ringtoneVolume or 0.5, true)
    else
        callSoundNearby = false
        PhoneSound.Play(CALL_SOUND_ID, 'phone_calling', sounds.dialToneVolume or 0.25, true)
    end
end

local ANNOUNCEMENT_ID = 'phone_call_announcement'
-- Length of web/sounds/phone_<reason>.wav, after which the call hangs up.
local ANNOUNCEMENT_MS = { busy = 11500, offline = 12000, unavailable = 13200 }

--- Stop playback of the current call sound.
local function stopCallSound()
    if callSoundNearby then
        PhoneSound.StopNearby(CALL_SOUND_ID)
        callSoundNearby = false
    else
        PhoneSound.Stop(CALL_SOUND_ID)
    end
end

---@param phoneData SYPhoneState
local function resetCallData(phoneData)
    stopCallSound()
    PhoneSound.Stop(ANNOUNCEMENT_ID)
    phoneData.CallData.Announcing = nil
    clearCallVoice()
    phoneData.CallData.Anonymous = nil
    phoneData.CallData.Muted = false
    phoneData.CallData.CallType = nil
    phoneData.CallData.InCall = false
    phoneData.CallData.AnsweredCall = false
    phoneData.CallData.TargetData = {}
    phoneData.CallData.CallId = nil
    phoneData.CallData.CallTime = 0
end

---@param phoneData SYPhoneState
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

---@param phoneData SYPhoneState
local function clearAnimationState(phoneData)
    phoneData.AnimationData.lib = nil
    phoneData.AnimationData.anim = nil
end

-- Phone to the ear for a call; with the phone open the screen stays up while it plays.
---@param phoneData SYPhoneState
local function holdPhoneToEar(phoneData)
    DoPhoneAnimation('cellphone_text_to_call')
    SetTimeout(400, function()
        if phoneData.CallData.InCall then DoPhoneAnimation('cellphone_call_listen_base') end
    end)
end

-- After a call, bring an open phone back down from the ear.
---@param phoneData SYPhoneState
local function lowerPhoneFromEar(phoneData)
    local anim = phoneData.AnimationData.anim
    clearAnimationState(phoneData)
    if not phoneData.isOpen or type(anim) ~= 'string' or not anim:find('call') then return end
    DoPhoneAnimation('cellphone_call_to_text')
    SetTimeout(400, function()
        if phoneData.isOpen and not phoneData.CallData.InCall then DoPhoneAnimation('cellphone_text_read_base') end
    end)
end

---@param target table
---@param anonymous boolean
---@return boolean
local function offerVoicemail(target, anonymous)
    local number = type(target) == 'table' and tostring(target.number or '') or ''
    if number == '' then return false end

    SendNUIMessage({
        action = 'phone:voicemailOffer',
        data = { number = number, name = target.name, anonymous = anonymous == true },
    })
    return true
end

---@param phoneData SYPhoneState
---@param callData table
---@param anonymousCall boolean
local function notifyMissedIncomingCall(phoneData, callData, anonymousCall)
    sendIncomingCallAlert(phoneData.CallData.TargetData, true, anonymousCall)
    TriggerServerEvent('SY_SmartPhone:server:AddRecentCall', 'missed', callData)
end

-- NUI callbacks
for _, name in ipairs({ 'CancelOutgoingCall', 'DenyIncomingCall', 'CancelOngoingCall' }) do
    ---@param cb SYNuiReply
    RegisterNUICallback(name, function(_, cb)
        CancelCall()
        cb('ok')
    end)
end

---@param cb SYNuiReply
RegisterNUICallback('AnswerCall', function(_, cb)
    AnswerCall(false)
    cb('ok')
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('CallContact', function(data, cb)
    local phoneData = ensurePhoneData()
    local payload = type(data) == 'table' and data or {}
    local contactData = type(payload.ContactData) == 'table' and payload.ContactData or {}

    ---@param canCall boolean
    ---@param isOnline boolean
    ---@param reason? 'offline'|'busy'|'unavailable'
    lib.callback('SY_SmartPhone:server:GetCallState', false, function(canCall, isOnline, reason)
        local status = {
            CanCall = canCall == true,
            IsOnline = isOnline == true,
            InCall = phoneData.CallData.InCall == true,
        }

        cb(status)

        local targetNumber = tostring(contactData.number or '')
        local ownNumber = tostring(phoneData.PlayerData.charinfo.phone or '')
        if status.InCall or targetNumber == '' or targetNumber == ownNumber then return end
        if status.CanCall then
            CallContact(contactData, payload.Anonymous == true)
        elseif reason then
            CallContact(contactData, payload.Anonymous == true, reason)
        end
    end, contactData)
end)

---@param data table
---@param cb SYNuiReply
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

---@param cb SYNuiReply
RegisterNUICallback('phone:getProfile', function(_, cb)
    local phoneData = ensurePhoneData()
    cb({ number = refreshOwnPhoneNumber(), name = phoneData.PlayerData.name })
end)

-- ids: a list of recent call ids, or 'all'.
---@param data table
---@param cb SYNuiReply
RegisterNUICallback('phone:deleteRecentCalls', function(data, cb)
    local ids = type(data) == 'table' and data.ids or nil
    local ok, done = pcall(lib.callback.await, 'SY_SmartPhone:server:DeleteRecentCalls', false, ids)
    cb({ ok = ok and done == true })
end)

---@param cb SYNuiReply
RegisterNUICallback('phone:getVoicemails', function(_, cb)
    local ok, list = pcall(lib.callback.await, 'SY_SmartPhone:server:GetVoicemails', false)
    cb(ok and type(list) == 'table' and list or {})
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('phone:updateVoicemail', function(data, cb)
    local payload = type(data) == 'table' and data or {}
    local action = payload.action == 'delete' and 'delete' or 'read'
    local ok, done = pcall(lib.callback.await, 'SY_SmartPhone:server:UpdateVoicemail', false, payload.id, action)
    cb({ ok = ok and done == true })
end)

---@param list table
RegisterNetEvent('SY_SmartPhone:client:voicemailsUpdate', function(list)
    SendNUIMessage({ action = 'phone:voicemailsUpdate', data = type(list) == 'table' and list or {} })
end)

---@param cb SYNuiReply
RegisterNUICallback('phone:getContacts', function(_, cb)
    cb(refreshContactsFromServer())
end)

---@param data table
---@param cb SYNuiReply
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

---@param data table
---@param cb SYNuiReply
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

    local ok, response = pcall(lib.callback.await, 'SY_SmartPhone:server:UpdateContact', false, updatePayload)
    local answered = ok and type(response) == 'table'
    if answered and response.ok ~= true then
        cb({ ok = false, error = toCleanString(response.error) or 'Failed to update contact.' })
        return
    end

    local updatedContact = answered and normalizeContactEntry(response.contact) or nil
    if answered and type(response.contacts) == 'table' then
        phoneData.Contacts = normalizeContacts(response.contacts)
    else
        -- No list from the server, or no answer: apply the change here.
        local updatedContacts, localContact, localError = updateContactInList(phoneData.Contacts, currentNumber, updatePayload)
        if localError then
            cb({ ok = false, error = localError })
            return
        end
        phoneData.Contacts = updatedContacts
        updatedContact = updatedContact or localContact
    end

    if not updatedContact then
        local _, localContact = updateContactInList(phoneData.Contacts, currentNumber, updatePayload)
        updatedContact = localContact
    end

    pushContactsToNui()
    cb({ ok = true, contact = updatedContact, contacts = phoneData.Contacts })
end)

---@param data table
---@param cb SYNuiReply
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

    local ok, response = pcall(lib.callback.await, 'SY_SmartPhone:server:DeleteContact', false, { number = number })
    local answered = ok and type(response) == 'table'
    if answered and response.ok ~= true then
        cb({ ok = false, error = toCleanString(response.error) or 'Failed to delete contact.' })
        return
    end

    if answered and type(response.contacts) == 'table' then
        phoneData.Contacts = normalizeContacts(response.contacts)
    else
        -- No list from the server, or no answer: remove it here.
        local filteredContacts, removed = removeContactByNumber(phoneData.Contacts, number)
        if not removed then
            cb({ ok = false, error = 'Contact not found.' })
            return
        end
        phoneData.Contacts = filteredContacts
    end

    pushContactsToNui()
    cb({ ok = true, contacts = phoneData.Contacts })
end)

---@param caller SYPhoneNumber
---@param target integer
---@return integer
local function generateCallId(caller, target)
    local callerSeed = toNumberSeed(caller) or (GetPlayerServerId(PlayerId()) or 0)
    local targetSeed = toNumberSeed(target) or 0
    local timeSeed = GetGameTimer() % 100000
    local callId = math.floor((callerSeed * 31 + targetSeed * 17 + timeSeed) % 2147483647)

    if callId < 10000 then
        callId = callId + 10000
    end

    return callId
end

-- The calling screen stays up while the network message plays, then the call hangs up.
-- Ending it sooner (the End button) stops the message.
---@param phoneData SYPhoneState
---@param reason 'busy'|'offline'|'unavailable'
---@param offerVoicemailAfter? boolean
local function announceAndHangUp(phoneData, reason, offerVoicemailAfter)
    local callId = phoneData.CallData.CallId
    phoneData.CallData.Announcing = reason
    stopCallSound()
    PhoneSound.Play(ANNOUNCEMENT_ID, 'phone_' .. reason, (Config.Sounds or {}).dialToneVolume or 0.25, false)
    SetTimeout(ANNOUNCEMENT_MS[reason] or 12000, function()
        if phoneData.CallData.InCall and phoneData.CallData.CallId == callId then CancelCall(offerVoicemailAfter) end
    end)
end

--- Start an outgoing call with the selected caller ID policy.
--- failReason: the server already said it cannot connect; only the calling screen and the message play.
---@param callData table
---@param anonymousCall? boolean
---@param failReason? 'busy'|'offline'|'unavailable'
function CallContact(callData, anonymousCall, failReason)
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
    phoneData.CallData.CallId = generateCallId(ownPhoneNumber, targetData.number)
    phoneData.CallData.Anonymous = anonymousCall == true
    syncCallDataToNui(phoneData)
    holdPhoneToEar(phoneData)
    if failReason then return announceAndHangUp(phoneData, failReason) end

    TriggerServerEvent('SY_SmartPhone:server:CallContact', phoneData.CallData.TargetData, phoneData.CallData.CallId,
        anonymousCall == true)
    TriggerServerEvent('SY_SmartPhone:server:SetCallState', true)

    local repeats = getCallRepeats()
    local timeout = getRepeatTimeout()
    local repeatCount = 0
    startCallSound(false)

    for _ = 1, repeats + 1 do
        if phoneData.CallData.AnsweredCall or phoneData.CallData.Announcing then
            break
        end

        if repeatCount + 1 == repeats + 1 then
            -- Nobody answered: end it on the server, then play the message before hanging up here.
            TriggerServerEvent('SY_SmartPhone:server:CancelCall', phoneData.CallData)
            announceAndHangUp(phoneData, 'unavailable', true)
            break
        end

        if not phoneData.CallData.InCall then
            break
        end

        repeatCount = repeatCount + 1
        Wait(timeout)
    end
end

-- Clean-up for every call that ends on this side. offerVoicemailAfter: when our outgoing
-- call was not answered, offer to leave a voicemail instead of just ending.
---@param phoneData SYPhoneState
---@param offerVoicemailAfter? boolean
local function finishCall(phoneData, offerVoicemailAfter)
    local unanswered = phoneData.CallData.CallType == 'outgoing' and not phoneData.CallData.AnsweredCall
    local target = phoneData.CallData.TargetData
    local anonymous = phoneData.CallData.Anonymous
    if phoneData.CallData.CallType == 'ongoing' then
        PhoneVoice.leave(phoneData.CallData.CallId)
    end

    resetCallData(phoneData)
    stopPhoneAnimationAndPropIfClosed(phoneData)
    lowerPhoneFromEar(phoneData)

    TriggerServerEvent('SY_SmartPhone:server:SetCallState', false)
    syncCallDataToNui(phoneData)
    sendCancelOutgoingToNui()
    if not (offerVoicemailAfter and unanswered and offerVoicemail(target, anonymous)) then
        sendCallEndedNotification()
    end
end

-- Hang up here. offerVoicemailAfter: the call rang out.
--- End the current call and optionally offer voicemail.
---@param offerVoicemailAfter? boolean
function CancelCall(offerVoicemailAfter)
    local phoneData = ensurePhoneData()
    TriggerServerEvent('SY_SmartPhone:server:CancelCall', phoneData.CallData)
    finishCall(phoneData, offerVoicemailAfter)
end

--- Accept the current call and synchronize the active participants.
---@param skipServerSync? boolean
function AnswerCall(skipServerSync)
    local phoneData = ensurePhoneData()
    local hasIncomingOrOutgoing = phoneData.CallData.CallType == 'incoming' or phoneData.CallData.CallType == 'outgoing'
    if hasIncomingOrOutgoing and phoneData.CallData.InCall and not phoneData.CallData.AnsweredCall then
        stopCallSound()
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

        -- Talking wave on the call pill: yours shows here, the others get it through the server.
        CreateThread(function()
            local sent = false
            while phoneData.CallData.AnsweredCall do
                local talking = not phoneData.CallData.Muted and PhoneVoice.isTalking()
                if talking ~= sent then
                    sent = talking
                    SendNUIMessage({ action = 'phone:callTalk', data = { id = 'me', talking = talking } })
                    TriggerServerEvent('SY_SmartPhone:server:CallTalking', phoneData.CallData.CallId, talking)
                end
                Wait(250)
            end
            if sent then
                SendNUIMessage({ action = 'phone:callTalk', data = { id = 'me', talking = false } })
            end
        end)

        if not skipServerSync then
            TriggerServerEvent('SY_SmartPhone:server:AnswerCall', phoneData.CallData)
        end

        PhoneVoice.join(phoneData.CallData.CallId)
        return
    end

    resetCallData(phoneData)

    phoneNotification(Locale.t('phone.title'), Locale.t('phone.noIncomingCall'), 'phone')
end

-- Missed calls badge on the Phone icon. Kept in KVP per phone number, so it survives a relog.
---@return string?
local function missedCallsKey()
    local phoneData = ensurePhoneData()
    local number = tostring(phoneData.PlayerData.charinfo.phone or ''):gsub('%D', '')
    if number == '' then
        number = tostring(refreshOwnPhoneNumber() or ''):gsub('%D', '')
    end
    return number ~= '' and ('sy_phone:missed:%s'):format(number) or nil
end

---@return number
local function getMissedCalls()
    local key = missedCallsKey()
    return key and math.max(0, GetResourceKvpInt(key)) or 0
end

---@param count integer
local function setMissedCalls(count)
    local key = missedCallsKey()
    local value = math.max(0, math.floor(tonumber(count) or 0))
    if key then SetResourceKvpInt(key, value) end
    SendNUIMessage({ action = 'phone:missedCalls', data = value })
end

---@param cb SYNuiReply
RegisterNUICallback('phone:getMissedCalls', function(_, cb)
    cb({ count = getMissedCalls() })
end)

---@param cb SYNuiReply
RegisterNUICallback('phone:clearMissedCalls', function(_, cb)
    setMissedCalls(0)
    cb({ ok = true })
end)

--- Saved name for a number, or nil. "555-0101" matches "5550101".
---@param num SYPhoneNumber
---@return string?
function GetPhoneContactName(num)
    local key = ToPhoneKey(num)
    if not key then return nil end
    for _, contact in pairs(ensurePhoneData().Contacts) do
        if ToPhoneKey(contact.number) == key then
            return contact.name
        end
    end
    return nil
end

---@param num SYPhoneNumber
---@return SYPhoneNumber
local function getContactName(num)
    return GetPhoneContactName(num) or num
end

RegisterNetEvent('SY_SmartPhone:client:AnswerCall', function()
    AnswerCall(true)
end)

-- The other side declined, hung up or let it ring out.
---@param declined? boolean The person we rang turned the call down.
RegisterNetEvent('SY_SmartPhone:client:CancelCall', function(declined)
    local phoneData = ensurePhoneData()
    if declined and phoneData.CallData.CallType == 'outgoing' and not phoneData.CallData.AnsweredCall then
        return announceAndHangUp(phoneData, 'busy', true)
    end
    if phoneData.CallData.Announcing then return end
    if phoneData.CallData.CallType == 'ongoing' then
        SendNUIMessage({ action = 'CancelOngoingCall', data = {} })
    end
    finishCall(phoneData, true)
end)

---@param data table
---@param time string|number
---@param callType string
RegisterNetEvent('SY_SmartPhone:client:AddRecentCall', function(data, time, callType)
    local phoneData = ensurePhoneData()
    local payload = type(data) == 'table' and data or {}
    -- Newest first, like the list the server returns.
    table.insert(phoneData.RecentCalls, 1, {
        name = getContactName(payload.number),
        time = time,
        date = GetCloudTimeAsInt(),
        type = callType,
        number = payload.number,
        anonymous = payload.anonymous
    })

    if callType == 'missed' then
        setMissedCalls(getMissedCalls() + 1)
        local caller = payload.anonymous and Locale.t('phone.anonymous') or getContactName(payload.number)
        phoneNotification(Locale.t('phone.missedCall'), caller or Locale.t('phone.unknownCaller'), 'phone')
    end

    pushRecentCallsToNui()
end)

---@param callerNumber SYPhoneNumber
---@param callId integer|string
---@param anonymousCall boolean
RegisterNetEvent('SY_SmartPhone:client:GetCalled', function(callerNumber, callId, anonymousCall)
    local phoneData = ensurePhoneData()
    local repeatCount = 0
    local callData = {
        number = callerNumber,
        name = callerNumber and getContactName(callerNumber),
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
            TriggerServerEvent('SY_SmartPhone:server:CancelCall', { CallId = callId, Missed = true })
            resetCallData(phoneData)
            TriggerServerEvent('SY_SmartPhone:server:SetCallState', false)
            syncCallDataToNui(phoneData)
            break
        end

        if not phoneData.CallData.InCall then
            notifyMissedIncomingCall(phoneData, callData, anonymousCall)
            break
        end

        if HasPhoneItem() then
            repeatCount = repeatCount + 1
            if repeatCount == 1 then
                startCallSound(true)
            end

            if not phoneData.isOpen then
                sendIncomingCallAlert(phoneData.CallData.TargetData, false, anonymousCall)
            end
        end

        Wait(timeout)
    end
end)

-- In-call controls.
---@param data table
---@param cb SYNuiReply
RegisterNUICallback('phone:callMute', function(data, cb)
    local phoneData = ensurePhoneData()
    local muted = type(data) == 'table' and data.muted == true
    if not phoneData.CallData.AnsweredCall then return cb({ muted = false }) end

    phoneData.CallData.Muted = muted
    TriggerServerEvent('SY_SmartPhone:server:CallMute', phoneData.CallData.CallId, muted)
    cb({ muted = muted })
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('phone:callSpeaker', function(data, cb)
    cb({ on = setSpeaker(type(data) == 'table' and data.on == true) })
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('phone:addToCall', function(data, cb)
    local phoneData = ensurePhoneData()
    local number = type(data) == 'table' and tostring(data.number or ''):gsub('%D', '') or ''
    if number == '' or not phoneData.CallData.AnsweredCall then
        return cb({ ok = false, error = 'phone.unableToCall' })
    end

    local ok, added, err = pcall(lib.callback.await, 'SY_SmartPhone:server:AddToCall', false,
        phoneData.CallData.CallId, number)
    cb({ ok = ok and added == true, error = ok and err or 'phone.unableToCall' })
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('phone:leaveVoicemail', function(data, cb)
    local ok, done = pcall(lib.callback.await, 'SY_SmartPhone:server:LeaveVoicemail', false, data)
    cb({ ok = ok and done == true })
end)

---@param id string|integer
---@param talking boolean
RegisterNetEvent('SY_SmartPhone:client:CallTalking', function(id, talking)
    SendNUIMessage({ action = 'phone:callTalk', data = { id = tonumber(id), talking = talking == true } })
end)

-- The other people in the call, sent by the server whenever someone joins, leaves or mutes.
---@param callId integer|string
---@param list table
RegisterNetEvent('SY_SmartPhone:client:CallMembers', function(callId, list)
    local phoneData = ensurePhoneData()
    if tonumber(phoneData.CallData.CallId) ~= tonumber(callId) or type(list) ~= 'table' then return end

    local present = {}
    local members = {}
    for _, member in ipairs(list) do
        local id = tonumber(member.id)
        if id then
            present[id] = true
            setPeerMuted(id, member.muted == true and member.live == true, true)
            members[#members + 1] = {
                id = id,
                number = member.number,
                name = member.number and GetPhoneContactName(member.number) or nil,
                live = member.live == true,
                muted = member.muted == true,
            }
        end
    end

    for id in pairs(mutedPeers) do
        if not present[id] then setPeerMuted(id, false, false) end
    end

    SendNUIMessage({ action = 'phone:callMembers', data = members })
end)

-- Video calls: the web UI runs WebRTC; the server only relays its handshake (server/apps/phone.lua).
---@param cb SYNuiReply
RegisterNUICallback('video:config', function(_, cb)
    local ok, config = pcall(lib.callback.await, 'SY_SmartPhone:server:video:config', false)
    cb(ok and type(config) == 'table' and config or { enabled = false })
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('video:signal', function(data, cb)
    cb({})
    if type(data) == 'table' then TriggerServerEvent('SY_SmartPhone:server:video:signal', data) end
end)

---@param payload table
RegisterNetEvent('SY_SmartPhone:client:video:signal', function(payload)
    SendNUIMessage({ action = 'video:signal', data = payload })
end)
