import fsp from 'node:fs/promises';
import path from 'node:path';
import makeWASocket, {
  Browsers,
  DisconnectReason,
  getContentType,
  isJidBroadcast,
  isJidNewsletter,
  makeCacheableSignalKeyStore,
  normalizeMessageContent,
  useSqliteAuthState,
} from 'baileys';
import QRCode from 'qrcode';
import {
  classMessage,
  helpMessage,
  introMessage,
  noMoreFilesMessage,
  pdfCaption,
  pyqBatchMessage,
  pyqUsageMessage,
  unknownCommandMessage,
} from './replies.js';

const TERMINAL_CODES = new Set([
  DisconnectReason.loggedOut,
  DisconnectReason.forbidden,
  DisconnectReason.multideviceMismatch,
  DisconnectReason.connectionReplaced,
]);

const STATUS = Object.freeze({
  STARTING: 'starting',
  WAITING_FOR_QR: 'waiting_for_qr',
  CONNECTING: 'connecting',
  CONNECTED: 'connected',
  DISCONNECTED: 'disconnected',
});

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

function extractText(message) {
  const content = normalizeMessageContent(message?.message);
  const type = getContentType(content) || 'unknown';
  if (!content) return { text: '', type };

  let text = '';
  if (content.conversation) {
    text = content.conversation;
  } else if (content.extendedTextMessage?.text) {
    text = content.extendedTextMessage.text;
  } else if (['imageMessage', 'videoMessage', 'documentMessage'].includes(type)) {
    text = content[type]?.caption || '';
  }
  return { text, type };
}

export class VoidXBot {
  constructor({ config, library, logger }) {
    this.config = config;
    this.library = library;
    this.logger = logger;

    this.status = STATUS.STARTING;
    this.startedAt = Date.now();
    this.connectedAt = null;
    this.account = null;
    this.qrGeneratedAt = null;
    this.socket = null;
    this.authHandle = null;
    this._reconnectTimer = null;
    this._stopping = false;
    this._seenMessages = new Set();
  }

  snapshot() {
    return {
      name: this.config.bot.name,
      creator: this.config.bot.creator,
      version: this.config.bot.version,
      buildCode: this.config.bot.buildCode,
      status: this.status,
      connected: this.status === STATUS.CONNECTED,
      account: this.account,
      qrGeneratedAt: this.qrGeneratedAt,
      connectedAt: this.connectedAt,
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      library: this.library.stats(),
    };
  }

  _setStatus(status) {
    this.status = status;
    this.logger.info({ status }, 'Bot status changed');
  }

  async start() {
    this._stopping = false;
    await fsp.mkdir(this.config.dataDir, { recursive: true });
    await this._connect();
  }

  async _connect() {
    if (this._stopping) return;
    await this._closeSocket();

    const auth = await useSqliteAuthState({
      dbPath: this.config.sessionDbPath,
      driver: 'node:sqlite',
    });
    this.authHandle = auth;

    const hasCredentials = Boolean(auth.state.creds?.me);
    this._setStatus(hasCredentials ? STATUS.CONNECTING : STATUS.WAITING_FOR_QR);

    const sock = makeWASocket({
      logger: this.logger.child({ class: 'baileys' }),
      auth: {
        creds: auth.state.creds,
        keys: makeCacheableSignalKeyStore(auth.state.keys, this.logger),
      },
      autoConnect: false,
      browser: Browsers.macOS('Chrome'),
      markOnlineOnConnect: this.config.markOnlineOnConnect,
      syncFullHistory: this.config.syncFullHistory,
      pushName: this.config.pushName,
      shouldIgnoreJid: jid => isJidBroadcast(jid) || isJidNewsletter(jid),
    });
    this.socket = sock;

    sock.ev.on('creds.update', () => {
      if (this.socket !== sock) return;
      Promise.resolve(auth.saveCreds()).catch(err => {
        this.logger.error({ err }, 'Failed to save credentials');
      });
    });

    sock.ev.process(events => {
      if (this.socket !== sock) return;
      this._handleEvents(events).catch(err => {
        this.logger.error({ err }, 'Event processing failed');
      });
    });

    try {
      await sock.connect();
    } catch (error) {
      if (this._stopping || this.socket !== sock) return;
      const code = error?.output?.statusCode ?? error?.statusCode;
      this.logger.warn({ code, message: error?.message }, 'connect() rejected');
      if (TERMINAL_CODES.has(code)) {
        this._setStatus(STATUS.DISCONNECTED);
        this.logger.error(`Session invalid — delete ${path.basename(this.config.sessionDbPath)} and rescan QR`);
        return;
      }
      this._scheduleReconnect(3000);
    }
  }

