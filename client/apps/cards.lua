if not Config.Cards.Enabled then
    return
end

local headshot = 0

--- A fresh mugshot of the ped, as an NUI image URL; only one is kept registered.
---@param ped integer
---@return string?
local function mugshot(ped)
    if headshot ~= 0 then UnregisterPedheadshot(headshot) end
    headshot = DoesEntityExist(ped) and RegisterPedheadshot(ped) or 0
    if headshot == 0 then return nil end
    local deadline = GetGameTimer() + 3000
    while not IsPedheadshotReady(headshot) and GetGameTimer() < deadline do Wait(50) end
    if not IsPedheadshotReady(headshot) or not IsPedheadshotValid(headshot) then return nil end
    local txd = GetPedheadshotTxdString(headshot)
    return ('https://nui-img/%s/%s'):format(txd, txd)
end

local PHOTO_CARDS = { id_card = true, license = true, business_card = true }

--- Cards without a profile photo get the ped's mugshot.
---@param cards table[]?
---@param ped integer
local function fillPhotos(cards, ped)
    if type(cards) ~= 'table' then return end
    local url
    for _, card in ipairs(cards) do
        if type(card) == 'table' and PHOTO_CARDS[card.type] and not card.photo then
            url = url or mugshot(ped) or false
            card.photo = url or nil
        end
    end
end

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('cards:request', function(data, cb)
    local ok, result = pcall(lib.callback.await, 'SY_SmartPhone:cards', false, data)
    -- A borrowed phone shows its owner's face, and none while they are offline or out of range.
    local player = ok and type(result) == 'table' and GetPlayerFromServerId(tonumber(result.face) or -1) or -1
    if player ~= -1 then fillPhotos(result.cards, GetPlayerPed(player)) end
    cb(ok and result or { error = 'failed' })
end)

--- A nearby player showed a card and this player accepted the SDrop.
---@param data {card: table, phone: string?, from: integer?}
RegisterNetEvent('SY_SmartPhone:cardShown', function(data)
    if type(data) ~= 'table' or type(data.card) ~= 'table' then
        return
    end
    local name = GetPhoneContactName(data.phone) or data.phone or ''
    local player = GetPlayerFromServerId(tonumber(data.from) or -1)
    if player ~= -1 then fillPhotos({ data.card }, GetPlayerPed(player)) end
    SendNUIMessage({ action = 'cards:shown', data = { card = data.card, name = name } })
    phoneNotification(Locale.t('apps.cards'), Locale.t('cards.shownToYou', { name = name }), 'cards')
end)

RegisterNetEvent('SY_SmartPhone:cardsRefresh', function()
    SendNUIMessage({ action = 'cards:refresh' })
end)
