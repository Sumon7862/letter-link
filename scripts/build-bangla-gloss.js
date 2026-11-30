/**
 * Build js/bangla-gloss.js — proper EN→BN glosses for game words.
 * Prefers English-definition translation over bare-word transliteration.
 *
 * Usage: node scripts/build-bangla-gloss.js [--all]
 *   default: unique level/main + curated bank words
 *   --all:   entire BONUS_DICTIONARY (slow; resumes from existing file)
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const vm = require('vm');

const root = path.join(__dirname, '..');
const outPath = path.join(root, 'js', 'bangla-gloss.js');
const progressPath = path.join(root, 'js', 'bangla-gloss.progress.json');
const ALL = process.argv.includes('--all');

function get(url) {
    return new Promise((resolve, reject) => {
        https.get(url, { headers: { 'User-Agent': 'letter-link-bn/1.0' } }, res => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                get(res.headers.location).then(resolve, reject);
                return;
            }
            let data = '';
            res.on('data', c => { data += c; });
            res.on('end', () => {
                if (res.statusCode && res.statusCode >= 400) {
                    reject(new Error(`HTTP ${res.statusCode}`));
                    return;
                }
                resolve(data);
            });
            res.on('error', reject);
        }).on('error', reject);
    });
}

function looksLikeBangla(text) {
    return /[\u0980-\u09FF]/.test(String(text || ''));
}

function banglaPhoneticSketch(text) {
    return String(text || '')
        .replace(/[\u0980-\u09FF]/g, ch => {
            const map = {
                'অ': 'o', 'আ': 'a', 'ই': 'i', 'ঈ': 'i', 'উ': 'u', 'ঊ': 'u',
                'এ': 'e', 'ঐ': 'oi', 'ও': 'o', 'ঔ': 'ou',
                'ক': 'k', 'খ': 'kh', 'গ': 'g', 'ঘ': 'gh',
                'চ': 'ch', 'ছ': 'chh', 'জ': 'j', 'ঝ': 'jh',
                'ট': 't', 'ঠ': 'th', 'ড': 'd', 'ঢ': 'dh', 'ণ': 'n',
                'ত': 't', 'থ': 'th', 'দ': 'd', 'ধ': 'dh', 'ন': 'n',
                'প': 'p', 'ফ': 'ph', 'ব': 'b', 'ভ': 'bh', 'ম': 'm',
                'য': 'j', 'র': 'r', 'ল': 'l', 'শ': 'sh', 'ষ': 'sh', 'স': 's', 'হ': 'h',
                'য়': 'y', 'া': 'a', 'ি': 'i', 'ী': 'i', 'ু': 'u', 'ূ': 'u',
                'ে': 'e', 'ৈ': 'oi', 'ো': 'o', 'ৌ': 'ou', '্': ''
            };
            return map[ch] || '';
        })
        .replace(/[^a-z]/gi, '')
        .toLowerCase();
}

function looksLikeTransliteration(en, bn) {
    const source = String(en || '').toLowerCase().replace(/[^a-z]/g, '');
    const sketch = banglaPhoneticSketch(bn);
    if (!source || !sketch) return false;
    if (sketch === source) return true;
    if (source.length <= 5 && sketch.indexOf(source) === 0 && sketch.length <= source.length + 2) return true;
    if (source === 'tear' && /t[iy]+a?r/.test(sketch)) return true;
    return false;
}

function cleanBn(text, word) {
    const out = String(text || '').trim().replace(/^["'\s]+|["'\s]+$/g, '');
    if (!out || !looksLikeBangla(out)) return '';
    if (looksLikeTransliteration(word, out)) return '';
    return out;
}

async function translateGoogle(q, word) {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=bn&dt=t&q=${encodeURIComponent(q)}`;
    const raw = await get(url);
    const data = JSON.parse(raw);
    const parts = Array.isArray(data && data[0]) ? data[0] : [];
    const joined = parts.map(row => (Array.isArray(row) ? row[0] : '')).join('').trim();
    return cleanBn(joined, word);
}

async function fetchDefinition(word) {
    try {
        const raw = await get(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.toLowerCase())}`);
        const data = JSON.parse(raw);
        const entry = Array.isArray(data) ? data[0] : null;
        const def = entry && entry.meanings && entry.meanings[0]
            && entry.meanings[0].definitions && entry.meanings[0].definitions[0]
            && entry.meanings[0].definitions[0].definition;
        return def ? String(def).split(/[.;]/)[0].trim().slice(0, 110) : '';
    } catch (_) {
        return '';
    }
}

async function glossFor(word) {
    const w = String(word || '').toUpperCase();
    const def = await fetchDefinition(w);
    if (def) {
        const fromDef = await translateGoogle(def, w);
        if (fromDef) return fromDef;
        const fromPair = await translateGoogle(`${w.toLowerCase()}: ${def}`, w);
        if (fromPair) return fromPair;
    }
    const prompts = [
        `meaning of the English word "${w.toLowerCase()}"`,
        `Bengali meaning of ${w.toLowerCase()}`,
        w.toLowerCase()
    ];
    for (const p of prompts) {
        const out = await translateGoogle(p, w);
        if (out) return out;
    }
    return '';
}

function loadExisting() {
    if (fs.existsSync(progressPath)) {
        try { return JSON.parse(fs.readFileSync(progressPath, 'utf8')) || {}; } catch (_) { /* ignore */ }
    }
    if (fs.existsSync(outPath)) {
        try {
            const sandbox = { window: {} };
            vm.runInNewContext(fs.readFileSync(outPath, 'utf8'), sandbox);
            return sandbox.window.LetterLinkBanglaGloss || {};
        } catch (_) { /* ignore */ }
    }
    return {};
}

