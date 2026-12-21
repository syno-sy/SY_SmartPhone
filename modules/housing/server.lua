HousingService = {}
local providers =
    { 'qb-houses', 'qs-housing', 'ps-housing', 'bcs_housing', 'rtx_housing', 'origen_housing', 'codem-housing' }

---@return string?
local function provider()
    if not Config.Home.enable then
        return
    end
    for _, name in ipairs(providers) do
        if
            (Config.Home.provider == 'auto' or Config.Home.provider == name)
            and GetResourceState(name) == 'started'
        then
            return name
        end
    end
end

--- Only use verified SQL columns for ownership and tax. Never trust a client-reported owner.
local origenReady
---@return boolean
local function origenOwnership()
    if origenReady == nil then
        local count = MySQL.scalar.await(
            [[SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='origen_housing' AND COLUMN_NAME IN ('id','citizenid')]]
        )
        origenReady = tonumber(count) == 2
    end
    return origenReady
end

---@return boolean
function HousingService.available()
    local name = provider()
    return name ~= nil and (name ~= 'origen_housing' or origenOwnership())
end

---@param value any
---@return table
local function unpackData(value)
    if type(value) == 'table' then
        return value
    end
    return SySmartPhone.DecodeJsonTable(value) or {}
end

---@param name string
---@param cid string
---@param src? integer
---@return table[]
local function read(name, cid, src)
    local homes = {}
    if name == 'qb-houses' or name == 'qs-housing' then
        homes = MySQL.query.await(
            [[
            SELECT l.name AS id, l.id AS unitNo, l.label, l.coords, h.citizenid AS owner, h.keyholders
            FROM player_houses h JOIN houselocations l ON l.name = h.house
            WHERE h.citizenid = ? OR JSON_CONTAINS(h.keyholders, JSON_QUOTE(?))
        ]],
            { cid, cid }
        )
    elseif name == 'codem-housing' then
        homes = exports[name]:GetPlayerHouses(cid)
    elseif name == 'bcs_housing' then
        for _, row in pairs(exports[name]:GetOwnedHomes(cid) or {}) do
            homes[#homes + 1] = {
                id = row.identifier,
                owner = row.owner or cid,
                coords = row.entry,
                label = row.name,
                keyholders = src and exports[name]:GetKeyHolders(row.identifier) or {},
            }
        end
    elseif name == 'ps-housing' then
        homes = MySQL.query.await(
            [[
            SELECT property_id AS id, owner, street, region, apartment, door_data, has_access AS keyholders
            FROM properties WHERE owner=? OR JSON_CONTAINS(has_access,JSON_QUOTE(?))
        ]],
            { cid, cid }
        )
        for _, h in ipairs(homes) do
            local door = unpackData(h.door_data)
            h.coords = door[1] or door
            h.locked = h.coords.locked
            h.label = h.street or h.apartment
            h.apartment = ToOptionalString(h.apartment) ~= nil
        end
    elseif name == 'rtx_housing' then
        homes = MySQL.query.await(
            [[
            SELECT id, houseid AS unitNo, owneridentifier AS owner, propertyname AS label, housedata,
                housekeys AS keyholders, permissions FROM houses WHERE owned=1 AND
                (owneridentifier=? OR JSON_CONTAINS(housekeys,JSON_QUOTE(?))
                OR JSON_CONTAINS_PATH(permissions,'one',CONCAT('$.',JSON_QUOTE(?))))
        ]],
            { cid, cid, cid }
        )
        for _, row in ipairs(homes) do
            local data = unpackData(row.housedata)
            row.coords = (data.managment or data.enter or {}).coords
            row.permissions = unpackData(row.permissions)
        end
    elseif name == 'origen_housing' then
        local owned = {}
        if origenOwnership() then
            local rows =
                MySQL.query.await('SELECT id,citizenid AS owner FROM origen_housing WHERE citizenid=?', { cid })
            if not src then
                return rows
            end
            for _, row in ipairs(rows) do
                owned[tostring(row.id)] = true
            end
        end
        if not src then
            return {}
        end
        homes = lib.callback.await('SY_SmartPhone:homes:origen', src) or {}
        for _, home in pairs(homes) do
            home.owner = owned[tostring(home.id)] and cid or nil
            home.permissions = nil
        end
    end
    local result = {}
    for _, h in pairs(homes or {}) do
        h.keys = {}
        for key, k in pairs(unpackData(h.keyholders)) do
            local id = type(k) == 'table' and (k.identifier or k.citizenid) or k
            if not id and type(key) == 'string' then
                id = key
            end
            if type(id) == 'string' and id ~= h.owner then
                h.keys[id] = true
            end
        end
        if name == 'rtx_housing' then
            for id in pairs(h.permissions) do
                if type(id) == 'string' and id ~= h.owner then
                    h.keys[id] = true
                end
            end
        end
        if h.id and (h.owner == cid or h.keys[cid] or name == 'origen_housing') then
            result[#result + 1] = h
        end
    end
    return result
end

---@param identifier string
---@return table[]
function HousingService:getHomes(identifier)
    local name = provider()
    if not name then
        return {}
    end
    return read(name, identifier)
end

---@param h table
---@param cid string
---@return string
local function token(h, cid)
    return tostring(joaat(tostring(h.id) .. ':' .. cid))
end

---@param homes table[]
---@param cid string
---@param name string
---@return table[]
local function present(homes, cid, name)
    local names, ids = {}, {}
    for _, h in ipairs(homes) do
        if h.owner then
            ids[#ids + 1] = h.owner
        end
        for id in pairs(h.keys) do
            ids[#ids + 1] = id
        end
    end
    if #ids > 0 and name ~= 'origen_housing' then
        local sql = Config.Framework == 'esx'
                and "SELECT identifier AS id, CONCAT_WS(' ',firstname,lastname) AS name FROM users WHERE identifier IN (?)"
            or [[SELECT citizenid AS id, CONCAT_WS(' ',JSON_UNQUOTE(JSON_EXTRACT(charinfo,'$.firstname')),
              JSON_UNQUOTE(JSON_EXTRACT(charinfo,'$.lastname'))) AS name FROM players WHERE citizenid IN (?)]]
        for _, row in ipairs(MySQL.query.await(sql, { ids })) do
            names[row.id] = row.name
        end
    end
    local list = {}
    for _, h in ipairs(homes) do
        local residents = { { key = 'owner', owner = true, name = names[h.owner] } }
        for id in pairs(h.keys) do
            residents[#residents + 1] = {
                key = token(h, id),
                owner = false,
                name = names[id],
                removable = not (h.permissions and h.permissions[id]),
            }
        end
        local c = h.coords
        if type(c) == 'string' then
            c = unpackData(c)
        end
        if type(c) == 'table' then
            c = c.enter or c.entrance or c[1] or c
        end
        if type(c) == 'number' then
            c = nil
        end
        local id = tostring(h.id)
        list[#list + 1] = {
            id = name .. ':' .. id,
            label = h.label or id,
            code = id:upper(),
            number = tostring(h.unitNo or id),
            apartment = h.apartment == true,
            owner = h.owner == cid,
            locked = h.locked,
            residents = residents,
            canAdd = h.owner == cid,
            toggleOnly = name == 'bcs_housing' or name == 'origen_housing',
            coords = c and c.x and c.y and { x = c.x, y = c.y } or nil,
        }
    end
    return list
end

---@param name string
---@param src integer
---@param h table
---@param data table
---@param target? string
---@return boolean, table?
local function change(name, src, h, data, target)
    local id, action = h.id, data.action
    if name == 'qb-houses' or name == 'qs-housing' or name == 'origen_housing' then
        return true,
            {
                provider = name,
                id = id,
                target = (action == 'remove' or name == 'origen_housing') and target or nil,
            }
    end
    if name == 'codem-housing' then
        id = tonumber(id)
        if action == 'lock' then
            return exports[name]:HasKey(src, id, 'lock') and exports[name]:SetLocked(id, data.locked) == true
        end
        if exports[name]:GetHouseOwner(id) ~= h.owner then
            return false
        end
        if action == 'add' then
            return exports[name]:AddKey(id, target, 0) == true
        end
        return exports[name]:RemoveKey(id, target) == true
    end
    if name == 'bcs_housing' then
        if action == 'lock' then
            return exports[name]:LockHome(id) ~= false
        end
        if action == 'add' then
            return exports[name]:GiveKey(id, target) ~= false
        end
        return exports[name]:RemoveKey(id, target) ~= false
    end
    if action == 'lock' then
        if name == 'rtx_housing' then
            return exports[name]:SetPropertyLockStatus(tonumber(id), data.locked) == true
        end
        local p = h
        local door = unpackData(p.door_data)
        local entry = door[1] or door
        if not entry.x then
            return false
        end
        entry.locked = data.locked
        if
            MySQL.update.await(
                'UPDATE properties SET door_data=? WHERE property_id=? AND owner=? AND door_data=?',
                { json.encode(door), id, h.owner, h.door_data }
            ) ~= 1
        then
            return false
        end
        TriggerClientEvent('ps-housing:client:updateProperty', -1, 'UpdateDoor', id, door, p.street, p.region)
        return true
    end
    local keys = unpackData(h.keyholders)
    if type(h.keyholders) == 'string' and not SySmartPhone.DecodeJsonTable(h.keyholders) then
        return false
    end
    if action == 'add' then
        keys[#keys + 1] = target
    else
        for i, k in ipairs(keys) do
            if k == target then
                table.remove(keys, i)
                break
            end
        end
    end
    if name == 'rtx_housing' then
        return MySQL.update.await(
            'UPDATE houses SET housekeys=? WHERE id=? AND owneridentifier=? AND housekeys <=> ?',
            { json.encode(keys), id, h.owner, h.keyholders }
        ) == 1
    end
    if
        MySQL.update.await(
            'UPDATE properties SET has_access=? WHERE property_id=? AND owner=? AND has_access <=> ?',
            { json.encode(keys), id, h.owner, h.keyholders }
        ) ~= 1
    then
        return false
    end
    TriggerClientEvent('ps-housing:client:updateProperty', -1, 'UpdateHas_access', id, keys)
    return true
end

local denied = { error = 'denied' }

---@param src integer
---@param data table
---@return table
local function request(src, data)
    if not Config.Home.enable then
        return { error = 'disabled' }
    end
    local name = provider()
    if not name then
        return { error = 'unavailable' }
    end
    local cid = Framework.GetCharacterId(src)
    if not cid or type(data) ~= 'table' then
        return denied
    end
    if TooSoon(src, 'homes:' .. (data.action == 'list' and 'read' or 'write'), 150) then
        return { error = 'failed' }
    end
    local homes = read(name, cid, src)
    if data.action == 'list' then
        return { homes = present(homes, cid, name) }
    end
    local home
    for _, h in ipairs(homes) do
        if name .. ':' .. tostring(h.id) == data.id then
            home = h
            break
        end
    end
    if not home or home.apartment or Framework.GetCharacterId(src) ~= cid then
        return denied
    end
    local target
    if data.action == 'lock' then
        if type(data.locked) ~= 'boolean' then
            return denied
        end
    elseif home.owner ~= cid then
        return denied
    elseif data.action == 'add' then
        if type(data.target) ~= 'number' or not math.tointeger(data.target) or data.target < 1 then
            return denied
        end
        target = Framework.GetCharacterId(data.target)
        if not target then
            return { error = 'offline' }
        end
        if target == cid or home.keys[target] then
            return { error = 'duplicate' }
        end
    elseif data.action == 'remove' then
        for id in pairs(home.keys) do
            if token(home, id) == data.key then
                if target then
                    return denied
                end
                target = id
            end
        end
        if not target or (home.permissions and home.permissions[target]) then
            return denied
        end
    else
        return denied
    end
    if name == 'origen_housing' and target then
        if
            not origenOwnership()
            or not MySQL.scalar.await('SELECT 1 FROM origen_housing WHERE id=? AND citizenid=?', { home.id, cid })
            or Framework.GetCharacterId(src) ~= cid
        then
            return denied
        end
    end
    local ok, relay = change(name, src, home, data, target)
    if not ok then
        return { error = 'failed' }
    end
    if target then
        local recipient = Framework.FindCharacter(target)
        if recipient then
            TriggerClientEvent('SY_SmartPhone:client:homesChanged', recipient)
        end
    end
    if relay then
        return { relay = relay }
    end
    return {
        homes = present(read(name, cid, src), cid, name),
        pending = name == 'bcs_housing' or name == 'rtx_housing',
    }
end

---@param src integer
---@param data table
---@return table
lib.callback.register('SY_SmartPhone:server:homes', function(src, data)
    local ok, result = pcall(request, src, data)
    if not ok then
        print('[Homes] ' .. tostring(result))
        return { error = 'failed' }
    end
    return result
end)
