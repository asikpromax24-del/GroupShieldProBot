// Cloudflare D1 Database layer (parameterized queries)

export async function ensureChat(db, chat) {
  if (!chat?.id) return null;
  const chatId = String(chat.id);
  const title = chat.title || chat.first_name || '';
  const chatType = chat.type || 'group';
  await db
    .prepare(
      `INSERT INTO chats (chat_id, title, chat_type) VALUES (?, ?, ?)
       ON CONFLICT(chat_id) DO UPDATE SET title = excluded.title, chat_type = excluded.chat_type, updated_at = unixepoch()`
    )
    .bind(chatId, title, chatType)
    .run();
  return getChat(db, chatId);
}

export async function getChat(db, chatId) {
  const row = await db.prepare('SELECT * FROM chats WHERE chat_id = ?').bind(String(chatId)).first();
  if (row) return row;
  return {
    chat_id: String(chatId),
    title: '',
    chat_type: 'group',
    rules: '',
    welcome_enabled: 1,
    welcome_text: 'Welcome {mention} to {chatname}!',
    goodbye_enabled: 0,
    goodbye_text: 'Goodbye {first}!',
    clean_service: 0,
    captcha_enabled: 0,
    night_mode: 0,
    lang: 'en',
    warn_limit: 3,
    warn_mode: 'ban',
    flood_limit: 0,
    flood_mode: 'mute',
    blocklist_mode: 'delete',
    log_chat_id: '',
  };
}

export async function updateChatField(db, chatId, field, value) {
  const allowed = new Set([
    'rules',
    'welcome_enabled',
    'welcome_text',
    'goodbye_enabled',
    'goodbye_text',
    'clean_service',
    'captcha_enabled',
    'night_mode',
    'lang',
    'warn_limit',
    'warn_mode',
    'flood_limit',
    'flood_mode',
    'blocklist_mode',
    'log_chat_id',
  ]);
  if (!allowed.has(field)) throw new Error('Invalid chat field');
  await db
    .prepare(`UPDATE chats SET ${field} = ?, updated_at = unixepoch() WHERE chat_id = ?`)
    .bind(value, String(chatId))
    .run();
}

export async function upsertUser(db, user) {
  if (!user?.id) return;
  await db
    .prepare(
      `INSERT INTO users (user_id, username, first_name) VALUES (?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET username = excluded.username, first_name = excluded.first_name, last_seen = unixepoch()`
    )
    .bind(String(user.id), user.username || '', user.first_name || '')
    .run();
}


export async function getUserByUsername(db, username) {
  if (!username) return null;
  const clean = String(username).replace(/^@/, '').toLowerCase();
  const row = await db
    .prepare('SELECT user_id, username, first_name FROM users WHERE LOWER(username) = ? LIMIT 1')
    .bind(clean)
    .first();
  if (!row) return null;
  return { id: Number(row.user_id), username: row.username, first_name: row.first_name || row.username };
}

// --- Warns ---
export async function addWarn(db, chatId, userId, reason, warnedBy) {
  await db
    .prepare('INSERT INTO warns (chat_id, user_id, reason, warned_by) VALUES (?, ?, ?, ?)')
    .bind(String(chatId), String(userId), reason || '', String(warnedBy || ''))
    .run();
  return getWarns(db, chatId, userId);
}

export async function getWarns(db, chatId, userId) {
  const { results } = await db
    .prepare('SELECT id, reason, created_at FROM warns WHERE chat_id = ? AND user_id = ? ORDER BY id ASC')
    .bind(String(chatId), String(userId))
    .all();
  return results || [];
}

export async function resetWarns(db, chatId, userId) {
  await db.prepare('DELETE FROM warns WHERE chat_id = ? AND user_id = ?').bind(String(chatId), String(userId)).run();
}

// --- Notes ---
export async function saveNote(db, chatId, name, content, createdBy) {
  await db
    .prepare(
      `INSERT INTO notes (chat_id, name, content, created_by) VALUES (?, ?, ?, ?)
       ON CONFLICT(chat_id, name) DO UPDATE SET content = excluded.content, created_by = excluded.created_by, updated_at = unixepoch()`
    )
    .bind(String(chatId), name.toLowerCase(), content, String(createdBy || ''))
    .run();
}

export async function getNote(db, chatId, name) {
  return db
    .prepare('SELECT name, content FROM notes WHERE chat_id = ? AND name = ?')
    .bind(String(chatId), name.toLowerCase())
    .first();
}

export async function listNotes(db, chatId) {
  const { results } = await db
    .prepare('SELECT name FROM notes WHERE chat_id = ? ORDER BY name ASC')
    .bind(String(chatId))
    .all();
  return (results || []).map((r) => r.name);
}

