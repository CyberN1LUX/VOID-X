import fs from 'node:fs';
import path from 'node:path';

const ORDINALS = {
  1: '1st', 2: '2nd', 3: '3rd', 4: '4th', 5: '5th', 6: '6th',
  7: '7th', 8: '8th', 9: '9th', 10: '10th', 11: '11th', 12: '12th',
};

const SUBJECT_ALIASES = new Map([
  ['math', 'mathematics'],
  ['maths', 'mathematics'],
  ['phy', 'physics'],
  ['chem', 'chemistry'],
  ['bio', 'biology'],
  ['eng', 'english'],
  ['hin', 'hindi'],
  ['sci', 'science'],
  ['sst', 'social science'],
  ['social studies', 'social science'],
  ['cs', 'computer science'],
  ['computer', 'computer science'],
  ['it', 'it ites'],
  ['ites', 'it ites'],
  ['it ites', 'it ites'],
  ['eco', 'economics'],
  ['acc', 'accountancy'],
  ['bst', 'business studies'],
  ['pol sci', 'political science'],
  ['polity', 'political science'],
  ['geo', 'geography'],
  ['hist', 'history'],
  ['sans', 'sanskrit'],
  ['evs', 'evs'],
  ['paryavaran adhyayan', 'paryavaran adhyayan'],
  ['hsc', 'health card'],
  ['health care', 'health care'],
  ['home sc', 'home science'],
  ['bs', 'business studies'],
  ['be', 'business mathematics'],
]);

