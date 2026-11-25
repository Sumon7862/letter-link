/**
 * Node smoke test: load levels.js in a minimal window shim and verify 150 levels.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const levelsPath = path.join(__dirname, '..', 'js', 'levels.js');
const source = fs.readFileSync(levelsPath, 'utf8');
const sandbox = { window: {}, console };
vm.createContext(sandbox);
vm.runInContext(source, sandbox);

const data = sandbox.window.LetterLinkData;
if (!data) {
    console.error('LetterLinkData missing');
    process.exit(1);
}

const { LEVELS, canSpellWithWheel } = data;
if (LEVELS.length !== 150) {
    console.error(`Expected 150 levels, got ${LEVELS.length}`);
    process.exit(1);
}

for (let i = 0; i < LEVELS.length; i++) {
    const level = LEVELS[i];
    for (const word of level.words) {
        if (!canSpellWithWheel(word, level.letters)) {
            console.error(`Level ${i + 1}: cannot spell ${word}`);
            process.exit(1);
        }
    }
}

console.log(`OK: ${LEVELS.length} levels, first wheel=[${LEVELS[0].letters.join('')}], last base=${LEVELS[149].baseWord || LEVELS[149].words[0]}`);
