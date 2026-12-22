local borrowed, ready = false, true

RegisterNUICallback('device:ready', function(_, cb)
    ready = true
    cb({})
end)

--- Discard cached app stores before displaying a different phone.
---@return boolean
local function resetDevice()
    local data = EnsurePhoneData()
    data.Contacts, data.RecentCalls = {}, {}
    data.PlayerData.charinfo.phone = ''
    data.PlayerData.name = nil
    ready = false
    SendNUIMessage({ action = 'phone:logout' })
    local deadline = GetGameTimer() + 8000
    while not ready and GetGameTimer() < deadline do
        Wait(25)
    end
    return ready
end

function ReleaseHandset()
    if not borrowed then
        return
    end
    borrowed = false
    TriggerServerEvent('SY_SmartPhone:devices:close')
    CreateThread(function()
        resetDevice()
        SyncSelfPhoneData()
    end)
end

RegisterNetEvent('SY_SmartPhone:deviceLost', function()
    if borrowed then
        if PhoneData.isOpen then
            ClosePhone()
        else
            ReleaseHandset()
        end
    end
end)

---@param slot? integer|boolean
---@return boolean, string?
function HasPhoneItem(slot)
    if not ready then
        return false
    end
    local ok, allowed, itemName, serial = pcall(lib.callback.await, 'SY_SmartPhone:server:has_phone', false, slot)
    if ok and not allowed and serial and slot ~= nil then
        local input = lib.inputDialog(
            Locale.t('phone.devicePin') .. ' · ' .. serial,
            {
                {
                    type = 'input',
                    password = true,
                    label = Locale.t('settings.passcode'),
                    min = 4,
                    max = 4,
                    required = true,
                },
            }
        )
        if not input then
            return false, 'cancel'
        end
        local success, granted = pcall(lib.callback.await, 'SY_SmartPhone:devices:unlock', false, serial, input[1])
        if not success or not granted then
            return false, 'phone.deviceDenied'
        end
        borrowed = true
        if not resetDevice() or not borrowed then
            ReleaseHandset()
            return false
        end
        allowed = true
    end
    -- The case colour of the phone in use: the frame on screen and the prop in the player's hand.
    local phoneCase = ok and GetPhoneCase(itemName) or nil
    if ok and allowed and (slot ~= nil or phoneCase ~= PhoneData.phoneCase) then
        SendNUIMessage({ action = 'phone:case', data = { case = phoneCase, choose = false, serial = serial } })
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

if TransferablePhones() and GetResourceState('ox_inventory') == 'started' then
    exports.ox_inventory:displayMetadata('phoneSerial', 'SN')
end
