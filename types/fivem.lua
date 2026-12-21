---@meta

---@return integer
function GetMillisecondsPerGameMinute() end

---@param ped integer
---@return boolean
function IsPedCuffed(ped) end

---@class vector3
---@field x number
---@field y number
---@field z number
---@operator sub(vector3): vector3
---@operator add(vector3): vector3
---@operator mul(number): vector3
---@operator len: number

---@param t table
function table.wipe(t) end

---@param entity integer
---@param bucket integer
function SetEntityRoutingBucket(entity,bucket) end

---@param entity integer
function DeleteEntity(entity) end

---@return integer,integer,number
function GetWeatherTypeTransition() end

---@param vehicle integer
---@param window integer
---@return boolean
function IsVehicleWindowIntact(vehicle, window) end

---@param entity integer
---@return vector3
function GetEntityVelocity(entity) end
