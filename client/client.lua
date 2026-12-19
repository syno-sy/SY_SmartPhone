local resourceName = GetCurrentResourceName()
EnsurePhoneData()

local DISPLAY_CONTROL_ACTIONS = {
  1, 2, 3, 4, 5, 6,
  263, 264, 257,
  140, 141, 142, 143,
  177, 199, 200, 202, 322, 245,
  -- Mouse wheel: weapon wheel, vehicle radio/weapon, camera zoom.
  14, 15, 16, 17, 81, 82, 99, 100, 241, 242, 261, 262,
}

-- The Esc that closes the phone is still held when focus returns to the game.
local blockPauseUntil = 0
-- A closed phone peeking with something to tap (an SDrop request) holds the cursor until then.
local peekFocusUntil = 0

--- Block conflicting game controls while using the display.
local function disableDisplayControlActions()
  for i = 1, #DISPLAY_CONTROL_ACTIONS do
    DisableControlAction(0, DISPLAY_CONTROL_ACTIONS[i], true)
  end
end

--- Gives a peeking (closed) phone the cursor for `ms` so its card can be tapped; the player keeps
--- walking, as with the camera. `0` hands the cursor back. Does nothing while the phone is open.
---@param ms integer
function SetPeekFocus(ms)
  if PhoneData.isOpen then return end

  local on = (tonumber(ms) or 0) > 0
  peekFocusUntil = on and GetGameTimer() + ms or 0
  SetNuiFocus(on, on)
  SetNuiFocusKeepInput(on)
end

---@param message string
local function notifyUnavailable(message)
  lib.notify({
    type = 'error',
    title = Locale.t('phone.title'),
    description = type(message) == 'string' and message or Locale.t('phone.actionUnavailable'),
    duration = 3000
  })
end

--- Send the current phone settings to the web UI.
local function pushPhoneUiConfigToWeb()
  local ok, uiConfig = pcall(lib.callback.await, 'sy_smartphone:getPhoneUiConfig', false)
  if not ok or type(uiConfig) ~= 'table' then
    return
  end

  SendNUIMessage({
    action = 'phoneUi:setConfig',
    data = uiConfig
  })
  if PhoneCaseChoosable() then
    -- No item gives a colour: the one picked in Settings, for the prop too.
    PhoneData.phoneCase = IsPhoneCase(uiConfig.phoneCase) and uiConfig.phoneCase or nil
    SendNUIMessage({ action = 'phone:case', data = { choose = true } })
  end
end

local phoneSystemInitialized = false

--- Synchronize phone state once for the active login.
local function initPhoneSystem()
  if phoneSystemInitialized then return end

  phoneSystemInitialized = true
  Wait(500)
  SyncSelfPhoneData()
  pushPhoneUiConfigToWeb()
  PhoneBattery.Refresh()
  lib.notify({
    type = 'success',
    title = Locale.t('phone.title'),
    description = Locale.t('phone.systemLoaded'),
    duration = 4000
  })
end

-- An answered call, or one we are ringing out on: the phone is held to the ear.
---@return boolean
local function isPhoneAtEar()
  local callData = PhoneData.CallData
  return callData and callData.InCall and (callData.AnsweredCall or callData.CallType == 'outgoing')
end

---@return boolean
local function hasAnyCallInProgress()
  local callData = PhoneData.CallData
  return callData and callData.InCall
end

---@param open boolean
local function openNui(open)
  local shouldOpen = open == true
  local wasOpen = PhoneData.isOpen == true
  PhoneData.isOpen = shouldOpen
  peekFocusUntil = 0
  if wasOpen and not shouldOpen then
    blockPauseUntil = GetGameTimer() + 500
  end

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

      if isPhoneAtEar() then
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

  if isPhoneAtEar() then
    DoPhoneAnimation('cellphone_text_to_call')
    SetTimeout(260, function()
      if not PhoneData.isOpen and isPhoneAtEar() then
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

    StopPhoneAnimation()
  end)
end

CreateThread(function()
  while true do
    if PhoneData.isOpen then
      if not PhoneData.isCameraOpen then
        disableDisplayControlActions()
      end
      Wait(0)
    elseif peekFocusUntil > 0 then
      if GetGameTimer() >= peekFocusUntil then
        SetPeekFocus(0)
      else
        -- The mouse moves the cursor, not the camera or the gun.
        disableDisplayControlActions()
      end
      Wait(0)
    elseif GetGameTimer() < blockPauseUntil then
      DisableControlAction(0, 199, true)
      DisableControlAction(0, 200, true)
      Wait(0)
    else
      Wait(250)
    end
  end
end)

--- Close the current session and clear character-specific client data.
local function unloadPhone()
  phoneSystemInitialized = false
  if hasAnyCallInProgress() then CancelCall(false) end
  if PhoneData.isOpen then openNui(false) end
  local data = EnsurePhoneData()
  data.PlayerData.name = nil
  data.PlayerData.charinfo.phone = ''
  data.Contacts, data.RecentCalls = {}, {}
end

if Config.Framework == 'esx' then
  RegisterNetEvent('esx:onPlayerLogout', unloadPhone)
  RegisterNetEvent('esx:playerLoaded', initPhoneSystem)

  SetTimeout(5000, function()
    if phoneSystemInitialized or GetResourceState('es_extended') ~= 'started' then return end

    local ESX = exports['es_extended']:getSharedObject()
    local player = ESX and ESX.GetPlayerData()
    if player and (player.identifier or player.source) then
      initPhoneSystem()
    end
  end)
end

if Config.Framework == 'qbcore' or Config.Framework == 'qbox' then
  local logout = Config.Framework == 'qbox' and 'qbx_core:client:playerLoggedOut' or 'QBCore:Client:OnPlayerUnload'
  RegisterNetEvent(logout, unloadPhone)
  RegisterNetEvent('QBCore:Client:OnPlayerLoaded', initPhoneSystem)

  -- Resource restarted while already logged in.
  SetTimeout(5000, function()
    if not phoneSystemInitialized and LocalPlayer.state.isLoggedIn then
      initPhoneSystem()
    end
  end)
end

--- Closes the phone (used when the battery dies).
function ClosePhone()
  openNui(false)
end

RegisterKeyMapping('openPhone', 'Open Phone', 'keyboard', Config.OpenPhoneKey or 'f1')

--- Open the phone for the local player.
local function openPhone()
  if not HasPhoneItem() then
    notifyUnavailable(Locale.t('phone.itemRequired'))
    return
  end
  if PhoneBattery.IsDead() then
    notifyUnavailable(Locale.t('battery.dead'))
    return
  end

  SyncSelfPhoneData()
  openNui(true)
end

RegisterCommand('openPhone', function()
  if PhoneData.isOpen then
    return
  end

  if PhoneData.IsDead or IsPauseMenuActive() then
    notifyUnavailable('Action not available at the moment..')
    return
  end

  openPhone()
end, false)

RegisterNetEvent('SY_SmartPhone:client:use_phone', openPhone)


---@param cb SYNuiReply
RegisterNUICallback('hide-ui', function(_, cb)
  openNui(false)
  cb({})
end)


---@param resource string
AddEventHandler('onResourceStop', function(resource)
  if resource ~= resourceName then return end

  SetNuiFocus(false, false)
  if type(SetNuiFocusKeepInput) == 'function' then
    SetNuiFocusKeepInput(false)
  end
  StopPhoneAnimation()
end)
