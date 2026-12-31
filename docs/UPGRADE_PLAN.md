# Upgrade plan (from Awakener File-Store and Bot API 10.x research)

Source of the feature gap: `Awakener-bots/File-Store` (Python/Pyrogram + MongoDB).
Bot API research: the Bot API changelog up to 10.5 (Nov–Dec 2026).

## Done in this round

- **Filename quality detection** (`tgcloud/lib/helper/quality.js`), ported from the
  Awakener `quality_detector.py`. Tokens are matched with boundaries, so `4KB`
  and `1720p` no longer match. Two episodes of one show are never treated as
  quality variants. Covered by `npm test` (`tests/quality.test.mjs`).
- **Mini App**
  - Fixed HTML entities (`&#128081;`) shown as literal text. Fixed a corrupted
    cp1252 byte sequence in the source (the em dash and ellipsis characters).
  - Native Back button on sub-screens (settings, media).
  - Live theme updates through `themeChanged`.
  - Search box in settings (filters by label or key).

## Round 2

- **Auto-batch from channel posts** (Awakener `auto_batch.py`), in JS:
  - `handlers/channel_post.js` records quality-tagged files from the DB channel
    (one kv record per post, so posts never race each other).
  - `tasks/autobatch.js` groups consecutive posts with the same base name and
    quality. A run becomes a batch link once it has enough files and the window
    has passed. Smaller runs are dropped. Batch links go to the log channel.
  - Settings in `/settings`: **Auto Batch** (on/off), **Auto Batch Window**
    (10–600 s) and **Auto Batch Min Files** (2–100).
  - Pure logic in `lib/helper/autobatch.js`, tested in `tests/autobatch.test.mjs`.
    The full flow is tested in `tests/autobatch.flow.test.mjs` against an in-memory SDK fake.
- **Timezone**: all dates now use India time (IST), set in one place
  (`lib/helper/timezone.js`). This covers the bot's error log, premium
  expiry, account pages and the Mini App. It replaces the old Nepal time.

## Bot API 10.x features worth adopting (next)

| Feature (Bot API) | Use in this bot |
| --- | --- |
| Ephemeral messages (10.2, 10.4 callback replies) | "Only you can see this" access notices in groups |
| Rich messages and buttons inside them (10.3) | Richer file cards with native buttons |
| Guest mode (10.0) | Let the bot answer when mentioned in any chat |
| `setMySettings` and `getMe` → `BotFullInfo` (10.5) | Set privacy, inline and group settings from the admin panel |
| Owner invite links `t.me/botinvite/<bot>` (10.5) | Invite users to the bot's private chat |
| Mini App origin protection (from 20 Jul 2026) | Mini App already calls only same-origin endpoints |

## Not done yet (need decisions or live testing)

- **Auto-batch against a live channel.** The logic is tested offline, but it
  still needs one real run in a test channel to confirm the Bot API delivers
  `channel_post` updates as expected.
- **Token-verified shortener flow and bypass limits** (Awakener `security_panel.py`).
- **Credit packages, referral reward and UPI/QR** (Awakener `credit_config`).
  The bot already has QR payments in premium; check that before porting.
- **Tests**: only the pure helpers are tested. Handlers need the SDK, so they
  can't run locally yet.

## Round 3: group commands with ephemeral replies

- The bot used to ignore every group message. Now `/start`, `/info`, `/premium`,
  `/app` and `/help` in a group get a reply that points to the private chat (`lib/plugins/group.js`).
  - An administrator bot sends an ephemeral message (Bot API 10.2+,
    `ephemeral_message_parameters.receiver_user_id`), so only the sender sees it.
  - Other bots reply publicly and the reply is deleted after 60 s.
  - Group replies never contain files, account data or payment details.
- Bot API note: since 10.3 the receiver goes inside `ephemeral_message_parameters`.
  The old flat `receiver_user_id` is no longer documented.
- Delivery of ephemeral messages is not guaranteed, so the bot never relies on
  one for anything important.

