local resource_name = GetCurrentResourceName()
PhoneData = PhoneData or {}
PhoneData.isOpen = PhoneData.isOpen == true
PhoneData.IsDead = PhoneData.IsDead == true
PhoneData.AnimationData = PhoneData.AnimationData or { lib = nil, anim = nil }
PhoneData.CallData = PhoneData.CallData or {
  InCall = false,
  CallType = nil,
  AnsweredCall = false,
  TargetData = {},
  CallId = nil
}
PhoneData.PlayerData = PhoneData.PlayerData or { charinfo = { phone = '' } }
PhoneData.Contacts = PhoneData.Contacts or {}
PhoneData.RecentCalls = PhoneData.RecentCalls or {}

local function disableDisplayControlActions()
  DisableControlAction(0, 1, true)
  DisableControlAction(0, 2, true)
  DisableControlAction(0, 3, true)
  DisableControlAction(0, 4, true)
  DisableControlAction(0, 5, true)
  DisableControlAction(0, 6, true)
  DisableControlAction(0, 263, true)
  DisableControlAction(0, 264, true)
  DisableControlAction(0, 257, true)
  DisableControlAction(0, 140, true)
  DisableControlAction(0, 141, true)
  DisableControlAction(0, 142, true)
  DisableControlAction(0, 143, true)
  DisableControlAction(0, 177, true)
  DisableControlAction(0, 200, true)
  DisableControlAction(0, 202, true)
  DisableControlAction(0, 322, true)
  DisableControlAction(0, 245, true)
end

local function notifyUnavailable(message)
  local text = type(message) == 'string' and message or 'Action not available'

  if lib and lib.notify then
    lib.notify({
      type = 'error',
      title = 'Phone',
      description = text,
      duration = 3000
    })
    return
  end

  print(('[SY_SmartPhone] %s'):format(text))
end

local function pushPhoneUiConfigToWeb()
  if not (lib and lib.callback and lib.callback.await) then
    return
  end

  local ok, uiConfig = pcall(function()
    return lib.callback.await('sy_smartphone:getPhoneUiConfig', false)
  end)
  if not ok or type(uiConfig) ~= 'table' then
    return
  end

  SendNUIMessage({
    action = 'phoneUi:setConfig',
    data = uiConfig
  })
end

local function openNui(open)
  local shouldOpen = open == true
  local wasOpen = PhoneData.isOpen == true
  PhoneData.isOpen = shouldOpen

  SetNuiFocus(shouldOpen, shouldOpen)
  if type(SetNuiFocusKeepInput) == 'function' then
    SetNuiFocusKeepInput(shouldOpen)
  end
  SendNUIMessage({
    action = 'setVisible',
    data = shouldOpen
  })

  if shouldOpen == wasOpen then
    return
  end

  if shouldOpen then
    pushPhoneUiConfigToWeb()
    SendNUIMessage({
      action = 'SetupHomeCall',
      data = PhoneData.CallData,
      CallData = PhoneData.CallData,
    })

    SetTimeout(100, function()
      if not PhoneData.isOpen then
        return
      end

      NewPhoneProp()

      if PhoneData.CallData and PhoneData.CallData.InCall and PhoneData.CallData.AnsweredCall then
        DoPhoneAnimation('cellphone_call_to_text')
      else
        DoPhoneAnimation('cellphone_text_in')
        SetTimeout(260, function()
          if PhoneData.isOpen and not (PhoneData.CallData and PhoneData.CallData.InCall) then
            DoPhoneAnimation('cellphone_text_read_base')
          end
        end)
      end
    end)
    return
  end

  if PhoneData.CallData and PhoneData.CallData.InCall and PhoneData.CallData.AnsweredCall then
    DoPhoneAnimation('cellphone_text_to_call')
    SetTimeout(260, function()
      if not PhoneData.isOpen and PhoneData.CallData and PhoneData.CallData.InCall and PhoneData.CallData.AnsweredCall then
        DoPhoneAnimation('cellphone_call_listen_base')
      end
    end)
    return
  end

  DoPhoneAnimation('cellphone_text_out')
  SetTimeout(260, function()
    if PhoneData.isOpen or (PhoneData.CallData and PhoneData.CallData.InCall) then
      return
    end

    if type(StopPhoneAnimation) == 'function' then
      StopPhoneAnimation(true)
      return
    end

    local animationLib = PhoneData.AnimationData and PhoneData.AnimationData.lib or nil
    local animationName = PhoneData.AnimationData and PhoneData.AnimationData.anim or nil
    if type(animationLib) == 'string' and type(animationName) == 'string' then
      StopAnimTask(PlayerPedId(), animationLib, animationName, 2.5)
    end

    if PhoneData.AnimationData then
      PhoneData.AnimationData.lib = nil
      PhoneData.AnimationData.anim = nil
    end
    deletePhone()
  end)
end

CreateThread(function()
  while true do
    if PhoneData.isOpen then
      disableDisplayControlActions()
      Wait(0)
    else
      Wait(250)
    end
  end
end)

CreateThread(function()
  Wait(1000)
  if type(SyncSelfPhoneData) == 'function' then
    SyncSelfPhoneData()
  end
  pushPhoneUiConfigToWeb()
end)

RegisterNetEvent('esx:playerLoaded', function()
  CreateThread(function()
    Wait(500)
    if type(SyncSelfPhoneData) == 'function' then
      SyncSelfPhoneData()
    end
    pushPhoneUiConfigToWeb()
  end)
end)

RegisterKeyMapping('openPhone', 'Open Phone', 'keyboard', Config.OpenPhone or 'f1')

RegisterCommand('openPhone', function()
  if PhoneData.isOpen then
    return
  end

  if PhoneData.IsDead or IsPauseMenuActive() then
    notifyUnavailable('Action not available at the moment..')
    return
  end

  if type(SyncSelfPhoneData) == 'function' then
    SyncSelfPhoneData()
  end
  openNui(true)
end, false)

RegisterNetEvent('SY_SmartPhone:client:use_phone', function()
  if type(SyncSelfPhoneData) == 'function' then
    SyncSelfPhoneData()
  end
  openNui(true)
end)


RegisterNUICallback('hide-ui', function(_, cb)
  openNui(false)
  cb({})
end)


AddEventHandler('onResourceStop', function(resource)
  if resource == resource_name then
    openNui(false)
  end
end)

RegisterNUICallback('getConfig', function(_, cb)
  cb({
    primaryColor = Config.PrimaryColor,
    primaryShade = Config.PrimaryShade
  })
end)
