local ready = false

MySQL.ready(function()
    MySQL.query.await([[
        CREATE TABLE IF NOT EXISTS sy_smartphone_mail (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            sender INT NOT NULL, recipient INT NOT NULL,
            from_email VARCHAR(50) NOT NULL, to_email VARCHAR(50) NOT NULL,
            subject VARCHAR(160) NOT NULL, body TEXT NOT NULL, files TEXT NOT NULL,
            thread_id INT UNSIGNED DEFAULT NULL,
            sent_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            seen TINYINT NOT NULL DEFAULT 0,
            sender_deleted TINYINT NOT NULL DEFAULT 0,
            recipient_deleted TINYINT NOT NULL DEFAULT 0,
            INDEX inbox (recipient, recipient_deleted, id),
            INDEX sent (sender, sender_deleted, id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    ]])
    ready = true
end)

--- Register a Mail request that requires an account with an email address.
---@param action string
---@param handler fun(source: integer, account: SYPhoneRow, data: table): table
local function callback(action, handler)
    ---@param source integer
    ---@param data table
    ---@return table
    lib.callback.register('sy_smartphone:mail:' .. action, function(source, data)
        if not ready or type(data) ~= 'table' then return { error = 'failed' } end
        local owner = SySmartPhone.GetPlayerIdentifier(source)
        local me = owner and SySmartPhone.AccountByOwner(owner)
        if not me or not ToCleanString(me.email) then return { error = 'account' } end
        return handler(source, me, data)
    end)
end

local visible = '((recipient = ? AND recipient_deleted = 0) OR (sender = ? AND sender_deleted = 0))'

---@param me SYPhoneRow
---@param data table
---@return table
callback('list', function(_, me, data)
    local params = { me.id }
    local filter
    if data.thread then
        filter = visible .. ' AND COALESCE(thread_id, id) = ?'
        params = { me.id, me.id, me.id, tonumber(data.thread) or 0 }
    else
        filter = data.sent == true and 'sender = ? AND sender_deleted = 0' or 'recipient = ? AND recipient_deleted = 0'
        params[2] = me.id
        local term = ToStrictString(data.query)
        if term then
            if #term > 512 then return { error = 'invalid' } end
            filter = filter .. " AND LOCATE(LOWER(?), LOWER(CONCAT_WS(' ', from_email, to_email, subject, body, REPLACE(from_email,'.',' '), REPLACE(to_email,'.',' ')))) > 0"
            params[3] = term
        end
    end
    params[#params + 1] = tonumber(data.before) or 4294967296
    local rows = MySQL.query.await([[
        SELECT id, from_email AS sender, to_email AS recipient, subject, body, files,
            COALESCE(thread_id,id) AS thread, UNIX_TIMESTAMP(sent_at) AS stamp,
            seen, sender = ? AS outgoing
        FROM sy_smartphone_mail WHERE ]] .. filter .. [[ AND id < ? ORDER BY id DESC LIMIT 51
    ]], params)
    local more = #rows > 50
    if more then table.remove(rows) end
    for _, row in ipairs(rows) do
        row.files = json.decode(row.files)
        row.outgoing = ToBoolean(row.outgoing)
        row.seen = ToBoolean(row.seen)
    end
    local unread = MySQL.scalar.await('SELECT COUNT(*) FROM sy_smartphone_mail WHERE recipient = ? AND recipient_deleted = 0 AND seen = 0', { me.id })
    return { ok = true, email = me.email, items = rows, more = more, unread = unread }
end)

---@param source integer
---@param data table
---@return table
callback('lookup', function(source, _, data)
    local number = ToPhoneKey(data.number)
    if not number or not number:match('^%d+$') or TooSoon(source, 'mailLookup', 250) then
        return { error = 'noEmail' }
    end
    local email = MySQL.scalar.await([[
        SELECT email FROM sy_smartphone_data WHERE REGEXP_REPLACE(phone_number, '[^0-9]', '') = ? LIMIT 1
    ]], { number })
    return email and { ok = true, email = email } or { error = 'noEmail' }
end)

---@param source integer
---@param me SYPhoneRow
---@param data table
---@return table
callback('send', function(source, me, data)
    local sender = me.email
    if not sender then return { error = 'account' } end
    if TooSoon(source, 'mailSend', 900) then return { error = 'slow' } end
    local subject = ToStrictString(data.subject) or ''
    local body = ToStrictString(data.body) or ''
    local files, addresses = data.files, data.recipients
    if type(files) ~= 'table' or #files > 5 or type(addresses) ~= 'table' or #addresses < 1
        or #addresses > 10 or #subject > 160 or #body > 8000 or (body == '' and subject == '' and #files == 0)
        or PhoneTextBlocked('mail', subject .. ' ' .. body) then return { error = 'invalid' } end

    local attachments = {}
    for _, file in ipairs(files) do
        if type(file) ~= 'table' or not IsCaptureUrl(file.src)
            or (file.type ~= 'image' and file.type ~= 'video') then return { error = 'media' } end
        attachments[#attachments + 1] = { type = file.type, src = file.src }
    end
    local parent
    if data.reply then
        parent = MySQL.single.await('SELECT id, thread_id, sender, recipient FROM sy_smartphone_mail WHERE id = ? AND ' .. visible,
            { tonumber(data.reply) or 0, me.id, me.id })
        if not parent or #addresses ~= 1 then return { error = 'invalid' } end
    end

    local sent, failed, used = 0, {}, {}
    for _, address in ipairs(addresses) do
        local email = ToStrictString(address)
        local target = email and #email <= 50 and SySmartPhone.AccountByEmail(email)
        if not target or target.id == me.id or (parent and target.id ~= parent.sender and target.id ~= parent.recipient) then
            failed[#failed + 1] = email or ''
        elseif not used[target.id] then
            used[target.id] = true
            local id = MySQL.insert.await([[
                INSERT INTO sy_smartphone_mail (sender, recipient, from_email, to_email, subject, body, files, thread_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, NULLIF(?, 0))
            ]], { me.id, target.id, sender, target.email, subject, body, json.encode(attachments),
                parent and (parent.thread_id or parent.id) or 0 })
            if id then
                sent = sent + 1
                SendPhoneNotification(target.phone_number, sender, subject ~= '' and subject or sender, 'mail')
            else
                failed[#failed + 1] = email
            end
        end
    end
    if sent == 0 then return { error = 'recipient' } end
    return { ok = true, failed = failed }
end)

---@param me SYPhoneRow
---@param data table
---@return table
callback('read', function(_, me, data)
    MySQL.update.await([[
        UPDATE sy_smartphone_mail SET seen = 1 WHERE recipient = ? AND recipient_deleted = 0
        AND COALESCE(thread_id,id) = ?
    ]], { me.id, tonumber(data.thread) or 0 })
    return { ok = true }
end)

---@param me SYPhoneRow
---@param data table
---@return table
callback('delete', function(_, me, data)
    if type(data.ids) ~= 'table' or #data.ids < 1 or #data.ids > 100 then return { error = 'invalid' } end
    local params = { me.id, me.id, me.id, me.id }
    for _, id in ipairs(data.ids) do params[#params + 1] = tonumber(id) or 0 end
    local marks = string.rep('?', #data.ids, ',')
    MySQL.update.await([[
        UPDATE sy_smartphone_mail SET sender_deleted = IF(sender = ?, 1, sender_deleted),
        recipient_deleted = IF(recipient = ?, 1, recipient_deleted)
        WHERE ]] .. visible .. ' AND id IN (' .. marks .. ')', params)
    return { ok = true }
end)
