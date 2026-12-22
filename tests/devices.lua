-- Standalone handset regression checks with two independent inventory slots.
local callbacks, events, hooks, bags = {}, {}, {}, { {}, {} }
local sequence = 0
Config =
    { Inventory = 'ox_inventory', ItemName = 'phone', ItemRequired = true, UniquePhone = true, AllowStolenPhones = true }
dofile('shared/utils.lua')
for _, flag in ipairs({ 'ItemRequired', 'UniquePhone', 'AllowStolenPhones' }) do
    Config[flag] = false
    assert(not TransferablePhones())
    Config[flag] = true
end
local function ignore() end
CreateThread = ignore
TriggerClientEvent = ignore
RegisterNetEvent = function(name, fn)
    events[name] = fn
end
AddEventHandler = RegisterNetEvent
TooSoon = function()
    return false
end
lib = {
    callback = {
        register = function(name, fn)
            callbacks[name] = fn
        end,
    },
    string = {
        random = function()
            sequence = sequence + 1
            return tostring(sequence)
        end,
    },
}
Framework = {
    GetCharacterId = function(src)
        return 'char' .. src
    end,
    GetPhoneBySource = function(src)
        return '555-' .. src
    end,
}
SySmartPhone = {
    GetPlayerIdentifier = Framework.GetCharacterId,
    DeviceLock = function(number)
        assert(number == '555-1')
        return 'owner1', '0123'
    end,
}
exports = {
    ox_inventory = {
        GetInventoryItems = function(_, src)
            return bags[src]
        end,
        SetMetadata = function(_, src, slot, meta)
            bags[src][slot].metadata = meta
        end,
        registerHook = function(_, event, fn)
            hooks[event] = fn
        end,
    },
}
dofile('modules/inventory/server.lua')
dofile('modules/inventory/devices.lua')
local open = callbacks['SY_SmartPhone:server:has_phone']
local unlock = callbacks['SY_SmartPhone:devices:unlock']
for src = 1, 2 do
    bags[src][1] = { slot = 1, name = 'phone', count = 1, metadata = hooks.createItem({ metadata = {} }) }
    local allowed, _, serial = open(src, 1)
    assert(allowed and serial == bags[src][1].metadata.phoneSerial)
end
local item = bags[1][1]
local sn = item.metadata.phoneSerial
assert(sn and sn ~= bags[2][1].metadata.phoneSerial)
bags[1][1], bags[2][2], item.slot = nil, item, 2
assert(not open(1, false))
assert(open(2, false))
local allowed, _, challenge = open(2, 2)
assert(not allowed and challenge == sn and not PhoneInventory.borrowed(2))
assert(not unlock(2, sn, '9999'))
assert(not PhoneInventory.borrowed(2))
local clock = os.time
os.time = function()
    return clock() + 2
end
assert(not open(2, 2))
assert(unlock(2, sn, '0123'))
assert(PhoneInventory.borrowed(2).owner == 'owner1' and PhoneInventory.holder('5551') == 2)
assert(not SySmartPhone.HasPhone(2, true) and SySmartPhone.HasPhone(2, false))
events['SY_SmartPhone:sessionEnded'](2)
assert(not PhoneInventory.borrowed(2))
assert(not open(2, 2))
bags[2][2] = nil
assert(not unlock(2, sn, '0123'))
bags[2][2] = item
assert(not open(2, 2))
assert(unlock(2, sn, '0123'))
bags[2][2] = nil
assert(not PhoneInventory.borrowed(2) and not SySmartPhone.HasPhone(2, false))
assert(item.metadata.phoneSerial == sn and item.metadata.phoneNumber == '555-1')
os.time = clock
print(
    'Device flags, serials, slot selection, wrong PIN, leading zero, transfer, logout and possession checks passed'
)
