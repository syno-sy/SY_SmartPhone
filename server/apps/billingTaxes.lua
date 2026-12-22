local cfg = Config.Billing
local defaults = cfg.DefaultTaxes
local excluded, exempt = {}, {}
for _, model in ipairs(defaults.DisableVehicleModal) do excluded[model & 0xffffffff] = true end
for _, job in ipairs(cfg.DisableTaxesJobs) do exempt[job] = true end

--- Count taxable records by character or business for one schedule.
---@param kind string
---@return table<string,integer>
local function recipients(kind)
    local owners = {}
    if kind == 'business' then
        for name in pairs(Framework.GetJobs()) do
            if name ~= 'unemployed' and not exempt[name] then owners['job:' .. name] = 1 end
        end
    elseif kind == 'Vehicle' then
        local esx = Config.Framework == 'esx'
        local sql = esx and 'SELECT owner, vehicle FROM owned_vehicles' or 'SELECT citizenid AS owner, hash AS vehicle FROM player_vehicles'
        for _, row in ipairs(MySQL.query.await(sql)) do
            local model = row.vehicle
            if esx then
                local ok, props = pcall(json.decode, row.vehicle)
                model = ok and type(props) == 'table' and props.model or nil
            end
            local hash = tonumber(model) or (type(model) == 'string' and joaat(model))
            if row.owner and hash and math.tointeger(hash) and not excluded[hash & 0xffffffff] then
                owners[row.owner] = (owners[row.owner] or 0) + 1
            end
        end
    else
        local users = MySQL.query.await(Config.Framework == 'esx' and 'SELECT identifier FROM users'
            or 'SELECT citizenid AS identifier FROM players')
        for _, user in ipairs(users) do
            local id = user.identifier
            if kind == 'Property' then
                local homes = HousingService:getHomes(id)
                for _, home in ipairs(homes or {}) do
                    if home.owner == id then owners[id] = (owners[id] or 0) + 1 end
                end
            else owners[id] = 1 end
        end
    end
    return owners
end

---@param kind string
---@return boolean|function|nil
local function enabled(kind)
    return defaults[kind .. 'Tax'] and (kind ~= 'Property' or
        Config.Home.enable and HousingService and HousingService.available())
end

---@param kind string
local function sync(kind)
    local prefix = kind .. 'Tax'
    local minutes = defaults[prefix .. 'Hours'] * 60 + defaults[prefix .. 'Minutes']
    local amount = defaults[prefix .. 'Amount']
    if not enabled(kind) or minutes < 1 or amount < 1 then
        MySQL.update.await('DELETE FROM sy_phone_bill_schedules WHERE system_key=?',{kind})
        return
    end
    MySQL.query.await([[INSERT INTO sy_phone_bill_schedules (system_key,kind,reason,amount,minutes,next_run)
        VALUES (?,?,?,?,?,?) ON DUPLICATE KEY UPDATE amount=VALUES(amount),
        next_run=IF(minutes=VALUES(minutes),next_run,VALUES(next_run)), minutes=VALUES(minutes)]],
        {kind,kind,kind .. ' tax',amount,minutes,os.time()+minutes*60})
end

---@param rule table
local function generate(rule)
    local now = os.time()
    local cycle = rule.id .. ':' .. rule.next_run .. ':'
    local batch = {}
    --- Commit pending tax statements and clear the batch.
    local function flush()
        if #batch > 0 and not MySQL.transaction.await(batch) then error('Tax batch failed') end
        batch = {}
    end
    for owner, count in pairs(recipients(rule.kind)) do
        batch[#batch+1] = {
            query = [[INSERT INTO sy_phone_bills (owner,issuer,reason,amount,issued,deadline,tax,cycle_key)
                SELECT ?, 'State', reason, amount * ?, ?, ?, 1, ? FROM sy_phone_bill_schedules
                WHERE id=? AND next_run=? ON DUPLICATE KEY UPDATE cycle_key=cycle_key]],
            values = {owner,count,now,now+cfg.OverdueDate*86400,cycle .. owner,rule.id,rule.next_run}
        }
        if #batch == 100 then flush() end
    end
    flush()
    MySQL.update.await('UPDATE sy_phone_bill_schedules SET next_run=? WHERE id=? AND next_run=?',
        {now+rule.minutes*60, rule.id,rule.next_run})
end

CreateThread(function()
    while not SySmartPhone.BillingReady() do Wait(1000) end
    while true do
        local ok, err = pcall(function()
            sync('Vehicle')
            sync('Property')
            for _, rule in ipairs(MySQL.query.await('SELECT * FROM sy_phone_bill_schedules WHERE next_run<=UNIX_TIMESTAMP()')) do
                local success, message = pcall(generate,rule)
                if not success then print('[Billing tax] ' .. tostring(message)) end
            end
        end)
        if not ok then print('[Billing schedule] ' .. tostring(err)) end
        Wait(60000)
    end
end)
