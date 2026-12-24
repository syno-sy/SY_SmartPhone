local cfg = Config.Billing
local ready = false
local busy = {}
local day = 86400
---@param n any
---@param max number
---@return boolean?
local function integer(n, max)
    return type(n) == 'number' and math.tointeger(n) and n >= 1 and n <= max
end

MySQL.ready(function()
    MySQL.query.await([[
        CREATE TABLE IF NOT EXISTS sy_phone_bills (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            owner VARCHAR(100) NOT NULL,
            issuer VARCHAR(70) NOT NULL,
            reason VARCHAR(160) NOT NULL,
            amount INT UNSIGNED NOT NULL,
            tax TINYINT NOT NULL DEFAULT 0,
            deadline INT UNSIGNED NOT NULL,
            paid INT UNSIGNED DEFAULT NULL,
            INDEX (owner, paid)
        ) DEFAULT CHARSET=utf8mb4
    ]])
    EnsureColumns('sy_phone_bills', {
        business = 'VARCHAR(64) NULL, ADD INDEX (business, paid)',
        creator = 'VARCHAR(100) NULL, ADD INDEX (creator, paid)',
        employee = 'VARCHAR(100)', customer = 'VARCHAR(100)',
        issued = 'INT UNSIGNED NOT NULL DEFAULT 0',
        overdue = 'TINYINT NOT NULL DEFAULT 0',
        vat = 'INT UNSIGNED NOT NULL DEFAULT 0',
        commission = 'INT UNSIGNED NOT NULL DEFAULT 0',
        cycle_key = 'VARCHAR(190) UNIQUE',
    })
    MySQL.query.await([[CREATE TABLE IF NOT EXISTS sy_phone_bill_access (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, scope VARCHAR(80), owner VARCHAR(100), display_name VARCHAR(100),
        UNIQUE(scope, owner)
    ) DEFAULT CHARSET=utf8mb4]])
    MySQL.query.await([[CREATE TABLE IF NOT EXISTS sy_phone_bill_movements (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, wallet VARCHAR(120), amount BIGINT,
        actor VARCHAR(100), kind VARCHAR(24), created INT UNSIGNED, INDEX(wallet)
    ) DEFAULT CHARSET=utf8mb4]])
    MySQL.query.await([[CREATE TABLE IF NOT EXISTS sy_phone_bill_schedules (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, kind VARCHAR(24) NOT NULL,
        reason VARCHAR(140), amount INT UNSIGNED, minutes INT UNSIGNED,
        next_run INT UNSIGNED, system_key VARCHAR(24) UNIQUE
    ) DEFAULT CHARSET=utf8mb4]])
    ready = true
end)

---@param identifier string
---@param issuer string
---@param reason string
---@param amount number
---@param deadline? integer
---@param tax? boolean
---@return integer?
exports('IssueBill', function(identifier, issuer, reason, amount, deadline, tax)
    local issuer = ToStrictString(issuer, 70)
    local reason = ToStrictString(reason, 160)
    deadline = deadline or os.time() + cfg.OverdueDate * day
    if not ready or not ToStrictString(identifier, 100) or #identifier > 100 or not issuer or not reason
        or not integer(amount, 100000000) or not integer(deadline, 4294967295) then return end
    return MySQL.insert.await([[
        INSERT INTO sy_phone_bills (owner, issuer, reason, amount, issued, deadline, tax)
        VALUES (?, ?, ?, ?, UNIX_TIMESTAMP(), ?, ?)
    ]], { identifier, issuer, reason, amount, deadline, tax == true and 1 or 0 })
end)

-- Derive the surcharge from the immutable principal. Freeze it and VAT on settlement.
---@param row table
---@param now integer
local function price(row, now)
    local late = row.paid and row.overdue == 1 or not row.paid and row.deadline <= now
    row.amount = row.amount * (late and 2 or 1)
    if not row.paid then row.vat = math.floor(row.amount * cfg.TaxRate + 0.5) end
    row.overdue = late and 1 or 0
