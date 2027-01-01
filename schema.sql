-- GroupShield (@MyGroupShieldBot) — Cloudflare D1 (SQLite) Schema v3

CREATE TABLE IF NOT EXISTS chats (
  chat_id TEXT PRIMARY KEY,
  title TEXT,
  chat_type TEXT,
  rules TEXT DEFAULT '',
  welcome_enabled INTEGER DEFAULT 1,
  welcome_text TEXT DEFAULT 'Welcome {mention} to {chatname}!',
  goodbye_enabled INTEGER DEFAULT 0,
  goodbye_text TEXT DEFAULT 'Goodbye {first}!',
  clean_service INTEGER DEFAULT 0,
  captcha_enabled INTEGER DEFAULT 0,
  night_mode INTEGER DEFAULT 0,
  lang TEXT DEFAULT 'en',
  warn_limit INTEGER DEFAULT 3,
  warn_mode TEXT DEFAULT 'ban',
  flood_limit INTEGER DEFAULT 0,
  flood_mode TEXT DEFAULT 'mute',
  blocklist_mode TEXT DEFAULT 'delete',
  log_chat_id TEXT DEFAULT '',
  updated_at INTEGER DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS users (
  user_id TEXT PRIMARY KEY,
  username TEXT,
  first_name TEXT,
  last_seen INTEGER DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS warns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  reason TEXT DEFAULT '',
  warned_by TEXT DEFAULT '',
  created_at INTEGER DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_warns_chat_user ON warns(chat_id, user_id);

CREATE TABLE IF NOT EXISTS notes (
  chat_id TEXT NOT NULL,
  name TEXT NOT NULL,
  content TEXT NOT NULL,
  created_by TEXT DEFAULT '',
  updated_at INTEGER DEFAULT (unixepoch()),
  PRIMARY KEY (chat_id, name)
);

CREATE TABLE IF NOT EXISTS filters (
  chat_id TEXT NOT NULL,
  keyword TEXT NOT NULL,
  reply TEXT NOT NULL,
  created_by TEXT DEFAULT '',
  updated_at INTEGER DEFAULT (unixepoch()),
  PRIMARY KEY (chat_id, keyword)
);

CREATE TABLE IF NOT EXISTS blocklist (
  chat_id TEXT NOT NULL,
  word TEXT NOT NULL,
  PRIMARY KEY (chat_id, word)
);

CREATE TABLE IF NOT EXISTS locks (
  chat_id TEXT NOT NULL,
  lock_type TEXT NOT NULL,
  enabled INTEGER DEFAULT 1,
  PRIMARY KEY (chat_id, lock_type)
);

CREATE TABLE IF NOT EXISTS flood_tracker (
  chat_id TEXT PRIMARY KEY,
  last_user_id TEXT DEFAULT '',
  count INTEGER DEFAULT 0,
  updated_at INTEGER DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS approvals (
  chat_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  PRIMARY KEY (chat_id, user_id)
);

CREATE TABLE IF NOT EXISTS disabled_cmds (
  chat_id TEXT NOT NULL,
  cmd TEXT NOT NULL,
  PRIMARY KEY (chat_id, cmd)
);

CREATE TABLE IF NOT EXISTS feds (
  fed_id TEXT PRIMARY KEY,
  fed_name TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  created_at INTEGER DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS fed_chats (
  chat_id TEXT PRIMARY KEY,
  fed_id TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS fed_bans (
  fed_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  reason TEXT DEFAULT '',
  banned_by TEXT DEFAULT '',
  created_at INTEGER DEFAULT (unixepoch()),
  PRIMARY KEY (fed_id, user_id)
);

CREATE TABLE IF NOT EXISTS connections (
  user_id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL,
  updated_at INTEGER DEFAULT (unixepoch())
);
