// Main GroupShield (@MyGroupShieldBot) Telegram Group & Channel Management Bot logic

import {
  tgCall,
  escapeHtml,
  mentionHtml,
  formatTemplate,
  sendMessage,
  editMessageText,
  deleteMessage,
  isUserAdmin,
  parseDuration,
  resolveTargetUser,
  restrictPermissions,
} from './telegram.js';
import * as db from './db.js';

const HELP_CATEGORIES = {
  main: {
    text: (botName) =>
      `<b>${escapeHtml(botName)} — Help Menu</b>\n\nChoose a category below to view available commands:`,
    buttons: [
      [
        { text: '👮 Admin', callback_data: 'help:admin' },
        { text: '⚠️ Warns', callback_data: 'help:warns' },
      ],
      [
        { text: '👋 Welcome & CAPTCHA', callback_data: 'help:welcome' },
        { text: '🔒 Locks & Anti-Spam', callback_data: 'help:locks' },
      ],
      [
        { text: '📝 Notes & Filters', callback_data: 'help:notes' },
        { text: '🌐 Federations & Logs', callback_data: 'help:feds' },
      ],
    ],
  },
  admin: {
    text: () =>
      `<b>👮 Admin & Moderation</b>\n` +
      `/ban [reason] — Ban a user\n` +
      `/tban &lt;10m|2h|1d|1w&gt; [reason] — Temporary ban\n` +
      `/unban — Unban a user\n` +
      `/kick [reason] — Kick a user\n` +
      `/mute [reason] — Mute a user\n` +
      `/tmute &lt;10m|2h|1d|1w&gt; [reason] — Temporary mute\n` +
      `/unmute — Unmute a user\n` +
      `/promote — Promote user to admin\n` +
      `/demote — Demote an admin\n` +
      `/pin [notify] / /unpin — Pin/unpin replied message\n` +
      `/del — Delete replied message\n` +
      `/purge — Delete messages from replied message to latest\n` +
      `/adminlist — List chat admins\n` +
      `/invitelink — Export chat invite link\n` +
      `/info / /id — Show user & chat ID info\n` +
      `/report (or @admin) — Report replied message to admins`,
  },
  warns: {
    text: () =>
      `<b>⚠️ Warnings & Approvals</b>\n` +
      `/warn [reason] — Warn a user\n` +
      `/warns — Check a user's warnings\n` +
      `/resetwarns — Clear a user's warnings\n` +
      `/setwarnlimit &lt;number&gt; — Set max warns (default 3)\n` +
      `/setwarnmode &lt;ban|kick|mute&gt; — Action when limit reached\n` +
      `/approve — Exempt a user from locks/blocklist/antiflood\n` +
      `/unapprove — Remove exemption\n` +
      `/approved — List approved user IDs`,
  },
  welcome: {
    text: () =>
      `<b>👋 Welcome, Goodbye & CAPTCHA</b>\n` +
      `/welcome on|off — Toggle welcome messages\n` +
      `/setwelcome &lt;text&gt; — Set custom welcome\n` +
      `/goodbye on|off — Toggle goodbye messages\n` +
      `/setgoodbye &lt;text&gt; — Set custom goodbye\n` +
      `/cleanservice on|off — Auto-delete join/leave notices\n` +
      `/captcha on|off — Require button verification for new members\n` +
      `/rules — Show group rules\n` +
      `/setrules &lt;text&gt; / /clearrules\n\n` +
      `<i>Variables:</i> <code>{first} {last} {fullname} {username} {mention} {id} {chatname}</code>`,
  },
  locks: {
    text: () =>
      `<b>🔒 Locks, Blocklist & Anti-Flood</b>\n` +
      `/lock &lt;type&gt; / /unlock &lt;type&gt; / /locks\n` +
      `Types: <code>links</code>, <code>forward</code>, <code>media</code>, <code>stickers</code>, <code>gifs</code>, <code>all</code>\n\n` +
      `/addblocklist &lt;word&gt; / /rmblocklist &lt;word&gt;\n` +
      `/blocklist — List blocked words\n` +
      `/setblocklistmode &lt;delete|warn|mute|ban|kick&gt;\n\n` +
      `/flood — Check anti-flood setting\n` +
      `/setflood &lt;count|off&gt; — Set consecutive message limit\n` +
      `/setfloodmode &lt;mute|ban|kick&gt;`,
  },
  notes: {
    text: () =>
      `<b>📝 Notes, Filters & Disabling</b>\n` +
      `/save &lt;name&gt; &lt;text&gt; — Save a note (or reply to text)\n` +
      `/get &lt;name&gt; or <code>#name</code> — Get a saved note\n` +
      `/notes — List all notes\n` +
      `/clear &lt;name&gt; / /clearall\n\n` +
      `/filter &lt;keyword&gt; &lt;reply&gt; — Add auto-reply filter\n` +
      `/filters — List filters\n` +
      `/stop &lt;keyword&gt; / /stopall\n\n` +
      `/disable &lt;cmd&gt; / /enable &lt;cmd&gt; / /disabled`,
  },
  feds: {
    text: () =>
      `<b>🌐 Federations, Connections & Logs</b>\n` +
      `/newfed &lt;name&gt; — Create a new federation\n` +
      `/joinfed &lt;fed_id&gt; — Join current chat to a fed\n` +
      `/leavefed — Leave current federation\n` +
      `/fban [reason] — Ban user across entire fed\n` +
      `/unfban — Unban user from fed\n` +
      `/fedinfo — Show current chat's federation\n\n` +
      `/connect &lt;chat_id&gt; / /disconnect — Manage group from DM\n` +
      `/setlog — Set current chat/channel as log channel\n` +
      `/unsetlog — Disable log channel\n` +
      `/send &lt;chat_id&gt; &lt;text&gt; — Post to a channel/group (owner/admin)\n` +
      `/settings — Show current chat settings`,
  },
};