  _scheduleReconnect(delayMs) {
    if (this._stopping || this._reconnectTimer) return;
    this._reconnectTimer = setTimeout(async () => {
      this._reconnectTimer = null;
      await this._connect().catch(err => {
        this.logger.error({ err }, 'Reconnect failed');
        this._scheduleReconnect(5000);
      });
    }, delayMs);
    this._reconnectTimer.unref?.();
  }

  async _handleEvents(events) {
    const conn = events['connection.update'];
    if (conn) await this._handleConnectionUpdate(conn, this.socket);

    const upsert = events['messages.upsert'];
    if (upsert && this.status === STATUS.CONNECTED) {
      for (const msg of upsert.messages || []) {
        if (upsert.type === 'notify' || !msg.key?.fromMe) {
          await this._handleMessage(msg);
        }
      }
    }
  }

  async _handleConnectionUpdate(update, sock) {
    if (update.qr) {
      this.qrGeneratedAt = new Date().toISOString();
      this._setStatus(STATUS.WAITING_FOR_QR);
      try {
        const terminal = await QRCode.toString(update.qr, { type: 'terminal', small: true });
        console.log('\n' + terminal + '\n');
        console.log(`Scan this QR in WhatsApp → Linked Devices → Link a Device (or open http://localhost:${this.config.port})`);
        await QRCode.toFile(this.config.qrPngPath, update.qr, { width: 320, margin: 2 });
      } catch (err) {
        this.logger.error({ err }, 'Failed to render QR code');
      }
    }

    if (update.connection === 'connecting') {
      if (this.status !== STATUS.WAITING_FOR_QR) this._setStatus(STATUS.CONNECTING);
    }

    if (update.connection === 'open') {
      this.qrGeneratedAt = null;
      this.connectedAt = new Date().toISOString();
      this.account = sock?.user?.id || null;
      this._setStatus(STATUS.CONNECTED);
      this.logger.info({ jid: this.account }, `${this.config.bot.name} Bot is ready`);
      try {
        await fsp.unlink(this.config.qrPngPath);
      } catch {
        // ignore if file not present
      }
    }

    if (update.connection === 'close') {
      const code = update.lastDisconnect?.error?.output?.statusCode
        ?? update.lastDisconnect?.error?.statusCode;
      this.logger.warn({ code, reason: update.lastDisconnect?.error?.message }, 'WhatsApp disconnected');

      if (TERMINAL_CODES.has(code)) {
        this._setStatus(STATUS.DISCONNECTED);
        return;
      }
      if (this._stopping) {
        this._setStatus(STATUS.DISCONNECTED);
        return;
      }
      if (code === DisconnectReason.restartRequired) {
        this._setStatus(STATUS.CONNECTING);
        return;
      }
      this._setStatus(this.authHandle?.state?.creds?.me ? STATUS.CONNECTING : STATUS.WAITING_FOR_QR);
      this._scheduleReconnect(3000);
    }
  }

  async _handleMessage(msg) {
    if (!msg?.key || msg.key.fromMe) return;
    const jid = msg.key.remoteJid;
    if (!jid || isJidBroadcast(jid) || isJidNewsletter(jid) || jid === 'status@broadcast') return;
    if (msg.messageStubType || msg.messageStubParameters) return;

    const id = msg.key.id;
    if (id) {
      if (this._seenMessages.has(id)) return;
      this._seenMessages.add(id);
      if (this._seenMessages.size > 500) {
        this._seenMessages.delete(this._seenMessages.values().next().value);
      }
    }

    const { text } = extractText(msg);
    const trimmed = String(text || '').trim();
    // Only respond to dot-prefixed commands; plain messages are ignored.
    if (!trimmed.startsWith('.')) return;

    this.logger.info({ jid, text: trimmed.slice(0, 120) }, 'Command received');

    try {
      // Brief greeting + identity + version on commands only.
      await this._sendText(jid, introMessage(this.library.stats()), msg);
      await delay(200);

      const [commandRaw, ...args] = trimmed.split(/\s+/);
      const command = commandRaw.toLowerCase();

      if (command === '.help') {
        await this._sendText(jid, helpMessage(), msg);
      } else if (command === '.class') {
        await this._sendText(jid, classMessage(this.library.listClasses()), msg);
      } else if (command === '.pyq') {
        if (args.length < 3) {
          await this._sendText(jid, pyqUsageMessage(), msg);
        } else if (args[2].toLowerCase() === 'all' && args.length === 3) {
          await this._handlePyqAll(jid, args, msg);
        } else if (args[2].toLowerCase() === 'all') {
          await this._sendText(jid, pyqUsageMessage(), msg);
        } else {
          await this._handlePyq(jid, args, msg);
        }
      } else {
        await this._sendText(jid, unknownCommandMessage(commandRaw), msg);
      }
    } catch (err) {
      this.logger.error({ err, jid }, 'Failed to reply to message');
    }
  }

