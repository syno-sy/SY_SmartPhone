-- Run from the resource root with Lua 5.4. No live framework or database required.
dofile('shared/utils.lua')
for _, core in ipairs({'esx', 'qbcore', 'qbox'}) do
    Config = {Framework=core, Valet={GarageScript='default'}, Billing={
        TaxRate=0.15, OverdueDate=2, CommissionSystem={enabled=false}, DefaultTaxes={DisableVehicleModal={}},
        DisableTaxesJobs={'police'}
    }}
    local esx = core == 'esx'
    local cash, committed, handlers = 500, true, {}
    local job = { name='mechanic', label='Mechanic', grade_name=esx and 'boss' or nil, isboss=not esx }
    local jobs = {mechanic={}, police={}, unemployed={}}
    ---@param n integer
    ---@return boolean
    local function debit(_, n) cash=cash-n return true end
    ---@param n integer
    ---@return boolean
    local function credit(_, n) cash=cash+n return true end
    ---@param src integer
    ---@return table?
    local function player(src)
        if src ~= 1 and src ~= 2 then return nil end
        local name = 'Person ' .. src
        if esx then
            return {identifier='char'..src, phone_number='555-000'..src, getJob=function() return job end,
                ---@return string
                getName=function() return name end, getAccount=function() return {money=cash} end,
                addAccountMoney=credit, removeAccountMoney=debit}
        end
        return {PlayerData={citizenid='char'..src, license='sameLicense', job=job,
            money={bank=cash}, charinfo={firstname='Person', lastname=tostring(src), phone='555-000'..src}},
            Functions={AddMoney=credit, RemoveMoney=debit}}
    end
    local qb = {Shared={Jobs=jobs},Functions={GetPlayer=player}}
    exports=setmetatable({
        es_extended={getSharedObject=function() return {GetPlayerFromId=player,GetJobs=function() return jobs end} end},
        ['qb-core']={GetCoreObject=function() return qb end},
        qbx_core={GetPlayer=function(_,src) return player(src) end, GetJobs=function() return jobs end,
            ---@param src integer
            ---@param key string
            ---@param n integer
            ---@return boolean
            RemoveMoney=function(_,src,key,n) return debit(key,n) end, AddMoney=function(_,src,key,n) return credit(key,n) end},
        ['qb-banking']={AddMoney=function(_,name,n) return name=='mechanic' and n==20 end}
    },{__call=function() end})
    ---@return string
    function GetResourceState() return 'started' end
    ---@param name string
    ---@param cb SYNuiReply
    function TriggerEvent(_,name,cb) assert(name=='society_mechanic') cb({addMoney=function(n) assert(n==20) end}) end
    ---@return string[]
    function GetPlayers() return {'1','2'} end
    ---@return integer[]
    function GetAllVehicles() return {} end
    --- Check the per-player cooldown and record an accepted action.
    ---@return boolean
    function TooSoon() return false end
    ---@return boolean
    function IsPlayerAceAllowed() return false end
    function EnsureColumns() end
    function AddEventHandler() end
    function CreateThread() end
    --- Find one online owner. Duplicate numbers yield no routable source.
    ---@return nil, boolean?
    function GetSourceByPhoneNumber() return nil end
    lib={callback={register=function(name,f) handlers[name]=f end}}
    SySmartPhone={}
    json={decode=function() return {model=42} end}
    ---@param sql string
    ---@param params table
    ---@return table[]
    local function query(sql,params)
        if sql:find('SELECT %* FROM .*plate') or sql:find('SELECT %* FROM .*WHERE .* = %?') then
            assert(params[1]=='char1')
            return {{plate='ABC',mods='{}',vehicle='{}',stored=1,state=1}}
        elseif sql:find('SELECT id, amount, deadline') then
            assert(params[1]=='char1')
            return {{id=1,amount=100,deadline=os.time()+60}}
        elseif sql:find('SELECT scope') then assert(params[1]=='char1') end
        return {}
    end
    MySQL={ready=function(f) f() end,query={await=query},scalar={await=function() return 0 end},
        update={await=function(sql,args)
            assert(args[1]=='5550003' and args[2]==20 and args[3]=='5550003')
            if captureSQL then captureSQL(core,sql) end
            return 1
        end},transaction={await=function() return committed end}}
    dofile('modules/Frameworks/'..core..'/server.lua')
    dofile('modules/Frameworks/common.lua')
    assert(Framework.GetCharacterId(1)=='char1' and Framework.GetCharacterId(2)=='char2')
    assert(Framework.GetPlayerIdentifier(1)==(esx and 'char1' or 'sameLicense'))
    assert(not Framework.GetCharacterId(99) and not Framework.GetPhoneBySource(99))
    assert(Framework.GetPhoneBySource(1)=='555-0001')
    assert(Framework.GetJobs().mechanic and Framework.GetCharacter(1).boss)
    assert(Framework.CreditSociety('mechanic',20))
    assert(Framework.AddOfflineBankMoney('555-0003',20))
    --- Find one online owner. Duplicate numbers yield no routable source.
    ---@return nil, boolean?
    GetSourceByPhoneNumber=function() return nil,true end
    assert(not Framework.AddOfflineBankMoney('555-0003',20))
    local garage = assert(io.open('modules/garage/server.lua'))
    local source = garage:read('*a'):gsub('`[%w_]+`', '42')
    garage:close()
    assert(load(source))()
    assert(PhoneGarage.list(1)[1].plate=='ABC')
    local update = MySQL.update.await
    MySQL.single = {await=function(sql,args) return query(sql,args)[1] end}
    ---@param args table
    ---@return integer
    MySQL.update.await = function(_,args)
        assert(args[2]=='char1' and args[3]=='ABC')
        return 1
    end
    local props, _, reservation = PhoneGarage.take(1,'ABC')
    assert(props and reservation.owner=='char1' and reservation.parked==1)
    PhoneGarage.restore(reservation,'ABC')
    MySQL.update.await=update
    dofile('server/apps/bills.lua')
    local prefix='SY_SmartPhone:server:bills:'
    assert(handlers[prefix..'list'](1,{}).boss)
    job.isboss=false
    job.grade_name='worker'
    assert(not handlers[prefix..'list'](1,{}).company)
    assert(not handlers[prefix..'pay'](1,{vault=true,ids={1},total=115}).ok)
    local pay=handlers[prefix..'pay']
    assert(not pay(1,{ids={1},total=100}).ok and cash==500)
    committed=false
    assert(not pay(1,{ids={1},total=115}).ok and cash==500)
    committed=true
    assert(pay(1,{ids={1},total=115}).ok and cash==385)
    SySmartPhone.GetPhoneBySource=Framework.GetPhoneBySource
    Config.Bank={TransferLimits={daily={enabled=false},weekly={enabled=false}}}
    function RegisterNetEvent() end
    --- Resolve the normalized number used for per-phone storage.
    ---@param src integer
    ---@return string?
    function GetOwnPhoneKey(src) return ToPhoneKey(Framework.GetPhoneBySource(src)) end
    --- Send a server-side activity record to the configured category.
    function PhoneLog() end
    local ambiguous=false
    --- Find one online owner. Duplicate numbers yield no routable source.
    ---@return nil, boolean?
    function GetSourceByPhoneNumber() return nil,ambiguous end
    dofile('shared/messages.lua')
    dofile('server/apps/message.lua')
    assert(not handlers['SY_SmartPhone:server:message:GetChannels'](99,{}).ok)
    local transfer=handlers['SY_SmartPhone:server:bank:Transfer']
    local payment={target='555-0003',amount=20}
    ambiguous=true
    assert(not transfer(1,payment).ok and cash==385)
    ambiguous=false
    ---@return integer
    MySQL.update.await=function() return 0 end
    assert(not transfer(1,payment).ok and cash==385)
    MySQL.update.await=update
    MySQL.insert={await=function() return 1 end}
    assert(transfer(1,payment).ok and cash==365)
    Config.Services={mechanic={name='Repair shop'},police={name='Police'}}
    SySmartPhone.GetPlayerName=Framework.GetPlayerName
    --- Apply the configured word filter for this app.
    ---@return boolean
    function PhoneTextBlocked() return false end
    dofile('server/apps/services.lua')
    local service=handlers['sy_smartphone:services']
    local team={action='tickets',job='mechanic',team=true}
    assert(service(1,team).tickets)
    job.onduty=false
    assert(service(1,team).error)
    job.onduty=true
    assert(service(1,{action='tickets',job='police',team=true}).error)
    assert(service(1,{action='preferences',job='mechanic',key='available',value=false}).ok)
    assert(service(1,team).error)
    assert(service(1,{action='tickets',job='mechanic'}).tickets)
    local schedules, charged = {}, {}
    for i,kind in ipairs({'citizen','business','Vehicle','Property'}) do
        schedules[i]={kind=kind,id=i,next_run=100,minutes=60}
    end
    Config.Home={enable=true}
    HousingService={getHomes=function() return {{owner='char1'},{owner='char2'}} end}
    for _,kind in ipairs({'Vehicle','Property'}) do
        local cfg=Config.Billing.DefaultTaxes
        cfg[kind..'Tax']=true
        cfg[kind..'TaxHours']=1
        cfg[kind..'TaxMinutes']=0
        cfg[kind..'TaxAmount']=10
    end
    ---@param sql string
    ---@return table[]
    MySQL.query.await=function(sql)
        if sql:find('SELECT %* FROM sy_bill_schedules') then return schedules end
        if sql:find('FROM players') or sql:find('FROM users') then
            assert(sql:find(esx and 'FROM users' or 'FROM players'))
            return {{identifier='char1'}}
        end
        if sql:find('vehicles') then
            assert(sql:find(esx and 'owned_vehicles' or 'player_vehicles'))
            return {{owner='char1',vehicle=esx and '{}' or '42'}}
        end
        return {}
    end
    ---@param batch table
    ---@return boolean
    MySQL.transaction.await=function(batch)
        assert(#batch==1)
        local row=batch[1].values
        assert(row[2]==1)
        charged[row[6]]=row[1]
        return true
    end
    ---@return integer
    MySQL.update.await=function() return 1 end
    local scheduler
    ---@param fn function
    function CreateThread(fn) scheduler=coroutine.create(fn) end
    Wait=coroutine.yield
    dofile('server/apps/billingTaxes.lua')
    assert(coroutine.resume(scheduler))
    assert(charged[1]=='char1' and charged[2]=='job:mechanic' and charged[3]=='char1' and charged[4]=='char1')
    print(core..' adapter, garage, tax, Services, banking and billing checks passed')
end
