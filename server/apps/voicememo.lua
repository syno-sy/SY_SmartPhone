-- Voice Memos: recordings uploaded like camera captures, listed per character.
local MAX_MEMOS = 100
local MAX_NAME = 80
local MAX_SECONDS = 3600
local ready = false

MySQL.ready(function()
    MySQL.query.await([[
        CREATE TABLE IF NOT EXISTS `sy_smartphone_voicememos` (
            `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
            `identifier` VARCHAR(64) NOT NULL,
            `name` VARCHAR(80) NOT NULL,
            `url` VARCHAR(2048) NOT NULL,
            `duration` INT UNSIGNED NOT NULL DEFAULT 0,
            `location` VARCHAR(100) NULL,
            `createdAt` BIGINT UNSIGNED NOT NULL,
            PRIMARY KEY (`id`),
            INDEX `idx_owner_created` (`identifier`, `createdAt`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ]])
    ready = true
end)

---@param player integer
---@param key string
---@return string?
local function owner(player, key)
    if not ready or TooSoon(player, key, 200) then return end
    return SySmartPhone.GetPlayerIdentifier(player)
end

---@param value any
---@return string?
local function memoName(value)
    local name = ToStrictString(value)
    local length = name and utf8.len(name)
    if not length or length < 1 or length > MAX_NAME then return end
    return name
end

---@param value any
---@return number?
local function memoId(value)
    if type(value) == 'number' and value >= 1 then return math.tointeger(value) end
end

---@param player integer
---@return table
lib.callback.register('sy_smartphone:voicememo:list', function(player)
    local identifier = ready and SySmartPhone.GetPlayerIdentifier(player)
    if not identifier then return { ok = false } end
    local memos = MySQL.query.await([[
        SELECT `id`, `name`, `url`, `duration`, `location`, `createdAt` FROM `sy_smartphone_voicememos`
        WHERE `identifier` = ? ORDER BY `createdAt` DESC, `id` DESC LIMIT ?
    ]], { identifier, MAX_MEMOS })
    if not memos then return { ok = false } end
    for _, memo in ipairs(memos) do memo.createdAt = tonumber(memo.createdAt) end
    return { ok = true, memos = memos }
end)

---@param player integer
---@param data table
---@return table
lib.callback.register('sy_smartphone:voicememo:save', function(player, data)
    local identifier = owner(player, 'voicememoWrite')
    if not identifier or type(data) ~= 'table' then return { ok = false } end
    local name = memoName(data.name)
    local duration = math.tointeger(tonumber(data.duration) or -1)
    if not name or not IsCaptureUrl(data.url) or not duration or duration < 0 or duration > MAX_SECONDS then
        return { ok = false }
    end
    local location = ToStrictString(data.location, 100)
    local createdAt = os.time() * 1000
    local id = MySQL.insert.await([[
        INSERT INTO `sy_smartphone_voicememos` (`identifier`, `name`, `url`, `duration`, `location`, `createdAt`)
        SELECT ?, ?, ?, ?, ?, ? FROM (
            SELECT COUNT(*) AS `total` FROM `sy_smartphone_voicememos` WHERE `identifier` = ?
        ) AS `owned` WHERE `owned`.`total` < ?
    ]], { identifier, name, data.url, duration, location, createdAt, identifier, MAX_MEMOS })
    if not id or id < 1 then return { ok = false, error = 'full' } end
    return { ok = true, memo = { id = id, name = name, url = data.url, duration = duration, location = location, createdAt = createdAt } }
end)

---@param player integer
---@param data table
---@return table
lib.callback.register('sy_smartphone:voicememo:rename', function(player, data)
    local identifier = owner(player, 'voicememoWrite')
    local id = type(data) == 'table' and memoId(data.id)
    local name = id and memoName(data.name)
    if not identifier or not name then return { ok = false } end
    local changed = MySQL.update.await('UPDATE `sy_smartphone_voicememos` SET `name` = ? WHERE `id` = ? AND `identifier` = ?', { name, id, identifier })
    return { ok = changed == 1, name = name }
end)

---@param player integer
---@param data table
---@return table
lib.callback.register('sy_smartphone:voicememo:delete', function(player, data)
    local identifier = owner(player, 'voicememoWrite')
    local id = type(data) == 'table' and memoId(data.id)
    if not identifier or not id then return { ok = false } end
    local deleted = MySQL.update.await('DELETE FROM `sy_smartphone_voicememos` WHERE `id` = ? AND `identifier` = ?', { id, identifier })
    return { ok = deleted == 1 }
end)