## Feature status against Awakener File-Store

| Awakener feature | Status here |
| --- | --- |
| Batch / genlink / flink / quality grouping | Already present |
| Auto batch from channel posts | Done (round 2) |
| Quality detection | Done (round 1) |
| Force subscribe, join requests | Already present |
| Premium plans, QR payments, expiry | Already present |
| Shortener, credits, referrals | Already present |
| Broadcast | Already present |
| Small-caps / fancy fonts | Already present (`/style`) |
| Group replies | Done (round 3) |
| Token-based access links and bypass limits | Done (round 4): expiry, invalid-attempt block, bypass log |
| Credit packages (per-package price list) | Done (round 6) |
| Security panel (bypass logs) | Not yet |
| Route, about/others commands | Not yet |

## Round 4: shortener bypass protection

- **Token expiry** (`tokenExpiryMinutes`, default 0 = never). An expired link is
  deleted and the user gets a message to start again.
- **Invalid-attempt limit** (`tokenMaxInvalid`, default 5, 0 = off). Invalid,
  reused or someone else's tokens count as attempts, and so do "too fast" returns.
  After the limit, the user is blocked for `tokenBlockHours` (default 24).
  The counter lives in `kv` with a TTL, so it resets by itself.
- **Bypass log**: each attempt is posted to the log channel with the reason and the count.
- Pure rules in `lib/helper/tokenPolicy.js`, tested in `tests/tokenPolicy.test.mjs`.
  The wiring in `tokenSystem` is not covered by an end-to-end test yet, because it
  needs a fake database.

## Round 5: Mini App account page

- **Invite & earn card**: shows the referral link, a Copy button and a Share button
  (opens the Telegram share sheet). Shows the referral count and the credit reward.
  The link comes from the server (`referral.link`), not from the client.
- **Wallet card**: credits, plus a usage bar (used out of total).
- The `me` endpoint returns two new fields, `referral` and `wallet`. Existing fields are unchanged.
- Mini App behaviour is tested in `tests/miniapp.flow.test.mjs` with jsdom (`npm test`).

## Round 6: credit packs

- **Setting `creditPackTxt`** ("Credit Packs"), one pack per line: `10 credits ➜ ₹50`.
  Empty means the feature is hidden.
- **Buy Credits** button in the premium menu (shown only when packs exist), with its own list.
- Packs reuse the premium payment flow: choose a pack, choose a payment method,
  send the screenshot, staff approve or reject. Approval adds credits instead of premium time.
  The user gets a "Credits Added" message with the new balance.
- Pure parsing in `lib/helper/creditPacks.js` (tested in `tests/creditPacks.test.mjs`).
- `tests/modules.load.test.mjs` imports every bot module under the SDK fake, to catch load-time errors.

## Round 7: security panel

- New **Security** button in `/settings` (admins and the owner only). It opens a status page:
  token expiry, invalid-attempt limit, block duration, users with attempts, users blocked now.
- **Offenders**: ranked list, 8 per page, with per-user Unblock buttons.
- **Reset counters**: asks for confirmation, then clears every attempt counter.
- Counters are the same `tokfail:<id>` entries the shortener writes, so the panel
  and the bypass protection always agree. Only the first 1000 counters are listed.
- Logic in `lib/helper/security.js`, tested in `tests/security.test.mjs`.
  The callbacks in `lib/plugins/security.js` load in `tests/modules.load.test.mjs`.

## Round 8: genlink from files and the full command set

- **Genlink from a file.** Uploaders send a file to the bot. It's copied into the DB channel and the
  reply holds the normal and shortener links, the same as Awakener's `single_file_gen_handler`.
  Staff albums still go to broadcast.
- **Multi-DB routing.** With Multi Channel on, new files go round-robin over the main DB channel and
  the extra channels in `extraDbChannels`. The counter is `kv.incr("db:route")`.
- **Bans.** `/ban` and `/unban` (admins are protected). A banned user gets a notice on messages and
  button presses. Staff can't be banned.
