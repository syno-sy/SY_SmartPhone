# Lua duplication audit

SY_SmartPhone is a FiveM resource that runs phone apps across client Lua, server Lua, and the in-game web UI. The review assumes several players can use calls, messaging, and sharing at the same time. The scan covered all 29 workspace Lua files, including the manifest, with 8,462 lines total.

## Start with these

### 1. Reuse the existing phone state and profile helpers

The Phone app has its own copy of the phone state initializer and its own fetch of the player's name and number. The initializer in `client/functions.lua` also normalizes `PhoneData.IsDead`, which the app copy omits.

Replace the app copies with `EnsurePhoneData()` and `SyncSelfPhoneData()`. Check the cached profile fallback when the server callback fails and confirm the death flag still behaves as expected.

[Shared client helpers](client/functions.lua#L18) · [Phone app initializer](client/apps/phone.lua#L221) · [Phone app profile refresh](client/apps/phone.lua#L357)

### 2. Remove the duplicate dark-mode boolean parser

`normalizeDarkMode` and `toBoolean` have identical bodies. They accept booleans, treat nonzero numbers as true, and fall back for unrecognized strings. Reuse `toBoolean` in the settings and setup paths so they interpret persisted values the same way.

[Existing parser](server/functions.lua#L136) · [Duplicate parser](server/functions.lua#L203) · [Setup caller](server/functions.lua#L1074)

### 3. Use one server lookup for the player behind a phone number

Calls and Messages each normalize a phone number, walk online players, and return the first matching server ID. Both copies treat `555-0101` and `5550101` as the same number. A change to the matching rule needs to reach call routing and message delivery together.

Move `toPhoneKey` and `getSourceByPhoneNumber` into the existing server helper area. Preserve the current fallback when a player has no framework phone number and the `nil` result for an offline match.

[Phone lookup](server/apps/phone.lua#L628) · [Messages lookup](server/apps/message.lua#L175) · [Existing server identity helpers](server/functions.lua#L1118)

### 4. Keep one validator for configurable SQL table names

Settings, Phone, and Messages each define the same `sanitizeTableName`. All three keep names made of letters, digits, and underscores and log invalid values before using the supplied fallback.

Reuse the validator in `server/functions.lua`, with each caller passing its own default table name. Check that blank settings and invalid names still take the same paths.

[Settings validator](server/functions.lua#L92) · [Phone copy](server/apps/phone.lua#L53) · [Messages copy](server/apps/message.lua#L71)

### 5. Reuse the string helpers and keep the two input rules explicit

Phone, Messages, and Photos trim and limit text with copies of the same logic. The client already has `ToCleanString` and `ToOptionalString`. Two client apps wrap them in functions that only forward the arguments. Server settings and ESX also share an effectively identical string-only variant.

Remove the client wrappers and share the server implementations by input rule. Some callers accept a number and turn it into text, while settings and ESX accept strings only. Preserve that distinction and make the strict helper available before ESX loads if that copy is removed.

[Client helpers](client/functions.lua#L3) · [Phone wrapper](client/apps/phone.lua#L4) · [Messages wrappers](client/apps/message.lua#L1) · [Server helpers](server/functions.lua#L1118) · [Phone server copy](server/apps/phone.lua#L88) · [Messages server copy](server/apps/message.lua#L58) · [Photos server copy](server/apps/photos.lua#L10) · [ESX string-only copy](modules/Frameworks/esx/server.lua#L51)

### 6. Share the SDrop distance and recipient checks

The nearby-picker and both server share handlers use the same 10-metre limit. The contact and media handlers also repeat the checks for SDrop, valid player entities, the same routing bucket, and distance. A range change in one copy could make the picker offer a player who cannot receive the share.

Use one shared distance value and one server-side eligibility check. Keep media's existing numeric conversion and the contact handler's identity checks at their entry points. Check the boundary at 10 metres and players in separate routing buckets.

[Nearby picker](client/apps/photos.lua#L99) · [Contact sharing](server/apps/message.lua#L1004) · [Media sharing](server/apps/photos.lua#L228)

## Review the differences before merging

### 7. Resolve saved contact names through one lookup

`getContactName` compares the original strings for call history and incoming calls. `GetPhoneContactName` strips formatting for Messages and call participants. A contact saved as `5550101` can show its name in Messages and its number on a call from `555-0101`.

Reuse one lookup for numeric phone numbers and keep each caller's fallback. Confirm how existing contacts with no digits should be handled before removing the exact-match path.

[Both lookups](client/apps/phone.lua#L1045) · [Incoming call](client/apps/phone.lua#L1116) · [Message notification](client/apps/message.lua#L389)

### 8. Share the message formats between client and server

Both sides normalize page limits, timestamps, flags, channel types, message types, and unread totals. The accepted message types and the text and audio limits are defined twice. Adding a type or increasing a limit in one place can make the client relabel or trim something the server accepts.

Start with the shared type lists, length limits, and identical normalizers. Keep per-endpoint page limits and server-side content validation. Check unread totals on incomplete rows because the server tolerates a missing row where the client expects normalized entries.

[Client normalizers](client/apps/message.lua#L9) · [Client content caps](client/apps/message.lua#L88) · [Server types and caps](server/apps/message.lua#L1) · [Server normalizers](server/apps/message.lua#L84) · [Server unread count](server/apps/message.lua#L194)

### 9. Parse the same inbox data once per client response

The client extracts the channel list, unread total, and own phone number again in the inbox fetch, thread fetch, and send response. Group actions already route some of this through `setChannelState`.

Reuse a single response reader for those three fields and keep request-specific replies in their handlers. Verify the cached inbox survives a failed request and that refresh events still fire at their current call sites.

[Existing state update](client/apps/message.lua#L224) · [Inbox fetch](client/apps/message.lua#L263) · [Thread fetch](client/apps/message.lua#L323) · [Send response](client/apps/message.lua#L531) · [Group response](client/apps/message.lua#L657)

### 10. Centralize the local call-end cleanup

Local hang-up and the server's cancellation event both clear call state, stop the animation or prop when needed, update the server call flag, and notify the UI. The local route sends the cancellation request. The server event has an extra UI action for an ongoing call, and the routes choose voicemail differently.

Extract the common cleanup and UI synchronization. Keep who tells the server to cancel and when to offer voicemail at the two entry points. Check local hang-up, remote decline, and unanswered calls separately.

[Local hang-up](client/apps/phone.lua#L941) · [Remote cancellation](client/apps/phone.lua#L1073) · [Existing reset helper](client/apps/phone.lua#L486)

### 11. Run each contact fallback once

Update and delete each repeat a local contact edit after a successful server reply without a contacts list, and again when the server callback is unavailable. The same missing-contact error and NUI update have to stay aligned in both branches.

Make one local update path and one local delete path within those handlers. Preserve server-declared errors, server-provided lists, and the fallback for absent lists.

[Update fallback in server-success path](client/apps/phone.lua#L744) · [Update fallback after callback failure](client/apps/phone.lua#L789) · [Delete alternatives](client/apps/phone.lua#L812)

### 12. Reuse message row fields across database reads

Fetching a conversation and fetching a message by ID select the same ten columns. The code also maps most of the row twice. The list mapper suppresses deleted content and reactions, while the by-ID reader returns the stored values.

Share the column list first. If the row mapping is consolidated later, preserve the distinction between stored data used by server operations and the visible message sent to clients.

[List mapper](server/apps/message.lua#L293) · [Conversation query](server/apps/message.lua#L433) · [By-ID query and mapper](server/apps/message.lua#L639)

### 13. Reuse the message refresh response after edits

Deleting a message and reacting to a message finish with the same silent member notification and refresh of the thread and inbox. Group edits and additions also duplicate their own group refresh response.

Use a shared response builder for the delete and reaction pair. Reuse one group refresh for the group pair if both are selected. Keep message ownership, membership, group admin, and payment checks with the operations they protect.

[Delete response](server/apps/message.lua#L1228) · [Reaction response](server/apps/message.lua#L1269) · [Group edit response](server/apps/message.lua#L1531) · [Group add response](server/apps/message.lua#L1555)

### 14. Reuse the framework fallback and shared player fields

ESX, QBCore, Qbox, and the generic server fallback each scan identifiers for a licence. QBCore and Qbox also repeat the extraction of character name, phone number, and bank balance from the player object.

Share the licence scan and the common player-field readers if both adapters need changes. Preserve each framework's identity lookup order and its own banking and inventory calls. The framework entry points load before `server/functions.lua`, so a reusable helper must be available when they call it.

[ESX fallback](modules/Frameworks/esx/server.lua#L7) · [QBCore reads](modules/Frameworks/qbcore/server.lua#L7) · [Qbox reads](modules/Frameworks/qbox/server.lua#L5) · [Generic fallback](server/functions.lua#L5) · [Manifest order](fxmanifest.lua#L35)

## Smaller cleanups

### 15. Reuse the common phone-open and cancel entry points

The keyboard command and usable-item event repeat the battery check, profile sync, and UI open. The three cancel buttons register identical Lua functions.

Use one common open sequence and one cancel callback registered under the three existing names. Keep the keyboard command's extra checks for an already open phone and the pause menu.

[Keyboard and item paths](client/client.lua#L188) · [Cancel registrations](client/apps/phone.lua#L534)

### 16. Reuse the notification sender from Messages

The generic notification sender and the Messages path both send the same envelope with an ID, app, title, body, and 7-second lifetime. Both check the battery before showing it.

Let the existing sender accept the Messages icon and ID prefix. Keep the Messages-specific sender name, group preview, and `notify` check in Messages.

[Common sender](client/ui/ui.lua#L153) · [Messages sender](client/apps/message.lua#L383)

### 17. Keep one sound-volume clamp

Client and server sound each default a missing volume to `0.5` and clamp it to `0–1` using different code. Share that rule in `shared/sounds.lua` so both sides use the same default.

The server still needs to clamp values it receives from a client. Check omitted values and values outside the range.

[Client clamp](client/sound.lua#L11) · [Server clamp](server/sound.lua#L17) · [Shared sound definitions](shared/sounds.lua#L1)

### 18. Reuse the Photos album checks

Adding photos to an album and removing one run the same query to verify album ownership. The media and album lists also repeat the same conversion from a database timestamp to the web UI format.

Reuse an album ownership check and a local timestamp formatter. Keep the separate media ownership check when linking a photo and the ownership filter in the delete query.

[Add-photo ownership check](server/apps/photos.lua#L173) · [Remove-photo ownership check](server/apps/photos.lua#L201) · [Media timestamps](server/apps/photos.lua#L115) · [Album timestamps](server/apps/photos.lua#L145)

### 19. Reuse email and password validation during setup

Account creation and setup login both trim email and password to 50 characters and produce the same required-field errors. A change to input limits in one path can leave the other with different rules.

Reuse the login field parser inside account creation after its required-name check. Keep the current validation order and the creation-only fields.

[Account creation parser](server/functions.lua#L875) · [Login parser](server/functions.lua#L906)

## Review summary

Start with items **1, 2, and 4**. Their duplicate bodies account for roughly 80 removable Lua lines after wiring the callers to the existing helpers. The other items have behavior differences worth checking individually. The review used static code inspection, including the manifest load order and caller searches. Runtime checks would follow any approved refactor.