export function normalizeKey(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function extractClassNumber(input) {
  const text = String(input || '').toLowerCase().trim();
  const strict = text.match(/^(?:class[\s-]*)?(\d{1,2})(?:st|nd|rd|th)?(?:\s*class)?$/);
  if (strict) return Number(strict[1]);
  const loose = text.match(/(\d{1,2})/);
  return loose ? Number(loose[1]) : null;
}

export function ordinalForNumber(number) {
  return ORDINALS[number] || `${number}th`;
}

function safeReaddir(dirPath) {
  try {
    return fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return [];
  }
}

function scoreSubject(query, candidate, aliasTarget) {
  const q = normalizeKey(query);
  const n = normalizeKey(candidate);
  const a = normalizeKey(aliasTarget || '');
  if (!q) return 0;
  if (q === n) return 100;
  if (a && q === a) return 96;
  if (n.startsWith(q)) return 82;
  if (n.includes(q)) return 72;
  if (a && (a.includes(q) || q.includes(a))) return 66;

  const qTokens = q.split(' ');
  const nTokens = new Set(n.split(' '));
  const overlap = qTokens.filter(token => nTokens.has(token)).length;
  return overlap > 0 ? 40 + overlap * 5 : 0;
}

function relevanceScore(filePath, fromYearFolder) {
  const name = path.basename(filePath).toLowerCase();
  let score = fromYearFolder ? 0 : 2;
  if (/model[- ]?paper|sample|pre[- ]?board|project[- ]?rail/.test(name)) score += 5;
  if (/improvement/.test(name)) score += 6;
  if (/practical/.test(name)) score += 8;
  return score;
}

function findSubjectYearFiles(subject, year) {
  const yearFolderFiles = subject.years.get(year) || [];
  let matched = yearFolderFiles.map(filePath => ({ filePath, fromYearFolder: true }));

  if (!matched.length) {
    const pattern = new RegExp(`(?:^|[^0-9])${year}(?:[^0-9]|$)`);
    for (const filePath of subject.loosePdfs) {
      if (pattern.test(path.basename(filePath))) {
        matched.push({ filePath, fromYearFolder: false });
      }
    }
  }

  matched.sort((a, b) =>
    relevanceScore(a.filePath, a.fromYearFolder) - relevanceScore(b.filePath, b.fromYearFolder)
    || path.basename(a.filePath).localeCompare(path.basename(b.filePath)));

  return matched;
}

function yearsForSubject(subject) {
  const years = new Set(subject.years.keys());
  const yearPattern = /(?:^|[^0-9])(20\d{2})(?:[^0-9]|$)/g;
  for (const file of subject.loosePdfs) {
    const name = path.basename(file);
    let match;
    while ((match = yearPattern.exec(name)) !== null) years.add(match[1]);
  }
  return [...years].sort((a, b) => Number(a) - Number(b));
}

/**
 * Indexes the PYQ folder tree:
 *   <root>/<class>/<subject>/<year>/*.pdf
 *   <root>/<class>/<subject>/*.pdf   (year detected from filename)
 */
export class QuestionLibrary {
  constructor(rootDir) {
    this.rootDir = rootDir;
    this.classes = new Map();
    this.refresh();
  }

  refresh() {
    this.classes = new Map();
    for (const entry of safeReaddir(this.rootDir)) {
      if (!entry.isDirectory()) continue;
      const classNumber = extractClassNumber(entry.name);
      if (!classNumber) continue;

      const classDir = path.join(this.rootDir, entry.name);
      const subjects = new Map();

      for (const subjectEntry of safeReaddir(classDir)) {
        if (!subjectEntry.isDirectory()) continue;
        const subjectDir = path.join(classDir, subjectEntry.name);
        const years = new Map();
        const loosePdfs = [];

        for (const item of safeReaddir(subjectDir)) {
          const itemPath = path.join(subjectDir, item.name);
          if (item.isDirectory() && /^\d{4}$/.test(item.name)) {
            const pdfs = safeReaddir(itemPath)
              .filter(file => file.isFile() && file.name.toLowerCase().endsWith('.pdf'))
              .map(file => path.join(itemPath, file.name))
              .sort();
            if (pdfs.length) years.set(item.name, pdfs);
          } else if (item.isFile() && item.name.toLowerCase().endsWith('.pdf')) {
            loosePdfs.push(itemPath);
          }
        }

        loosePdfs.sort();
        subjects.set(normalizeKey(subjectEntry.name), {
          name: subjectEntry.name,
          dir: subjectDir,
          years,
          loosePdfs,
        });
      }

      this.classes.set(classNumber, {
        number: classNumber,
        label: ordinalForNumber(classNumber),
        dir: classDir,
        subjects,
      });
    }
    return this.stats();
  }

  stats() {
    let subjectCount = 0;
    let pdfCount = 0;
    for (const cls of this.classes.values()) {
      subjectCount += cls.subjects.size;
      for (const subject of cls.subjects.values()) {
        pdfCount += subject.loosePdfs.length;
        for (const files of subject.years.values()) pdfCount += files.length;
      }
    }
    return {
      classes: this.classes.size,
      subjects: subjectCount,
      pdfs: pdfCount,
      rootDir: this.rootDir,
    };
  }

  listClasses() {
    return [...this.classes.values()]
      .sort((a, b) => a.number - b.number)
      .map(cls => {
        let pdfs = 0;
        for (const subject of cls.subjects.values()) {
          pdfs += subject.loosePdfs.length;
          for (const files of subject.years.values()) pdfs += files.length;
        }
        return { number: cls.number, label: cls.label, subjects: cls.subjects.size, pdfs };
      });
  }

  resolveClass(classInput) {
    const number = extractClassNumber(classInput);
    const cls = number ? this.classes.get(number) : null;
    if (cls) return { ok: true, classInfo: cls };

    const available = this.listClasses().map(item => item.number);
    return {
      ok: false,
      message: `Class "${classInput}" is not available. Available class numbers: ${available.join(', ') || 'none'}.`,
    };
  }

  listSubjects(classInput) {
    const resolved = this.resolveClass(classInput);
    if (!resolved.ok) return resolved;
    const subjects = [...resolved.classInfo.subjects.values()]
      .map(subject => ({
        name: subject.name,
        years: yearsForSubject(subject),
        pdfs: subject.loosePdfs.length + [...subject.years.values()].reduce((sum, files) => sum + files.length, 0),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return { ok: true, classInfo: resolved.classInfo, subjects };
  }

  resolveSubject(classInfo, subjectInput) {
    const query = normalizeKey(subjectInput);
    if (!query) return { ok: false, message: 'Please provide a subject name.' };

    const candidates = [];
    for (const subject of classInfo.subjects.values()) {
      let best = scoreSubject(query, subject.name, '');
      for (const [alias, target] of SUBJECT_ALIASES) {
        const aKey = normalizeKey(alias);
        if (query === aKey || query.startsWith(`${aKey} `) || query.endsWith(` ${aKey}`)) {
          best = Math.max(best, scoreSubject(target, subject.name, '') + 1);
        }
      }
      candidates.push({ subject, score: best });
    }
    candidates.sort((a, b) => b.score - a.score || a.subject.name.localeCompare(b.subject.name));

    const top = candidates[0];
    if (!top || top.score < 40) {
      const names = [...classInfo.subjects.values()].map(s => s.name);
      return {
        ok: false,
        message: `Subject "${subjectInput}" was not found for Class ${classInfo.number}.\nAvailable subjects: ${names.join(', ')}`,
      };
    }

    const tied = candidates.filter(item => item.score === top.score && item.score < 95);
    if (tied.length > 1) {
      return {
        ok: false,
        message: `"${subjectInput}" matches multiple subjects. Please use the exact name:\n${tied.map(item => `• ${item.subject.name}`).join('\n')}`,
      };
    }

    return { ok: true, subject: top.subject };
  }

  listYears(classInput, subjectInput) {
    const resolved = this.resolveClass(classInput);
    if (!resolved.ok) return resolved;
    const subjectResolved = this.resolveSubject(resolved.classInfo, subjectInput);
    if (!subjectResolved.ok) return subjectResolved;
    return {
      ok: true,
      classInfo: resolved.classInfo,
      subject: subjectResolved.subject,
      years: yearsForSubject(subjectResolved.subject),
    };
  }

  findPdfs({ classInput, yearInput, subjectInput }) {
    const resolved = this.resolveClass(classInput);
    if (!resolved.ok) return resolved;
    const classInfo = resolved.classInfo;

    const subjectResolved = this.resolveSubject(classInfo, subjectInput);
    if (!subjectResolved.ok) return subjectResolved;
    const subject = subjectResolved.subject;

    const year = String(yearInput || '').trim();
    if (!/^\d{4}$/.test(year)) {
      return {
        ok: false,
        message: `Invalid year "${yearInput || ''}". Use a 4-digit year (e.g. 2026).\nAvailable years for ${subject.name}, Class ${classInfo.number}: ${yearsForSubject(subject).join(', ') || 'none'}`,
      };
    }

    const matched = findSubjectYearFiles(subject, year);
    if (!matched.length) {
      return {
        ok: false,
        message: `No question papers found for Class ${classInfo.number} • ${subject.name} • ${year}.\nAvailable years: ${yearsForSubject(subject).join(', ') || 'none'}`,
      };
    }

    return {
      ok: true,
      classNumber: classInfo.number,
      classLabel: classInfo.label,
      subjectName: subject.name,
      year,
      files: matched.map(item => item.filePath),
      availableYears: yearsForSubject(subject),
    };
  }

  /** Finds PDFs for every subject in a class for a given year (.pyq <class> <year> all). */
  findAllPdfsForYear({ classInput, yearInput }) {
    const resolved = this.resolveClass(classInput);
    if (!resolved.ok) return resolved;
    const classInfo = resolved.classInfo;

    const year = String(yearInput || '').trim();
    if (!/^\d{4}$/.test(year)) {
      return {
        ok: false,
        message: `Invalid year "${yearInput || ''}". Use a 4-digit year (e.g. 2026).`,
      };
    }

    const allYears = new Set();
    const matches = [];
    const subjects = [...classInfo.subjects.values()]
      .sort((a, b) => a.name.localeCompare(b.name));

    for (const subject of subjects) {
      for (const y of yearsForSubject(subject)) allYears.add(y);
      const files = findSubjectYearFiles(subject, year);
      for (const item of files) {
        matches.push({ filePath: item.filePath, subjectName: subject.name });
      }
    }

    if (!matches.length) {
      return {
        ok: false,
        message: `No question papers found for Class ${classInfo.number} • ${year}.\nAvailable years: ${[...allYears].sort((a, b) => Number(a) - Number(b)).join(', ') || 'none'}`,
      };
    }

    return {
      ok: true,
      classNumber: classInfo.number,
      classLabel: classInfo.label,
      year,
      files: matches,
      subjectCount: new Set(matches.map(item => item.subjectName)).size,
      availableYears: [...allYears].sort((a, b) => Number(a) - Number(b)),
    };
  }
}
