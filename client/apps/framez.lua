-- Framez: each NUI request goes to the server callback of the same name.
local ENDPOINTS = {
    'getFeed', 'getProfile', 'search', 'saveProfile', 'createPost',
    'session', 'connections', 'approve', 'privacy', 'verify', 'accounts', 'switch',
    'story', 'stories', 'storySeen', 'storyViewers', 'send', 'inbox', 'chat', 'clearChat', 'live', 'liveSay', 'relay',
    'like', 'getComments', 'addComment', 'delete', 'follow',
}

for i = 1, #ENDPOINTS do
    local name = ENDPOINTS[i]
    ---@param data table
    ---@param cb SYNuiReply
    RegisterNUICallback('framez:' .. name, function(data, cb)
        if name == 'createPost' and type(data) == 'table' and data.shareLocation == true then
            data.street = GetPhoneStreet(GetEntityCoords(cache.ped))
        end
        local ok, response = pcall(lib.callback.await, 'SY_SmartPhone:server:framez:' .. name, false, data)
        cb(ok and type(response) == 'table' and response or { ok = false })
    end)
end

---@param payload table
RegisterNetEvent('SY_SmartPhone:client:framez:live', function(payload)
    SendNUIMessage({action='framez:live', data=payload})
end)
