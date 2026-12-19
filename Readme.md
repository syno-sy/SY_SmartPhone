# SY_SmartPhone

# WIP

[Framework integration and development guide](FRAMEWORKS.md) covers ESX, Qbox, QBCore and per-resource verification.

## Configuration

All settings are in [config/Config.lua](config/Config.lua). Players download that file, so
private values are server convars instead (set them in `server.cfg`, before `ensure SY_SmartPhone`):

| Convar | Used for |
|---|---|
| `sy_phone_fivemanage_token` | Camera uploads (FiveManage) |
| `sy_phone_cloudflare_key_id`, `sy_phone_cloudflare_api_token` | Video calls through Cloudflare TURN |
| `sy_phone_coturn_username`, `sy_phone_coturn_credential` | Video calls through your own coturn server |
| `sy_phone_tenor_key` or `sy_phone_giphy_key` | GIF search in Messages |
| `sy_phone_google_key` | Google search in the Browser (with `Config.Browser.GoogleCX`) |
| `sy_phone_log_message`, `sy_phone_log_framez`, `sy_phone_log_bank`, `sy_phone_log_camera`, `sy_phone_log_valet` | Discord log webhooks |

On a local server the same values can go in the git-ignored `server/config_local.json`
(`uploadToken`, `keyId`, `apiToken`, `coturnUsername`, `coturnCredential`, `tenorKey`,
`giphyKey`, `googleKey`, and `webhooks` with one entry per log category). A convar overrides the file.

Admins skip phone passcodes when `Config.AdminBypassLock` is on and they have the ACE:
`add_ace group.admin sy_phone.admin allow`.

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