- **Credits.** `/credits`, `/buycredits`, `/referral` for users. `/addcredit`, `/removecredit`,
  `/setcredit`, `/creditstats`, `/listcredits` for staff.
- **Premium.** `/mypremium` and `/checkpremium` (both show the info card), `/premiumusers`,
  `/removepremium`, `/approvepayment <id> <plan>` (same effect as the Approve button).
- **Staff.** `/usage` (bot data, since serverless has no CPU or RAM counters), `/autobatch on|off|status`,
  `/security`, `/broadcast` (alias of `/b`).
- **Uploaders.** `/cancelbatch` (and `/cancel`).
- **Auto-forward.** `/set_forward_config` (owner) sets the source and target channel. New posts from the
  source are copied to the target. `/forward_old` copies a range (owner, up to 50 posts).
- **Help.** `/help` lists only the commands that the caller can use. `/about` shows the About page.
- **Route.** Not ported. Awakener's `route.py` only serves the README as a web page, which a serverless
  bot doesn't need.
- Pure helpers in `lib/helper/commandArgs.js`, `dbRouting.js`, `credits.js`, tested in
  `tests/commands.test.mjs`. Direct upload has a flow test (`tests/directUpload.flow.test.mjs`).
- Not tested end-to-end: the ban and staff command handlers. They need a database, and the fake SDK
  doesn't have one.

## Round 9: DB channel failover and Bot API 10.5 check

- **Failover.** A file copy tries the routed DB channel first, then the rest of the pool in order.
  A flood limit (`retry_after`) stops the loop, since another channel would hit it too. The user is
  told only if every channel fails. `candidateOrder` is tested in `tests/commands.test.mjs`, and the
  flow is covered in `tests/directUpload.flow.test.mjs`.
- **Bot API 10.5 (`getMe` returns `BotFullInfo`).** Every `getMe` call reads only `id`, `username` and
  `first_name`, which `BotFullInfo` keeps. No code reads the fields that 10.5 removed from `User`, so
  nothing needed changing.

## Round 10: rich UI

- **Rich messages (Bot API 10.1+).** `lib/helper/richDoc.js` builds one document as rich HTML
  (`sendRichMessage`) and as classic HTML from the same calls. `lib/helper/richSend.js` sends the rich
  version and falls back to classic when it fails or is over 32768 characters.
- **Converted to rich:** `/credits`, `/referral`, `/help`, `/info` (and `/mypremium`, `/checkpremium`),
  `/usage`, `/creditstats`, `/listcredits`.
- **Kept classic on purpose:** panels that edit in place (settings, security, payment and plan screens).
  The reference notes that rich edits can lose custom emoji, and those panels rely on them.
- Buttons stay as inline keyboards. Rich button syntax (`<tg-button>`, `RichMessageButton`) is not used
  yet, because the exact field names are not confirmed.
- Tests: `tests/richDoc.test.mjs` (pure) and `tests/richSend.flow.test.mjs` (rich, fallback, too long).
  Nothing has been sent to a live Telegram client.

## Round 9: rich messages (Bot API 10.1 to 10.3)

- `lib/helper/richDoc.js` builds one document (`createDoc`) that renders as both rich HTML and classic
  HTML. Limit 32768 characters.
- `lib/helper/richSend.js` (`sendRich`) sends `sendRichMessage` first and falls back to classic
  `sendMessage` on any non-flood error or an oversized document. Flood limits still throw.
- Rich output: `/wallet`, `/referral`, `/help`, `/info`, `/usage`, `/creditstats`, `/listcredits`.
- Panels that edit in place stay classic. Rich edits can lose custom emoji.
- Caveat: button syntax for rich messages is not verified against a live API. Buttons stay on
  `reply_markup`. Tests use the fake SDK only.

## Round 10: small caps everywhere

