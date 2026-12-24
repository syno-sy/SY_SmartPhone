local cfg = Config.Jobby
local ready = false
local failed = { error = 'failed' }

MySQL.ready(function()
    MySQL.query.await([[CREATE TABLE IF NOT EXISTS sy_phone_job_notices (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, job VARCHAR(64) NOT NULL,
        author VARCHAR(120) NOT NULL, title VARCHAR(100) NOT NULL,
        body TEXT NOT NULL, created INT UNSIGNED NOT NULL, INDEX(job,id)
    ) CHARACTER SET utf8mb4]])
    ready = true
end)

local offline = {}

---@param src integer
AddEventHandler('SY_SmartPhone:sessionEnded', function(src)
    offline[src] = nil
end)

---@param grades table
---@param level number
---@param action string
---@return integer?
local function nextGrade(grades, level, action)
    local best
    for key in pairs(grades) do
        local n = tonumber(key)
        if
            n
            and (
                (action == 'hire' or action == 'promote' and n > level) and (not best or n < best)
                or (action == 'demote' and n < level and (not best or n > best))
            )
        then
            best = n
        end
    end
    return best
end

---@param src integer
---@param p SYCharacter
---@param data table
---@param grades table
---@return boolean
local function change(src, p, data, grades)
    local action = data.action
    if action == 'quit' then
        return cfg.AllowQuit and Framework.AssignJob(src, 'unemployed', 0, p.job)
    end
    if not p.boss then
        return false
    end
    local id = tonumber(data.target)
    local cached = offline[src]
    local row = cfg.AllowOfflineManagement and cached and cached[data.offline]
    local member
    if row and not id and row.job == p.job and row.actor == p.identifier then
        member = row
    elseif id and id > 0 and id % 1 == 0 and id ~= src then
        member = Framework.GetCharacter(id)
    else
        return false
    end
    if not member or member.boss or member.identifier == p.identifier then
        return false
    end
    if action == 'hire' then
        if not id or not cfg.AllowRecruit or member.job ~= 'unemployed' then
            return false
        end
    elseif
        not cfg.AllowManagement
        or member.job ~= p.job
        or member.grade >= p.grade
        or member.name ~= data.name
        or member.grade ~= data.grade
    then
        return false
    end
    local job, level = 'unemployed', 0
    if action ~= 'fire' then
        job = p.job
        local nextLevel = nextGrade(grades, member.grade, action)
        if not nextLevel then
            return false
        end
        level = nextLevel
        local rank = level and (grades[level] or grades[tostring(level)])
        if not level or not rank or rank.isboss or rank.name == 'boss' or level >= p.grade then
            return false
        end
    end
    if id then
        return Framework.AssignJob(id, job, level, member.job)
    end
    return Framework.AssignOffline(src, p, member, job, level)
end

local directory = Config.Framework == 'esx'
        and [[
    SELECT identifier AS owner, CONCAT_WS(' ',firstname,lastname) AS name, job_grade AS grade
    FROM users WHERE job = ?
]]
    or [[
    SELECT citizenid AS owner, CONCAT_WS(' ', JSON_UNQUOTE(JSON_EXTRACT(charinfo,'$.firstname')),
        JSON_UNQUOTE(JSON_EXTRACT(charinfo,'$.lastname'))) AS name,
        JSON_UNQUOTE(JSON_EXTRACT(job,'$.grade.level')) AS grade FROM players
    WHERE JSON_UNQUOTE(JSON_EXTRACT(job,'$.name')) = ?
]]

