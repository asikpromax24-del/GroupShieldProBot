// Lightweight Telegram Bot API wrapper for Cloudflare Workers (zero dependencies)

export async function tgCall(token, method, payload = {}) {
  const url = `https://api.telegram.org/bot${token}/${method}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({ ok: false, description: 'Invalid JSON response' }));
  return data;
}

export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function mentionHtml(user) {
  if (!user) return 'User';
  const name = escapeHtml(
    [user.first_name, user.last_name].filter(Boolean).join(' ') || user.username || String(user.id)
  );
  return `<a href="tg://user?id=${user.id}">${name}</a>`;
}

export function formatTemplate(template, user, chat) {
  const first = escapeHtml(user?.first_name || 'User');
  const last = escapeHtml(user?.last_name || '');
  const fullname = escapeHtml([user?.first_name, user?.last_name].filter(Boolean).join(' ') || 'User');
  const username = user?.username ? `@${escapeHtml(user.username)}` : mentionHtml(user);
  const mention = mentionHtml(user);
  const id = String(user?.id || '');
  const chatname = escapeHtml(chat?.title || 'this chat');

  return String(template || '')
    .replaceAll('{first}', first)
    .replaceAll('{last}', last)
    .replaceAll('{fullname}', fullname)
    .replaceAll('{username}', username)
    .replaceAll('{mention}', mention)
    .replaceAll('{id}', id)
    .replaceAll('{chatname}', chatname);
}

export async function sendMessage(token, chatId, text, extra = {}) {
  return tgCall(token, 'sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    ...extra,
  });
}

export async function editMessageText(token, chatId, messageId, text, extra = {}) {
  return tgCall(token, 'editMessageText', {
    chat_id: chatId,
    message_id: messageId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    ...extra,
  });
}

export async function deleteMessage(token, chatId, messageId) {
  return tgCall(token, 'deleteMessage', {
    chat_id: chatId,
    message_id: messageId,
  });
}

export async function isUserAdmin(token, chatId, userId, env = {}) {
  if (env.OWNER_ID && String(userId) === String(env.OWNER_ID)) return true;
  if (String(chatId) === String(userId)) return true; // private chat
  const res = await tgCall(token, 'getChatMember', {
    chat_id: chatId,
    user_id: userId,
  });
  if (!res.ok || !res.result) return false;
  return res.result.status === 'creator' || res.result.status === 'administrator';
}

export async function getBotId(token) {
  const res = await tgCall(token, 'getMe');
  return res.ok ? res.result.id : null;
}

export function parseDuration(input) {
  if (!input) return null;
  const match = String(input).trim().toLowerCase().match(/^(\d+)([mhdw])$/);
  if (!match) return null;
  const num = parseInt(match[1], 10);
  const unit = match[2];
  const multipliers = { m: 60, h: 3600, d: 86400, w: 604800 };
  const seconds = num * (multipliers[unit] || 60);
  return Math.floor(Date.now() / 1000) + seconds;
}

export async function resolveTargetUser(token, msg, args = [], lookupUsername = null) {
  // 1. Reply to message
  if (msg.reply_to_message?.from) {
    return { user: msg.reply_to_message.from, reason: args.join(' ').trim() };
  }
  // 2. Text mention entity
  const entities = msg.entities || [];
  for (const e of entities) {
    if (e.type === 'text_mention' && e.user) {
      return { user: e.user, reason: args.slice(1).join(' ').trim() };
    }
  }
  // 3. Numeric user ID as first arg
  if (args.length > 0 && /^\d{5,15}$/.test(args[0])) {
    const id = args[0];
    const member = await tgCall(token, 'getChatMember', { chat_id: msg.chat.id, user_id: id });
    if (member.ok && member.result?.user) {
      return { user: member.result.user, reason: args.slice(1).join(' ').trim() };
    }
    return { user: { id: Number(id), first_name: id }, reason: args.slice(1).join(' ').trim() };
  }
  // 4. @username lookup from D1 cache
  if (args.length > 0 && args[0].startsWith('@') && typeof lookupUsername === 'function') {
    const cached = await lookupUsername(args[0]);
    if (cached) {
      return { user: cached, reason: args.slice(1).join(' ').trim() };
    }
  }
  return { user: null, reason: args.join(' ').trim() };
}

export function restrictPermissions(allowAll = false) {
  return {
    can_send_messages: allowAll,
    can_send_audios: allowAll,
    can_send_documents: allowAll,
    can_send_photos: allowAll,
    can_send_videos: allowAll,
    can_send_video_notes: allowAll,
    can_send_voice_notes: allowAll,
    can_send_polls: allowAll,
    can_send_other_messages: allowAll,
    can_add_web_page_previews: allowAll,
  };
}
