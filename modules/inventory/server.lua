-- Inventory bridge (Config.Inventory). 'auto' picks the first supported inventory that is
-- running; without one, the framework's own inventory is used. Every function takes a
-- player's server id and works the same whichever inventory is behind it.

local DETECT_ORDER = { 'ox_inventory', 'codem-inventoryv2', 'qs-inventory', 'codem-inventory', 'tgiann-inventory', 'qb-inventory' }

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
    if not player then return {} end
    if player.PlayerData then return player.PlayerData.items or {} end
    return player.getInventory and player.getInventory() or {}
end

local adapters = {
    ['ox_inventory'] = {
        ---@param src integer Server player ID.
        ---@return table
        items = function(src) return exports.ox_inventory:GetInventoryItems(src) end,
        ---@param src integer Server player ID.
        ---@param item table
        ---@param metadata table
        setMetadata = function(src, item, metadata) exports.ox_inventory:SetMetadata(src, item.slot, metadata) end,
        ---@param src integer Server player ID.
        ---@param name string
        ---@param count integer
        ---@param slot integer
        ---@return boolean?
        remove = function(src, name, count, slot) return exports.ox_inventory:RemoveItem(src, name, count, nil, slot) end,
    },
    ['qs-inventory'] = {
        items = playerItems,
        ---@param src integer Server player ID.
        ---@param item table
        ---@param metadata table
        setMetadata = function(src, item, metadata) exports['qs-inventory']:SetItemMetadata(src, item.slot, metadata) end,
        ---@param src integer Server player ID.
        ---@param name string
        ---@param count integer
        ---@param slot integer
        ---@return boolean?
        remove = function(src, name, count, slot) return exports['qs-inventory']:RemoveItem(src, name, count, slot) end,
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
        setMetadata = function(src, item, metadata) exports['codem-inventory']:SetItemMetadata(src, item.slot, metadata) end,
        ---@param src integer Server player ID.
        ---@param name string
        ---@param count integer
        ---@param slot integer
        ---@return boolean?
        remove = function(src, name, count, slot) return exports['codem-inventory']:RemoveItem(src, name, count, slot) end,
    },
    ['tgiann-inventory'] = {
        ---@param src integer Server player ID.
        ---@return table
        items = function(src) return exports['tgiann-inventory']:GetPlayerItems(src) end,
        ---@param src integer Server player ID.
        ---@param item table
        ---@param metadata table
        setMetadata = function(src, item, metadata) exports['tgiann-inventory']:SetItemData(src, item.name, item.slot, metadata) end,
        ---@param src integer Server player ID.
        ---@param name string
        ---@param count integer
        ---@param slot integer
        ---@return boolean?
        remove = function(src, name, count, slot) return exports['tgiann-inventory']:RemoveItem(src, name, count, slot) end,
    },
    ['qb-inventory'] = {
        items = playerItems,
        ---@param src integer Server player ID.
        ---@param item table
        ---@param metadata table
        setMetadata = function(src, item, metadata) exports['qb-inventory']:SetItemData(src, item.name, 'info', metadata, item.slot) end,
        ---@param src integer Server player ID.
        ---@param name string
        ---@param count integer
        ---@param slot integer
        ---@return boolean?
        remove = function(src, name, count, slot) return exports['qb-inventory']:RemoveItem(src, name, count, slot, GetCurrentResourceName()) end,
    },
    -- The framework's own inventory (ESX). Items there have no slots or metadata.
    framework = {
        items = playerItems,
        ---@param src integer Server player ID.
        ---@param name string
        ---@param count integer
        ---@return boolean?
        remove = function(src, name, count) return Framework and Framework.RemoveItem and Framework.RemoveItem(src, name, count) end,
    },
}
-- codem-inventoryv2 answers to the ox_inventory export names.
adapters['codem-inventoryv2'] = setmetatable({
    ---@param src integer Server player ID.
    ---@return table
    items = function(src) return exports['codem-inventoryv2']:GetInventoryItems(src) end,
    ---@param src integer Server player ID.
    ---@param item table
    ---@param metadata table
    setMetadata = function(src, item, metadata) exports['codem-inventoryv2']:SetMetadata(src, item.slot, metadata) end,
    ---@param src integer Server player ID.
    ---@param name string
    ---@param count integer
    ---@param slot integer
    ---@return boolean?
    remove = function(src, name, count, slot) return exports['codem-inventoryv2']:RemoveItem(src, name, count, nil, slot) end,
}, { __index = adapters['ox_inventory'] })

---@return string
local function detect()
    local wanted = ToCleanString(Config.Inventory) or 'auto'
    if wanted ~= 'auto' then
        if not adapters[wanted] then
            print(('^3[SY_SmartPhone] Config.Inventory "%s" is not supported; using the framework inventory.^0'):format(wanted))
            return 'framework'
        end
        return wanted
    end
    for _, name in ipairs(DETECT_ORDER) do
        if GetResourceState(name) == 'started' then return name end
    end
    return 'framework'
end

local active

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
    if not set then return false end
    return (pcall(set, src, item, metadata))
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
    if not path or type(name) ~= 'string' then return nil end
    if not path:find('%%s') then path = path:gsub('/?$', '/') .. '%s.png' end
    return path:format(name)
end

-- Using a phone item opens the phone.
CreateThread(function()
    if not (Framework and Framework.RegisterUsableItem) then return end
    for _, name in ipairs(GetPhoneItemNames()) do
        Framework.RegisterUsableItem(name, function(src)
            TriggerClientEvent('SY_SmartPhone:client:use_phone', src)
        end)
    end
end)
