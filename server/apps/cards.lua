local cfg = Config.Cards
if not cfg.Enabled then
    return
end

---@class SYWalletCard
---@field key string 'id', 'license:<type>', 'business' or 'pass:<id>'
---@field type 'id_card'|'license'|'business_card'|'ticket'|'coupon'
---@field holder SYIdentity?
---@field photo string?
---@field number string? the document number
---@field licenseType string?
---@field label string?
---@field job string?
---@field role string?
---@field name string?
---@field phone string?
---@field id integer? a pass's row id
---@field title string?
---@field subtitle string?
---@field place string?
---@field at integer? a ticket's start or a coupon's expiry, in ms
---@field code string?
---@field image string?
---@field color string?

local KINDS = { ticket = true, coupon = true }

MySQL.ready(function()
    MySQL.query.await([[CREATE TABLE IF NOT EXISTS sy_phone_wallet_passes (
 id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, owner VARCHAR(64) NOT NULL, kind VARCHAR(8) NOT NULL,
 title VARCHAR(80) NOT NULL, subtitle VARCHAR(80), place VARCHAR(80), at BIGINT, code VARCHAR(40),
 image VARCHAR(500), color VARCHAR(7), created BIGINT NOT NULL, INDEX(owner)
 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4]])
end)

--- A stable document number for one character and card, so it reads the same every time.
---@param owner string
---@param salt string
---@return string
local function documentNumber(owner, salt)
    local text, hash = owner .. salt, 7
    for i = 1, #text do
        hash = (hash * 31 + text:byte(i)) % 4294967296
    end
    return ('%08X'):format(hash)
end

---@param row table
---@return SYWalletCard
local function passCard(row)
    return {
        key = 'pass:' .. row.id,
        type = row.kind,
        id = row.id,
        title = row.title,
        subtitle = row.subtitle,
        place = row.place,
        at = tonumber(row.at),
        code = row.code,
        image = row.image,
        color = row.color,
    }
end

--- Every card on the player's phone (its owner's, when borrowed), built on the server so Show never trusts the client.
---@param src integer
---@return SYWalletCard[]? cards
---@return integer? face The server ID whose ped the mugshot shows, nil while the owner is offline.
local function cardsOf(src)
    local owner, online = Framework.PhoneCharacterId(src)
    if not owner then
        return
    end
    local holder = Framework.GetIdentity(online, owner) or {}
    local phone = SySmartPhone.GetPhoneBySource(src)
    local key = ToPhoneKey(phone)
    local avatar = key and (GetPhoneProfiles({ phone })[key] or {}).avatar
    -- No profile photo of their own (saved settings hold the default one): the client puts a mugshot there.
    local photo = avatar and avatar ~= Config.DefaultProfilePhoto and avatar:find('^https?://') and avatar or nil
    local cards = {
        { key = 'id', type = 'id_card', holder = holder, photo = photo, number = documentNumber(owner, 'id') },
    }
    for _, licence in ipairs(Framework.GetLicenses(online, owner)) do
        cards[#cards + 1] = {
            key = 'license:' .. licence.type,
            type = 'license',
            licenseType = licence.type,
            label = licence.label,
            holder = holder,
            photo = photo,
            number = documentNumber(owner, licence.type),
        }
    end
    local job = Framework.PhoneCharacter(src)
    if job and job.job ~= 'unemployed' then
        cards[#cards + 1] = {
            key = 'business',
            type = 'business_card',
            job = job.label,
            role = job.role,
            name = job.name,
            phone = phone,
            photo = photo,
            number = documentNumber(owner, job.job),
        }
    end
    local rows = MySQL.query.await(
        'SELECT id, kind, title, subtitle, place, at, code, image, color FROM sy_phone_wallet_passes WHERE owner = ? ORDER BY id DESC',
        { owner }
    ) or {}
    for _, row in ipairs(rows) do
        cards[#cards + 1] = passCard(row)
    end
    return cards, online
end

--- What the receiver's island calls the card.
---@param card SYWalletCard
---@return string
local function cardName(card)
    local named = card.title or card.label or card.job
    if named then
        return named
    end
    if card.type == 'id_card' then
        return Locale.t('cards.idCard')
    end
    local key = 'cards.license_' .. tostring(card.licenseType)
    local known = Locale.t(key)
    return known ~= key and known or Locale.t('cards.licenseNamed', { name = tostring(card.licenseType):gsub('_', ' ') })
end

---@param cards SYWalletCard[]
---@param key any
---@return SYWalletCard?
local function find(cards, key)
    for _, card in ipairs(cards) do
        if card.key == key then
            return card
        end
    end
end

---@param src integer
local function refresh(src)
    TriggerClientEvent('SY_SmartPhone:cardsRefresh', src)
end

---@param src integer
---@param data table
---@return table
lib.callback.register('SY_SmartPhone:cards', function(src, data)
    if type(data) ~= 'table' or TooSoon(src, 'cards', 250) then
        return { error = 'busy' }
    end
    local cards, face = cardsOf(src)
    if not cards then
        return { error = 'failed' }
    end
    if data.action == 'list' then
        return { cards = cards, face = face }
    end
    local card = find(cards, data.key)
    if not card then
        return { error = 'missing' }
    end
    local owner = Framework.PhoneCharacterId(src)
    if data.action == 'discard' then
        if not card.id then
            return { error = 'denied' }
        end
        MySQL.update.await('DELETE FROM sy_phone_wallet_passes WHERE id = ? AND owner = ?', { card.id, owner })
        local left = cardsOf(src)
        return { cards = left, face = face }
    end
    local target = tonumber(data.target)
    if not target or not CanShareWith(src, target) then
        return { error = 'far' }
    end
    local phone = SySmartPhone.GetPhoneBySource(src)
    if data.action == 'show' then
        local offered = OfferSDrop(src, target, 'card', { title = cardName(card) }, function()
            TriggerClientEvent('SY_SmartPhone:cardShown', target, { card = card, phone = phone, from = face })
        end)
        return offered and { ok = true } or { error = 'failed' }
    end
    if data.action == 'give' and card.id then
        local offered = OfferSDrop(src, target, 'card', { title = card.title }, function()
            local receiver = Framework.PhoneCharacterId(target)
            local held = receiver and MySQL.scalar.await('SELECT COUNT(*) FROM sy_phone_wallet_passes WHERE owner = ?', { receiver })
            if not held or held >= cfg.MaxPasses then
                return
            end
            -- The giver may have discarded or given it away while the offer waited.
            local moved = MySQL.update.await(
                'UPDATE sy_phone_wallet_passes SET owner = ? WHERE id = ? AND owner = ?',
                { receiver, card.id, owner }
            )
            if moved == 1 then
                refresh(src)
                refresh(target)
            end
        end)
        return offered and { ok = true } or { error = 'failed' }
    end
    return { error = 'denied' }
end)

--- Issue a ticket or coupon to a player's Cards app. Returns the pass id, or nil when refused.
---@param src integer Server player ID.
---@param pass {kind: 'ticket'|'coupon', title: string, subtitle?: string, place?: string, at?: integer, code?: string, image?: string, color?: string}
---@return integer?
local function addPass(src, pass)
    if type(src) ~= 'number' or type(pass) ~= 'table' or not KINDS[pass.kind] then
        return
    end
    local owner = Framework.GetCharacterId(src)
    local title = ToStrictString(pass.title, 80)
    if not owner or not title then
        return
    end
    local held = MySQL.scalar.await('SELECT COUNT(*) FROM sy_phone_wallet_passes WHERE owner = ?', { owner }) or 0
    if held >= cfg.MaxPasses then
        return
    end
    local image = ToStrictString(pass.image, 500)
    local color = ToStrictString(pass.color, 7)
    local id = MySQL.insert.await(
        'INSERT INTO sy_phone_wallet_passes (owner, kind, title, subtitle, place, at, code, image, color, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        {
            owner,
            pass.kind,
            title,
            ToStrictString(pass.subtitle, 80),
            ToStrictString(pass.place, 80),
            math.tointeger(tonumber(pass.at)),
            ToStrictString(pass.code, 40),
            image and image:match('^https://[^%s]+$') and image or nil,
            color and color:match('^#%x%x%x%x%x%x$') and color or nil,
            os.time() * 1000,
        }
    )
    if id then
        refresh(src)
    end
    return id
end

exports('AddWalletPass', addPass)
