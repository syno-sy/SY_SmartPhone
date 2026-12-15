-- Helpers for every client and server file. Shared scripts load first, so the
-- framework modules can use them too. Reuse these instead of writing local copies.

-- Metres: how close a player must be for SDrop (contact and photo sharing).
SHARE_NEARBY_RANGE = 10.0

--- Trimmed text of a value (numbers become text), or nil when empty.
function ToCleanString(value)
    if value == nil then return nil end
    local text = tostring(value):gsub('^%s+', ''):gsub('%s+$', '')
    return text ~= '' and text or nil
end

--- ToCleanString, cut to `maxLen` characters.
function ToOptionalString(value, maxLen)
    local text = ToCleanString(value)
    if text and type(maxLen) == 'number' and maxLen > 0 and #text > maxLen then
        text = text:sub(1, maxLen)
    end
    return text
end

--- Like ToOptionalString, but only strings count: settings and database fields.
function ToStrictString(value, maxLen)
    if type(value) ~= 'string' then return nil end
    return ToOptionalString(value, maxLen)
end

--- A boolean, a number (not 0) or 'true'/'false'/'1'/'0'; anything else gives `fallback`.
function ToBoolean(value, fallback)
    if type(value) == 'boolean' then return value end
    if type(value) == 'number' then return value ~= 0 end
    if type(value) == 'string' then
        local lowered = value:lower()
        if lowered == 'true' or lowered == '1' then return true end
        if lowered == 'false' or lowered == '0' then return false end
    end
    return fallback == true
end

--- The digits of a phone number, so "555-0101" and "5550101" match. A number with no digits stays as text.
function ToPhoneKey(value)
    local text = ToCleanString(value)
    if not text then return nil end
    local digits = text:gsub('%D', '')
    return digits ~= '' and digits or text
end

--- A sound volume within 0–1; a missing value is 0.5.
function ClampVolume(volume)
    local value = tonumber(volume) or 0.5
    return math.min(1, math.max(0, value))
end

--- A configurable SQL table name: letters, digits and underscores only, else `fallback`.
function SanitizeTableName(value, fallback)
    if type(value) ~= 'string' or value == '' then return fallback end
    if value:match('^[%w_]+$') then return value end
    print(('[SY_SmartPhone] Invalid table name "%s". Using fallback "%s".'):format(value, fallback))
    return fallback
end

--- Server: the player's `license:` identifier, the fallback when the framework has none.
function GetLicenseIdentifier(src)
    for _, identifier in ipairs(GetPlayerIdentifiers(src)) do
        if identifier:find('license:', 1, true) == 1 then return identifier end
    end
    return nil
end

-- Phone items (Config.ItemName, Config.Android.Items and Config.PhoneCases.items).

local function androidItems()
    return Config.Android and Config.Android.Items or {}
end

--- True when an inventory item with this name works as a phone.
function IsPhoneItem(name)
    if not name then return false end
    if name == Config.ItemName then return true end
    if androidItems()[name] ~= nil then return true end
    if Config.PhoneCases and Config.PhoneCases.enable and Config.PhoneCases.items then
        return Config.PhoneCases.items[name] ~= nil
    end
    return false
end

--- The case colour a phone item gives, or nil when cases are off or the item has none.
function GetPhoneCase(name)
    if not name or not Config.PhoneCases or not Config.PhoneCases.enable then return nil end
    local items = Config.PhoneCases.items or {}
    local mapped = items[name] or androidItems()[name]
    if mapped then
        if mapped == 'default' and Config.PhoneCases.default and Config.PhoneCases.default ~= 'default' then
            return Config.PhoneCases.default
        end
        return mapped
    end
    for _, caseName in pairs(items) do
        if caseName == name then return name end
    end
    return nil
end

--- Every item name that works as a phone, without duplicates.
function GetPhoneItemNames()
    local list, seen = {}, {}
    local function add(itemName)
        if itemName and not seen[itemName] then
            list[#list + 1] = itemName
            seen[itemName] = true
        end
    end
    add(Config.ItemName)
    for itemName in pairs(androidItems()) do add(itemName) end
    if Config.PhoneCases and Config.PhoneCases.enable and Config.PhoneCases.items then
        for itemName in pairs(Config.PhoneCases.items) do add(itemName) end
    end
    return list
end
