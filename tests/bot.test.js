import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { QuestionLibrary, extractClassNumber, normalizeKey, ordinalForNumber } from '../src/questions.js';
import { COMMANDS, introMessage, classMessage, helpMessage, pyqUsageMessage } from '../src/replies.js';
import { VoidXBot } from '../src/bot.js';
import { config } from '../src/config.js';

test('class number parsing and ordinals', () => {
  assert.equal(extractClassNumber('12th'), 12);
  assert.equal(extractClassNumber('12'), 12);
  assert.equal(extractClassNumber('class 10'), 10);
  assert.equal(extractClassNumber('1st '), 1);
  assert.equal(ordinalForNumber(12), '12th');
  assert.equal(normalizeKey('Hindi & English'), 'hindi and english');
});

test('question library indexes real PYQ folder', () => {
  const library = new QuestionLibrary(config.questionsDir);
  const stats = library.stats();
  assert.ok(stats.classes >= 12, `expected 12+ classes, got ${stats.classes}`);
  assert.ok(stats.pdfs >= 600, `expected 600+ PDFs, got ${stats.pdfs}`);

  const classes = library.listClasses();
  assert.equal(classes[0].number, 1);
  assert.equal(classes.at(-1).number, 12);

  const result = library.findPdfs({ classInput: '12', yearInput: '2026', subjectInput: 'Physics' });
  assert.equal(result.ok, true);
  assert.equal(result.classNumber, 12);
  assert.equal(result.subjectName, 'Physics');
  assert.equal(result.year, '2026');
  assert.ok(result.files.length > 0);
  for (const file of result.files) {
    assert.ok(path.basename(file).toLowerCase().endsWith('.pdf'));
    assert.match(path.basename(file), /2026/);
  }
});

test('pyq supports aliases, numeric class and multi-word subjects', () => {
  const library = new QuestionLibrary(config.questionsDir);
  const math = library.findPdfs({ classInput: '12', yearInput: '2024', subjectInput: 'math' });
  assert.equal(math.ok, true);
  assert.equal(math.subjectName, 'Mathematics');

  const polSci = library.findPdfs({ classInput: '12', yearInput: '2026', subjectInput: 'Political Science' });
  assert.equal(polSci.ok, true);
  assert.equal(polSci.subjectName, 'Political Science');
});

test('pyq <class> <year> all returns PDFs for every subject', () => {
  const library = new QuestionLibrary(config.questionsDir);
  const oneSubject = library.findPdfs({ classInput: '12', yearInput: '2026', subjectInput: 'Physics' });
  const all = library.findAllPdfsForYear({ classInput: '12', yearInput: '2026' });
  assert.equal(all.ok, true);
  assert.equal(all.classNumber, 12);
  assert.equal(all.year, '2026');
  assert.ok(all.subjectCount >= 20);
  assert.ok(all.files.length > oneSubject.files.length);
  assert.ok(all.files.some(item => item.subjectName === 'Physics' && path.basename(item.filePath).includes('2026')));

  const small = library.findAllPdfsForYear({ classInput: '8', yearInput: '2026' });
  assert.equal(small.ok, true);
  assert.ok(small.subjectCount >= 5);
});

test('pyq returns clear English errors for unknown class, subject or year', () => {
  const library = new QuestionLibrary(config.questionsDir);
  const badClass = library.findPdfs({ classInput: '99', yearInput: '2026', subjectInput: 'Physics' });
  assert.equal(badClass.ok, false);
  assert.match(badClass.message, /Available class numbers/);

  const badSubject = library.findPdfs({ classInput: '12', yearInput: '2026', subjectInput: 'Astro' });
  assert.equal(badSubject.ok, false);
  assert.match(badSubject.message, /Available subjects/);

  const badYear = library.findPdfs({ classInput: '12', yearInput: '26', subjectInput: 'Physics' });
  assert.equal(badYear.ok, false);
  assert.match(badYear.message, /4-digit year/);

  const missingYear = library.findPdfs({ classInput: '12', yearInput: '1800', subjectInput: 'Physics' });
  assert.equal(missingYear.ok, false);
  assert.match(missingYear.message, /Available years/);

  const noDataAll = library.findAllPdfsForYear({ classInput: '12', yearInput: '1800' });
  assert.equal(noDataAll.ok, false);
  assert.match(noDataAll.message, /Available years/);
});

test('intro is short, English, and points to .help instead of listing commands', () => {
  const intro = introMessage({ classes: 12, subjects: 106, pdfs: 644 });
  assert.match(intro, /Hello/);
  assert.match(intro, /I am \*VOID-X\*, a bot by \*N1LUX\*/);
  assert.match(intro, /1\.1\.0/);
  assert.match(intro, /VOIDX-V1\.1\.0-N1LUX/);
  assert.match(intro, /send \*.help\*/);
  assert.ok(!intro.includes('.class'));
  assert.ok(!intro.includes('.pyq'));
});

test('help lists all commands with usage and examples', () => {
  const help = helpMessage();
  for (const item of COMMANDS) {
    assert.ok(help.includes(`*${item.usage}*`));
    assert.ok(help.includes(item.desc));
  }
  assert.match(help, /\.pyq 12 2026 Physics/);
  assert.match(help, /\.pyq 12 2026 all/);
  assert.match(help, /class number only/);
  assert.match(pyqUsageMessage(), /\.pyq <class> <year> all/);
  assert.match(classMessage([{ number: 12, subjects: 30, pdfs: 100 }]), /\*12\*/);
  assert.match(help, /VOID-X Bot v1\.1\.0/);
});

test('bot ignores plain messages and replies only to dot commands', async () => {
  const sent = [];
  const silentLogger = { info() {}, error() {}, debug() {}, warn() {}, child() { return this; } };
  const bot = new VoidXBot({
    config,
    library: new QuestionLibrary(config.questionsDir),
    logger: silentLogger,
  });
  bot.status = 'connected';
  bot.socket = {
    sendMessage: async (_jid, payload) => {
      sent.push(payload.text || payload.caption || 'document');
      return { key: { id: `test-${sent.length}` } };
    },
  };

  const incoming = text => ({
    key: { remoteJid: '123@s.whatsapp.net', fromMe: false, id: `msg-${Math.random()}` },
    message: { conversation: text },
  });

  await bot._handleMessage(incoming('Hi'));
  await bot._handleMessage(incoming('Hello bot'));
  await bot._handleMessage(incoming('12 2026 Physics'));
  assert.equal(sent.length, 0, 'plain messages must produce no reply');

  await bot._handleMessage(incoming('.help'));
  assert.equal(sent.length, 2, 'intro + help for .help');
  assert.match(sent[0], /VOIDX-V1\.1\.0-N1LUX/);
  assert.match(sent[1], /Command Reference/);
});
