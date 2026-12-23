---@param message string
---@param isError boolean
local function notify(message, isError)
  lib.notify({ type = isError and 'error' or 'success', description = message })
end

---@param cb SYNuiReply
RegisterNUICallback('getVehicles', function(_, cb)
  local ok, cars = pcall(lib.callback.await, 'valet:getVehicles', false)
  local uiVehicles = GarageClient.EnrichVehicles(ok and type(cars) == 'table' and cars or {})
  SendNUIMessage({ action = 'setVehicles', data = uiVehicles })
  SendNUIMessage({ action = 'valetDelivery', data = GarageClient.Delivery() or false })
  cb({ ok = ok })
end)

---@param cb SYNuiReply
RegisterNUICallback('getPlayerName', function(_, cb)
  local ok, name = pcall(lib.callback.await, 'valet:playerName', false)
  cb({ name = ok and type(name) == 'string' and name or Locale.t('valet.bankAccountFallback') })
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('requestVehicle', function(data, cb)
  if GarageClient.HasDelivery() then
    cb({ ok = false, error = 'valet.alreadyHaveVehicle' })
    return
  end
  if cache.vehicle then
    cb({ ok = false, error = 'valet.leaveVehicle' })
    return
  end

  local spawn = GarageClient.FindSpawnLocation()
  if not spawn then
    cb({ ok = false, error = 'valet.tooFar' })
    return
  end
  local plate = type(data) == 'table' and data.plate or nil
  local ok, result = pcall(lib.callback.await, 'valet:requestVehicle', false, plate, spawn)
  if not ok or type(result) ~= 'table' then
    cb({ ok = false })
    return
  end
  if result.ok then CreateThread(function() GarageClient.SpawnAndDeliver(result) end) end
  cb({ ok = result.ok == true, error = result.error })
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('trackVehicle', function(data, cb)
  local plate = type(data) == 'table' and data.plate or nil
  if type(plate) ~= 'string' or not plate:find('%S') then
    cb({ ok = false, found = false })
    return
  end

  local veh = GarageClient.FindVehicleByPlate(plate)
  if veh then
    local coords = GetEntityCoords(veh)
    SetNewWaypoint(coords.x, coords.y)
    notify(Locale.t('valet.waypointSet'), false)
    cb({ ok = true, found = true })
    return
  end

  notify(Locale.t('valet.couldNotLocate'), true)
  cb({ ok = true, found = false })
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('returnVehicle', function(data, cb)
  local plate = type(data) == 'table' and data.plate or nil
  local ok, result = pcall(lib.callback.await, 'valet:returnVehicle', false, plate)
  cb(ok and type(result) == 'table' and result or { ok = false })
end)

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('cancelDelivery', function(data, cb)
  local plate = type(data) == 'table' and data.plate or nil
  if type(plate) ~= 'string' or not GarageClient.CancelDelivery(plate) then
    cb({ ok = false })
    return
  end
  local ok, result = pcall(lib.callback.await, 'valet:cancelDelivery', false, plate)
  cb(ok and type(result) == 'table' and result or { ok = false })
end)

---@param msg string
RegisterNetEvent('valet:notify', function(msg)
  if type(msg) ~= 'string' then return end
  notify(msg, false)
end)
