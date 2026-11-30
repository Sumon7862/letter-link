/**
 * Export all BONUS_DICTIONARY words with offline Bangla gloss.
 * Writes: docs/bonus-words-bn.csv and docs/bonus-words-bn.html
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

// Minimal curatedBn replica using dictionary source via Function extract is hard;
// instead eval gloss pack + parse BN_OVERRIDES from dictionary.js text.
function parseOverrides(src) {
  const start = src.indexOf('const BN_OVERRIDES = {');
  if (start < 0) throw new Error('BN_OVERRIDES not found');
  let i = src.indexOf('{', start);
  let depth = 0;
  let end = -1;
  for (; i < src.length; i++) {
    const ch = src[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        end = i + 1;
        break;
      }
    }
  }
  // eslint-disable-next-line no-new-func
  return Function(`'use strict'; return (${src.slice(src.indexOf('{', start), end)});`)();
}

function looksLikeBangla(text) {
  return /[\u0980-\u09FF]/.test(String(text || ''));
}

function looksLikeTransliteration(en, bn) {
  const a = String(en || '').toLowerCase().replace(/[^a-z]/g, '');
  const b = String(bn || '').toLowerCase().replace(/[^a-z০-৯0-9]/g, '');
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

const window = loadWindowScripts(['js/bonus-lexicon.js', 'js/bonus-bn-reject.js', 'js/levels.js', 'js/bangla-gloss.js']);
const bonus = window.LetterLinkData.BONUS_DICTIONARY;
const glossPack = window.LetterLinkBanglaGloss || {};
const dictSrc = fs.readFileSync(path.join(root, 'js/dictionary.js'), 'utf8');
const overrides = parseOverrides(dictSrc);

function glossFor(word) {
  const key = String(word || '').toUpperCase();
  if (overrides[key]) return overrides[key];
  const raw = glossPack[key];
  if (!raw) return '';
  // Prefer cleaned curated gloss; fall back to any Bangla-bearing pack text for review lists.
  const candidate = isMetaGloss(raw) ? extractMetaGloss(raw) : String(raw);
  const cleaned = cleanBn(candidate, key);
  if (cleaned) return cleaned;
  const rawText = String(raw).trim();
  if (looksLikeBangla(rawText) && !isMetaGloss(rawText)) return rawText;
  if (looksLikeBangla(String(candidate || ''))) return String(candidate).trim();
  return '';
}

const words = [...bonus].sort((a, b) => a.localeCompare(b));
const rows = words.map(w => ({ word: w, bangla: glossFor(w) }));
const withBn = rows.filter(r => r.bangla).length;
const missing = rows.filter(r => !r.bangla);

const docsDir = path.join(root, 'docs');
fs.mkdirSync(docsDir, { recursive: true });

const csv = ['word,bangla', ...rows.map(r => {
  const bn = String(r.bangla || '').replace(/"/g, '""');
  return `${r.word},"${bn}"`;
})].join('\n');
fs.writeFileSync(path.join(docsDir, 'bonus-words-bn.csv'), csv, 'utf8');

const htmlRows = rows.map(r => {
  const bn = r.bangla
    ? String(r.bangla).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    : '<span class="miss">—</span>';
  const miss = r.bangla ? '' : ' class="missing"';
  return `<tr${miss}><td>${r.word}</td><td lang="bn">${bn}</td></tr>`;
}).join('\n');

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Letter Link · Bonus words + বাংলা</title>
<style>
  :root { color-scheme: light; --bg:#f7f4ef; --ink:#1c1a17; --muted:#6a635a; --line:#ddd6cb; --accent:#2f6f5e; --miss:#a33; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 15px/1.45 Georgia, "Noto Serif Bengali", serif; background: var(--bg); color: var(--ink); }
  header { position: sticky; top: 0; z-index: 2; background: rgba(247,244,239,.96); border-bottom: 1px solid var(--line); padding: 14px 18px; }
  h1 { margin: 0 0 6px; font-size: 1.25rem; letter-spacing: .02em; }
  .meta { color: var(--muted); font-size: .92rem; margin-bottom: 10px; }
  input { width: min(420px, 100%); padding: 10px 12px; border: 1px solid var(--line); border-radius: 8px; font: inherit; background: #fff; }
  .wrap { padding: 0 18px 40px; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--line); vertical-align: top; }
  th { position: sticky; top: 118px; background: var(--bg); font-size: .8rem; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); }
  td:first-child { width: 28%; font-family: Consolas, ui-monospace, monospace; font-weight: 700; color: var(--accent); }
  tr.missing td:first-child { color: var(--miss); }
  .miss { color: var(--miss); }
  .filters { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
  button { font: inherit; border: 1px solid var(--line); background: #fff; border-radius: 999px; padding: 6px 12px; cursor: pointer; }
  button.active { background: var(--accent); color: #fff; border-color: var(--accent); }
</style>
</head>
<body>
<header>
  <h1>Bonus words + বাংলা অর্থ</h1>
  <div class="meta">${rows.length} bonus words · ${withBn} with offline Bangla · ${missing.length} missing</div>
  <input id="q" type="search" placeholder="Search English or বাংলা…" autocomplete="off">
  <div class="filters">
    <button type="button" data-filter="all" class="active">All</button>
    <button type="button" data-filter="ok">Has Bangla</button>
    <button type="button" data-filter="missing">Missing Bangla</button>
  </div>
</header>
<div class="wrap">
<table>
<thead><tr><th>English</th><th>বাংলা</th></tr></thead>
<tbody id="tbody">
${htmlRows}
</tbody>
</table>
</div>
<script>
  const q = document.getElementById('q');
  const tbody = document.getElementById('tbody');
  const rows = [...tbody.querySelectorAll('tr')];
  let mode = 'all';
  function apply() {
    const needle = (q.value || '').trim().toLowerCase();
    rows.forEach(tr => {
      const text = tr.textContent.toLowerCase();
      const miss = tr.classList.contains('missing');
      const modeOk = mode === 'all' || (mode === 'ok' && !miss) || (mode === 'missing' && miss);
      tr.hidden = !(modeOk && (!needle || text.includes(needle)));
    });
  }
  q.addEventListener('input', apply);
  document.querySelectorAll('[data-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      mode = btn.dataset.filter;
      document.querySelectorAll('[data-filter]').forEach(b => b.classList.toggle('active', b === btn));
      apply();
    });
  });
</script>
</body>
</html>`;
fs.writeFileSync(path.join(docsDir, 'bonus-words-bn.html'), html, 'utf8');

const missingPath = path.join(docsDir, 'bonus-words-bn-missing.txt');
fs.writeFileSync(missingPath, missing.map(r => r.word).join('\n') + '\n', 'utf8');

console.log(JSON.stringify({
  total: rows.length,
  withBangla: withBn,
  missing: missing.length,
  csv: 'docs/bonus-words-bn.csv',
  html: 'docs/bonus-words-bn.html',
  missingList: 'docs/bonus-words-bn-missing.txt',
  sample: rows.filter(r => r.bangla).slice(0, 8)
}, null, 2));
