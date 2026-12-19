-- Sounds the phone may play: the name is the file in web/sounds/ without ".mp3" ('wav': a .wav file).
-- Only these can be played, so a client cannot make others play arbitrary files.
---@type table<string,boolean|'wav'>
PhoneSounds = {
    phone_busy = 'wav', -- call announcements: the person called is busy, offline or unavailable
    phone_offline = 'wav',
    phone_unavailable = 'wav',
    phone_calling = true,
    phone_camera = true,
    phone_keypad = true,
    phone_lockscreen = true,
    phone_notification = true,
    phone_ringtone = true,
    phone_vibration = true,
}
