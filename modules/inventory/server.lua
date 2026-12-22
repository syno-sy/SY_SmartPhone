-- Inventory bridge (Config.Inventory). 'auto' picks the first supported inventory that is
-- running; without one, the framework's own inventory is used. Every function takes a
-- player's server id and works the same whichever inventory is behind it.

local DETECT_ORDER =
    { 'ox_inventory', 'codem-inventoryv2', 'qs-inventory', 'codem-inventory', 'tgiann-inventory', 'qb-inventory' }

-- Where each inventory keeps its item pictures; Config.InventoryImages overrides it.
local IMAGE_PATHS = {
    ['ox_inventory'] = 'nui://ox_inventory/web/images/%s.png',
    ['codem-inventoryv2'] = 'nui://codem-inventoryv2/html/itemimages/%s.png',
    ['qs-inventory'] = 'nui://qs-inventory/html/images/%s.png',
    ['codem-inventory'] = 'nui://codem-inventory/html/itemimages/%s.png',
    ['tgiann-inventory'] = 'nui://inventory_images/images/%s.webp',
    ['qb-inventory'] = 'nui://qb-inventory/html/images/%s.png',
}

---@param src integer Server player ID.
---@return table
local function playerItems(src)
    local player = Framework and Framework.GetPlayerObject and Framework.GetPlayerObject(src)
    if not player then
        return {}
    end
    if player.PlayerData then
        return player.PlayerData.items or {}
    end
    return player.getInventory and player.getInventory() or {}
end

local adapters = {
    ['ox_inventory'] = {
        ---@param src integer Server player ID.
        ---@return table
        items = function(src)
            return exports.ox_inventory:GetInventoryItems(src)
        end,
        ---@param src integer Server player ID.
        ---@param item table
        ---@param metadata table
        setMetadata = function(src, item, metadata)
            return exports.ox_inventory:SetMetadata(src, item.slot, metadata)
        end,
        ---@param src integer Server player ID.
        ---@param name string
        ---@param count integer
        ---@param slot integer
        ---@return boolean?
        remove = function(src, name, count, slot)
            return exports.ox_inventory:RemoveItem(src, name, count, nil, slot)
        end,
    },
    ['qs-inventory'] = {
        items = playerItems,
        ---@param src integer Server player ID.
        ---@param item table
        ---@param metadata table
        setMetadata = function(src, item, metadata)
            return exports['qs-inventory']:SetItemMetadata(src, item.slot, metadata)
        end,
        ---@param src integer Server player ID.
        ---@param name string
        ---@param count integer
        ---@param slot integer
        ---@return boolean?
        remove = function(src, name, count, slot)
            return exports['qs-inventory']:RemoveItem(src, name, count, slot)
        end,
    },
    ['codem-inventory'] = {
        ---@param src integer Server player ID.
        ---@return table
        items = function(src)
            return exports['codem-inventory']:GetInventory(Framework.GetPlayerIdentifier(src), src)
        end,
        ---@param src integer Server player ID.
        ---@param item table
        ---@param metadata table
        setMetadata = function(src, item, metadata)
            return exports['codem-inventory']:SetItemMetadata(src, item.slot, metadata)
        end,
        ---@param src integer Server player ID.
        ---@param name string
        ---@param count integer
        ---@param slot integer
        ---@return boolean?
        remove = function(src, name, count, slot)
            return exports['codem-inventory']:RemoveItem(src, name, count, slot)
        end,
    },
    ['tgiann-inventory'] = {
        ---@param src integer Server player ID.
        ---@return table
        items = function(src)
            return exports['tgiann-inventory']:GetPlayerItems(src)
        end,
        ---@param src integer Server player ID.
        ---@param item table
        ---@param metadata table
        setMetadata = function(src, item, metadata)
            return exports['tgiann-inventory']:SetItemData(src, item.name, item.slot, metadata)
        end,
        ---@param src integer Server player ID.
        ---@param name string
        ---@param count integer
        ---@param slot integer
        ---@return boolean?
        remove = function(src, name, count, slot)
            return exports['tgiann-inventory']:RemoveItem(src, name, count, slot)
        end,
    },
    ['qb-inventory'] = {
        items = playerItems,
        ---@param src integer Server player ID.
        ---@param item table
        ---@param metadata table
        setMetadata = function(src, item, metadata)
            return exports['qb-inventory']:SetItemData(src, item.name, 'info', metadata, item.slot)
        end,
        ---@param src integer Server player ID.
        ---@param name string
        ---@param count integer
        ---@param slot integer
        ---@return boolean?
        remove = function(src, name, count, slot)
            return exports['qb-inventory']:RemoveItem(src, name, count, slot, GetCurrentResourceName())
        end,
    },
    -- The framework's own inventory (ESX). Items there have no slots or metadata.
    framework = {
        items = playerItems,
        ---@param src integer Server player ID.
        ---@param name string
        ---@param count integer
        ---@return boolean?
        remove = function(src, name, count)
            return Framework and Framework.RemoveItem and Framework.RemoveItem(src, name, count)
        end,
    },
}
-- codem-inventoryv2 answers to the ox_inventory export names.
adapters['codem-inventoryv2'] = setmetatable({
    ---@param src integer Server player ID.
    ---@return table
    items = function(src)
        return exports['codem-inventoryv2']:GetInventoryItems(src)
    end,
    ---@param src integer Server player ID.
    ---@param item table
    ---@param metadata table
    setMetadata = function(src, item, metadata)
        return exports['codem-inventoryv2']:SetMetadata(src, item.slot, metadata)
    end,
    ---@param src integer Server player ID.
    ---@param name string
    ---@param count integer
    ---@param slot integer
    ---@return boolean?
    remove = function(src, name, count, slot)
        return exports['codem-inventoryv2']:RemoveItem(src, name, count, nil, slot)
    end,
}, { __index = adapters['ox_inventory'] })