async function logAction(token, database, chatId, htmlText) {
  try {
    const cfg = await db.getChat(database, chatId);
    if (cfg.log_chat_id) {
      await sendMessage(token, cfg.log_chat_id, htmlText);
    }
  } catch {
    // ignore log failures
  }
}

async function applyPunishment(token, chatId, userId, mode, untilDate = 0) {
  if (mode === 'ban') {
    await tgCall(token, 'banChatMember', { chat_id: chatId, user_id: userId, until_date: untilDate || undefined });
  } else if (mode === 'kick') {
    await tgCall(token, 'banChatMember', { chat_id: chatId, user_id: userId });
    await tgCall(token, 'unbanChatMember', { chat_id: chatId, user_id: userId, only_if_banned: true });
  } else if (mode === 'mute') {
    await tgCall(token, 'restrictChatMember', {
      chat_id: chatId,
      user_id: userId,
      permissions: restrictPermissions(false),
      until_date: untilDate || undefined,
    });
  }
}

export async function handleUpdate(update, env) {
  const token = env.BOT_TOKEN;
  const database = env.DB;
  const botName = env.BOT_NAME || 'GroupShield';

  if (update.callback_query) {
    return handleCallback(update.callback_query, env, botName);
  }

  const msg = update.message || update.channel_post;
  if (!msg) return;

  const chat = msg.chat;
  const user = msg.from;
  if (chat) await db.ensureChat(database, chat);
  if (user) await db.upsertUser(database, user);

  // Handle new members (Welcome, CleanService, FedBan check, CAPTCHA)
  if (msg.new_chat_members?.length) {
    const cfg = await db.getChat(database, chat.id);
    if (cfg.clean_service) {
      await deleteMessage(token, chat.id, msg.message_id);
    }
    const fed = await db.getChatFed(database, chat.id);
    for (const member of msg.new_chat_members) {
      if (member.is_bot) continue;
      await db.upsertUser(database, member);

      // Auto-enforce federation ban
      if (fed) {
        const fb = await db.isFedBanned(database, fed.fed_id, member.id);
        if (fb) {
          await tgCall(token, 'banChatMember', { chat_id: chat.id, user_id: member.id });
          await sendMessage(
            token,
            chat.id,
            `🌐 ${mentionHtml(member)} was automatically banned (Federation: <b>${escapeHtml(fed.fed_name)}</b>).${fb.reason ? `\nReason: ${escapeHtml(fb.reason)}` : ''}`
          );
          continue;
        }
      }

      if (cfg.captcha_enabled) {
        await tgCall(token, 'restrictChatMember', {
          chat_id: chat.id,
          user_id: member.id,
          permissions: restrictPermissions(false),
        });
        await sendMessage(
          token,
          chat.id,
          `👋 Welcome ${mentionHtml(member)}!\nPlease tap the button below to verify you are human:`,
          {
            reply_markup: {
              inline_keyboard: [
                [{ text: '✅ I am human', callback_data: `captcha:${member.id}` }],
              ],
            },
          }
        );
      } else if (cfg.welcome_enabled && cfg.welcome_text) {
        await sendMessage(token, chat.id, formatTemplate(cfg.welcome_text, member, chat));
      }
    }
    return;
  }

  // Handle member leaving
  if (msg.left_chat_member) {
    const cfg = await db.getChat(database, chat.id);
    if (cfg.clean_service) {
      await deleteMessage(token, chat.id, msg.message_id);
    }
    if (cfg.goodbye_enabled && cfg.goodbye_text && !msg.left_chat_member.is_bot) {
      await sendMessage(token, chat.id, formatTemplate(cfg.goodbye_text, msg.left_chat_member, chat));
    }
    return;
  }

  const text = (msg.text || msg.caption || '').trim();
  const isGroup = chat.type === 'group' || chat.type === 'supergroup';

  // Quick @admin report mention
  if (isGroup && /^@admin(s)?\b/i.test(text) && msg.reply_to_message) {
    await sendMessage(token, chat.id, `🚨 Reported to group admins.`, {
      reply_to_message_id: msg.reply_to_message.message_id,
    });
    await logAction(
      token,
      database,
      chat.id,
      `<b>#REPORT</b>\n<b>Chat:</b> ${escapeHtml(chat.title)}\n<b>By:</b> ${mentionHtml(user)}`
    );
    return;
  }

  // Parse slash/exclamation command
  const cmdMatch = text.match(/^[\/!]([a-zA-Z0-9_]+)(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]*))?$/);
  if (cmdMatch) {
    const cmd = cmdMatch[1].toLowerCase();
    const rest = (cmdMatch[2] || '').trim();
    const args = rest ? rest.split(/\s+/) : [];
    await handleCommand(cmd, args, rest, msg, env, botName);
    return;
  }

  // Hashtag note shortcut: #notename
  if (text.startsWith('#') && !text.includes(' ') && text.length > 1) {
    const noteName = text.slice(1).toLowerCase();
    const targetChatId = isGroup ? chat.id : (await db.getConnection(database, user?.id)) || chat.id;
    const note = await db.getNote(database, targetChatId, noteName);
    if (note) {
      await sendMessage(token, chat.id, formatTemplate(note.content, user, chat), {
        reply_to_message_id: msg.message_id,
      });
      return;
    }
  }

  // Group automated checks (skip admins & approved users)
  if (isGroup && user && !user.is_bot) {
    const admin = await isUserAdmin(token, chat.id, user.id, env);
    const approved = admin || (await db.isApproved(database, chat.id, user.id));

    if (!approved) {
      const cfg = await db.getChat(database, chat.id);

      // 1. Anti-Flood
      if (cfg.flood_limit >= 3) {
        const count = await db.trackFlood(database, chat.id, user.id);
        if (count >= cfg.flood_limit) {
          await applyPunishment(token, chat.id, user.id, cfg.flood_mode || 'mute');
          await sendMessage(
            token,
            chat.id,
            `🌊 ${mentionHtml(user)} triggered anti-flood (${count} msgs). Action: <b>${cfg.flood_mode || 'mute'}</b>.`
          );
          return;
        }
      }

      // 2. Locks
      const locks = await db.getLocks(database, chat.id);
      if (locks.size > 0) {
        const hasLink = /https?:\/\/|t\.me\/|www\./i.test(text);
        const isForward = !!(msg.forward_date || msg.forward_origin);
        const isMedia = !!(msg.photo || msg.video || msg.document || msg.audio || msg.voice);
        const isSticker = !!msg.sticker;
        const isGif = !!msg.animation;

        const violated =
          locks.has('all') ||
          (locks.has('links') && hasLink) ||
          (locks.has('forward') && isForward) ||
          (locks.has('media') && isMedia) ||
          (locks.has('stickers') && isSticker) ||
          (locks.has('gifs') && isGif);

        if (violated) {
          await deleteMessage(token, chat.id, msg.message_id);
          return;
        }
      }

      // 3. Blocklist
      if (text) {
        const words = await db.listBlockWords(database, chat.id);
        const lower = text.toLowerCase();
        const hit = words.find((w) => lower.includes(w));
        if (hit) {
          await deleteMessage(token, chat.id, msg.message_id);
          const mode = cfg.blocklist_mode || 'delete';
          if (mode === 'warn') {
            const warns = await db.addWarn(database, chat.id, user.id, `Blocked word: ${hit}`, 'bot');
            if (warns.length >= cfg.warn_limit) {
              await applyPunishment(token, chat.id, user.id, cfg.warn_mode || 'ban');
              await db.resetWarns(database, chat.id, user.id);
              await sendMessage(token, chat.id, `🚫 ${mentionHtml(user)} reached warn limit (blocklist).`);
            } else {
              await sendMessage(token, chat.id, `⚠️ ${mentionHtml(user)} warned (${warns.length}/${cfg.warn_limit}) for blocked word.`);
            }
          } else if (['mute', 'ban', 'kick'].includes(mode)) {
            await applyPunishment(token, chat.id, user.id, mode);
            await sendMessage(token, chat.id, `🚫 ${mentionHtml(user)} punished (<b>${mode}</b>) for blocked word.`);
          }
          return;
        }
      }
    }

    // 4. Custom Filters / Auto-Replies
    if (text) {
      const filters = await db.listFilters(database, chat.id);
      const lower = text.toLowerCase();
      for (const f of filters) {
        if (lower.includes(f.keyword)) {
          await sendMessage(token, chat.id, formatTemplate(f.reply, user, chat), {
            reply_to_message_id: msg.message_id,
          });
          break;
        }
      }
    }
  }
}

