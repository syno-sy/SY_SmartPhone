---@alias SYPhoneNumber string|number

---@alias SYNuiReply fun(response: any)

---@class SYCharacter
---@field grade number
---@field role string
---@field salary number
---@field identifier string Character key used by vehicles and invoices.
---@field name string
---@field job string Active job key.
---@field label string
---@field boss boolean
---@field duty boolean

---@class SYBillingAccess
---@field player SYCharacter
---@field owner string
---@field job string
---@field label string
---@field boss boolean
---@field company boolean
---@field individual? boolean
---@field admin boolean

---@class SYGarageReservation
---@field system? table
---@field owner string Original character to restore on failure.
---@field parked string|number Previous state or garage name.

---@class SYPhoneRow
---@field setup_finish? integer|boolean
---@field emailpassword? string
---@field securityanswer? string
---@field ringtones? string|table
---@field myapps? string|table
---@field id integer
---@field owner? string
---@field phone_number? string
---@field email? string
---@field settings? string|table

---@class SYBatteryState
---@field key? string
---@field level number
---@field charging boolean
---@field drainAcc number
---@field vehicleAcc number
---@field bankAcc number
---@field bankLeft number
---@field dirty boolean

---@class SYPhoneState
---@field phoneCase? string
---@field Messages? table
---@field isOpen boolean
---@field isCameraOpen boolean
---@field IsDead boolean
---@field AnimationData table
---@field CallData table
---@field PlayerData table
---@field Contacts table[]
---@field RecentCalls table[]

---@class SYInventoryItem
---@field name string
---@field count integer
---@field slot? integer
---@field metadata table

---@class SYPhoneAccount
---@field name string
---@field avatar string
---@field number string
---@field mail string

---@class SYService
---@field name string
---@field category string
---@field icon string
---@field color string
---@field x number
---@field y number

---@class SYPhoneFormat
---@field type string
---@field separator string
---@field pattern string
---@field digitGroups integer[]

---@class SYBankRules
---@field OverdueDate integer Days before a bill doubles.
---@field MaxInstallments integer
---@field MaxInstallmentIntervalDays integer
---@field TaxRate number Fraction added at payment.
---@field DisableTaxesJobs string[]
---@field CommissionSystem { enabled: boolean, jobs: table<string, number> }
---@field DefaultTaxes table

-- Helpers for every client and server file. Shared scripts load first, so the
-- framework modules can use them too. Reuse these instead of writing local copies.

-- Metres: how close a player must be for SDrop (contact and photo sharing).
---@type number
SHARE_NEARBY_RANGE = 10.0

--- Trimmed text of a value (numbers become text), or nil when empty.
---@param value any
---@return string?
function ToCleanString(value)
    if value == nil then return nil end
    local text = tostring(value):gsub('^%s+', ''):gsub('%s+$', '')
    return text ~= '' and text or nil
end

--- ToCleanString, cut to `maxLen` characters.
---@param value any
---@param maxLen? integer Maximum byte length.
---@return string?
function ToOptionalString(value, maxLen)
    local text = ToCleanString(value)
    if text and type(maxLen) == 'number' and maxLen > 0 and #text > maxLen then
        text = text:sub(1, maxLen)
    end
    return text
end

--- Like ToOptionalString, but only strings count: settings and database fields.
---@param value any
---@param maxLen? integer Maximum byte length.
---@return string?
function ToStrictString(value, maxLen)
    if type(value) ~= 'string' then return nil end
    return ToOptionalString(value, maxLen)
end

--- A function, or a function from another resource: those arrive as tables with __call
--- (an ESX xPlayer's methods, for one), so `type(f) == 'function'` misses them.
---@param value any
---@return boolean
function IsCallable(value)
    if type(value) == 'function' then return true end
    local meta = type(value) == 'table' and getmetatable(value)
    return type(meta) == 'table' and meta.__call ~= nil
end

--- A whole number of at least 1 (an id from the UI), or nil.
---@param value any
---@return integer?
function ToPositiveInt(value)
    local id = math.tointeger(tonumber(value))
    if id and id >= 1 then return id end
end

--- A boolean, a number (not 0) or 'true'/'false'/'1'/'0'; anything else gives `fallback`.
---@param value any
---@param fallback? boolean
---@return boolean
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
---@param value any
---@return string?
function ToPhoneKey(value)
    local text = ToCleanString(value)
    if not text then return nil end
    local digits = text:gsub('%D', '')
    return digits ~= '' and digits or text
end

--- A sound volume within 0–1; a missing value is 0.5.
---@param volume number|string|nil
---@return number
function ClampVolume(volume)
    local value = tonumber(volume) or 0.5
    return math.min(1, math.max(0, value))
end

--- A configurable SQL table name: letters, digits and underscores only, else `fallback`.
---@param value any
---@param fallback string
---@return string
function SanitizeTableName(value, fallback)
    if type(value) ~= 'string' or value == '' then return fallback end
    if value:match('^[%w_]+$') then return value end
    print(('[SY_SmartPhone] Invalid table name "%s". Using fallback "%s".'):format(value, fallback))
    return fallback
end

--- A number plate without spaces, in capitals, for comparing plates.
---@param plate any
---@return string
function PlateKey(plate)
    return (tostring(plate or ''):gsub('%s+', ''):upper())
end

--- A plain https:// link with no spaces, quotes or angle brackets.
---@param value any
---@return boolean
function IsHttpsUrl(value)
    return type(value) == 'string' and value:match('^https://[^%s"\'<>]+$') ~= nil
end

--- Server: the player's `license:` identifier, the fallback when the framework has none.
---@param src integer Server player ID.
---@return string?
function GetLicenseIdentifier(src)
    for _, identifier in ipairs(GetPlayerIdentifiers(src)) do
        if identifier:find('license:', 1, true) == 1 then return identifier end
    end
    return nil
end

-- Phone items (Config.ItemName, Config.Android.Items and Config.PhoneCases.items).

---@return table<string,string>
local function androidItems()
    return Config.Android and Config.Android.Items or {}
end

--- True when an inventory item with this name works as a phone.
---@param name string
---@return boolean
function IsPhoneItem(name)
    if not name then return false end
    if name == Config.ItemName then return true end
    if androidItems()[name] ~= nil then return true end
    if Config.PhoneCases and Config.PhoneCases.enable and Config.PhoneCases.items then
        return Config.PhoneCases.items[name] ~= nil
    end
    return false
end

--- Whether a name is a case colour of Config.PhoneCases.items (such as 'mint').
---@param name unknown
---@return boolean
function IsPhoneCase(name)
    if type(name) ~= 'string' or name == 'default' or not Config.PhoneCases then return false end
    for _, caseName in pairs(Config.PhoneCases.items or {}) do
        if caseName == name then return true end
    end
    return false
end

--- Players pick their case colour in Settings: cases are on but no phone item is needed to give one.
---@return boolean
function PhoneCaseChoosable()
    return Config.PhoneCases ~= nil and Config.PhoneCases.enable == true and not Config.ItemRequired
end

--- The case colour a phone item gives, or nil when cases are off or the item has none.
---@param name? string
---@return string?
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
---@return string[]
function GetPhoneItemNames()
    local list, seen = {}, {}
    ---@param itemName string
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

--- Physical handset access requires all three switches.
---@return boolean
function TransferablePhones()
    return Config.UniquePhone == true and Config.ItemRequired == true and Config.AllowStolenPhones == true
end

VALET_SPAWN = {
  clearance = 5.0,
  nearby = { min = 8.0, max = 45.0 },
  driven = { min = 140.0, max = 240.0 },
}
