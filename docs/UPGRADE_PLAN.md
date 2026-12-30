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

- **Auto-batch from channel posts** (Awakener `auto_batch.py`). Needs a
  `channel_post` handler and a time window stored in `kv`. Also needs the batch
  creation path in `link_generator.js` to be reused. Needs a test channel.
- **Token-verified shortener flow and bypass limits** (Awakener `security_panel.py`).
- **Credit packages, referral reward and UPI/QR** (Awakener `credit_config`).
  The bot already has QR payments in premium; check that before porting.
- **Timezone**: the Mini App and account pages show `Asia/Kathmandu`. Make it
  a single configurable constant.
- **Tests**: only the pure helpers are tested. Handlers need the SDK, so they
  can't run locally yet.
