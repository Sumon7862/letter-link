/*
 * Letter Link – wheel swipe, crossword fill, bonus words, coins, and 150 levels.
 */
async function runLetterLink() {
    const cfg = window.gameConfig;
    const data = window.LetterLinkData;
    const lib = window.lib;
    const {
        WORLD_NAMES, WORLD_FALLBACKS, WORLD_ACCENTS, WORLD_ASSETS,
        LEVELS, BONUS_DICTIONARY, canSpellWithWheel
    } = data;

    const canvas = document.getElementById('game-canvas');
    const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true }) || canvas.getContext('2d');
    const lowPowerDevice = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4)
        || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
    const preview = document.getElementById('word-preview');
    const completionOverlay = document.getElementById('completion-overlay');
    const coinCountEl = document.getElementById('coin-count');
    const feedbackToast = document.getElementById('feedback-toast');
    const shuffleButton = document.getElementById('shuffle-button');
    const completionHeading = document.getElementById('completion-heading');
    const completionCoins = document.getElementById('completion-coins');
    const nextLevelButton = document.getElementById('next-level-button');
    const levelTitle = document.getElementById('level-title');
    const hintButton = document.getElementById('hint-button');
    const revealButton = document.getElementById('reveal-button');
    const mapButton = document.getElementById('map-button');
    const mapOverlay = document.getElementById('level-map-overlay');
    const worldList = document.getElementById('world-list');
    const closeMapButton = document.getElementById('close-map-button');
    const hintCostLabel = document.getElementById('hint-cost-label');
    const revealCostLabel = document.getElementById('reveal-cost-label');
    const settingsButton = document.getElementById('settings-button');
    const settingsOverlay = document.getElementById('settings-overlay');
    const closeSettingsButton = document.getElementById('close-settings-button');
    const masterVolumeSlider = document.getElementById('master-volume-slider');
    const sfxVolumeSlider = document.getElementById('sfx-volume-slider');
    const masterVolumeValue = document.getElementById('master-volume-value');
    const sfxVolumeValue = document.getElementById('sfx-volume-value');
    const resetProgressButton = document.getElementById('reset-progress-button');
    const resetConfirmation = document.getElementById('reset-confirmation');
    const confirmResetButton = document.getElementById('confirm-reset-button');
    const cancelResetButton = document.getElementById('cancel-reset-button');
    const tutorialOverlay = document.getElementById('tutorial-overlay');
    const completionBonusWords = document.getElementById('completion-bonus-words');
    const mainCountEl = document.getElementById('main-count');
    const bonusCountEl = document.getElementById('bonus-count');
    const mainWordsCard = document.getElementById('main-words-card');
    const bonusWordsCard = document.getElementById('bonus-words-card');
    const wordsPanelOverlay = document.getElementById('words-panel-overlay');
    const wordsPanelTitle = document.getElementById('words-panel-title');
    const wordsPanelList = document.getElementById('words-panel-list');
    const closeWordsPanel = document.getElementById('close-words-panel');
    const meaningOverlay = document.getElementById('meaning-overlay');
    const meaningWordEl = document.getElementById('meaning-word');
    const meaningKindEl = document.getElementById('meaning-kind');
    const meaningPhoneticEl = document.getElementById('meaning-phonetic');
    const meaningBodyEl = document.getElementById('meaning-body');
    const closeMeaningButton = document.getElementById('close-meaning-button');
    let openWordsKind = 'main';

    function wheelScale() { return (cfg.wheelSize || 100) / 100; }
    function letterFontSize() { return Math.round(48 * (cfg.letterFontSize || 100) / 100); }
    function boxSizeBase() { return Math.round(60 * (cfg.boxSize || 100) / 100); }
    function lineThick() { return cfg.lineThickness || 4; }

    let LETTERS = LEVELS[0].letters.slice();
    let ANSWERS = LEVELS[0].words.slice();

    const foundWords = new Set();
    const bonusWords = new Set();
    // word -> levelNumber, kept across levels for revision / highlighting.
    const learnedMain = new Map();
    const learnedBonus = new Map();
    const configuredStartingCoins = Number(cfg.startingCoins);
    const initialCoins = Number.isFinite(configuredStartingCoins) && configuredStartingCoins >= 0 ? configuredStartingCoins : 100;
    const bonusReward = Math.max(1, Number(cfg.bonusCoinReward) || 1);
    const configuredHintCost = Number(cfg.hintCost);
    const configuredRevealCost = Number(cfg.revealCost);
    const hintCost = Number.isFinite(configuredHintCost) ? Math.max(0, configuredHintCost) : 25;
    const revealCost = Number.isFinite(configuredRevealCost) ? Math.max(0, configuredRevealCost) : 75;
    hintCostLabel.textContent = String(hintCost);
    revealCostLabel.textContent = String(revealCost);
    const levelCompletionReward = 10;
    let coins = initialCoins;
    let masterVolume = Math.max(0, Math.min(100, Number.isFinite(Number(cfg.masterVolume)) ? Number(cfg.masterVolume) : 80)) / 100;
    let sfxVolume = Math.max(0, Math.min(100, Number.isFinite(Number(cfg.sfxVolume)) ? Number(cfg.sfxVolume) : 80)) / 100;
    let tutorialDismissed = false;
    let audioPreferenceSaveTimer = null;
    let fadeAlpha = 0, fadeDirection = 0;
    const letterVisualScales = [];
    let coinsEarnedThisLevel = 0;
    let toastTimer = null;
    let particles = [];
    let shuffleRotation = 0;
    let shuffleStart = 0;
    let shuffleTarget = 0;
    let shuffleElapsed = 0;
    let shuffleDuration = 0.55 / Math.max(0.25, Number(cfg.shuffleAnimationSpeed) || 1);
    let shuffleActive = false;
    let dragging = false;
    let selectedIndices = [];
    let pointerPos = null;
    let letterPositions = [];
    let levelComplete = false;
    let completionPending = false;
    let currentLevel = 1;
    let highestUnlockedLevel = 1;
    let wordRows = [];
    let layoutDirty = true;
    coinCountEl.textContent = String(coins);
    levelTitle.textContent = String(currentLevel);

    function serializeLearned(map) {
        return [...map.entries()]
            .sort((a, b) => a[0].localeCompare(b[0]))
            .slice(0, 800)
            .map(([word, level]) => ({ word, level: Number(level) || 1 }));
    }

    function hydrateLearned(map, raw) {
        map.clear();
        if (Array.isArray(raw)) {
            raw.forEach(item => {
                if (typeof item === 'string' && /^[A-Za-z]+$/.test(item)) {
                    map.set(item.toUpperCase(), 1);
                    return;
                }
                if (item && typeof item.word === 'string' && /^[A-Za-z]+$/.test(item.word)) {
                    const lvl = Number(item.level);
                    map.set(item.word.toUpperCase(), Number.isFinite(lvl) && lvl >= 1 ? Math.min(150, lvl) : 1);
                }
            });
            return;
        }
        if (raw && typeof raw === 'object') {
            Object.keys(raw).forEach(word => {
                if (/^[A-Za-z]+$/.test(word)) {
                    const lvl = Number(raw[word]);
                    map.set(word.toUpperCase(), Number.isFinite(lvl) && lvl >= 1 ? Math.min(150, lvl) : 1);
                }
            });
        }
    }

    async function saveProgress() {
        try {
            await lib.saveUserGameState({
                currentLevel,
                highestUnlockedLevel,
                coins,
                masterVolume,
                sfxVolume,
                learnedMain: serializeLearned(learnedMain),
                learnedBonus: serializeLearned(learnedBonus)
            });
            lib.log('Progress saved successfully');
        } catch (error) {
            lib.log(`Failed to save progress: ${error.message}`);
        }
    }

    async function loadProgress() {
        try {
            const response = await lib.getUserGameState();
            if (response && response.state) {
                const state = response.state;
                if (typeof state.currentLevel === 'number' && state.currentLevel >= 1 && state.currentLevel <= 150) {
                    currentLevel = state.currentLevel;
                }
                if (typeof state.highestUnlockedLevel === 'number' && state.highestUnlockedLevel >= 1 && state.highestUnlockedLevel <= 150) {
                    highestUnlockedLevel = state.highestUnlockedLevel;
                }
                if (typeof state.coins === 'number' && state.coins >= 0) {
                    coins = state.coins;
                    coinCountEl.textContent = String(coins);
                }
                if (typeof state.masterVolume === 'number' && state.masterVolume >= 0 && state.masterVolume <= 1) {
                    masterVolume = state.masterVolume;
                }
                if (typeof state.sfxVolume === 'number' && state.sfxVolume >= 0 && state.sfxVolume <= 1) {
                    sfxVolume = state.sfxVolume;
                }
                hydrateLearned(learnedMain, state.learnedMain);
                hydrateLearned(learnedBonus, state.learnedBonus);
                levelTitle.textContent = String(currentLevel);
                lib.log(`Progress loaded: Level ${currentLevel}, Coins ${coins}, Words ${learnedMain.size}/${learnedBonus.size}`);
            } else {
                lib.log('No saved progress found, starting fresh');
            }
        } catch (error) {
            lib.log(`Failed to load progress: ${error.message}`);
        }
    }

    async function resetProgress() {
        if (audioPreferenceSaveTimer) {
            clearTimeout(audioPreferenceSaveTimer);
            audioPreferenceSaveTimer = null;
        }
        tutorialDismissed = false;
        try {
            await lib.deleteUserGameState();
            lib.log('Progress deleted successfully');
        } catch (error) {
            lib.log(`Failed to delete progress: ${error.message}`);
        }

        currentLevel = 1;
        highestUnlockedLevel = 1;
        coins = initialCoins;
        learnedMain.clear();
        learnedBonus.clear();
        const configMasterVol = Number(cfg.masterVolume);
        const configSfxVol = Number(cfg.sfxVolume);
        masterVolume = Math.max(0, Math.min(100, Number.isFinite(configMasterVol) ? configMasterVol : 80)) / 100;
        sfxVolume = Math.max(0, Math.min(100, Number.isFinite(configSfxVol) ? configSfxVol : 80)) / 100;

        coinCountEl.textContent = String(coins);
        levelTitle.textContent = String(currentLevel);
        syncVolumeControls();
        resetLevelState();
        applyLevelDefinition(1);
        showTutorialForLevel();
        completionOverlay.classList.remove('show');
        mapOverlay.classList.remove('show');
        renderLevelMap();
        renderWordsCard();
        showToast('Progress reset!');
        await saveProgress();
        lib.log('Progress reset to defaults');
    }

    window.resetGameProgress = resetProgress;

    const worldImageCache = Object.create(null);
    const worldImageReady = Object.create(null);
    Object.values(WORLD_ASSETS).forEach(id => {
        const info = lib.getAsset(id);
        if (!info || !info.url) return;
        const img = new Image();
        img.onload = () => { worldImageReady[id] = true; };
        img.src = info.url;
        worldImageCache[id] = img;
    });

    function worldIndex(level) { return Math.min(14, Math.max(0, Math.floor((level - 1) / 10))); }
    function worldName(level) { return WORLD_NAMES[worldIndex(level)]; }
    function accentColor() {
        const world = worldName(currentLevel).toLowerCase();
        const custom = cfg.worldAccentColors && cfg.worldAccentColors[world];
        if (typeof custom === 'string') return custom;
        return typeof cfg.accentColor === 'string' && currentLevel <= 10 ? cfg.accentColor : WORLD_ACCENTS[worldIndex(currentLevel)];
    }
    function accentRgba(alpha) {
        const hex = accentColor().replace('#', '');
        const normalized = hex.length === 3 ? hex.split('').map(c => c + c).join('') : hex;
        const value = parseInt(normalized, 16);
        if (!Number.isFinite(value)) return `rgba(76,175,80,${alpha})`;
        return `rgba(${(value >> 16) & 255},${(value >> 8) & 255},${value & 255},${alpha})`;
    }

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    const audioCtx = AudioContextClass ? new AudioContextClass() : null;
    const soundBuffers = Object.create(null);

    function cacheAudioAsset(id) {
        const info = lib.getAsset(id);
        if (!audioCtx || !info || !info.url) return;
        fetch(info.url)
            .then(response => {
                if (!response.ok) throw new Error('Audio asset unavailable');
                return response.arrayBuffer();
            })
            .then(data => audioCtx.decodeAudioData(data))
            .then(buffer => { soundBuffers[id] = buffer; })
            .catch(() => {});
    }
    ['pop_sfx', 'invalid_sfx', 'bonus_sfx', 'complete_sfx', 'hint_sfx', 'connection_tone', 'shuffle_sfx'].forEach(cacheAudioAsset);

    function playAssetSound(id, fallback) {
        if (!audioCtx) return;
        if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
        const buffer = soundBuffers[id];
        if (buffer) {
            const source = audioCtx.createBufferSource();
            const gain = audioCtx.createGain();
            source.buffer = buffer;
            gain.gain.value = masterVolume * sfxVolume;
            source.connect(gain);
            gain.connect(audioCtx.destination);
            source.start(0);
        } else if (fallback) {
            fallback();
        }
    }

    function playPop(freq) {
        if (!audioCtx) return;
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = 'sine';
        o.frequency.value = freq || 520;
        g.gain.setValueAtTime(0.18 * masterVolume * sfxVolume, audioCtx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.18);
        o.connect(g);
        g.connect(audioCtx.destination);
        o.start();
        o.stop(audioCtx.currentTime + 0.2);
    }

    function playError() {
        if (!audioCtx) return;
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = 'square';
        o.frequency.value = 180;
        g.gain.setValueAtTime(0.12 * masterVolume * sfxVolume, audioCtx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.25);
        o.connect(g);
        g.connect(audioCtx.destination);
        o.start();
        o.stop(audioCtx.currentTime + 0.28);
    }

    function playLetterTick(idx) {
        if (!audioCtx) return;
        const buffer = soundBuffers.connection_tone;
        if (buffer) {
            const source = audioCtx.createBufferSource();
            const gain = audioCtx.createGain();
            source.buffer = buffer;
            source.playbackRate.value = 1 + Math.min(8, idx) * 0.09;
            gain.gain.value = masterVolume * sfxVolume;
            source.connect(gain);
            gain.connect(audioCtx.destination);
            source.start(0);
            return;
        }
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = 'sine';
        o.frequency.value = 340 + idx * 60;
        g.gain.setValueAtTime(0.10 * masterVolume * sfxVolume, audioCtx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.08);
        o.connect(g);
        g.connect(audioCtx.destination);
        o.start();
        o.stop(audioCtx.currentTime + 0.1);
    }

    function cellKey(x, y) { return `${x},${y}`; }

    function placementFits(word, orientation, x, y, grid) {
        let crossings = 0;
        for (let i = 0; i < word.length; i++) {
            const cx = x + (orientation === 'H' ? i : 0);
            const cy = y + (orientation === 'V' ? i : 0);
            const existing = grid.get(cellKey(cx, cy));
            if (existing && existing.char !== word[i]) return false;
            if (existing && existing.orientations && existing.orientations.includes(orientation)) return false;
            if (existing) crossings++;
            const beforeKey = cellKey(cx + (orientation === 'H' ? 0 : -1), cy + (orientation === 'H' ? -1 : 0));
            const afterKey = cellKey(cx + (orientation === 'H' ? 0 : 1), cy + (orientation === 'H' ? 1 : 0));
            if (i === 0 && grid.has(beforeKey) && !existing) return false;
            if (i === word.length - 1 && grid.has(afterKey) && !existing) return false;
            const sideA = cellKey(cx + (orientation === 'H' ? 0 : -1), cy + (orientation === 'H' ? -1 : 0));
            const sideB = cellKey(cx + (orientation === 'H' ? 0 : 1), cy + (orientation === 'H' ? 1 : 0));
            if (!existing && (grid.has(sideA) || grid.has(sideB))) return false;
        }
        if (grid.size && crossings === 0) return false;
        const startBefore = cellKey(x + (orientation === 'H' ? -1 : 0), y + (orientation === 'V' ? -1 : 0));
        const endAfter = cellKey(x + (orientation === 'H' ? word.length : 0), y + (orientation === 'V' ? word.length : 0));
        if (grid.has(startBefore) || grid.has(endAfter)) return false;
        return true;
    }

    function buildCrossword(words) {
        const ordered = [...new Set(words)].sort((a, b) => b.length - a.length || a.localeCompare(b));
        const grid = new Map();
        const placements = [];
        if (!ordered.length) return { grid, placements, words: [] };
        const first = ordered[0];
        const firstX = -Math.floor(first.length / 2);
        for (let i = 0; i < first.length; i++) {
            grid.set(cellKey(firstX + i, 0), { char: first[i], words: [first], orientations: ['H'] });
        }
        placements.push({ word: first, orientation: 'H', x: firstX, y: 0 });
        const included = [first];
        let nextOrientation = 'V';
        for (const word of ordered.slice(1)) {
            const directions = [nextOrientation, nextOrientation === 'H' ? 'V' : 'H'];
            let placed = false;
            for (const direction of directions) {
                const candidates = [];
                for (const p of placements) {
                    for (let wi = 0; wi < word.length; wi++) {
                        for (let pi = 0; pi < p.word.length; pi++) {
                            if (word[wi] !== p.word[pi]) continue;
                            const crossX = p.x + (p.orientation === 'H' ? pi : 0);
                            const crossY = p.y + (p.orientation === 'V' ? pi : 0);
                            const x = crossX - (direction === 'H' ? wi : 0);
                            const y = crossY - (direction === 'V' ? wi : 0);
                            if (placementFits(word, direction, x, y, grid)) candidates.push({ x, y, crossings: 1 });
                        }
                    }
                }
                candidates.sort((a, b) => Math.abs(a.x) + Math.abs(a.y) - Math.abs(b.x) - Math.abs(b.y) || a.y - b.y || a.x - b.x);
                if (candidates.length) {
                    const spot = candidates[0];
                    for (let i = 0; i < word.length; i++) {
                        const x = spot.x + (direction === 'H' ? i : 0);
                        const y = spot.y + (direction === 'V' ? i : 0);
                        const key = cellKey(x, y);
                        if (!grid.has(key)) grid.set(key, { char: word[i], words: [], orientations: [] });
                        grid.get(key).words.push(word);
                        grid.get(key).orientations.push(direction);
                    }
                    placements.push({ word, orientation: direction, x: spot.x, y: spot.y });
                    included.push(word);
                    nextOrientation = direction === 'H' ? 'V' : 'H';
                    placed = true;
                    break;
                }
            }
            if (!placed) continue;
        }
        return { grid, placements, words: included };
    }

    function buildWordRows() {
        const layout = buildCrossword(ANSWERS);
        const placementByWord = new Map(layout.placements.map(p => [p.word, p]));
        wordRows = layout.words.slice().sort((a, b) => a.length - b.length || a.localeCompare(b)).map(word => {
            const placement = placementByWord.get(word);
            return {
                word,
                filled: false,
                flashT: 0,
                orientation: placement.orientation,
                letters: word.split('').map((ch, index) => ({
                    char: ch,
                    index,
                    filled: false,
                    animT: 0,
                    animating: false,
                    cellX: placement.x + (placement.orientation === 'H' ? index : 0),
                    cellY: placement.y + (placement.orientation === 'V' ? index : 0)
                }))
            };
        });
        const cellMap = new Map();
        wordRows.forEach(row => row.letters.forEach(letter => {
            const key = cellKey(letter.cellX, letter.cellY);
            if (!cellMap.has(key)) cellMap.set(key, []);
            cellMap.get(key).push(letter);
        }));
        wordRows.forEach(row => row.letters.forEach(letter => {
            letter.sharedGroup = cellMap.get(cellKey(letter.cellX, letter.cellY));
            letter.shared = letter.sharedGroup.length > 1;
        }));
        layoutDirty = true;
    }

    function validateLevelLibrary() {
        for (let i = 0; i < LEVELS.length; i++) {
            const level = LEVELS[i];
            if (!level || !Array.isArray(level.letters) || !Array.isArray(level.words) || !level.words.length) {
                throw new Error(`Invalid level data at ${i + 1}`);
            }
            for (const word of level.words) {
                if (!canSpellWithWheel(word, level.letters)) {
                    throw new Error(`Level ${i + 1} word ${word} cannot be made from its wheel`);
                }
            }
            const layout = buildCrossword(level.words);
            if (!layout.words.length || !layout.grid.size) {
                throw new Error(`Empty crossword at level ${i + 1}`);
            }
            for (const [key, cell] of layout.grid) {
                if (!/^[A-Z]$/.test(cell.char)) throw new Error(`Invalid crossword cell ${key} in level ${i + 1}`);
            }
            for (const placement of layout.placements) {
                for (let n = 0; n < placement.word.length; n++) {
                    const key = cellKey(
                        placement.x + (placement.orientation === 'H' ? n : 0),
                        placement.y + (placement.orientation === 'V' ? n : 0)
                    );
                    if (!layout.grid.has(key) || layout.grid.get(key).char !== placement.word[n]) {
                        throw new Error(`Broken crossword placement at level ${i + 1}: ${placement.word}`);
                    }
                }
            }
        }
    }

    validateLevelLibrary();

    function applyLevelDefinition(level) {
        const dataLevel = LEVELS[Math.max(0, Math.min(149, level - 1))];
        LETTERS = dataLevel.letters.slice();
        ANSWERS = dataLevel.words.slice().sort((a, b) => a.length - b.length || a.localeCompare(b));
        buildWordRows();
        computeBoxLayout();
        computeLetterPositions();
        letterVisualScales.length = 0;
        levelTitle.textContent = String(level);
        levelTitle.title = `Level ${level} · ${worldName(level)}`;
        completionHeading.style.color = accentColor();
        nextLevelButton.style.background = accentColor();
    }

    const WHEEL_CX = 360;
    const WHEEL_CY = 1160;
    function wheelRadius() { return 160 * wheelScale(); }
    function letterRadius() { return 42 * wheelScale(); }

    function computeLetterPositions() {
        const r = wheelRadius();
        letterPositions = LETTERS.map((_, i) => {
            const angle = -Math.PI / 2 + shuffleRotation + (2 * Math.PI * i) / LETTERS.length;
            return { x: WHEEL_CX + r * Math.cos(angle), y: WHEEL_CY + r * Math.sin(angle) };
        });
    }

    function computeBoxLayout() {
        if (!wordRows.length) return;
        const cells = wordRows.flatMap(row => row.letters);
        const minX = Math.min(...cells.map(l => l.cellX));
        const maxX = Math.max(...cells.map(l => l.cellX));
        const minY = Math.min(...cells.map(l => l.cellY));
        const maxY = Math.max(...cells.map(l => l.cellY));
        const cols = maxX - minX + 1;
        const rows = maxY - minY + 1;
        const gap = Math.max(3, Math.min(7, Math.round(boxSizeBase() * .08)));
        const boardTop = 220;
        const boardHeight = 480;
        const maxTileWidth = (660 - gap * (cols - 1)) / cols;
        const maxTileHeight = (boardHeight - gap * (rows - 1)) / rows;
        const bsz = Math.max(10, Math.min(boxSizeBase(), maxTileWidth, maxTileHeight));
        const gridW = cols * bsz + (cols - 1) * gap;
        const gridH = rows * bsz + (rows - 1) * gap;
        const left = (720 - gridW) / 2;
        const top = boardTop + (boardHeight - gridH) / 2;
        for (const row of wordRows) {
            for (const l of row.letters) {
                l.x = left + (l.cellX - minX) * (bsz + gap);
                l.y = top + (l.cellY - minY) * (bsz + gap);
                l.w = bsz;
                l.h = bsz;
            }
        }
        layoutDirty = false;
    }

    buildWordRows();
    computeLetterPositions();
    computeBoxLayout();

    function hitLetter(px, py) {
        const r = letterRadius() + 12;
        for (let i = 0; i < letterPositions.length; i++) {
            const lp = letterPositions[i];
            const dx = px - lp.x;
            const dy = py - lp.y;
            if (dx * dx + dy * dy < r * r) return i;
        }
        return -1;
    }

    function currentWord() { return selectedIndices.map(i => LETTERS[i]).join(''); }

    function getPos(e) {
        const rect = canvas.getBoundingClientRect();
        const sx = 720 / rect.width;
        const sy = 1560 / rect.height;
        if (e.touches && e.touches[0]) {
            return { x: (e.touches[0].clientX - rect.left) * sx, y: (e.touches[0].clientY - rect.top) * sy };
        }
        return { x: (e.clientX - rect.left) * sx, y: (e.clientY - rect.top) * sy };
    }

    function onDown(e) {
        if (
            levelComplete || completionPending || shuffleActive ||
            mapOverlay.classList.contains('show') || settingsOverlay.classList.contains('show') ||
            (meaningOverlay && meaningOverlay.classList.contains('show')) ||
            (wordsPanelOverlay && wordsPanelOverlay.classList.contains('show'))
        ) return;
        if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
        e.preventDefault();
        const p = getPos(e);
        const idx = hitLetter(p.x, p.y);
        if (idx >= 0) {
            dismissTutorial();
            dragging = true;
            selectedIndices = [idx];
            pointerPos = p;
            playLetterTick(0);
            updatePreview();
        }
    }

    function onMove(e) {
        if (!dragging) return;
        e.preventDefault();
        const p = getPos(e);
        pointerPos = p;
        const idx = hitLetter(p.x, p.y);
        if (idx >= 0) {
            if (selectedIndices.length >= 2 && idx === selectedIndices[selectedIndices.length - 2]) {
                selectedIndices.pop();
                playLetterTick(selectedIndices.length);
                updatePreview();
            } else if (!selectedIndices.includes(idx)) {
                selectedIndices.push(idx);
                playLetterTick(selectedIndices.length);
                updatePreview();
            }
        }
    }

    function onUp(e) {
        if (!dragging) return;
        e.preventDefault();
        dragging = false;
        pointerPos = null;
        submitWord();
    }

    canvas.addEventListener('mousedown', onDown);
    canvas.addEventListener('mousemove', onMove);
    canvas.addEventListener('mouseup', onUp);
    canvas.addEventListener('mouseleave', onUp);
    canvas.addEventListener('touchstart', onDown, { passive: false });
    canvas.addEventListener('touchmove', onMove, { passive: false });
    canvas.addEventListener('touchend', onUp, { passive: false });
    canvas.addEventListener('touchcancel', onUp, { passive: false });

    function showToast(message) {
        feedbackToast.textContent = message;
        feedbackToast.classList.add('show');
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => feedbackToast.classList.remove('show'), 1350);
    }

    function chipHtml(word, kind, level) {
        const isCurrent = Number(level) === currentLevel;
        const cls = [
            'bonus-chip',
            kind === 'main' ? 'main' : '',
            isCurrent ? 'current-level' : ''
        ].filter(Boolean).join(' ');
        return `<button type="button" class="${cls}" data-word="${word}" data-kind="${kind}" data-level="${level}">${word}</button>`;
    }

    async function speakWord(word, audioUrl) {
        if (!window.LetterLinkDictionary || typeof window.LetterLinkDictionary.speak !== 'function') return;
        const ok = await window.LetterLinkDictionary.speak(word, audioUrl || '');
        if (!ok) showToast('Pronunciation unavailable');
    }

    function renderWordsCard() {
        if (mainCountEl) mainCountEl.textContent = String(learnedMain.size);
        if (bonusCountEl) bonusCountEl.textContent = String(learnedBonus.size);
        if (wordsPanelOverlay && wordsPanelOverlay.classList.contains('show')) {
            fillWordsPanel(openWordsKind);
        }
    }

    function fillWordsPanel(kind) {
        openWordsKind = kind;
        const isMain = kind === 'main';
        const map = isMain ? learnedMain : learnedBonus;
        if (wordsPanelTitle) {
            wordsPanelTitle.textContent = isMain ? 'Main words' : 'Bonus words';
        }
        if (!wordsPanelList) return;
        if (!map.size) {
            wordsPanelList.innerHTML = isMain
                ? '<span class="bonus-empty">Solve board words to learn them here. They stay for revision after levels.</span>'
                : '<span class="bonus-empty">Find extra words for coins. They stay here for meaning revision.</span>';
            return;
        }

        const byLevel = new Map();
        map.forEach((level, word) => {
            const lvl = Number(level) || 1;
            if (!byLevel.has(lvl)) byLevel.set(lvl, []);
            byLevel.get(lvl).push(word);
        });
        const levels = [...byLevel.keys()].sort((a, b) => b - a);
        wordsPanelList.innerHTML = levels.map(level => {
            const words = byLevel.get(level).sort();
            const isCurrent = level === currentLevel;
            return `
                <section class="words-level-group${isCurrent ? ' is-current' : ''}">
                    <div class="words-level-label">
                        <span>Level ${level}</span>
                        ${isCurrent ? '<em>This level</em>' : ''}
                        <b>${words.length}</b>
                    </div>
                    <div class="words-level-chips">
                        ${words.map(w => chipHtml(w, kind, level)).join('')}
                    </div>
                </section>
            `;
        }).join('');
    }

    function openWordsPanel(kind) {
        if (!wordsPanelOverlay) return;
        fillWordsPanel(kind);
        wordsPanelOverlay.classList.add('show');
        wordsPanelOverlay.setAttribute('aria-hidden', 'false');
    }

    function closeWordsPanelView() {
        if (!wordsPanelOverlay) return;
        wordsPanelOverlay.classList.remove('show');
        wordsPanelOverlay.setAttribute('aria-hidden', 'true');
    }

    function escapeHtml(value) {
        return String(value || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    let meaningAudioUrl = '';

    async function openMeaning(word, kind) {
        if (!meaningOverlay || !window.LetterLinkDictionary) return;
        const label = kind === 'main' ? 'Main word' : 'Bonus word';
        meaningWordEl.textContent = word;
        meaningKindEl.textContent = label;
        meaningPhoneticEl.textContent = '';
        meaningAudioUrl = '';
        meaningBodyEl.innerHTML = '<p class="bonus-empty">Loading…</p>';
        meaningOverlay.classList.add('show');
        meaningOverlay.setAttribute('aria-hidden', 'false');

        const result = await window.LetterLinkDictionary.lookup(word);
        if (meaningWordEl.textContent !== word) return;
        meaningPhoneticEl.textContent = result.phonetic || '';
        meaningAudioUrl = result.audio || '';
        if (result.error && (!result.meanings || !result.meanings.length)) {
            const banglaOnly = result.bangla
                ? `<div class="meaning-bangla"><span class="lang-tag">বাংলা অর্থ</span><p class="bn-word">${escapeHtml(result.bangla)}</p></div>`
                : '';
            meaningBodyEl.innerHTML = `${banglaOnly}<p class="bonus-empty">${escapeHtml(result.error)}</p>`;
            return;
        }
        const banglaBlock = result.bangla
            ? `<div class="meaning-bangla"><span class="lang-tag">বাংলা অর্থ</span><p class="bn-word">${escapeHtml(result.bangla)}</p></div>`
            : `<div class="meaning-bangla soft"><span class="lang-tag">বাংলা অর্থ</span><p class="bn-word muted">এখন পাওয়া যায়নি — পরে আবার খুলুন</p></div>`;
        meaningBodyEl.innerHTML = banglaBlock + (result.meanings.map(item => `
            <article class="meaning-entry">
                <p class="part">${escapeHtml(item.part)}</p>
                <p class="def">${escapeHtml(item.definition)}</p>
                ${item.example ? `<p class="ex">“${escapeHtml(item.example)}”</p>` : ''}
            </article>
        `).join('') || '<p class="bonus-empty">No definition found for this word.</p>');
    }

    function closeMeaning() {
        if (!meaningOverlay) return;
        meaningOverlay.classList.remove('show');
        meaningOverlay.setAttribute('aria-hidden', 'true');
    }

    if (mainWordsCard) mainWordsCard.addEventListener('click', () => openWordsPanel('main'));
    if (bonusWordsCard) bonusWordsCard.addEventListener('click', () => openWordsPanel('bonus'));
    if (closeWordsPanel) closeWordsPanel.addEventListener('click', closeWordsPanelView);
    if (wordsPanelOverlay) {
        wordsPanelOverlay.addEventListener('click', e => {
            if (e.target === wordsPanelOverlay) closeWordsPanelView();
            const chip = e.target.closest('.bonus-chip');
            if (chip) openMeaning(chip.dataset.word, chip.dataset.kind || openWordsKind);
        });
    }
    const speakWordButton = document.getElementById('speak-word-button');
    if (speakWordButton) {
        speakWordButton.addEventListener('click', async (e) => {
            e.preventDefault();
            e.stopPropagation();
            const word = meaningWordEl ? meaningWordEl.textContent : '';
            speakWordButton.classList.add('is-playing');
            try {
                await speakWord(word, meaningAudioUrl);
            } finally {
                window.setTimeout(() => speakWordButton.classList.remove('is-playing'), 500);
            }
        });
    }
    if (closeMeaningButton) closeMeaningButton.addEventListener('click', closeMeaning);
    if (meaningOverlay) {
        meaningOverlay.addEventListener('click', e => {
            if (e.target === meaningOverlay) closeMeaning();
        });
    }

    function bindSideDock(dockId, toggleId, openLabel, closeLabel) {
        const dock = document.getElementById(dockId);
        const toggle = document.getElementById(toggleId);
        if (!dock || !toggle) return;
        const sync = () => {
            const open = dock.classList.contains('is-open');
            toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
            toggle.setAttribute('aria-label', open ? closeLabel : openLabel);
        };
        toggle.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const open = dock.classList.toggle('is-open');
            dock.classList.toggle('is-closed', !open);
            sync();
        });
        sync();
    }
    bindSideDock('left-dock', 'left-dock-toggle', 'Show tools', 'Hide tools');
    bindSideDock('right-dock', 'right-dock-toggle', 'Show words', 'Hide words');

    function updateCoins() {
        coinCountEl.textContent = String(coins);
        saveProgress();
    }

    function spendCoins(cost) {
        if (coins < cost) {
            showToast(`Need ${cost - coins} more coins`);
            return false;
        }
        coins -= cost;
        updateCoins();
        return true;
    }

    function playHintSound() { playAssetSound('hint_sfx', () => playPop(660)); }

    function dismissTutorial() {
        if (!tutorialDismissed) {
            tutorialDismissed = true;
            tutorialOverlay.classList.remove('show');
            tutorialOverlay.classList.add('dismissed');
        }
    }

    function showTutorialForLevel() {
        const enabled = cfg.enableTutorial !== false;
        tutorialOverlay.classList.toggle('show', enabled && currentLevel === 1 && !tutorialDismissed);
        if (enabled && currentLevel === 1 && !tutorialDismissed) tutorialOverlay.classList.remove('dismissed');
    }

    function beginScreenTransition() {
        fadeAlpha = 0;
        fadeDirection = 1;
    }

    function maybeFinishLevel() {
        if (!wordRows.every(r => r.filled) || completionPending || levelComplete) return;
        completionPending = true;
        setTimeout(async () => {
            levelComplete = true;
            completionPending = false;
            coins += levelCompletionReward;
            coinsEarnedThisLevel += levelCompletionReward;
            if (currentLevel < 150) highestUnlockedLevel = Math.max(highestUnlockedLevel, currentLevel + 1);
            updateCoins();
            renderLevelMap();
            completionHeading.textContent = Math.random() < .5 ? 'Great!' : 'Amazing!';
            completionCoins.textContent = `You earned ${coinsEarnedThisLevel} coins this level!`;
            const foundBonusList = [...bonusWords].sort();
            completionBonusWords.textContent = foundBonusList.length
                ? `Bonus words found: ${foundBonusList.join(' · ')}`
                : 'No bonus words this time — keep exploring!';
            nextLevelButton.textContent = currentLevel >= 150 ? 'World Map' : 'Next Level';
            completionOverlay.classList.add('show');
            spawnConfetti();
            playAssetSound('complete_sfx', () => playPop(880));
            await saveProgress();
        }, 600);
    }

    function refreshCrosswordRows() {
        let learned = false;
        for (const candidate of wordRows) {
            if (candidate.letters.every(letter => letter.filled)) {
                if (!candidate.filled) learned = true;
                candidate.filled = true;
                foundWords.add(candidate.word);
                if (!learnedMain.has(candidate.word)) {
                    learnedMain.set(candidate.word, currentLevel);
                }
            }
        }
        if (learned) {
            renderWordsCard();
            saveProgress();
        }
    }

    function fillCrosswordCell(letter, staggerIndex = 0) {
        const linked = letter.sharedGroup || [letter];
        let changed = false;
        for (const cell of linked) {
            if (cell.filled) continue;
            cell.filled = true;
            cell.animating = true;
            cell.animT = -staggerIndex * .08;
            cell.fly = { x: 360, y: 920, t: 0 };
            changed = true;
        }
        return changed;
    }

    function fillAnswerRow(row) {
        if (!row || row.filled) return false;
        row.letters.forEach((letter, i) => {
            fillCrosswordCell(letter, i);
            setTimeout(() => playAssetSound('pop_sfx', () => playPop(520 + i * 35)), i * 70);
        });
        refreshCrosswordRows();
        maybeFinishLevel();
        return true;
    }

    function revealOneLetter() {
        if (levelComplete || completionPending || mapOverlay.classList.contains('show') || settingsOverlay.classList.contains('show')) return;
        const empty = [];
        wordRows.forEach(row => {
            if (!row.filled) {
                row.letters.forEach((letter, index) => {
                    if (!letter.filled) empty.push({ row, letter, index });
                });
            }
        });
        if (!empty.length) {
            showToast('No empty letters left');
            return;
        }
        if (!spendCoins(hintCost)) return;
        const target = empty[Math.floor(Math.random() * empty.length)];
        fillCrosswordCell(target.letter);
        refreshCrosswordRows();
        playHintSound();
        showToast('A letter revealed!');
        maybeFinishLevel();
    }

    function revealOneWord() {
        if (levelComplete || completionPending || mapOverlay.classList.contains('show') || settingsOverlay.classList.contains('show')) return;
        const emptyRows = wordRows.filter(row => !row.filled);
        if (!emptyRows.length) {
            showToast('No words left to reveal');
            return;
        }
        if (!spendCoins(revealCost)) return;
        const row = emptyRows[Math.floor(Math.random() * emptyRows.length)];
        fillAnswerRow(row);
        showToast(`Revealed: ${row.word}`);
        spawnSparkles(360, row.letters[0].y + 24);
    }

    hintButton.addEventListener('click', revealOneLetter);
    revealButton.addEventListener('click', revealOneWord);

    function renderLevelMap() {
        worldList.innerHTML = '';
        WORLD_NAMES.forEach((name, wi) => {
            const first = wi * 10 + 1;
            const last = first + 9;
            const card = document.createElement('section');
            card.className = 'world-card';
            card.style.background = `linear-gradient(135deg,${WORLD_FALLBACKS[wi][0]},${WORLD_FALLBACKS[wi][2]})`;
            card.style.boxShadow = '0 7px 20px rgba(24,45,30,.14)';
            const heading = document.createElement('div');
            heading.className = 'world-heading';
            const title = document.createElement('span');
            title.textContent = name;
            const progress = document.createElement('span');
            progress.className = 'world-progress';
            const completedCount = currentLevel === 150 && levelComplete && wi === 14
                ? 10
                : Math.max(0, Math.min(10, highestUnlockedLevel - first));
            progress.textContent = `${completedCount}/10`;
            heading.append(title, progress);
            card.appendChild(heading);
            const grid = document.createElement('div');
            grid.className = 'level-grid';
            for (let level = first; level <= last; level++) {
                const button = document.createElement('button');
                button.type = 'button';
                const unlocked = level <= highestUnlockedLevel;
                button.className = `level-choice ${unlocked ? 'unlocked' : 'locked'}${level < highestUnlockedLevel || (level === 150 && levelComplete) ? ' completed' : ''}${level === currentLevel ? ' current' : ''}`;
                button.textContent = unlocked ? String(level) : '🔒';
                button.disabled = !unlocked;
                if (unlocked) button.addEventListener('click', () => selectLevel(level));
                grid.appendChild(button);
            }
            card.appendChild(grid);
            worldList.appendChild(card);
        });
    }

    function resetLevelState() {
        // Clear only this-level play state. Keep learnedMain/learnedBonus for revision.
        foundWords.clear();
        bonusWords.clear();
        renderWordsCard();
        coinsEarnedThisLevel = 0;
        levelComplete = false;
        completionPending = false;
        particles = [];
        selectedIndices = [];
        dragging = false;
        pointerPos = null;
        preview.textContent = '';
        completionOverlay.classList.remove('show');
        feedbackToast.classList.remove('show');
    }

    async function selectLevel(level) {
        if (level < 1 || level > highestUnlockedLevel || level > 150) return;
        beginScreenTransition();
        currentLevel = level;
        tutorialDismissed = level !== 1;
        resetLevelState();
        applyLevelDefinition(level);
        showTutorialForLevel();
        mapOverlay.classList.remove('show');
        await saveProgress();
    }

    mapButton.addEventListener('click', () => {
        renderLevelMap();
        mapOverlay.classList.add('show');
    });
    closeMapButton.addEventListener('click', () => mapOverlay.classList.remove('show'));
    mapOverlay.addEventListener('click', e => {
        if (e.target === mapOverlay) mapOverlay.classList.remove('show');
    });

    function shuffleLetters() {
        if (
            levelComplete || completionPending || dragging || shuffleActive ||
            mapOverlay.classList.contains('show') || settingsOverlay.classList.contains('show') ||
            (meaningOverlay && meaningOverlay.classList.contains('show')) ||
            (wordsPanelOverlay && wordsPanelOverlay.classList.contains('show'))
        ) return;
        shuffleStart = shuffleRotation;
        const steps = 1 + Math.floor(Math.random() * (LETTERS.length - 1));
        shuffleTarget = shuffleStart + steps * Math.PI * 2 / LETTERS.length;
        shuffleElapsed = 0;
        shuffleDuration = 0.55 / Math.max(0.25, Number(cfg.shuffleAnimationSpeed) || 1);
        shuffleActive = true;
        playAssetSound('shuffle_sfx', () => playPop(440));
        shuffleButton.animate(
            [
                { transform: 'rotate(0deg) scale(1)' },
                { transform: 'rotate(180deg) scale(1.08)' },
                { transform: 'rotate(360deg) scale(1)' }
            ],
            { duration: Math.max(220, shuffleDuration * 1000), easing: 'ease-out' }
        );
    }
    shuffleButton.addEventListener('click', shuffleLetters);

    async function resetForNextLevel() {
        if (currentLevel >= 150) {
            completionOverlay.classList.remove('show');
            renderLevelMap();
            mapOverlay.classList.add('show');
            return;
        }
        beginScreenTransition();
        currentLevel = Math.min(150, currentLevel + 1);
        highestUnlockedLevel = Math.max(highestUnlockedLevel, currentLevel);
        tutorialDismissed = currentLevel !== 1;
        resetLevelState();
        applyLevelDefinition(currentLevel);
        showTutorialForLevel();
        await saveProgress();
    }
    nextLevelButton.addEventListener('click', resetForNextLevel);

    function syncVolumeControls() {
        masterVolumeSlider.value = String(Math.round(masterVolume * 100));
        sfxVolumeSlider.value = String(Math.round(sfxVolume * 100));
        masterVolumeValue.textContent = `${masterVolumeSlider.value}%`;
        sfxVolumeValue.textContent = `${sfxVolumeSlider.value}%`;
    }

    settingsButton.addEventListener('click', () => {
        resetConfirmation.classList.remove('show');
        syncVolumeControls();
        settingsOverlay.classList.add('show');
    });
    closeSettingsButton.addEventListener('click', () => settingsOverlay.classList.remove('show'));
    settingsOverlay.addEventListener('click', e => {
        if (e.target === settingsOverlay) settingsOverlay.classList.remove('show');
    });

    function scheduleAudioPreferenceSave() {
        if (audioPreferenceSaveTimer) clearTimeout(audioPreferenceSaveTimer);
        audioPreferenceSaveTimer = setTimeout(() => {
            audioPreferenceSaveTimer = null;
            saveProgress();
        }, 350);
    }

    masterVolumeSlider.addEventListener('input', () => {
        masterVolume = Number(masterVolumeSlider.value) / 100;
        masterVolumeValue.textContent = `${masterVolumeSlider.value}%`;
        scheduleAudioPreferenceSave();
    });
    sfxVolumeSlider.addEventListener('input', () => {
        sfxVolume = Number(sfxVolumeSlider.value) / 100;
        sfxVolumeValue.textContent = `${sfxVolumeSlider.value}%`;
        scheduleAudioPreferenceSave();
    });
    resetProgressButton.addEventListener('click', () => resetConfirmation.classList.add('show'));
    cancelResetButton.addEventListener('click', () => resetConfirmation.classList.remove('show'));
    confirmResetButton.addEventListener('click', async () => {
        if (typeof window.resetGameProgress === 'function') await window.resetGameProgress();
        settingsOverlay.classList.remove('show');
        resetConfirmation.classList.remove('show');
        beginScreenTransition();
    });

    function updatePreview() {
        preview.textContent = currentWord();
    }

    function submitWord() {
        const word = currentWord();
        selectedIndices = [];
        if (word.length < 2) {
            preview.textContent = '';
            return;
        }

        const row = wordRows.find(r => r.word === word && !r.filled);
        if (row) {
            fillAnswerRow(row);
            preview.textContent = '';
        } else if (foundWords.has(word)) {
            const existingRow = wordRows.find(r => r.word === word);
            if (existingRow) existingRow.flashT = 0.4;
            fadePreview();
        } else if (BONUS_DICTIONARY.has(word)) {
            if (bonusWords.has(word)) {
                showToast('Bonus word already found!');
            } else {
                bonusWords.add(word);
                if (!learnedBonus.has(word)) {
                    learnedBonus.set(word, currentLevel);
                }
                coins += bonusReward;
                coinsEarnedThisLevel += bonusReward;
                updateCoins();
                renderWordsCard();
                showToast(`+${bonusReward} coin${bonusReward === 1 ? '' : 's'}!  ${word}`);
                spawnSparkles(360, 830);
                playAssetSound('bonus_sfx', () => playPop(760));
            }
            preview.textContent = '';
        } else {
            shakePreview();
            playAssetSound('invalid_sfx', playError);
        }
    }

    function shakePreview() {
        preview.classList.remove('shake');
        void preview.offsetWidth;
        preview.classList.add('shake');
        setTimeout(() => {
            preview.textContent = '';
            preview.classList.remove('shake');
        }, 500);
    }

    function fadePreview() {
        preview.style.opacity = '0.5';
        setTimeout(() => {
            preview.textContent = '';
            preview.style.opacity = '1';
        }, 300);
    }

    function spawnSparkles(x, y) {
        const colors = ['#FFF176', '#FFFFFF', '#FFD54F', '#A5D6A7'];
        for (let i = 0; i < 24; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 70 + Math.random() * 180;
            particles.push({
                kind: 'sparkle',
                x, y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life: .45 + Math.random() * .4,
                maxLife: .85,
                size: 4 + Math.random() * 8,
                color: colors[i % colors.length]
            });
        }
    }

    function spawnConfetti() {
        const colors = ['#FF6F61', '#FFD54F', '#66BB6A', '#42A5F5', '#AB47BC', '#FFFFFF'];
        const count = lowPowerDevice ? 70 : 140;
        for (let i = 0; i < count; i++) {
            const life = 2.3 + Math.random() * 1.5;
            particles.push({
                kind: 'confetti',
                x: 45 + Math.random() * 630,
                y: -20 - Math.random() * 500,
                vx: (Math.random() - .5) * 190,
                vy: 90 + Math.random() * 300,
                life,
                maxLife: life,
                size: 6 + Math.random() * 12,
                color: colors[i % colors.length],
                spin: Math.random() * Math.PI * 2,
                phase: Math.random() * Math.PI * 2,
                flutter: 24 + Math.random() * 60
            });
        }
    }

    function drawParticles(dt) {
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.life -= dt;
            if (p.life <= 0) {
                particles.splice(i, 1);
                continue;
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.kind === 'confetti') {
                p.vy += 180 * dt;
                p.phase += dt * 6;
                p.x += Math.sin(p.phase) * p.flutter * dt;
                p.spin += dt * 8;
            } else {
                p.vy += 70 * dt;
            }
            const alpha = Math.min(1, p.life / Math.min(.25, p.maxLife));
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.translate(p.x, p.y);
            ctx.rotate(p.spin || 0);
            ctx.fillStyle = p.color;
            if (p.kind === 'confetti') {
                ctx.fillRect(-p.size * .34, -p.size * .58, p.size * .68, p.size * 1.16);
            } else {
                ctx.beginPath();
                ctx.moveTo(0, -p.size);
                ctx.lineTo(p.size * .27, -p.size * .27);
                ctx.lineTo(p.size, 0);
                ctx.lineTo(p.size * .27, p.size * .27);
                ctx.lineTo(0, p.size);
                ctx.lineTo(-p.size * .27, p.size * .27);
                ctx.lineTo(-p.size, 0);
                ctx.lineTo(-p.size * .27, -p.size * .27);
                ctx.closePath();
                ctx.fill();
            }
            ctx.restore();
        }
    }

    const LEVEL_BACKGROUND_ASSETS = [
        'forest_background','beach_background','desert_background','snow_background','city_background',
        'space_background','meadow_background','garden_background','mountain_background','lake_background',
        'jungle_background','cave_background','volcano_background','ocean_background','arctic_background',
        'canyon_background'
    ];

    function levelBackgroundStyle(level) {
        const n = Math.max(1, Math.min(150, level)) - 1;
        return {
            assetId: LEVEL_BACKGROUND_ASSETS[n % LEVEL_BACKGROUND_ASSETS.length],
            hue: (n * 37) % 360,
            tint: (n * 53 + 18) % 360
        };
    }

    function drawBackground() {
        const wi = worldIndex(currentLevel);
        const colors = WORLD_FALLBACKS[wi];
        const style = levelBackgroundStyle(currentLevel);
        const gradient = ctx.createLinearGradient(0, 0, 0, 1560);
        gradient.addColorStop(0, colors[0]);
        gradient.addColorStop(.55, colors[1]);
        gradient.addColorStop(1, colors[2]);
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 720, 1560);
        const img = worldImageCache[style.assetId];
        if (img && worldImageReady[style.assetId]) {
            const brightness = Math.max(60, Math.min(130, Number(cfg.backgroundBrightness) || 100)) / 100;
            ctx.save();
            ctx.filter = `hue-rotate(${style.hue}deg) saturate(1.12) brightness(${brightness})`;
            ctx.drawImage(img, 0, 0, 720, 1560);
            ctx.filter = 'none';
            ctx.fillStyle = `hsla(${style.tint}, 62%, 82%, .10)`;
            ctx.fillRect(0, 0, 720, 1560);
            ctx.fillStyle = wi === 5 ? 'rgba(20,20,50,.10)' : 'rgba(246,255,237,.10)';
            ctx.fillRect(0, 0, 720, 1560);
            ctx.restore();
        }
    }

    function drawWordGrid(dt) {
        for (const row of wordRows) {
            if (row.flashT > 0) row.flashT = Math.max(0, row.flashT - dt);
            for (const l of row.letters) {
                if (l.animating) {
                    l.animT += dt * 3;
                    if (l.animT >= 1) {
                        l.animT = 1;
                        l.animating = false;
                    }
                }
                if (l.fly) l.fly.t = Math.min(1, l.fly.t + dt * 2.8);

                ctx.save();
                const targetCx = l.x + l.w / 2;
                const targetCy = l.y + l.h / 2;
                const flyT = l.fly ? l.fly.t : 1;
                const flyEase = 1 - Math.pow(1 - flyT, 3);
                const cx = l.fly ? l.fly.x + (targetCx - l.fly.x) * flyEase : targetCx;
                const cy = l.fly ? l.fly.y + (targetCy - l.fly.y) * flyEase : targetCy;
                if (l.fly && flyT >= 1) l.fly = null;
                let scale = 1;
                if (l.filled && l.animT >= 0 && l.animT < 1) {
                    const t = l.animT;
                    scale = t < 0.5
                        ? 1 + 0.3 * Math.sin(t * Math.PI / 0.5)
                        : 1 + 0.08 * Math.sin((t - 0.5) * Math.PI / 0.5);
                }
                if (l.animT < 0) scale = 1;

                ctx.translate(cx, cy);
                ctx.scale(scale, scale);
                const flash = row.flashT > 0 ? 0.4 * (row.flashT / 0.4) : 0;
                const flyScale = l.fly ? .72 + .28 * flyEase : 1;
                ctx.scale(flyScale, flyScale);
                const r = Math.min(12, l.w * 0.22);
                ctx.beginPath();
                if (typeof ctx.roundRect === 'function') {
                    ctx.roundRect(-l.w / 2, -l.h / 2, l.w, l.h, r);
                } else {
                    const x = -l.w / 2;
                    const y = -l.h / 2;
                    ctx.moveTo(x + r, y);
                    ctx.arcTo(x + l.w, y, x + l.w, y + l.h, r);
                    ctx.arcTo(x + l.w, y + l.h, x, y + l.h, r);
                    ctx.arcTo(x, y + l.h, x, y, r);
                    ctx.arcTo(x, y, x + l.w, y, r);
                    ctx.closePath();
                }

                ctx.shadowColor = 'rgba(30,65,34,0.18)';
                ctx.shadowBlur = 10;
                ctx.shadowOffsetY = 4;
                if (l.filled && l.animT >= 0) {
                    ctx.fillStyle = accentColor();
                    ctx.fill();
                    if (flash > 0) {
                        ctx.fillStyle = `rgba(255,255,255,${flash * 0.55})`;
                        ctx.fill();
                    }
                    ctx.shadowColor = 'transparent';
                    ctx.strokeStyle = accentColor();
                    ctx.lineWidth = 2;
                    ctx.stroke();
                    ctx.fillStyle = '#fff';
                    ctx.font = `700 ${Math.max(13, Math.round(l.w * 0.55))}px 'Fredoka', sans-serif`;
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(l.char, 0, 2);
                } else {
                    ctx.fillStyle = 'rgba(255,255,255,0.78)';
                    ctx.fill();
                    ctx.shadowColor = 'transparent';
                    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
                    ctx.lineWidth = 2.5;
                    ctx.stroke();
                }
                ctx.restore();
            }
        }
    }

    function drawWheel(dt) {
        computeLetterPositions();
        const wr = wheelRadius();
        const lr = letterRadius();
        const fs = letterFontSize();

        ctx.save();
        ctx.beginPath();
        ctx.arc(WHEEL_CX, WHEEL_CY, wr + 42, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.60)';
        ctx.shadowColor = 'rgba(34,75,41,0.16)';
        ctx.shadowBlur = 24;
        ctx.shadowOffsetY = 8;
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = 'rgba(255,255,255,0.74)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();

        if (selectedIndices.length > 0) {
            ctx.save();
            ctx.lineWidth = lineThick();
            ctx.strokeStyle = accentColor();
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.shadowColor = accentRgba(0.72);
            ctx.shadowBlur = 22;
            ctx.beginPath();
            for (let i = 0; i < selectedIndices.length; i++) {
                const lp = letterPositions[selectedIndices[i]];
                if (i === 0) ctx.moveTo(lp.x, lp.y);
                else ctx.lineTo(lp.x, lp.y);
            }
            if (pointerPos) ctx.lineTo(pointerPos.x, pointerPos.y);
            ctx.stroke();
            ctx.restore();
        }

        for (let i = 0; i < LETTERS.length; i++) {
            const lp = letterPositions[i];
            const selected = selectedIndices.includes(i);
            const targetScale = selected ? 1.12 : 1;
            const currentScale = letterVisualScales[i] || 1;
            letterVisualScales[i] = currentScale + (targetScale - currentScale) * (1 - Math.exp(-Math.max(0, dt) * 18));
            const scale = letterVisualScales[i];

            ctx.save();
            ctx.translate(lp.x, lp.y);
            ctx.scale(scale, scale);
            ctx.beginPath();
            ctx.arc(0, 0, lr, 0, Math.PI * 2);
            ctx.shadowColor = selected ? accentRgba(.38) : 'rgba(28,56,32,.15)';
            ctx.shadowBlur = selected ? 18 : 9;
            ctx.shadowOffsetY = 5;
            ctx.fillStyle = selected ? accentColor() : 'rgba(255,255,255,0.88)';
            ctx.fill();
            ctx.shadowColor = 'transparent';
            ctx.strokeStyle = selected ? accentColor() : 'rgba(90,137,83,0.34)';
            ctx.lineWidth = 3;
            ctx.stroke();
            ctx.fillStyle = selected ? '#fff' : '#2E3A2E';
            ctx.font = `700 ${Math.min(fs, Math.round(lr * 1.05))}px 'Fredoka', sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(LETTERS[i], 0, 2);
            ctx.restore();
        }
    }

    await loadProgress();
    highestUnlockedLevel = Math.max(1, Math.min(150, Math.max(highestUnlockedLevel, currentLevel)));
    currentLevel = Math.max(1, Math.min(highestUnlockedLevel, currentLevel));
    coinCountEl.textContent = String(coins);
    applyLevelDefinition(currentLevel);
    showTutorialForLevel();
    syncVolumeControls();
    renderLevelMap();
    renderWordsCard();

    let lastTime = 0;
    let rafId = 0;
    let loopRunning = false;

    function gameLoop(timestamp) {
        rafId = 0;
        if (document.hidden) {
            loopRunning = false;
            return;
        }
        loopRunning = true;
        const dt = Math.min((timestamp - lastTime) / 1000, 0.11);
        lastTime = timestamp;

        if (shuffleActive) {
            shuffleElapsed += dt;
            const t = Math.min(1, shuffleElapsed / shuffleDuration);
            const eased = 1 - Math.pow(1 - t, 3);
            shuffleRotation = shuffleStart + (shuffleTarget - shuffleStart) * eased;
            if (t >= 1) {
                shuffleRotation = shuffleTarget % (Math.PI * 2);
                shuffleActive = false;
            }
        }
        if (layoutDirty) computeBoxLayout();

        ctx.clearRect(0, 0, 720, 1560);
        drawBackground();
        drawWordGrid(dt);
        drawParticles(dt);
        drawWheel(dt);
        if (fadeDirection !== 0) {
            fadeAlpha += fadeDirection * dt * 3.2;
            if (fadeAlpha >= .72) {
                fadeAlpha = .72;
                fadeDirection = -1;
            } else if (fadeAlpha <= 0) {
                fadeAlpha = 0;
                fadeDirection = 0;
            }
            ctx.fillStyle = `rgba(255,255,255,${fadeAlpha})`;
            ctx.fillRect(0, 0, 720, 1560);
        }

        rafId = requestAnimationFrame(gameLoop);
    }

    function startLoop() {
        if (loopRunning || rafId) return;
        lastTime = performance.now();
        rafId = requestAnimationFrame(gameLoop);
    }

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            if (rafId) cancelAnimationFrame(rafId);
            rafId = 0;
            loopRunning = false;
            if (typeof speechSynthesis !== 'undefined') {
                try { speechSynthesis.cancel(); } catch (_) { /* ignore */ }
            }
        } else {
            if (typeof window.fitLetterLinkWorld === 'function') window.fitLetterLinkWorld();
            startLoop();
        }
    });

    startLoop();
}

window.runLetterLink = runLetterLink;
