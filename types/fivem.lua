---@meta

---@class vector3
---@field x number
---@field y number
---@field z number
---@operator sub(vector3): vector3
---@operator add(vector3): vector3
---@operator mul(number): vector3
---@operator len: number

---Optional property provider used by billing.
---@type { getHomes: fun(self: table, identifier: string): table[]? }?
HousingService = nil

---@param t table
function table.wipe(t) end
