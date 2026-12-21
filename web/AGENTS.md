# Web UI

## Reference-based UI

When building UI based on the reference, first query `syno-sy/phone-html` in Graphify for the relevant screen's layout and interactions. Then implement the feature in `syno-sy/SY_SmartPhone` using the shared components below.

## Before you build UI: reuse first

Build every screen from the shared components listed below. A new component, overlay, scroll container or control is the last resort, not the default.

1. **Map each piece of the screen to an existing component** before writing code: page shell, tabs, sheets, dialogs, lists, scrolling, switches, segmented choices, headers, text. Search `src/` for the behaviour as well as the name, for example `aria-modal`, `overflow`, `role="tablist"`, `useNuiEvent('phone:getContacts'`.
2. **When a shared component almost fits, extend it.** Add a prop, a slot or a Styles API selector to the shared component, and pass the app-specific part from the caller. Don't copy it into the app.
3. **Write a new shared component only when nothing fits.** Put it under `src/components/`, not inside an app folder, so the next app can reuse it. Add it to the lists below in the same change.
4. **Say which component you used for each piece in your reply.** If you wrote something new, say why nothing existing fit.

Never, in app code:

- An own overlay, backdrop or bottom sheet: `position: absolute`/`fixed` with a dimmed layer, `aria-modal`, an own Escape handler. Use `usePhoneDrawer`, `PhoneDrawer`, `usePhoneModal` or `GlassDialog`. They also handle Escape, so it closes the sheet, not the phone.
- An own tab bar or tab state for floating tabs. Use `AppTemplate`.
- `overflow: auto`/`scroll` on a list. Use `PhoneAppPage` scrolling or `PhoneScrollArea`.
- An own segmented control, switch or checkbox toggle. Use `OffsetSegmentedControl` and `PillSwitch`.
- An own parser for data that another app already parses (contacts, calls, messages). Reuse the existing parser and keep only the feature-specific fields at the call site.
- Visible text outside `useLocales`, or a locale key with no entry in `locales/en.json`.
- An icon-only button without `aria-label`.

The sections below list what to use for each job. Put changes shared by several apps in that component and pass app-specific content or styling through its props.

## App layout and navigation

- Use [AppTemplate](src/components/Apps/AppTemplate.tsx) for apps with a floating tab bar. It owns the page shell, tab selection, and dock clearance. Pass tab panels and use its `dockAction` or `dockSearch` props for dock actions and search. Match `defaultTab` to a tab's `value`.
- Use [PhoneAppPage](src/components/PhoneAppPage/PhoneAppPage.tsx) for standard app pages and subpages. Pass fixed headers and floating footers through its slots. Use the default page scrolling for ordinary content and `scrollable={false}` when the screen supplies its own scroll viewport.
- Use [PhoneScrollArea](src/components/PhoneAppPage/PhoneScrollArea.tsx) for independently scrolling phone content. It provides the top fade and hides scrollbars. Pass `drag` for a sideways strip (stories, screenshots): it scrolls on x, drags with the mouse and turns the wheel sideways. Set `type="never"` on every Mantine `ScrollArea`.
- An app with no light mode calls `useAppDarkOnly()` (in `components/Apps/appActive.ts`): the phone stays dark while the app is in front, sheets and dialogs included. Don't wrap an app in its own dark scheme; Mantine's colours are set on `<html>`.
- Build home-screen cards with [HomeWidget](src/components/Widgets/HomeWidget.tsx) and register their labels and grid sizes in [widgetCatalog](src/components/Widgets/widgetCatalog.ts). Store their on/off settings in `phoneUiConfig.widgets`.
- Reuse [MediaGrid and MediaPreview](src/components/MediaGrid/MediaGrid.tsx) for photo and video thumbnail grids, selectable tiles, and collection covers.
- Use [useStackNav](src/hooks/useStackNav.ts) for push/back navigation within an app. Register app entry points and their Prism icons in [registry.ts](src/components/Apps/registry.ts). Keep app IDs stable because saved home layouts and notification routing use them.

## Drawers, dialogs, and glass

- Use [GalleryPicker](src/components/GalleryPicker/GalleryPicker.tsx) for gallery selection. Use `immediate` for one tap, `imagesOnly` for photos, or `max` for ordered multi-select. Pass `library` when an app restricts selection to existing media.