export async function deleteNote(db, chatId, name) {
  await db.prepare('DELETE FROM notes WHERE chat_id = ? AND name = ?').bind(String(chatId), name.toLowerCase()).run();
}

export async function clearAllNotes(db, chatId) {
  await db.prepare('DELETE FROM notes WHERE chat_id = ?').bind(String(chatId)).run();
}

// --- Filters ---
export async function addFilter(db, chatId, keyword, reply, createdBy) {
  await db
    .prepare(
      `INSERT INTO filters (chat_id, keyword, reply, created_by) VALUES (?, ?, ?, ?)
       ON CONFLICT(chat_id, keyword) DO UPDATE SET reply = excluded.reply, created_by = excluded.created_by, updated_at = unixepoch()`
    )
    .bind(String(chatId), keyword.toLowerCase(), reply, String(createdBy || ''))
    .run();
}

export async function listFilters(db, chatId) {
  const { results } = await db
    .prepare('SELECT keyword, reply FROM filters WHERE chat_id = ? ORDER BY keyword ASC')
    .bind(String(chatId))
    .all();
  return results || [];
}

export async function deleteFilter(db, chatId, keyword) {
  await db
    .prepare('DELETE FROM filters WHERE chat_id = ? AND keyword = ?')
    .bind(String(chatId), keyword.toLowerCase())
    .run();
}

export async function clearAllFilters(db, chatId) {
  await db.prepare('DELETE FROM filters WHERE chat_id = ?').bind(String(chatId)).run();
}

// --- Blocklist ---
export async function addBlockWord(db, chatId, word) {
  await db
    .prepare('INSERT OR IGNORE INTO blocklist (chat_id, word) VALUES (?, ?)')
    .bind(String(chatId), word.toLowerCase())
    .run();
}

export async function removeBlockWord(db, chatId, word) {
  await db
    .prepare('DELETE FROM blocklist WHERE chat_id = ? AND word = ?')
    .bind(String(chatId), word.toLowerCase())
    .run();
}

export async function listBlockWords(db, chatId) {
  const { results } = await db
    .prepare('SELECT word FROM blocklist WHERE chat_id = ? ORDER BY word ASC')
    .bind(String(chatId))
    .all();
  return (results || []).map((r) => r.word);
}

// --- Locks ---
export async function setLock(db, chatId, lockType, enabled) {
  await db
    .prepare(
      `INSERT INTO locks (chat_id, lock_type, enabled) VALUES (?, ?, ?)
       ON CONFLICT(chat_id, lock_type) DO UPDATE SET enabled = excluded.enabled`
    )
    .bind(String(chatId), lockType.toLowerCase(), enabled ? 1 : 0)
    .run();
}

export async function getLocks(db, chatId) {
  const { results } = await db
    .prepare('SELECT lock_type, enabled FROM locks WHERE chat_id = ? AND enabled = 1')
    .bind(String(chatId))
    .all();
  return new Set((results || []).map((r) => r.lock_type));
}

// --- Anti-Flood ---
export async function trackFlood(db, chatId, userId) {
  const cid = String(chatId);
  const uid = String(userId);
  const now = Math.floor(Date.now() / 1000);
  const row = await db.prepare('SELECT last_user_id, count, updated_at FROM flood_tracker WHERE chat_id = ?').bind(cid).first();
  if (!row || row.last_user_id !== uid || now - row.updated_at > 15) {
    await db
      .prepare(
        `INSERT INTO flood_tracker (chat_id, last_user_id, count, updated_at) VALUES (?, ?, 1, ?)
         ON CONFLICT(chat_id) DO UPDATE SET last_user_id = excluded.last_user_id, count = 1, updated_at = excluded.updated_at`
      )
      .bind(cid, uid, now)
      .run();
    return 1;
  }
  const next = row.count + 1;
  await db
    .prepare('UPDATE flood_tracker SET count = ?, updated_at = ? WHERE chat_id = ?')
    .bind(next, now, cid)
    .run();
  return next;
}

// --- Approvals ---
export async function setApproval(db, chatId, userId, approved) {
  if (approved) {
    await db.prepare('INSERT OR IGNORE INTO approvals (chat_id, user_id) VALUES (?, ?)').bind(String(chatId), String(userId)).run();
  } else {
    await db.prepare('DELETE FROM approvals WHERE chat_id = ? AND user_id = ?').bind(String(chatId), String(userId)).run();
  }
}

export async function isApproved(db, chatId, userId) {
  const row = await db
    .prepare('SELECT 1 FROM approvals WHERE chat_id = ? AND user_id = ?')
    .bind(String(chatId), String(userId))
    .first();
  return !!row;
}