function writeOut(map) {
    const keys = Object.keys(map).sort();
    const obj = {};
    keys.forEach(k => { obj[k] = map[k]; });
    fs.writeFileSync(progressPath, JSON.stringify(obj));
    const body = `/**
 * Proper Bangla gloss pack for Letter Link words.
 * Generated by scripts/build-bangla-gloss.js — do not hand-edit.
 */
(function () {
    window.LetterLinkBanglaGloss = ${JSON.stringify(obj)};
})();
`;
    fs.writeFileSync(outPath, body);
}

function collectWords() {
    const sandbox = { window: {}, console };
    sandbox.window = sandbox;
    vm.createContext(sandbox);
    if (fs.existsSync(path.join(root, 'js/bonus-lexicon.js'))) {
        vm.runInContext(fs.readFileSync(path.join(root, 'js/bonus-lexicon.js'), 'utf8'), sandbox);
    }
    if (fs.existsSync(path.join(root, 'js/bonus-bn-reject.js'))) {
        vm.runInContext(fs.readFileSync(path.join(root, 'js/bonus-bn-reject.js'), 'utf8'), sandbox);
    }
    vm.runInContext(fs.readFileSync(path.join(root, 'js/levels.js'), 'utf8'), sandbox);
    const data = sandbox.LetterLinkData;
    const set = new Set();
    data.LEVELS.forEach(lv => lv.words.forEach(w => set.add(String(w).toUpperCase())));
    if (ALL) {
        for (const w of data.BONUS_DICTIONARY) set.add(String(w).toUpperCase());
    }
    return [...set].filter(w => /^[A-Z]{2,8}$/.test(w)).sort();
}

async function mapPool(items, limit, worker) {
    let i = 0;
    const results = new Array(items.length);
    async function run() {
        while (i < items.length) {
            const idx = i++;
            results[idx] = await worker(items[idx], idx);
        }
    }
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => run()));
    return results;
}

async function main() {
    const map = loadExisting();
    // Pull curated overrides from dictionary.js via regex (lightweight).
    const dictSrc = fs.readFileSync(path.join(root, 'js/dictionary.js'), 'utf8');
    const overrideBlock = dictSrc.match(/const BN_OVERRIDES = \{([\s\S]*?)\n    \};/);
    if (overrideBlock) {
        overrideBlock[1].replace(/([A-Z]+):\s*'([^']*)'/g, (_, k, v) => {
            map[k] = v;
            return '';
        });
    }

    const words = collectWords();
    const pending = words.filter(w => !map[w]);
    console.log(`words=${words.length} existing=${words.length - pending.length} pending=${pending.length} mode=${ALL ? 'all' : 'levels+short'}`);

    let done = 0;
    await mapPool(pending, 4, async (word) => {
        try {
            const bn = await glossFor(word);
            if (bn) map[word] = bn;
            else console.warn('miss', word);
        } catch (err) {
            console.warn('fail', word, err.message);
        }
        done += 1;
        if (done % 25 === 0 || done === pending.length) {
            writeOut(map);
            console.log(`progress ${done}/${pending.length} saved=${Object.keys(map).length}`);
        }
        await new Promise(r => setTimeout(r, 80));
    });

    writeOut(map);
    console.log(`done glosses=${Object.keys(map).length} -> ${outPath}`);
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
