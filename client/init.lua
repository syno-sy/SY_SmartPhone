Locale.Load()

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('loadLocale', function(data, cb)
    local language = type(data) == 'table' and data.language or nil
    if type(language) ~= 'string' then
        language = nil
    end

    -- codes: the languages Settings offers; each one with a locales/<code>.json file becomes selectable.
    local offered = type(data) == 'table' and type(data.codes) == 'table' and data.codes or {}
    local codes = {}
    for i = 1, math.min(#offered, 30) do codes[i] = offered[i] end
    codes[#codes + 1] = Config.Locale or 'en'
    codes[#codes + 1] = language or 'en'

    local languages = { 'en' }
    local seen = { en = true }
    for _, code in ipairs(codes) do
        if type(code) == 'string' and not seen[code] and Locale.Read(code) then
            languages[#languages + 1] = code
            seen[code] = true
        end
    end

    cb({ translations = Locale.Load(language), languages = languages })
end)
