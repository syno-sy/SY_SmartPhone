-- Cell signal: 0-4 bars from the distance to the nearest tower, minus the worst
-- dead zone the player is in (Config.CellTower in config/CellTower.lua).

local config = Config.CellTower
if not config or not config.enable then return end

local towers = config.towers or {}
local deadZones = config.deadZones or {}
local map = config.map or {}

---@param distance number
---@return number
local function barsForDistance(distance)
    for level = 4, 1, -1 do
        if distance <= config.bars[level] then return level end
    end

    return 0
end

--- The worst dead zone the player is in, and the interior they stand in (0 outside).
--- An "mlo" zone matches that interior by its origin (x, y only: some entries list z as 0).
---@param ped integer
---@param coords vector3 World coordinates.
---@return table? zone, integer interior, vector3? origin
local function deadZoneAt(ped, coords)
    local interior = GetInteriorFromEntity(ped)
    local origin = interior ~= 0 and GetInteriorInfo(interior) or nil

    local worst
    for _, zone in ipairs(deadZones) do
        local inside = false
        if zone.type == 'mlo' then
            inside = origin ~= nil
                and math.abs(zone.origin[1] - origin.x) < 1.0
                and math.abs(zone.origin[2] - origin.y) < 1.0
        elseif zone.type == 'sphere' then
            inside = #(coords - zone.center) <= zone.radius
        end

        if inside and (not worst or zone.penalty > worst.penalty) then worst = zone end
    end

    return worst, interior, origin
end

local lastDebugInterior

--- With config.debug: how the level was worked out, and an unlisted interior ready to paste.
---@param level number
---@param nearest number
---@param zone? table
---@param interior integer
---@param origin? vector3
local function debugSignal(level, nearest, zone, interior, origin)
    print(('[SY_SmartPhone] signal %d bars, nearest tower %.0f m, dead zone: %s'):format(
        level, nearest, zone and ('%s (-%d)'):format(zone.name or zone.type, zone.penalty) or 'none'))

    if origin and interior ~= 0 and not zone and interior ~= lastDebugInterior then
        print(('[SY_SmartPhone] interior not in deadZones: { type = "mlo", origin = { %.4f, %.4f, %.4f }, penalty = 2, name = "" },')
            :format(origin.x, origin.y, origin.z))
    end
    lastDebugInterior = interior
end

---@return number
local function signalLevel()
    local ped = PlayerPedId()
    local coords = GetEntityCoords(ped)

    local nearest = math.huge
    for i = 1, #towers do
        local distance = #(coords - towers[i])
        if distance < nearest then nearest = distance end
    end

    local zone, interior, origin = deadZoneAt(ped, coords)
    local level = math.max(0, barsForDistance(nearest) - (zone and zone.penalty or 0))

    if config.debug then debugSignal(level, nearest, zone, interior, origin) end
    return level
end

CreateThread(function()
    local sent
    local wasOpen = false

    while true do
        local level = signalLevel()
        local open = PhoneData.isOpen == true

        -- Also resend on open, in case the page missed an earlier update while it loaded.
        if level ~= sent or (open and not wasOpen) then
            sent = level
            SendNUIMessage({ action = 'signalUpdate', data = level })
            SendNUIMessage({ action = 'signalRules', data = config.apps or {} })
        end

        wasOpen = open
        Wait(config.checkInterval or 2000)
    end
end)

-- Map overlays ----------------------------------------------------------------

local blips = {}

---@param blip integer
---@param label string
local function nameBlip(blip, label)
    BeginTextCommandSetBlipName('STRING')
    AddTextComponentSubstringPlayerName(label)
    EndTextCommandSetBlipName(blip)
end

---@param x number
---@param y number
---@param z number
---@param sprite integer
---@param colour integer
---@param label string
local function addIcon(x, y, z, sprite, colour, label)
    local blip = AddBlipForCoord(x, y, z)
    SetBlipSprite(blip, sprite)
    SetBlipColour(blip, colour)
    SetBlipScale(blip, 0.6)
    SetBlipAsShortRange(blip, true)
    nameBlip(blip, label)
    blips[#blips + 1] = blip
end

---@param x number
---@param y number
---@param z number
---@param radius number
---@param colour integer
local function addRing(x, y, z, radius, colour)
    local blip = AddBlipForRadius(x, y, z, radius)
    SetBlipColour(blip, colour)
    SetBlipAlpha(blip, 60)
    blips[#blips + 1] = blip
end

---@param showTowers boolean
---@param showCoverage boolean
---@param showDeadZones boolean
local function showOverlays(showTowers, showCoverage, showDeadZones)
    local sprite = map.blipSprite or 459
    local colour = map.blipColour or 3

    for _, tower in ipairs(towers) do
        if showTowers then addIcon(tower.x, tower.y, tower.z, sprite, colour, Locale.t('signal.towerBlip')) end
        if showCoverage then addRing(tower.x, tower.y, tower.z, config.bars[1], colour) end
    end

    if not showDeadZones then return end

    for _, zone in ipairs(deadZones) do
        local center = zone.type == 'sphere' and zone.center
            or vector3(zone.origin[1], zone.origin[2], zone.origin[3])
        addIcon(center.x, center.y, center.z, sprite, 1, zone.name or Locale.t('signal.deadZoneBlip'))
        addRing(center.x, center.y, center.z, zone.radius or 60.0, 1)
    end
end

--- Dismiss the signal overlays.
local function hideOverlays()
    for i = 1, #blips do
        RemoveBlip(blips[i])
    end
    table.wipe(blips)
end

showOverlays(map.blip, map.coverage, map.deadzones)

if config.command then
    RegisterCommand(config.command, function()
        if #blips > 0 then
            hideOverlays()
        else
            showOverlays(true, true, true)
        end
    end, false)
end

---@param resource string
AddEventHandler('onResourceStop', function(resource)
    if resource == GetCurrentResourceName() then hideOverlays() end
end)
