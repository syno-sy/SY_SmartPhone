-- Message formats used by both the client and the server, so they accept the same data.

---@type table<string,boolean>
MessageTypes = {
    text = true,
    media = true,
    audio = true,
    file = true,
    audiofile = true,
    contact = true,
    location = true,
    money = true,
    notes = true
}

local TEXT_CONTENT_LIMIT = 3000
-- Voice notes are stored inline as base64 audio, which needs far more room than text.
local AUDIO_CONTENT_LIMIT = 60000

--- Longest content a message of this type may have.
---@param messageType string
---@return number
function MessageContentLimit(messageType)
    return messageType == 'audio' and AUDIO_CONTENT_LIMIT or TEXT_CONTENT_LIMIT
end

--- A whole number within min–max; missing or not a number gives `fallback`.
---@param value any
---@param minValue integer
---@param maxValue integer
---@param fallback integer
---@return number
function NormalizeLimit(value, minValue, maxValue, fallback)
    local safeMin = tonumber(minValue) or 1
    local safeMax = tonumber(maxValue) or 100
    local parsed = math.floor(tonumber(value) or tonumber(fallback) or safeMax)
    return math.min(safeMax, math.max(safeMin, parsed))
end

--- 'group' or 'private'.
---@param value any
---@return 'group'|'private'
function NormalizeChannelType(value)
    local text = ToCleanString(value)
    return text and text:lower() == 'group' and 'group' or 'private'
end

--- A known message type, else 'text'.
---@param value any
---@return string
function NormalizeMessageType(value)
    local text = ToCleanString(value)
    text = text and text:lower()
    return MessageTypes[text] and text or 'text'
end

--- Database flags: true, a number of 1 or more, or 'true'/'yes'/'on'/'1'.
---@param value any
---@return boolean
function NormalizeMessageFlag(value)
    if value == true then return true end
    if value == false or value == nil then return false end

    local asNumber = tonumber(value)
    if asNumber ~= nil then return asNumber >= 1 end

    local text = ToCleanString(value)
    text = text and text:lower()
    return text == 'true' or text == 'yes' or text == 'on'
end

--- A database time as ISO text ("2026-12-09T10:00:00"); missing gives now (UTC).
---@param value any
---@return string
function NormalizeTimestamp(value)
    -- oxmysql returns DATETIME columns as epoch milliseconds.
    local text = type(value) ~= 'number' and ToCleanString(value)
    if not text then
        local seconds = type(value) == 'number' and math.floor(value / 1000) or os.time()
        return os.date('!%Y-%m-%dT%H:%M:%SZ', seconds) --[[@as string]]
    end
    if text:find('T', 1, true) then return text end
    return (text:gsub(' ', 'T', 1))
end
