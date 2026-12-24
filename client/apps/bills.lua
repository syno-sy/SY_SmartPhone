for _, name in ipairs({ 'bills:list', 'bills:pay', 'bills:manage', 'jobby:request', 'sparkd:request', 'chirp:request', 'shade:request', 'huddle:request' }) do
    ---@param data table
    ---@param cb SYNuiReply
    RegisterNUICallback(name, function(data, cb)
        local ok, result = pcall(lib.callback.await, 'SY_SmartPhone:server:' .. name, false, data)
        cb(ok and result or { ok = false })
    end)
end
