local endpoint = 'https://api.fivemanage.com/api/v3/file/presigned-url'
local maxSize = 25 * 1024 * 1024

lib.callback.register('SY_SmartPhone:server:camera:UploadTarget', function(player, kind, size)
    if kind ~= 'image' and kind ~= 'video' then return {} end
    if type(size) ~= 'number' or size < 1 or size > maxSize or size % 1 ~= 0 then
        return { error = 'tooLarge' }
    end

    local identifier = SySmartPhone.GetPlayerIdentifier(player)
    if not identifier or TooSoon(player, 'cameraUpload', 2000) then return {} end
    local token = GetConvar('sy_phone_fivemanage_token', 'huYKy6l0OYRBJVWrSS1t2B8ERe0INXsk')
    if token == '' then return { error = 'notConfigured' } end

    local pending = promise.new()
    PerformHttpRequest(('%s?expiresAt=%d'):format(endpoint, os.time() + 120), function(status, body)
        if pending.state == 0 then pending:resolve({ status = status, body = body }) end
    end, 'GET', '', { Authorization = token }, { followLocation = false })
    SetTimeout(8000, function()
        if pending.state == 0 then pending:resolve({ status = 0 }) end
    end)

    local response = Citizen.Await(pending)
    if response.status ~= 200 or SySmartPhone.GetPlayerIdentifier(player) ~= identifier then return {} end
    local ok, decoded = pcall(json.decode, response.body or '')
    local data = ok and type(decoded) == 'table' and decoded.data
    local url = type(data) == 'table' and data.presignedUrl
    if type(url) ~= 'string' or url:sub(1, #endpoint + 1) ~= endpoint .. '/' then return {} end

    return { uploadUrl = url }
end)
