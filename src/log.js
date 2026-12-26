import pino from 'pino';
import { config } from './config.js';

export const logger = pino({
  level: config.logLevel,
  base: { service: `${config.bot.name} Bot`, version: config.bot.version },
});
