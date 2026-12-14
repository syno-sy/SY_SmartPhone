ServerConfig.Upload = {
    enabled = true,
    presignedEndpoint = 'https://api.fivemanage.com/api/v3/file/presigned-url',
    maxSizeMB = { image = 25, video = 25, audio = 15 },
    expiresSeconds = 120,
    timeoutMs = 8000,
    cooldownMs = 2000,
}