async function handleCallback(cb, env, botName) {
  const token = env.BOT_TOKEN;
  const database = env.DB;
  const data = cb.data || '';
  const chatId = cb.message?.chat?.id;
  const msgId = cb.message?.message_id;

  if (data.startsWith('help:')) {
    const key = data.split(':')[1];
    const cat = HELP_CATEGORIES[key];
    if (cat && chatId && msgId) {
      const text = typeof cat.text === 'function' ? cat.text(botName) : cat.text;
      const keyboard =
        key === 'main'
          ? HELP_CATEGORIES.main.buttons
          : [[{ text: '⬅️ Back to Help Menu', callback_data: 'help:main' }]];
      await editMessageText(token, chatId, msgId, text, {
        reply_markup: { inline_keyboard: keyboard },
      });
    }
    await tgCall(token, 'answerCallbackQuery', { callback_query_id: cb.id });
    return;
  }

  if (data.startsWith('captcha:')) {
    const targetId = data.split(':')[1];
    if (String(cb.from?.id) !== targetId) {
      await tgCall(token, 'answerCallbackQuery', {
        callback_query_id: cb.id,
        text: 'This verification button is not for you.',
        show_alert: true,
      });
      return;
    }
    await tgCall(token, 'restrictChatMember', {
      chat_id: chatId,
      user_id: cb.from.id,
      permissions: restrictPermissions(true),
    });
    const cfg = await db.getChat(database, chatId);
    const doneText = cfg.welcome_enabled && cfg.welcome_text
      ? formatTemplate(cfg.welcome_text, cb.from, cb.message.chat)
      : `✅ ${mentionHtml(cb.from)} verified!`;
    await editMessageText(token, chatId, msgId, doneText);
    await tgCall(token, 'answerCallbackQuery', { callback_query_id: cb.id, text: 'Verified!' });
  }
}

