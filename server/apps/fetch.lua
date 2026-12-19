local options = Config.Fetch
local ready = false
local categories = {}
for _, id in ipairs(options.Categories) do categories[id] = true end
local fee = options.PostFee + math.floor(options.PostFee * options.VAT)

MySQL.ready(function()
    MySQL.query.await([[
        CREATE TABLE IF NOT EXISTS sy_phone_fetch (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            owner VARCHAR(64) NOT NULL,
            seller VARCHAR(100) NOT NULL,
            title VARCHAR(80) NOT NULL,
            description TEXT NOT NULL,
            price INT UNSIGNED NOT NULL DEFAULT 0,
            category VARCHAR(32) NOT NULL,
            photos TEXT NOT NULL,
            calls BOOLEAN NOT NULL DEFAULT TRUE,
            messages BOOLEAN NOT NULL DEFAULT TRUE,
            created BIGINT NOT NULL,
            INDEX (created), INDEX (owner)
        )
    ]])
    ready = true
end)

-- Photos must be camera uploads, so a post never shows another site's picture.
---@param list table
---@return table[]?
local function readPhotos(list)
    if type(list) ~= 'table' or #list > options.MaxPhotos then return nil end
    local photos = {}
    for i = 1, #list do
        if not IsCaptureUrl(list[i]) then return nil end
        photos[i] = list[i]
    end
    return photos
end

---@param src integer
---@param data table
---@return table
lib.callback.register('SY_SmartPhone:fetch', function(src, data)
    local errorResult = { error = true }
    if not ready or type(data) ~= 'table' then return errorResult end
    if TooSoon(src, data.action == nil and 'fetchList' or 'fetchSave', 250) then return errorResult end
    local phone = GetOwnPhoneKey(src)
    if not phone then return { error = true, reason = 'fetch.noPhone' } end
    local id = tonumber(data.id)

    if data.action == 'delete' and id then
        if MySQL.update.await('DELETE FROM sy_phone_fetch WHERE id = ? AND owner = ?', { id, phone }) ~= 1 then
            return errorResult
        end
    elseif data.action == 'save' then
        local title = ToStrictString(data.title)
        local description = ToStrictString(data.description)
        local price = tonumber(data.price) or 0
        local photos = readPhotos(data.photos)
        if not title or (utf8.len(title) or 81) > 80 or not description or #description > 2000 then
            return { error = true, reason = 'fetch.invalidText' }
        end
        if price < 0 or price > 1e9 or price % 1 ~= 0 then return { error = true, reason = 'fetch.invalidPrice' } end
        if not categories[data.category] then return { error = true, reason = 'fetch.invalidCategory' } end
        if not photos then return { error = true, reason = 'fetch.invalidPhotos' } end
        if options.EnableBlackWord and PhoneTextBlocked('fetch', title .. ' ' .. description) then
            return { error = true, reason = 'fetch.blockedText' }
        end
        local values = { title, description, price, data.category, json.encode(photos), data.calls ~= false, data.messages ~= false }
        if id then
            values[#values + 1] = id
            values[#values + 1] = phone
            if MySQL.update.await([[
                UPDATE sy_phone_fetch SET title = ?, description = ?, price = ?, category = ?, photos = ?,
                calls = ?, messages = ? WHERE id = ? AND owner = ?
            ]], values) ~= 1 then return errorResult end
        else
            if TooSoon(src, 'fetchCreate', options.PostCooldownSeconds * 1000) then
                return { error = true, reason = 'fetch.cooldown' }
            end
            if fee > 0 and ((Framework.GetBankBalance(src) or 0) < fee or not Framework.RemoveBankMoney(src, fee, 'Fetch post')) then
                return { error = true, reason = 'fetch.insufficientFunds' }
            end
            local seller = ToStrictString(Framework.GetPlayerName(src, GetPlayerName(src)), 100) or '—'
            table.insert(values, 1, seller)
            table.insert(values, 1, phone)
            values[#values + 1] = os.time()
            MySQL.insert.await([[
                INSERT INTO sy_phone_fetch (owner, seller, title, description, price, category, photos, calls, messages, created)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ]], values)
            PhoneLog('fetch', src, 'Posted: ' .. title)
        end
    end

    local rows = MySQL.query.await([[
        SELECT id, owner, IF(calls OR messages, owner, NULL) AS phone, seller, title, description, price, category, photos, calls, messages, created,
            IF(owner = ?, 1, 0) AS mine
        FROM sy_phone_fetch ORDER BY created DESC LIMIT 300
    ]], { phone })
    local owners = {}
    for i, row in ipairs(rows) do owners[i] = row.owner end
    local profiles = GetPhoneProfiles(owners)
    for _, row in ipairs(rows) do
        local profile = profiles[ToPhoneKey(row.owner)]
        row.owner = nil -- the number only goes out through `phone`, when the seller takes contact
        if profile then
            row.seller = profile.name or row.seller
            row.avatar = profile.avatar
        end
        row.photos = json.decode(row.photos) or {}
        row.calls, row.messages = row.calls == true or row.calls == 1, row.messages == true or row.messages == 1
    end
    return { rows = rows }
end)

CreateThread(function()
    while true do
        Wait(600000)
        if ready and options.ExpireDays > 0 then
            MySQL.update.await('DELETE FROM sy_phone_fetch WHERE created < ?', { os.time() - options.ExpireDays * 86400 })
        end
    end
end)
