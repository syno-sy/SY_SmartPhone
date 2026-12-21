-- The FiveM client reports 'fivem' (RedM: 'redm'), not 'gta5'.
local gta = GetGameName() ~= 'redm'

---@param data table
---@param cb SYNuiReply
RegisterNUICallback('widgets:read', function(data, cb)
    local result = {}
    if gta and type(data) == 'table' and data.weather == true and cache.ped then
        result.weather = PhoneWeather.read(cache.ped)
    end
    cb(result)
end)
