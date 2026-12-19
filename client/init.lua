Locale.Load()

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('loadLocale', function(data, cb)
    local language = type(data) == 'table' and data.language or nil
    if type(language) ~= 'string' then
        language = nil
    end

    local languages = { 'en' }
    local seen = { en = true }
    for _, code in ipairs({ 'nl', 'pl', 'tr', Config.Locale or 'en', language or 'en' }) do
        if not seen[code] and Locale.Read(code) then
            languages[#languages + 1] = code
            seen[code] = true
        end
    end

    cb({ translations = Locale.Load(language), languages = languages })
end)