end

---@param owner string
---@return table[]
local function list(owner)
    local rows = MySQL.query.await([[
        SELECT id, issuer, reason, amount, issued, deadline, tax, paid, overdue, vat
        FROM sy_phone_bills WHERE owner = ? AND issued <= UNIX_TIMESTAMP()
        ORDER BY paid IS NOT NULL, paid DESC, deadline ASC, id DESC
    ]], { owner })
    local now = os.time()
    for _, row in ipairs(rows) do price(row, now) end
    return rows
end

---@param src integer Server player ID.
---@return SYBillingAccess?
local function access(src)
    -- A borrowed phone holds its owner's personal bills and bank, but never their company or admin billing.
    local p, me = Framework.PhoneCharacter(src)
    if not p then return end
    local own = me == src
    local boss = own and p.boss
    local rights = MySQL.query.await('SELECT scope FROM sy_phone_bill_access WHERE owner = ?', { p.identifier })
    local a = { player = p, owner = p.identifier, job = p.job, label = p.label,
        boss = boss, company = boss, admin = own and Framework.IsAdmin(src, 'sy_phone.billing.admin') }
    for _, right in ipairs(rights) do
        if right.scope == 'individual' then a.individual = true end
        if own and right.scope == 'job:' .. p.job and p.job ~= 'unemployed' then a.company = true end
    end
    return a
end

-- Recheck the character and job after asynchronous database work.
--- Recheck the character and job after asynchronous billing work.
---@param src integer Server player ID.
---@param a SYBillingAccess
---@return SYCharacter?
local function currentPlayer(src, a)
    local player = Framework.PhoneCharacter(src)
    if not player or player.identifier ~= a.owner then return end
    if player.job ~= a.job or (a.boss and not player.boss) then return end
    return player
end

---@param key string
---@param fn function
---@param ... any
---@return any
local function locked(key, fn, ...)
    if busy[key] then return end
    busy[key] = true
    local ok, result = pcall(fn, ...)
    busy[key] = nil
    if not ok then print('[Bills] ' .. tostring(result)) return end
    return result
end

-- A paid invoice is itself the credit entry. Withdrawals never edit that entry.
---@param id string
---@param company boolean
---@return number
local function balance(id, company)
    local sql = company and [[SELECT SUM(amount * (1 + overdue) - commission)
        FROM sy_phone_bills WHERE business = ? AND paid IS NOT NULL]]
        or [[SELECT SUM(commission) FROM sy_phone_bills WHERE creator = ? AND paid IS NOT NULL]]
    local credit = tonumber(MySQL.scalar.await(sql, { id })) or 0
    local movement = MySQL.scalar.await('SELECT SUM(amount) FROM sy_phone_bill_movements WHERE wallet = ?',
        { (company and 'job:' or 'staff:') .. id })
    return credit + (tonumber(movement) or 0)
end

-- While the society resource is stopped, money stays in the ledger until the next sweep.
---@return boolean
local function useSociety()
    return Config.Jobby.VaultProvider == 'society' and Framework.SocietyAvailable()
end

--- Move what the ledger holds for a job (paid invoices, older funds) into its society account.
---@param job string
local function sweep(job)
    local amount = math.floor(balance(job, true))
    if amount < 1 then return end
    local entry = MySQL.insert.await([[INSERT INTO sy_phone_bill_movements (wallet, amount, actor, kind, created)
        VALUES (?, ?, ?, 'society', UNIX_TIMESTAMP())]], { 'job:' .. job, -amount, job })
    if not entry then return end
    local sent, credited = pcall(Framework.CreditSociety, job, amount)
    if not (sent and credited) then
        MySQL.update.await('DELETE FROM sy_phone_bill_movements WHERE id = ?', { entry })
    end
end

