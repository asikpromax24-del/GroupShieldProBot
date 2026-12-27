require('dotenv').config();
const { Bot } = require('grammy');
const mongoose = require('mongoose');
const logger = require('./utils/logger');
const setupHandlers = require('./handlers');

const token = process.env.BOT_TOKEN;
if (!token) {
  logger.error('BOT_TOKEN is not defined in environment variables.');
  process.exit(1);
}

const bot = new Bot(token);

async function start() {
  try {
    if (process.env.MONGODB_URI) {
      await mongoose.connect(process.env.MONGODB_URI);
      logger.info('Connected to MongoDB successfully.');
    } else {
      logger.warn('MONGODB_URI not provided. Running without persistent database.');
    }

    setupHandlers(bot);

    bot.start();
    logger.info('GroupShieldProBot is up and running!');
  } catch (error) {
    logger.error('Failed to start bot:', error);
    process.exit(1);
  }
}

start();