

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

## Reuse before you add Lua

Before writing a new Lua function, or the same check in a second handler, search `client/`, `server/`, `shared/` and `modules/` for code that already does it. Search for the behaviour as well as the name: `gsub('%D'`, `GetEntityCoords(`, `GetPlayerIdentifiers(`, `tonumber(volume)`. Reuse the helper or extend it. When one rule must hold in two places, write one helper and call it from both.

Shared helpers (shared scripts load first on both sides, before the framework modules):

| File | Helpers |
|------|---------|
| `shared/utils.lua` | `ToCleanString`, `ToOptionalString`, `ToStrictString` (strings only), `ToBoolean`, `ToPhoneKey`, `ClampVolume`, `SanitizeTableName`, `GetLicenseIdentifier`, `SHARE_NEARBY_RANGE` |
| `shared/messages.lua` | `MessageTypes`, `MessageContentLimit`, `NormalizeLimit`, `NormalizeChannelType`, `NormalizeMessageType`, `NormalizeMessageFlag`, `NormalizeTimestamp` |
| `server/functions.lua` | `GetSourceByPhoneNumber`, `CanShareWith` (SDrop checks), `OfferSDrop` (ask the receiver to accept a share), `PhoneQuick` (Quick Controls), `TooSoon` (per-player throttle), `EnsureColumns` (add missing columns to old tables), `GetOwnPhoneKey` (the number to key saved data by; nil without one), `IsCaptureUrl` (a camera upload, safe to show others), `PhoneIsBlocked` (in `server/apps/phone.lua`) |
| `client/functions.lua` | `EnsurePhoneData`, `SyncSelfPhoneData`, `GenerateNotificationId`, `GetPhoneZone` |
| `client/client.lua` | `SetPeekFocus` (cursor on a peeking phone, e.g. an SDrop request) |
| `client/ui/ui.lua` | `phoneNotification(title, message, app, iconUrl, idPrefix)` |
| `client/apps/phone.lua` | `GetPhoneContactName` |

A file may keep a short local alias (`local toCleanString = ToCleanString`) so its call sites stay short. It must not keep its own copy of the body.