- **Fixed `trSmallCaps`.** It used to change every letter outside `{}` and `<>`, which broke HTML
  entities (`&amp;` became `&ᴀᴍᴘ;`), links and IDs inside `<code>`, `@mentions`, `/commands` and bare
  URLs. Now only words change. `lib/helper/smallCaps.js`, tested in `tests/smallcaps.test.mjs`.
- **One place for the bot.** `lib/helper/styledApi.js` is the Bot API client every module now uses.
  It styles HTML text, captions, callback alerts and button labels on the way out. Raw and MarkdownV2
  text, and every other API method, pass through unchanged.
- **Rich messages.** Documents from `richDoc.js` set headings, labels and sentences in small caps.
  Values, codes and links are kept exact. `/help` keeps the command names exact.
- **Command menu.** Descriptions are styled in small caps. Command names stay as they are.
- **Mini App.** `font-variant-caps: all-small-caps` on the page, with code, inputs and data excluded.
  The text itself is unchanged, so the page's labels and tests still match.
- The remaining English in messages that the wrapper doesn't cover (plain text with no `parse_mode`)
  is deliberately left alone, so nothing that the user typed is changed.

## Round 11: Mini App redesign and credit activity

- **Bottom tabs.** Home, Activity, and Settings (staff only). The media player hides them.
- **Home.** Gradient hero, stats strip (credits count up, friends, plan), wallet card with a usage ring,
  invite card (copy and share), then the grouped account cards as before.
- **Activity.** New tab with the last 30 days of credit movements: downloads, referrals, shortener
  rewards, pack purchases, daily credits, refunds, staff changes. Newest first, in IST.
  Stored as one `kv` entry per movement (`led:<id>:<time>`, 30-day TTL, the SDK maximum), so writes
  never race. A failed log write never blocks the action it describes.
- **Settings.** Live "N of M settings" count while searching. Toast on save.
- **Safety unchanged.** Every value still goes in as text, with no `innerHTML`. Activity labels are
  mapped server-side from known kinds, so stored text can't inject markup.
- **Not done.** Bypass and shortener statistics (Awakener `bypass_stats`, `shortener_stats`) and
  custom reply texts (`reply_txt`). Still open.

## Round 12: /stream for big videos

- **Cause.** Bot API downloads (`getFile`) are capped at 20 MB. The old size check was commented
  out, so a bigger video was accepted and then failed silently in the player.
- **Fix.** `lib/helper/streamPlan.js` decides the delivery. Up to 20 MB (inclusive) opens in the
  Mini App. Anything larger, or with no size, is re-sent in the chat by `file_id` using the
  matching method (`sendVideo`, `sendAudio`, `sendPhoto`, `sendVoice`, `sendAnimation`,
  `sendDocument`). Re-sending by `file_id` does not download the file, so it works at any size
  the bot holds. Telegram's own player takes over.
- **SVG** is never played, in the app or in the chat.
- Tests: `tests/streamPlan.test.mjs`, `tests/stream.flow.test.mjs`.
- **Known limit.** The media endpoint re-streams from the start of the file for every 384 KB chunk,
  so a 20 MB file costs about 500 MB of Bot API traffic. A cache or a larger chunk needs a check of
  the Serverless response size first. Not changed.

## Round 13: shortener and bypass stats, Not Admin Text

- **Stats.** `lib/helper/stats.js` keeps permanent `kv` counters: shortener completions, bypass
  attempts (total, blocked, and by reason: invalid, foreign, fast, other). Counts are bumped where
  the events happen, and a failing counter never blocks verification.
- **`/shortstats`** (staff) shows the totals. `/shortstats clear` resets the bypass counters only,
  like Awakener's `clear_bypass_logs`. Shortener totals are kept.
- **Not Admin Text.** A regular user who sends a staff command gets the `notAdminTxt` setting, as
  Awakener's reply text does. Before, nothing was sent, and the setting was never read. The default
  text is now neutral, "This command is for admins only" (it was a rude line).
- Tests: `tests/stats.test.mjs`, `tests/notadmin.flow.test.mjs`.
- **Not done.** Awakener's `reply_txt` is a generic reply, which is covered by the Not Admin Text.
  The media chunk cost (Round 12) is still open.

