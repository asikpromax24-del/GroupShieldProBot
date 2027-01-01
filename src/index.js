// Cloudflare Workers entry point for GroupShield (@MyGroupShieldBot)

import { handleUpdate } from './bot.js';
import { tgCall } from './telegram.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // Health check
    if (request.method === 'GET' && url.pathname === '/') {
      return new Response(
        JSON.stringify({
          ok: true,
          bot: env.BOT_NAME || 'GroupShield',
          username: env.BOT_USERNAME || '@MyGroupShieldBot',
          runtime: 'Cloudflare Workers + D1',
        }),
        { headers: { 'Content-Type': 'application/json' } }
      );
    }

    // One-click webhook registration helper (requires ?secret=<WEBHOOK_SECRET>)
    if (request.method === 'GET' && url.pathname === '/registerwebhook') {
      const provided = url.searchParams.get('secret') || '';
      if (!env.WEBHOOK_SECRET || provided !== env.WEBHOOK_SECRET) {
        return new Response('Unauthorized', { status: 401 });
      }
      const webhookUrl = `${url.origin}/webhook`;
      const result = await tgCall(env.BOT_TOKEN, 'setWebhook', {
        url: webhookUrl,
        secret_token: env.WEBHOOK_SECRET,
        allowed_updates: ['message', 'channel_post', 'callback_query'],
      });
      return new Response(JSON.stringify(result, null, 2), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Telegram webhook endpoint
    if (request.method === 'POST' && url.pathname === '/webhook') {
      if (env.WEBHOOK_SECRET) {
        const headerToken = request.headers.get('X-Telegram-Bot-Api-Secret-Token');
        if (headerToken !== env.WEBHOOK_SECRET) {
          return new Response('Unauthorized', { status: 401 });
        }
      }

      if (!env.BOT_TOKEN || !env.DB) {
        return new Response('Missing BOT_TOKEN or DB binding', { status: 500 });
      }

      let update;
      try {
        update = await request.json();
      } catch {
        return new Response('Bad Request', { status: 400 });
      }

      // Process asynchronously so Telegram receives 200 OK immediately
      ctx.waitUntil(
        handleUpdate(update, env).catch((err) => {
          console.error('Bot update error:', err);
        })
      );

      return new Response('OK', { status: 200 });
    }

    return new Response('Not Found', { status: 404 });
  },
};
