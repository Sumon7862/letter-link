/**
 * Audit BONUS_DICTIONARY offline Bangla coverage (overrides + gloss pack).
 * Writes docs/bonus-bn-audit-*.{txt,json}
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');

function loadWindowScripts(files) {
  const window = {};
  const sandbox = { window, console };
  for (const file of files) {
    const src = fs.readFileSync(path.join(root, file), 'utf8');
    vm.runInNewContext(src, sandbox, { filename: file });
  }
  return window;
}

function parseOverrides(src) {
  const start = src.indexOf('const BN_OVERRIDES = {');
  if (start < 0) throw new Error('BN_OVERRIDES not found');
  let i = src.indexOf('{', start);
  let depth = 0;
  let end = -1;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) {
        end = i + 1;
        break;
      }
    }
  }
  return Function(`'use strict'; return (${src.slice(src.indexOf('{', start), end)});`)();
}

function looksLikeBangla(text) {
  return /[\u0980-\u09FF]/.test(String(text || ''));
}

function looksLikeTransliteration(en, bn) {
  const a = String(en || '').toLowerCase().replace(/[^a-z]/g, '');
  const b = String(bn || '').toLowerCase().replace(/[^a-z\u09E6-\u09EF0-9]/g, '');
  if (!a || !b) return false;
  return a === b || (a.length >= 3 && b.includes(a));
}

function cleanBn(text, sourceEn) {
  const out = String(text || '').trim().replace(/^["'\s]+|["'\s]+$/g, '');
  if (!out) return '';
  if (!looksLikeBangla(out)) return '';
  if (out.toLowerCase() === String(sourceEn || '').toLowerCase()) return '';
  if (looksLikeTransliteration(sourceEn, out)) return '';
  return out;
}

function isMetaGloss(bn) {
  const t = String(bn || '');
  return /ইংরেজি শব্দ|এর অর্থ\s*$|meaning of the english/i.test(t);
}

function extractMetaGloss(raw) {
  const t = String(raw || '').trim();
  if (!t) return '';
  let m = t.match(/^ইংরেজি শব্দের অর্থ\s*["“]?([^"”]+)["”]?\s*$/i);
  if (m) return String(m[1] || '').trim();
  m = t.match(/^ইংরেজি শব্দ\s*["“]([^"”]+)["”]\s*এর অর্থ\s*$/i);
  if (m) return String(m[1] || '').trim();
  return '';
}

function needsBetterBangla(key, bangla) {
  if (!bangla) return true;
  if (isMetaGloss(bangla)) return true;
  if (looksLikeTransliteration(key, bangla)) return true;
  if (!looksLikeBangla(bangla)) return true;
  return false;
}

function glossFor(word, overrides, glossPack) {
  const key = String(word || '').toUpperCase();
  if (overrides[key]) {
    return { bangla: String(overrides[key]), src: 'override' };
  }
  const raw = glossPack[key];
  if (!raw) return { bangla: '', src: 'none' };
  const candidate = isMetaGloss(raw) ? extractMetaGloss(raw) : String(raw);
  const cleaned = cleanBn(candidate, key);
  if (cleaned) return { bangla: cleaned, src: 'pack' };
  const rawText = String(raw).trim();
  if (looksLikeBangla(rawText) && !isMetaGloss(rawText)) {
    return { bangla: rawText, src: 'pack-raw' };
  }
  return { bangla: '', src: 'none' };
}

const window = loadWindowScripts(['js/bonus-lexicon.js', 'js/bonus-bn-reject.js', 'js/levels.js', 'js/bangla-gloss.js']);
const bonus = [...window.LetterLinkData.BONUS_DICTIONARY].sort((a, b) => a.localeCompare(b));
const glossPack = window.LetterLinkBanglaGloss || {};
const overrides = parseOverrides(fs.readFileSync(path.join(root, 'js/dictionary.js'), 'utf8'));

const missing = [];
const weak = [];
const ok = [];
const sources = { override: 0, pack: 0, 'pack-raw': 0, none: 0 };

for (const w of bonus) {
  const { bangla, src } = glossFor(w, overrides, glossPack);
  sources[src] = (sources[src] || 0) + 1;

  if (!bangla || needsBetterBangla(w, bangla)) {
    if (!bangla) missing.push(w);
    else {
      let reason = 'other';
      if (isMetaGloss(bangla)) reason = 'meta';
      else if (looksLikeTransliteration(w, bangla)) reason = 'translit';
      else if (!looksLikeBangla(bangla)) reason = 'no-bn-script';
      weak.push({ word: w, bangla, reason, src });
    }
  } else {
    ok.push(w);
  }
}

const missingByLetter = {};
for (const w of missing) {
  const L = w[0];
  missingByLetter[L] = (missingByLetter[L] || 0) + 1;
}

const weakByReason = {};
for (const row of weak) {
  weakByReason[row.reason] = (weakByReason[row.reason] || 0) + 1;
}

const docsDir = path.join(root, 'docs');
fs.mkdirSync(docsDir, { recursive: true });
fs.writeFileSync(
  path.join(docsDir, 'bonus-bn-audit-missing.txt'),
  missing.join('\n') + (missing.length ? '\n' : ''),
  'utf8'
);
fs.writeFileSync(path.join(docsDir, 'bonus-bn-audit-weak.json'), JSON.stringify(weak, null, 2), 'utf8');

const report = {
  totalBonus: bonus.length,
  ok: ok.length,
  missing: missing.length,
  weak: weak.length,
  coveragePct: Number(((100 * ok.length) / bonus.length).toFixed(2)),
  sources,
  overrideCount: Object.keys(overrides).length,
  glossPackCount: Object.keys(glossPack).length,
  missingByLetter,
  weakByReason,
  missingSample: missing.slice(0, 120),
  missingTail: missing.slice(-60),
  weakSample: weak.slice(0, 50)
};

fs.writeFileSync(path.join(docsDir, 'bonus-bn-audit-report.json'), JSON.stringify(report, null, 2), 'utf8');
console.log(JSON.stringify(report, null, 2));