## Round 14: Mini App visual check

- **Rendered and checked.** A headless Chromium now renders `miniapp/index.html` with a fake
  Telegram WebApp (390 px wide, 2x). Home, Activity and Settings were captured and reviewed. The
  check runs outside the repo, in a scratch directory.
- **Settings.** Save and its status now share one row under each field. Before, the button sat
  about 40 px lower, with a gap under the field.
- **Known in the sandbox only.** Emoji show as empty boxes because the sandbox has no emoji font.
  Real phones render them. Small caps fall back to synthesized caps in the sandbox's font.
- **Still open.** Bot-wide polish is not complete. The Round 12 media chunk cost is still open.
  Real-device checks (Telegram iOS and Android, light and dark themes) have not been done.

## Round 15: unused settings

- **Audit.** Every editable text and setting was checked for a reader in the code. Only `helpTxt`
  had none.
- **Fix.** `/help` now sends the admin's Help Text after the command list, when it is set. A blank
  value counts as unset. The text uses the same HTML and placeholders as the other text settings.
- **Test.** `tests/help.flow.test.mjs` covers unset, set, and blank.

## Round 16: command routing check

- **Test.** `tests/commandRoutes.test.mjs` fails if a command shown in `/help` or the command menu
  has no handler, and if a staff-only name is routed in the public map. `message.js` exports
  `COMMAND_ROUTES` for it.
- **Result.** Every listed command has a handler. No change was needed in routing.

## Round 17: file delivery when Telegram limits the bot

- **Problem.** The delivery loop in `/start` swallowed every copy failure and kept calling after
  a flood limit (429). A large link could fail on every remaining file, with no notice to the user.
- **Fix.** `lib/helper/delivery.js` (`copyAll`) stops at a flood limit, and skips only the bad file
  otherwise. When the delivery is incomplete, the user gets a note with the count sent and how to
  get the rest. In credit mode the credit is returned, so a retry is free.
- **Known effect.** A retry re-sends the files that arrived the first time, so the user may see
  duplicates.
- **Tests.** `tests/delivery.test.mjs` (4 cases: complete, skip one, flood stop, notice text).

## Round 18: shortener reward can't be claimed twice

- **Bug.** The reward path read the token, then deleted it, then paid. Two requests with the same
  token sent together could both pass the read, and both paid. A double tap on the shortener link
  was enough to trigger it.
- **Fix.** `Database.claimToken` deletes the token and reports whether this call removed it. Only
  the request that claims it is paid. The other one gets the invalid-token message.
- **Tests.** `tests/shortener.reward.test.mjs` pays once for a repeated token. A mutation check
  (removing the claim) makes the second-request test fail.

## Round 19: genlink wrong input

- **Before.** Each wrong input in the genlink flow added a new error message, and the chat filled
  with them.
- **Now.** The error is shown in the prompt message itself, the user's wrong message is removed,
  and the wait state is kept. If the prompt is gone, the error is sent as a plain message.
- **Still open.** After the 2-minute wait ends, the old prompt stays on screen. Nothing edits it,
  because the platform has no timers.
- **Tests.** `tests/genlink.input.test.mjs` (3 cases).

## Round 20: faster big files, genlink timeouts, and a silent auto-delete bug

- **Bug: auto-delete never ran.** `/start` enqueued the task `startDeleteMsg`, but the file is
  `tasks/startdeleteMsg.js`. The SDK matches task names to file names exactly, so the delete
  never ran. An enqueue failure there also surfaced as a delivery error after the files had
  already arrived. Fixed the name, and an enqueue failure is now logged, not shown.
- **Test.** `tests/taskNames.test.mjs` fails if any enqueued name has no task file. It fails on
  the old misspelling and passes on the fix.
