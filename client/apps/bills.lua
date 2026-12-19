for _, action in ipairs({ 'list', 'pay', 'manage' }) do
    local name = 'bills:' .. action
    ---@param data table
    ---@param cb SYNuiReply
    RegisterNUICallback(name, function(data, cb)
        local ok, result = pcall(lib.callback.await, 'SY_SmartPhone:server:' .. name, false, data)
        cb(ok and result or { ok = false })
    end)
end
