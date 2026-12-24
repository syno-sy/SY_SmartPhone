local ready, preferences = false, {}
local failed = { error = 'failed' }

MySQL.ready(function()
    MySQL.query.await([[
        CREATE TABLE IF NOT EXISTS sy_phone_service_tickets (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, job VARCHAR(64) NOT NULL,
            owner VARCHAR(100) NOT NULL, customer VARCHAR(100) NOT NULL, phone VARCHAR(50) NOT NULL,
            description TEXT NOT NULL, x DOUBLE, y DOUBLE, handler VARCHAR(100),
            status VARCHAR(16) NOT NULL DEFAULT 'waiting', messages LONGTEXT NOT NULL,
            created TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX staff_queue (job, id), INDEX personal (owner, job, id)
        ) CHARACTER SET utf8mb4
    ]])
    MySQL.query.await([[
        CREATE TABLE IF NOT EXISTS sy_phone_service_reviews (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, job VARCHAR(64) NOT NULL,
            owner VARCHAR(100) NOT NULL, author VARCHAR(100) NOT NULL,
            stars TINYINT NOT NULL, body TEXT NOT NULL, UNIQUE KEY rating (job, owner)
        ) CHARACTER SET utf8mb4
    ]])
    ready = true
end)

--- Resolve the current service job and session availability preferences.
---@param src integer? Server player ID; nil for an offline phone owner, given as `character`.
---@param character? SYCharacter
---@return table?
local function employee(src, character)
    character = character or src and Framework.GetCharacter(src)
    if not character or not Config.Services[character.job] then return end
    if not src then return { owner = character.identifier, job = character.job, duty = false, available = false, calls = false } end
    local pref = preferences[src]
    if not pref or pref.job ~= character.job or pref.owner ~= character.identifier then
        pref = { owner = character.identifier, job = character.job, available = true, calls = true }
        preferences[src] = pref
    end
    pref.duty = character.duty
    return pref
end

---@param src integer
AddEventHandler('SY_SmartPhone:sessionEnded', function(src) preferences[src] = nil end)

--- Visit available employees, optionally restricted to one service.
---@param job? string
---@param visitor fun(src: integer, preferences: table)
local function workers(job, visitor)
    for _, id in ipairs(GetPlayers()) do
        local src = tonumber(id)
        local p = src and employee(src)
        if src and p and p.available and p.duty and (not job or p.job == job) then visitor(src, p) end
    end
end

---@param src integer Server player ID.
---@param staff? table
---@return table
local function directory(src, staff)
    local list = {}
    for job, item in pairs(Config.Services) do
        list[job] = { job = job, name = item.name, category = item.category, color = item.color,
            icon = item.icon, x = item.x, y = item.y, workers = {}, rating = 0, total = 0 }
    end
    ---@param id integer
    ---@param p table
    workers(nil, function(id, p)
        local team = list[p.job].workers
        team[#team+1] = { name = SySmartPhone.GetPlayerName(id),
            phone = id ~= src and p.calls and SySmartPhone.GetPhoneBySource(id) or nil }
    end)
    for _, row in ipairs(MySQL.query.await('SELECT job, AVG(stars) AS rating, COUNT(*) AS total FROM sy_phone_service_reviews GROUP BY job')) do
        if list[row.job] then
            list[row.job].rating = tonumber(row.rating)
            list[row.job].total = tonumber(row.total)
        end
    end
    return { items = list, staff = staff and { job = staff.job, available = staff.available, duty = staff.duty, calls = staff.calls } }
end

---@param job string
---@param src integer Server player ID.
---@param body string
local function notifyTeam(job, src, body)
    ---@param id integer
    workers(job, function(id)
        if id ~= src then
            local phone = SySmartPhone.GetPhoneBySource(id)
            if phone then SendPhoneNotification(phone, Config.Services[job].name, body, 'services') end
        end
    end)
end