export async function listApproved(db, chatId) {
  const { results } = await db.prepare('SELECT user_id FROM approvals WHERE chat_id = ?').bind(String(chatId)).all();
  return (results || []).map((r) => r.user_id);
}

// --- Disabled Commands ---
export async function setCmdDisabled(db, chatId, cmd, disabled) {
  const c = cmd.toLowerCase().replace(/^\//, '');
  if (disabled) {
    await db.prepare('INSERT OR IGNORE INTO disabled_cmds (chat_id, cmd) VALUES (?, ?)').bind(String(chatId), c).run();
  } else {
    await db.prepare('DELETE FROM disabled_cmds WHERE chat_id = ? AND cmd = ?').bind(String(chatId), c).run();
  }
}

export async function isCmdDisabled(db, chatId, cmd) {
  const row = await db
    .prepare('SELECT 1 FROM disabled_cmds WHERE chat_id = ? AND cmd = ?')
    .bind(String(chatId), cmd.toLowerCase().replace(/^\//, ''))
    .first();
  return !!row;
}

export async function listDisabledCmds(db, chatId) {
  const { results } = await db
    .prepare('SELECT cmd FROM disabled_cmds WHERE chat_id = ? ORDER BY cmd ASC')
    .bind(String(chatId))
    .all();
  return (results || []).map((r) => r.cmd);
}

// --- Federations ---
export async function createFed(db, fedId, fedName, ownerId) {
  await db
    .prepare('INSERT INTO feds (fed_id, fed_name, owner_id) VALUES (?, ?, ?)')
    .bind(fedId, fedName, String(ownerId))
    .run();
}

export async function getFed(db, fedId) {
  return db.prepare('SELECT * FROM feds WHERE fed_id = ?').bind(fedId).first();
}

export async function joinFed(db, chatId, fedId) {
  await db
    .prepare(
      `INSERT INTO fed_chats (chat_id, fed_id) VALUES (?, ?)
       ON CONFLICT(chat_id) DO UPDATE SET fed_id = excluded.fed_id`
    )
    .bind(String(chatId), fedId)
    .run();
}

export async function leaveFed(db, chatId) {
  await db.prepare('DELETE FROM fed_chats WHERE chat_id = ?').bind(String(chatId)).run();
}

export async function getChatFed(db, chatId) {
  const row = await db.prepare('SELECT fed_id FROM fed_chats WHERE chat_id = ?').bind(String(chatId)).first();
  return row ? getFed(db, row.fed_id) : null;
}

export async function fedBan(db, fedId, userId, reason, bannedBy) {
  await db
    .prepare(
      `INSERT INTO fed_bans (fed_id, user_id, reason, banned_by) VALUES (?, ?, ?, ?)
       ON CONFLICT(fed_id, user_id) DO UPDATE SET reason = excluded.reason, banned_by = excluded.banned_by, created_at = unixepoch()`
    )
    .bind(fedId, String(userId), reason || '', String(bannedBy || ''))
    .run();
}

export async function fedUnban(db, fedId, userId) {
  await db.prepare('DELETE FROM fed_bans WHERE fed_id = ? AND user_id = ?').bind(fedId, String(userId)).run();
}

export async function isFedBanned(db, fedId, userId) {
  return db
    .prepare('SELECT reason FROM fed_bans WHERE fed_id = ? AND user_id = ?')
    .bind(fedId, String(userId))
    .first();
}

// --- Connections ---
export async function setConnection(db, userId, chatId) {
  await db
    .prepare(
      `INSERT INTO connections (user_id, chat_id) VALUES (?, ?)
       ON CONFLICT(user_id) DO UPDATE SET chat_id = excluded.chat_id, updated_at = unixepoch()`
    )
    .bind(String(userId), String(chatId))
    .run();
}

export async function getConnection(db, userId) {
  const row = await db.prepare('SELECT chat_id FROM connections WHERE user_id = ?').bind(String(userId)).first();
  return row ? row.chat_id : null;
}

export async function clearConnection(db, userId) {
  await db.prepare('DELETE FROM connections WHERE user_id = ?').bind(String(userId)).run();
}

export async function getAllChats(db) {
  const { results } = await db.prepare('SELECT chat_id FROM chats').all();
  return (results || []).map((r) => r.chat_id);
}

export async function listGroupChats(db) {
  const { results } = await db
    .prepare("SELECT chat_id, title, chat_type FROM chats WHERE chat_type IN ('group', 'supergroup') ORDER BY updated_at DESC LIMIT 30")
    .all();
  return results || [];
}
