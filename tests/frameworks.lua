-- Run from the resource root with Lua 5.4. No live framework or database required.
dofile('shared/utils.lua')
for _, core in ipairs({'esx', 'qbcore', 'qbox'}) do
    Config = {Framework=core, Valet={GarageScript='default'}, Jobby={}, Billing={
        TaxRate=0.15, OverdueDate=2, CommissionSystem={enabled=false}, DefaultTaxes={DisableVehicleModal={}},
        DisableTaxesJobs={'police'}
    }}
    local esx = core == 'esx'
    local cash, committed, handlers = 500, true, {}
    local job = { name='mechanic', label='Mechanic', grade_name=esx and 'boss' or nil, isboss=not esx }
    local recruit
    ---@param name string
    ---@param grade number
    ---@return boolean
    local function setRecruit(name,grade)
        recruit={name=name, grade=grade, grade_label='Staff'}
        return true
    end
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
        local job = src==2 and recruit or job
        local name = 'Person ' .. src
        if esx then
            return {setJob=function(name,grade,onDuty)
                if src==1 then job.onDuty,job.onduty=onDuty,onDuty else setRecruit(name,grade) end
            end,identifier='char'..src, phone_number='555-000'..src, getJob=function() return job end,
                ---@return string
                getName=function() return name end, getAccount=function() return {money=cash} end,
                addAccountMoney=credit, removeAccountMoney=debit}
        end
        return {PlayerData={citizenid='char'..src, license='sameLicense', job=job,
            money={bank=cash}, charinfo={firstname='Person', lastname=tostring(src), phone='555-000'..src}},
            Functions={SetJobDuty=function(v) job.onduty,job.onDuty=v,v end,SetJob=setRecruit,AddMoney=credit, RemoveMoney=debit}}
    end
    local qb = {Shared={Jobs=jobs},Functions={GetPlayer=player}}
    exports=setmetatable({
        es_extended={getSharedObject=function() return {GetPlayerFromId=player,GetJobs=function() return jobs end} end},
        ['qb-core']={GetCoreObject=function() return qb end},
        qbx_core={
            SetJobDuty=function(_,_,v) job.onduty,job.onDuty=v,v end,
            ---@param src integer
            ---@param name string
            ---@param grade number
            SetJob=function(_,src,name,grade) assert(src==2) setRecruit(name,grade) end,
            ---@param id string
            ---@param name string
            ---@param grade number
            AddPlayerToJob=function(_,id,name,grade) assert(id=='char2') setRecruit(name,grade) end,
            ---@param id string
            RemovePlayerFromJob=function(_,id) assert(id=='char2') setRecruit('unemployed',0) end,
            GetPlayer=function(_,src) return player(src) end, GetJobs=function() return jobs end,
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
    function TriggerClientEvent() end
    function CreateThread() end
    --- Find one online owner. Duplicate numbers yield no routable source.
    ---@return nil, boolean?
    function GetSourceByPhoneNumber() return nil end
    lib={callback={register=function(name,f) handlers[name]=f end}}
    ---@type integer?
    local lender
    -- Player 2 holds char1's unlocked phone while `lender` is set.
    PhoneInventory={borrowed=function(src) return lender and src==2 and {character='char'..lender} or nil end}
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
    SySmartPhone.PhoneOwner=Framework.GetPlayerIdentifier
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
    Config.Jobby={AllowRecruit=true, AllowManagement=true, AllowVault=true, AllowQuit=true, DisabledJobs={}}
    jobs.mechanic.grades={[0]={name='trainee'}, [1]={name='staff'}, [2]={name='boss',isboss=true}}
    job.isboss,job.grade_name,job.grade=not esx,esx and 'boss' or nil,2
    recruit={name='unemployed',grade=0}
    dofile('modules/jobby/server.lua')
    dofile('server/apps/jobby.lua')
    local portal=handlers['SY_SmartPhone:server:jobby:request']
    local hire={action='hire',job='mechanic',target=2}
    assert(portal(2,{action='view'}).unemployed)
    assert(portal(1,hire).ok and recruit.name=='mechanic')
    assert(portal(1,hire).error)
    local roster=portal(1,{action='view'})
    assert(roster.boss and roster.balance==0 and #roster.team==2)
    assert(not portal(2,{action='view'}).balance)
    assert(portal(2,{action='post',job='mechanic',title='test',body='test'}).error)
    assert(portal(1,{action='post',job='mechanic',title='test',body='test'}).ok)
    local edit={action='promote',job='mechanic',target=2,name=roster.team[2].name,grade=0}
    assert(portal(1,edit).ok and recruit.grade==1)
    lender=1
    assert(Framework.PhoneCharacterId(2)=='char1' and PhoneGarage.list(2)[1].plate=='ABC')
    local copy=portal(2,{action='view'})
    assert(copy.job=='mechanic' and copy.label=='Mechanic' and not copy.boss and not copy.manage and not copy.balance)
    assert(copy.team[1].self and not copy.team[2].self)
    assert(portal(2,{action='post',job='mechanic',title='test',body='test'}).error)
    assert(service(2,{action='preferences',job='mechanic',key='available',value=false}).error)
    -- An offline owner's bank is read and debited in the saved account.
    lender=3
    local savedScalar, savedUpdate = MySQL.scalar.await, MySQL.update.await
    MySQL.scalar.await=function(_,args) assert(args[1]=='char3') return '40' end
    MySQL.update.await=function(sql,args) assert(sql:find('>= %?') and args[1]==5 and args[2]=='char3') return 1 end
    assert(Framework.PhoneBankBalance(2)==40 and Framework.PhoneRemoveBank(2,5,'test'))
    MySQL.scalar.await, MySQL.update.await = savedScalar, savedUpdate
    lender=nil
    assert(Framework.FindCharacter('char1')==1 and not Framework.FindCharacter('char3'))
    assert(Framework.CountJob('mechanic')==2)
    assert(not Framework.IsAdmin(1,'sy_phone.admin'))
    local function duty(value)
        job.onDuty,job.onduty=value,value
    end
    duty(true)
    local toggle={action='preferences',job='mechanic',key='duty',value=false}
    assert(service(1,toggle).ok and not Framework.GetCharacter(1).duty)
    toggle.value=true
    assert(service(1,toggle).ok and Framework.GetCharacter(1).duty)

    local original, originalQuery, originalUpdate = MySQL.single.await,MySQL.query.await,MySQL.update.await
    local storedGrade=0
    Config.Jobby.AllowOfflineManagement=true
    function joaat() return 42 end
    MySQL.query.await=function(sql,args)
        if sql:find(' AS owner, CONCAT_WS') then
            return {{owner='char3',name='Offline',grade=storedGrade}}
        end
        return originalQuery(sql,args)
    end
    MySQL.single.await=function() return {identifier='char3',name='Offline',job='mechanic',grade=storedGrade} end
    MySQL.update.await=function(_,args)
        if esx then assert(args[3]=='char3') storedGrade=args[2]
        else assert(args[2]=='char3') storedGrade=1 end
        return 1
    end
    local oldAdd=exports.qbx_core.AddPlayerToJob
    exports.qbx_core.AddPlayerToJob=function(_,id,name,grade)
        assert(id=='char3' and name=='mechanic')
        storedGrade=grade
        return true
    end
    local beforeEncode=json.encode
    json.encode=function() return '{}' end
    local employee=portal(1,{action='view'}).team[3]
    assert(employee.offline and not employee.id)
    local promote={action='promote',job='mechanic',name='Offline',offline=employee.offline,grade=0}
    assert(portal(2,promote).error)
    assert(portal(1,promote).ok and storedGrade==1)
    assert(portal(1,promote).error)
    MySQL.single.await,MySQL.query.await,MySQL.update.await=original,originalQuery,originalUpdate
    exports.qbx_core.AddPlayerToJob=oldAdd
    json.encode=beforeEncode

    local initial, funds, reject=cash,80,false
    local previous=TriggerEvent
    local bank=exports['qb-banking']
    bank.GetAccountBalance=function() return funds end
    bank.AddMoney=function(_,_,n) if reject then return false end funds=funds+n return true end
    bank.RemoveMoney=function(_,_,n) funds=funds-n return true end
    TriggerEvent=function(_,_,cb)
        cb({money=funds,addMoney=function(n) return bank:AddMoney('mechanic',n) end,
            removeMoney=function(n) return bank:RemoveMoney('mechanic',n) end})
    end
    Config.Jobby.VaultProvider='society'
    local move=handlers[prefix..'manage']
    local transfer={action='deposit',mode='company',job='mechanic',amount=10}
    assert(move(1,transfer).ok and cash==initial-10 and funds==90)
    reject=true
    assert(not move(1,transfer).ok and cash==initial-10 and funds==90)
    reject=false
    transfer.action='withdraw'
    assert(move(1,transfer).ok and cash==initial and funds==80)
    transfer.amount=100
    assert(not move(1,transfer).ok and funds==80)
    local billQuery,billScalar,business,ledger=MySQL.query.await,MySQL.scalar.await,'mechanic',100
    ---@param sql string
    ---@return number
    MySQL.scalar.await=function(sql) return sql:find('business = %?') and ledger or 0 end
    ---@param sql string
    ---@return table[]
    MySQL.query.await=function(sql)
        if sql:find('SELECT id, amount, deadline') then
            return {{id=2,amount=100,deadline=os.time()+60,business=business}}
        end
        return {}
    end
    assert(pay(1,{ids={2},total=115}).ok and cash==initial-115 and funds==180)
    business,ledger=nil,0
    assert(pay(1,{vault=true,ids={2},total=115}).ok and cash==initial-115 and funds==65)
    MySQL.query.await,MySQL.scalar.await=billQuery,billScalar
    Config.Jobby.VaultProvider='billing'
    TriggerEvent=previous
    edit.grade=1
    assert(portal(1,edit).error)
    edit.action='demote'
    assert(portal(1,edit).ok and recruit.grade==0)
    edit.action,edit.grade='fire',0
    assert(portal(1,edit).ok and recruit.name=='unemployed')
    assert(portal(1,hire).ok)
    assert(portal(2,{action='quit',job='mechanic'}).ok and recruit.name=='unemployed')
    recruit=nil
    job.isboss,job.grade_name,job.grade=false,'worker',nil
    local schedules, charged = {}, {}
    for i,kind in ipairs({'citizen','business','Vehicle','Property'}) do
        schedules[i]={kind=kind,id=i,next_run=100,minutes=60}
    end
    Config.Home={enable=true,provider='codem-housing'}
    local house={id=10,owner='char1',keyholders={},locked=false}
    ---@return number
    function joaat() return 42 end
    exports['codem-housing']={
        GetPlayerHouses=function() return {house} end,
        GetHouseOwner=function() return house.owner end,
        HasKey=function() return true end,
        SetLocked=function(_,_,state) house.locked=state return true end,
        AddKey=function(_,_,id) house.keyholders={id} return true end,
        RemoveKey=function(_,_,id) assert(id=='char2') house.keyholders={} return true end,
    }
    dofile('modules/housing/server.lua')
    local homes=handlers['SY_SmartPhone:server:homes']
    local homeId='codem-housing:10'
    assert(#homes(2,{action='list'}).homes==0)
    assert(homes(2,{action='lock',id=homeId,locked=true}).error=='denied')
    assert(homes(1,{action='add',id=homeId,target=99}).error=='offline')
    local give={action='add',id=homeId,target=2}
    assert(#homes(1,give).homes[1].residents==2)
    assert(homes(1,give).error=='duplicate')
    assert(homes(2,{action='lock',id=homeId,locked=true}).homes[1].locked)
    local remove={action='remove',id=homeId,key='42'}
    assert(homes(2,remove).error=='denied')
    assert(#homes(1,remove).homes[1].residents==1)
    Config.Home.enable=false
    assert(homes(1,{action='list'}).error=='disabled')
    Config.Home.enable=true
    HousingService={available=function() return true end,getHomes=function() return {{owner='char1'},{owner='char2'}} end}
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
        if sql:find('SELECT %* FROM sy_phone_bill_schedules') then return schedules end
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
    Config.Inventory,Config.ItemName='ox_inventory','phone'
    Config.ItemRequired,Config.UniquePhone,Config.AllowStolenPhones=true,true,false
    local devices={
        {name='phone',slot=1,count=1,metadata={phoneOwner='other',phoneNumber='555-0002'}},
        {name='phone',slot=2,count=1,metadata={color='blue'}},
    }
    exports.ox_inventory={
        GetInventoryItems=function() return devices end,
        SetMetadata=function(_,_,slot,meta) devices[slot].metadata=meta end,
        AddItem=function(_,src,name,count) return src==1 and name=='phone' and count==1 end
    }
    lib.string={random=function() return 'item-token' end}
    SySmartPhone.GetPlayerIdentifier=Framework.GetPlayerIdentifier
    dofile('modules/inventory/server.lua')
    assert(PhoneInventory.add(1,'phone',1) and not PhoneInventory.add(1,'phone',-1))
    assert(PhoneInventory.find(1,'phone',2).slot==2)
    assert(SySmartPhone.HasPhone(1,true))
    assert(devices[2].metadata.color=='blue' and devices[2].metadata.phoneOwner=='char1')
    assert(PhoneInventory.phones(1,'5550001')[1].metadata.phoneToken=='item-token')
    local entries=handlers['SY_SmartPhone:server:phoneItems'](1,'5550001')
    assert(#entries==1 and entries[1].slot==2 and not entries[1].metadata)
    assert(PhoneInventory.bind(1,2,nil))
    assert(devices[2].metadata.color=='blue' and not devices[2].metadata.phoneNumber)
    devices[2]=nil
    assert(not SySmartPhone.HasPhone(1,false))
    Config.AllowStolenPhones=true
    assert(SySmartPhone.HasPhone(1,false) and not SySmartPhone.HasPhone(1,true))
    assert(not PhoneInventory.bind(1,99,'5550003'))
    print(core..' adapter, inventory, garage, Homes, tax, Jobby, Services, banking and billing checks passed')
end
