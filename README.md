# GroupShield (`@MyGroupShieldBot`) — Cloudflare Workers + D1

**Protect. Manage. Automate. Grow.** — Smart anti-spam, group & channel management bot built for Cloudflare Workers + D1 (SQLite), zero external npm dependencies.

## অন্তর্ভুক্ত ফিচারসমূহ
- **অ্যাডমিন ও মডারেশন:** `/ban`, `/tban`, `/unban`, `/kick`, `/mute`, `/tmute`, `/unmute`, `/promote`, `/demote`, `/pin`, `/unpin`, `/del`, `/purge`, `/adminlist`, `/invitelink`, `/report` (`@admin`), `/info`, `/id`
- **ওয়ার্নিং ও অ্যাপ্রুভাল:** `/warn`, `/warns`, `/resetwarns`, `/setwarnlimit`, `/setwarnmode`, `/approve`, `/unapprove`, `/approved`
- **ওয়েলকাম, গুডবাই ও ক্যাপচা:** `/welcome`, `/setwelcome`, `/goodbye`, `/setgoodbye`, `/cleanservice`, `/captcha on|off`
- **রুলস:** `/rules`, `/setrules`, `/clearrules`
- **নোটস ও ফিল্টার:** `/save`, `/get` (`#name`), `/notes`, `/clear`, `/clearall`, `/filter`, `/filters`, `/stop`, `/stopall`
- **লক, ব্লকলিস্ট ও অ্যান্টি-ফ্লাড:** `/lock`, `/unlock`, `/locks` (`links`, `forward`, `media`, `stickers`, `gifs`, `all`), `/addblocklist`, `/rmblocklist`, `/blocklist`, `/setblocklistmode`, `/flood`, `/setflood`, `/setfloodmode`
- **ফেডারেশন, কানেকশন ও চ্যানেল:** `/newfed`, `/joinfed`, `/leavefed`, `/fban`, `/unfban`, `/fedinfo`, `/connect`, `/disconnect`, `/setlog`, `/unsetlog`, `/send` (চ্যানেল/গ্রুপ পোস্ট), `/broadcast` (owner), `/disable`, `/enable`, `/disabled`, `/settings`, `/help`

---

## ডিপ্লয় করার ধাপ (`@MyGroupShieldBot`)

### ১. `BOT_TOKEN` ও `OWNER_ID` সংগ্রহ করুন
1. Telegram-এ `@BotFather` → `/mybots` → `@MyGroupShieldBot` → **API Token** কপি করুন। *(নিরাপত্তার জন্য এটি কারো সাথে শেয়ার করবেন না।)*
2. নিজের Telegram User ID জানতে `@userinfobot`-এ গিয়ে `/start` দিন অথবা বট চালু হলে `/id` লিখুন।

### ২. Cloudflare D1 ডাটাবেজ তৈরি করুন
প্রজেক্ট ফোল্ডারে টার্মিনাল খুলে চালান:
```bash
npx wrangler login
npx wrangler d1 create groupshield-db
```
টার্মিনালে প্রাপ্ত `database_id` কপি করে `wrangler.toml`-এর `REPLACE_WITH_YOUR_D1_DATABASE_ID` জায়গায় বসান এবং `OWNER_ID`-তে আপনার User ID দিন।

এরপর টেবিলগুলো তৈরি করুন:
```bash
npx wrangler d1 execute groupshield-db --remote --file=./schema.sql
```

### ৩. Secret সেট করুন
```bash
npx wrangler secret put BOT_TOKEN
npx wrangler secret put WEBHOOK_SECRET
```
*(`WEBHOOK_SECRET`-এ নিজের তৈরি একটি লম্বা র‍্যান্ডম পাসওয়ার্ড দিন, যেমন `gs_secret_987654321`)*

### ৪. ডিপ্লয় করুন
```bash
npx wrangler deploy
```

### ৫. Webhook সেট করুন
ডিপ্লয় শেষে পাওয়া Worker URL দিয়ে ব্রাউজারে এই লিংকে যান:
```text
https://YOUR-WORKER-URL.workers.dev/registerwebhook?secret=YOUR_WEBHOOK_SECRET
```
`{"ok": true, "result": true, "description": "Webhook was set"}` দেখালেই **GroupShield (`@MyGroupShieldBot`)** লাইভ!

এবার `@MyGroupShieldBot`-কে আপনার গ্রুপ/চ্যানেলে **Admin** হিসেবে অ্যাড করে (`Delete Messages`, `Ban Users`, `Pin Messages`, `Invite Users` পারমিশন সহ) `/help` লিখে ব্যবহার শুরু করুন।
