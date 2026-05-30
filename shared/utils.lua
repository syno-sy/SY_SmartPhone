---@class Utils
--- Shared helper functions used across both client and server scripts.
--- This file is loaded as a `shared_script` (see fxmanifest.lua -> `shared/**/*`),
--- so the `Utils` table is available in every Lua VM of this resource.
Utils = Utils or {}

--- Trim surrounding whitespace and coerce a value to a non-empty string.
---@param value any
---@return string|nil # the cleaned string, or nil when empty/absent
function Utils.ToCleanString(value)
    if value == nil then
        return nil
    end

    local text = tostring(value):gsub('^%s+', ''):gsub('%s+$', '')
    if text == '' then
        return nil
    end

    return text
end

--- Like `Utils.ToCleanString` but optionally clamps the result to `maxLen` chars.
---@param value any
---@param maxLen number|nil
---@return string|nil
function Utils.ToOptionalString(value, maxLen)
    local text = Utils.ToCleanString(value)
    if not text then
        return nil
    end

    if type(maxLen) == 'number' and maxLen > 0 and #text > maxLen then
        text = text:sub(1, maxLen)
    end

    return text
end

--- Reduce a phone number to a comparable key (digits only when possible).
---@param value any
---@return string|nil
function Utils.ToPhoneKey(value)
    local text = Utils.ToCleanString(value)
    if not text then
        return nil
    end

    local digitsOnly = text:gsub('%D', '')
    if digitsOnly ~= '' then
        return digitsOnly
    end

    return text
end

--- Validate a SQL table name, falling back to a safe default when invalid.
---@param value any
---@param fallback string
---@return string
function Utils.SanitizeTableName(value, fallback)
    if type(value) ~= 'string' or value == '' then
        return fallback
    end

    if value:match('^[%w_]+$') then
        return value
    end

    print(('[SY_SmartPhone] Invalid table name "%s". Using fallback "%s".'):format(value, fallback))
    return fallback
end

--- Coerce a loosely-typed value (boolean/number/string) into a boolean.
---@param value any
---@param fallback boolean|nil # returned when the value is not interpretable
---@return boolean
function Utils.NormalizeBoolean(value, fallback)
    if value == true then
        return true
    end

    if value == false then
        return false
    end

    if value == nil then
        return fallback == true
    end

    local asNumber = tonumber(value)
    if asNumber ~= nil then
        return asNumber >= 1
    end

    local asText = Utils.ToCleanString(value)
    if asText then
        asText = asText:lower()
        if asText == '1' or asText == 'true' or asText == 'yes' or asText == 'on' then
            return true
        end
        if asText == '0' or asText == 'false' or asText == 'no' or asText == 'off' then
            return false
        end
    end

    return fallback == true
end

--- Clamp a numeric limit into [minValue, maxValue], flooring the result.
---@param value any
---@param minValue number|nil # defaults to 1
---@param maxValue number|nil # defaults to 100
---@param fallback number|nil # defaults to maxValue
---@return number
function Utils.NormalizeLimit(value, minValue, maxValue, fallback)
    local safeMin = tonumber(minValue) or 1
    local safeMax = tonumber(maxValue) or 100
    local safeFallback = tonumber(fallback) or safeMax

    local parsed = math.floor(tonumber(value) or safeFallback)
    if parsed < safeMin then
        parsed = safeMin
    elseif parsed > safeMax then
        parsed = safeMax
    end

    return parsed
end

--- Normalize a timestamp into an ISO-8601-ish string (using 'T' separator).
---@param value any
---@return string
function Utils.NormalizeTimestamp(value)
    local text = Utils.ToCleanString(value)
    if not text then
        return os.date('!%Y-%m-%dT%H:%M:%SZ')
    end

    if text:find('T', 1, true) then
        return text
    end

    return (text:gsub(' ', 'T', 1))
end

--- Clamp a number into the inclusive [min, max] range.
---@param value number
---@param min number
---@param max number
---@return number
function Utils.Clamp(value, min, max)
    if value < min then
        return min
    end
    if value > max then
        return max
    end
    return value
end

--- Sum the (non-negative) `unread` counts across a list of channels.
---@param channels table|nil
---@return number
function Utils.CountUnread(channels)
    if type(channels) ~= 'table' then
        return 0
    end

    local total = 0
    for i = 1, #channels do
        local channel = channels[i]
        local unread = channel and tonumber(channel.unread) or 0
        total = total + math.max(0, math.floor(unread or 0))
    end

    return total
end

return Utils
