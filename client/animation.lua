local phoneProp = 0
local fallbackModel = joaat('prop_npc_phone_02')

--- The model for the phone in use: its case colour, then Config.PhoneProps.default, then the GTA phone.
---@return integer model
---@return boolean custom An SY model, placed by Config.PhoneProps.offset and rotation.
local function getPhoneModel()
    local props = Config.PhoneProps or {}
    local case = PhoneData and PhoneData.phoneCase
    for _, name in ipairs({ case and props.cases and props.cases[case] or false, props.default or false }) do
        if name and IsModelInCdimage(joaat(name)) then return joaat(name), true end
    end
    return fallbackModel, false
end

local animLoopRunning = false

---@param dict string
local function loadAnimation(dict)
    RequestAnimDict(dict)
    while not HasAnimDictLoaded(dict) do
        Wait(10)
    end
end

--- Keep the phone animation active while the phone is in use.
local function checkAnimLoop()
    if animLoopRunning then return end
    animLoopRunning = true

    CreateThread(function()
        while true do
            local data = PhoneData.AnimationData
            if not data.lib or not data.anim then
                break
            end

            local ped = PlayerPedId()
            if not IsEntityPlayingAnim(ped, data.lib, data.anim, 3) then
                loadAnimation(data.lib)
                TaskPlayAnim(ped, data.lib, data.anim, 3.0, 3.0, -1, 50, 0, false, false, false)
            end

            Wait(500)
        end

        animLoopRunning = false
    end)
end

local phonePropCustom = false

--- Attach the phone prop to the right hand; an SY model sits where Config.PhoneProps says.
local function attachPhoneProp()
    local props = Config.PhoneProps or {}
    local offset = phonePropCustom and props.offset or vec3(0.0, 0.0, 0.0)
    local rotation = phonePropCustom and props.rotation or vec3(0.0, 0.0, 0.0)
    local ped = PlayerPedId()
    AttachEntityToEntity(
        phoneProp, ped, GetPedBoneIndex(ped, 28422),
        offset.x, offset.y, offset.z,
        rotation.x, rotation.y, rotation.z,
        true, true, false, false, 2, true
    )
end

--- Create and attach the phone prop to the player.
function NewPhoneProp()
    deletePhone()

    local phoneModel, custom = getPhoneModel()
    RequestModel(phoneModel)
    while not HasModelLoaded(phoneModel) do
        Wait(10)
    end

    phoneProp = CreateObject(phoneModel, 1.0, 1.0, 1.0, true, true, false)
    phonePropCustom = custom
    attachPhoneProp()
    SetModelAsNoLongerNeeded(phoneModel)
end

local propEditing = false

