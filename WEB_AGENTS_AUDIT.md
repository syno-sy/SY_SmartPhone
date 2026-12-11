# Web rules audit

The web UI follows many of the reuse rules in [web/AGENTS.md](web/AGENTS.md). The main gaps are custom Messages sheets, Phone tabs and scroll controls, duplicated contact parsing, and untranslated text.

## Findings

### 1. Messages sheets use custom overlays

New Message, group info, forwarding, media picking, and message actions each render their own overlay. In the browser, pressing Escape in New Message closed the entire phone. Pressing Escape in the shared Settings drawer closed the drawer and kept Settings open.

The rule calls for `usePhoneDrawer()` or a controlled `PhoneDrawer` for bottom sheets. Preserve sheet-specific actions and selection state when moving each sheet.

[New Message](web/src/components/Apps/Message/NewMessageSheet.tsx#L231) · [Group info](web/src/components/Apps/Message/GroupInfoSheet.tsx#L140) · [Forwarding](web/src/components/Apps/Message/ForwardSheet.tsx#L73) · [Media picker](web/src/components/Apps/Message/ComposerExtras.tsx#L288) · [Message actions](web/src/components/Apps/Message/MessageActions.tsx#L105)

### 2. Phone manages its floating tabs separately

Phone uses `PhoneAppPage` and `GlassDock` and manages tab selection inside the app. The floating-tab rule calls for `AppTemplate`. Keep the existing search, badges, and contact-detail navigation when moving the tabs.

[Phone dock](web/src/components/Apps/Phone/Phone.tsx#L296) · [AppTemplate](web/src/components/Apps/AppTemplate.tsx#L86)

### 3. Photos passes an unused default tab value

Photos passes `defaultTab="library"`, but `createAppTabs` generates `"1"` and `"2"`. With no saved tab, Library opens via the first-tab fallback. The explicit default needs to match one of the declared values.

[Photos tabs](web/src/components/Apps/Photos/Photos.tsx#L74) · [Tab value generation](web/src/components/Apps/AppTemplate.tsx#L64)

### 4. Phone has custom scroll containers and a segmented filter

Recent calls, contacts, and voicemail use CSS scroll containers. The All/Missed filter is built from `Glass`, a sliding indicator, and two buttons. The shared components for these controls are `PhoneScrollArea` and `OffsetSegmentedControl`. Preserve the contacts index scroll behavior and the missed-calls filter.

[All/Missed filter](web/src/components/Apps/Phone/PhoneCalls.tsx#L38) · [Calls scroll container](web/src/components/Apps/Phone/PhoneCalls.tsx#L74) · [Contacts scroll container](web/src/components/Apps/Phone/PhoneContacts.tsx#L71) · [Voicemail scroll container](web/src/components/Apps/Phone/PhoneVoicemail.tsx#L77)

### 5. Contact parsing is duplicated

Phone, Messages, and Photos each normalize the response from `phone:getContacts`. The Phone helper handles legacy flag names such as `fav` and `block`. Messages reads only the boolean `favorite` field, and Photos projects the contact to a name and number.

Reuse the existing Phone parser where it matches the feature's input rules. Keep the feature-specific fields at the call site.

[Existing Phone parser](web/src/components/Apps/Phone/phoneFormat.ts#L101) · [Messages parser](web/src/components/Apps/Message/Message.tsx#L57) · [Photos parser](web/src/components/Apps/Photos/MediaDetailPage.tsx#L36)

### 6. Some user-facing strings miss localization

The Photos Add by URL dialog shows `photos.addByUrl`, `photos.addByUrlDescription`, and `photos.url` as raw keys. All three are absent from the English fallback. The About, Lock Screen, and Wallpaper Settings pages also contain hardcoded English.

[Photos dialog](web/src/components/Apps/Photos/LibraryPage.tsx#L49) · [About](web/src/components/Apps/Settings/modules/About/About.tsx#L20) · [Lock Screen](web/src/components/Apps/Settings/modules/LockScreen/LockScreen.tsx#L45) · [Wallpaper](web/src/components/Apps/Settings/modules/Wallpaper/Wallpaper.tsx#L38) · [English fallback](locales/en.json)

### 7. The Settings back button lacks an accessible label

`SettingsModuleHeader` renders an icon-only back button without an accessible name. Adding a localized label to the shared header would cover all its callers.

[Shared Settings header](web/src/components/Apps/Settings/SettingsModuleHeader.tsx#L14)

## Rules already followed

- All six switch controls use `PillSwitch`. The only Mantine `ScrollArea` is inside `PhoneScrollArea`, where it sets `type="never"`.
- Share Contact and the Photos media-detail actions use the shared drawer provider. The prompt and confirmation callers checked use `usePhoneModal`.
- Settings and Photos albums use `useStackNav`. App entries and Prism icons come from the shared registry.
- The reviewed copy actions, Lua callbacks, preferences, and media-library operations use the existing clipboard hook, NUI helpers, and stores.

## Verification

`pnpm run typecheck` passed. Browser checks reproduced the Messages Escape behavior and the missing Photos labels. This was a read-only review of the application code.
