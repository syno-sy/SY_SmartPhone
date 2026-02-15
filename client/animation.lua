local phoneProp = 0
local phoneModel = `prop_npc_phone_02`
local animLoopRunning = false

local function ensurePhoneData()
    PhoneData = PhoneData or {}
    PhoneData.AnimationData = PhoneData.AnimationData or { lib = nil, anim = nil }
    return PhoneData
end

local function loadAnimation(dict)
    RequestAnimDict(dict)
    while not HasAnimDictLoaded(dict) do
        Wait(10)
    end
end

local function checkAnimLoop()
    if animLoopRunning then return end
    animLoopRunning = true

    CreateThread(function()
        while true do
            local data = ensurePhoneData().AnimationData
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

function NewPhoneProp()
    deletePhone()

    RequestModel(phoneModel)
    while not HasModelLoaded(phoneModel) do
        Wait(10)
    end

    phoneProp = CreateObject(phoneModel, 1.0, 1.0, 1.0, true, true, false)
    local ped = PlayerPedId()
    local bone = GetPedBoneIndex(ped, 28422)

    if phoneModel == `prop_cs_phone_01` then
        AttachEntityToEntity(phoneProp, ped, bone, 0.0, 0.0, 0.0, 50.0, 320.0, 50.0, true, true, false, false, 2,
            true)
    else
        AttachEntityToEntity(phoneProp, ped, bone, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, true, true, false, false, 2, true)
    end

    SetModelAsNoLongerNeeded(phoneModel)
end

function deletePhone()
    if phoneProp ~= 0 and DoesEntityExist(phoneProp) then
        DeleteObject(phoneProp)
    end

    phoneProp = 0
end

function GetPhonePropEntity()
    if phoneProp ~= 0 and DoesEntityExist(phoneProp) then
        return phoneProp
    end

    return nil
end

function GetPhoneTorchTransform()
    local entity = GetPhonePropEntity()
    if not entity then
        return nil, nil
    end

    local origin = GetOffsetFromEntityInWorldCoords(entity, 0.0, 0.03, 0.0)
    local forward = GetEntityForwardVector(entity)
    return origin, forward
end

function StopPhoneAnimation(removePhoneProp)
    local phoneData = ensurePhoneData()
    local animationLib = phoneData.AnimationData.lib
    local animationName = phoneData.AnimationData.anim

    if type(animationLib) == 'string' and type(animationName) == 'string' then
        StopAnimTask(PlayerPedId(), animationLib, animationName, 2.5)
    end

    phoneData.AnimationData.lib = nil
    phoneData.AnimationData.anim = nil

    if removePhoneProp ~= false then
        deletePhone()
    end
end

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

    local phoneData = ensurePhoneData()
    phoneData.AnimationData.lib = animationLib
    phoneData.AnimationData.anim = anim

    checkAnimLoop()
end
