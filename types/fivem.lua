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

---@return integer[]
function GetAllPeds() end

---@param entity integer
---@return integer
function GetEntityRoutingBucket(entity) end

---@param blip integer
---@param enabled boolean
function SetBlipRoute(blip, enabled) end

---@param blip integer
---@param colour integer
function SetBlipRouteColour(blip, colour) end

---@param x number
---@param y number
---@param z number
---@param radius number
---@return boolean
function IsAnyVehicleNearPoint(x, y, z, radius) end

---@param x number
---@param y number
---@param z number
---@param radius number
---@return boolean
function IsAnyPedNearPoint(x, y, z, radius) end
