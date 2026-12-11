# SY_SmartPhone: agent notes

The web UI has its own rules in `web/AGENTS.md`.

## Reuse before you add Lua

Before writing a new Lua function, or the same check in a second handler, search `client/`, `server/`, `shared/` and `modules/` for code that already does it. Search for the behaviour as well as the name: `gsub('%D'`, `GetEntityCoords(`, `GetPlayerIdentifiers(`, `tonumber(volume)`. Reuse the helper or extend it. When one rule must hold in two places, write one helper and call it from both.

Shared helpers (shared scripts load first on both sides, before the framework modules):

| File | Helpers |
|------|---------|
| `shared/utils.lua` | `ToCleanString`, `ToOptionalString`, `ToStrictString` (strings only), `ToBoolean`, `ToPhoneKey`, `ClampVolume`, `SanitizeTableName`, `GetLicenseIdentifier`, `SHARE_NEARBY_RANGE` |
| `shared/messages.lua` | `MessageTypes`, `MessageContentLimit`, `NormalizeLimit`, `NormalizeChannelType`, `NormalizeMessageType`, `NormalizeMessageFlag`, `NormalizeTimestamp` |
| `server/functions.lua` | `GetSourceByPhoneNumber`, `CanShareWith` (SDrop checks), `OfferSDrop` (ask the receiver to accept a share), `PhoneQuick` (Quick Controls), `TooSoon` (per-player throttle), `EnsureColumns` (add missing columns to old tables), `PhoneIsBlocked` (in `server/apps/phone.lua`) |
| `client/functions.lua` | `EnsurePhoneData`, `SyncSelfPhoneData`, `GenerateNotificationId`, `GetPhoneZone` |
| `client/client.lua` | `SetPeekFocus` (cursor on a peeking phone, e.g. an SDrop request) |
| `client/ui/ui.lua` | `phoneNotification(title, message, app, iconUrl, idPrefix)` |
| `client/apps/phone.lua` | `GetPhoneContactName` |

A file may keep a short local alias (`local toCleanString = ToCleanString`) so its call sites stay short. It must not keep its own copy of the body.
