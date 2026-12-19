local options = Config.Events
local ready = false

MySQL.ready(function()
    MySQL.query.await([[
        CREATE TABLE IF NOT EXISTS sy_phone_events (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            title VARCHAR(120) NOT NULL,
            starts BIGINT NOT NULL,
            reminded BOOLEAN NOT NULL DEFAULT FALSE,
            INDEX (starts)
        )
    ]])
    EnsureColumns('sy_phone_events', {
        owner = 'VARCHAR(64)', host = 'VARCHAR(100)', details = 'TEXT', cover = 'TEXT',
        place = 'VARCHAR(120)', x = 'DOUBLE', y = 'DOUBLE'
    })
    MySQL.query.await([[
        CREATE TABLE IF NOT EXISTS sy_phone_event_guests (
            event_id INT UNSIGNED NOT NULL, phone VARCHAR(64) NOT NULL, guest VARCHAR(100) NOT NULL,
            PRIMARY KEY (event_id, phone),
            FOREIGN KEY (event_id) REFERENCES sy_phone_events(id) ON DELETE CASCADE
        )
    ]])
    ready = true
end)

---@param src integer
---@param data table
---@return table
lib.callback.register('SY_SmartPhone:events', function(src, data)
    local errorResult = { error = true }
    if not ready or type(data) ~= 'table' then return errorResult end
    local throttle = data.title ~= nil and 'eventSave' or data.action == 'rsvp' and 'eventRsvp' or 'eventList'
    if TooSoon(src, throttle, 100) then return errorResult end
    local phone = GetOwnPhoneKey(src)
    if not phone then return { error = true, reason = 'events.noPhone' } end
    local name = ToStrictString(Framework.GetPlayerName(src, GetPlayerName(src)), 100) or '—'
    local allowed = not options.OnlyAdminCreateEvent or IsPlayerAceAllowed(src, 'sy_phone.events.create')
    local id = tonumber(data.id)
    local now = os.time()
    if data.action == 'delete' and id then
        if MySQL.update.await('DELETE FROM sy_phone_events WHERE id = ? AND owner = ?', {id, phone}) ~= 1 then return errorResult end
    elseif data.action == 'rsvp' and id then
        if data.going == true then
            MySQL.insert.await([[
                INSERT IGNORE INTO sy_phone_event_guests (event_id, phone, guest)
                SELECT id, ?, ? FROM sy_phone_events WHERE id = ? AND starts > ? AND (owner IS NULL OR owner <> ?)
            ]], {phone, name, id, now, phone})
        else
            MySQL.update.await('DELETE FROM sy_phone_event_guests WHERE event_id = ? AND phone = ?', {id, phone})
        end
    elseif data.title ~= nil then
        local title = ToStrictString(data.title)
        local starts = tonumber(data.starts)
        local details = ToStrictString(data.details) or ''
        local place = ToStrictString(data.place) or ''
        local cover = ToStrictString(data.cover) or ''
        local x, y = tonumber(data.x) or 0, tonumber(data.y) or 0
        if not allowed then return { error = true, reason = 'events.noPermission' } end
        if not starts or starts % 1 ~= 0 or starts <= now or starts > now + 31536000 then
            return { error = true, reason = 'events.invalidDate' }
        end
        if not title or #title > 480 or (utf8.len(title) or 121) > 120 or #details > 2000 then
            return { error = true, reason = 'events.invalidText' }
        end
        if (utf8.len(place) or 121) > 120 or math.abs(x) > 10000 or math.abs(y) > 10000 then
            return { error = true, reason = 'events.invalidPlace' }
        end
        if #cover > 2048 or (cover ~= '' and not cover:match('^https://%S+$')
            and not cover:match('^%./img/backgrounds/[%w_-]+%.%w+$')) then
            return { error = true, reason = 'events.invalidCover' }
        end
        if PhoneTextBlocked('events', title .. ' ' .. details .. ' ' .. place) then
            return { error = true, reason = 'events.blockedText' }
        end
        if id then
            MySQL.update.await([[
                UPDATE sy_phone_events SET reminded = IF(starts = ?, reminded, 0), title = ?, starts = ?,
                details = ?, cover = ?, place = ?, x = ?, y = ? WHERE id = ? AND owner = ?
            ]], {starts, title, starts, details, cover, place, x, y, id, phone})
        else
            if TooSoon(src, 'eventCreate', 10000) then return { error = true, reason = 'events.cooldown' } end
            id = MySQL.insert.await([[
                INSERT INTO sy_phone_events (title, starts, owner, host, details, cover, place, x, y)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ]], {title, starts, phone, name, details, cover, place, x, y})
        end
    end
    local rows = MySQL.query.await([[
        SELECT e.id, e.owner, e.title, e.starts, e.details, e.cover, e.host, e.place, e.x, e.y,
            IF(e.owner = ?, 1, 0) AS mine,
            (SELECT COUNT(*) FROM sy_phone_event_guests g WHERE g.event_id=e.id) AS guests,
            EXISTS(SELECT 1 FROM sy_phone_event_guests g WHERE g.event_id=e.id AND g.phone=?) AS attending
        FROM sy_phone_events e WHERE e.starts >= ? OR e.owner = ?
        ORDER BY (e.id = ?) DESC, e.starts < ?, e.starts LIMIT 200
    ]], {phone, phone, now, phone, data.title and id or 0, now})
    if data.title ~= nil and (not id or not rows[1] or tonumber(rows[1].id) ~= id or tonumber(rows[1].mine) ~= 1) then
        return errorResult
    end
    local names = {}
    if data.action == 'guests' and id then
        names = MySQL.query.await('SELECT guest, phone FROM sy_phone_event_guests WHERE event_id = ? ORDER BY guest LIMIT 200', {id})
    end
    -- Hosts and guests show their phone profile; their numbers stay on the server.
    local numbers = {}
    for _, row in ipairs(rows) do numbers[#numbers + 1] = row.owner end
    for _, row in ipairs(names) do numbers[#numbers + 1] = row.phone end
    local profiles = GetPhoneProfiles(numbers)
    for _, row in ipairs(rows) do
        local profile = profiles[ToPhoneKey(row.owner)]
        row.owner = nil
        if profile then row.host, row.avatar = profile.name or row.host, profile.avatar end
    end
    for _, row in ipairs(names) do
        local profile = profiles[ToPhoneKey(row.phone)]
        row.phone = nil
        if profile then row.guest, row.avatar = profile.name or row.guest, profile.avatar end
    end
    return {allowed = allowed, rows = rows, names = names}
end)

CreateThread(function()
    local nextCleanup, nextReminder = 0, 0
    while true do
        Wait(15000)
        local now = os.time()
        if ready and options.AutoDeletePastEventsMinutes > 0 and now >= nextCleanup then
            nextCleanup = now + math.max(1, options.AutoDeleteCheckIntervalMinutes) * 60
            MySQL.update.await('DELETE FROM sy_phone_events WHERE starts < ?', { now - options.AutoDeletePastEventsMinutes * 60 })
        end
        if ready and options.EnableReminders and now >= nextReminder then
            nextReminder = now + math.max(1, options.ReminderCheckIntervalMinutes) * 60
            local rows = MySQL.query.await('SELECT id, title FROM sy_phone_events WHERE reminded = 0 AND starts BETWEEN ? AND ?', { now, now + options.ReminderMinutesBefore * 60 })
            for _, event in ipairs(rows) do
                if MySQL.update.await('UPDATE sy_phone_events SET reminded = 1 WHERE id = ? AND reminded = 0', { event.id }) == 1 then
                    TriggerClientEvent('SY_SmartPhone:eventReminder', -1, event.title)
                end
            end
        end
    end
end)
