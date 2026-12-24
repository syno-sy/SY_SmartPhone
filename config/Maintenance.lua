-- Data cleanup and Discord logging.

-- ─────────────────────────────────────────────────────────────────────────────
-- DATA CLEANUP
-- Old rows the server deletes on a timer.
-- ─────────────────────────────────────────────────────────────────────────────
Config.Cleanup = {
    Enabled = true,
    IntervalHours = 24,
    BatchSize = 250,
    -- Zero disables a rule. Positive values are retention periods in days.
    Rules = { notifications = 30, voicemails = 0 },
}

-- ─────────────────────────────────────────────────────────────────────────────
-- DISCORD LOGS
-- Each webhook URL is private: server convar sy_phone_log_<category>,
-- for example sy_phone_log_message (or webhooks.<category> in server/config_local.json).
-- ─────────────────────────────────────────────────────────────────────────────
Config.DiscordLogs = {
    enabled = true,
    defaultUsername = 'SY SmartPhone',
    categories = {
        message = true,
        framez = true,
        sparkd = true,
        chirp = true,
        shade = true,
        huddle = true,
        bank = true,
        camera = true,
        valet = true,
        news = true,
    },
}
