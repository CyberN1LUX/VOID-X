import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const BOT_DIR = path.resolve(__dirname, '..');
export const PARENT_ROOT_DIR = path.resolve(BOT_DIR, '..');

function parseBoolean(value, fallback) {
  if (value === undefined || value === '') return fallback;
  return /^(1|true|yes|on)$/i.test(value);
}

function resolvePath(candidate, base) {
  if (!candidate) return null;
  return path.isAbsolute(candidate) ? candidate : path.resolve(base, candidate);
}

import fs from 'node:fs';

function findFirstExistingDir(candidates) {
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      if (fs.statSync(candidate).isDirectory()) return candidate;
    } catch {
      // try next candidate
    }
  }
  return null;
}

export const BOT = Object.freeze({
  name: 'VOID-X',
  creator: 'N1LUX',
  version: '1.0.0',
  buildCode: 'VOIDX-V1.0.0-N1LUX',
  codename: 'First Release',
  releaseDate: '2026-12-26',
});

export const DATA_DIR = resolvePath(process.env.DATA_DIR, BOT_DIR) || path.join(BOT_DIR, 'data');
export const SESSION_DB_PATH = resolvePath(process.env.SESSION_DB_PATH, DATA_DIR)
  || path.join(DATA_DIR, 'voidx-session.db');
export const QR_PNG_PATH = path.join(DATA_DIR, 'voidx-qr.png');

export const QUESTIONS_DIR = resolvePath(process.env.QUESTIONS_DIR, BOT_DIR)
  || findFirstExistingDir([
    path.join(PARENT_ROOT_DIR, 'Final Exam Qustions'),
    path.join(BOT_DIR, 'Final Exam Qustions'),
    path.resolve('V:', 'Code Project', 'SBI Blance API', 'Final Exam Qustions'),
  ])
  || path.join(PARENT_ROOT_DIR, 'Final Exam Qustions');

export const config = {
  bot: BOT,
  dataDir: DATA_DIR,
  sessionDbPath: SESSION_DB_PATH,
  qrPngPath: QR_PNG_PATH,
  questionsDir: QUESTIONS_DIR,
  qrWeb: parseBoolean(process.env.QR_WEB, true),
  port: Number(process.env.PORT) || 3001,
  host: process.env.HOST || '0.0.0.0',
  pushName: process.env.PUSH_NAME || 'VOID-X Bot by N1LUX',
  markOnlineOnConnect: parseBoolean(process.env.MARK_ONLINE_ON_CONNECT, false),
  syncFullHistory: parseBoolean(process.env.SYNC_FULL_HISTORY, false),
  maxPdfsPerRequest: Math.min(Math.max(Number(process.env.MAX_PDFS_PER_REQUEST) || 5, 1), 10),
  maxAllPdfsPerRequest: Math.min(Math.max(Number(process.env.MAX_ALL_PDFS_PER_REQUEST) || 60, 1), 100),
  logLevel: process.env.LOG_LEVEL || 'info',
};
