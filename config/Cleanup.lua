Config.Cleanup = {
    Enabled = true,
    IntervalHours = 24,
    BatchSize = 250,
    -- Zero disables a rule. Positive values are retention periods in days.
    Rules = { notifications = 30, voicemails = 0 },
}