async function handleCommand(cmd, args, rest, msg, env, botName) {
  const token = env.BOT_TOKEN;
  const database = env.DB;
  const user = msg.from;
  const isPrivate = msg.chat.type === 'private';

  // Determine target chat (supports /connect in private DM)
  let targetChatId = msg.chat.id;
  if (isPrivate && !['start', 'help', 'connect', 'disconnect', 'id', 'info', 'broadcast', 'send', 'newfed'].includes(cmd)) {
    const connected = await db.getConnection(database, user?.id);
    if (connected) targetChatId = connected;
  }

  const requireAdmin = async () => {
    const ok = await isUserAdmin(token, targetChatId, user?.id, env);
    if (!ok) {
      await sendMessage(token, msg.chat.id, '❌ Only group admins can use this command.', {
        reply_to_message_id: msg.message_id,
      });
    }
    return ok;
  };

  // Check if command is disabled for non-admins
  if (!isPrivate && (await db.isCmdDisabled(database, targetChatId, cmd))) {
    if (!(await isUserAdmin(token, targetChatId, user?.id, env))) return;
  }

  switch (cmd) {
    case 'start':
      return sendMessage(
        token,
        msg.chat.id,
        `🛡️ Hello! I am <b>${escapeHtml(botName)}</b> (${escapeHtml(env.BOT_USERNAME || '@MyGroupShieldBot')}).\n<i>Protect. Manage. Automate. Grow.</i>\n\nAdd me to your group or channel as an admin and type /help to see all commands.`
      );

    case 'help':
      return sendMessage(token, msg.chat.id, HELP_CATEGORIES.main.text(botName), {
        reply_markup: { inline_keyboard: HELP_CATEGORIES.main.buttons },
      });

    case 'id':
    case 'info': {
      const target = msg.reply_to_message?.from || user;
      const lines = [
        `<b>User ID:</b> <code>${target?.id || 'N/A'}</code>`,
        `<b>Name:</b> ${mentionHtml(target)}`,
        target?.username ? `<b>Username:</b> @${escapeHtml(target.username)}` : null,
        `<b>Chat ID:</b> <code>${msg.chat.id}</code>`,
      ].filter(Boolean);
      return sendMessage(token, msg.chat.id, lines.join('\n'), { reply_to_message_id: msg.message_id });
    }

    case 'adminlist': {
      const res = await tgCall(token, 'getChatAdministrators', { chat_id: targetChatId });
      if (!res.ok) return sendMessage(token, msg.chat.id, '❌ Could not fetch admins.');
      const list = res.result
        .filter((m) => !m.user.is_bot)
        .map((m) => `${m.status === 'creator' ? '👑' : '👮'} ${mentionHtml(m.user)}`);
      return sendMessage(token, msg.chat.id, `<b>Admins:</b>\n${list.join('\n')}`);
    }

    case 'invitelink': {
      if (!(await requireAdmin())) return;
      const res = await tgCall(token, 'exportChatInviteLink', { chat_id: targetChatId });
      return sendMessage(token, msg.chat.id, res.ok ? res.result : `❌ ${escapeHtml(res.description || 'Failed')}`);
    }

    case 'ban':
    case 'tban':
    case 'unban':
    case 'kick':
    case 'mute':
    case 'tmute':
    case 'unmute': {
      if (!(await requireAdmin())) return;
      let untilDate = 0;
      let modArgs = [...args];
      if ((cmd === 'tban' || cmd === 'tmute') && modArgs.length > 0) {
        const durIdx = msg.reply_to_message ? 0 : 1;
        untilDate = parseDuration(modArgs[durIdx]);
        if (untilDate) modArgs.splice(durIdx, 1);
      }
      const { user: target, reason } = await resolveTargetUser(token, msg, modArgs, (u) => db.getUserByUsername(database, u));
      if (!target) return sendMessage(token, msg.chat.id, `❌ Reply to a user, provide their user ID, or use @username (must have spoken in group before).`);

      if (cmd === 'unban') {
        await tgCall(token, 'unbanChatMember', { chat_id: targetChatId, user_id: target.id, only_if_banned: true });
      } else if (cmd === 'unmute') {
        await tgCall(token, 'restrictChatMember', {
          chat_id: targetChatId,
          user_id: target.id,
          permissions: restrictPermissions(true),
        });
      } else if (cmd === 'ban' || cmd === 'tban') {
        await applyPunishment(token, targetChatId, target.id, 'ban', untilDate);
      } else if (cmd === 'mute' || cmd === 'tmute') {
        await applyPunishment(token, targetChatId, target.id, 'mute', untilDate);
      } else if (cmd === 'kick') {
        await applyPunishment(token, targetChatId, target.id, 'kick');
      }

      const label = cmd.toUpperCase();
      await sendMessage(
        token,
        msg.chat.id,
        `✅ <b>${label}:</b> ${mentionHtml(target)}${reason ? `\nReason: ${escapeHtml(reason)}` : ''}`
      );
      await logAction(
        token,
        database,
        targetChatId,
        `<b>#${label}</b>\n<b>Admin:</b> ${mentionHtml(user)}\n<b>User:</b> ${mentionHtml(target)}${reason ? `\n<b>Reason:</b> ${escapeHtml(reason)}` : ''}`
      );
      return;
    }

    case 'promote':
    case 'demote': {
      if (!(await requireAdmin())) return;
      const { user: target } = await resolveTargetUser(token, msg, args, (u) => db.getUserByUsername(database, u));
      if (!target) return sendMessage(token, msg.chat.id, '❌ Reply to a user or provide their ID.');
      const promote = cmd === 'promote';
      const res = await tgCall(token, 'promoteChatMember', {
        chat_id: targetChatId,
        user_id: target.id,
        can_manage_chat: promote,
        can_delete_messages: promote,
        can_manage_video_chats: promote,
        can_restrict_members: promote,
        can_invite_users: promote,
        can_pin_messages: promote,
      });
      return sendMessage(
        token,
        msg.chat.id,
        res.ok ? `✅ ${mentionHtml(target)} ${promote ? 'promoted' : 'demoted'}.` : `❌ ${escapeHtml(res.description || 'Failed')}`
      );
    }

    case 'pin': {
      if (!(await requireAdmin())) return;
      if (!msg.reply_to_message) return sendMessage(token, msg.chat.id, '❌ Reply to a message to pin it.');
      const disableNotif = !(args[0] && ['notify', 'loud'].includes(args[0].toLowerCase()));
      await tgCall(token, 'pinChatMessage', {
        chat_id: msg.chat.id,
        message_id: msg.reply_to_message.message_id,
        disable_notification: disableNotif,
      });
      return sendMessage(token, msg.chat.id, '📌 Pinned.');
    }

    case 'unpin': {
      if (!(await requireAdmin())) return;
      await tgCall(token, 'unpinChatMessage', {
        chat_id: msg.chat.id,
        message_id: msg.reply_to_message?.message_id,
      });
      return sendMessage(token, msg.chat.id, '✅ Unpinned.');
    }

    case 'del': {
      if (!(await requireAdmin())) return;
      if (msg.reply_to_message) {
        await deleteMessage(token, msg.chat.id, msg.reply_to_message.message_id);
      }
      await deleteMessage(token, msg.chat.id, msg.message_id);
      return;
    }

    case 'purge': {
      if (!(await requireAdmin())) return;
      if (!msg.reply_to_message) return sendMessage(token, msg.chat.id, '❌ Reply to the first message to purge.');
      const startId = msg.reply_to_message.message_id;
      const endId = msg.message_id;
      const ids = [];
      for (let i = startId; i <= endId && ids.length < 100; i++) ids.push(i);
      if (ids.length > 0) {
        await tgCall(token, 'deleteMessages', { chat_id: msg.chat.id, message_ids: ids });
      }
      return sendMessage(token, msg.chat.id, `🧹 Purged up to ${ids.length} messages.`);
    }

    case 'report': {
      if (!msg.reply_to_message) return sendMessage(token, msg.chat.id, '❌ Reply to a message to report it.');
      await sendMessage(token, msg.chat.id, '🚨 Reported to group admins.', {
        reply_to_message_id: msg.reply_to_message.message_id,
      });
      return logAction(
        token,
        database,
        targetChatId,
        `<b>#REPORT</b>\n<b>Chat:</b> ${escapeHtml(msg.chat.title)}\n<b>By:</b> ${mentionHtml(user)}`
      );
    }

    // --- Warnings ---
    case 'warn': {
      if (!(await requireAdmin())) return;
      const { user: target, reason } = await resolveTargetUser(token, msg, args, (u) => db.getUserByUsername(database, u));
      if (!target) return sendMessage(token, msg.chat.id, '❌ Reply to a user or provide their ID.');
      const cfg = await db.getChat(database, targetChatId);
      const warns = await db.addWarn(database, targetChatId, target.id, reason, user.id);
      if (warns.length >= cfg.warn_limit) {
        await applyPunishment(token, targetChatId, target.id, cfg.warn_mode || 'ban');
        await db.resetWarns(database, targetChatId, target.id);
        return sendMessage(
          token,
          msg.chat.id,
          `🚫 ${mentionHtml(target)} reached ${cfg.warn_limit}/${cfg.warn_limit} warnings! Action: <b>${cfg.warn_mode || 'ban'}</b>.`
        );
      }
      return sendMessage(
        token,
        msg.chat.id,
        `⚠️ ${mentionHtml(target)} warned (${warns.length}/${cfg.warn_limit}).${reason ? `\nReason: ${escapeHtml(reason)}` : ''}`
      );
    }

    case 'warns': {
      const { user: target } = await resolveTargetUser(token, msg, args, (u) => db.getUserByUsername(database, u));
      const who = target || user;
      const cfg = await db.getChat(database, targetChatId);
      const warns = await db.getWarns(database, targetChatId, who.id);
      if (warns.length === 0) return sendMessage(token, msg.chat.id, `${mentionHtml(who)} has no warnings.`);
      const lines = warns.map((w, i) => `${i + 1}. ${escapeHtml(w.reason || 'No reason')}`);
      return sendMessage(token, msg.chat.id, `<b>Warnings for ${mentionHtml(who)} (${warns.length}/${cfg.warn_limit}):</b>\n${lines.join('\n')}`);
    }

    case 'resetwarns': {
      if (!(await requireAdmin())) return;
      const { user: target } = await resolveTargetUser(token, msg, args, (u) => db.getUserByUsername(database, u));
      if (!target) return sendMessage(token, msg.chat.id, '❌ Reply to a user or provide their ID.');
      await db.resetWarns(database, targetChatId, target.id);
      return sendMessage(token, msg.chat.id, `✅ Cleared warnings for ${mentionHtml(target)}.`);
    }

    case 'setwarnlimit': {
      if (!(await requireAdmin())) return;
      const n = parseInt(args[0], 10);
      if (!n || n < 1 || n > 20) return sendMessage(token, msg.chat.id, '❌ Provide a number between 1 and 20.');
      await db.updateChatField(database, targetChatId, 'warn_limit', n);
      return sendMessage(token, msg.chat.id, `✅ Warn limit set to <b>${n}</b>.`);
    }

    case 'setwarnmode': {
      if (!(await requireAdmin())) return;
      const mode = (args[0] || '').toLowerCase();
      if (!['ban', 'kick', 'mute'].includes(mode)) return sendMessage(token, msg.chat.id, '❌ Mode must be: ban, kick, or mute.');
      await db.updateChatField(database, targetChatId, 'warn_mode', mode);
      return sendMessage(token, msg.chat.id, `✅ Warn mode set to <b>${mode}</b>.`);
    }

    // --- Welcome / Goodbye / CAPTCHA / Rules ---
    case 'welcome': {
      if (!(await requireAdmin())) return;
      const v = (args[0] || '').toLowerCase();
      if (!['on', 'off', 'yes', 'no'].includes(v)) return sendMessage(token, msg.chat.id, 'Usage: /welcome on|off');
      await db.updateChatField(database, targetChatId, 'welcome_enabled', ['on', 'yes'].includes(v) ? 1 : 0);
      return sendMessage(token, msg.chat.id, `✅ Welcome messages turned <b>${['on', 'yes'].includes(v) ? 'ON' : 'OFF'}</b>.`);
    }

    case 'setwelcome': {
      if (!(await requireAdmin())) return;
      const text = rest || msg.reply_to_message?.text || '';
      if (!text) return sendMessage(token, msg.chat.id, '❌ Provide welcome text or reply to a message.');
      await db.updateChatField(database, targetChatId, 'welcome_text', text);
      await db.updateChatField(database, targetChatId, 'welcome_enabled', 1);
      return sendMessage(token, msg.chat.id, '✅ Welcome message updated!');
    }

    case 'goodbye': {
      if (!(await requireAdmin())) return;
      const v = (args[0] || '').toLowerCase();
      if (!['on', 'off', 'yes', 'no'].includes(v)) return sendMessage(token, msg.chat.id, 'Usage: /goodbye on|off');
      await db.updateChatField(database, targetChatId, 'goodbye_enabled', ['on', 'yes'].includes(v) ? 1 : 0);
      return sendMessage(token, msg.chat.id, `✅ Goodbye messages turned <b>${['on', 'yes'].includes(v) ? 'ON' : 'OFF'}</b>.`);
    }

    case 'setgoodbye': {
      if (!(await requireAdmin())) return;
      const text = rest || msg.reply_to_message?.text || '';
      if (!text) return sendMessage(token, msg.chat.id, '❌ Provide goodbye text or reply to a message.');
      await db.updateChatField(database, targetChatId, 'goodbye_text', text);
      await db.updateChatField(database, targetChatId, 'goodbye_enabled', 1);
      return sendMessage(token, msg.chat.id, '✅ Goodbye message updated!');
    }

    case 'cleanservice': {
      if (!(await requireAdmin())) return;
      const v = (args[0] || '').toLowerCase();
      if (!['on', 'off'].includes(v)) return sendMessage(token, msg.chat.id, 'Usage: /cleanservice on|off');
      await db.updateChatField(database, targetChatId, 'clean_service', v === 'on' ? 1 : 0);
      return sendMessage(token, msg.chat.id, `✅ Clean service messages turned <b>${v.toUpperCase()}</b>.`);
    }

    case 'captcha': {
      if (!(await requireAdmin())) return;
      const v = (args[0] || '').toLowerCase();
      if (!['on', 'off'].includes(v)) return sendMessage(token, msg.chat.id, 'Usage: /captcha on|off');
      await db.updateChatField(database, targetChatId, 'captcha_enabled', v === 'on' ? 1 : 0);
      return sendMessage(token, msg.chat.id, `✅ Join CAPTCHA turned <b>${v.toUpperCase()}</b>.`);
    }

    case 'rules': {
      const cfg = await db.getChat(database, targetChatId);
      return sendMessage(token, msg.chat.id, cfg.rules ? `<b>Rules:</b>\n${escapeHtml(cfg.rules)}` : 'No rules have been set yet.');
    }

    case 'setrules': {
      if (!(await requireAdmin())) return;
      const text = rest || msg.reply_to_message?.text || '';
      if (!text) return sendMessage(token, msg.chat.id, '❌ Provide rules text.');
      await db.updateChatField(database, targetChatId, 'rules', text);
      return sendMessage(token, msg.chat.id, '✅ Group rules saved!');
    }

    case 'clearrules': {
      if (!(await requireAdmin())) return;
      await db.updateChatField(database, targetChatId, 'rules', '');
      return sendMessage(token, msg.chat.id, '✅ Rules cleared.');
    }

    // --- Notes ---
    case 'save': {
      if (!(await requireAdmin())) return;
      const name = args[0];
      const content = args.slice(1).join(' ') || msg.reply_to_message?.text || '';
      if (!name || !content) return sendMessage(token, msg.chat.id, 'Usage: /save <name> <text>');
      await db.saveNote(database, targetChatId, name, content, user.id);
      return sendMessage(token, msg.chat.id, `✅ Saved note <code>#${escapeHtml(name.toLowerCase())}</code>.`);
    }

    case 'get': {
      const name = args[0];
      if (!name) return sendMessage(token, msg.chat.id, 'Usage: /get <name>');
      const note = await db.getNote(database, targetChatId, name);
      return sendMessage(token, msg.chat.id, note ? formatTemplate(note.content, user, msg.chat) : '❌ Note not found.');
    }

    case 'notes': {
      const list = await db.listNotes(database, targetChatId);
      return sendMessage(
        token,
        msg.chat.id,
        list.length ? `<b>Saved Notes:</b>\n${list.map((n) => `• <code>#${escapeHtml(n)}</code>`).join('\n')}` : 'No notes saved.'
      );
    }

    case 'clear': {
      if (!(await requireAdmin())) return;
      if (!args[0]) return sendMessage(token, msg.chat.id, 'Usage: /clear <name>');
      await db.deleteNote(database, targetChatId, args[0]);
      return sendMessage(token, msg.chat.id, `✅ Cleared note <code>#${escapeHtml(args[0].toLowerCase())}</code>.`);
    }

    case 'clearall': {
      if (!(await requireAdmin())) return;
      await db.clearAllNotes(database, targetChatId);
      return sendMessage(token, msg.chat.id, '✅ Cleared all notes.');
    }

    // --- Filters ---
    case 'filter': {
      if (!(await requireAdmin())) return;
      const kw = args[0];
      const reply = args.slice(1).join(' ') || msg.reply_to_message?.text || '';
      if (!kw || !reply) return sendMessage(token, msg.chat.id, 'Usage: /filter <keyword> <reply>');
      await db.addFilter(database, targetChatId, kw, reply, user.id);
      return sendMessage(token, msg.chat.id, `✅ Added filter for <code>${escapeHtml(kw.toLowerCase())}</code>.`);
    }

    case 'filters': {
      const list = await db.listFilters(database, targetChatId);
      return sendMessage(
        token,
        msg.chat.id,
        list.length ? `<b>Active Filters:</b>\n${list.map((f) => `• <code>${escapeHtml(f.keyword)}</code>`).join('\n')}` : 'No filters active.'
      );
    }

    case 'stop': {
      if (!(await requireAdmin())) return;
      if (!args[0]) return sendMessage(token, msg.chat.id, 'Usage: /stop <keyword>');
      await db.deleteFilter(database, targetChatId, args[0]);
      return sendMessage(token, msg.chat.id, `✅ Removed filter <code>${escapeHtml(args[0].toLowerCase())}</code>.`);
    }

    case 'stopall': {
      if (!(await requireAdmin())) return;
      await db.clearAllFilters(database, targetChatId);
      return sendMessage(token, msg.chat.id, '✅ Removed all filters.');
    }

    // --- Locks & Blocklist & Anti-Flood ---
    case 'lock':
    case 'unlock': {
      if (!(await requireAdmin())) return;
      const t = (args[0] || '').toLowerCase();
      if (!['links', 'forward', 'media', 'stickers', 'gifs', 'all'].includes(t)) {
        return sendMessage(token, msg.chat.id, '❌ Valid types: <code>links</code>, <code>forward</code>, <code>media</code>, <code>stickers</code>, <code>gifs</code>, <code>all</code>');
      }
      await db.setLock(database, targetChatId, t, cmd === 'lock');
      return sendMessage(token, msg.chat.id, `✅ <code>${t}</code> is now <b>${cmd === 'lock' ? 'LOCKED' : 'UNLOCKED'}</b>.`);
    }

    case 'locks': {
      const set = await db.getLocks(database, targetChatId);
      return sendMessage(token, msg.chat.id, set.size ? `<b>Active Locks:</b>\n${[...set].map((x) => `• <code>${x}</code>`).join('\n')}` : 'No locks enabled.');
    }

    case 'addblocklist': {
      if (!(await requireAdmin())) return;
      if (!rest) return sendMessage(token, msg.chat.id, 'Usage: /addblocklist <word>');
      await db.addBlockWord(database, targetChatId, rest);
      return sendMessage(token, msg.chat.id, `✅ Added <code>${escapeHtml(rest.toLowerCase())}</code> to blocklist.`);
    }

    case 'rmblocklist': {
      if (!(await requireAdmin())) return;
      if (!rest) return sendMessage(token, msg.chat.id, 'Usage: /rmblocklist <word>');
      await db.removeBlockWord(database, targetChatId, rest);
      return sendMessage(token, msg.chat.id, `✅ Removed <code>${escapeHtml(rest.toLowerCase())}</code> from blocklist.`);
    }

    case 'blocklist': {
      const list = await db.listBlockWords(database, targetChatId);
      return sendMessage(
        token,
        msg.chat.id,
        list.length ? `<b>Blocklist:</b>\n${list.map((w) => `• <code>${escapeHtml(w)}</code>`).join('\n')}` : 'Blocklist is empty.'
      );
    }

    case 'setblocklistmode': {
      if (!(await requireAdmin())) return;
      const mode = (args[0] || '').toLowerCase();
      if (!['delete', 'warn', 'mute', 'ban', 'kick'].includes(mode)) {
        return sendMessage(token, msg.chat.id, '❌ Modes: delete, warn, mute, ban, kick');
      }
      await db.updateChatField(database, targetChatId, 'blocklist_mode', mode);
      return sendMessage(token, msg.chat.id, `✅ Blocklist mode set to <b>${mode}</b>.`);
    }

    case 'flood': {
      const cfg = await db.getChat(database, targetChatId);
      return sendMessage(
        token,
        msg.chat.id,
        cfg.flood_limit >= 3
          ? `Anti-flood: <b>${cfg.flood_limit}</b> messages (action: <b>${cfg.flood_mode}</b>).`
          : 'Anti-flood is currently <b>OFF</b>.'
      );
    }

    case 'setflood': {
      if (!(await requireAdmin())) return;
      const raw = (args[0] || '').toLowerCase();
      if (raw === 'off' || raw === 'no' || raw === '0') {
        await db.updateChatField(database, targetChatId, 'flood_limit', 0);
        return sendMessage(token, msg.chat.id, '✅ Anti-flood disabled.');
      }
      const n = parseInt(raw, 10);
      if (!n || n < 3) return sendMessage(token, msg.chat.id, '❌ Limit must be off or >= 3.');
      await db.updateChatField(database, targetChatId, 'flood_limit', n);
      return sendMessage(token, msg.chat.id, `✅ Anti-flood set to <b>${n}</b> consecutive messages.`);
    }

    case 'setfloodmode': {
      if (!(await requireAdmin())) return;
      const mode = (args[0] || '').toLowerCase();
      if (!['mute', 'ban', 'kick'].includes(mode)) return sendMessage(token, msg.chat.id, '❌ Modes: mute, ban, kick');
      await db.updateChatField(database, targetChatId, 'flood_mode', mode);
      return sendMessage(token, msg.chat.id, `✅ Anti-flood mode set to <b>${mode}</b>.`);
    }

    // --- Approvals & Disabling ---
    case 'approve':
    case 'unapprove': {
      if (!(await requireAdmin())) return;
      const { user: target } = await resolveTargetUser(token, msg, args, (u) => db.getUserByUsername(database, u));
      if (!target) return sendMessage(token, msg.chat.id, '❌ Reply to a user or provide their ID.');
      await db.setApproval(database, targetChatId, target.id, cmd === 'approve');
      return sendMessage(token, msg.chat.id, `✅ ${mentionHtml(target)} ${cmd === 'approve' ? 'approved' : 'unapproved'}.`);
    }

    case 'approved': {
      const list = await db.listApproved(database, targetChatId);
      return sendMessage(token, msg.chat.id, list.length ? `<b>Approved User IDs:</b>\n${list.map((id) => `• <code>${id}</code>`).join('\n')}` : 'No approved users.');
    }

    case 'disable':
    case 'enable': {
      if (!(await requireAdmin())) return;
      if (!args[0]) return sendMessage(token, msg.chat.id, `Usage: /${cmd} <command>`);
      await db.setCmdDisabled(database, targetChatId, args[0], cmd === 'disable');
      return sendMessage(token, msg.chat.id, `✅ Command <code>/${escapeHtml(args[0].toLowerCase())}</code> ${cmd === 'disable' ? 'disabled' : 'enabled'}.`);
    }

    case 'disabled': {
      const list = await db.listDisabledCmds(database, targetChatId);
      return sendMessage(token, msg.chat.id, list.length ? `<b>Disabled Commands:</b>\n${list.map((c) => `• <code>/${c}</code>`).join('\n')}` : 'No disabled commands.');
    }

    // --- Federations ---
    case 'newfed': {
      if (!rest) return sendMessage(token, msg.chat.id, 'Usage: /newfed <federation name>');
      const fedId = crypto.randomUUID();
      await db.createFed(database, fedId, rest, user.id);
      return sendMessage(token, msg.chat.id, `✅ Federation created!\n<b>Name:</b> ${escapeHtml(rest)}\n<b>Fed ID:</b> <code>${fedId}</code>`);
    }

    case 'joinfed': {
      if (!(await requireAdmin())) return;
      if (!args[0]) return sendMessage(token, msg.chat.id, 'Usage: /joinfed <fed_id>');
      const fed = await db.getFed(database, args[0]);
      if (!fed) return sendMessage(token, msg.chat.id, '❌ Federation not found.');
      await db.joinFed(database, targetChatId, fed.fed_id);
      return sendMessage(token, msg.chat.id, `✅ Joined federation <b>${escapeHtml(fed.fed_name)}</b>.`);
    }

    case 'leavefed': {
      if (!(await requireAdmin())) return;
      await db.leaveFed(database, targetChatId);
      return sendMessage(token, msg.chat.id, '✅ Left federation.');
    }

    case 'fedinfo': {
      const fed = await db.getChatFed(database, targetChatId);
      return sendMessage(token, msg.chat.id, fed ? `<b>Federation:</b> ${escapeHtml(fed.fed_name)}\n<b>ID:</b> <code>${fed.fed_id}</code>` : 'This chat is not in a federation.');
    }

    case 'fban':
    case 'unfban': {
      const fed = await db.getChatFed(database, targetChatId);
      if (!fed) return sendMessage(token, msg.chat.id, '❌ This chat is not in a federation.');
      if (String(fed.owner_id) !== String(user.id) && String(env.OWNER_ID || '') !== String(user.id)) {
        return sendMessage(token, msg.chat.id, '❌ Only the federation owner can use this.');
      }
      const { user: target, reason } = await resolveTargetUser(token, msg, args, (u) => db.getUserByUsername(database, u));
      if (!target) return sendMessage(token, msg.chat.id, '❌ Reply to a user or provide their ID.');
      if (cmd === 'fban') {
        await db.fedBan(database, fed.fed_id, target.id, reason, user.id);
        await tgCall(token, 'banChatMember', { chat_id: targetChatId, user_id: target.id });
        return sendMessage(token, msg.chat.id, `🌐 <b>FedBan:</b> ${mentionHtml(target)} in <b>${escapeHtml(fed.fed_name)}</b>.`);
      }
      await db.fedUnban(database, fed.fed_id, target.id);
      return sendMessage(token, msg.chat.id, `✅ Removed federation ban for ${mentionHtml(target)}.`);
    }

    // --- Connections, Logs, Channel Posting, Settings, Owner Broadcast ---
    case 'connect': {
      if (!args[0]) return sendMessage(token, msg.chat.id, 'Usage: /connect <chat_id>');
      const ok = await isUserAdmin(token, args[0], user.id, env);
      if (!ok) return sendMessage(token, msg.chat.id, '❌ You must be an admin in that chat.');
      await db.setConnection(database, user.id, args[0]);
      return sendMessage(token, msg.chat.id, `✅ Connected to chat <code>${escapeHtml(args[0])}</code>.`);
    }

    case 'disconnect': {
      await db.clearConnection(database, user.id);
      return sendMessage(token, msg.chat.id, '✅ Disconnected.');
    }

    case 'setlog': {
      if (!(await requireAdmin())) return;
      await db.updateChatField(database, targetChatId, 'log_chat_id', String(msg.chat.id));
      return sendMessage(token, msg.chat.id, `✅ Log chat set to <code>${msg.chat.id}</code>.`);
    }

    case 'unsetlog': {
      if (!(await requireAdmin())) return;
      await db.updateChatField(database, targetChatId, 'log_chat_id', '');
      return sendMessage(token, msg.chat.id, '✅ Log chat disabled.');
    }

    case 'send': {
      if (args.length < 2) return sendMessage(token, msg.chat.id, 'Usage: /send <channel_or_chat_id> <text>');
      const destId = args[0];
      const ok = await isUserAdmin(token, destId, user.id, env);
      if (!ok) return sendMessage(token, msg.chat.id, '❌ You must be an admin in the target channel/group.');
      const res = await sendMessage(token, destId, args.slice(1).join(' '));
      return sendMessage(token, msg.chat.id, res.ok ? '✅ Message sent!' : `❌ ${escapeHtml(res.description || 'Failed')}`);
    }

    case 'settings': {
      if (!(await requireAdmin())) return;
      const cfg = await db.getChat(database, targetChatId);
      const locks = await db.getLocks(database, targetChatId);
      return sendMessage(
        token,
        msg.chat.id,
        `<b>⚙️ Chat Settings</b>\n` +
          `Welcome: <b>${cfg.welcome_enabled ? 'ON' : 'OFF'}</b>\n` +
          `Goodbye: <b>${cfg.goodbye_enabled ? 'ON' : 'OFF'}</b>\n` +
          `Clean Service: <b>${cfg.clean_service ? 'ON' : 'OFF'}</b>\n` +
          `CAPTCHA: <b>${cfg.captcha_enabled ? 'ON' : 'OFF'}</b>\n` +
          `Warn Limit: <b>${cfg.warn_limit}</b> (${cfg.warn_mode})\n` +
          `Anti-Flood: <b>${cfg.flood_limit >= 3 ? cfg.flood_limit : 'OFF'}</b> (${cfg.flood_mode})\n` +
          `Blocklist Mode: <b>${cfg.blocklist_mode}</b>\n` +
          `Locks: <code>${locks.size ? [...locks].join(', ') : 'none'}</code>\n` +
          `Log Chat: <code>${cfg.log_chat_id || 'not set'}</code>`
      );
    }

    case 'broadcast': {
      if (!env.OWNER_ID || String(user.id) !== String(env.OWNER_ID)) return;
      if (!rest) return sendMessage(token, msg.chat.id, 'Usage: /broadcast <message>');
      const chats = await db.getAllChats(database);
      let sent = 0;
      for (const cid of chats) {
        const r = await sendMessage(token, cid, rest);
        if (r.ok) sent++;
      }
      return sendMessage(token, msg.chat.id, `✅ Broadcast sent to ${sent}/${chats.length} chats.`);
    }
  }
}