- Use [PaymentDrawer](src/components/PaymentDrawer/PaymentDrawer.tsx) for every payment confirmation. Pass the account name, localized line items with numeric amounts, and an async `onConfirm` that returns a localized error on failure or resolves without a value on success. Keep the transaction and success notification in the caller. The drawer owns the balance, total, pending state and error display.

- Open app bottom sheets with `usePhoneDrawer()` from [PhoneDrawerProvider](src/providers/PhoneDrawerProvider.tsx). Pass the title, description, icon, and content through `openDrawer` and dismiss with `closeDrawer`. Use [PhoneDrawer](src/components/PhoneDrawer/PhoneDrawer.tsx) when the caller owns the open state. Keep sheets inside the phone so their scale, clipping, and overlay apply within the screen.
- Use `usePhoneModal()` from [PhoneModalProvider](src/providers/PhoneModalProvider.tsx) for confirmations, single text prompts, and forms. Use [GlassDialog](src/components/Glass/GlassDialog.tsx) for a controlled dialog with custom content. Reuse its `Fields` and `Input` components for dialog forms.
- Use [useEscapeClose](src/hooks/useEscapeClose.ts) for a menu or popover that is not a drawer, so Escape closes it and not the sheet or phone under it.
- Send something to a contact without opening Messages through `useContactPicker()` from [ContactPicker](src/components/ContactPicker/ContactPicker.tsx) for the Send Message sheet with search, favourites, and A–Z contacts. Pass a `send(contact)` that resolves `true` to close it. Send the message itself with `sendMessageTo` from [composeIntent](src/components/Apps/Message/composeIntent.ts).
- After every action that completes in an app (sent, shared, saved, deleted, added), call `notifyAction(appId, t('apps.<id>'), message)` from [notify](src/utils/notify.ts). It shows the banner under the app's notification settings and adds it to the lock screen Notification Center. Reuse the `notify.*` locale keys.
- Use [NotificationCard](src/components/Notifications/NotificationCard.tsx) for any notification card: `variant="banner"` for the top drop-down, `variant="frost"` for lists on the lock screen.
- Use [GlassDock](src/components/Glass/GlassDock.tsx) for custom floating toolbars and search docks. Its round `action` holds Delete or Compose; pass Share, Message and the like as `tools` (icon over label once there are more than two). Use [Glass](src/components/Glass/Glass.tsx) for individual floating glass controls, chips, and surfaces.
- Use [PillButton and BackButton](src/components/PillButton/PillButton.tsx) for every small header button: Back, Edit/Done, Select, Select All, Cancel, and round icon buttons (no label, so `aria-label` is required). `accent` shows the "on" state in the app's `--pill-accent` colour; set that variable once on the app's root class.

## Controls, settings, and styling

- Use [PillSwitch](src/components/Switch/PillSwitch.tsx) for every switch control. Choose its size from `xs` through `xl`. Give icon-only controls an accessible label.
- Use [WheelPicker](src/components/WheelPicker/WheelPicker.tsx) for iOS wheel choices (times, durations): one wheel per column, `loop={false}` for AM/PM, `suffix` for a unit. The caller draws the highlight band behind the wheels.
- Give an app its accent colour once on its root class: `--app-accent` colours the AppTemplate dock (active tab, round button) and `--pill-accent` the PillButtons.
- Use [OffsetSegmentedControl](src/components/OffsetSegmentedControl/OffsetSegmentedControl.tsx) for the phone's segmented choices. Give a segment a count badge with its `SegmentLabel` (for example, "Missed 3").
- Build Settings pages from [SettingsList](src/components/Apps/Settings/SettingsList.tsx). Use `SettingsPage` (sub-page with the glass back button), `SettingsSection` (uppercase label), `SettingsGroup` and `SettingsItem` (rounded list and its rows; `disabled` with no `onClick` reads "Not available yet"), `SettingsGlyph` (gradient icon square) and `SettingsTick`. Elsewhere, reuse [SettingsModuleHeader](src/components/Apps/Settings/SettingsModuleHeader.tsx) for a centred title with back, and [SettingsRow](src/components/Apps/Settings/SettingsRow.tsx) for compact icon-and-label rows.
- Iconify icons ship inside the UI from `src/icons.json`, registered in `main.tsx`; the phone never fetches them. After adding or renaming an icon, run `pnpm icons` ([scripts/icons.mjs](scripts/icons.mjs)) and commit the new `icons.json`. Write icon names as plain strings: one built at runtime (`solar:${x}`) is not found and loads from the internet.
- Show an app's icon with `appIcon(id)` from [registry.ts](src/components/Apps/registry.ts): it follows Settings > App Icons (Prism, Frost, Onyx in `img/apps`, or per app). Configure icon filenames in `config/DefaultPhoneData.json`. Keep images grouped by purpose under `web/img/` and preserve the same paths in `web/build/img/`.
- Use radius tokens from [theme.ts](src/theme/theme.ts) for shared shapes. Use `lpx()` for inline lengths from the 680px design and `phoneLength()` for 956-unit reference lengths. CSS under `src/` already scales plain `px` declarations through [postcss-phone-units.cjs](postcss-phone-units.cjs). Customize shared components through their supported props and Mantine Styles API.

