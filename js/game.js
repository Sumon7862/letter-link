/*
 * Letter Link – wheel swipe, crossword fill, bonus words, coins, and 150 levels.
 *
 * Layout inside runLetterLink (keep behavior stable across refactors):
 *   1) DOM + heat/economy config
 *   2) Save / load / run-progress serialization
 *   3) Crossword build + level apply
 *   4) Input (pointer + keyboard) and docks/overlays
 *   5) Completion, map, daily calendar
 *   6) Canvas draw + RAF loop
 */
async function runLetterLink() {
    const cfg = window.gameConfig || {};
    const data = window.LetterLinkData;
    const lib = window.lib;
    const {
        WORLD_NAMES, WORLD_FALLBACKS, WORLD_ACCENTS, WORLD_ASSETS,
        LEVELS, BONUS_DICTIONARY,
        getDailyChallenge, dateKeyFromDate, formatDateLabel, MONTH_SHORT
    } = data;

    function cfgNumber(key, fallback) {
        const value = Number(cfg[key]);
        return Number.isFinite(value) ? value : fallback;
    }

    const STAGE_W = Math.max(1, cfgNumber('designWidth', 720));
    const STAGE_H = Math.max(1, cfgNumber('designHeight', 1560));
    const COMPLETION_DELAY_MS = Math.max(0, cfgNumber('completionOverlayDelayMs', 600));
    const TOAST_MS = Math.max(400, cfgNumber('toastDurationMs', 1350));
    const MAX_DT = Math.max(0.05, cfgNumber('maxFrameDeltaSeconds', 0.11));
    const ORB_PULSE_MS = Math.max(30, cfgNumber('desktopOrbPulseMs', 90));

    const bootOptions = window.LetterLinkBootOptions || {};
    window.LetterLinkBootOptions = null;
    let playMode = bootOptions.mode === 'daily' ? 'daily' : 'campaign';
    let dailyChallenge = playMode === 'daily' && typeof getDailyChallenge === 'function'
        ? getDailyChallenge()
        : null;
    const dailyCompletedKeys = new Set();
    // metaKey (level number or YYYY-MM-DD) -> { main: string[], bonus: string[] }
    const clearedRuns = new Map();
    // runKey "L:12" / "D:2026-11-26" -> in-progress board words + coinsEarned + complete
    const runProgress = new Map();
    const dailyReward = Math.max(0, cfgNumber('dailyFirstClearReward', 75));
    const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
    let gameStartedOn = typeof dateKeyFromDate === 'function' ? dateKeyFromDate() : '';
    let wordsPanelMode = 'list';
    let reviewReplayHandler = null;
    // When true, captureRunProgress skips so level switches do not overwrite mid-restore.
    let suppressRunCapture = false;
    let pendingActivePlay = null;
    let calendarView = (() => {
        const now = new Date();
        return { year: now.getFullYear(), month: now.getMonth() };
    })();

    const canvas = document.getElementById('game-canvas');
    const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true }) || canvas.getContext('2d');
    if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'low';
    }
    const ua = navigator.userAgent || '';
    const lowPowerDevice = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4)
        || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
    // Prefer cooler thermals on phones / Capacitor Android — biggest heat wins live here.
    const heatSave = lowPowerDevice
        || /Android|iPhone|iPad|iPod|Mobile/i.test(ua)
        || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches)
        || Boolean(window.Capacitor);
    const targetFrameMs = heatSave
        ? Math.max(16, cfgNumber('heatSaveFrameMs', 33.5))
        : Math.max(8, cfgNumber('desktopFrameMs', 16.75));
    const useCanvasShadows = !heatSave;
    const preview = document.getElementById('word-preview');
    const completionOverlay = document.getElementById('completion-overlay');
    const celebrationLayer = document.getElementById('celebration-layer');
    const coinCountEl = document.getElementById('coin-count');
    const feedbackToast = document.getElementById('feedback-toast');
    const shuffleButton = document.getElementById('shuffle-button');
    const completionHeading = document.getElementById('completion-heading');
    const completionCoins = document.getElementById('completion-coins');
    const nextLevelButton = document.getElementById('next-level-button');
    const levelTitle = document.getElementById('level-title');
    const levelDisplay = document.getElementById('level-display');
    const levelHudValue = document.getElementById('level-hud-value');
    const levelHudKicker = levelDisplay ? levelDisplay.querySelector('.level-hud-kicker') : null;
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
    const privacyPolicyButton = document.getElementById('privacy-policy-button');
    const resetConfirmation = document.getElementById('reset-confirmation');
    const confirmResetButton = document.getElementById('confirm-reset-button');
    const cancelResetButton = document.getElementById('cancel-reset-button');
    const tutorialOverlay = document.getElementById('tutorial-overlay');
    const completionMainList = document.getElementById('completion-main-list');
    const completionBonusList = document.getElementById('completion-bonus-list');
    const mainCountEl = document.getElementById('main-count');
    const bonusCountEl = document.getElementById('bonus-count');
    const mainWordsCard = document.getElementById('main-words-card');
    const bonusWordsCard = document.getElementById('bonus-words-card');
    const wordsPanelOverlay = document.getElementById('words-panel-overlay');
    const wordsPanelTitle = document.getElementById('words-panel-title');
    const wordsPanelSub = document.getElementById('words-panel-sub');
    const wordsPanelList = document.getElementById('words-panel-list');
    const wordsPanelReplay = document.getElementById('words-panel-replay');
    const closeWordsPanel = document.getElementById('close-words-panel');
    const meaningOverlay = document.getElementById('meaning-overlay');
    const meaningWordEl = document.getElementById('meaning-word');
    const meaningKindEl = document.getElementById('meaning-kind');
    const meaningPhoneticEl = document.getElementById('meaning-phonetic');
    const meaningBodyEl = document.getElementById('meaning-body');
    const closeMeaningButton = document.getElementById('close-meaning-button');
    const dailyCalendarOverlay = document.getElementById('daily-calendar-overlay');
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
    function wordCoinReward(word) {
        return Math.max(1, String(word || '').length);
    }
    function awardWordCoins(word) {
        const amount = wordCoinReward(word);
        coins += amount;
        coinsEarnedThisLevel += amount;
        updateCoins();
        return amount;
    }
    const configuredHintCost = Number(cfg.hintCost);
    const configuredRevealCost = Number(cfg.revealCost);
    const hintCost = Number.isFinite(configuredHintCost) ? Math.max(0, configuredHintCost) : 25;
    const revealCost = Number.isFinite(configuredRevealCost) ? Math.max(0, configuredRevealCost) : 75;
    hintCostLabel.textContent = String(hintCost);
    revealCostLabel.textContent = String(revealCost);
    const levelCompletionReward = Math.max(0, cfgNumber('levelClearReward', 10));
    let coins = initialCoins;
    let masterVolume = Math.max(0, Math.min(100, Number.isFinite(Number(cfg.masterVolume)) ? Number(cfg.masterVolume) : 50)) / 100;
    let sfxVolume = Math.max(0, Math.min(100, Number.isFinite(Number(cfg.sfxVolume)) ? Number(cfg.sfxVolume) : 50)) / 100;
    let hapticsEnabled = cfg.enableHaptics !== false;
    let tutorialDismissed = false;

    function haptic(pattern) {
        if (!hapticsEnabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
        try { navigator.vibrate(pattern); } catch (_) { /* ignore */ }
    }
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
    let sceneDirty = true;
    let letterPosDirty = true;
    let lastDrawnShuffle = NaN;
    coinCountEl.textContent = String(coins);

    function setPlayingLevelHud(value, options = {}) {
        const text = String(value || '');
        const title = options.title || '';
        const modeLabel = options.modeLabel || 'LEVEL';
        const isDaily = Boolean(options.daily);
        if (levelTitle) {
            levelTitle.textContent = text;
            levelTitle.title = title;
        }
        if (levelHudValue) levelHudValue.textContent = text;
        if (levelHudKicker) levelHudKicker.textContent = modeLabel;
        if (levelDisplay) {
            levelDisplay.title = title || modeLabel;
            levelDisplay.classList.toggle('is-daily', isDaily);
            levelDisplay.setAttribute('aria-label', `Level ${text}. Open level map.`);
        }
        const mapModeLabel = mapButton
            ? [...mapButton.querySelectorAll('small')].find(el => el.id !== 'level-title')
            : null;
        if (mapModeLabel) mapModeLabel.textContent = modeLabel;
    }

    setPlayingLevelHud(String(currentLevel), { title: `Level ${currentLevel}` });

    function normalizeLearnedMeta(meta) {
        if (typeof meta === 'string' && DATE_KEY_RE.test(meta)) return meta;
        const lvl = Number(meta);
        return Number.isFinite(lvl) && lvl >= 1 ? Math.min(150, lvl) : 1;
    }

    function learningMetaKey() {
        if (playMode === 'daily' && dailyChallenge && dailyChallenge.dateKey) {
            return dailyChallenge.dateKey;
        }
        return currentLevel;
    }

    function isDateMeta(meta) {
        return typeof meta === 'string' && DATE_KEY_RE.test(meta);
    }

    function isCurrentMeta(meta) {
        if (playMode === 'daily' && dailyChallenge && dailyChallenge.dateKey) {
            return String(meta) === dailyChallenge.dateKey;
        }
        return Number(meta) === currentLevel;
    }

    function formatDateGroupLabel(key) {
        if (typeof formatDateLabel === 'function') {
            return `Daily · ${formatDateLabel(key)}`;
        }
        const parts = String(key).split('-');
        if (parts.length !== 3) return `Daily · ${key}`;
        const months = MONTH_SHORT || ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const y = parts[0];
        const m = months[Number(parts[1]) - 1] || parts[1];
        const d = String(Number(parts[2]));
        return `Daily · ${d} ${m} ${y}`;
    }

    function metaKeyToken(meta) {
        const normalized = normalizeLearnedMeta(meta);
        return isDateMeta(normalized) ? normalized : `L:${normalized}`;
    }

    function rememberLearned(map, word, meta) {
        const key = String(word || '').toUpperCase();
        if (!/^[A-Z]+$/.test(key)) return false;
        const value = normalizeLearnedMeta(meta ?? learningMetaKey());
        let bucket = map.get(key);
        if (!(bucket instanceof Map)) {
            // Migrate legacy single-meta entries
            if (bucket != null && !(bucket instanceof Map)) {
                const legacy = normalizeLearnedMeta(bucket);
                bucket = new Map([[metaKeyToken(legacy), legacy]]);
            } else {
                bucket = new Map();
            }
            map.set(key, bucket);
        }
        const token = metaKeyToken(value);
        if (bucket.has(token)) return false;
        bucket.set(token, value);
        return true;
    }

    function eachLearnedMeta(map, fn) {
        map.forEach((bucket, word) => {
            if (bucket instanceof Map) {
                bucket.forEach(meta => fn(word, meta));
                return;
            }
            if (bucket != null) fn(word, normalizeLearnedMeta(bucket));
        });
    }

    function serializeLearned(map) {
        const rows = [];
        eachLearnedMeta(map, (word, meta) => {
            rows.push({ word, level: normalizeLearnedMeta(meta) });
        });
        return rows
            .sort((a, b) => a.word.localeCompare(b.word) || String(a.level).localeCompare(String(b.level)))
            .slice(0, 1200);
    }

    function hydrateLearned(map, raw) {
        map.clear();
        if (Array.isArray(raw)) {
            raw.forEach(item => {
                if (typeof item === 'string' && /^[A-Za-z]+$/.test(item)) {
                    rememberLearned(map, item, 1);
                    return;
                }
                if (item && typeof item.word === 'string' && /^[A-Za-z]+$/.test(item.word)) {
                    rememberLearned(map, item.word, item.level);
                }
            });
            return;
        }
        if (raw && typeof raw === 'object') {
            Object.keys(raw).forEach(word => {
                if (/^[A-Za-z]+$/.test(word)) {
                    rememberLearned(map, word, raw[word]);
                }
            });
        }
    }

    function hydrateDailyCompleted(raw, legacyKey) {
        dailyCompletedKeys.clear();
        if (Array.isArray(raw)) {
            raw.forEach(key => {
                if (typeof key === 'string' && DATE_KEY_RE.test(key)) dailyCompletedKeys.add(key);
            });
        }
        if (typeof legacyKey === 'string' && DATE_KEY_RE.test(legacyKey)) {
            dailyCompletedKeys.add(legacyKey);
        }
    }

    function normalizeClearKey(key) {
        if (typeof key === 'string' && DATE_KEY_RE.test(key)) return key;
        const lvl = Number(key);
        return Number.isFinite(lvl) && lvl >= 1 ? String(Math.min(150, lvl)) : '';
    }

    function rememberClearedRun(key, mainWords, bonusList) {
        const clearKey = normalizeClearKey(key);
        if (!clearKey) return;
        const main = [...new Set((mainWords || []).map(w => String(w).toUpperCase()).filter(Boolean))].sort();
        const bonus = [...new Set((bonusList || []).map(w => String(w).toUpperCase()).filter(Boolean))].sort();
        clearedRuns.set(clearKey, { main, bonus });
    }

    function serializeClearedRuns() {
        return [...clearedRuns.entries()]
            .sort((a, b) => a[0].localeCompare(b[0]))
            .slice(0, 400)
            .map(([key, value]) => ({
                key,
                main: (value.main || []).slice(0, 40),
                bonus: (value.bonus || []).slice(0, 40)
            }));
    }

    function hydrateClearedRuns(raw) {
        clearedRuns.clear();
        if (!Array.isArray(raw)) return;
        raw.forEach(item => {
            if (!item || typeof item.key !== 'string') return;
            const key = normalizeClearKey(item.key);
            if (!key) return;
            const main = Array.isArray(item.main) ? item.main : [];
            const bonus = Array.isArray(item.bonus) ? item.bonus : [];
            rememberClearedRun(key, main, bonus);
        });
    }

    function wordsForMeta(map, meta) {
        const want = isDateMeta(meta) ? meta : Number(meta);
        const out = [];
        eachLearnedMeta(map, (word, stored) => {
            if (isDateMeta(meta)) {
                if (stored === meta) out.push(word);
            } else if (Number(stored) === want) {
                out.push(word);
            }
        });
        return out.sort();
    }

    function resolveClearedWords(meta) {
        const key = normalizeClearKey(meta);
        const snap = key && clearedRuns.get(key);
        if (snap && (snap.main.length || snap.bonus.length)) {
            return { main: snap.main.slice(), bonus: snap.bonus.slice() };
        }
        let main = wordsForMeta(learnedMain, meta);
        let bonus = wordsForMeta(learnedBonus, meta);
        if (!main.length && !isDateMeta(meta)) {
            const level = Number(meta);
            const def = LEVELS[level - 1];
            if (def && Array.isArray(def.words)) main = def.words.slice().sort();
        }
        if (!main.length && isDateMeta(meta) && typeof getDailyChallenge === 'function') {
            const [y, m, d] = String(meta).split('-').map(Number);
            const pack = getDailyChallenge(new Date(y, m - 1, d));
            if (pack && Array.isArray(pack.words)) main = pack.words.slice().sort();
        }
        return { main, bonus };
    }

    function isLevelCompleted(level) {
        return level < highestUnlockedLevel || (level === 150 && highestUnlockedLevel >= 150 && (
            levelComplete && currentLevel === 150 || clearedRuns.has('150')
        ));
    }

    function currentRunKey() {
        if (playMode === 'daily' && dailyChallenge && dailyChallenge.dateKey) {
            return `D:${dailyChallenge.dateKey}`;
        }
        return `L:${currentLevel}`;
    }

    function serializeRunProgress() {
        return [...runProgress.entries()]
            .sort((a, b) => a[0].localeCompare(b[0]))
            .slice(0, 220)
            .map(([key, value]) => ({
                key,
                found: (value.found || []).slice(0, 40),
                bonus: (value.bonus || []).slice(0, 40),
                coinsEarned: Number(value.coinsEarned) || 0,
                complete: Boolean(value.complete)
            }));
    }

    function hydrateRunProgress(raw) {
        runProgress.clear();
        if (!Array.isArray(raw)) return;
        raw.forEach(item => {
            if (!item || typeof item.key !== 'string') return;
            if (!/^L:\d{1,3}$/.test(item.key) && !/^D:\d{4}-\d{2}-\d{2}$/.test(item.key)) return;
            const found = Array.isArray(item.found)
                ? item.found.map(w => String(w).toUpperCase()).filter(w => /^[A-Z]+$/.test(w))
                : [];
            const bonus = Array.isArray(item.bonus)
                ? item.bonus.map(w => String(w).toUpperCase()).filter(w => /^[A-Z]+$/.test(w))
                : [];
            runProgress.set(item.key, {
                found: [...new Set(found)],
                bonus: [...new Set(bonus)],
                coinsEarned: Math.max(0, Number(item.coinsEarned) || 0),
                complete: Boolean(item.complete)
            });
        });
    }

    function captureRunProgress() {
        if (suppressRunCapture || !wordRows.length) return;
        const key = currentRunKey();
        runProgress.set(key, {
            found: [...foundWords],
            bonus: [...bonusWords],
            coinsEarned: coinsEarnedThisLevel,
            complete: Boolean(levelComplete)
        });
    }

    function applyFoundWordsQuiet(words) {
        (words || []).forEach(word => {
            const row = wordRows.find(r => r.word === word);
            if (!row) return;
            row.letters.forEach(letter => {
                const linked = letter.sharedGroup || [letter];
                linked.forEach(cell => {
                    cell.filled = true;
                    cell.animating = false;
                    cell.animT = 1;
                    cell.fly = null;
                });
            });
            row.filled = true;
            foundWords.add(word);
            rememberLearned(learnedMain, word, learningMetaKey());
        });
    }

    function restoreRunProgress() {
        const key = currentRunKey();
        const saved = runProgress.get(key);
        if (!saved) return;
        // Always restore board state. Completed runs must stay locked so players
        // cannot re-farm word/clear rewards after a kill/resume.
        applyFoundWordsQuiet(saved.found);
        (saved.bonus || []).forEach(word => {
            bonusWords.add(word);
            rememberLearned(learnedBonus, word, learningMetaKey());
        });
        coinsEarnedThisLevel = Math.max(0, Number(saved.coinsEarned) || 0);
        if (saved.complete) levelComplete = true;
        renderWordsCard();
    }

    function serializeActivePlay() {
        return {
            mode: playMode === 'daily' ? 'daily' : 'campaign',
            level: currentLevel,
            dateKey: playMode === 'daily' && dailyChallenge ? dailyChallenge.dateKey : null,
            levelComplete: Boolean(levelComplete)
        };
    }

    function ensureGameStartedOn() {
        if (!gameStartedOn && typeof dateKeyFromDate === 'function') {
            gameStartedOn = dateKeyFromDate();
        }
        return gameStartedOn;
    }

    function monthIndex(year, month) {
        return year * 12 + month;
    }

    let saveInFlight = null;
    let saveQueued = false;

    async function saveProgress() {
        // Coalesce overlapping saves so the last in-memory snapshot always wins.
        if (saveInFlight) {
            saveQueued = true;
            return saveInFlight;
        }
        saveInFlight = (async () => {
            do {
                saveQueued = false;
                try {
                    ensureGameStartedOn();
                    captureRunProgress();
                    const result = await lib.saveUserGameState({
                        currentLevel,
                        highestUnlockedLevel,
                        coins,
                        masterVolume,
                        sfxVolume,
                        hapticsEnabled,
                        gameStartedOn,
                        dailyCompletedKeys: [...dailyCompletedKeys].sort(),
                        clearedRuns: serializeClearedRuns(),
                        runProgress: serializeRunProgress(),
                        activePlay: serializeActivePlay(),
                        learnedMain: serializeLearned(learnedMain),
                        learnedBonus: serializeLearned(learnedBonus)
                    });
                    if (result && result.success === false) {
                        lib.log(`Failed to save progress: ${result.error || 'storage_unavailable'}`);
                    } else {
                        lib.log('Progress saved successfully');
                    }
                } catch (error) {
                    lib.log(`Failed to save progress: ${error.message}`);
                }
            } while (saveQueued);
            saveInFlight = null;
        })();
        return saveInFlight;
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
                if (typeof state.hapticsEnabled === 'boolean') {
                    hapticsEnabled = state.hapticsEnabled;
                }
                hydrateDailyCompleted(state.dailyCompletedKeys, state.dailyCompletedKey);
                hydrateClearedRuns(state.clearedRuns);
                hydrateRunProgress(state.runProgress);
                if (state.activePlay && typeof state.activePlay === 'object') {
                    pendingActivePlay = state.activePlay;
                }
                if (typeof state.gameStartedOn === 'string' && DATE_KEY_RE.test(state.gameStartedOn)) {
                    gameStartedOn = state.gameStartedOn;
                } else {
                    const earliestDaily = [...dailyCompletedKeys].sort()[0];
                    gameStartedOn = (earliestDaily && DATE_KEY_RE.test(earliestDaily))
                        ? earliestDaily
                        : (typeof dateKeyFromDate === 'function' ? dateKeyFromDate() : gameStartedOn);
                }
                hydrateLearned(learnedMain, state.learnedMain);
                hydrateLearned(learnedBonus, state.learnedBonus);
                if (playMode !== 'daily') {
                    setPlayingLevelHud(String(currentLevel), { title: `Level ${currentLevel}` });
                }
                lib.log(`Progress loaded: Level ${currentLevel}, Coins ${coins}, Words ${learnedMain.size}/${learnedBonus.size}`);
            } else {
                gameStartedOn = typeof dateKeyFromDate === 'function' ? dateKeyFromDate() : gameStartedOn;
                lib.log('No saved progress found, starting fresh');
            }
        } catch (error) {
            lib.log(`Failed to load progress: ${error.message}`);
        }
        ensureGameStartedOn();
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
        dailyCompletedKeys.clear();
        clearedRuns.clear();
        runProgress.clear();
        pendingActivePlay = null;
        gameStartedOn = typeof dateKeyFromDate === 'function' ? dateKeyFromDate() : gameStartedOn;
        playMode = 'campaign';
        dailyChallenge = null;
        learnedMain.clear();
        learnedBonus.clear();
        const configMasterVol = Number(cfg.masterVolume);
        const configSfxVol = Number(cfg.sfxVolume);
        masterVolume = Math.max(0, Math.min(100, Number.isFinite(configMasterVol) ? configMasterVol : 50)) / 100;
        sfxVolume = Math.max(0, Math.min(100, Number.isFinite(configSfxVol) ? configSfxVol : 50)) / 100;
        hapticsEnabled = cfg.enableHaptics !== false;

        coinCountEl.textContent = String(coins);
        setPlayingLevelHud(String(currentLevel), { title: `Level ${currentLevel}` });
        syncVolumeControls();
        resetLevelState();
        applyLevelDefinition(1);
        showTutorialForLevel();
        hideCompletionOverlay();
        closeLevelMap();
        if (typeof closeDailyCalendar === 'function') closeDailyCalendar();
        renderLevelMap();
        renderWordsCard();
        if (typeof syncDailyCard === 'function') syncDailyCard();
        showToast('Progress reset!');
        await saveProgress();
        lib.log('Progress reset to defaults');
    }

    window.resetGameProgress = resetProgress;

    const worldImageCache = Object.create(null);
    const worldImageReady = Object.create(null);
    const LEVEL_BACKGROUND_ASSETS = [
        'forest_background','beach_background','desert_background','snow_background','city_background',
        'space_background','meadow_background','garden_background','mountain_background','lake_background',
        'jungle_background','cave_background','volcano_background','ocean_background','arctic_background',
        'canyon_background'
    ];
    function preloadWorldImage(id) {
        if (!id || worldImageCache[id]) return;
        const info = lib.getAsset(id);
        if (!info || !info.url) return;
        const img = new Image();
        img.onload = () => {
            worldImageReady[id] = true;
            bgCacheKey = '';
            sceneDirty = true;
            if (typeof startLoop === 'function') startLoop();
        };
        img.onerror = () => { worldImageReady[id] = false; };
        img.src = info.url;
        worldImageCache[id] = img;
    }

    function levelBackgroundStyle(level) {
        const n = Math.max(1, Math.min(150, level)) - 1;
        return {
            assetId: LEVEL_BACKGROUND_ASSETS[n % LEVEL_BACKGROUND_ASSETS.length],
            tint: (n * 53 + 18) % 360
        };
    }

    // Boot: only current (+ neighbor) backgrounds — not all 16 (~600KB+) at once.
    function prefetchLevelBackgrounds(level) {
        const ids = [];
        const push = (id) => { if (id && ids.indexOf(id) < 0) ids.push(id); };
        push(levelBackgroundStyle(level).assetId);
        const wi = Math.min(14, Math.max(0, Math.floor((Math.max(1, level) - 1) / 10)));
        if (wi > 0) push(LEVEL_BACKGROUND_ASSETS[wi - 1]);
        if (wi < 14) push(LEVEL_BACKGROUND_ASSETS[wi + 1]);
        const wName = WORLD_NAMES[worldIndex(level)];
        if (wName && WORLD_ASSETS[wName]) push(WORLD_ASSETS[wName]);
        for (let i = 0; i < ids.length; i++) preloadWorldImage(ids[i]);
    }

    function worldIndex(level) {
        if (playMode === 'daily' && dailyChallenge && dailyChallenge.dateKey) {
            let h = 0;
            for (let i = 0; i < dailyChallenge.dateKey.length; i++) h = (h + dailyChallenge.dateKey.charCodeAt(i) * (i + 3)) % 15;
            return h;
        }
        return Math.min(14, Math.max(0, Math.floor((level - 1) / 10)));
    }
    function worldName(level) { return WORLD_NAMES[worldIndex(level)]; }

    let accentCacheKey = '';
    let accentCacheValue = '';
    const accentRgbaCache = Object.create(null);
    function invalidateAccentCache() {
        accentCacheKey = '';
        accentCacheValue = '';
        for (const k of Object.keys(accentRgbaCache)) delete accentRgbaCache[k];
    }
    function accentColor() {
        const key = playMode === 'daily' && dailyChallenge
            ? `d:${dailyChallenge.dateKey}`
            : `c:${currentLevel}`;
        if (key === accentCacheKey && accentCacheValue) return accentCacheValue;
        const world = worldName(currentLevel).toLowerCase();
        const custom = cfg.worldAccentColors && cfg.worldAccentColors[world];
        const value = typeof custom === 'string'
            ? custom
            : (typeof cfg.accentColor === 'string' && currentLevel <= 10 ? cfg.accentColor : WORLD_ACCENTS[worldIndex(currentLevel)]);
        accentCacheKey = key;
        accentCacheValue = value;
        return value;
    }
    function accentRgba(alpha) {
        const a = Math.round(alpha * 1000) / 1000;
        const cacheKey = `${accentColor()}|${a}`;
        const hit = accentRgbaCache[cacheKey];
        if (hit) return hit;
        const hex = accentColor().replace('#', '');
        const normalized = hex.length === 3 ? hex.split('').map(c => c + c).join('') : hex;
        const value = parseInt(normalized, 16);
        const out = !Number.isFinite(value)
            ? `rgba(76,175,80,${a})`
            : `rgba(${(value >> 16) & 255},${(value >> 8) & 255},${value & 255},${a})`;
        accentRgbaCache[cacheKey] = out;
        return out;
    }

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    const audioCtx = AudioContextClass ? new AudioContextClass() : null;
    const soundBuffers = Object.create(null);
    const AUDIO_ASSET_IDS = ['pop_sfx', 'connection_tone', 'invalid_sfx', 'bonus_sfx', 'complete_sfx', 'hint_sfx', 'shuffle_sfx'];

    function cacheAudioAsset(id) {
        const info = lib.getAsset(id);
        if (!audioCtx || !info || !info.url || soundBuffers[id]) return;
        fetch(info.url)
            .then(response => {
                if (!response.ok) throw new Error('Audio asset unavailable');
                return response.arrayBuffer();
            })
            .then(data => audioCtx.decodeAudioData(data))
            .then(buffer => { soundBuffers[id] = buffer; })
            .catch(() => {});
    }
    // Decode the two most-used SFX first; stagger the rest to cut Play-boot decode spikes.
    cacheAudioAsset(AUDIO_ASSET_IDS[0]);
    cacheAudioAsset(AUDIO_ASSET_IDS[1]);
    let audioPrefetchIdx = 2;
    function prefetchNextAudio() {
        if (audioPrefetchIdx >= AUDIO_ASSET_IDS.length) return;
        cacheAudioAsset(AUDIO_ASSET_IDS[audioPrefetchIdx++]);
        if (audioPrefetchIdx < AUDIO_ASSET_IDS.length) {
            setTimeout(prefetchNextAudio, 140);
        }
    }
    setTimeout(prefetchNextAudio, 350);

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

    // Full library validation lives in scripts/smoke-test.js — avoid building
    // 150 crosswords on every Play boot (Phase 1 B3).

    function applyLevelDefinition(level) {
        let dataLevel;
        if (playMode === 'daily' && dailyChallenge) {
            dataLevel = dailyChallenge;
        } else {
            dataLevel = LEVELS[Math.max(0, Math.min(149, level - 1))];
        }
        LETTERS = dataLevel.letters.slice();
        ANSWERS = dataLevel.words.slice().sort((a, b) => a.length - b.length || a.localeCompare(b));
        // Crossword may drop a few non-crossing words; keep only what fits so the board is solvable.
        buildWordRows();
        if (wordRows.length && wordRows.length < ANSWERS.length) {
            ANSWERS = wordRows.map(r => r.word);
        }
        computeBoxLayout();
        computeLetterPositions();
        letterVisualScales.length = 0;
        if (playMode === 'daily' && dailyChallenge) {
            const key = dailyChallenge.dateKey || '';
            const dayNum = Number(String(key).slice(-2)) || 1;
            const mon = (MONTH_SHORT && MONTH_SHORT[Number(String(key).slice(5, 7)) - 1]) || '';
            const label = mon ? `${dayNum} ${mon}` : String(dayNum);
            setPlayingLevelHud(label, {
                title: `Daily Challenge · ${dailyChallenge.dateLabel || key} · ${ANSWERS.length} words`,
                modeLabel: 'DAILY',
                daily: true
            });
        } else {
            setPlayingLevelHud(String(level), {
                title: `Level ${level} · ${worldName(level)}`,
                modeLabel: 'LEVEL'
            });
        }
        if (typeof syncDailyCard === 'function') syncDailyCard();
        invalidateAccentCache();
        completionHeading.style.color = accentColor();
        nextLevelButton.style.background = accentColor();
        bgCacheKey = '';
        letterPosDirty = true;
        sceneDirty = true;
        prefetchLevelBackgrounds(playMode === 'daily' ? currentLevel : level);
    }

    const WHEEL_CX = STAGE_W * 0.5;
    const WHEEL_CY = STAGE_H * (1160 / 1560);
    function wheelRadius() { return 160 * wheelScale(); }
    function letterRadius() { return 42 * wheelScale(); }

    function computeLetterPositions() {
        const r = wheelRadius();
        const n = LETTERS.length;
        if (letterPositions.length !== n) {
            letterPositions.length = n;
            for (let i = 0; i < n; i++) {
                if (!letterPositions[i]) letterPositions[i] = { x: 0, y: 0 };
            }
        }
        for (let i = 0; i < n; i++) {
            const angle = -Math.PI / 2 + shuffleRotation + (2 * Math.PI * i) / n;
            const lp = letterPositions[i];
            lp.x = WHEEL_CX + r * Math.cos(angle);
            lp.y = WHEEL_CY + r * Math.sin(angle);
        }
        letterPosDirty = false;
        lastDrawnShuffle = shuffleRotation;
    }

    function computeBoxLayout() {
        if (!wordRows.length) return;
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        for (let ri = 0; ri < wordRows.length; ri++) {
            const letters = wordRows[ri].letters;
            for (let li = 0; li < letters.length; li++) {
                const l = letters[li];
                if (l.cellX < minX) minX = l.cellX;
                if (l.cellX > maxX) maxX = l.cellX;
                if (l.cellY < minY) minY = l.cellY;
                if (l.cellY > maxY) maxY = l.cellY;
            }
        }
        const cols = maxX - minX + 1;
        const rows = maxY - minY + 1;
        const gap = Math.max(3, Math.min(7, Math.round(boxSizeBase() * .08)));
        const boardTop = playMode === 'daily' ? 170 : 220;
        const boardHeight = playMode === 'daily' ? 580 : 480;
        const maxTileWidth = ((STAGE_W - 60) - gap * (cols - 1)) / cols;
        const maxTileHeight = (boardHeight - gap * (rows - 1)) / rows;
        const bsz = Math.max(10, Math.min(boxSizeBase(), maxTileWidth, maxTileHeight));
        const gridW = cols * bsz + (cols - 1) * gap;
        const gridH = rows * bsz + (rows - 1) * gap;
        const left = (STAGE_W - gridW) / 2;
        const top = boardTop + (boardHeight - gridH) / 2;
        const step = bsz + gap;
        for (let ri = 0; ri < wordRows.length; ri++) {
            const letters = wordRows[ri].letters;
            for (let li = 0; li < letters.length; li++) {
                const l = letters[li];
                l.x = left + (l.cellX - minX) * step;
                l.y = top + (l.cellY - minY) * step;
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

    let canvasRect = null;
    let canvasScaleX = 1;
    let canvasScaleY = 1;
    function refreshCanvasMetrics() {
        canvasRect = canvas.getBoundingClientRect();
        const w = Math.max(1, canvasRect.width);
        const h = Math.max(1, canvasRect.height);
        canvasScaleX = STAGE_W / w;
        canvasScaleY = STAGE_H / h;
    }
    refreshCanvasMetrics();
    window.addEventListener('resize', refreshCanvasMetrics, { passive: true });
    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', refreshCanvasMetrics, { passive: true });
    }

    function getPos(e) {
        if (!canvasRect) refreshCanvasMetrics();
        const rect = canvasRect;
        if (e.touches && e.touches[0]) {
            return {
                x: (e.touches[0].clientX - rect.left) * canvasScaleX,
                y: (e.touches[0].clientY - rect.top) * canvasScaleY
            };
        }
        return {
            x: (e.clientX - rect.left) * canvasScaleX,
            y: (e.clientY - rect.top) * canvasScaleY
        };
    }

    function onDown(e) {
        if (
            levelComplete || completionPending || shuffleActive ||
            mapOverlay.classList.contains('show') || settingsOverlay.classList.contains('show') ||
            (meaningOverlay && meaningOverlay.classList.contains('show')) ||
            (wordsPanelOverlay && wordsPanelOverlay.classList.contains('show')) ||
            (dailyCalendarOverlay && dailyCalendarOverlay.classList.contains('show'))
        ) return;
        if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
        e.preventDefault();
        refreshCanvasMetrics();
        const p = getPos(e);
        const idx = hitLetter(p.x, p.y);
        if (idx >= 0) {
            dismissTutorial();
            dragging = true;
            selectedIndices = [idx];
            pointerPos = p;
            sceneDirty = true;
            startLoop();
            playLetterTick(0);
            updatePreview();
        }
    }

    function onMove(e) {
        if (!dragging) return;
        e.preventDefault();
        const p = getPos(e);
        pointerPos = p;
        sceneDirty = true;
        startLoop();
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
        sceneDirty = true;
        startLoop();
        submitWord();
    }

    function cancelDrag() {
        if (!dragging && !selectedIndices.length) return;
        dragging = false;
        pointerPos = null;
        selectedIndices = [];
        preview.textContent = '';
        preview.classList.remove('shake');
        preview.style.opacity = '1';
        sceneDirty = true;
        startLoop();
    }

    canvas.addEventListener('mousedown', onDown);
    canvas.addEventListener('mousemove', onMove);
    canvas.addEventListener('mouseup', onUp);
    // Leaving the canvas mid-drag must not auto-submit (Phase 1 B6).
    canvas.addEventListener('mouseleave', () => { cancelDrag(); });
    canvas.addEventListener('touchstart', onDown, { passive: false });
    canvas.addEventListener('touchmove', onMove, { passive: false });
    canvas.addEventListener('touchend', onUp, { passive: false });
    canvas.addEventListener('touchcancel', (e) => {
        e.preventDefault();
        cancelDrag();
    });

    function showToast(message, kind = 'info') {
        feedbackToast.textContent = message;
        feedbackToast.classList.remove('is-success', 'is-bonus', 'is-error');
        if (kind === 'success' || kind === 'bonus' || kind === 'error') {
            feedbackToast.classList.add(`is-${kind}`);
        }
        feedbackToast.classList.add('show');
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            feedbackToast.classList.remove('show', 'is-success', 'is-bonus', 'is-error');
        }, TOAST_MS);
    }

    function chipHtml(word, kind, meta) {
        const cls = [
            'bonus-chip',
            kind === 'main' ? 'main' : '',
            isCurrentMeta(meta) ? 'current-level' : ''
        ].filter(Boolean).join(' ');
        const label = kind === 'main' ? `Main word ${word}` : `Bonus word ${word}`;
        return `<button type="button" class="${cls}" data-word="${word}" data-kind="${kind}" data-level="${meta}" aria-label="${label}">${word}</button>`;
    }

    async function speakWord(word, audioUrl) {
        if (!window.LetterLinkDictionary || typeof window.LetterLinkDictionary.speak !== 'function') return;
        const ok = await window.LetterLinkDictionary.speak(word, audioUrl || '');
        if (!ok) showToast('Pronunciation unavailable');
    }

    async function fillCompletionWordList(container, words, kind) {
        if (!container) return;
        container.innerHTML = '';
        const list = (words || []).map(w => String(w || '').toUpperCase()).filter(Boolean);
        if (!list.length) {
            container.innerHTML = '<p class="completion-empty">None this level</p>';
            return;
        }

        const rows = list.map(word => {
            const row = document.createElement('div');
            row.className = 'completion-word-row';
            row.dataset.word = word;
            row.innerHTML =
                `<button type="button" class="cw-speak" aria-label="Speak ${escapeHtml(word)}">` +
                `<svg class="ui-ico" aria-hidden="true"><use href="#ico-speak"></use></svg>` +
                `</button>` +
                `<span class="cw-en">${escapeHtml(word)}</span>` +
                `<span class="cw-bn is-loading">বাংলা…</span>` +
                `<button type="button" class="cw-details" aria-label="Details for ${escapeHtml(word)}">` +
                `<svg class="ui-ico" aria-hidden="true"><use href="#ico-info"></use></svg>` +
                `</button>`;
            const speakBtn = row.querySelector('.cw-speak');
            const detailsBtn = row.querySelector('.cw-details');
            speakBtn.addEventListener('click', async (event) => {
                event.preventDefault();
                event.stopPropagation();
                speakBtn.classList.add('is-playing');
                try {
                    await speakWord(word, row.dataset.audio || '');
                } finally {
                    window.setTimeout(() => speakBtn.classList.remove('is-playing'), 450);
                }
            });
            detailsBtn.addEventListener('click', (event) => {
                event.preventDefault();
                event.stopPropagation();
                openMeaning(word, kind || 'main');
            });
            container.appendChild(row);
            return row;
        });

        if (!window.LetterLinkDictionary || typeof window.LetterLinkDictionary.lookup !== 'function') {
            rows.forEach(row => {
                const bn = row.querySelector('.cw-bn');
                if (bn) {
                    bn.classList.remove('is-loading');
                    bn.textContent = '—';
                }
            });
            return;
        }

        // Instant offline gloss first, then fill any gaps quickly (no Google dict round-trip).
        const pending = [];
        rows.forEach(row => {
            const word = row.dataset.word;
            const bn = row.querySelector('.cw-bn');
            const syncBn = typeof window.LetterLinkDictionary.glossSync === 'function'
                ? window.LetterLinkDictionary.glossSync(word)
                : '';
            if (syncBn && bn) {
                bn.classList.remove('is-loading');
                bn.textContent = syncBn;
                return;
            }
            pending.push(row);
        });

        await Promise.all(pending.map(async row => {
            const word = row.dataset.word;
            const bn = row.querySelector('.cw-bn');
            try {
                const result = await window.LetterLinkDictionary.lookup(word, { quick: true });
                if (result && result.audio) row.dataset.audio = result.audio;
                if (bn) {
                    bn.classList.remove('is-loading');
                    bn.textContent = (result && result.bangla) ? result.bangla : 'অর্থ পাওয়া যায়নি';
                }
            } catch (_) {
                if (bn) {
                    bn.classList.remove('is-loading');
                    bn.textContent = 'অর্থ পাওয়া যায়নি';
                }
            }
        }));
    }

    async function populateCompletionWordLists(mainWords, bonusList) {
        const card = completionOverlay ? completionOverlay.querySelector('.completion-card') : null;
        const total = (mainWords ? mainWords.length : 0) + (bonusList ? bonusList.length : 0);
        if (card) {
            const size = total <= 6 ? 'sm' : total <= 14 ? 'md' : 'lg';
            card.dataset.size = size;
        }
        await Promise.all([
            fillCompletionWordList(completionMainList, mainWords, 'main'),
            fillCompletionWordList(completionBonusList, bonusList, 'bonus')
        ]);
    }

    function renderWordsCard() {
        if (mainCountEl) mainCountEl.textContent = String(learnedMain.size);
        if (bonusCountEl) bonusCountEl.textContent = String(learnedBonus.size);
        if (wordsPanelOverlay && wordsPanelOverlay.classList.contains('show') && wordsPanelMode === 'list') {
            fillWordsPanel(openWordsKind);
        }
    }

    function setWordsPanelChrome(title, sub, showReplay) {
        if (wordsPanelTitle) wordsPanelTitle.textContent = title;
        if (wordsPanelSub) wordsPanelSub.textContent = sub;
        if (wordsPanelReplay) {
            wordsPanelReplay.hidden = !showReplay;
            wordsPanelReplay.textContent = 'Replay';
        }
    }

    function fillWordsPanel(kind) {
        wordsPanelMode = 'list';
        reviewReplayHandler = null;
        openWordsKind = kind;
        const isMain = kind === 'main';
        const map = isMain ? learnedMain : learnedBonus;
        setWordsPanelChrome(
            isMain ? 'Main words' : 'Bonus words',
            'Current run first · scroll for previous',
            false
        );
        if (!wordsPanelList) return;

        const byDate = new Map();
        const byLevel = new Map();
        eachLearnedMeta(map, (word, meta) => {
            if (isDateMeta(meta)) {
                if (!byDate.has(meta)) byDate.set(meta, []);
                byDate.get(meta).push(word);
                return;
            }
            const lvl = Number(meta) || 1;
            if (!byLevel.has(lvl)) byLevel.set(lvl, []);
            byLevel.get(lvl).push(word);
        });

        // Always surface the active level / daily row first (even if empty)
        const activeDateKey = playMode === 'daily' && dailyChallenge && dailyChallenge.dateKey
            ? dailyChallenge.dateKey
            : null;
        const activeLevel = playMode === 'daily' ? null : currentLevel;
        if (activeDateKey && !byDate.has(activeDateKey)) byDate.set(activeDateKey, []);
        if (activeLevel != null && !byLevel.has(activeLevel)) byLevel.set(activeLevel, []);

        if (!byDate.size && !byLevel.size) {
            wordsPanelList.innerHTML = isMain
                ? '<span class="bonus-empty">Solve board words to learn them here. They stay for revision after levels.</span>'
                : '<span class="bonus-empty">Find extra words for coins. They stay here for meaning revision.</span>';
            return;
        }

        function dateSectionHtml(key) {
            const words = (byDate.get(key) || []).slice().sort();
            const isCurrent = isCurrentMeta(key);
            const chips = words.length
                ? words.map(w => chipHtml(w, kind, key)).join('')
                : `<span class="bonus-empty">${isMain ? 'No main words yet for this day.' : 'No bonus words yet for this day.'}</span>`;
            return `
                <section class="words-level-group${isCurrent ? ' is-current' : ''}" data-current="${isCurrent ? '1' : '0'}">
                    <div class="words-level-label">
                        <span>${formatDateGroupLabel(key)}</span>
                        ${isCurrent ? '<em>Playing</em>' : ''}
                        <b>${words.length}</b>
                    </div>
                    <div class="words-level-chips">${chips}</div>
                </section>
            `;
        }

        function levelSectionHtml(level) {
            const words = (byLevel.get(level) || []).slice().sort();
            const isCurrent = isCurrentMeta(level);
            const chips = words.length
                ? words.map(w => chipHtml(w, kind, level)).join('')
                : `<span class="bonus-empty">${isMain ? 'No main words yet for this level.' : 'No bonus words yet for this level.'}</span>`;
            return `
                <section class="words-level-group${isCurrent ? ' is-current' : ''}" data-current="${isCurrent ? '1' : '0'}">
                    <div class="words-level-label">
                        <span>Level ${level}</span>
                        ${isCurrent ? '<em>This level</em>' : ''}
                        <b>${words.length}</b>
                    </div>
                    <div class="words-level-chips">${chips}</div>
                </section>
            `;
        }

        const sections = [];
        if (activeDateKey) {
            sections.push(dateSectionHtml(activeDateKey));
            [...byDate.keys()]
                .filter(key => key !== activeDateKey)
                .sort((a, b) => b.localeCompare(a))
                .forEach(key => sections.push(dateSectionHtml(key)));
            [...byLevel.keys()]
                .sort((a, b) => b - a)
                .forEach(level => sections.push(levelSectionHtml(level)));
        } else {
            if (activeLevel != null) sections.push(levelSectionHtml(activeLevel));
            [...byLevel.keys()]
                .filter(level => level !== activeLevel)
                .sort((a, b) => b - a)
                .forEach(level => sections.push(levelSectionHtml(level)));
            [...byDate.keys()]
                .sort((a, b) => b.localeCompare(a))
                .forEach(key => sections.push(dateSectionHtml(key)));
        }

        wordsPanelList.innerHTML = sections.join('');
        wordsPanelList.scrollTop = 0;
    }

    function openWordsPanel(kind) {
        if (!wordsPanelOverlay) return;
        fillWordsPanel(kind);
        wordsPanelOverlay.classList.add('show');
        wordsPanelOverlay.setAttribute('aria-hidden', 'false');
        if (wordsPanelList) wordsPanelList.scrollTop = 0;
    }

    function openCompletionReview(meta, title, onReplay) {
        if (!wordsPanelOverlay || !wordsPanelList) return;
        wordsPanelMode = 'review';
        reviewReplayHandler = typeof onReplay === 'function' ? onReplay : null;
        openWordsKind = 'main';
        const { main, bonus } = resolveClearedWords(meta);
        setWordsPanelChrome(
            title,
            'Words that cleared this run · tap for meaning',
            Boolean(reviewReplayHandler)
        );
        const mainBlock = main.length
            ? `<p class="words-review-section-label">Main · ${main.length}</p>
               <div class="words-level-chips">${main.map(w => chipHtml(w, 'main', meta)).join('')}</div>`
            : '<p class="bonus-empty">No main words saved for this clear yet.</p>';
        const bonusBlock = bonus.length
            ? `<p class="words-review-section-label">Bonus · ${bonus.length}</p>
               <div class="words-level-chips">${bonus.map(w => chipHtml(w, 'bonus', meta)).join('')}</div>`
            : '';
        wordsPanelList.innerHTML = `
            <section class="words-level-group is-current">
                ${mainBlock}
                ${bonusBlock}
            </section>
        `;
        wordsPanelOverlay.classList.add('show');
        wordsPanelOverlay.setAttribute('aria-hidden', 'false');
    }

    function closeWordsPanelView() {
        if (!wordsPanelOverlay) return;
        wordsPanelOverlay.classList.remove('show');
        wordsPanelOverlay.setAttribute('aria-hidden', 'true');
        wordsPanelMode = 'list';
        reviewReplayHandler = null;
        if (wordsPanelReplay) wordsPanelReplay.hidden = true;
    }

    function escapeHtml(value) {
        return String(value || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    let meaningAudioUrl = '';

    function renderMeaningBody(bangla, meanings, error) {
        const banglaBlock = bangla
            ? `<div class="meaning-bangla"><span class="lang-tag">বাংলা অর্থ</span><p class="bn-word">${escapeHtml(bangla)}</p></div>`
            : `<div class="meaning-bangla soft"><span class="lang-tag">বাংলা অর্থ</span><p class="bn-word muted">এখন পাওয়া যায়নি</p></div>`;
        if (error && (!meanings || !meanings.length)) {
            return `${banglaBlock}<p class="bonus-empty">${escapeHtml(error)}</p>`;
        }
        return banglaBlock + ((meanings || []).map(item => `
            <article class="meaning-entry">
                <p class="part">${escapeHtml(item.part)}</p>
                <p class="def">${escapeHtml(item.definition)}</p>
                ${item.example ? `<p class="ex">“${escapeHtml(item.example)}”</p>` : ''}
            </article>
        `).join('') || '<p class="bonus-empty">No definition found for this word.</p>');
    }

    async function openMeaning(word, kind) {
        if (!meaningOverlay || !window.LetterLinkDictionary) return;
        const label = kind === 'main' ? 'Main word' : 'Bonus word';
        meaningWordEl.textContent = word;
        meaningKindEl.textContent = label;
        meaningPhoneticEl.textContent = '';
        meaningAudioUrl = '';
        const instantBn = typeof window.LetterLinkDictionary.glossSync === 'function'
            ? window.LetterLinkDictionary.glossSync(word)
            : '';
        meaningBodyEl.innerHTML = renderMeaningBody(instantBn, [], instantBn ? '' : 'Loading…');
        meaningOverlay.classList.add('show');
        meaningOverlay.setAttribute('aria-hidden', 'false');

        const result = await window.LetterLinkDictionary.lookup(word, { details: true });
        if (meaningWordEl.textContent !== word) return;
        meaningPhoneticEl.textContent = result.phonetic || '';
        meaningAudioUrl = result.audio || '';
        meaningBodyEl.innerHTML = renderMeaningBody(
            result.bangla || instantBn,
            result.meanings || [],
            result.error || ''
        );
    }

    function closeMeaning() {
        if (!meaningOverlay) return;
        meaningOverlay.classList.remove('show');
        meaningOverlay.setAttribute('aria-hidden', 'true');
    }

    if (mainWordsCard) mainWordsCard.addEventListener('click', () => openWordsPanel('main'));
    if (bonusWordsCard) bonusWordsCard.addEventListener('click', () => openWordsPanel('bonus'));
    if (closeWordsPanel) closeWordsPanel.addEventListener('click', closeWordsPanelView);
    if (wordsPanelReplay) {
        wordsPanelReplay.addEventListener('click', () => {
            const replay = reviewReplayHandler;
            closeWordsPanelView();
            if (replay) replay();
        });
    }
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
        if (playMode === 'daily') {
            tutorialOverlay.classList.remove('show');
            return;
        }
        const enabled = cfg.enableTutorial !== false;
        tutorialOverlay.classList.toggle('show', enabled && currentLevel === 1 && !tutorialDismissed);
        if (enabled && currentLevel === 1 && !tutorialDismissed) tutorialOverlay.classList.remove('dismissed');
    }

    function beginScreenTransition() {
        fadeAlpha = 0;
        fadeDirection = 1;
        sceneDirty = true;
        startLoop();
    }

    const CELEBRATION_COLORS = ['#FF6F61', '#FFD54F', '#66BB6A', '#42A5F5', '#AB47BC', '#FFFFFF', '#FF8A65'];
    let celebrationTimer = 0;

    function spawnCelebrationPieces(count) {
        if (!celebrationLayer) return;
        const n = Math.max(8, count | 0);
        const frag = document.createDocumentFragment();
        for (let i = 0; i < n; i++) {
            const piece = document.createElement('span');
            piece.className = 'celebration-piece';
            const left = Math.random() * 100;
            const size = 7 + Math.random() * 10;
            const duration = 2.2 + Math.random() * 2.4;
            const delay = Math.random() * 0.35;
            const drift = `${(Math.random() - 0.5) * 140}px`;
            const spin = `${(Math.random() > 0.5 ? 1 : -1) * (220 + Math.random() * 420)}deg`;
            piece.style.left = `${left}%`;
            piece.style.width = `${size}px`;
            piece.style.height = `${size * (0.9 + Math.random() * 0.7)}px`;
            piece.style.background = CELEBRATION_COLORS[i % CELEBRATION_COLORS.length];
            piece.style.setProperty('--drift', drift);
            piece.style.setProperty('--spin', spin);
            piece.style.animationDuration = `${duration}s`;
            piece.style.animationDelay = `${delay}s`;
            piece.addEventListener('animationend', () => piece.remove(), { once: true });
            frag.appendChild(piece);
        }
        celebrationLayer.appendChild(frag);
    }

    function stopCelebrationBatch() {
        if (celebrationTimer) {
            clearInterval(celebrationTimer);
            celebrationTimer = 0;
        }
        if (celebrationLayer) celebrationLayer.innerHTML = '';
    }

    function startCelebrationBatch() {
        stopCelebrationBatch();
        const burst = heatSave ? 28 : (lowPowerDevice ? 46 : 70);
        const tick = heatSave ? 18 : (lowPowerDevice ? 28 : 36);
        spawnCelebrationPieces(burst);
        spawnConfetti();
        spawnSparkles(STAGE_W * 0.5, STAGE_H * 0.38);
        playAssetSound('complete_sfx', () => playPop(880));
        haptic([18, 40, 22, 40, 36]);
        celebrationTimer = window.setInterval(() => {
            if (!completionOverlay || !completionOverlay.classList.contains('show')) {
                stopCelebrationBatch();
                return;
            }
            spawnCelebrationPieces(tick);
        }, 700);
    }

    function hideCompletionOverlay() {
        stopCelebrationBatch();
        if (completionOverlay) completionOverlay.classList.remove('show');
    }

    function buildCompletionCopy() {
        if (playMode === 'daily' && dailyChallenge) {
            const already = dailyCompletedKeys.has(dailyChallenge.dateKey);
            return {
                heading: already ? 'Daily done!' : 'Daily cleared!',
                coinsText: already
                    ? `Replay complete · ${coinsEarnedThisLevel} coins`
                    : `Brutal win · ${coinsEarnedThisLevel} coins · ${ANSWERS.length} words`,
                nextText: 'Back to Campaign'
            };
        }
        return {
            heading: Math.random() < .5 ? 'Great!' : 'Amazing!',
            coinsText: `You earned ${coinsEarnedThisLevel} coins this level!`,
            nextText: currentLevel >= 150 ? 'World Map' : 'Next Level'
        };
    }

    function grantLevelClearRewards() {
        if (playMode === 'daily' && dailyChallenge) {
            const already = dailyCompletedKeys.has(dailyChallenge.dateKey);
            const reward = already ? levelCompletionReward : dailyReward;
            coins += reward;
            coinsEarnedThisLevel += reward;
            dailyCompletedKeys.add(dailyChallenge.dateKey);
            rememberClearedRun(dailyChallenge.dateKey, ANSWERS, [...bonusWords]);
            return {
                heading: already ? 'Daily done!' : 'Daily cleared!',
                coinsText: already
                    ? `Replay complete · ${coinsEarnedThisLevel} coins`
                    : `Brutal win · ${coinsEarnedThisLevel} coins · ${ANSWERS.length} words`,
                nextText: 'Back to Campaign'
            };
        }
        coins += levelCompletionReward;
        coinsEarnedThisLevel += levelCompletionReward;
        if (currentLevel < 150) highestUnlockedLevel = Math.max(highestUnlockedLevel, currentLevel + 1);
        rememberClearedRun(currentLevel, ANSWERS, [...bonusWords]);
        return buildCompletionCopy();
    }

    function showCompletionModal(copy) {
        if (!copy) copy = buildCompletionCopy();
        completionHeading.textContent = copy.heading;
        completionCoins.textContent = copy.coinsText;
        nextLevelButton.textContent = copy.nextText;
        if (playMode === 'daily') syncDailyCard();
        updateCoins();
        renderLevelMap();
        const mainForModal = ANSWERS.slice().sort((a, b) => a.localeCompare(b));
        const bonusForModal = [...bonusWords].sort((a, b) => a.localeCompare(b));
        completionOverlay.classList.add('show');
        populateCompletionWordLists(mainForModal, bonusForModal);
        startCelebrationBatch();
    }

    function maybeFinishLevel(options = {}) {
        if (!wordRows.length || !wordRows.every(r => r.filled) || completionPending || levelComplete) return;
        completionPending = true;
        levelComplete = true;
        // Award + persist before the settle delay so a kill/resume cannot re-grant coins.
        const copy = grantLevelClearRewards();
        saveProgress();
        const delay = options.immediate ? 0 : COMPLETION_DELAY_MS;
        setTimeout(async () => {
            completionPending = false;
            showCompletionModal(copy);
            await saveProgress();
        }, delay);
    }

    function resumeCompletionIfNeeded() {
        if (completionPending) return;
        if (levelComplete) {
            if (completionOverlay && !completionOverlay.classList.contains('show')) {
                showCompletionModal(buildCompletionCopy());
            }
            return;
        }
        if (wordRows.length && wordRows.every(r => r.filled)) {
            maybeFinishLevel({ immediate: true });
        }
    }

    function refreshCrosswordRows() {
        let dirty = false;
        let gained = 0;
        const newly = [];
        for (const candidate of wordRows) {
            if (!candidate.letters.every(letter => letter.filled)) continue;
            const wasNew = !candidate.filled;
            candidate.filled = true;
            foundWords.add(candidate.word);
            if (wasNew) {
                newly.push(candidate.word);
                const amount = wordCoinReward(candidate.word);
                coins += amount;
                coinsEarnedThisLevel += amount;
                gained += amount;
                dirty = true;
            }
            if (rememberLearned(learnedMain, candidate.word, learningMetaKey())) {
                dirty = true;
            }
        }
        if (dirty) {
            coinCountEl.textContent = String(coins);
            renderWordsCard();
            saveProgress();
        }
        return { newly, gained };
    }

    function fillCrosswordCell(letter, staggerIndex = 0) {
        const linked = letter.sharedGroup || [letter];
        let changed = false;
        for (const cell of linked) {
            if (cell.filled) continue;
            cell.filled = true;
            cell.animating = true;
            cell.animT = -staggerIndex * .08;
            cell.fly = { x: WHEEL_CX, y: WHEEL_CY - 240, t: 0 };
            changed = true;
        }
        return changed;
    }

    function fillAnswerRow(row) {
        if (!row || row.filled) return { filled: false, newly: [], gained: 0 };
        row.letters.forEach((letter, i) => {
            fillCrosswordCell(letter, i);
            setTimeout(() => playAssetSound('pop_sfx', () => playPop(520 + i * 35)), i * 70);
        });
        const result = refreshCrosswordRows();
        maybeFinishLevel();
        return { filled: true, newly: result.newly, gained: result.gained };
    }

    function revealOneLetter() {
        if (
            levelComplete || completionPending ||
            mapOverlay.classList.contains('show') || settingsOverlay.classList.contains('show') ||
            (dailyCalendarOverlay && dailyCalendarOverlay.classList.contains('show'))
        ) return;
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
        sceneDirty = true;
        startLoop();
        playHintSound();
        showToast('A letter revealed!');
        maybeFinishLevel();
    }

    function revealOneWord() {
        if (
            levelComplete || completionPending ||
            mapOverlay.classList.contains('show') || settingsOverlay.classList.contains('show') ||
            (dailyCalendarOverlay && dailyCalendarOverlay.classList.contains('show'))
        ) return;
        const emptyRows = wordRows.filter(row => !row.filled);
        if (!emptyRows.length) {
            showToast('No words left to reveal');
            return;
        }
        if (!spendCoins(revealCost)) return;
        const row = emptyRows[Math.floor(Math.random() * emptyRows.length)];
        const { gained } = fillAnswerRow(row);
        showToast(gained
            ? `Revealed: ${row.word} · +${gained} coin${gained === 1 ? '' : 's'}`
            : `Revealed: ${row.word}`);
        spawnSparkles(WHEEL_CX, row.letters[0].y + 24);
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
                const completed = isLevelCompleted(level);
                button.className = `level-choice ${unlocked ? 'unlocked' : 'locked'}${completed ? ' completed' : ''}${level === currentLevel && playMode !== 'daily' ? ' current' : ''}`;
                if (unlocked) {
                    button.innerHTML = completed
                        ? `${level}<small>DONE</small>`
                        : String(level);
                } else {
                    button.textContent = '🔒';
                }
                button.disabled = !unlocked;
                if (unlocked) {
                    button.addEventListener('click', () => {
                        if (completed) {
                            closeLevelMap();
                            openCompletionReview(level, `Level ${level}`, () => selectLevel(level, { fresh: true }));
                            return;
                        }
                        selectLevel(level);
                    });
                }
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
        hideCompletionOverlay();
        feedbackToast.classList.remove('show');
    }

    async function selectLevel(level, options = {}) {
        if (level < 1 || level > highestUnlockedLevel || level > 150) return;
        const forceFresh = Boolean(options.fresh);
        captureRunProgress();
        playMode = 'campaign';
        dailyChallenge = null;
        beginScreenTransition();
        currentLevel = level;
        tutorialDismissed = level !== 1;
        suppressRunCapture = true;
        resetLevelState();
        applyLevelDefinition(level);
        if (forceFresh) {
            runProgress.delete(`L:${level}`);
        } else {
            restoreRunProgress();
            resumeCompletionIfNeeded();
        }
        suppressRunCapture = false;
        showTutorialForLevel();
        closeLevelMap();
        await saveProgress();
    }

    async function startDailyChallenge(dateOrKey, options = {}) {
        if (typeof getDailyChallenge !== 'function') return;
        const forceFresh = Boolean(options.fresh);
        let dateArg = dateOrKey;
        let key = typeof dateKeyFromDate === 'function' ? dateKeyFromDate() : '';
        if (typeof dateOrKey === 'string' && DATE_KEY_RE.test(dateOrKey)) {
            const [y, m, d] = dateOrKey.split('-').map(Number);
            dateArg = new Date(y, m - 1, d);
            key = dateOrKey;
        } else if (dateOrKey instanceof Date) {
            key = dateKeyFromDate(dateOrKey);
        }
        const todayKey = typeof dateKeyFromDate === 'function' ? dateKeyFromDate() : key;
        if (key && todayKey && key > todayKey) {
            showToast('That day is locked');
            return;
        }
        captureRunProgress();
        dailyChallenge = getDailyChallenge(dateArg);
        playMode = 'daily';
        tutorialDismissed = true;
        tutorialOverlay.classList.remove('show');
        beginScreenTransition();
        suppressRunCapture = true;
        resetLevelState();
        applyLevelDefinition(currentLevel);
        if (forceFresh) {
            runProgress.delete(`D:${dailyChallenge.dateKey}`);
        } else {
            restoreRunProgress();
            resumeCompletionIfNeeded();
        }
        suppressRunCapture = false;
        closeLevelMap();
        settingsOverlay.classList.remove('show');
        hideCompletionOverlay();
        closeDailyCalendar();
        showToast(`Daily · ${dailyChallenge.dateLabel} · ${dailyChallenge.words.length} words`);
        syncDailyCard();
        await saveProgress();
    }
    window.LetterLinkStartDaily = startDailyChallenge;

    function openLevelMap() {
        renderLevelMap();
        mapOverlay.classList.add('show');
        mapOverlay.setAttribute('aria-hidden', 'false');
    }

    function closeLevelMap() {
        mapOverlay.classList.remove('show');
        mapOverlay.setAttribute('aria-hidden', 'true');
    }

    if (levelDisplay) {
        levelDisplay.addEventListener('click', openLevelMap);
    }
    mapButton.addEventListener('click', openLevelMap);
    closeMapButton.addEventListener('click', closeLevelMap);
    mapOverlay.addEventListener('click', e => {
        if (e.target === mapOverlay) closeLevelMap();
    });

    function shuffleLetters() {
        if (
            levelComplete || completionPending || dragging || shuffleActive ||
            mapOverlay.classList.contains('show') || settingsOverlay.classList.contains('show') ||
            (meaningOverlay && meaningOverlay.classList.contains('show')) ||
            (wordsPanelOverlay && wordsPanelOverlay.classList.contains('show')) ||
            (dailyCalendarOverlay && dailyCalendarOverlay.classList.contains('show'))
        ) return;
        shuffleStart = shuffleRotation;
        const steps = 1 + Math.floor(Math.random() * (LETTERS.length - 1));
        shuffleTarget = shuffleStart + steps * Math.PI * 2 / LETTERS.length;
        shuffleElapsed = 0;
        shuffleDuration = 0.55 / Math.max(0.25, Number(cfg.shuffleAnimationSpeed) || 1);
        shuffleActive = true;
        letterPosDirty = true;
        sceneDirty = true;
        startLoop();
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
        if (playMode === 'daily') {
            captureRunProgress();
            playMode = 'campaign';
            dailyChallenge = null;
            beginScreenTransition();
            tutorialDismissed = currentLevel !== 1;
            suppressRunCapture = true;
            resetLevelState();
            applyLevelDefinition(currentLevel);
            restoreRunProgress();
            resumeCompletionIfNeeded();
            suppressRunCapture = false;
            showTutorialForLevel();
            hideCompletionOverlay();
            await saveProgress();
            syncDailyCard();
            showToast('Back to campaign');
            return;
        }
        if (currentLevel >= 150) {
            hideCompletionOverlay();
            openLevelMap();
            await saveProgress();
            return;
        }
        captureRunProgress();
        beginScreenTransition();
        currentLevel = Math.min(150, currentLevel + 1);
        highestUnlockedLevel = Math.max(highestUnlockedLevel, currentLevel);
        tutorialDismissed = currentLevel !== 1;
        suppressRunCapture = true;
        resetLevelState();
        applyLevelDefinition(currentLevel);
        restoreRunProgress();
        resumeCompletionIfNeeded();
        suppressRunCapture = false;
        showTutorialForLevel();
        await saveProgress();
    }
    nextLevelButton.addEventListener('click', resetForNextLevel);

    const hapticsToggle = document.getElementById('haptics-toggle');

    function syncVolumeControls() {
        masterVolumeSlider.value = String(Math.round(masterVolume * 100));
        sfxVolumeSlider.value = String(Math.round(sfxVolume * 100));
        masterVolumeValue.textContent = `${masterVolumeSlider.value}%`;
        sfxVolumeValue.textContent = `${sfxVolumeSlider.value}%`;
        if (hapticsToggle) hapticsToggle.checked = hapticsEnabled;
    }

    const dailyChallengeButton = document.getElementById('daily-challenge-button');
    const dailyCardDay = document.getElementById('daily-card-day');
    const dailyCalGrid = document.getElementById('daily-cal-grid');
    const dailyCalMonthLabel = document.getElementById('daily-cal-month-label');
    const closeDailyCalendarButton = document.getElementById('close-daily-calendar');
    const dailyCalPrev = document.getElementById('daily-cal-prev');
    const dailyCalNext = document.getElementById('daily-cal-next');
    const MONTH_NAMES_SHORT = MONTH_SHORT || ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
        'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    function shiftDateKey(key, deltaDays) {
        if (typeof dateKeyFromDate !== 'function' || !DATE_KEY_RE.test(key)) return key;
        const [y, m, d] = key.split('-').map(Number);
        const dt = new Date(y, m - 1, d);
        dt.setDate(dt.getDate() + deltaDays);
        return dateKeyFromDate(dt);
    }

    function computeDailyStreak() {
        if (typeof dateKeyFromDate !== 'function' || !dailyCompletedKeys.size) return 0;
        let cursor = dateKeyFromDate();
        if (!dailyCompletedKeys.has(cursor)) cursor = shiftDateKey(cursor, -1);
        let streak = 0;
        while (dailyCompletedKeys.has(cursor)) {
            streak += 1;
            cursor = shiftDateKey(cursor, -1);
            if (streak > 4000) break;
        }
        return streak;
    }

    function syncDailyStreakLabel() {
        const streakEl = document.getElementById('daily-streak-label');
        if (!streakEl) return;
        const streak = computeDailyStreak();
        if (streak > 0) {
            streakEl.hidden = false;
            streakEl.textContent = streak === 1 ? 'Streak 1 day' : `Streak ${streak} days`;
        } else {
            streakEl.hidden = true;
            streakEl.textContent = '';
        }
    }

    function syncDailyCard() {
        if (!dailyCardDay || typeof dateKeyFromDate !== 'function') return;
        const key = dateKeyFromDate();
        const dayNum = Number(String(key).slice(-2)) || 1;
        const mon = MONTH_NAMES_SHORT[Number(String(key).slice(5, 7)) - 1] || '';
        dailyCardDay.textContent = mon ? `${dayNum} ${mon}` : String(dayNum);
        const streak = computeDailyStreak();
        if (dailyChallengeButton) {
            dailyChallengeButton.classList.toggle('is-active', playMode === 'daily');
            const label = typeof formatDateLabel === 'function' ? formatDateLabel(key) : key;
            const streakBit = streak > 0 ? ` · streak ${streak}` : '';
            dailyChallengeButton.title = dailyCompletedKeys.has(key)
                ? `Daily Challenge ${label} · cleared${streakBit} · open calendar`
                : `Daily Challenge ${label}${streakBit} · open calendar`;
            dailyChallengeButton.setAttribute(
                'aria-label',
                dailyCompletedKeys.has(key)
                    ? `Open daily calendar, today cleared${streakBit}`
                    : `Open daily calendar${streakBit}`
            );
        }
        syncDailyStreakLabel();
    }

    function syncCalendarNavButtons() {
        const now = new Date();
        const atToday = monthIndex(calendarView.year, calendarView.month) >= monthIndex(now.getFullYear(), now.getMonth());
        if (dailyCalPrev) {
            dailyCalPrev.disabled = false;
            dailyCalPrev.setAttribute('aria-disabled', 'false');
        }
        if (dailyCalNext) {
            dailyCalNext.disabled = atToday;
            dailyCalNext.setAttribute('aria-disabled', atToday ? 'true' : 'false');
        }
    }

    function renderDailyCalendar() {
        if (!dailyCalGrid || !dailyCalMonthLabel || typeof dateKeyFromDate !== 'function') return;
        const { year, month } = calendarView;
        const monShort = MONTH_NAMES_SHORT[month] || '';
        dailyCalMonthLabel.textContent = `${monShort} ${year}`;
        const todayKey = dateKeyFromDate();
        const firstDow = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const cells = [];
        for (let i = 0; i < firstDow; i++) {
            cells.push('<button type="button" class="daily-cal-day empty" tabindex="-1" aria-hidden="true"></button>');
        }
        for (let day = 1; day <= daysInMonth; day++) {
            const key = dateKeyFromDate(new Date(year, month, day));
            const isToday = key === todayKey;
            const isFuture = key > todayKey;
            const isDone = dailyCompletedKeys.has(key);
            let status = 'miss';
            let tag = 'Play';
            if (isFuture) {
                status = 'locked';
                tag = 'Soon';
            } else if (isDone) {
                status = 'done';
                tag = 'Words';
            }
            const cls = ['daily-cal-day', status, isToday ? 'today' : ''].filter(Boolean).join(' ');
            const disabled = isFuture ? ' disabled' : '';
            const nice = typeof formatDateLabel === 'function' ? formatDateLabel(key) : key;
            cells.push(
                `<button type="button" class="${cls}" data-date="${key}"${disabled} aria-label="${nice} ${tag}">` +
                `<span>${day}</span><small>${monShort}</small></button>`
            );
        }
        // Always 6 weeks so month changes don't shift the nav arrows.
        while (cells.length < 42) {
            cells.push('<button type="button" class="daily-cal-day empty" tabindex="-1" aria-hidden="true"></button>');
        }
        dailyCalGrid.innerHTML = cells.join('');
        syncCalendarNavButtons();
    }

    function openDailyCalendar() {
        if (!dailyCalendarOverlay) return;
        const now = new Date();
        calendarView = { year: now.getFullYear(), month: now.getMonth() };
        renderDailyCalendar();
        syncDailyStreakLabel();
        dailyCalendarOverlay.classList.add('show');
        dailyCalendarOverlay.setAttribute('aria-hidden', 'false');
    }

    function closeDailyCalendar() {
        if (!dailyCalendarOverlay) return;
        dailyCalendarOverlay.classList.remove('show');
        dailyCalendarOverlay.setAttribute('aria-hidden', 'true');
    }

    if (dailyChallengeButton) {
        dailyChallengeButton.addEventListener('click', () => {
            openDailyCalendar();
        });
    }
    if (closeDailyCalendarButton) {
        closeDailyCalendarButton.addEventListener('click', closeDailyCalendar);
    }
    if (dailyCalendarOverlay) {
        dailyCalendarOverlay.addEventListener('click', e => {
            if (e.target === dailyCalendarOverlay) closeDailyCalendar();
        });
    }
    if (dailyCalPrev) {
        dailyCalPrev.addEventListener('click', () => {
            calendarView.month -= 1;
            if (calendarView.month < 0) {
                calendarView.month = 11;
                calendarView.year -= 1;
            }
            renderDailyCalendar();
        });
    }
    if (dailyCalNext) {
        dailyCalNext.addEventListener('click', () => {
            const now = new Date();
            if (monthIndex(calendarView.year, calendarView.month) >= monthIndex(now.getFullYear(), now.getMonth())) return;
            calendarView.month += 1;
            if (calendarView.month > 11) {
                calendarView.month = 0;
                calendarView.year += 1;
            }
            renderDailyCalendar();
        });
    }
    if (dailyCalGrid) {
        dailyCalGrid.addEventListener('click', e => {
            const btn = e.target.closest('.daily-cal-day');
            if (!btn || btn.classList.contains('empty') || btn.classList.contains('locked') || btn.disabled) return;
            const key = btn.getAttribute('data-date');
            if (!key || !DATE_KEY_RE.test(key)) return;
            if (btn.classList.contains('done') || dailyCompletedKeys.has(key)) {
                closeDailyCalendar();
                openCompletionReview(key, formatDateGroupLabel(key), () => startDailyChallenge(key, { fresh: true }));
                return;
            }
            startDailyChallenge(key);
        });
    }
    syncDailyCard();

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
    if (hapticsToggle) {
        hapticsToggle.addEventListener('change', () => {
            hapticsEnabled = Boolean(hapticsToggle.checked);
            if (hapticsEnabled) haptic(12);
            scheduleAudioPreferenceSave();
        });
    }
    const privacyOverlay = document.getElementById('privacy-overlay');
    const privacyFrame = document.getElementById('privacy-frame');
    const closePrivacyButton = document.getElementById('close-privacy-button');
    function openPrivacyPolicy() {
        if (!privacyOverlay) return;
        if (privacyFrame && privacyFrame.getAttribute('src') !== 'privacy-policy.html') {
            privacyFrame.setAttribute('src', 'privacy-policy.html');
        }
        privacyOverlay.classList.add('show');
        privacyOverlay.setAttribute('aria-hidden', 'false');
    }
    function closePrivacyPolicy() {
        if (!privacyOverlay) return;
        privacyOverlay.classList.remove('show');
        privacyOverlay.setAttribute('aria-hidden', 'true');
    }
    if (privacyPolicyButton) privacyPolicyButton.addEventListener('click', openPrivacyPolicy);
    if (closePrivacyButton) closePrivacyButton.addEventListener('click', closePrivacyPolicy);
    if (privacyOverlay) {
        privacyOverlay.addEventListener('click', (e) => {
            if (e.target === privacyOverlay) closePrivacyPolicy();
        });
    }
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

    function overlaysBlockingInput() {
        return (window.LetterLinkUpdate && typeof window.LetterLinkUpdate.isOpen === 'function' && window.LetterLinkUpdate.isOpen())
            || (window.LetterLinkBack && typeof window.LetterLinkBack.isOpen === 'function' && window.LetterLinkBack.isOpen())
            || mapOverlay.classList.contains('show')
            || settingsOverlay.classList.contains('show')
            || (privacyOverlay && privacyOverlay.classList.contains('show'))
            || (meaningOverlay && meaningOverlay.classList.contains('show'))
            || (wordsPanelOverlay && wordsPanelOverlay.classList.contains('show'))
            || (dailyCalendarOverlay && dailyCalendarOverlay.classList.contains('show'))
            || completionOverlay.classList.contains('show');
    }

    function closeTopOverlay() {
        if (window.LetterLinkUpdate && typeof window.LetterLinkUpdate.isOpen === 'function' && window.LetterLinkUpdate.isOpen()) {
            window.LetterLinkUpdate.hideUpdateOffer();
            return true;
        }
        if (window.LetterLinkBack && typeof window.LetterLinkBack.isOpen === 'function' && window.LetterLinkBack.isOpen()) {
            window.LetterLinkBack.hideExitConfirm();
            return true;
        }
        if (privacyOverlay && privacyOverlay.classList.contains('show')) {
            closePrivacyPolicy();
            return true;
        }
        if (meaningOverlay && meaningOverlay.classList.contains('show')) {
            if (typeof closeMeaning === 'function') closeMeaning();
            return true;
        }
        if (wordsPanelOverlay && wordsPanelOverlay.classList.contains('show')) {
            if (typeof closeWordsPanelView === 'function') closeWordsPanelView();
            return true;
        }
        if (dailyCalendarOverlay && dailyCalendarOverlay.classList.contains('show')) {
            closeDailyCalendar();
            return true;
        }
        if (settingsOverlay.classList.contains('show')) {
            settingsOverlay.classList.remove('show');
            resetConfirmation.classList.remove('show');
            return true;
        }
        if (mapOverlay.classList.contains('show')) {
            closeLevelMap();
            return true;
        }
        return false;
    }

    window.LetterLinkCloseTopOverlay = closeTopOverlay;

    function submitWord() {
        const word = currentWord();
        selectedIndices = [];
        if (word.length < 2 || (word.length === 2 && !BONUS_DICTIONARY.has(word) && !ANSWERS.includes(word))) {
            preview.textContent = '';
            return;
        }

        const row = wordRows.find(r => r.word === word && !r.filled);
        if (row) {
            const { gained } = fillAnswerRow(row);
            showToast(`+${gained} coin${gained === 1 ? '' : 's'} · ${word}`, 'success');
            spawnSparkles(WHEEL_CX, 860);
            haptic(14);
            preview.textContent = '';
        } else if (foundWords.has(word)) {
            const existingRow = wordRows.find(r => r.word === word);
            if (existingRow) existingRow.flashT = 0.4;
            showToast('Already found', 'info');
            fadePreview();
            haptic(8);
        } else if (BONUS_DICTIONARY.has(word)) {
            if (bonusWords.has(word)) {
                showToast('Bonus already found', 'info');
                haptic(8);
            } else {
                bonusWords.add(word);
                rememberLearned(learnedBonus, word, learningMetaKey());
                const gained = awardWordCoins(word);
                renderWordsCard();
                saveProgress();
                showToast(`Bonus +${gained} · ${word}`, 'bonus');
                spawnSparkles(WHEEL_CX, 830);
                playAssetSound('bonus_sfx', () => playPop(760));
                haptic([10, 36, 16]);
            }
            preview.textContent = '';
        } else {
            shakePreview();
            showToast('Not a word', 'error');
            playAssetSound('invalid_sfx', playError);
            haptic(28);
        }
    }

    function onKeyDown(e) {
        if (e.key === 'Escape') {
            if (closeTopOverlay()) {
                e.preventDefault();
                return;
            }
            if (dragging || selectedIndices.length) {
                e.preventDefault();
                cancelDrag();
                return;
            }
            if (window.LetterLinkBack && typeof window.LetterLinkBack.showExitConfirm === 'function') {
                e.preventDefault();
                window.LetterLinkBack.showExitConfirm();
            }
            return;
        }

        if (overlaysBlockingInput() || levelComplete || completionPending || shuffleActive) return;
        const tag = e.target && e.target.tagName ? e.target.tagName : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable)) {
            return;
        }

        if (e.key === 'Enter') {
            if (!selectedIndices.length) return;
            e.preventDefault();
            dragging = false;
            pointerPos = null;
            sceneDirty = true;
            startLoop();
            submitWord();
            return;
        }
        if (e.key === 'Backspace') {
            if (!selectedIndices.length) return;
            e.preventDefault();
            selectedIndices.pop();
            updatePreview();
            sceneDirty = true;
            startLoop();
            return;
        }

        const ch = e.key.length === 1 ? e.key.toUpperCase() : '';
        if (!/^[A-Z]$/.test(ch)) return;
        let idx = -1;
        for (let i = 0; i < LETTERS.length; i++) {
            if (LETTERS[i] === ch && selectedIndices.indexOf(i) < 0) {
                idx = i;
                break;
            }
        }
        if (idx < 0) {
            haptic(12);
            return;
        }
        e.preventDefault();
        dismissTutorial();
        selectedIndices.push(idx);
        updatePreview();
        playLetterTick(selectedIndices.length);
        sceneDirty = true;
        startLoop();
    }
    window.addEventListener('keydown', onKeyDown);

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
        const count = heatSave ? 8 : 24;
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 70 + Math.random() * 180;
            particles.push({
                kind: 'sparkle',
                x, y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life: .35 + Math.random() * .3,
                maxLife: .7,
                size: 4 + Math.random() * 8,
                color: colors[i % colors.length]
            });
        }
        sceneDirty = true;
        startLoop();
    }

    function spawnConfetti() {
        const colors = ['#FF6F61', '#FFD54F', '#66BB6A', '#42A5F5', '#AB47BC', '#FFFFFF'];
        const count = heatSave ? 28 : (lowPowerDevice ? 70 : 140);
        for (let i = 0; i < count; i++) {
            const life = (heatSave ? 1.4 : 2.3) + Math.random() * (heatSave ? 0.8 : 1.5);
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
                flutter: heatSave ? 0 : (24 + Math.random() * 60)
            });
        }
        sceneDirty = true;
        startLoop();
    }

    function drawParticles(dt) {
        if (!particles.length) return;
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.life -= dt;
            if (p.life <= 0) {
                const last = particles.pop();
                if (i < particles.length) particles[i] = last;
                continue;
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.kind === 'confetti') {
                p.vy += 180 * dt;
                if (!heatSave) {
                    p.phase += dt * 6;
                    p.x += Math.sin(p.phase) * p.flutter * dt;
                }
                p.spin += dt * (heatSave ? 4 : 8);
            } else {
                p.vy += 70 * dt;
            }
            const alpha = Math.min(1, p.life / Math.min(.25, p.maxLife));
            ctx.globalAlpha = alpha;
            ctx.fillStyle = p.color;
            if (p.kind === 'confetti' && !heatSave) {
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.spin || 0);
                ctx.fillRect(-p.size * .34, -p.size * .58, p.size * .68, p.size * 1.16);
                ctx.restore();
            } else if (p.kind === 'confetti') {
                ctx.fillRect(p.x - p.size * .34, p.y - p.size * .58, p.size * .68, p.size * 1.16);
            } else {
                const s = p.size * 0.55;
                ctx.fillRect(p.x - s, p.y - s, s * 2, s * 2);
            }
        }
        ctx.globalAlpha = 1;
    }

    let bgAnimTime = 0;
    let bgCacheKey = '';
    let bgCacheCanvas = null;
    let bgCacheCtx = null;
    let wheelPlateCache = null;
    let wheelPlateKey = '';
    const bgOrbs = heatSave ? [] : Array.from({ length: lowPowerDevice ? 3 : 6 }, (_, i) => ({
        x: 70 + (i * 91) % 580,
        y: 140 + (i * 167) % 1180,
        r: 70 + (i % 4) * 34,
        speed: 0.22 + (i % 5) * 0.06,
        phase: i * 1.35,
        drift: 36 + (i % 3) * 18
    }));

    function ensureBgCache() {
        if (!bgCacheCanvas) {
            bgCacheCanvas = document.createElement('canvas');
            bgCacheCanvas.width = STAGE_W;
            bgCacheCanvas.height = STAGE_H;
            bgCacheCtx = bgCacheCanvas.getContext('2d', { alpha: false });
            if (bgCacheCtx) {
                bgCacheCtx.imageSmoothingEnabled = true;
                bgCacheCtx.imageSmoothingQuality = 'low';
            }
        }
        return bgCacheCtx;
    }

    function bakeBackgroundCache() {
        const bctx = ensureBgCache();
        if (!bctx) return;
        const wi = worldIndex(currentLevel);
        const colors = WORLD_FALLBACKS[wi];
        const style = levelBackgroundStyle(currentLevel);
        const key = `${playMode}:${currentLevel}:${dailyChallenge && dailyChallenge.dateKey || ''}:${style.assetId}:${worldImageReady[style.assetId] ? 1 : 0}`;
        if (key === bgCacheKey) return;
        bgCacheKey = key;

        const gradient = bctx.createLinearGradient(0, 0, STAGE_W, STAGE_H);
        gradient.addColorStop(0, colors[0]);
        gradient.addColorStop(0.45, colors[1]);
        gradient.addColorStop(1, colors[2]);
        bctx.fillStyle = gradient;
        bctx.fillRect(0, 0, STAGE_W, STAGE_H);

        const img = worldImageCache[style.assetId];
        if (img && worldImageReady[style.assetId]) {
            const zoom = 1.1;
            const drawW = STAGE_W * zoom;
            const drawH = STAGE_H * zoom;
            const dx = (STAGE_W - drawW) / 2;
            const dy = (STAGE_H - drawH) / 2;
            bctx.globalAlpha = 0.92;
            bctx.drawImage(img, dx, dy, drawW, drawH);
            bctx.globalAlpha = 1;
            bctx.fillStyle = `hsla(${style.tint}, 55%, 70%, .12)`;
            bctx.fillRect(0, 0, STAGE_W, STAGE_H);
            bctx.fillStyle = wi === 5 ? 'rgba(20,20,50,.14)' : 'rgba(246,255,237,.12)';
            bctx.fillRect(0, 0, STAGE_W, STAGE_H);
        }

        // Soft vignette baked once — avoids per-frame radial gradients
        const vx = STAGE_W * 0.5;
        const vy = STAGE_H * 0.5;
        const vignette = bctx.createRadialGradient(vx, vy, 240, vx, vy, 980);
        vignette.addColorStop(0, 'rgba(0,0,0,0)');
        vignette.addColorStop(1, 'rgba(10,24,16,0.16)');
        bctx.fillStyle = vignette;
        bctx.fillRect(0, 0, STAGE_W, STAGE_H);
    }

    function drawBackground(dt) {
        bgAnimTime += Math.max(0, dt || 0);
        bakeBackgroundCache();
        if (bgCacheCanvas) {
            ctx.drawImage(bgCacheCanvas, 0, 0);
        } else {
            ctx.fillStyle = '#d7ecd0';
            ctx.fillRect(0, 0, STAGE_W, STAGE_H);
        }

        // Desktop-only light orb accents; skipped on mobile to cut GPU fill rate
        if (!heatSave && bgOrbs.length) {
            const t = bgAnimTime;
            const wi = worldIndex(currentLevel);
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            for (const orb of bgOrbs) {
                const ox = orb.x + Math.sin(t * orb.speed + orb.phase) * orb.drift;
                const oy = orb.y + Math.cos(t * orb.speed * 0.9 + orb.phase) * (orb.drift * 1.25);
                const pulse = 0.6 + Math.sin(t * 0.9 + orb.phase) * 0.25;
                const radius = orb.r * (0.9 + Math.sin(t * 0.45 + orb.phase) * 0.15);
                const glow = ctx.createRadialGradient(ox, oy, 0, ox, oy, radius);
                if (wi === 5) {
                    glow.addColorStop(0, `rgba(170, 200, 255, ${0.18 * pulse})`);
                    glow.addColorStop(0.5, `rgba(100, 130, 230, ${0.07 * pulse})`);
                } else {
                    glow.addColorStop(0, `rgba(255, 255, 235, ${0.18 * pulse})`);
                    glow.addColorStop(0.45, accentRgba(0.08 * pulse));
                }
                glow.addColorStop(1, 'rgba(255,255,255,0)');
                ctx.fillStyle = glow;
                ctx.beginPath();
                ctx.arc(ox, oy, radius, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        }
    }

    function ensureWheelPlate(wr) {
        const key = `${Math.round(wr * 10)}`;
        if (wheelPlateCache && wheelPlateKey === key) return wheelPlateCache;
        wheelPlateKey = key;
        const size = Math.ceil((wr + 42) * 2 + 28);
        const plate = document.createElement('canvas');
        plate.width = size;
        plate.height = size;
        const pctx = plate.getContext('2d');
        if (!pctx) return null;
        const c = size / 2;
        pctx.beginPath();
        pctx.arc(c, c, wr + 42, 0, Math.PI * 2);
        pctx.fillStyle = 'rgba(255,255,255,0.60)';
        if (useCanvasShadows) {
            pctx.shadowColor = 'rgba(34,75,41,0.16)';
            pctx.shadowBlur = 24;
            pctx.shadowOffsetY = 8;
        }
        pctx.fill();
        pctx.shadowColor = 'transparent';
        pctx.strokeStyle = 'rgba(255,255,255,0.74)';
        pctx.lineWidth = 2;
        pctx.stroke();
        wheelPlateCache = plate;
        return plate;
    }

    const fontCache = Object.create(null);
    function cachedFont(px) {
        const key = px | 0;
        return fontCache[key] || (fontCache[key] = `700 ${key}px 'Fredoka', sans-serif`);
    }
    const drawnCellKeys = new Set();

    function drawWordGrid(dt) {
        const fillAccent = accentColor();
        drawnCellKeys.clear();
        for (let ri = 0; ri < wordRows.length; ri++) {
            const row = wordRows[ri];
            if (row.flashT > 0) row.flashT = Math.max(0, row.flashT - dt);
            const flash = row.flashT > 0 ? 0.4 * (row.flashT / 0.4) : 0;
            const letters = row.letters;
            for (let li = 0; li < letters.length; li++) {
                const l = letters[li];
                if (l.animating) {
                    sceneDirty = true;
                    l.animT += dt * 3;
                    if (l.animT >= 1) {
                        l.animT = 1;
                        l.animating = false;
                    }
                }
                const fly = l.fly;
                if (fly) {
                    fly.t = Math.min(1, fly.t + dt * 2.8);
                    if (fly.t >= 1) l.fly = null;
                }

                // Shared crossings share a board cell — draw once per frame.
                const cellId = l.cellX * 1024 + l.cellY;
                if (drawnCellKeys.has(cellId)) continue;
                drawnCellKeys.add(cellId);

                ctx.save();
                const targetCx = l.x + l.w / 2;
                const targetCy = l.y + l.h / 2;
                const flyT = fly ? fly.t : 1;
                const flyEase = 1 - Math.pow(1 - flyT, 3);
                const cx = fly ? fly.x + (targetCx - fly.x) * flyEase : targetCx;
                const cy = fly ? fly.y + (targetCy - fly.y) * flyEase : targetCy;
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
                const flyScale = fly && flyT < 1 ? .72 + .28 * flyEase : 1;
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

                if (useCanvasShadows) {
                    ctx.shadowColor = 'rgba(30,65,34,0.18)';
                    ctx.shadowBlur = 10;
                    ctx.shadowOffsetY = 4;
                }
                if (l.filled && l.animT >= 0) {
                    ctx.fillStyle = fillAccent;
                    ctx.fill();
                    if (flash > 0) {
                        ctx.fillStyle = `rgba(255,255,255,${flash * 0.55})`;
                        ctx.fill();
                    }
                    if (useCanvasShadows) ctx.shadowColor = 'transparent';
                    ctx.strokeStyle = fillAccent;
                    ctx.lineWidth = 2;
                    ctx.stroke();
                    ctx.fillStyle = '#fff';
                    ctx.font = cachedFont(Math.max(13, Math.round(l.w * 0.55)));
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(l.char, 0, 2);
                } else {
                    ctx.fillStyle = 'rgba(255,255,255,0.78)';
                    ctx.fill();
                    if (useCanvasShadows) ctx.shadowColor = 'transparent';
                    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
                    ctx.lineWidth = 2.5;
                    ctx.stroke();
                }
                ctx.restore();
            }
        }
    }

    function drawWheel(dt) {
        if (letterPosDirty || shuffleActive || lastDrawnShuffle !== shuffleRotation) {
            computeLetterPositions();
        }
        const wr = wheelRadius();
        const lr = letterRadius();
        const fs = letterFontSize();

        const plate = ensureWheelPlate(wr);
        if (plate) {
            const half = plate.width / 2;
            ctx.drawImage(plate, WHEEL_CX - half, WHEEL_CY - half);
        } else {
            ctx.save();
            ctx.beginPath();
            ctx.arc(WHEEL_CX, WHEEL_CY, wr + 42, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255,255,255,0.60)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.74)';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.restore();
        }

        const wheelAccent = accentColor();
        const selectedCount = selectedIndices.length;
        if (selectedCount > 0) {
            ctx.save();
            ctx.lineWidth = lineThick();
            ctx.strokeStyle = wheelAccent;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            if (useCanvasShadows) {
                ctx.shadowColor = accentRgba(0.72);
                ctx.shadowBlur = 22;
            }
            ctx.beginPath();
            for (let i = 0; i < selectedCount; i++) {
                const lp = letterPositions[selectedIndices[i]];
                if (i === 0) ctx.moveTo(lp.x, lp.y);
                else ctx.lineTo(lp.x, lp.y);
            }
            if (pointerPos) ctx.lineTo(pointerPos.x, pointerPos.y);
            ctx.stroke();
            ctx.restore();
        }

        const wheelFont = cachedFont(Math.min(fs, Math.round(lr * 1.05)));
        const selectedGlow = selectedCount ? accentRgba(.38) : null;
        let scalesSettling = false;
        for (let i = 0; i < LETTERS.length; i++) {
            const lp = letterPositions[i];
            // Wheel size is tiny (≤8); includes beats allocating a Set every frame.
            let selected = false;
            if (selectedCount) {
                for (let s = 0; s < selectedCount; s++) {
                    if (selectedIndices[s] === i) { selected = true; break; }
                }
            }
            const targetScale = selected ? 1.12 : 1;
            const currentScale = letterVisualScales[i] || 1;
            const nextScale = currentScale + (targetScale - currentScale) * (1 - Math.exp(-Math.max(0, dt) * 18));
            if (Math.abs(nextScale - targetScale) > 0.002) scalesSettling = true;
            letterVisualScales[i] = Math.abs(nextScale - targetScale) <= 0.002 ? targetScale : nextScale;
            const scale = letterVisualScales[i];

            ctx.save();
            ctx.translate(lp.x, lp.y);
            ctx.scale(scale, scale);
            ctx.beginPath();
            ctx.arc(0, 0, lr, 0, Math.PI * 2);
            if (useCanvasShadows) {
                ctx.shadowColor = selected ? selectedGlow : 'rgba(28,56,32,.15)';
                ctx.shadowBlur = selected ? 18 : 9;
                ctx.shadowOffsetY = 5;
            }
            ctx.fillStyle = selected ? wheelAccent : 'rgba(255,255,255,0.92)';
            ctx.fill();
            if (useCanvasShadows) ctx.shadowColor = 'transparent';
            ctx.strokeStyle = selected ? wheelAccent : 'rgba(90,137,83,0.38)';
            ctx.lineWidth = 3;
            ctx.stroke();
            ctx.fillStyle = selected ? '#fff' : '#2E3A2E';
            ctx.font = wheelFont;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(LETTERS[i], 0, 2);
            ctx.restore();
        }
        if (scalesSettling || selectedCount) sceneDirty = true;
    }

    await loadProgress();
    highestUnlockedLevel = Math.max(1, Math.min(150, Math.max(highestUnlockedLevel, currentLevel)));
    currentLevel = Math.max(1, Math.min(highestUnlockedLevel, currentLevel));
    coinCountEl.textContent = String(coins);

    if (pendingActivePlay && pendingActivePlay.mode === 'daily' && typeof getDailyChallenge === 'function') {
        const dateKey = typeof pendingActivePlay.dateKey === 'string' && DATE_KEY_RE.test(pendingActivePlay.dateKey)
            ? pendingActivePlay.dateKey
            : (typeof dateKeyFromDate === 'function' ? dateKeyFromDate() : '');
        if (dateKey) {
            const [y, m, d] = dateKey.split('-').map(Number);
            dailyChallenge = getDailyChallenge(new Date(y, m - 1, d));
            playMode = 'daily';
        }
    } else if (pendingActivePlay && typeof pendingActivePlay.level === 'number') {
        currentLevel = Math.max(1, Math.min(highestUnlockedLevel, pendingActivePlay.level));
        playMode = 'campaign';
        dailyChallenge = null;
    }
    pendingActivePlay = null;

    suppressRunCapture = true;
    applyLevelDefinition(currentLevel);
    restoreRunProgress();
    resumeCompletionIfNeeded();
    suppressRunCapture = false;
    showTutorialForLevel();
    syncVolumeControls();
    syncDailyCard();
    renderLevelMap();
    renderWordsCard();

    window.addEventListener('pagehide', () => { saveProgress(); });

    // --- RAF loop (heat-save idles fully; desktop orbs pulse via ORB_PULSE_MS) ---
    let lastTime = 0;
    let lastFrameTime = 0;
    let rafId = 0;
    let loopRunning = false;
    let orbPulseTimer = 0;

    function sceneNeedsAnim() {
        if (sceneDirty || shuffleActive || dragging || particles.length || fadeDirection !== 0 || layoutDirty) {
            return true;
        }
        for (let i = 0; i < letterVisualScales.length; i++) {
            const scale = letterVisualScales[i];
            if (scale != null && Math.abs(scale - 1) > 0.002) return true;
        }
        for (let ri = 0; ri < wordRows.length; ri++) {
            const row = wordRows[ri];
            if (row.flashT > 0) return true;
            const letters = row.letters;
            for (let li = 0; li < letters.length; li++) {
                const l = letters[li];
                if (l.animating || (l.fly && l.fly.t < 1)) return true;
            }
        }
        // Desktop orbs are pulsed by a low-rate timer (not a permanent 60fps spin).
        return false;
    }

    function gameLoop(timestamp) {
        rafId = 0;
        if (document.hidden) {
            loopRunning = false;
            return;
        }
        loopRunning = true;

        const elapsed = timestamp - lastFrameTime;
        if (elapsed < targetFrameMs - 1) {
            rafId = requestAnimationFrame(gameLoop);
            return;
        }

        const active = sceneNeedsAnim();
        if (!active && heatSave) {
            // Stop the loop entirely while idle — biggest mobile thermal win
            loopRunning = false;
            rafId = 0;
            return;
        }

        const dt = Math.min((timestamp - lastTime) / 1000, MAX_DT);
        lastTime = timestamp;
        lastFrameTime = timestamp;
        sceneDirty = false;

        if (shuffleActive) {
            shuffleElapsed += dt;
            const t = Math.min(1, shuffleElapsed / shuffleDuration);
            const eased = 1 - Math.pow(1 - t, 3);
            shuffleRotation = shuffleStart + (shuffleTarget - shuffleStart) * eased;
            letterPosDirty = true;
            sceneDirty = true;
            if (t >= 1) {
                shuffleRotation = shuffleTarget % (Math.PI * 2);
                shuffleActive = false;
                letterPosDirty = true;
            }
        }
        if (layoutDirty) computeBoxLayout();

        ctx.clearRect(0, 0, STAGE_W, STAGE_H);
        drawBackground(dt);
        drawWordGrid(dt);
        drawParticles(dt);
        drawWheel(dt);
        if (fadeDirection !== 0) {
            fadeAlpha += fadeDirection * dt * 3.2;
            sceneDirty = true;
            if (fadeAlpha >= .72) {
                fadeAlpha = .72;
                fadeDirection = -1;
            } else if (fadeAlpha <= 0) {
                fadeAlpha = 0;
                fadeDirection = 0;
            }
            ctx.fillStyle = `rgba(255,255,255,${fadeAlpha})`;
            ctx.fillRect(0, 0, STAGE_W, STAGE_H);
        }

        rafId = requestAnimationFrame(gameLoop);
    }

    function startLoop() {
        if (loopRunning || rafId) return;
        lastTime = performance.now();
        lastFrameTime = 0;
        sceneDirty = true;
        rafId = requestAnimationFrame(gameLoop);
    }

    // Soft desktop orbs at ~11fps while idle — avoids a permanent 60fps battery drain.
    if (!heatSave && bgOrbs.length) {
        orbPulseTimer = window.setInterval(() => {
            if (document.hidden || dragging || shuffleActive || particles.length || fadeDirection !== 0) return;
            sceneDirty = true;
            startLoop();
        }, ORB_PULSE_MS);
    }

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            saveProgress();
            if (rafId) cancelAnimationFrame(rafId);
            rafId = 0;
            loopRunning = false;
            if (typeof speechSynthesis !== 'undefined') {
                try { speechSynthesis.cancel(); } catch (_) { /* ignore */ }
            }
        } else {
            refreshCanvasMetrics();
            if (typeof window.fitLetterLinkWorld === 'function') window.fitLetterLinkWorld();
            startLoop();
        }
    });

    startLoop();
}

window.runLetterLink = runLetterLink;
