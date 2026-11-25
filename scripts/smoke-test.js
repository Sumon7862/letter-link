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
    'js/levels.js',
    'js/dictionary.js',
    'js/game.js',
    'js/scale.js',
    'js/opening.js',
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
} catch (error) {
    fail('levels load', error.message);
}

// HTML wiring
const html = read('index.html');
[
    'play-button',
    'game-canvas',
    'coin-display',
    'speak-word-button',
    'main-words-card',
    'bonus-words-card',
    'map-button',
    'settings-button',
    'shuffle-button',
    'meaning-overlay',
    'opening-screen'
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

if (failed) {
    console.error(`\nSmoke test failed: ${failed} issue(s)`);
    process.exit(1);
}
console.log('\nSmoke test passed');
