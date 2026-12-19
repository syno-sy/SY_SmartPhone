local upload = Config.Upload
local endpoint = upload.presignedEndpoint

---@param player integer
---@param kind 'image'|'video'|'audio'
---@param size integer
---@return table
lib.callback.register('SY_SmartPhone:server:camera:UploadTarget', function(player, kind, size)
    if kind ~= 'image' and kind ~= 'video' and kind ~= 'audio' then return {} end
    if not upload.enabled then return { error = 'notConfigured' } end
    local maxSize = upload.maxSizeMB[kind] * 1024 * 1024
    if type(size) ~= 'number' or size < 1 or size > maxSize or size % 1 ~= 0 then
        return { error = 'tooLarge' }
    end

    local identifier = SySmartPhone.GetPlayerIdentifier(player)
    if not identifier or TooSoon(player, 'cameraUpload', upload.cooldownMs) then return {} end
    local token = Secrets.uploadToken
    if token == '' then return { error = 'notConfigured' } end

    local pending = promise.new()
    ---@param status integer
    ---@param body string
    PerformHttpRequest(('%s?expiresAt=%d'):format(endpoint, os.time() + upload.expiresSeconds), function(status, body)
        if pending.state == 0 then pending:resolve({ status = status, body = body }) end
    end, 'GET', '', { Authorization = token }, { followLocation = false })
    SetTimeout(upload.timeoutMs, function()
        if pending.state == 0 then pending:resolve({ status = 0 }) end
    end)

    local response = Citizen.Await(pending)
    if response.status ~= 200 or SySmartPhone.GetPlayerIdentifier(player) ~= identifier then return {} end
    local ok, decoded = pcall(json.decode, response.body or '')
    local data = ok and type(decoded) == 'table' and decoded.data
    local url = type(data) == 'table' and data.presignedUrl
    if type(url) ~= 'string' or url:sub(1, #endpoint + 1) ~= endpoint .. '/' then return {} end

    PhoneLog('camera', player, 'Upload authorized: ' .. kind)
    return { uploadUrl = url }
end)