---@return string
local function detect()
    local wanted = ToCleanString(Config.Inventory) or 'auto'
    if wanted ~= 'auto' then
        if not adapters[wanted] then
            print(
                ('^3[SY_SmartPhone] Config.Inventory "%s" is not supported; using the framework inventory.^0'):format(
                    wanted
                )
            )
            return 'framework'
        end
        return wanted
    end
    for _, name in ipairs(DETECT_ORDER) do
        if GetResourceState(name) == 'started' then
            return name
        end
    end
    return 'framework'
end

local active

---@param resource string
local function invalidate(resource)
    if adapters[resource] then
        active = nil
    end
end
AddEventHandler('onResourceStart', invalidate)
AddEventHandler('onResourceStop', invalidate)

---@class SYPhoneInventory
PhoneInventory = {}

--- The inventory in use: a resource name, or 'framework'.
---@return string
function PhoneInventory.name()
    active = active or detect()
    return active
end

--- The player's items as { name, count, slot, metadata }.
---@param src integer Server player ID.
---@return SYInventoryItem[]
function PhoneInventory.items(src)
    local ok, raw = pcall(adapters[PhoneInventory.name()].items, src)
    local list = {}
    for _, item in pairs(ok and type(raw) == 'table' and raw or {}) do
        local count = tonumber(item and (item.count or item.amount)) or 0
        if item.name and count > 0 then
            local metadata = item.metadata or item.info
            list[#list + 1] = {
                name = item.name,
                count = count,
                slot = item.slot,
                metadata = type(metadata) == 'table' and metadata or {},
            }
        end
    end
    return list
end

--- Saves an item's metadata. False when the inventory keeps none.
---@param src integer Server player ID.
---@param item SYInventoryItem
---@param metadata table
---@return boolean
function PhoneInventory.setMetadata(src, item, metadata)
    local set = adapters[PhoneInventory.name()].setMetadata
    if not set then
        return false
    end
    local ok, result = pcall(set, src, item, metadata)
    return ok and result ~= false
