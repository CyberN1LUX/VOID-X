import { BOT } from './config.js';

const DIVIDER = '━━━━━━━━━━━━━━━━━━';

export const COMMANDS = Object.freeze([
  { cmd: '.help', usage: '.help', desc: 'Show all commands, usage and examples' },
  { cmd: '.class', usage: '.class', desc: 'Show all available classes' },
  { cmd: '.pyq <class> <year> <subject>', usage: '.pyq <class> <year> <subject>', desc: 'Send question paper PDF(s) for one subject' },
  { cmd: '.pyq <class> <year> all', usage: '.pyq <class> <year> all', desc: 'Send question paper PDF(s) for all subjects' },
]);

export function introMessage(stats = {}) {
  return [
    '👋 *Hello!*',
    '',
    `I am *${BOT.name}*, a bot by *${BOT.creator}* 🤖`,
    `🔖 Version: *${BOT.version}*`,
    `⚙️ Build Code: \`${BOT.buildCode}\``,
    `📦 Codename: ${BOT.codename} (${BOT.releaseDate})`,
    stats.pdfs
      ? `📚 Library: ${stats.classes} classes • ${stats.subjects} subjects • ${stats.pdfs} PDFs`
      : '',
    '',
    'For all commands and usage, send *.help*',
  ].filter(Boolean).join('\n');
}

export function helpMessage() {
  return [
    `📜 *${BOT.name} Bot v${BOT.version} — Command Reference*`,
    '',
    ...COMMANDS.map(item => `• *${item.usage}* — ${item.desc}`),
    '',
    DIVIDER,
    '*Usage & Examples:*',
    '',
    '*.help*',
    '  Displays this reference.',
    '',
    '*.class*',
    '  Lists every available class with subject and PDF counts.',
    '',
    '*.pyq <class> <year> <subject>*',
    '  Sends the question paper PDF(s) for one subject.',
    '  Example: `.pyq 12 2026 Physics`',
    '  Example: `.pyq 10 2025 Mathematics`',
    '',
    '*.pyq <class> <year> all*',
    '  Sends question paper PDF(s) for all subjects of that class and year.',
    '  Example: `.pyq 12 2026 all`',
    '',
    DIVIDER,
    '*Notes:*',
    '• Enter the class number only, e.g. `12`, `10`, `8` (no "th" required).',
    '• <year> must be 4 digits, e.g. `2026`.',
    '• <subject> is case-insensitive; short forms like `math`, `phy`, `chem` also work.',
    '• Multi-word subjects are supported, e.g. `.pyq 12 2026 Political Science`.',
  ].join('\n');
}

export function classMessage(classes) {
  const lines = classes.map(item =>
    `• *${item.number}* — ${item.subjects} ${item.subjects === 1 ? 'subject' : 'subjects'}, ${item.pdfs} ${item.pdfs === 1 ? 'PDF' : 'PDFs'}`);
  return [
    '🎓 *Available Classes*',
    '',
    ...lines,
    '',
    DIVIDER,
    'Get papers with:',
    '• `.pyq <class> <year> <subject>`',
    '• `.pyq <class> <year> all`',
    '_Example: .pyq 12 2026 all_',
  ].join('\n');
}

export function unknownCommandMessage(text) {
  return [
    `❓ Unrecognized command: \`${text}\``,
    '',
    'Send *.help* to see all available commands and examples.',
  ].join('\n');
}

export function pyqUsageMessage() {
  return [
    '⚠️ *Invalid usage*',
    '',
    '• `.pyq <class> <year> <subject>` — e.g. `.pyq 12 2026 Physics`',
    '• `.pyq <class> <year> all` — e.g. `.pyq 12 2026 all`',
    '',
    'Use the class number only (e.g. `12`). Send *.help* for full details.',
  ].join('\n');
}

export function pyqBatchMessage({ classNumber, year, subjects, files }) {
  return [
    `📚 *Class ${classNumber} • ${year}*`,
    `Sending ${files} ${files === 1 ? 'PDF' : 'PDFs'} across ${subjects} ${subjects === 1 ? 'subject' : 'subjects'}…`,
  ].join('\n');
}

export function pdfCaption({ classNumber, subjectName, year, fileName, index, total }) {
  const suffix = total > 1 ? `\n📎 File ${index}/${total}` : '';
  return `📄 *PYQ* | Class ${classNumber} • ${year} • ${subjectName}${suffix}\n_${fileName}_`;
}

export function noMoreFilesMessage(shown, total, limitLabel = 'per-request limit') {
  return `ℹ️ Showing ${shown} of ${total} matching PDFs (${limitLabel}). Narrow your search with a specific subject or year.`;
}
