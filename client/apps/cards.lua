if not Config.Cards.Enabled then
    return
end

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('cards:request', function(data, cb)
    local ok, result = pcall(lib.callback.await, 'SY_SmartPhone:cards', false, data)
    cb(ok and result or { error = 'failed' })
end)

--- A nearby player showed a card and this player accepted the SDrop.
---@param data {card: table, phone: string?}
RegisterNetEvent('SY_SmartPhone:cardShown', function(data)
    if type(data) ~= 'table' or type(data.card) ~= 'table' then
        return
    end
    local name = GetPhoneContactName(data.phone) or data.phone or ''
    SendNUIMessage({ action = 'cards:shown', data = { card = data.card, name = name } })
    phoneNotification(Locale.t('apps.cards'), Locale.t('cards.shownToYou', { name = name }), 'cards')
end)

RegisterNetEvent('SY_SmartPhone:cardsRefresh', function()
    SendNUIMessage({ action = 'cards:refresh' })
end)
