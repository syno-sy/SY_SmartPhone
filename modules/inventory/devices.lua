local sessions, failures, pending = {}, {}, {}
---@param src integer
---@return table?
function PhoneInventory.borrowed(src)
    local session = sessions[src]
    if not session then
        return nil
    end
    if Framework.GetCharacterId(src) == session.holder then
        for _, item in ipairs(PhoneInventory.phones(src)) do
            local m = item.metadata
            if
                item.count == 1
                and m.phoneSerial == session.serial
                and m.phoneToken == session.token
                and m.phoneNumber == session.number
                and m.phoneOwner == session.character
            then
                return session
            end
        end
    end
    sessions[src] = nil
    TriggerClientEvent('SY_SmartPhone:deviceLost', src)
    return nil
end

if not TransferablePhones() then
    return
end
local selected = PhoneInventory.selected

---@param key string
---@return integer?
function PhoneInventory.holder(key)
    for src, session in pairs(sessions) do
        if ToPhoneKey(session.number) == key and PhoneInventory.borrowed(src) then
            return src
        end
    end
end

---@param meta table
function PhoneInventory.stamp(meta)
    if not ToStrictString(meta.phoneSerial) then
        meta.phoneSerial = 'SY-' .. lib.string.random('AAAAAAAAAAAAAAAA')
    end
end

---@param src integer
---@param meta table
---@return boolean
local function own(src, meta)
    local id = meta.phoneOwner or meta.owner
    return not id or id == Framework.GetCharacterId(src) or id == SySmartPhone.GetPlayerIdentifier(src)
end

--- Bind new devices before they can be dropped. Never reassign an existing owner's number.
---@param src integer
local function provision(src)
    local character = Framework.GetCharacterId(src)
    if not character then
        return
    end
    local number = Framework.GetPhoneBySource(src)
    if not number or Framework.GetCharacterId(src) ~= character then
        return
    end
    for _, item in ipairs(PhoneInventory.phones(src)) do
        local meta = item.metadata
        if
            item.count == 1
            and item.slot
            and own(src, meta)
            and (not meta.phoneSerial or not meta.phoneOwner or not meta.phoneNumber or not meta.phoneToken)
        then
            PhoneInventory.bind(src, item.slot, meta.phoneNumber or number, meta.phoneToken)
        end
    end
end

---@param src integer
---@return boolean
lib.callback.register('SY_SmartPhone:devices:sync', function(src)
    if not TooSoon(src, 'devices:sync', 250) then
        provision(src)
    end
    return true
end)

---@param src integer
---@param ownerOnly? boolean
---@return boolean,string?,string?
function PhoneInventory.checkDevice(src, ownerOnly)
    local choice = selected[src]
    if not choice then
        for _, item in ipairs(PhoneInventory.phones(src)) do
            if item.count == 1 and own(src, item.metadata) then
                return true, item.name, item.metadata.phoneSerial
            end
        end
        return false
    end
    local borrowed = PhoneInventory.borrowed(src)
    for _, item in ipairs(PhoneInventory.phones(src)) do
        if
            item.count == 1
            and item.metadata.phoneSerial == choice.serial
            and item.metadata.phoneToken == choice.token
        then
            if own(src, item.metadata) or (borrowed and not ownerOnly and borrowed.serial == choice.serial) then
                return true, item.name, item.metadata.phoneSerial
            end
        end
    end
    return false
end

---@param src integer
---@param slot integer|boolean
---@return boolean,string?,string?
function PhoneInventory.openDevice(src, slot)
    if TooSoon(src, 'devices:open', 250) then
        return false
    end
    sessions[src], pending[src] = nil, nil
    local choice = selected[src]
    selected[src] = nil
    provision(src)
    local pick
    for _, item in ipairs(PhoneInventory.phones(src)) do
        if
            item.count == 1
            and item.metadata.phoneSerial
            and item.metadata.phoneNumber
            and item.metadata.phoneToken
        then
            if slot == false then
                if
                    choice
                    and (
                        choice.serial and choice.serial == item.metadata.phoneSerial
                        or not choice.serial and choice.slot == item.slot
                    )
                then
                    pick = item
                    break
                end
                if not pick or not own(src, pick.metadata) and own(src, item.metadata) then
                    pick = item
                end
            elseif slot == item.slot then
                pick = item
                break
            end
        end
    end
    if not pick then
        return false
    end
    local m = pick.metadata
    local device = {
        name = pick.name,
        serial = m.phoneSerial,
        token = m.phoneToken,
        number = m.phoneNumber,
        character = m.phoneOwner,
        holder = Framework.GetCharacterId(src),
        slot = pick.slot,
    }
    selected[src] = device
    if own(src, m) then
        return true, pick.name, device.serial
    end
    if not device.holder or not device.character then
        return false
    end
    pending[src] = device
    return false, pick.name, device.serial
end

---@param src integer
---@param serial string
---@param pin string
---@return boolean
lib.callback.register('SY_SmartPhone:devices:unlock', function(src, serial, pin)
    local d = pending[src]
    if
        not d
        or d.serial ~= serial
        or type(pin) ~= 'string'
        or not pin:match('^%d%d%d%d$')
        or TooSoon(src, 'devices:pin', 900)
    then
        return false
    end
    local now = os.time()
    local attempts = failures[serial]
    if attempts and now < attempts.untilTime then
        return false
    end
    pending[src] = nil
    local owner, code = SySmartPhone.DeviceLock(d.number)
    if not owner or code ~= pin then
        local count = (attempts and attempts.count or 0) + 1
        failures[serial] = { count = count, untilTime = now + (count >= 5 and 60 or 1) }
        return false
    end
    if selected[src] ~= d then
        return false
    end
    d.owner = owner
    sessions[src] = d
    if not PhoneInventory.borrowed(src) then
        return false
    end
    failures[serial] = nil
    return true
end)

---@param src integer
local function release(src)
    sessions[src], pending[src], selected[src] = nil, nil, nil
end
AddEventHandler('SY_SmartPhone:sessionEnded', release)
RegisterNetEvent('SY_SmartPhone:devices:close', function()
    release(source)
end)

CreateThread(function()
    while true do
        Wait(1000)
        for src in pairs(sessions) do
            PhoneInventory.borrowed(src)
        end
    end
end)

if PhoneInventory.name() == 'ox_inventory' then
    local filter = {}
    for _, name in ipairs(GetPhoneItemNames()) do
        filter[name] = true
    end
    exports.ox_inventory:registerHook('createItem', function(data)
        local meta = data.metadata
        PhoneInventory.stamp(meta)
        local src = tonumber(data.inventoryId)
        if src then
            SetTimeout(0, function()
                provision(src)
            end)
        end
        return meta
    end, { itemFilter = filter })
    exports.ox_inventory:registerHook('swapItems', function(data)
        local item = data.fromSlot
        if data.fromType == 'player' and item and IsPhoneItem(item.name) then
            local src = tonumber(data.fromInventory)
            if
                src
                and item.count == 1
                and (not item.metadata.phoneSerial or not item.metadata.phoneNumber or not item.metadata.phoneToken)
                and own(src, item.metadata)
            then
                SetTimeout(0, function()
                    provision(src)
                end)
                return false
            end
            if src and data.fromInventory ~= data.toInventory and sessions[src] then
                SetTimeout(0, function()
                    PhoneInventory.borrowed(src)
                end)
            end
        end
    end, { itemFilter = filter })
end
