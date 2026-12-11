# SY_SmartPhone

# WIP

## In-game camera

Set a FiveManage API token with file upload access in the server configuration
before starting the phone. Use a server-only convar.

```cfg
set sy_phone_fivemanage_token "YOUR_FIVEMANAGE_TOKEN"
ensure SY_SmartPhone
```

Build the NUI with `pnpm build` from the `web` directory. The Camera app
captures WebP photos and silent WebM videos. Videos stop after 30 seconds.
Use Enter to take a photo or start and stop a recording, Up to flip the camera,
and Backspace to cancel.

The phone ships its own capture code. FiveManage hosts the uploads and Photos
stores their links in the existing gallery.


### Cloudflare TURN credentials

Set the server convars `sy_phone_cloudflare_key_id` and `sy_phone_cloudflare_api_token` for video calls. The resource also accepts `keyId` and `apiToken` in the ignored `server/config_local.json` file on a local server. Server convars override the local file.
