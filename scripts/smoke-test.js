/**
 * Offline smoke checks for Letter Link (levels, syntax, assets, HTML wiring).
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
let failed = 0;

function ok(label) {
    console.log('OK  ', label);
}

function fail(label, detail) {
    failed += 1;
    console.error('FAIL', label, detail || '');
}

function read(rel) {
    return fs.readFileSync(path.join(root, rel), 'utf8');
}

function exists(rel) {
    return fs.existsSync(path.join(root, rel));
}

// JS syntax
[
    'js/config.js',
    'js/assets.js',
    'js/lib.js',
    'js/bonus-lexicon.js',
    'js/bonus-bn-reject.js',
    'js/levels.js',
    'js/bangla-gloss.js',
    'js/dictionary.js',
    'js/game.js',
    'js/scale.js',
    'js/opening.js',
    'js/exit.js',
    'js/update.js',
    'js/main.js'
].forEach(file => {
    try {
        // eslint-disable-next-line no-new-func
        new Function(read(file));
        ok(`syntax ${file}`);
    } catch (error) {
        fail(`syntax ${file}`, error.message);
    }
});

// Levels payload
try {
    const vm = require('vm');
    const sandbox = { window: {}, console };
    sandbox.window = sandbox;
    vm.createContext(sandbox);
    if (exists('js/bonus-lexicon.js')) {
        vm.runInContext(read('js/bonus-lexicon.js'), sandbox);
    }
    if (exists('js/bonus-bn-reject.js')) {
        vm.runInContext(read('js/bonus-bn-reject.js'), sandbox);
    }
    vm.runInContext(read('js/levels.js'), sandbox);
    const data = sandbox.window.LetterLinkData || sandbox.LetterLinkData;
    if (!data || !Array.isArray(data.LEVELS) || data.LEVELS.length !== 150) {
        fail('levels count', data && data.LEVELS && data.LEVELS.length);
    } else {
        ok('150 levels present');
        const bad = [];
        data.LEVELS.forEach((level, i) => {
            if (!level.letters || !level.words || !level.words.length) bad.push(i + 1);
            else {
                for (const word of level.words) {
                    if (!data.canSpellWithWheel(word, level.letters)) bad.push(`${i + 1}:${word}`);
                }
            }
        });
        if (bad.length) fail('level wheel spell', bad.slice(0, 8).join(', '));
        else ok('all level words spellable from wheels');
    }
    if (typeof data.getDailyChallenge !== 'function') {
        fail('daily challenge export');
    } else {
        const daily = data.getDailyChallenge(new Date('2026-11-26T12:00:00'));
        if (!daily || !daily.letters || !daily.words || daily.words.length < 10) {
            fail('daily challenge size', daily && daily.words && daily.words.length);
        } else {
            const badDaily = daily.words.filter(w => !data.canSpellWithWheel(w, daily.letters));
            if (badDaily.length) fail('daily spell', badDaily.slice(0, 5).join(','));
            else ok(`daily challenge ok (${daily.words.length} words)`);
        }
    }
    const bonus = data.BONUS_DICTIONARY;
    if (!bonus || typeof bonus.has !== 'function' || typeof bonus.size !== 'number') {
        fail('bonus dictionary export');
    } else {
        const mustHave = ['POST', 'PEAL', 'DRAG', 'MART', 'SAME', 'SEAR', 'PLAY', 'GAME', 'WORD', 'LINK'];
        const missing = mustHave.filter(w => !bonus.has(w));
        if (missing.length) fail('bonus dictionary missing', missing.join(','));
        else ok(`bonus dictionary ok (${bonus.size} words)`);
        if (bonus.size < 5000) {
            fail('bonus dictionary size', bonus.size);
        } else {
            ok('bonus dictionary size healthy');
        }
        const junk = [
            'ANI', 'AIN', 'ARF', 'BRR', 'AAA', 'AOL', 'BMW', 'BBC',
            'AD', 'AE', 'AG', 'AR', 'DE', 'ED', 'EN', 'NE', 'RE', 'DER', 'ER', 'ES',
            'LAN', 'LAT', 'LEN', 'CINGULAR'
        ].filter(w => bonus.has(w));
        if (junk.length) fail('bonus junk words', junk.join(','));
        else ok('bonus junk words filtered');
        const textbookTwo = ['AT', 'AN', 'DO', 'GO', 'IN', 'IS', 'IT', 'TO', 'WE'];
        const missingTwo = textbookTwo.filter(w => !bonus.has(w));
        if (missingTwo.length) fail('textbook two-letter missing', missingTwo.join(','));
        else ok('textbook two-letter kept');
        const lenCounts = { 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0 };
        for (const w of bonus) {
            if (lenCounts[w.length] !== undefined) lenCounts[w.length] += 1;
        }
        // Length 2 is a tiny textbook whitelist (~20); 3–8 need healthy coverage.
        if (lenCounts[2] < 10 || lenCounts[2] > 30) fail('bonus 2-letter whitelist size', lenCounts[2]);
        else ok(`bonus 2-letter whitelist ok (${lenCounts[2]})`);
        const thin = Object.entries(lenCounts)
            .filter(([l, n]) => Number(l) >= 3 && n < 30)
            .map(([l]) => l);
        if (thin.length) fail('bonus length coverage', thin.join(','));
        else ok(`bonus lengths 3-8 covered (${[3,4,5,6,7,8].map(l => lenCounts[l]).join('/')})`);
    }
} catch (error) {
    fail('levels load', error.message);
}

// HTML wiring
const html = read('index.html');
[
    'play-button',
    'game-canvas',
    'coin-display',
    'level-display',
    'level-hud-value',
    'speak-word-button',
    'main-words-card',
    'bonus-words-card',
    'map-button',
    'settings-button',
    'shuffle-button',
    'meaning-overlay',
    'opening-screen',
    'daily-challenge-button',
    'daily-calendar-overlay'
].forEach(id => {
    if (html.includes(`id="${id}"`)) ok(`html #${id}`);
    else fail(`html #${id}`);
});

// Critical local assets
[
    'assets/images/letter-link-logo.jpg',
    'assets/icons/icon-512.jpg',
    'assets/sounds/pop_sfx.mp3',
    'assets/sounds/complete_sfx.mp3',
    'css/styles.css',
    'css/opening.css',
    'manifest.webmanifest',
    'android/app/src/main/java/com/letterlink/game/MainActivity.java'
].forEach(file => {
    if (exists(file)) ok(`asset ${file}`);
    else fail(`asset ${file}`);
});

// Dead Astrocade stubs should be gone from lib
const libSrc = read('js/lib.js');
if (/camera:|mic:|motion:|llm\(|getAnimationPlayer/.test(libSrc)) {
    fail('lib cleanup', 'unused Astrocade stubs still present');
} else {
    ok('lib.js trimmed');
}

// Phase 2 regression markers (completion resume, save coalesce, no boot validate)
const gameSrc = read('js/game.js');
[
    ['resumeCompletionIfNeeded', /function resumeCompletionIfNeeded\s*\(/],
    ['save coalesce', /let saveQueued\s*=\s*false/],
    ['crossing coin award', /const wasNew = !candidate\.filled/]
].forEach(([label, re]) => {
    if (re.test(gameSrc)) ok(`phase2 ${label}`);
    else fail(`phase2 ${label}`);
});
if (/validateLevelLibrary\s*\(\s*\)\s*;/.test(gameSrc)) {
    fail('phase2 boot validate', 'validateLevelLibrary() still called at runtime');
} else {
    ok('phase2 no boot validateLevelLibrary');
}

// Phase 3 performance markers
[
    ['lazy bg prefetch', /function prefetchLevelBackgrounds\s*\(/],
    ['canvas metrics cache', /function refreshCanvasMetrics\s*\(/],
    ['font cache', /function cachedFont\s*\(/],
    ['shared cell dedupe', /drawnCellKeys/],
    ['desktop orb pulse', /orbPulseTimer/]
].forEach(([label, re]) => {
    if (re.test(gameSrc)) ok(`phase3 ${label}`);
    else fail(`phase3 ${label}`);
});
if (/LEVEL_BACKGROUND_ASSETS\.forEach\(\s*preloadWorldImage\s*\)/.test(gameSrc)
    || /Object\.values\(\s*WORLD_ASSETS\s*\)\.forEach\(\s*preloadWorldImage\s*\)/.test(gameSrc)) {
    fail('phase3 eager bg preload', 'all backgrounds still preloaded at boot');
} else {
    ok('phase3 no eager all-bg preload');
}

// Phase 4 enhancement markers
const htmlSrc = read('index.html');
[
    ['cancel drag helper', /function cancelDrag\s*\(/],
    ['haptics helper', /function haptic\s*\(/],
    ['daily streak', /function computeDailyStreak\s*\(/],
    ['keyboard spelling', /window\.addEventListener\(\s*'keydown'/],
    ['safe storage save', /storage_unavailable/]
].forEach(([label, re]) => {
    if (re.test(gameSrc) || re.test(read('js/lib.js'))) ok(`phase4 ${label}`);
    else fail(`phase4 ${label}`);
});
if (htmlSrc.includes('id="haptics-toggle"') && htmlSrc.includes('id="daily-streak-label"')) {
    ok('phase4 haptics + streak UI');
} else {
    fail('phase4 haptics + streak UI');
}
if (/mouseleave',\s*onUp/.test(gameSrc) || /mouseleave",\s*onUp/.test(gameSrc)) {
    fail('phase4 B6', 'mouseleave still auto-submits');
} else {
    ok('phase4 B6 mouseleave cancel');
}

// Phase 5 code-quality markers (tunables live in config; game reads with fallbacks)
const configSrc = read('js/config.js');
[
    ['design size config', /designWidth:\s*720/],
    ['economy clear rewards', /levelClearReward:\s*10/],
    ['daily reward config', /dailyFirstClearReward:\s*75/],
    ['legacy bonus key kept', /bonusCoinReward:\s*1/]
].forEach(([label, re]) => {
    if (re.test(configSrc)) ok(`phase5 ${label}`);
    else fail(`phase5 ${label}`);
});
if (/cfgNumber\(\s*'levelClearReward'/.test(gameSrc) && /STAGE_W/.test(gameSrc)) {
    ok('phase5 game uses config helpers');
} else {
    fail('phase5 game uses config helpers');
}

// Phase 6 — Feature Inventory preservation checks (code presence)
const dictSrc = read('js/dictionary.js');
const openingSrc = read('js/opening.js');
const mainJava = exists('android/app/src/main/java/com/letterlink/game/MainActivity.java')
    ? read('android/app/src/main/java/com/letterlink/game/MainActivity.java')
    : '';
[
    ['campaign + daily modes', /playMode === 'daily'|startDailyChallenge|selectLevel/],
    ['run progress resume', /restoreRunProgress|resumeCompletionIfNeeded|runProgress/],
    ['hint + reveal + shuffle', /revealOneLetter|revealOneWord|shuffleLetters/],
    ['learned multi-context', /rememberLearned|learnedMain|learnedBonus/],
    ['heat-save loop', /heatSave|sceneNeedsAnim|targetFrameMs/],
    ['haptics + streak', /function haptic|computeDailyStreak/],
    ['keyboard spelling', /onKeyDown|keydown/],
    ['dictionary speak', /LetterLinkDictionary|function speak/]
].forEach(([label, re]) => {
    const hit = re.test(gameSrc) || re.test(dictSrc) || re.test(openingSrc);
    if (hit) ok(`phase6 inventory ${label}`);
    else fail(`phase6 inventory ${label}`);
});
if (/LetterLinkTTS/.test(mainJava) && /TextToSpeech/.test(mainJava)) {
    ok('phase6 inventory Android TTS bridge');
} else {
    fail('phase6 inventory Android TTS bridge');
}
[
    'opening-screen', 'completion-overlay', 'tutorial-overlay', 'settings-overlay',
    'level-map-overlay', 'left-dock', 'right-dock', 'word-preview', 'feedback-toast',
    'privacy-overlay', 'privacy-policy-button', 'exit-confirm-overlay', 'update-offer-overlay',
    'completion-main-list', 'completion-bonus-list'
].forEach(id => {
    if (htmlSrc.includes(`id="${id}"`)) ok(`phase6 ui #${id}`);
    else fail(`phase6 ui #${id}`);
});
if (exists('privacy-policy.html')) ok('play privacy-policy.html');
else fail('play privacy-policy.html');
if (exists('play-store/CHECKLIST.md')) ok('play checklist');
else fail('play checklist');

if (failed) {
    console.error(`\nSmoke test failed: ${failed} issue(s)`);
    process.exit(1);
}
console.log('\nSmoke test passed');
