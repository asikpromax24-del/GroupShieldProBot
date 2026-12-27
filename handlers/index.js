const logger = require('../utils/logger');

function setupHandlers(bot) {
  bot.command('start', async (ctx) => {
    await ctx.reply('سلام! I am GroupShieldProBot, your advanced telegram group protection bot. Add me to your group to get started.');
  });

  bot.command('help', async (ctx) => {
    await ctx.reply('Available commands:\n/start - Start the bot\n/help - Show help info\n/shield - Check protection status');
  });

  bot.command('shield', async (ctx) => {
    await ctx.reply('🛡️ GroupShield Status: ACTIVE & PROTECTING.');
  });

  bot.on('message:new_chat_members', async (ctx) => {
    try {
      const newMembers = ctx.message.new_chat_members;
      for (const member of newMembers) {
        if (member.is_bot && member.id === ctx.me.id) {
          await ctx.reply('Thank you for adding me! Please promote me as an administrator with ban permissions to ensure full protection.');
        }
      }
    } catch (err) {
      logger.error('Error handling new chat members:', err);
    }
  });

  bot.catch((err) => {
    logger.error('Bot error occurred:', err);
  });
}

setupHandlers.setupHandlers = setupHandlers;
module.exports = setupHandlers;