  async _handlePyq(jid, args, msg) {
    const [classInput, yearInput] = args;
    const subjectInput = args.slice(2).join(' ');

    const result = this.library.findPdfs({ classInput, yearInput, subjectInput });
    if (!result.ok) {
      await this._sendText(jid, `❌ ${result.message}`, msg);
      return;
    }

    const limit = this.config.maxPdfsPerRequest;
    const files = result.files.slice(0, limit);
    this.logger.info(
      { classInput, yearInput, subjectInput, total: result.files.length, sending: files.length },
      'Sending PYQ PDFs',
    );

    for (let i = 0; i < files.length; i += 1) {
      const caption = pdfCaption({
        classNumber: result.classNumber,
        subjectName: result.subjectName,
        year: result.year,
        fileName: path.basename(files[i]),
        index: i + 1,
        total: result.files.length,
      });
      await this._sendDocument(jid, files[i], caption, msg);
      if (i < files.length - 1) await delay(300);
    }

    if (result.files.length > limit) {
      await delay(200);
      await this._sendText(jid, noMoreFilesMessage(limit, result.files.length), msg);
    }
  }

  async _handlePyqAll(jid, args, msg) {
    const [classInput, yearInput] = args;
    const result = this.library.findAllPdfsForYear({ classInput, yearInput });
    if (!result.ok) {
      await this._sendText(jid, `❌ ${result.message}`, msg);
      return;
    }

    const limit = this.config.maxAllPdfsPerRequest;
    const files = result.files.slice(0, limit);
    this.logger.info(
      { classInput, yearInput, total: result.files.length, sending: files.length, subjects: result.subjectCount },
      'Sending PYQ PDFs for all subjects',
    );

    await this._sendText(
      jid,
      pyqBatchMessage({
        classNumber: result.classNumber,
        year: result.year,
        subjects: result.subjectCount,
        files: result.files.length,
      }),
      msg,
    );
    await delay(200);

    for (let i = 0; i < files.length; i += 1) {
      const entry = files[i];
      const caption = pdfCaption({
        classNumber: result.classNumber,
        subjectName: entry.subjectName,
        year: result.year,
        fileName: path.basename(entry.filePath),
        index: i + 1,
        total: result.files.length,
      });
      await this._sendDocument(jid, entry.filePath, caption, msg);
      if (i < files.length - 1) await delay(250);
    }

    if (result.files.length > limit) {
      await delay(200);
      await this._sendText(jid, noMoreFilesMessage(limit, result.files.length, 'batch limit'), msg);
    }
  }

  async _sendText(jid, text, quoted) {
    if (!this.socket) throw new Error('WhatsApp socket not ready');
    return this.socket.sendMessage(jid, { text }, { quoted, linkPreview: null });
  }

  async _sendDocument(jid, filePath, caption, quoted) {
    if (!this.socket) throw new Error('WhatsApp socket not ready');
    const buffer = await fsp.readFile(filePath);
    return this.socket.sendMessage(
      jid,
      {
        document: buffer,
        fileName: path.basename(filePath),
        mimeType: 'application/pdf',
        caption,
      },
      { quoted },
    );
  }

  async _closeSocket() {
    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }
    const sock = this.socket;
    const auth = this.authHandle;
    this.socket = null;
    this.authHandle = null;

    if (sock && sock.status !== 'destroyed') {
      try {
        await sock.destroy();
      } catch (err) {
        this.logger.debug({ err }, 'socket.destroy error');
      }
    }
    if (auth) {
      try {
        auth.close();
      } catch (err) {
        this.logger.debug({ err }, 'auth.close error');
      }
    }
    // Give Windows a moment to release SQLite file handles.
    await delay(50);
  }

  async stop() {
    this._stopping = true;
    await this._closeSocket();
    this._setStatus(STATUS.DISCONNECTED);
  }
}
