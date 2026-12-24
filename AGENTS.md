

<!-- graphify-rules-start (managed by `graphify init`) -->
## Use Graphify before grep

This repository is indexed by Graphify: a code graph over its call, dependency, and test structure, exposed through a connected Graphify MCP server. Before reaching for grep or reading files, use the Graphify tools your MCP client lists (their exact names and descriptions are in the server's tool list) for what the graph knows and a text search does not:

- find where a symbol, function, or class is defined (instead of grepping for it)
- understand how something works, or where a behavior is handled
- find who calls a function, or what it calls
- see what a change affects (its blast radius) and which tests cover it
- map a file's dependencies and dependents

Fall back to grep or file reads only for what the graph does not model: literal string or comment matches, non-indexed files, or reading a file you have already located. If no Graphify tools are listed, check the MCP server connection.
<!-- graphify-rules-end -->

# SY_SmartPhone: agent notes
The web UI has its own rules in `web/AGENTS.md`.

## Framework integration

Before changing a framework-dependent feature, consult [FRAMEWORKS.md](FRAMEWORKS.md). Follow the resource row to its adapter and check the linked ESX, Qbox or QBCore documentation against the installed version. Reuse existing helpers. Verify identity scope, permissions and persistence for each affected framework. Report untested paths explicitly and update the index when integration contracts change.

## Configuration

Keep settings in the matching file under `config/` listed in Readme.md. Initialize Config only in Config.lua and register new files explicitly in fxmanifest.lua before shared helpers. Every player downloads these scripts: never put a key, token, password or webhook there. Those go in `Secrets` (`server/functions.lua`), read from a server convar or the git-ignored `server/config_local.json`. Read a setting by its configured name; don't add aliases for it. The app list and App Store catalogue stay in `config/DefaultPhoneData.json` and `config/AppStore.json`, which the web build also reads.

## Lua annotations and validation

Apply these rules whenever you write or change Lua, across all supported frameworks.

- Follow the [ESX annotation guide](https://docs.esx-framework.org/en/tutorial/coding_practices/annotations). Document function and callback parameters and returns with `---@param` and `---@return`. Mark optional values accurately and reuse `---@class`, `---@field` and `---@alias` definitions for shared data.
- Keep code compatible with FiveM's Lua 5.4 runtime. Use natives available on the correct side (client or server). Keep editor-only declarations in `types/` outside the resource manifest.
- Before finishing, run `lua-language-server --check=. --checklevel=Warning` from the resource root using the project’s `.luarc.json`. Require zero warnings and errors. Fix the underlying code or types and declare only genuine runtime globals. Never suppress diagnostics or exclude files to hide warnings.
- If LuaLS cannot run, report the blocker and mark validation as incomplete.

## Reuse before you add Lua

Before writing a new Lua function, or the same check in a second handler, search `client/`, `server/`, `shared/` and `modules/` for code that already does it. Search for the behaviour as well as the name: `gsub('%D'`, `GetEntityCoords(`, `GetPlayerIdentifiers(`, `tonumber(volume)`. Reuse the helper or extend it. When one rule must hold in two places, write one helper and call it from both.

Shared helpers (shared scripts load first on both sides, before the framework modules):

| File | Helpers |
|------|---------|
| `shared/utils.lua` | `ToCleanString`, `ToOptionalString`, `ToStrictString` (strings only), `ToBoolean`, `ToPhoneKey`, `ClampVolume`, `SanitizeTableName`, `GetLicenseIdentifier`, `SHARE_NEARBY_RANGE`, `IsPhoneItem`, `GetPhoneCase`, `IsPhoneCase`, `PhoneCaseChoosable`, `GetPhoneItemNames` |
| `shared/apps.lua` | `Config.DefaultPhoneData`, `Config.AppStore` (read from `config/*.json`), `ResolvePhoneApp`, `PhoneNotificationsAllowed` |
| `shared/messages.lua` | `MessageTypes`, `MessageContentLimit`, `NormalizeLimit`, `NormalizeChannelType`, `NormalizeMessageType`, `NormalizeMessageFlag`, `NormalizeTimestamp` |
| `server/functions.lua` | `Secrets` (private keys, tokens and webhooks), `PhoneLog` (Discord logs), `PhoneTextBlocked` (word filter), `HttpRequestAwait` (an HTTP request that waits), `UrlEncode`, `PhoneRingtoneUrl` (a player's custom ringtone), `GetSourceByPhoneNumber`, `CanShareWith` (SDrop checks), `OfferSDrop` (ask the receiver to accept a share), `PhoneQuick` (Quick Controls), `TooSoon` (per-player throttle), `EnsureColumns` (add missing columns to old tables), `GetOwnPhoneKey` (the number to key saved data by; nil without one), `GetPhoneProfiles` (the Settings > Account name and photo of each number, for apps with no login of their own), `IsCaptureUrl` (a camera upload, safe to show others), `CaptureList` (a post's list of camera-upload photos), `PhoneCapture` (the camera upload behind one of the player's gallery items), `PhoneAttachment` (a chat GIF or gallery photo), `PhoneIsBlocked` (in `server/apps/phone.lua`) |
| `modules/inventory/server.lua` | `PhoneInventory` (items, metadata, remove, item pictures for every supported inventory) |
| `modules/garage/server.lua` | `PhoneGarage` (a player's cars, take one out, park one that is out, server spawn, for every supported garage) |
| `modules/voice/client.lua` | `PhoneVoice` (join and leave calls, talking, mute one caller, call volume) |
| `modules/weather/client.lua` | `PhoneWeather` (the weather and region for the Weather app) |
| `client/functions.lua` | `EnsurePhoneData`, `SyncSelfPhoneData`, `GenerateNotificationId`, `GetPhoneZone` |
| `client/client.lua` | `SetPeekFocus` (cursor on a peeking phone, e.g. an SDrop request) |
| `client/ui/ui.lua` | `phoneNotification(title, message, app, iconUrl, idPrefix)` |
| `client/apps/phone.lua` | `GetPhoneContactName` |

A file may keep a short local alias (`local toCleanString = ToCleanString`) so its call sites stay short. It must not keep its own copy of the body.

