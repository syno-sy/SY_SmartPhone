# SY_SmartPhone developer guide

This guide is for people who change or extend the resource: adding an app, fixing a bug, supporting another framework or shipping a release. It explains how the parts fit together, what every folder and file is for, and the checks a change must pass.

Read these alongside it:

- [Readme.md](Readme.md): server owners' setup, the config files and the convars for secrets.
- [AGENTS.md](AGENTS.md): the house rules for Lua, and the table of shared helpers to reuse.
- [web/AGENTS.md](web/AGENTS.md): the house rules for the web UI, and which shared component to use for each job.
- [FRAMEWORKS.md](FRAMEWORKS.md): ESX, Qbox and QBCore integration, the adapter API and per-feature checks.
- [BILLING.md](BILLING.md): how the Bills app, taxes and commissions work.

## Contents

1. [How the phone works](#how-the-phone-works)
2. [Set up a development environment](#set-up-a-development-environment)
3. [Repository layout](#repository-layout)
4. [Load order](#load-order)
5. [A request from the UI to the database](#a-request-from-the-ui-to-the-database)
6. [Add a new app](#add-a-new-app)
7. [Configuration and secrets](#configuration-and-secrets)
8. [Frameworks, inventories and other bridges](#frameworks-inventories-and-other-bridges)
9. [Database conventions](#database-conventions)
10. [Text and translations](#text-and-translations)
11. [Exports for other resources](#exports-for-other-resources)
12. [Coding rules](#coding-rules)
13. [Checks before you commit](#checks-before-you-commit)
14. [Releases](#releases)
15. [Troubleshooting](#troubleshooting)

## How the phone works

The phone has four layers. Each one trusts only the layer below it.

```
 web/ (React NUI page)      what the player sees and taps
        │  fetchNui('app:action', data)            ▲ SendNUIMessage { action, data }
        ▼                                           │
 client/ (Lua, per player)  NUI callbacks, game natives, camera, sounds, animations
        │  lib.callback.await('SY_SmartPhone:app', data)  ▲ TriggerClientEvent
        ▼                                           │
 server/ (Lua)              permissions, validation, money, database writes
        │  Framework.* / PhoneInventory.* / MySQL
        ▼
 modules/ + oxmysql         ESX / Qbox / QBCore, inventories, garages, housing, voice
```

- **The web UI** (`web/`) is a React 19 + Mantine 9 app built with Vite into `web/build/`, which FiveM serves as the `ui_page`. In a normal browser it runs on demo data, so most UI work needs no game.
- **The client** (`client/`) registers NUI callbacks, forwards most of them to the server, and does what only the game can do: the phone prop and animation, the camera, signal strength, sounds and the player's position.
- **The server** (`server/`) owns every decision: who the player is, what they may do, money, and what is saved. It never trusts a value from the client without checking it.
- **The modules** (`modules/`) hide the differences between frameworks and between third-party resources (inventories, garages, housing, voice, weather), so app code calls one API.
- **Shared code** (`config/`, `shared/`) loads on both sides first. Every player downloads it, so it must never hold a secret.

## Set up a development environment

You need:

- A FiveM server running `oxmysql`, `ox_lib` and one framework: ESX (`es_extended`), Qbox (`qbx_core`) or QBCore (`qb-core`). Start them before `ensure SY_SmartPhone`.
- MariaDB or MySQL. The resource creates its own tables on start.
- Node.js 24 and pnpm (the version is pinned in `web/package.json` under `packageManager`).
- [Lua Language Server](https://github.com/LuaLS/lua-language-server) (the VS Code extension `sumneko.lua` ships it). The repository's `.luarc.json` configures it.
- Optional: a Lua 5.4 interpreter, to run the tests in `tests/`.

First run:

```powershell
cd web
pnpm install
pnpm build
```

Then set `Config.Framework` in `config/Config.lua` to match your server, put your secrets in server convars (see [Configuration and secrets](#configuration-and-secrets)) and `ensure SY_SmartPhone`.

### Web scripts

Run these from `web/`:

| Command | What it does |
|---|---|
| `pnpm dev` | Vite dev server on http://localhost:4444. The phone runs on demo data in the browser. |
| `pnpm build` | Type checks, then builds into `web/build/`, which the game loads. Restart the resource afterwards. |
| `pnpm start:game` | Rebuilds `web/build/` on every save, for working in game. |
| `pnpm preview` | Serves the last build, to check exactly what the game will get. |
| `pnpm typecheck` | `tsc --noEmit`. |
| `pnpm prettier` | Checks formatting. Fix it with `npx prettier --write <files>`. |
| `pnpm icons` | Collects every Iconify icon the source uses into `src/icons.json`. Run it after adding an icon. |
| `pnpm store-shots [apps…]` | Takes App Store screenshots of apps from the dev server with headless Chrome or Edge. |
| `pnpm release <major\|minor\|patch> [--apply]` | Bumps the version in `fxmanifest.lua` and `web/package.json`. See [Releases](#releases). |

### Working in the browser

`pnpm dev` opens the phone with a **Phone simulator** panel (`src/components/Dev/DevVisibilityPanel.tsx`). Use it to show the phone, switch the theme, lock it, test notifications, calls, battery and signal. Every app's API call in the browser returns demo data instead of calling Lua (see `fetchNui` below). Demo people come only from `web/src/utils/demoUser.ts`, so the same people appear in every app.

Some bugs only show in the game's browser (CEF). For those, build and test with `pnpm preview` or in game.

## Repository layout

### Root

| Path | Purpose |
|---|---|
| `fxmanifest.lua` | The FiveM manifest: the version, the UI page, every script in load order, the files sent to players, and the dependencies (`ox_lib`, `oxmysql`). |
| `Readme.md` | Server owner setup: config files, convars, camera and video call setup. |
| `AGENTS.md` | Lua house rules and the shared helper table. Also read by coding agents. |
| `FRAMEWORKS.md` | Framework integration index, adapter API and verification record. |
| `BILLING.md` | The Bills app guide. |
| `DEVELOPER.md` | This guide. |
| `.luarc.json` | Lua Language Server settings: Lua 5.4, the FiveM natives used as globals, and the folders it skips. |
| `.gitignore` | Keeps editor folders and `server/config_local.json` out of git. |
| `.vscode/settings.json` | Workspace editor settings. |
| `.github/workflows/ci.yml` | Builds the UI on every push and pull request; on `main` publishes a GitHub release when the version goes up. |
| `.github/workflows/update-deps.yml` | Scheduled dependency updates for the web UI. |

### `config/`: settings every server owner edits

All of these are shared scripts: players download them. Initialize `Config` only in `Config.lua`; every other file adds its own fields.

| File | Settings |
|---|---|
| `Config.lua` | Creates `Config`. Framework, inventory, phone models and props, admin permissions (`Config.FrameworkAdmin`), housing, disabled apps. Holds the `---@field` list for every `Config` table. |
| `Phone.lua` | Device ownership, accounts, phone number format (`PhoneFormatType`, `PhoneNumberFormats`), default profile image, Face Pass, battery. The web build reads the avatar and number format from here, so rebuild the UI after changing them. |
| `Apps.lua` | Job, Services, Clock, Health, Browser, Weather, Events, Calendar, Maps and Cards. |
| `Social.lua` | Fetch, Shade, Huddle, Chirp and News. |
| `Valet.lua` | Garage integration, delivery and fees. |
| `Bank.lua` | Transfer limits and banking. |
| `Billing.lua` | Invoices, VAT, commissions, recurring taxes. |
| `Media.lua` | Camera, uploads, video calls (TURN), voicemail, GIFs, music. |
| `Notifications.lua` | Notification behaviour, custom ringtones and sounds. |
| `Maintenance.lua` | Data cleanup and Discord log categories (`DiscordLogs.categories`). |
| `Moderation.lua` | Word lists and per-app text filtering (`Config.FilterText`). Loads after Apps and Social. |
| `CellTower.lua` | Signal strength, dead zones and tower positions. |
| `DefaultPhoneData.json` | The app list (`myapps`): each app's id, label key, component, icon, default slot, whether it is installed by default, and its notification settings. Also the default phone settings. Lua and the web build both read it. |
| `AppStore.json` | The App Store catalogue: which apps can be installed, their category and description key. |

### `shared/`: helpers for both sides

Loaded on the client and the server after `config/`, before everything else.

| File | Purpose |
|---|---|
| `utils.lua` | String and number helpers (`ToCleanString`, `ToOptionalString`, `ToStrictString`, `ToBoolean`, `ToPhoneKey`, `ClampVolume`, `SanitizeTableName`), `GetLicenseIdentifier`, `SHARE_NEARBY_RANGE`, phone item and phone case helpers. |
| `apps.lua` | Loads `DefaultPhoneData.json` and `AppStore.json` into `Config.DefaultPhoneData` and `Config.AppStore`; `ResolvePhoneApp`, `PhoneNotificationsAllowed`. |
| `messages.lua` | Message formats and limits shared by client and server (`MessageTypes`, `NormalizeMessageType` and friends). |
| `locale.lua` | Loads `locales/<code>.json` and provides `Locale.t(key, vars)`. |
| `sounds.lua` | The sounds the phone may play and their file type. |
| `voice.lua` | Call voice settings for each supported voice resource. |

### `client/`: per-player Lua

| File | Purpose |
|---|---|
| `functions.lua` | `EnsurePhoneData`, `SyncSelfPhoneData`, `GenerateNotificationId`, `GetPhoneZone`. |
| `client.lua` | Opening and closing the phone, NUI focus, controls disabled while it is open, `SetPeekFocus`, framework load events. |
| `init.lua` | Loads the locale and answers the UI's `loadLocale` request with the translations and the languages that have a file. |
| `ui/ui.lua` | Most NUI callbacks. `forwardUiCallback(nuiName, callbackName)` passes a UI request straight to a server callback. Also `phoneNotification(...)`. |
| `animation.lua` | The phone prop, its model per case colour, and the hold, text and call animations. |
| `battery.lua` | Shows the battery level the server sends. |
| `signal.lua` | Cell signal bars from the distance to the nearest tower and dead zones. |
| `gameTime.lua` | Sends the in-game clock to the UI. |
| `sound.lua` | Plays phone sounds through the UI, and sounds from nearby phones. |
| `widgets.lua` | Data for home-screen widgets. |
| `apps/*.lua` | Client parts of apps that need the game: `camera` (scripted camera), `cards` (mugshot), `community` (activity profile), `framez`, `message` (inbox normalisation, attachments), `music`, `phone` (contacts and calls, 1,200+ lines), `photos`, `sparkd` (position sharing), `valet`, `bills`. |

### `server/`: authority

| File | Purpose |
|---|---|
| `functions.lua` | The core: `Secrets`, phone data load and save, preference normalisation, notifications (`SendPhoneNotification`, `QueuePhoneNotification`), `PhoneLog`, `PhoneTextBlocked`, `PhoneText`, `HttpRequestAwait`, `UrlEncode`, `GetSourceByPhoneNumber`, SDrop (`CanShareWith`, `OfferSDrop`), `PhoneQuick`, `TooSoon`, `EnsureColumns`, `GetOwnPhoneKey`, `GetPhoneProfiles`, `IsCaptureUrl`, `CaptureList`, `PhoneCapture`, `PhoneAttachment`, and the `SySmartPhone.*` wrappers. Read its helper list in [AGENTS.md](AGENTS.md) before writing a new one. |
| `battery.lua` | The server owns the battery level: drains it, charges it, saves it. |
| `browser.lua` | Browser work that needs a server key, such as Google search. |
| `gif.lua` | GIF search for Messages (Tenor or Giphy), so the key stays on the server. |
| `sound.lua` | Relays a phone sound to nearby players. |
| `apps/*.lua` | One file per app with server logic: `bills`, `billingTaxes`, `camera`, `cards`, `chirp`, `events`, `fetch`, `framez`, `huddle`, `jobby`, `mail`, `message`, `music`, `news`, `notes`, `phone`, `photos`, `services`, `shade`, `sparkd`, `valet`, `voicememo`. Each creates its tables and registers its `lib.callback`s. |

### `modules/`: bridges to other resources

| Folder | Purpose |
|---|---|
| `Frameworks/client.lua` | The ESX or QBCore object on the client, fetched once. |
| `Frameworks/common.lua` | The `Framework` API every app calls (`GetCharacter`, `GetCharacterId`, `IsAdmin`, money, jobs, identity, licences, offline players). Its `---@class SYFramework` lists every function. |
| `Frameworks/esx/`, `qbcore/`, `qbox/` | One `server.lua` per framework. All three load; only the one named in `Config.Framework` activates. |
| `inventory/` | `PhoneInventory` for every supported inventory (`Config.Inventory`, `'auto'` picks the first running). `devices.lua` binds a phone number to each phone item so handsets can change hands. |
| `garage/` | `PhoneGarage` for Valet: list, take out and park cars for every supported garage script. |
| `housing/` | Homes app data from the supported housing scripts. Only trusts verified SQL columns for ownership. |
| `jobby/server.lua` | Job changes through the framework so its caches and events stay in sync. |
| `voice/` | `PhoneVoice`: joining and leaving calls on pma-voice, SaltyChat and others. |
| `weather/client.lua` | `PhoneWeather`: in-game weather and region. |
| `exports/` | The resource's exports (see [Exports](#exports-for-other-resources)). |

### `locales/`

`en.json` is the source of every string. `bs`, `de`, `es`, `fr`, `hu`, `pt-br` and `sv` are translations; a missing key falls back to English. A language shows up in Settings when its file exists.

### `tests/`

Standalone Lua 5.4 scripts that stub the framework and database, run from the resource root:

| File | Checks |
|---|---|
| `frameworks.lua` | Each framework adapter: money, jobs, Job app hiring and billing paths for ESX, QBCore and Qbox. |
| `devices.lua` | Handset binding with two inventory slots. |
| `clientModules.lua` | Client module loading. |

```powershell
lua tests/frameworks.lua
```

### `types/`

`fivem.lua`: editor-only type declarations for natives and globals. It is not in the manifest, so it never runs.

### `web/`: the phone UI

| Path | Purpose |
|---|---|
| `index.html`, `vite.config.ts` | The page and the build. `vite.config.ts` reads `config/DefaultPhoneData.json` and builds one lazy chunk per app (the `virtual:phone-apps` module), reads `config/Phone.lua` for the avatar and number format, and copies `img/`, `sounds/` and `font/` into `build/`. |
| `package.json`, `pnpm-lock.yaml` | Dependencies and scripts. |
| `tsconfig*.json` | Strict TypeScript; unused locals and parameters are errors. |
| `.prettierrc.mjs`, `.prettierignore` | Formatting, with sorted imports. |
| `postcss.config.cjs`, `postcss-phone-units.cjs` | Mantine's preset, and a plugin that scales plain `px` in app CSS to the phone's size. |
| `AGENTS.md` | Web UI house rules: read before building a screen. |
| `appstemplate.md` | Snippets for status bar colour per theme. |
| `scripts/` | `icons.mjs` (`pnpm icons`), `store-shots.mjs` (`pnpm store-shots`), `release.mjs` (`pnpm release`), `release-version.mjs` (used by CI). |
| `img/` | `apps/prism`, `apps/frost`, `apps/onyx` (the three icon sets), `app_details/<app>/` (App Store screenshots), `backgrounds/` (wallpapers), `frames/` (phone frames and cases), `maps/`, `zoo/` (Dynamic Island animals), `CREDITS.txt`. |
| `sounds/` | Ringtones, alerts and call tones. |
| `font/` | Roboto and Quicksand. |
| `build/` | Build output. Do not edit it; it is regenerated. |

#### `web/src/`

| Path | Purpose |
|---|---|
| `main.tsx` | Entry: fonts, Mantine (in a CSS layer so phone styles win), the bundled icons, providers. |
| `App.tsx` | Phone shell: theme, layout, open app, lock screen. |
| `bootstrap.ts` | Startup data before the first render. |
| `appConfig.ts` | The app list from `DefaultPhoneData.json`: `configuredApps`, `appDefaults(id)`, `resolveAppId`, `notificationVolume`. |
| `publicConfig.ts` | Settings the server shares with the UI. |
| `icons.json` | Bundled Iconify icons, generated by `pnpm icons`. |
| `index.css` | Global styles. |
| `vite-env.d.ts` | Types for Vite and the virtual modules. |
| `components/Apps/` | One folder per app (below), plus `AppTemplate.tsx` (the shell for apps with a floating tab bar), `appActive.ts` (`useAppActive`, `useAppDarkOnly`, status bar hooks) and `registry.ts` (the loaded app list and `appIcon(id)`). |
| `components/Layout/` | The phone: `PhoneLayout` (frame and screen), `Home/` (home pages, dock, drag and drop; `engine/` holds the layout model and its saving), `LockScreen/`, `ControlCenter/`, `Island/` (Dynamic Island, call wave, clock pill), `PhoneHeader/` (status bar), `SideButtons/`, `BatteryScreen`, `MusicBar`, `phoneUnits.ts` (`lpx()`, `phoneLength()`). |
| `components/PhoneAppPage/` | `PhoneAppPage` (page and subpage shell with scrolling) and `PhoneScrollArea`. |
| `components/PillButton/` | `PillButton` and `BackButton`, for every small header button. |
| `components/Switch/` | `PillSwitch`. |
| `components/OffsetSegmentedControl/` | The segmented control, with count badges. |
| `components/WheelPicker/` | iOS-style wheel picker. |
| `components/Glass/` | `Glass`, `GlassDock` (floating toolbar and search), `GlassDialog`. |
| `components/PhoneDrawer/` | `PhoneDrawer` bottom sheet and `useMountedSheet`. |
| `components/GalleryPicker/` | Pick photos or videos from the gallery. |
| `components/MediaGrid/` | Photo and video grids and previews. |
| `components/ContactPicker/` | The Send Message sheet. |
| `components/PaymentDrawer/` | Every payment confirmation. |
| `components/Notifications/` | `NotificationCard` (banner and lock-screen styles) and `PhoneNotification`. |
| `components/Widgets/` | Home-screen widgets: `HomeWidget`, `WidgetData`, `widgetCatalog.ts`, `weather.ts`. |
| `components/Setup/` | The first-run setup flow. |
| `components/Sound/` | `SoundPlayer`, which plays sounds Lua asks for. |
| `components/Dev/` | The browser-only Phone simulator panel. |
| `components/PhoneNumber.tsx` | Shows a phone number with the server's format and privacy rules. |
| `providers/` | `LocaleProvider` (`useLocales`), `PhoneDrawerProvider` (`usePhoneDrawer`), `PhoneModalProvider` (`usePhoneModal`: confirm, prompt, form), `VisibilityProvider` (phone open, peek, closed). |
| `hooks/` | `useNuiEvent` (listen to Lua), `useAppPoll` (poll while the app is in front), `useStackNav` (push and back inside an app), `useEscapeClose`, `usePhoneClipboard`, `usePhoneTime`, `useCameraFeed` (camera and uploads), `useVoiceRecorder`, `useStaffCall`, `useStatusBarStyle`. |
| `stores/` | Small global stores: `phoneUiConfig` (all saved phone preferences), `photosStore`, `notifications`, `signal` (bars and which app each NUI callback belongs to), `battery`, `brightness`, `clock` (clock, stopwatch, timers), `nowPlaying`, `torch`, `islandFlash`, `lockScreen`, `messageUnread`, `missedCalls`, `phoneCase`, `phoneRotation`, `statusBar`, `wallpaper`, `darkOnly`. |
| `theme/` | `theme.ts` (Mantine theme and radius tokens) and `inputs.module.css`. |
| `utils/` | `fetchNui` (call Lua), `debugData` (fake Lua messages in the browser), `misc` (`isEnvBrowser`), `notify` (`notifyAction`), `phoneNumber` (formatting and input props), `timeAgo`, `demoUser` (demo people), `domImage` (screenshot an element), `gameCapture`, `cdn`, `lockClock`, `microphone`, `smoothWheel`, `tones`, `vibrate`, `wallpaperTone`. |

#### `web/src/components/Apps/`

Each app is a folder whose entry file is named in `DefaultPhoneData.json`. Apps that talk to the server usually split into `api.ts` (types and the `request` function), `demo.ts` (browser preview data) and the screens.

| App id | Folder | Server file | Notes |
|---|---|---|---|
| `appstore`, `pairs` | `AppStore/` | none | Install and remove apps; `Pairs.tsx` is a store app. `useStoreApps.ts` reads the catalogue. |
| `banking` | `Banking/` | the framework adapters' bank functions | Balance, transfers (`SendMoney.tsx`). |
| `bills` | `Bills/` | `bills.lua`, `billingTaxes.lua` | See [BILLING.md](BILLING.md). |
| `browser` | `Browser/` | `server/browser.lua` | Tabs, history, search results. |
| `calculator` | `Calculator/` | none | |
| `calendar` | `Calendar/` | text filter in `server/functions.lua` | |
| `camera` | `Camera/` | `camera.lua` | Photo and video capture, uploads to FiveManage. |
| `cards` | `Cards/` | `cards.lua` | ID, licences, business card, wallet passes. |
| `chirp` | `Chirp/` | `chirp.lua` | Posts, replies, follows, DMs. |
| `clock` | `Clock/` | none | `ClockRunner.tsx` rings alarms and timers while the app is closed. |
| `events` | `Events.tsx` | `events.lua` | |
| `fetch` | `Fetch/` | `fetch.lua` | Marketplace listings. |
| `framez` | `Framez/` | `framez.lua` | Photo social network with stories and live. |
| `health` | `Health.tsx` | none | |
| `huddle` | `Huddle/` | `huddle.lua` | Community servers and channels. |
| `homes` | `Homes/` | `modules/housing/` | |
| `jobby` | `Jobby/` | `jobby.lua`, `modules/jobby/` | The Job app: job management for bosses. |
| `mail` | `Mail/` | `mail.lua` | |
| `maps` | `Maps/` | none | |
| `message` | `Message/` | `message.lua` | The biggest app: chats, groups, attachments, forwarding. |
| `music` | `Music/` | `music.lua` | YouTube playback, nearby sharing. |
| `news` | `News/` | `news.lua` | City news by reporters and admins. |
| `notes` | `Notes/` | `notes.lua` | |
| `phone` | `Phone/` | `phone.lua` | Calls, contacts, voicemail, keypad; `Call/` holds the call screens. |
| `photos` | `Photos/` | `photos.lua` | Library, albums, editor, video player. |
| `services` | `Services/` | `services.lua` | Call police, EMS and other services. |
| `settings` | `Settings/` | `server/functions.lua` | `SettingsList.tsx` holds the shared Settings rows; `modules/` has one folder per settings page. |
| `shade` | `Shade/` | `shade.lua` | Anonymous group rooms. |
| `sparkd` | `Sparkd/` | `sparkd.lua` | Dating app. |
| `valet` | `Valet/` | `valet.lua`, `modules/garage/` | |
| `voicememo` | `VoiceMemos/` | `voicememo.lua` | |
| `weather` | `Weather/` | `modules/weather/` | |

## Load order

`fxmanifest.lua` loads, in this order:

1. **Shared:** `@ox_lib/init.lua`, then `config/Config.lua` and the other config files in a fixed order (Moderation after Apps and Social), then `shared/**/*`.
2. **Client:** the framework object, exports, `client/functions.lua`, the inventory module, core client files, `client/ui/ui.lua`, then the app files and the modules they use.
3. **Server:** `@oxmysql/lib/MySQL.lua`, the three framework adapters and `common.lua`, the garage module, `server/functions.lua`, the inventory module, core server files, then `server/apps/*.lua`, then the voice module and exports.

Rules that follow from this:

- A file can only use globals defined by files above it at load time. Inside callbacks and threads, everything is loaded.
- A new config file is added to the `shared_scripts` list explicitly, before `shared/**/*`.
- A new server or client file is added to its list explicitly. Nothing is picked up by a wildcard except `shared/`.
- Files the UI or Lua read at runtime with `LoadResourceFile` (JSON config, locales, the build) must be in `files`.

## A request from the UI to the database

Most app calls use one NUI name per app and one server callback, with an `action` field. Here is the News app's path, which you can copy.

**1. Web (`web/src/components/Apps/News/api.ts`)**

```ts
export async function request(data: Request): Promise<Result> {
  const preview = isEnvBrowser() ? (await import('./demo')).demo(data) : undefined;
  return fetchNui<Result>('news:request', data, preview).catch((): Result => ({ error: true }));
}
```

`fetchNui` posts to `https://<resource>/news:request`. In a normal browser it returns the third argument instead, which is how demo data works. Importing `demo.ts` only in the browser keeps it out of the game's first load. It refuses the call on no signal or in Airplane mode, using the app named for the callback in `appOf` in `web/src/stores/signal.ts`:

```ts
if (eventName === 'news:request') return 'news';
```

**2. Client (`client/ui/ui.lua`)**

```lua
forwardUiCallback('news:request', 'SY_SmartPhone:news')
```

This registers the NUI callback and passes the data to the server callback with `lib.callback.await`. Use a client file of its own only when the request needs the game first (position, camera, entities).

**3. Server (`server/apps/news.lua`)**

```lua
lib.callback.register('SY_SmartPhone:news', function(src, data)
    if not ready or type(data) ~= 'table' then return { error = true } end
    local owner = Framework.GetCharacterId(src)
    if not owner or TooSoon(src, 'news', 200) then return { error = true } end
    -- check permissions and every field of `data` for data.action, then read or write
    ...
end)
```

The server:

- takes the player from `src`, never from `data`;
- throttles with `TooSoon`;
- checks types, lengths and ownership of everything in `data`;
- filters player text with `PhoneTextBlocked(app, text)`;
- logs important actions with `PhoneLog(category, src, action)`;
- notifies other phones with `SendPhoneNotification(number, title, message, appId)`.

**Lua to UI** goes the other way with `SendNUIMessage({ action = 'name', data = ... })` on the client, received with `useNuiEvent('name', handler)` in React.

## Add a new app

Every step below is needed; skipping one usually gives a missing icon, a blocked request or an untranslated label. The News app (`web/src/components/Apps/News/`, `server/apps/news.lua`) is a small, complete example.

1. **Pick the id.** Lowercase, stable forever: saved home layouts and notifications use it.
2. **Register it** in `config/DefaultPhoneData.json` under `myapps`: `name` (the id), `label` (`apps.<id>`), `component` (`<Folder>/<File>.tsx`), `path`, `slot`, `defaultapp` (`true` to install for everyone, `false` for an App Store app), `iconTheme`, `icon` and `monoIcon` (file names in `web/img/apps/<set>/`), `notification`, `notificationSound`.
3. **Store app?** Add it to `config/AppStore.json` with a `store.<id>` description key, and its screenshots in `web/img/app_details/<id>/` (`pnpm store-shots <id>`).
4. **Icons:** put the icon in `web/img/apps/prism/`, and in `frost/` and `onyx/` if you have them (it falls back to prism).
5. **Build the screens** in `web/src/components/Apps/<Folder>/`. Follow [web/AGENTS.md](web/AGENTS.md): `AppTemplate` or `PhoneAppPage` for the page, shared sheets and dialogs, `PillButton`, `PillSwitch`, `PhoneScrollArea`, no own overlays or scroll containers. Support light and dark mode, or call `useAppDarkOnly()`. Set `--app-accent` and `--pill-accent` on the root class.
6. **API and demo data:** `api.ts` with the types and `request`, `demo.ts` using people from `utils/demoUser.ts`.
7. **Signal gating:** add the NUI name to `appOf` in `web/src/stores/signal.ts`.
8. **Text:** every visible string through `useLocales`, with keys in `locales/en.json`, including `apps.<id>` for the label.
9. **Icons in the UI:** run `pnpm icons` if you used new Iconify names.
10. **Client:** add a `forwardUiCallback` in `client/ui/ui.lua`, or a file in `client/apps/` listed in `fxmanifest.lua`.
11. **Server:** a file in `server/apps/`, listed in `fxmanifest.lua`. Create tables there (see [Database conventions](#database-conventions)), register the callback, validate everything.
12. **Settings:** add the app's table to the right file in `config/` and a `---@field` for it in `Config.lua`. Admin permissions go in `Config.FrameworkAdmin`. Per-app word filtering goes in `Config.FilterText` in `Moderation.lua`, and a Discord log category in `Maintenance.lua`.
13. **Docs:** update the config table in `Readme.md`, the helper table in `AGENTS.md` if you added a shared helper, and `FRAMEWORKS.md` if the app reads framework data.
14. **Check it:** see [Checks before you commit](#checks-before-you-commit).

## Configuration and secrets

- Put each setting in the matching `config/*.lua` file and read it by its configured name. Don't add aliases.
- Never put a key, token, password or webhook in `config/`, `shared/`, `client/` or `web/`: players download all of them. Secrets live in `Secrets` in `server/functions.lua`, read from a server convar (which wins) or the git-ignored `server/config_local.json`. The convars are listed in [Readme.md](Readme.md).
- Discord log webhooks follow the pattern `sy_phone_log_<category>`, one per category enabled in `config/Maintenance.lua`.
- Lua settings need a resource restart. `Phone.lua` avatar and number format, and the two JSON files, also need a web rebuild.

## Frameworks, inventories and other bridges

App code never calls ESX, QBCore or Qbox directly. It calls:

- `Framework.*` (`modules/Frameworks/common.lua`) for the character, identity, job, money, admin check and offline players;
- `SySmartPhone.GetPhoneBySource`, `SySmartPhone.GetPlayerName` and the other wrappers in `server/functions.lua`;
- `PhoneInventory`, `PhoneGarage`, `PhoneVoice`, `PhoneWeather` for third-party resources.

To support something new, extend the adapter or bridge, not the app. [FRAMEWORKS.md](FRAMEWORKS.md) maps each phone operation to its ESX, QBCore and Qbox call and lists what to verify. Test every framework path you touch, or say in your pull request which ones are untested.

**Identity:** data is keyed by the character id (`Framework.GetCharacterId`) or by the phone number (`GetOwnPhoneKey`), never by the player's license alone, so two characters on one account stay apart.

## Database conventions

- Name new tables `sy_phone_<app>_<thing>`, for example `sy_phone_news_articles`.
- Create them in the app's server file with `CREATE TABLE IF NOT EXISTS ... DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`. Always state the collation.
- Add columns to an existing table with `EnsureColumns(tableName, columns)`, never by editing the `CREATE` alone, so old databases get them too.
- Use oxmysql's `MySQL.*.await` with `?` parameters. Never build SQL from player input. `SanitizeTableName` exists for configured table names.
- Index the columns you filter by (usually the owner).
- Store lists as JSON text, and decode them defensively.

## Text and translations

- Lua: `Locale.t('app.key', { name = value })`. Web: `const { t } = useLocales()`, then `t('app.key')`.
- Add every key to `locales/en.json`. Prefix keys with the app id (`news.publish`). Reuse `common.*` and `notify.*` where they fit.
- Translators update the other files; a missing key shows the English text.

## Exports for other resources

Server (`modules/exports/server.lua`):

| Export | Returns |
|---|---|
| `GetPhoneNumberByIdentifier(identifier)` | The phone number of a character. |
| `GetPhoneNumberBySource(src)` | The phone number of an online player. |
| `GetSourceFromNumber(number)` | The online player with that number. |
| `HasAirplaneMode(number)` | Whether that phone is in Airplane mode. |
| `GetGallery(src)` | The player's photos and videos. |
| `GetPhoneItems`, `SetPhoneMetadata`, `GetInventoryItem`, `AddInventoryItem`, `RemoveInventoryItem` | `PhoneInventory` functions. |
| `CountPlayersByJob(job)` | Online players with that job. |
| `GetSourceByIdentifier(identifier)`, `GetOfflinePlayerByIdentifier(identifier)` | Find a character online or offline. |
| `AddWalletPass(src, pass)` | Adds a ticket or coupon to Cards (`server/apps/cards.lua`). |

Client (`modules/exports/client.lua`): `GetConfig()` and `GetCellTowers()`.

Add a new export in these files, with `---@param` and `---@return`, and list it here.

## Coding rules

The full rules are in [AGENTS.md](AGENTS.md) and [web/AGENTS.md](web/AGENTS.md). The ones that most often fail review:

**Lua**

- Lua 5.4 as FiveM runs it; natives only on the side they exist on.
- Annotate functions and callbacks with `---@param` and `---@return` (the [ESX annotation guide](https://docs.esx-framework.org/en/tutorial/coding_practices/annotations)). Reuse `---@class` definitions.
- Search `client/`, `server/`, `shared/` and `modules/` before writing a function. When one rule must hold in two places, make one helper and list it in the AGENTS.md table.
- Validate every value from the client on the server. Recheck ownership after any `await` before writing.
- Never suppress Lua Language Server diagnostics or exclude files to hide them. Declare only real runtime globals in `.luarc.json`.

**Web**

- Build from the shared components; extend one with a prop before writing a new one. New shared components go in `src/components/`.
- No own overlays, tab bars, switches, segmented controls or `overflow: auto` lists.
- All visible text through `useLocales`. Icon-only buttons need `aria-label`.
- Phone numbers through `PhoneNumber` and `utils/phoneNumber.ts`.
- After a completed action (saved, sent, deleted), call `notifyAction(appId, t('apps.<id>'), message)`.
- Icon names as plain strings, then `pnpm icons`.
- Lengths: plain `px` in CSS modules is scaled for you; use `lpx()` in inline styles.

## Checks before you commit

From the resource root:

```powershell
lua-language-server --check=. --checklevel=Warning
```

It must report no problems. If it can't run, say so in your pull request.

From `web/`:

```powershell
pnpm typecheck
pnpm prettier
pnpm build
```

Then:

- Open the app in `pnpm dev` (or `pnpm preview`) in **both light and dark mode**, and try every action on demo data.
- Run the Lua tests in `tests/` if you changed an adapter, inventory or billing.
- Test in game when the change touches Lua, the database or anything only CEF shows. Check the server console, F8 and the NUI devtools.
- Commit `web/src/icons.json` if `pnpm icons` changed it. Don't commit `web/build/` or `server/config_local.json`.

In the pull request, say what you tested, on which framework, and what you could not test.

## Releases

The version lives in two places that must match: `version` in `fxmanifest.lua` and `version` in `web/package.json`.

```powershell
cd web
pnpm release patch
pnpm release patch --apply
```

The first command only previews the new version. With `--apply` it needs a clean working tree on a branch; it writes both files, commits them as `Release vX.Y.Z` and creates the tag locally. It pushes nothing: push the commit and the tag to `main` yourself. CI (`.github/workflows/ci.yml`) then:

1. sees the version went up (`release-version.mjs`);
2. installs, builds the UI;
3. packages `fxmanifest.lua`, `client`, `config`, `locales`, `modules`, `server`, `shared` and `web/build` into `SY_SmartPhone.zip`, refusing if `server/config_local.json` is in it;
4. publishes a GitHub release `vX.Y.Z` with generated notes.

To rebuild a release that failed, run the workflow by hand with the existing tag.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| The app's icon is missing | The `icon` file is not in `web/img/apps/prism/`, or the name in `DefaultPhoneData.json` is wrong. |
| The app isn't on the home screen | `defaultapp` is `false` (it's a store app), the id is in Config's disabled apps, or the UI wasn't rebuilt. |
| A request always fails with no signal message | The NUI name is missing from `appOf` in `stores/signal.ts`, or the player really has no bars. |
| "Invalid server response" | The server callback errored or didn't return a table. Check the server console. |
| An icon loads late or not at all in game | `pnpm icons` wasn't run, or the icon name is built at runtime. |
| A string shows as its key | The key is missing from `locales/en.json`. |
| Changes don't show in game | Rebuild `web/build/` (`pnpm build` or `pnpm start:game`) and restart the resource. |
| It works in the browser but not in game | CEF differs from desktop Chrome. Test with `pnpm preview` and in game, and check the NUI devtools. |
| High resmon | A thread loops every frame while the phone is closed. Only loop while it's open, and cache natives. |