---@param job string
---@param amount integer Signed change.
---@param actor string
---@param kind string
local function logSociety(job, amount, actor, kind)
    pcall(MySQL.insert.await, [[INSERT INTO sy_phone_bill_movements (wallet, amount, actor, kind, created)
        VALUES (?, ?, ?, ?, UNIX_TIMESTAMP())]], { 'society:' .. job, amount, actor, kind })
end

---@param src integer
---@param a SYBillingAccess
---@param kind string
---@param amount integer
---@return boolean?
local function societyTransfer(src,a,kind,amount)
    if not a.job or not integer(amount,2000000000) then return end
    local job = a.job
    local funds = Framework.SocietyBalance(job)
    if not funds or not currentPlayer(src,a) then return end
    if kind == 'deposit' then
        if (Framework.PhoneBankBalance(src) or 0) < amount or not Framework.PhoneRemoveBank(src,amount,'Job deposit') then return end
        local ok,credited = pcall(Framework.ChangeSociety,job,amount)
        if ok and credited then logSociety(job,amount,a.player.name,kind) return true end
        if not Framework.RefundBank(src,a.owner,amount,'Job deposit reversal') then
            print('[Job] Deposit reversal failed for '..job..' amount '..amount)
        end
    elseif kind == 'withdraw' and amount <= funds and Framework.ChangeSociety(job,-amount) then
        local ok,credited = pcall(Framework.RefundBank,src,a.owner,amount,'Job withdrawal')
        if ok and credited then logSociety(job,-amount,a.player.name,kind) return true end
        if not Framework.ChangeSociety(job,amount) then
            print('[Job] Withdrawal reversal failed for '..job..' amount '..amount)
        end
    end
end

---@param src integer Server player ID.
---@param a SYBillingAccess
---@param kind string
---@param amount? integer
---@return boolean?
local function transfer(src, a, kind, amount)
    local personal = kind == 'claim'
    local id = personal and a.owner or a.job
    local available = balance(id, not personal)
    if personal then amount = available end
    if not amount or not integer(amount, 2000000000) or (kind ~= 'deposit' and amount > available) then return end
    if kind == 'society' and not Framework.SocietyAvailable() then return end
    local p = currentPlayer(src, a)
    if not p then return end
    local delta = kind == 'deposit' and amount or -amount
    if delta > 0 then
        if (Framework.PhoneBankBalance(src) or 0) < amount then return end
        if not Framework.PhoneRemoveBank(src, amount, 'Vault deposit') then return end
    end
    local ok, entry = pcall(MySQL.insert.await, [[INSERT INTO sy_phone_bill_movements
        (wallet, amount, actor, kind, created) VALUES (?, ?, ?, ?, UNIX_TIMESTAMP())]],
        { (personal and 'staff:' or 'job:') .. id, delta, p.name, kind })
    if not ok or not entry then
        if delta > 0 then Framework.RefundBank(src, a.owner, amount, 'Deposit reversal') end
        return
    end
    if delta < 0 then
        local recipient = currentPlayer(src, a)
        local sent, result
        if recipient and kind == 'society' then
            sent, result = pcall(Framework.CreditSociety, id, amount)
        elseif recipient then
            sent, result = pcall(Framework.RefundBank, src, a.owner, amount, 'Billing payout')
        end
        if not sent or not result then
            MySQL.update.await('DELETE FROM sy_phone_bill_movements WHERE id = ?', { entry })
            return
        end
    end
    return true
end

