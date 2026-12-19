# SY_SmartPhone framework integration index

Use this page before changing a FiveM resource, framework adapter, database mapping or phone feature that reads player state. Follow the feature row to the code, open the matching framework reference, then run the relevant checks.

[Development setup](#development-setup) · [ESX](#esx) · [Qbox](#qbox) · [QBCore](#qbcore) · [Adapter API](#adapter-api) · [Resource checks](#resource-checks) · [Compatibility risks](#compatibility-risks) · [Verification record](#verification-record)

## Development setup

**Baseline checked 2026-12-19** in the active FiveM resource. [Config.Framework](config/Config.lua) selects `esx`. Local manifests report `es_extended` 1.16.3, `ox_lib` 3.42.2 and `oxmysql` 2.14.4. These are observations from disk. Verify the running versions separately. The Qbox and QBCore notes describe documentation and adapter code only.

1. Work from `D:\FivemServer\esx-server\server-data\resources\SY_SmartPhone`. Confirm the resource path and Git revision. Use separate test data for each framework. Changing one switch cannot convert existing player records.
2. Start with the [ESX development tutorial](https://docs.esx-framework.org/en/tutorial/developing). Its client, server, config and manifest roles correspond to [client](client/), [server](server/), [config/Config.lua](config/Config.lua) and [fxmanifest.lua](fxmanifest.lua). Shared validation belongs in [shared](shared/). Client commands and UI collect intent. Server handlers decide ownership, job permissions, charges and writes.
3. For VS Code, the tutorial recommends Lua Language Server, CfxLua and ESX VSCode. Check the workspace Lua settings before changing diagnostics. This workspace already declares `lib` and suppresses undefined globals. Prefer targeted globals or type definitions when adding API coverage. Keep ESX-only declarations out of shared QB code.
4. Check the selected core's own prerequisites and database recipe. Start the database connector, ox_lib, chosen core and required providers before the phone, respecting their dependency order. The manifest declares ox_lib and oxmysql. All three adapter files load, but only the exact configured string activates one. Check the **resource names** below against the server configuration. Avoid starting a second core to satisfy a missing export.
5. Keep public settings in [Config.lua](config/Config.lua). Store secrets in non-replicated server convars or the ignored server config described in [Readme](Readme.md). Shared Lua, client scripts, replicated convars and NUI assets are visible to players.
6. For a phone feature trace the path from [app registration](config/DefaultPhoneData.json) through [fetchNui](web/src/utils/fetchNui.ts), [UI forwarding](client/ui/ui.lua) or [client app scripts](client/apps/), [server callbacks](server/apps/) and the relevant adapter. Check [signal gating](web/src/stores/signal.ts) and [locale entries](locales/en.json). Reuse existing ox_lib callbacks. Validate the authenticated source, recipient, input, cooldown and permissions server-side. Recheck ownership after asynchronous operations before mutating state.

From the resource root, use the [web scripts](web/package.json) for the intended test.

```powershell
git rev-parse HEAD
git status --short
Set-Location web
pnpm run typecheck
pnpm run dev
```

Stop the dev server when done. Browser mocks cover the UI only. For a disposable production check run `pnpm exec vite build --outDir "$env:TEMP/sy-phone-check"` after typechecking. For an intentional game build, `pnpm run build` writes the manifest's web/build assets. `pnpm run start:game` watches and rewrites those assets. Test startup, character selection, reconnect and a phone-only restart on a development server. Check the server console, client F8 and NUI console independently.

## ESX

**Selector** `esx` · **Resource** `es_extended` · [Phone adapter](modules/Frameworks/esx/server.lua)

[Documentation home](https://docs.esx-framework.org/en) · [Developing scripts](https://docs.esx-framework.org/en/tutorial/developing) · [Server functions](https://docs.esx-framework.org/en/esx_core/es_extended/server/functions) · [xPlayer methods](https://docs.esx-framework.org/en/esx_core/es_extended/server/xplayer)

- The adapter obtains ESX via `exports['es_extended']:getSharedObject()`. Use `ESX.GetPlayerFromId(src)` server-side and handle a missing player. A shared unconditional ESX import would also run on the QB installations.
- [Client initialization](client/client.lua) listens for `esx:playerLoaded` and checks `ESX.GetPlayerData()` after five seconds for a restart while logged in. Confirm the phone opens once on both paths.
- Check the character identifier, configured `users.phone_number` column, generated number uniqueness and the bank account in `users.accounts`. Verify that formatting separators do not prevent lookup. Test two characters on one license.
- To verify against the installed 1.16.3 source, start in `[core]/es_extended/server/`. Inspect `modules/player/lookup.lua`, `modules/items/usable.lua`, `classes/player/job.lua` and `classes/player/accounts.lua`. Re-locate symbols if the installed version changes.

## Qbox

**Selector** `qbox` · **Resource** `qbx_core` · [Phone adapter](modules/Frameworks/qbox/server.lua)

[Convars and defaults](https://docs.qbox.re/resources/qbx_core/convars) · [Server exports](https://docs.qbox.re/resources/qbx_core/exports/server) · [Client exports](https://docs.qbox.re/resources/qbx_core/exports/client) · [Client events](https://docs.qbox.re/resources/qbx_core/events/client)

Use the native `exports.qbx_core:GetPlayer(src)` path. Check `PlayerData.citizenid`, `charinfo.phone`, active job and duty. The phone uses the documented `QBCore:Client:OnPlayerLoaded` event and a logged-in state fallback. The event name alone does not establish a bridge requirement. Confirm inventory removal with ox_inventory on this adapter.

Inspect the effective server.cfg and any included files **before** starting qbx_core. These are documented examples of defaults, not settings to paste over the server's policy.

| Convar | Documented default | What to verify |
|---|---|---|
| `setr qbx:enableBridge` | true | Native phone access and any QB-only companion scripts with the actual bridge setting |
| `set qbx:max_jobs_per_player` | 1 | Which job is active when listing Services staff |
| `set qbx:setjob_replaces` | true | Reassign a job and check that the previous staff queue is inaccessible |
| `set qbx:bucketLockdownMode` | inactive | Valet spawning in the configured routing bucket. Keep the server's protection policy |
| `setr qbx:enableVehiclePersistence` | false | Check delivery, storage and reconnect for duplicate vehicles |
| `setr qbx:vehiclePersistenceType` | semi | Check behavior with the configured mode if persistence is enabled |

## QBCore

**Selector** `qbcore` · **Resource** `qb-core` · [Phone adapter](modules/Frameworks/qbcore/server.lua)

[Documentation home](https://qbcore.net/docs) · [Development workflow](https://qbcore.net/docs/development) · [API index](https://qbcore.net/docs/api) · [Core functions](https://qbcore.net/docs/core/functions)

- Resolve `exports['qb-core']:GetCoreObject()` once in the adapter. Look up the server player using `QBCore.Functions.GetPlayer(src)`. Reject missing player data before using character fields.
- Check `PlayerData.charinfo`, `citizenid`, `license`, `job.onduty` and `money.bank` against the installed version. On character switching, verify that previous data is cleared. Retest `QBCore:Client:OnPlayerLoaded` and the `LocalPlayer.state.isLoggedIn` restart fallback.
- Verify the installed inventory exposes the expected item API. Check the actual return value of Player.Functions money and item mutations before reporting success.

## Adapter API

All entries below are server-side `Framework.*` functions. Add shared behavior to the adapters when possible. Reuse [SySmartPhone wrappers](server/functions.lua) for identity, names and numbers. Treat a raw player object as framework-specific.

| Phone operation | ESX path | QBCore path | Qbox path |
|---|---|---|---|
| GetPlayerObject | GetPlayerFromId | Functions.GetPlayer | GetPlayer export |
| GetPlayerIdentifier | xPlayer identifier | license | license |
| GetCharacterId | character identifier | citizenid | citizenid |
| GetPlayerName | xPlayer name | charinfo names | charinfo names |
| GetPhoneBySource | configured user column | charinfo.phone | charinfo.phone |
| GetBankBalance | getAccount('bank') | PlayerData.money.bank | PlayerData.money.bank |
| RemoveBankMoney / AddBankMoney | removeAccountMoney / addAccountMoney | Player.Functions.RemoveMoney / AddMoney | RemoveMoney / AddMoney exports |
| AddOfflineBankMoney | users.accounts JSON | players.money JSON | players.money JSON |
| RegisterUsableItem | ESX.RegisterUsableItem | Functions.CreateUseableItem | CreateUseableItem export |
| RemoveItem | xPlayer inventory | Player.Functions.RemoveItem | ox_inventory export |

## Resource checks

| Feature and source | Minimum in-game check |
|---|---|
| [Startup](client/client.lua), [identity and callbacks](server/functions.lua) | Fresh login, resource restart, character switch, missing account. Confirm the intended phone and no duplicate initialization. |
| [Inventory](modules/inventory/server.lua), [battery](server/battery.lua) | Verify Config.Inventory detection and Config.ItemName. Remove the phone, use one power bank, repeat with none. Verify one item consumed per successful charge. |
| [Voice](modules/voice/client.lua), [calls](server/apps/phone.lua) | Confirm Config.VoiceSettings.VoiceScript selects the intended provider. Test two players, mute, speaker and hangup. Recheck after disconnect. |
| [Weather](modules/weather/client.lua), [widgets](client/widgets.lua) | Compare location, weather and widget values with the server sync provider. |
| [Messages](server/apps/message.lua), [Fetch](server/apps/fetch.lua), [Events](server/apps/events.lua) | Check display names, listing fees and online/offline transfers. Reject insufficient funds. Force failed credit and verify refund exactly once. |
| [Garage](modules/garage/server.lua), [server Valet](server/apps/valet.lua), [client Valet](client/apps/valet.lua) | Compare owner and plate with the real schema. Test parked, out, impounded, unauthorized and failed delivery. Check properties and refund. |
| [Services](server/apps/services.lua) | Test customer, on-duty employee, off-duty employee and unrelated job. Confirm eligibility changes on job switch. Deny another customer's ticket. |
| [Bills](server/apps/bills.lua), [taxes](server/apps/billingTaxes.lua), [billing guide](BILLING.md) | Verify boss permissions, personal versus business ledger, payouts and tax owner keys on a disposable database. |
| [Mail](server/apps/mail.lua), [shared helpers](shared/utils.lua) | Test two accounts, offline delivery, lookup by number and deletion isolation. Check persisted records after reconnect. |

## Compatibility risks

### Ownership and job permissions

Use [common.lua](modules/Frameworks/common.lua) for character identity, job snapshots, society payouts and bank reversals. GetCharacterId returns the ESX character identifier or QB citizenid. Garage, Services and Bills use that key. GetCharacter reads the active job and grade. GetJobs uses ESX.GetJobs, QBCore.Shared.Jobs or [Qbox GetJobs](https://docs.qbox.re/resources/qbx_core/exports/shared).

Existing QB phone profile storage still uses license keys. Multiple characters on one license can share profile data. No existing ownership rows were migrated. Before introducing separate profiles, back up the tables, match each old owner and number to exactly one character, and review ambiguous records manually. Test restoration before changing saved keys.

### Providers and money

- Bills uses configured framework bank methods. SocietyAvailable and CreditSociety support esx_addonaccount for ESX and a running [qb-banking job account](https://docs.qbcore.org/qbcore-documentation/qbcore-resources/qb-banking) for QB installations. Other society providers need a dedicated adapter. The internal vault functions independently.
- GetPhoneBySource returns nil for missing numbers. Duplicate online matches are rejected. Offline credits normalize stored numbers and require exactly one matching row. RefundBank checks the character again if the original source has changed.
- The default offline path updates the framework's saved JSON. Concurrent login or save operations can still race a direct update. Test custom banking providers and disconnects separately. Framework debits and database writes cannot share a single SQL transaction.
- Garage restoration uses the original character and parked value. Qbox applies vehicle properties through lib.setVehicleProperties. Verify vehicle mods, fuel and spawn ownership with the installed garage and routing buckets.
- Client logout resets initialization, call and contact state. Confirm actual events on a character switch. Qbox uses [qbx_core:client:playerLoggedOut](https://docs.qbox.re/resources/qbx_core/events/client).

### Repeatable checks

From the resource root, run `lua tests/frameworks.lua` with Lua 5.4. The [test harness](tests/frameworks.lua) uses synthetic player objects, mock database methods, callbacks and exports. It exercises adapter selection, character ownership, garage take and restore, Services permissions, tax recipients, VAT, payment failure reversal, missing numbers and transfer failures. It never connects to a live server.

On 2026-12-19 these checks passed for all three simulated cores under Fengari. A separate disposable MariaDB 13.1 test executed the offline credit SQL against both database layouts and verified a single formatted match and duplicate rejection. Live core events, voice, inventory, external accounts, vehicle spawning and concurrent sessions still need in-game testing.

## Verification record

For each affected resource, record one row per tested framework. Use **source checked**, **browser tested**, **in-game passed**, **failed** or **unverified**. Keep sample data anonymous.

| Date and revision | Resource and framework version | Provider and relevant config | Scenario and expected result | Observed result and evidence | Status |
|---|---|---|---|---|---|
| YYYY-MM-DD / SHA | resource / core | inventory, voice or garage | action and expected outcome | sanitized log or test reference | unverified |

Revisit the linked API and installed source on upgrades. Update this index alongside changes to adapters, dependencies or database assumptions.
