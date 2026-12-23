-- Notification settings, custom ringtones and sounds.

Config.Notifications       = {

    Enabled = true,

    MaxDistance = 10.0,

    NearbyVolumeMultiplier = 0.6,

    NearbyVolumeCap = 0.30,

    -- Other players' ringing phones while you are on a call play at this share of their volume.
    DuckLowerLevel = 0.15,

    RingtoneTtl = 60,

    -- How often (ms) a nearby ringing phone's volume, side and muffle are updated.
    DistanceCheckInterval = 1000,

    -- A phone ringing through a car's body sounds muffled: a low-pass filter at LowpassCutoff Hz.
    LowpassEnabled = true,

    LowpassCutoff = 1400,

    MuffleInVehicle = true,

    -- A nearby phone sounds from its side (left or right).
    SpatialEnabled = true,
}

-- Players can add ringtones from https MP3 links (Settings > Ringtones); nearby players hear them.
Config.CustomMp3           = true

Config.Sounds = {
    ringtoneVolume = 0.5,  -- 0.0 – 1.0, your own phone ringing
    dialToneVolume = 0.25, -- while your outgoing call rings
}
