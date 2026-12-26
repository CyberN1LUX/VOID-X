import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { logger } from './log.js';
import { QuestionLibrary } from './questions.js';
import { VoidXBot } from './bot.js';
import { createQrWeb } from './qr-web.js';

export function createBot() {
  const library = new QuestionLibrary(config.questionsDir);
  const bot = new VoidXBot({ config, library, logger });
  return { bot, library };
}

async function main() {
  const { bot, library } = createBot();
  const stats = library.stats();
  logger.info(
    { ...stats, buildCode: config.bot.buildCode, creator: config.bot.creator },
    `${config.bot.name} Bot by ${config.bot.creator} v${config.bot.version} starting`,
  );
  if (!stats.pdfs) {
    logger.warn({ questionsDir: config.questionsDir }, 'No PDFs found — check QUESTIONS_DIR');
  }

  let webServer;
  if (config.qrWeb) {
    webServer = createQrWeb({ bot, config });
    await new Promise((resolve, reject) => {
      webServer.once('error', reject);
      webServer.listen(config.port, config.host, resolve);
    });
    logger.info({ url: `http://localhost:${config.port}` }, 'QR viewer ready');
  }

  await bot.start();

  let shuttingDown = false;
  const shutdown = async signal => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Shutting down VOID-X Bot…');
    try {
      await bot.stop();
      if (webServer) await new Promise(resolve => webServer.close(resolve));
      process.exit(0);
    } catch (err) {
      logger.error({ err }, 'Shutdown error');
      process.exit(1);
    }
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch(err => {
    logger.fatal({ err }, 'Failed to start VOID-X Bot');
    process.exit(1);
  });
}
