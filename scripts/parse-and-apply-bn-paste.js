const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const pastePath = path.join(__dirname, 'bn-batch-paste.txt');
const paste = fs.readFileSync(pastePath, 'utf8');

const BATCH = {};
let skipped = 0;
for (const line of paste.split(/\r?\n/)) {
  const trimmed = line.trim();
  if (!trimmed || /^Word\b/i.test(trimmed) || /^বাংলা/.test(trimmed)) continue;
  const tab = trimmed.indexOf('\t');
  if (tab < 0) continue;
  const word = trimmed.slice(0, tab).trim();
  const bn = trimmed.slice(tab + 1).trim();
  if (!word || !bn) continue;
  if (!/^[A-Z][A-Z0-9]*$/.test(word)) {
    skipped++;
    continue;
  }
  BATCH[word] = bn;
}

fs.writeFileSync(path.join(__dirname, 'bn-batch.json'), JSON.stringify(BATCH, null, 2));

const dictPath = path.join(root, 'js', 'dictionary.js');
let dict = fs.readFileSync(dictPath, 'utf8');
const start = dict.indexOf('const BN_OVERRIDES = {');
if (start < 0) throw new Error('BN_OVERRIDES missing');
const brace = dict.indexOf('{', start);
let depth = 0;
let end = -1;
for (let i = brace; i < dict.length; i++) {
  if (dict[i] === '{') depth++;
  else if (dict[i] === '}') {
    depth--;
    if (depth === 0) {
      end = i;
      break;
    }
  }
}
const current = Function(`'use strict'; return (${dict.slice(brace, end + 1)});`)();
Object.assign(current, BATCH);

function escapeBn(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}
function formatKey(k) {
  return /^[A-Z][A-Z0-9]*$/.test(k) ? k : JSON.stringify(k);
}

const keys = Object.keys(current).sort((a, b) => a.localeCompare(b));
const body = keys.map(k => `        ${formatKey(k)}: '${escapeBn(current[k])}'`).join(',\n');
dict = dict.slice(0, start) + `const BN_OVERRIDES = {\n${body}\n    }` + dict.slice(end + 1);
fs.writeFileSync(dictPath, dict);

const glossPath = path.join(root, 'js', 'bangla-gloss.js');
let gloss = fs.readFileSync(glossPath, 'utf8');
const m = gloss.match(/window\.LetterLinkBanglaGloss\s*=\s*(\{[\s\S]*\});/);
if (!m) throw new Error('gloss pack missing');
const pack = Function(`'use strict'; return (${m[1]});`)();
for (const [k, v] of Object.entries(BATCH)) pack[k] = v;
gloss = gloss.replace(/window\.LetterLinkBanglaGloss\s*=\s*\{[\s\S]*\};/, `window.LetterLinkBanglaGloss = ${JSON.stringify(pack)};`);
fs.writeFileSync(glossPath, gloss);

console.log('batch', Object.keys(BATCH).length, 'skipped', skipped, 'overrides', keys.length);
for (const w of Object.keys(BATCH).slice(0, 2).concat(Object.keys(BATCH).slice(-2))) console.log(w, '=>', current[w]);