## Shared state and FiveM integration

- Read and update phone preferences through [phoneUiConfig](src/stores/phoneUiConfig.ts). Use [photosStore](src/stores/photosStore.ts) for the media library, albums, and nearby-player lookup.
- Use [usePhoneTime](src/hooks/usePhoneTime.ts) for the phone clock and the [status bar store](src/stores/statusBar.ts) for status and home indicator colors. Clear a screen-specific color override when its screen unmounts.
- Alarms live in `phoneUiConfig.alarms` (saved with the phone prefs; the server normalizes them too). The stopwatch, timers and the phone's current minute live in [clock](src/stores/clock.ts); `ClockRunner` rings alarms, snoozes and timers whether the Clock app is open or not, each alarm with its sound from `ALARM_TONES` ([tones](src/utils/tones.ts)). A ring shows `RingScreen` on an open phone and peeks a closed one with the island ring card; the running timer (or a running stopwatch) sits in the island as `ClockIsland`. Open the Clock app on a tab with `openClockTab`.
- The Music widget shows [nowPlaying](src/stores/nowPlaying.ts): the Music app calls `setNowPlaying` when the track or play state changes and `setMusicControls` for play, next and previous.
- Toggle the torch through [torch](src/stores/torch.ts), so the lock screen and Control Center agree. Island mode flashes come from [islandFlash](src/stores/islandFlash.ts); a pill that stays on the island calls `setIslandPill(key, on)` there, so the status bar shrinks out of its way; `updatePhoneUiConfig` already fires them for silent, theme and mute changes.
- Call Lua through [fetchNui](src/utils/fetchNui.ts) and subscribe to Lua messages with [useNuiEvent](src/hooks/useNuiEvent.ts). Reuse the store action when the callback already has one. Pass preview data through the existing helper so browser previews exercise the same UI. `fetchNui` refuses an app's requests on weak signal or in Airplane mode: when an app gets a new callback that reaches the server, add its name to `appOf` in [stores/signal.ts](src/stores/signal.ts).
- Read the battery with `useBattery` from [battery](src/stores/battery.ts). Record audio with `getUserMedia({ audio: micAudio() })` from [microphone](src/utils/microphone.ts), so the mic picked in Settings is used.
- Draw part of the phone into an image with `elementToBlob` from [domImage](src/utils/domImage.ts); mark what to leave out with `data-screenshot-exclude`. Upload a capture with `uploadMedia` from [useCameraFeed](src/hooks/useCameraFeed.ts), which the camera and screenshots share.
- Use [usePhoneClipboard](src/hooks/usePhoneClipboard.ts) for copy actions. It handles clipboard restrictions in FiveM's embedded browser.
- Use [useLocales](src/providers/LocaleProvider.tsx) for user-facing text. Add English fallback entries in [locales/en.json](../locales/en.json).

## Phone numbers in every app

Every app must use the [shared phone number formatter](src/utils/phoneNumber.ts) wherever it displays or accepts a phone number. Follow `Config.PhoneFormatType` and `Config.PhoneNumberFormats`. Never hardcode separators, digit limits, or app-specific formatting.

- Render numbers and numeric caller or sender labels with [PhoneNumber](src/components/PhoneNumber.tsx) to preserve privacy settings. Pass `own` for the player's number.
- Use `phoneInputProps` with `tel` for number fields, `recipient` for name-or-number entry, and `search` for lookup. Enable `phoneNumbers: true` in [GlassDock](src/components/Glass/GlassDock.tsx) search and use `matchesPhone` for number matching.
- For custom keypads, use `phoneDigitLimit()` and `formatPhoneNumber()` from the same module. Keep raw values for routing and storage.
