/**
 * Build js/bonus-lexicon.js with common, meaningful 2–8 letter English words only.
 * Criterion: high-frequency / Google-10k vocabulary (words players expect + clear EN/BN gloss).
 * Obscure dictionary scraps (e.g. ANI) are excluded.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const vm = require('vm');

const root = path.join(__dirname, '..');

// Only school-textbook 2-letter words (clear EN + BN gloss). No crossword scraps.
const TWO_LETTER = new Set(`
    AM AN AS AT BE BY DO GO HE IF IN IS IT ME MY NO OF ON OR OX SO TO UP US WE
`.trim().toUpperCase().split(/\s+/));

const BLOCK = new Set(`
    ASS SEX FAG CUM TIT GAY HELL DAMN CRAP PISS COCK DICK FUCK SHIT PORN ANAL NUDE RAPE BITCH SLUT
    WHORE GODDAMN FAGGOT NIGGER
    AAA AAH AAL AARGH AAHED AAHING
    AIN ANI ANE AOL ARF AUG AUK AVG AVI ATM ATT AMD AMI AMY ANN ALA ALI ALS ALT AMA
    BBC BBS BMW BOC BOD BRR BUF BUM BYE CAD CAL CAS CBS CCD CDS CDT CEE
    DNA DVD ESPN FAQ FBI FTP GPS HTML HTTP IBM ISBN JPEG JSON LCD LED LLC LTD NASA NATO NBA NFL NHL
    PDF PHP PSA PTSD SQL USB WWW XML
    AD AE AG AH AI AL AR AW AX AY BA BI BO DE ED EF EH EL EM EN ER ES ET EX FA FE HA HI HM HO ID
    JO KA KI LA LI LO MA MI MM MO MU NA NE NU OD OE OI OM OP OS OW OY PA PE PI PO QI RE SH SI TA
    TI UH UM UN UT WO XI XU YA YE YO ZA DER EBB ICK IRE NOB PUG ZIT ZAP
`.trim().toUpperCase().split(/\s+/));

function get(url) {
    return new Promise((resolve, reject) => {
        https.get(url, { headers: { 'User-Agent': 'letter-link-lexicon/1.0' } }, res => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                get(res.headers.location).then(resolve, reject);
                return;
            }
            let data = '';
            res.on('data', chunk => { data += chunk; });
            res.on('end', () => {
                if (res.statusCode && res.statusCode >= 400) {
                    reject(new Error(`HTTP ${res.statusCode} for ${url}`));
                    return;
                }
                resolve(data);
            });
            res.on('error', reject);
        }).on('error', reject);
    });
}

function isCandidate(word) {
    if (!/^[A-Z]{2,8}$/.test(word)) return false;
    if (BLOCK.has(word)) return false;
    if (word.length === 2) return TWO_LETTER.has(word);
    // Require a vowel so acronym scraps (BBC, HTML-like) drop out.
    if (!/[AEIOUY]/.test(word)) return false;
    return true;
}

async function loadQualityWords() {
    const googleSet = new Set();
    const google = await get(
        'https://raw.githubusercontent.com/first20hours/google-10000-english/master/google-10000-english-usa-no-swears.txt'
    );
    google.trim().split(/\r?\n/).forEach(line => {
        const w = line.trim().toUpperCase();
        if (isCandidate(w)) googleSet.add(w);
    });

    // Longer common words from frequency (rank ≤ 12000). Short (2–3) stick to Google-10k
    // so obscure scraps like ANI / AIN / AAA do not sneak in via subtitle noise.
    const freqLong = new Set();
    const freq = await get(
        'https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/en/en_50k.txt'
    );
    let rank = 0;
    for (const line of freq.trim().split(/\r?\n/)) {
        rank += 1;
        if (rank > 12000) break;
        const w = String(line.split(/\s+/)[0] || '').toUpperCase();
        if (!isCandidate(w) || w.length < 4) continue;
        freqLong.add(w);
    }

    const alpha = await get(
        'https://raw.githubusercontent.com/dwyl/english-words/master/words_alpha.txt'
    );
    const dict = new Set(
        alpha.split(/\r?\n/).map(w => w.trim().toUpperCase()).filter(w => /^[A-Z]{2,8}$/.test(w))
    );

    const pool = new Set([...googleSet, ...freqLong]);
    const kept = [...pool].filter(w => {
        if (w.length === 2) return TWO_LETTER.has(w);
        if (w.length === 3) return googleSet.has(w) && dict.has(w);
        return dict.has(w);
    });

    return [...new Set(kept)].sort();
}

function currentBonusWithoutLexicon() {
    const sandbox = { window: {}, console };
    sandbox.window = sandbox;
    vm.createContext(sandbox);
    // Do not load bonus-lexicon.js — we want the base curated set only.
    vm.runInContext(fs.readFileSync(path.join(root, 'js/levels.js'), 'utf8'), sandbox);
    return sandbox.LetterLinkData.BONUS_DICTIONARY;
}

async function main() {
    console.log('Loading quality word sources…');
    const quality = await loadQualityWords();
    console.log('quality pool', quality.length);

    const bonus = currentBonusWithoutLexicon();
    const missing = quality.filter(w => !bonus.has(w));
    const by = {};
    missing.forEach(w => { by[w.length] = (by[w.length] || 0) + 1; });
    console.log('new lexicon words', missing.length, by);
    console.log('ANI in lexicon?', missing.includes('ANI'));

    const json = JSON.stringify(missing);
    const out = `/**
 * Meaningful English bonus lexicon (2-8 letters).
 * Common vocabulary only (Google-10k + top frequency) so EN + BN meanings stay clear.
 * Generated by scripts/build-bonus-lexicon.js — do not hand-edit.
 */
(function () {
    window.LetterLinkBonusLexicon = ${json};
})();
`;
    fs.writeFileSync(path.join(root, 'js/bonus-lexicon.js'), out);
    console.log('wrote js/bonus-lexicon.js', Buffer.byteLength(out), 'bytes');
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