--- Recalculate the total before charging a personal account or job vault.
---@param src integer Server player ID.
---@param a SYBillingAccess
---@param data table
---@param owner string
---@return table?
local function settle(src, a, data, owner)
    local ids = data.ids
    if type(ids) ~= 'table' or #ids == 0 or #ids > 1000 then return end
    local params = { owner }
    for i = 1, #ids do
        if not integer(ids[i], 4294967295) then return end
        params[i+1] = ids[i]
    end
    local rows = MySQL.query.await([[SELECT id, amount, deadline, creator, business FROM sy_phone_bills
        WHERE owner = ? AND paid IS NULL AND issued <= UNIX_TIMESTAMP() AND id IN (]]
        .. string.rep('?,', #ids - 1) .. '?)', params)
    if #rows ~= #ids then return end
    local total, updates, now = 0, {}, os.time()
    local split = cfg.CommissionSystem
    local society = useSociety()
    local businesses = {}
    for _, row in ipairs(rows) do
        price(row, now)
        total = total + row.amount + row.vat
        local rate = 0
        if row.creator then
            if not row.business then rate = 100
            elseif split.enabled then rate = split.jobs[row.business] or 0 end
        end
        local share = math.floor(row.amount * math.min(100, math.max(rate, 0)) / 100)
        if society and row.business then businesses[row.business] = true end
        updates[#updates + 1] = {
            query = 'UPDATE sy_phone_bills SET paid=?, overdue=?, vat=?, commission=? WHERE id=? AND paid IS NULL',
            values = { now, row.overdue, row.vat, share, row.id }
        }
    end
    if total ~= data.total or total > 2000000000 then return end
    local vault = owner ~= a.owner
    local p = a.player
    if vault then
        local funds = society and Framework.SocietyBalance(a.job) or not society and balance(a.job, true) or 0
        if funds < total then return { ok=false, error='funds' } end
        updates[#updates+1] = {
            query = "INSERT INTO sy_phone_bill_movements (wallet, amount, actor, kind, created) VALUES (?, ?, ?, 'tax', ?)",
            values = { society and 'society:' .. a.job or owner, -total, p.name, now }
        }
    end
    local p = currentPlayer(src, a)
    if not p then return end
    if not vault then
        if (Framework.PhoneBankBalance(src) or 0) < total then return { ok=false, error='funds' } end
        if not Framework.PhoneRemoveBank(src, total, 'Phone bills') then return end
    elseif society and not Framework.ChangeSociety(a.job, -total) then
        return
    end
    local ok, saved = pcall(MySQL.transaction.await, updates)
    if not ok or not saved then
        if not vault then Framework.RefundBank(src, a.owner, total, 'Phone bills reversal')
        elseif society and not Framework.ChangeSociety(a.job, total) then
            print('[Bills] Tax reversal failed for ' .. a.job .. ' amount ' .. total)
        end
        return
    end
    for job in pairs(businesses) do locked('job:' .. job, sweep, job) end
    return { ok=true }
end

--- Validate invoice lines and schedule the installments in one transaction.
---@param a SYBillingAccess
---@param d table
---@param company boolean
---@return boolean?
local function issue(a, d, company)
    local parts, interval = d.parts, d.interval
    if not integer(parts, cfg.MaxInstallments) or not integer(interval, cfg.MaxInstallmentIntervalDays)
        or not integer(d.discount, 99) and d.discount ~= 0
        or type(d.lines) ~= 'table' or #d.lines < 1 or #d.lines > 10 then return end
    local recipient = integer(d.target, 65535) and Framework.GetCharacter(d.target)
    if not recipient or recipient.identifier == a.owner or recipient.name ~= d.recipient then return end
    local subtotal, reasons = 0, {}
    for _, line in ipairs(d.lines) do
        local reason = ToStrictString(line.reason, 90)
        if not reason or not integer(line.amount, 10000000) then return end
        subtotal = subtotal + line.amount
        reasons[#reasons+1] = reason
    end
    local total = math.floor(subtotal * (100-d.discount) / 100 + 0.5)
    if total < parts then return end
    local now, statements = os.time(), {}
    for i=1,parts do
        local release = now + (i-1)*interval*day
        local amount = math.floor(total / parts) + (i <= total % parts and 1 or 0)
        local reason = table.concat(reasons, ', ')
        if #reason > 140 then reason = reason:sub(1,utf8.offset(reason,0,138)-1) .. '...' end
        if parts > 1 then reason = reason .. (' (%d/%d)'):format(i, parts) end
        statements[i] = {
            query = [[INSERT INTO sy_phone_bills
                (owner,issuer,reason,amount,issued,deadline,business,creator,employee,customer)
                VALUES (?,?,?,?,?,?,NULLIF(?,''),?,?,?)]],
            values = { recipient.identifier, company and a.label or a.player.name, reason,
                amount, release, release + cfg.OverdueDate*day, company and a.job or '',
                a.owner, a.player.name, recipient.name }
        }
    end
    return MySQL.transaction.await(statements)
end

--- Read the shared business ledger after checking boss access.
---@param job string
---@param out table
function SySmartPhone.ReadJobVault(job, out)
    local society = useSociety()
    if society then locked('job:' .. job, sweep, job) end
    out.balance = society and Framework.SocietyBalance(job) or not society and balance(job, true) or 0
    out.activity = MySQL.query.await([[SELECT actor, amount, kind, created FROM sy_phone_bill_movements
        WHERE wallet=? ORDER BY id DESC LIMIT 100]], { (society and 'society:' or 'job:') .. job })
end

---@param a SYBillingAccess
---@param mode string
---@return table
local function dashboard(a, mode)
    local company = mode == 'company'
    local out = { ok=true, people={}, title=company and a.label or a.player.name }
    local granted = {}
    if mode == 'admin' or company and a.boss then
        out.access = MySQL.query.await('SELECT id, owner, display_name AS name FROM sy_phone_bill_access WHERE scope=?',
            { company and 'job:' .. a.job or 'individual' })
        for _, grant in ipairs(out.access) do
            granted[grant.owner] = true
            grant.owner = nil
        end
    end
    for _, id in ipairs(GetPlayers()) do
        local src = tonumber(id)
        local p = src and Framework.GetCharacter(src)
        if p and p.identifier ~= a.owner then
            out.people[#out.people+1] = {
                id=src, name=p.name, employee=p.job == a.job,
                authorized=granted[p.identifier]
            }
        end
    end
    if mode == 'admin' then
        out.stateRevenue = tonumber(MySQL.scalar.await([[
            SELECT SUM(vat + IF(tax=1,amount*(1+overdue),0))
            FROM sy_phone_bills WHERE paid IS NOT NULL
        ]])) or 0
        out.templates = MySQL.query.await('SELECT * FROM sy_phone_bill_schedules WHERE system_key IS NULL')
        return out
    end
    local condition = company and 'business=?' or 'business IS NULL AND creator=?'
    out.invoices = MySQL.query.await([[SELECT id, issuer, reason, amount, issued, deadline, paid, creator,
        overdue, vat, commission, employee, customer FROM sy_phone_bills WHERE ]] .. condition ..
        ' ORDER BY id DESC', { company and a.job or a.owner })
    for _, bill in ipairs(out.invoices) do
        price(bill, os.time())
        bill.canCancel = not bill.paid and (a.boss or bill.creator == a.owner)
        bill.creator = nil
    end
    if company and a.boss then
        SySmartPhone.ReadJobVault(a.job, out)
        out.taxes = list('job:' .. a.job)
        out.society = Framework.SocietyAvailable() and not useSociety()
    end
    return out
end

---@param src integer Server player ID.
---@param a SYBillingAccess
---@param d table
---@return table|boolean|number|nil
local function manage(src, a, d)
    local mode, action = d.mode, d.action
    if mode ~= 'admin' and mode ~= 'company' and mode ~= 'individual' then return end
    if not a[mode] then return end
    local company = mode == 'company'
    if action == 'view' then return dashboard(a, mode) end
    if action == 'issue' and mode ~= 'admin' then return issue(a, d, company) end
    if action == 'cancel' and mode ~= 'admin' and integer(d.id,4294967295) then
        local bill = MySQL.single.await('SELECT owner, creator, business FROM sy_phone_bills WHERE id=? AND paid IS NULL',{d.id})
        if not bill or (company and (bill.business ~= a.job or not a.boss and bill.creator ~= a.owner))
            or (not company and (bill.business or bill.creator ~= a.owner)) then return end
        return locked(bill.owner, function()
            return MySQL.update.await('DELETE FROM sy_phone_bills WHERE id=? AND paid IS NULL',{d.id}) == 1
        end)
    end
    if mode == 'admin' or company and a.boss then
        local scope = company and 'job:' .. a.job or 'individual'
        if action == 'grant' and integer(d.target,65535) then
            local p = Framework.GetCharacter(d.target)
            if not p or p.name ~= d.recipient or company and p.job ~= a.job then return end
            return MySQL.update.await('INSERT IGNORE INTO sy_phone_bill_access (scope,owner,display_name) VALUES (?,?,?)',
                { scope,p.identifier,p.name }) == 1
        elseif action == 'revoke' and integer(d.id,4294967295) then
            return MySQL.update.await('DELETE FROM sy_phone_bill_access WHERE scope=? AND id=?',{scope,d.id}) == 1
        end
    end
    if company and a.boss and (action == 'deposit' or action == 'withdraw' or action == 'society') then
        if d.job and (d.job ~= a.job or not Config.Jobby.AllowVault or Config.Jobby.DisabledJobs[a.job]) then return end
        if useSociety() then
            return locked('job:' .. a.job, societyTransfer, src,a,action,d.amount)
        end
        return locked('job:' .. a.job, transfer, src,a,action,d.amount)
    end
    if mode ~= 'admin' then return end
    if action == 'delete' and integer(d.id,4294967295) then
        return MySQL.update.await('DELETE FROM sy_phone_bill_schedules WHERE id=? AND system_key IS NULL',{d.id}) == 1
    end
    if action == 'template' then
        local reason = ToStrictString(d.reason,140)
        if not reason or not integer(d.amount,100000000) or not integer(d.minutes,525600)
            or (d.kind ~= 'citizen' and d.kind ~= 'business') then return end
        local params = { d.kind,reason,d.amount,d.minutes,os.time()+d.minutes*60 }
        if integer(d.id,4294967295) then
            params[6] = d.id
            return MySQL.update.await([[UPDATE sy_phone_bill_schedules SET kind=?,reason=?,amount=?,minutes=?,next_run=?
                WHERE id=? AND system_key IS NULL]],params)==1
        end
        return MySQL.insert.await('INSERT INTO sy_phone_bill_schedules (kind,reason,amount,minutes,next_run) VALUES (?,?,?,?,?)',params)
    end
end

for _, action in ipairs({'list','manage','pay'}) do
    ---@param src integer
    ---@param data table
    ---@return table
    lib.callback.register('SY_SmartPhone:server:bills:' .. action, function(src, data)
        local fail = { ok=false }
        if not ready or type(data) ~= 'table' then return fail end
        local request = action == 'manage' and data.action == 'view' and 'view' or action
        if TooSoon(src, 'billing:' .. request, 100) then return fail end
        local a = access(src)
        if not a or not currentPlayer(src, a) then return fail end
        if action == 'list' then
            return { ok=true,rows=list(a.owner), admin=a.admin,company=a.company,boss=a.boss,
                individual=a.individual, earnings=balance(a.owner,false), rate=cfg.TaxRate,
                parts=cfg.MaxInstallments,interval=cfg.MaxInstallmentIntervalDays }
        end
        if action == 'pay' then
            if data.vault and not a.boss then return fail end
            local owner = data.vault and 'job:' .. a.job or a.owner
            return locked(owner,settle,src,a,data,owner) or fail
        end
        if data.action ~= 'view' and TooSoon(src,'bills:change',500) then return fail end
        if data.action == 'claim' then
            return {ok=locked('staff:' .. a.owner,transfer,src,a,'claim') == true}
        end
        local result = manage(src,a,data)
        if type(result) == 'table' then return result end
        return { ok=not not result }
    end)
end

---@return boolean
SySmartPhone.BillingReady = function() return ready end
