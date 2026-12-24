# SY_SmartPhone framework integration index

Use this page before changing a FiveM resource, framework adapter, database mapping or phone feature that reads player state. Follow the feature row to the code, open the matching framework reference, then run the relevant checks.

[Development setup](#development-setup) · [ESX](#esx) · [Qbox](#qbox) · [QBCore](#qbcore) · [Adapter API](#adapter-api) · [Resource checks](#resource-checks) · [Compatibility risks](#compatibility-risks) · [Verification record](#verification-record)

## Development setup

**Baseline checked 2026-12-19** in the active FiveM resource. [Config.Framework](config/Config.lua) selects `esx`. Local manifests report `es_extended` 1.16.3, `ox_lib` 3.42.2 and `oxmysql` 2.14.4. These are observations from disk. Verify the running versions separately. The Qbox and QBCore notes describe documentation and adapter code only.

1. Work from `D:\FivemServer\esx-server\server-data\resources\SY_SmartPhone`. Confirm the resource path and Git revision. Use separate test data for each framework. Changing one switch cannot convert existing player records.
2. Start with the [ESX development tutorial](https://docs.esx-framework.org/en/tutorial/developing). Its client, server, config and manifest roles correspond to [client](client/), [server](server/), [config/Config.lua](config/Config.lua) and [fxmanifest.lua](fxmanifest.lua). Shared validation belongs in [shared](shared/). Client commands and UI collect intent. Server handlers decide ownership, job permissions, charges and writes.
3. For VS Code, the tutorial recommends Lua Language Server, CfxLua and ESX VSCode. Check the workspace Lua settings before changing diagnostics. This workspace already declares `lib` and suppresses undefined globals. Prefer targeted globals or type definitions when adding API coverage. Keep ESX-only declarations out of shared QB code.
4. Check the selected core's own prerequisites and database recipe. Start the database connector, ox_lib, chosen core and required providers before the phone, respecting their dependency order. The manifest declares ox_lib and oxmysql. All three adapter files load, but only the exact configured string activates one. Check the **resource names** below against the server configuration. Avoid starting a second core to satisfy a missing export.
5. Keep public settings in the [configuration files](Readme.md#configuration). Store secrets in non-replicated server convars or the ignored server config described in [Readme](Readme.md). Shared Lua, client scripts, replicated convars and NUI assets are visible to players.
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

## Job app

[The Job app](server/apps/jobby.lua) uses the active character job, grade, salary and duty from [the framework adapter](modules/Frameworks/common.lua). Offline directory entries come from ESX `users` or QB/Qbox `players`. Hiring requires an online unemployed target and uses the lowest configured grade. With `Config.Jobby.AllowOfflineManagement` enabled, bosses can promote, demote or fire lower-ranking offline employees. The server resolves each selection from the boss’s roster and checks the current job and grade again before writing. Bosses can manage lower ranks without granting their own rank. The default vault shares the [Bills ledger](server/apps/bills.lua). Selecting the society provider changes Jobby only.

Check ESX `xPlayer.setJob`, QBCore `SetJob` and `SetJobDuty`, and [Qbox job exports](https://docs.qbox.re/resources/qbx_core/exports/server) for hire, rank changes and removal. Verify that rank changes preserve duty, removing the active Qbox job clears its membership, and former bosses cannot transfer funds. Check `Config.Jobby` for optional actions.

## Cards

[Cards](server/apps/cards.lua) builds the ID card from `Framework.GetIdentity`, a card per licence from `Framework.GetLicenses` and a business card from the active job. Their document numbers are a hash of the character id, so they stay the same. Tickets and coupons live in `sy_phone_wallet_passes`, keyed by character id. Other resources issue them with `exports.SY_SmartPhone:AddWalletPass(src, { kind = 'ticket'|'coupon', title, subtitle?, place?, at?, code?, image?, color? })`, up to `Config.Cards.MaxPasses`. Show and Give go through SDrop: the server rebuilds the card itself, and Give rechecks the pass's owner before moving it.

Not tested in game: ESX licences need esx_license, which this server doesn't run, so there they show as none. Check `metadata.licences` keys on QBCore and Qbox (`driver`, `weapon`, `business`) against the installed version.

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
| GetIdentity | esx_identity variables (firstName, lastName, dateofbirth, sex, height) | charinfo | charinfo |
| GetLicenses | esx_license `user_licenses` joined to `licenses` (only while esx_license runs) | metadata.licences | metadata.licences |

## Resource checks

| Feature and source | Minimum in-game check |
|---|---|
| [Startup](client/client.lua), [identity and callbacks](server/functions.lua) | Fresh login, resource restart, character switch, missing account. Confirm the intended phone and no duplicate initialization. |
| [Inventory](modules/inventory/server.lua), [battery](server/battery.lua) | Verify Config.Inventory detection and Config.ItemName. Remove the phone, use one power bank, repeat with none. Verify one item consumed per successful charge. |
| [Voice](modules/voice/client.lua), [calls](server/apps/phone.lua) | Confirm Config.VoiceSettings.VoiceScript selects the intended provider. Test two players, mute, speaker and hangup. Recheck after disconnect. |
| [Weather](modules/weather/client.lua), [widgets](client/widgets.lua) | Compare location, weather and widget values with the server sync provider. |
| [Messages](server/apps/message.lua), [Fetch](server/apps/fetch.lua), [Events](server/apps/events.lua) | Check display names, listing fees and online/offline transfers. Reject insufficient funds. Force failed credit and verify refund exactly once. |
| [Garage](modules/garage/server.lua), [server Valet](server/apps/valet.lua), [client Valet](client/apps/valet.lua) | Compare owner and plate with the real schema. Test parked, out, impounded, unauthorized and failed delivery, sending a car back and cancelling a delivery. Check properties and refund. |
| [Services](server/apps/services.lua) | Test customer, on-duty employee, off-duty employee and unrelated job. Confirm eligibility changes on job switch. Deny another customer's ticket. |
| [Bills](server/apps/bills.lua), [taxes](server/apps/billingTaxes.lua), [billing guide](BILLING.md) | Verify boss permissions, personal versus business ledger, payouts and tax owner keys on a disposable database. |
| [Mail](server/apps/mail.lua), [shared helpers](shared/utils.lua) | Test two accounts, offline delivery, lookup by number and deletion isolation. Check persisted records after reconnect. |

## Compatibility risks

### Ownership and job permissions

Use [common.lua](modules/Frameworks/common.lua) for character identity, job snapshots, society payouts and bank reversals. GetCharacterId returns the ESX character identifier or QB citizenid. Garage, Services and Bills use that key. GetCharacter reads the active job and grade. GetJobs uses ESX.GetJobs, QBCore.Shared.Jobs or [Qbox GetJobs](https://docs.qbox.re/resources/qbx_core/exports/shared).

Existing QB phone profile storage still uses license keys. Multiple characters on one license can share profile data. No existing ownership rows were migrated. Before introducing separate profiles, back up the tables, match each old owner and number to exactly one character, and review ambiguous records manually. Test restoration before changing saved keys.

### Providers and money

- Bills uses configured framework bank methods. SocietyAvailable and CreditSociety support esx_addonaccount for ESX and a running [qb-banking job account](https://docs.qbcore.org/qbcore-documentation/qbcore-resources/qb-banking) for QB installations. Renewed-Banking is also supported. The internal vault functions independently.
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

## Homes

[Config.Home](config/Config.lua) selects the first started provider in [server order](modules/housing/server.lua). Set provider to the exact resource name to pin one. The [client bridge](modules/housing/client.lua) handles source-bound events. Restart the phone after changing configuration. Match provider versions and database schemas before enabling live writes.

| Provider | Integration |
| --- | --- |
| qb-houses, qs-housing | player_houses and houselocations using citizenid. Door and key events are asynchronous. |
| ps-housing | properties owner, has_access and door_data. Check provider cache and door synchronization in game after changes. |
| bcs_housing | GetOwnedHomes, GetKeyHolders and provider lock/key exports. Only homes returned by GetOwnedHomes are listed. |
| rtx_housing | houses owneridentifier and housekeys with SetPropertyLockStatus. Permission grants are read-only. |
| origen_housing | The client supplies listings and door state. Key management and owner billing require server-side `origen_housing.id` and `citizenid` columns. Other schemas remain read-only for keys. The provider must enforce client export authorization. |
| codem-housing | GetPlayerHouses, HasKey, SetLocked and owner-checked AddKey/RemoveKey. |

Use Framework.GetCharacterId for ESX character identifiers or QB/Qbox citizen IDs. Keys do not confer ownership. Property tax follows Config.Billing.DefaultTaxes.PropertyTax for server-backed providers. Disable it before starting a provider if automatic charges are unwanted. Test with two characters, reconnect after granting and revoking access, and verify the owner alone receives the bill.

## Client and server modules

The [client framework bridge](modules/Frameworks/client.lua) binds login, logout, resource restart and vehicle properties for ESX, QBCore and Qbox. [Garage delivery](modules/garage/client.lua) handles vehicles while Valet owns the NUI callbacks. [The Job app](modules/jobby/server.lua) applies approved job changes. Inventory changes trigger a debounced server possession check while the phone is open. Voice uses [shared detection](shared/voice.lua) and verifies call membership before SaltyChat joins.

[Client exports](modules/exports/client.lua) provide GetConfig() and GetCellTowers(). [Server exports](modules/exports/server.lua) provide GetPhoneNumberByIdentifier(characterId), GetPhoneNumberBySource(serverId), GetSourceFromNumber(number), HasAirplaneMode(number) and GetGallery(serverId). Use an ESX character identifier or QB/Qbox citizen ID for offline lookup. GetGallery uses the same player scope as Photos and returns the original media URL as the thumbnail fallback. Keep gallery access in trusted server resources.

### Module configuration and checks

- `Config.Jobby.VaultProvider` defaults to `society`: the Job app and Bills vault is the ESX `society_<job>` or QB job account. Paid business invoices credit it after commission, and business taxes paid from the vault debit it. While no society resource runs, the vault falls back to the Bills ledger, and that money moves over once it runs again. Choose `billing` to keep the vault inside Bills. Set `SocietyResource` to `esx_addonaccount`, `qb-banking` or `Renewed-Banking` to pin the backend. Auto tries the framework default before Renewed. Funds already in the Bills ledger move to the society account the next time a boss opens the vault. Older history stays in the ledger. Test failure compensation with disposable accounts before enabling real transfers.
- `Config.FrameworkAdmin` defaults to false per ACE. Enabling a key also accepts framework admins for that specific operation. Services duty uses ESX job.onDuty and setJob, QBCore SetJobDuty or Qbox SetJobDuty. Jobs managed by a separate duty resource need provider-specific testing.
- Inventory ownership requires slot metadata and separate nonstackable handsets. `Config.ItemRequired` stays false by default. When active, an unbound item is assigned the character’s existing number. Using an item selects its slot and token. Changing handsets does not transfer profile, bank or messaging ownership. Stock ESX inventory has no persistent per-slot metadata.
- Server exports include `GetInventoryItem(src,name,slot)`, `AddInventoryItem(src,name,count,metadata,slot)`, `RemoveInventoryItem(src,name,count,slot)`, and `SetPhoneMetadata(src,slot,number,token)`. Omit the number to clear the phone fields. Client `GetPhoneItems(number)` returns display data for the local player. Server `GetPhoneItems(src,number)` returns the full items. Server lookups include `CountPlayersByJob(job)`, `GetSourceByIdentifier(characterId)` and `GetOfflinePlayerByIdentifier(characterId)`.
- Garage auto detection includes Qbox garages, mGarage, tgiann-realparking, Loaf and garages v2. Loaf and realparking require compatible framework vehicle storage columns. Verify parked, impounded, shared and already-spawned vehicles in the relevant routing bucket. V2 uses a short in-memory reservation and provider-managed storage. Sending a car back (`PhoneGarage.park`) is not supported for garages v2, qs-advancedgarages and tgiann-realparking.
- Run `lua tests/clientModules.lua` and `lua tests/frameworks.lua` separately from the resource root. These mock the client lifecycle, health, weather, inventory, jobs, billing, Homes and garage paths. Test login switching, locks, keys, bank events, metadata persistence, garage delivery and actual provider writes on a staging server.

## Music

[Music](server/apps/music.lua) uses GetOwnPhoneKey and GetPhoneProfiles for ESX, Qbox and QBCore. The player’s active phone number owns the library. Playlists are public. Likes are personal and survive a reconnect. oxmysql creates sy_phone_music_lists, sy_phone_music_likes and sy_phone_music_tracks on first start. No separate audio resource is required.

Use Search to paste an HTTPS audio URL or YouTube video link. Direct files play in the background. YouTube songs keep playing with the app minimised or the phone put away, and need a provider that permits playback in the NUI. On Speaker, nearby players hear YouTube songs too while Config.Music.SpeakerYouTube is on, at a volume set by distance and windows (no panning or muffling). Add only trusted audio domains with CORS enabled to Config.Music.SpeakerHosts for nearby sound with the full spatial effects. Other URLs stay private. Avoid signed or private links in public playlists.

On each framework, create a playlist and change characters to verify separate libraries. Check the same phone again after reconnecting. Test two clients in the same routing bucket within 8 metres, then outside the radius, inside a vehicle, on headphones and in a different bucket. Verify silence after disconnect, a call, airplane mode and battery depletion.

## Transferable handsets

[Device access](modules/inventory/devices.lua) requires UniquePhone, ItemRequired and AllowStolenPhones together. A single non-stackable item carries phoneSerial, phoneOwner, phoneNumber and phoneToken. Set up the phone with a four-digit passcode before transferring it. An unconfigured phone cannot be unlocked by another character. In ox_inventory use the desired slot when carrying multiple phones. Dropping or giving the item preserves its metadata. Existing stacks must be separated into single items before use.

For ox_inventory set stack to false, consume to 0 and client.event to SY_SmartPhone:useSlot for each configured phone item. Restart ox_inventory before SY_SmartPhone after changing item definitions. Other inventory bridges need persistent slot metadata and must supply the used slot.

PhoneOwner follows an unlocked phone for personal data. Framework.PhoneCharacter does the same for character data, read from the database while the owner is offline: Cards (ID, licences, business card and passes, with the owner's mugshot only while they are nearby), Valet cars, News, Services tickets and staff tab, and a read-only Job app. The Bank app, transfers, personal Bills and the Valet and Fetch fees use the owner's bank (Framework.PhoneBankBalance and PhoneRemoveBank; credits through RefundBank), from the saved account while they are offline. Company and admin billing, the job vault, job changes, duty and staff replies stay with the player holding it. Borrowers cannot change account settings or use FacePass. Closing the phone ends borrowed access. Each handset has a distinct serial, with the existing account and number shared by devices issued to the same character.

Run tests/devices.lua and tests/frameworks.lua. With two connected characters, verify wrong and correct codes, then transfer the open phone again and verify the previous holder loses access. Repeat after reconnect and confirm the serial and phone number persist.
