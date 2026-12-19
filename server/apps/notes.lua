local MAX_NOTES = 100
local MAX_TITLE = 120
local MAX_BODY = 4000
local ready = false

---@param player integer
---@param data table
---@return string?
local function writableOwner(player, data)
    if not ready or type(data) ~= 'table' or TooSoon(player, 'notesWrite', 200) then return end
    return SySmartPhone.GetPlayerIdentifier(player)
end

---@param value any
---@return number?
local function noteId(value)
    if type(value) == 'number' and value >= 1 then return math.tointeger(value) end
end

--- Adds a note unless the owner already has MAX_NOTES. Returns the new id, or nil/0.
---@param identifier string Persistent owner key.
---@param title string
---@param body string
---@param updatedAt integer
---@return number?
local function insertNote(identifier, title, body, updatedAt)
    return MySQL.insert.await([[
        INSERT INTO `sy_smartphone_notes` (`identifier`, `title`, `body`, `updatedAt`)
        SELECT ?, ?, ?, ? FROM (
            SELECT COUNT(*) AS `total` FROM `sy_smartphone_notes` WHERE `identifier` = ?
        ) AS `owned` WHERE `owned`.`total` < ?
    ]], { identifier, title, body, updatedAt, identifier, MAX_NOTES })
end

MySQL.ready(function()
    MySQL.query.await([[
        CREATE TABLE IF NOT EXISTS `sy_smartphone_notes` (
            `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
            `identifier` VARCHAR(64) NOT NULL,
            `title` VARCHAR(120) NOT NULL,
            `body` TEXT NOT NULL,
            `updatedAt` BIGINT UNSIGNED NOT NULL,
            PRIMARY KEY (`id`),
            INDEX `idx_owner_updated` (`identifier`, `updatedAt`, `id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ]])
    ready = true
end)

---@param player integer
---@return table
lib.callback.register('sy_smartphone:notes:list', function(player)
    local identifier = ready and SySmartPhone.GetPlayerIdentifier(player)
    if not identifier then return { ok = false } end

    local notes = MySQL.query.await([[
        SELECT `id`, `title`, `body`, `updatedAt` FROM `sy_smartphone_notes`
        WHERE `identifier` = ? ORDER BY `updatedAt` DESC, `id` DESC LIMIT ?
    ]], { identifier, MAX_NOTES })
    if not notes or SySmartPhone.GetPlayerIdentifier(player) ~= identifier then return { ok = false } end

    for _, note in ipairs(notes) do
        note.updatedAt = tonumber(note.updatedAt)
    end
    return { ok = true, notes = notes }
end)

---@param player integer
---@param data table
---@return table
lib.callback.register('sy_smartphone:notes:save', function(player, data)
    local identifier = writableOwner(player, data)
    if not identifier then return { ok = false } end
    if type(data.title) ~= 'string' or type(data.body) ~= 'string' then return { ok = false } end

    local title = ToStrictString(data.title) or ''
    local body = ToStrictString(data.body) or ''
    local titleLength, bodyLength = utf8.len(title), utf8.len(body)
    if not titleLength or not bodyLength or titleLength > MAX_TITLE or bodyLength > MAX_BODY then return { ok = false } end
    if titleLength == 0 and bodyLength == 0 then return { ok = false } end

    local id = noteId(data.id)
    if data.id ~= nil and not id then return { ok = false } end
    local updatedAt = os.time() * 1000
    if id == nil then
        id = insertNote(identifier, title, body, updatedAt)
        if not id or id == 0 then return { ok = false } end
    else
        local affected = MySQL.update.await([[
            UPDATE `sy_smartphone_notes` SET `title` = ?, `body` = ?, `updatedAt` = ?
            WHERE `identifier` = ? AND `id` = ?
        ]], { title, body, updatedAt, identifier, id })
        if affected ~= 1 then return { ok = false } end
    end

    if SySmartPhone.GetPlayerIdentifier(player) ~= identifier then return { ok = false } end
    return { ok = true, note = { id = id, title = title, body = body, updatedAt = updatedAt } }
end)

---@param player integer
---@param data table
---@return table
lib.callback.register('sy_smartphone:notes:delete', function(player, data)
    local identifier = writableOwner(player, data)
    if not identifier then return { ok = false } end
    local id = noteId(data.id)
    if not id then return { ok = false } end

    local affected = MySQL.update.await('DELETE FROM `sy_smartphone_notes` WHERE `identifier` = ? AND `id` = ?', {
        identifier, id,
    })
    return { ok = affected == 1 }
end)

-- SDrop a copy of a note to a nearby player; it lands in their notes when they accept.
---@param player integer
---@param data table
---@return table
lib.callback.register('sy_smartphone:notes:share', function(player, data)
    local identifier = writableOwner(player, data)
    if not identifier then return { ok = false } end
    local id = noteId(data.id)
    local target = tonumber(data.targetServerId)
    if not id or not target or not CanShareWith(player, target) then return { ok = false } end

    local note = MySQL.single.await('SELECT `title`, `body` FROM `sy_smartphone_notes` WHERE `identifier` = ? AND `id` = ?', {
        identifier, id,
    })
    if not note then return { ok = false } end

    local offered = OfferSDrop(player, target, 'note', { title = note.title }, function()
        local owner = SySmartPhone.GetPlayerIdentifier(target)
        if not owner then return end
        insertNote(owner, note.title, note.body, os.time() * 1000)
    end)
    return { ok = offered == true }
end)
