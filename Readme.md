# SY_SmartPhone

A modern smartphone for FiveM roleplay servers, supporting ESX, QBCore and Qbox.

📖 **[Documentation](https://sy-docs.vercel.app/docs/smartphone/)**: installation, configuration and integrations.

## Preview

<p align="center">
  <img src=".github/preview/lock-screen.png" alt="Lock screen" width="180">
  <img src=".github/preview/home-screen.webp" alt="Home screen" width="180">
  <img src=".github/preview/messages.png" alt="Messages app" width="180">
  <img src=".github/preview/banking.png" alt="Banking app" width="180">
  <img src=".github/preview/weather.png" alt="Weather app" width="180">
</p>

## Configuration

Start with [Config.lua](config/Config.lua). FiveM loads the following files in order before the shared helpers. Restart the resource after editing Lua settings.

| File | Settings |
|---|---|
| [Config.lua](config/Config.lua) | Framework, inventory, models, permissions, housing and disabled apps |
| [Phone.lua](config/Phone.lua) | Device ownership, accounts, number formats, profile images, Face Pass and battery |
| [Apps.lua](config/Apps.lua) | Job, Services, Clock, Health, Browser, Weather, Events, Calendar, Maps and Cards |
| [Social.lua](config/Social.lua) | Fetch, Shade, Huddle, Chirp and News |
| [Valet.lua](config/Valet.lua) | Garage integration, delivery and fees |
| [Bank.lua](config/Bank.lua) | Transfer limits and banking settings |
| [Billing.lua](config/Billing.lua) | Invoices, VAT, commissions and recurring taxes |
| [Media.lua](config/Media.lua) | Camera, uploads, video calls, voicemail, GIFs and music |
| [Notifications.lua](config/Notifications.lua) | Notification settings, custom ringtones and sounds |
| [Maintenance.lua](config/Maintenance.lua) | Data cleanup and Discord logging |
| [Moderation.lua](config/Moderation.lua) | Word lists and per-app filtering. Load after Apps and Social |
| [CellTower.lua](config/CellTower.lua) | Signal strength, dead zones and tower coordinates |

The app registry and store catalogue remain in [DefaultPhoneData.json](config/DefaultPhoneData.json) and [AppStore.json](config/AppStore.json). Rebuild the web UI after changing the default avatar or number format in Phone.lua. Run `pnpm icons` before building if you add new icon names.

Players download the shared configuration. Keep private values in server convars in `server.cfg` before `ensure SY_SmartPhone`.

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

## License

SY_SmartPhone is licensed under the [GNU General Public License v3.0](LICENSE). You may use, modify and share it, but modified versions you distribute must also be released under GPL-3.0 with their source code.