- **Big files, part 1.** The Mini App asks for 1.5 MB parts (`tgcloud/lib/helper/mediaChunks.js`
  on the server, `CHUNK_LARGE` in the page). Each call re-reads from the start, so fewer calls
  cuts the transfer. If the platform refuses a large part, the rest of that file uses 384 KB.
  The platform's real limit is still untested (no live probe yet).
- **Tests.** `tests/mediaChunks.test.mjs` (size rules). `tests/media.player.test.mjs` (in jsdom:
  plays with large parts, and falls back to small ones after a refusal).
- **Genlink timeout, part 2.** When a prompt starts waiting, a delayed task `linkExpire` is
  queued for 125 seconds. It edits the prompt to "timed out" unless the user is still on that
  prompt. Tests: `tests/linkExpire.test.mjs`.

## Round 21: Awakener feature check, transactions in chat, episode auto-batch

Checked every Awakener command, callback and payment path against this bot. Results:

- **Commands.** All 27 Awakener commands are routed (checked against `COMMAND_ROUTES`).
- **Transactions.** `/credits` has a Transactions button that shows the last 10 movements as a
  table, with signed amounts. Source: the activity log from Round 11. `tests/history.test.mjs`.
- **Auto-batch episode mode.** New setting `autoBatchEpisode` (off by default, so nothing changes
  on upgrade). Off = season mode, one quality across episodes (the existing behaviour). On =
  episode mode, all qualities of one episode, each quality once per batch. Awakener's default is
  episode; ours stays season so existing auto-batches don't change. Tests in
  `tests/autobatch.test.mjs` and `tests/quality.test.mjs`.
- **Start and force-subscribe photos.** Already covered by the `startPics` and `forcePics`
  settings (picture URLs shown as link previews). Awakener uploads a photo instead; we don't add
  a second image path.
- **Bypass and shortener stats.** Covered in Round 13 (`/shortstats`, `/shortstats clear`).
- **Not done: Telegram Stars.** Awakener's Stars button has no handler, so there is nothing to
  port. A real Stars flow needs `pre_checkout_query` updates. The SDK docs do not say the platform
  delivers them, and a payment without a confirmed fulfilment path could charge users without
  giving credits. Left out until the platform's support is confirmed.
- **Callback fix.** `handlePremiumCallback`'s guard was always true. It now accepts exactly the
  routed prefixes (`buy_premuim`, `refer_users`, `prm_`, `crd_`) and rejects everything else.

## Round 22: Mini App polish and safer settings

Mini App:
- **Unsaved settings are protected.** Edited settings cards get a gold edge and "Unsaved changes".
  Leaving Settings (tab, Back, or Refresh) asks first with the native confirm. Declining keeps the
  edits. Saving clears the mark.
- **Activity filters.** All / Earned / Spent. The list shows up to 30 entries (was 10, see `me.js`).
  Rows are built from text nodes only.
- **Refresh button** in the header reloads the current screen. Hidden on the media player.
- **Screen readers.** `aria-live` moved off the whole main area. Every screen change re-rendered the
  full page and was announced again. Toasts keep their own live region.

Tests: `tests/miniapp.flow.test.mjs` (5 new: refresh, filters, unsaved-edit confirm both ways, no
prompt when clean). Visual check not run this round (no headless browser in the sandbox).

## Round 23: no upstream identity in the shipped config

- **Owner.** `OWNER_ID` was the upstream author's Telegram ID. A deployer who didn't change it
  would have given that person owner rights over their bot. It is now `0` (not set). `0` matches
  no real user, so nobody has owner rights until the deployer sets it. The admin list shows
  "Not set in env.js" in that case, and the command menu skips chat `0`.
- **Tutorial link.** The upstream group invite is removed. `Tutorial` is empty by default, and the
  shortener page only adds the Tutorial button when a valid https URL is set. Before, an empty URL
  made Telegram reject the whole message.
- **Left as placeholders (set them before you deploy):** `SECRET_KEY` (`change-me`), the channel
  IDs (`-100`), and `MINIAPP_URL`. These are already documented in the README.
- **Tests.** `tests/config.defaults.test.mjs`.