end

---@param src integer Server player ID.
---@param name string
---@param count? integer
---@param slot? integer
---@return boolean
function PhoneInventory.remove(src, name, count, slot)
    local ok, removed = pcall(adapters[PhoneInventory.name()].remove, src, name, count or 1, slot)
    return ok and removed ~= false and removed ~= nil
end

--- The URL of an item's picture, or nil when the inventory has none.
---@param name string
---@return string?
function PhoneInventory.image(name)
    local path = ToCleanString(Config.InventoryImages) or IMAGE_PATHS[PhoneInventory.name()]
    if not path or type(name) ~= 'string' then
        return nil
    end
    if not path:find('%%s') then
        path = path:gsub('/?$', '/') .. '%s.png'
    end
    return path:format(name)
end

local selected = {}
PhoneInventory.selected = selected

---@param src integer
AddEventHandler('SY_SmartPhone:sessionEnded', function(src)
    selected[src] = nil
end)

---@param src integer
---@param name string
---@param slot? integer
---@return SYInventoryItem?
function PhoneInventory.find(src, name, slot)
    for _, item in ipairs(PhoneInventory.items(src)) do
        if item.name == name and (not slot or item.slot == slot) then
            return item
        end
    end
end

---@param src integer
---@param name string
---@param count integer
---@param metadata? table
---@param slot? integer
---@return boolean
function PhoneInventory.add(src, name, count, metadata, slot)
    if not ToStrictString(name) or type(count) ~= 'number' or not math.tointeger(count) or count < 1 then
        return false
    end
    local inv = PhoneInventory.name()
    if inv == 'framework' then
        local player = Framework.GetPlayerObject(src)
        if not player then
            return false
        end
        if player.Functions then
            return player.Functions.AddItem(name, count, slot, metadata) == true
        end
        if metadata and next(metadata) or not player.canCarryItem(name, count) then
            return false
        end
        player.addInventoryItem(name, count)
        return true
    end
    if inv == 'ox_inventory' or inv == 'codem-inventoryv2' then
        return exports[inv]:AddItem(src, name, count, metadata, slot) == true
    end
    if inv == 'qb-inventory' then
        return exports[inv]:AddItem(src, name, count, slot, metadata, GetCurrentResourceName()) == true
    end
    return exports[inv]:AddItem(src, name, count, slot, metadata) == true
end