---@param src integer
---@param data table
---@return table
lib.callback.register('sy_smartphone:services', function(src, data)
    if not ready or type(data) ~= 'table' then return failed end
    -- A borrowed phone shows its owner's tickets and staff tab. Duty and staff replies stay with the owner.
    local owner, me = Framework.PhoneCharacterId(src)
    if not owner then return failed end
    local own = me == src
    local staff, action, job = employee(me, not me and Framework.PhoneCharacter(src) or nil), data.action, data.job
    if action == 'list' then
        if TooSoon(src, 'servicesList', 150) then return failed end
        return directory(src, staff)
    end
    if action == 'mine' then
        return { tickets = MySQL.query.await([[
            SELECT id, job, customer, description, status, handler, UNIX_TIMESTAMP(created) AS created
            FROM sy_phone_service_tickets WHERE owner = ? ORDER BY id DESC LIMIT 100
        ]], { owner }) }
    end
    if not Config.Services[job] then return failed end
    local member = staff and staff.job == job
    local authorized = staff and member and staff.duty and staff.available
    if action == 'tickets' then
        if data.team and not authorized then return failed end
        local filter = data.team and 'job = ?' or 'job = ? AND owner = ?'
        local params = data.team and { job } or { job, owner }
        return { tickets = MySQL.query.await([[
            SELECT id, customer, description, status, handler, UNIX_TIMESTAMP(created) AS created
            FROM sy_phone_service_tickets WHERE ]] .. filter .. ' ORDER BY id DESC LIMIT 100', params) }
    end
    if action == 'reviews' then
        return { reviews = MySQL.query.await([[
            SELECT id, author, stars, body, owner = ? AS mine FROM sy_phone_service_reviews
            WHERE job = ? ORDER BY mine DESC, id DESC LIMIT 100
        ]], { owner, job }) }
    end
    local id = tonumber(data.id)
    if action == 'thread' then
        if not id then return failed end
        local ticket = MySQL.single.await([[
            SELECT id, customer, description, status, handler, x, y, messages, owner = ? AS mine,
            UNIX_TIMESTAMP(created) AS created FROM sy_phone_service_tickets WHERE id = ? AND job = ?
            AND (owner = ? OR ? = 1)
        ]], { owner, id, job, owner, authorized and 1 or 0 })
        if not ticket then return failed end
        ticket.messages = json.decode(ticket.messages)
        return { ticket = ticket }
    end

    if TooSoon(src, action == 'create' and 'servicesCreate' or 'servicesWrite', action == 'create' and 3000 or 300) then return { error = 'slow' } end
    if action == 'preferences' and not own then return failed end
    if action == 'preferences' and member and data.key == 'duty' and type(data.value) == 'boolean' then
        return Framework.SetDuty(src, data.value) and {ok=true} or failed
    end
    if action == 'preferences' and member and (data.key == 'available' or data.key == 'calls')
        and type(data.value) == 'boolean' then
        staff[data.key] = data.value
        return { ok = true }
    end
    if action == 'remove' and id then
        MySQL.update.await('DELETE FROM sy_phone_service_reviews WHERE job = ? AND id = ? AND owner = ?', {job, id, owner})
        return { ok = true }
    end
    local name = own and SySmartPhone.GetPlayerName(src) or (Framework.PhoneCharacter(src) or {}).name or ''
    local body = ToStrictString(data.body) or ''
    if #body > 2000 or PhoneTextBlocked('services', body) then return { error = 'invalid' } end
    if action == 'review' and not member then
        local stars = tonumber(data.stars)
        if not stars or stars % 1 ~= 0 or stars < 1 or stars > 5 then return failed end
        MySQL.update.await([[
            INSERT INTO sy_phone_service_reviews (job, owner, author, stars, body) VALUES (?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE stars = VALUES(stars), body = VALUES(body), author = VALUES(author)
        ]], { job, owner, name, stars, body })
        return { ok = true }
    end
    if action == 'create' and #body >= 5 then
        local phone = SySmartPhone.GetPhoneBySource(src)
        if not phone then return failed end
        local coords = data.location == true and GetEntityCoords(GetPlayerPed(src))
        local ticket = MySQL.insert.await([[
            INSERT INTO sy_phone_service_tickets (job, owner, customer, phone, description, messages, x, y)
            VALUES (?, ?, ?, ?, ?, '[]', NULLIF(?, ''), NULLIF(?, ''))
        ]], { job, owner, name, phone, body,
            coords and tostring(coords.x) or '', coords and tostring(coords.y) or '' })
        if not ticket then return failed end
        notifyTeam(job, src, body)
        return { id = ticket }
    end
    if not id or (action ~= 'close' and action ~= 'reply') then return failed end
    local ticket = MySQL.single.await('SELECT owner, phone FROM sy_phone_service_tickets WHERE id = ? AND job = ?', {id, job})
    if not ticket or (ticket.owner ~= owner and not authorized) then return failed end
    local agent = ticket.owner ~= owner
    if agent and not own then return failed end
    local changed
    if action == 'close' then
        changed = MySQL.update.await("UPDATE sy_phone_service_tickets SET status = 'closed' WHERE id = ? AND status <> 'closed'", { id })
        body = Locale.t('services.closed')
    elseif body ~= '' then
        changed = MySQL.update.await([[
            UPDATE sy_phone_service_tickets SET messages = JSON_ARRAY_APPEND(messages, '$',
                JSON_OBJECT('author', ?, 'body', ?, 'staff', ?, 'created', UNIX_TIMESTAMP())),
                handler = IF(?, ?, handler), status = IF(?, 'progress', status)
            WHERE id = ? AND status <> 'closed'
        ]], { name, body, agent and 1 or 0, agent, name, agent, id })
    end
    if not changed or changed < 1 then return failed end
    if agent then SendPhoneNotification(ticket.phone, Config.Services[job].name, body, 'services')
    else notifyTeam(job, src, body) end
    return { ok = true }
end)