--- Keyboard editor for Config.PhoneProps.offset and rotation, on the phone in the player's hand.
local function editPhoneProp()
    if propEditing then return end
    if phoneProp == 0 or not DoesEntityExist(phoneProp) or not phonePropCustom then
        lib.notify({ type = 'error', description = 'Open the phone first (SY phone models only).' })
        return
    end
    propEditing = true
    local props = Config.PhoneProps
    local before = { props.offset, props.rotation }
    local v = { props.offset.x, props.offset.y, props.offset.z, props.rotation.x, props.rotation.y, props.rotation.z }
    -- control, axis, direction: arrows move X and Y, Page Up and Page Down move Z.
    local keys = { { 175, 1, 1 }, { 174, 1, -1 }, { 172, 2, 1 }, { 173, 2, -1 }, { 10, 3, 1 }, { 11, 3, -1 } }
    local blocked = { 10, 11, 21, 36, 172, 173, 174, 175, 177, 191, 199, 200, 202 }

    local function apply()
        props.offset = vec3(v[1], v[2], v[3])
        props.rotation = vec3(v[4], v[5], v[6])
        attachPhoneProp()
    end
    local function show()
        lib.showTextUI(('Arrows / PgUp PgDn: move  \nHold Shift: rotate · Hold Ctrl: fine  \nEnter: save · Backspace: cancel  \n'
            .. 'X %.3f  Y %.3f  Z %.3f  \nRX %.0f°  RY %.0f°  RZ %.0f°'):format(table.unpack(v)))
    end

    SetNuiFocus(false, false) -- the arrow keys go to the game, not the phone screen
    CreateThread(function()
        local nextAt, saved = 0, false
        show()
        Wait(300) -- the Enter that ran the command in F8 must not count as save
        while DoesEntityExist(phoneProp) do
            for _, control in ipairs(blocked) do DisableControlAction(0, control, true) end
            if IsDisabledControlJustPressed(0, 191) then saved = true break end
            if IsDisabledControlJustPressed(0, 177) or IsDisabledControlJustPressed(0, 200) then break end
            local now = GetGameTimer()
            if now >= nextAt then
                local rotate, fine = IsDisabledControlPressed(0, 21), IsDisabledControlPressed(0, 36)
                local step = rotate and (fine and 1.0 or 5.0) or (fine and 0.002 or 0.01)
                local moved = false
                for _, key in ipairs(keys) do
                    if IsDisabledControlPressed(0, key[1]) then
                        local i = key[2] + (rotate and 3 or 0)
                        v[i] = v[i] + key[3] * step
                        if rotate then v[i] = (v[i] + 180.0) % 360.0 - 180.0 end
                        moved = true
                    end
                end
                if moved then
                    apply()
                    show()
                    nextAt = now + 120 -- hold a key to keep moving
                end
            end
            Wait(0)
        end
        lib.hideTextUI()
        if saved then
            local text = ('offset = vec3(%.3f, %.3f, %.3f),\nrotation = vec3(%.1f, %.1f, %.1f),'):format(table.unpack(v))
            print(text)
            lib.setClipboard(text)
            lib.notify({ type = 'success', description = 'Copied. Paste it into Config.PhoneProps in config/Config.lua.' })
        else
            props.offset, props.rotation = before[1], before[2]
            if DoesEntityExist(phoneProp) then attachPhoneProp() end
        end
        if PhoneData.isOpen then
            SetNuiFocus(true, true)
            SetNuiFocusKeepInput(true)
        end
        propEditing = false
    end)
end

if Config.PhoneProps and Config.PhoneProps.tune then
    RegisterCommand('phoneprop', editPhoneProp, false)
end

--- Remove the current phone prop.
function deletePhone()
    if phoneProp ~= 0 and DoesEntityExist(phoneProp) then
        DeleteObject(phoneProp)
    end

    phoneProp = 0
end

---@return number?
local function getPhonePropEntity()
    if phoneProp ~= 0 and DoesEntityExist(phoneProp) then
        return phoneProp
    end

    return nil
end

--- Calculate the torch origin and direction from the held phone.
---@return vector3? origin, vector3? forward
function GetPhoneTorchTransform()
    local entity = getPhonePropEntity()
    if not entity then
        return nil, nil
    end

    local origin = GetOffsetFromEntityInWorldCoords(entity, 0.0, 0.03, 0.0)
    local forward = GetEntityForwardVector(entity)
    return origin, forward
end

--- Stop the active phone animation.
function StopPhoneAnimation()
    local data = PhoneData.AnimationData
    local animationLib = data.lib
    local animationName = data.anim

    if type(animationLib) == 'string' and type(animationName) == 'string' then
        StopAnimTask(PlayerPedId(), animationLib, animationName, 2.5)
    end

    data.lib = nil
    data.anim = nil
    deletePhone()
end

---@param anim string
function DoPhoneAnimation(anim)
    if type(anim) ~= 'string' or anim == '' then
        return
    end

    local ped = PlayerPedId()
    local animationLib = 'cellphone@'
    if IsPedInAnyVehicle(ped, false) then
        animationLib = 'anim@cellphone@in_car@ps'
    end

    loadAnimation(animationLib)
    TaskPlayAnim(ped, animationLib, anim, 3.0, 3.0, -1, 50, 0, false, false, false)

    PhoneData.AnimationData.lib = animationLib
    PhoneData.AnimationData.anim = anim

    checkAnimLoop()
end
