---@return table
exports('GetConfig', function()
    return Config
end)

---@return table
exports('GetCellTowers', function()
    return Config.CellTower and Config.CellTower.towers or {}
end)
