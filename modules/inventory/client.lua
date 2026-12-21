---@return boolean
function HasPhoneItem()
    local ok, allowed, itemName = pcall(lib.callback.await, 'SY_SmartPhone:server:has_phone', false)
    -- The case colour of the phone in use: the frame on screen and the prop in the player's hand.
    local phoneCase = ok and GetPhoneCase(itemName) or nil
    if phoneCase ~= PhoneData.phoneCase then
        SendNUIMessage({ action = 'phone:case', data = { case = phoneCase, choose = false } })
    end
    PhoneData.phoneCase = phoneCase
    return ok and allowed == true
end

local pending = false

--- Coalesce inventory changes and confirm possession on the server.
local function refreshPhone()
    if pending or not Config.ItemRequired or not PhoneData or not PhoneData.isOpen then
        return
    end
    pending = true
    SetTimeout(250, function()
        pending = false
        if not PhoneData.isOpen then
            return
        end
        if not HasPhoneItem() and PhoneData.isOpen then
            ClosePhone()
        end
    end)
end

for _, event in ipairs({
    'ox_inventory:updateInventory',
    'qb-inventory:client:updateInventory',
    'QBCore:Player:SetPlayerData',
    'tgiann-inventory:inventoryUpdated',
    'codem-inventory:updateInventory',
    'esx:addInventoryItem',
    'esx:removeInventoryItem',
}) do
    RegisterNetEvent(event, refreshPhone)
end

--- Read the current player's phone slots, optionally filtered by their own number.
---@param number? string
---@return table[]
exports('GetPhoneItems', function(number)
    return lib.callback.await('SY_SmartPhone:server:phoneItems', false, number) or {}
end)
