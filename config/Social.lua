-- Fetch, Shade, Huddle, Chirp and News.

-- Fetch: buy-and-sell posts. A new post costs PostFee plus VAT from the bank; edits are free.
Config.Fetch               = {

    EnableBlackWord = true,

    PostFee = 500,

    VAT = 0.05,

    -- Category ids; each needs a 'fetch.category.<id>' entry in locales/en.json.
    Categories = { 'vehicles', 'items', 'property', 'services', 'ads' },

    MaxPhotos = 6,

    PostCooldownSeconds = 30,

    -- Posts older than this are deleted. 0 keeps them.
    ExpireDays = 7,
}

-- Shade: anonymous chat rooms joined by invite code.
Config.Shade               = {
    -- Rooms one phone can be in at once.
    MaxRooms = 20,

    -- Characters in one message.
    MessageLimit = 500,
}

-- Huddle: community servers with channels and roles, joined by invite code.
Config.Huddle                = {
    -- Servers one account can be in at once.
    MaxServers = 25,

    -- Channels and roles one server can have.
    MaxChannels = 20,
    MaxRoles = 10,

    -- Characters in one message.
    MessageLimit = 1000,
}

-- Chirp: short public posts. Verified badges need the ace `sy_phone.chirp.verify` (or the framework admin group).
Config.Chirp               = {

    PostLimit = 280,

    -- Accounts one phone can keep signed in and switch between.
    MaxAccounts = 3,

    -- Minutes a password reset code stays valid.
    ResetCodeMinutes = 10,
}

-- News: the city paper. Everyone reads; the jobs below publish, and admins too with AdminCanPost
-- (the ace `sy_phone.news.publish`, or the framework admin group).
Config.News              = {
    Jobs = { 'reporter' },

    AdminCanPost = true,

    MaxPhotos = 4,

    -- A breaking article notifies every online phone. Minutes between two breaking alerts per author.
    BreakingCooldownMinutes = 10,
}
