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

local DISPLAY_CONTROL_ACTIONS = {
  1, 2, 3, 4, 5, 6,
  263, 264, 257,
  140, 141, 142, 143,
  177, 200, 202, 322, 245,
}

local function disableDisplayControlActions()
  for i = 1, #DISPLAY_CONTROL_ACTIONS do
    DisableControlAction(0, DISPLAY_CONTROL_ACTIONS[i], true)
  end
end

local function notifyUnavailable(message)
  local text = type(message) == 'string' and message or
  (Locale and type(Locale.t) == 'function' and Locale.t('phone.actionUnavailable') or 'Action not available')

  if lib and lib.notify then
    lib.notify({
      type = 'error',
      title = Locale and type(Locale.t) == 'function' and Locale.t('phone.title') or 'Phone',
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

local function syncSelfPhoneData()
  if type(SyncSelfPhoneData) == 'function' then
    SyncSelfPhoneData()
  end
end

local phoneSystemInitialized = false

local function refreshSelfPhoneAndUiConfig()
  syncSelfPhoneData()
  pushPhoneUiConfigToWeb()
end

local function initPhoneSystem()
  if phoneSystemInitialized then
    return
  end
  phoneSystemInitialized = true
  refreshSelfPhoneAndUiConfig()
  if lib and lib.notify then
    lib.notify({
      type = 'success',
      title = NotificationTitle or (Locale and type(Locale.t) == 'function' and Locale.t('phone.title') or 'Phone'),
      description = Locale and type(Locale.t) == 'function' and Locale.t('phone.systemLoaded') or
      'Phone system loaded successfully',
      duration = 4000
    })
  end
end

local function hasAnsweredCallInProgress()
  local callData = PhoneData.CallData
  return callData and callData.InCall and callData.AnsweredCall
end

local function hasAnyCallInProgress()
  local callData = PhoneData.CallData
  return callData and callData.InCall
end

local function stopPhoneAnimationFallback()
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

      if hasAnsweredCallInProgress() then
        DoPhoneAnimation('cellphone_call_to_text')
      else
        DoPhoneAnimation('cellphone_text_in')
        SetTimeout(260, function()
          if PhoneData.isOpen and not hasAnyCallInProgress() then
            DoPhoneAnimation('cellphone_text_read_base')
          end
        end)
      end
    end)
    return
  end

  if hasAnsweredCallInProgress() then
    DoPhoneAnimation('cellphone_text_to_call')
    SetTimeout(260, function()
      if not PhoneData.isOpen and hasAnsweredCallInProgress() then
        DoPhoneAnimation('cellphone_call_listen_base')
      end
    end)
    return
  end

  DoPhoneAnimation('cellphone_text_out')
  SetTimeout(260, function()
    if PhoneData.isOpen or hasAnyCallInProgress() then
      return
    end

    if type(StopPhoneAnimation) == 'function' then
      StopPhoneAnimation(true)
      return
    end

    stopPhoneAnimationFallback()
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
  -- Wait for player to be loaded before initializing phone system
  local playerLoaded = false
  local function onPlayerLoaded()
    if playerLoaded then return end
    playerLoaded = true
    Wait(500)
    initPhoneSystem()
  end

  RegisterNetEvent('esx:playerLoaded', onPlayerLoaded)

  -- Fallback: if resource starts after player is already in game (e.g. resource restart)
  Wait(5000)
  if not playerLoaded then
    local ESX = exports['es_extended']:getSharedObject()
    if ESX and type(ESX.GetPlayerData) == 'function' then
      local pd = ESX.GetPlayerData()
      if pd and (pd.identifier or pd.source) then
        onPlayerLoaded()
      end
    end
  end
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

  syncSelfPhoneData()
  openNui(true)
end, false)

RegisterNetEvent('SY_SmartPhone:client:use_phone', function()
  syncSelfPhoneData()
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


RegisterCommand('notify', function()
  phoneNotification('Photos', 'This is a test notification', 'gallery')
end)