---@param src integer
---@param number? string
---@return SYInventoryItem[]
function PhoneInventory.phones(src, number)
    local result = {}
    local key = ToPhoneKey(number)
    if number and not key then
        return result
    end
    for _, item in ipairs(PhoneInventory.items(src)) do
        if IsPhoneItem(item.name) and (not key or ToPhoneKey(item.metadata.phoneNumber) == key) then
            result[#result + 1] = item
        end
    end
    table.sort(result, function(a, b)
        return (a.slot or 0) < (b.slot or 0)
    end)
    return result
end

--- Only server resources can provision or clear a device. A token identifies an item, never an account login.
---@param src integer
---@param slot integer
---@param number? string
---@param token? string
---@return boolean
function PhoneInventory.bind(src, slot, number, token)
    if type(slot) ~= 'number' or not math.tointeger(slot) or slot < 1 then
        return false
    end
    if number ~= nil and (type(number) ~= 'string' or not ToPhoneKey(number)) then
        return false
    end
    local owner = Framework.GetCharacterId(src)
    if not owner then
        return false
    end
    for _, item in ipairs(PhoneInventory.phones(src)) do
        if item.slot == slot and item.count == 1 then
            local meta = {}
            for k, v in pairs(item.metadata) do
                meta[k] = v
            end
            meta.phoneNumber = number
            meta.phoneOwner = number and owner or nil
            meta.phoneToken = number and (ToStrictString(token) or lib.string.random('AAAAAAAAAAAAAAAA')) or nil
            if PhoneInventory.stamp then
                PhoneInventory.stamp(meta)
            end
            if not PhoneInventory.setMetadata(src, item, meta) then
                return false
            end
            if selected[src] and selected[src].slot == slot then
                selected[src] = nil
            end
            return true
        end
    end
    return false
end

CreateThread(function()
    if not (Framework and Framework.RegisterUsableItem) then
        return
    end
    for _, name in ipairs(GetPhoneItemNames()) do
        ---@param src integer
        ---@param item? table
        Framework.RegisterUsableItem(name, function(src, item)
            if PhoneInventory.openDevice then
                TriggerClientEvent('SY_SmartPhone:client:use_phone',src,type(item)=='table' and item.slot or nil)
                return
            end
            selected[src] = { name = name, slot = type(item) == 'table' and item.slot or nil }
            TriggerClientEvent('SY_SmartPhone:client:use_phone', src)
        end)
    end
end)

---@param source integer
---@param ownerOnly? boolean
---@return boolean, string?, string?
function SySmartPhone.HasPhone(source, ownerOnly)
    if PhoneInventory.checkDevice then return PhoneInventory.checkDevice(source,ownerOnly) end
    local choice = selected[source]
    if not Config.ItemRequired and not choice then
        return true
    end
    local identifier = Framework.GetCharacterId(source)
    if not identifier then
        return false
    end
    for _, item in ipairs(PhoneInventory.phones(source)) do
        local meta = item.metadata
        if
            not choice
            or choice.name == item.name
                and (choice.token and choice.token == meta.phoneToken or not choice.token and (not choice.slot or choice.slot == item.slot))
        then
            local owner = meta.phoneOwner or meta.owner
            local own = owner == identifier or owner and owner == SySmartPhone.GetPlayerIdentifier(source)
            if not Config.UniquePhone or not owner or own or (not ownerOnly and Config.AllowStolenPhones) then
                local token = meta.phoneToken
                if
                    Config.UniquePhone
                    and (not owner or own)
                    and (not meta.phoneNumber or not token)
                    and item.slot
                    and adapters[PhoneInventory.name()].setMetadata
                then
                    local number = meta.phoneNumber or SySmartPhone.GetPhoneBySource(source)
                    token = token or lib.string.random('AAAAAAAAAAAAAAAA')
                    if not number or not PhoneInventory.bind(source, item.slot, number, token) then
                        return false
                    end
                end
                selected[source] = { name = item.name, slot = item.slot, token = token }
                return true, item.name, meta.phoneSerial
            end
        end
    end
    if not ownerOnly then
        selected[source] = nil
    end
    return false
end

---@param source integer
---@param slot? integer|boolean
---@return boolean, string?, string?
lib.callback.register('SY_SmartPhone:server:has_phone', function(source, slot)
    if PhoneInventory.openDevice and slot ~= nil then return PhoneInventory.openDevice(source,slot) end
    return SySmartPhone.HasPhone(source, false)
end)

--- Return only display fields. Ownership and item tokens stay on the server.
---@param src integer
---@param number? string
---@return table[]
lib.callback.register('SY_SmartPhone:server:phoneItems', function(src, number)
    if number ~= nil and type(number) ~= 'string' then
        return {}
    end
    local items = {}
    local id = Framework.GetCharacterId(src)
    if not id then
        return items
    end
    local legacy = SySmartPhone.GetPlayerIdentifier(src)
    for _, item in ipairs(PhoneInventory.phones(src, number)) do
        local meta = item.metadata
        local owner = meta.phoneOwner or meta.owner
        local own = not owner or owner == id or owner == legacy
        if own or (not number and Config.AllowStolenPhones) then
            items[#items + 1] = {
                name = item.name,
                slot = item.slot,
                serial = meta.phoneSerial,
                number = own and meta.phoneNumber or nil,
                image = PhoneInventory.image(item.name),
            }
        end
    end
    return items
end)