--- A borrowed phone shows its owner's portal read-only: `me` is the owner's server ID, nil while offline.
---@param src integer
---@param p SYCharacter
---@param grades table
---@param me integer?
---@return table
local function view(src, p, grades, me)
    local own = me == src
    local rows = MySQL.query.await(directory, { p.job })
    local out = {
        job = p.job,
        label = p.label,
        name = p.name,
        salary = p.salary,
        grade = p.grade,
        role = p.role,
        duty = p.duty,
        boss = own and p.boss,
        quit = own and cfg.AllowQuit,
        recruit = own and p.boss and cfg.AllowRecruit,
        manage = own and p.boss and cfg.AllowManagement,
        team = {},
        maxGrade = p.grade,
        notices = MySQL.query.await(
            [[SELECT id,author,title,body,created FROM sy_phone_job_notices
            WHERE job=? ORDER BY id DESC LIMIT 100]],
            { p.job }
        ),
    }
    for key in pairs(grades) do
        out.maxGrade = math.max(out.maxGrade, tonumber(key) or 0)
    end
    if own and p.boss and cfg.AllowVault and SySmartPhone.BillingReady() then
        SySmartPhone.ReadJobVault(p.job, out)
        out.bank = Framework.GetBankBalance(src)
    end
    local seen, handles = {}, {}
    for _, value in ipairs(GetPlayers()) do
        local id = tonumber(value)
        local member = id and Framework.GetCharacter(id)
        if id and member then
            seen[member.identifier] = true
            if member.job == p.job then
                out.team[#out.team + 1] = {
                    id = id,
                    name = member.name,
                    role = member.role,
                    grade = member.grade,
                    duty = member.duty,
                    boss = member.boss,
                    self = id == me,
                    phone = p.boss and id ~= me and SySmartPhone.GetPhoneBySource(id) or nil,
                }
            end
        end
    end
    for _, row in ipairs(rows) do
        if not seen[row.owner] then
            local level = tonumber(row.grade) or 0
            local rank = grades[level] or grades[tostring(level)] or {}
            local member = {
                name = ToCleanString(row.name) or p.label,
                grade = level,
                role = rank.label or rank.name or p.label,
                boss = rank.isboss == true or rank.name == 'boss',
            }
            if out.manage and cfg.AllowOfflineManagement and not member.boss and level < p.grade then
                local key = tostring(joaat(row.owner .. ':' .. p.job))
                handles[key] = {
                    owner = row.owner,
                    identifier = row.owner,
                    actor = p.identifier,
                    job = p.job,
                    name = member.name,
                    grade = level,
                }
                member.offline = key
            end
            out.team[#out.team + 1] = member
        end
    end
    local current = me and Framework.GetCharacter(me)
    if me and (not current or current.identifier ~= p.identifier or current.job ~= p.job or current.boss ~= p.boss) then
        return failed
    end
    offline[src] = handles
    return out
end

---@param src integer
---@param data table
---@return table
lib.callback.register('SY_SmartPhone:server:jobby:request', function(src, data)
    if not ready or type(data) ~= 'table' or type(data.action) ~= 'string' then
        return failed
    end
    local p, me = Framework.PhoneCharacter(src)
    if not p or p.job == 'unemployed' or cfg.DisabledJobs[p.job] then
        return { unemployed = true }
    end
    local job = Framework.GetJobs()[p.job]
    if not job then
        return failed
    end
    local action = data.action
    if action == 'view' then
        if TooSoon(src, 'jobbyView', 100) then
            return failed
        end
        return view(src, p, job.grades or {}, me)
    end
    if me ~= src or data.job ~= p.job or TooSoon(src, 'jobbyWrite', 500) then
        return failed
    end
    if action == 'post' or action == 'delete' or action == 'alert' then
        if not p.boss then
            return failed
        end
        if action == 'delete' then
            local id = tonumber(data.id)
            if
                not id or MySQL.update.await('DELETE FROM sy_phone_job_notices WHERE job=? AND id=?', { p.job, id }) ~= 1
            then
                return failed
            end
        elseif action == 'post' then
            local title, body = ToStrictString(data.title, 100), ToStrictString(data.body, 1500)
            if not title or not body or PhoneTextBlocked('jobby', title .. ' ' .. body) then
                return failed
            end
            MySQL.insert.await(
                'INSERT INTO sy_phone_job_notices (job,author,title,body,created) VALUES (?,?,?,?,UNIX_TIMESTAMP())',
                { p.job, p.name, title, body }
            )
        else
            if TooSoon(src, 'jobbyAlert', 5000) then
                return failed
            end
            for _, value in ipairs(GetPlayers()) do
                local id = tonumber(value)
                local member = id and id ~= src and Framework.GetCharacter(id)
                if id and member and member.job == p.job then
                    local phone = SySmartPhone.GetPhoneBySource(id)
                    if phone then
                        SendPhoneNotification(
                            phone,
                            p.label,
                            p.name .. ' · ' .. Locale.t('jobby.alertText'),
                            'jobby'
                        )
                    end
                end
            end
        end
    elseif not change(src, p, data, job.grades or {}) then
        return failed
    end
    for _, value in ipairs(GetPlayers()) do
        local id = tonumber(value)
        local employee = id and Framework.GetCharacter(id)
        if id and id ~= src and employee and (employee.job == p.job or id == data.target) then
            TriggerClientEvent('SY_SmartPhone:client:jobChanged', id)
        end
    end
    return { ok = true }
end)
