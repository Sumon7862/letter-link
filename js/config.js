/**
 * Tunable Letter Link settings. Saved progress stays backward compatible;
 * missing keys fall back to the defaults below inside game.js.
 */
window.gameConfig = {
    // Logical canvas size — must match <canvas width/height> and scale.js STAGE.
    designWidth: 720,
    designHeight: 1560,

    wheelSize: 100,
    letterFontSize: 100,
    boxSize: 100,
    lineThickness: 4,
    // Reserved for a future background brightness control (not applied yet).
    backgroundBrightness: 100,
    accentColor: '#4CAF50',

    // Economy — word finds pay letter-count coins (main + bonus).
    startingCoins: 100,
    // Legacy key from older builds; unused while letter-count rewards are active.
    bonusCoinReward: 1,
    levelClearReward: 10,
    dailyFirstClearReward: 75,
    hintCost: 25,
    revealCost: 75,

    shuffleAnimationSpeed: 1,
    completionOverlayDelayMs: 600,
    toastDurationMs: 1350,
    // Frame pacing: ~30fps heat-save devices, ~60fps desktop.
    heatSaveFrameMs: 33.5,
    desktopFrameMs: 16.75,
    maxFrameDeltaSeconds: 0.11,
    desktopOrbPulseMs: 90,

    worldAccentColors: {
        forest: '#4CAF50',
        beach: '#24A6A6',
        desert: '#D98935',
        snow: '#63B9D0',
        city: '#6275C8',
        space: '#9164CE',
        meadow: '#82B542',
        garden: '#D65E9B',
        mountain: '#657F91',
        lake: '#278E9B',
        jungle: '#2C9864',
        cave: '#7960AC',
        volcano: '#D84D37',
        ocean: '#2876BC',
        arctic: '#64A5C6',
        canyon: '#C96343'
    },
    masterVolume: 50,
    sfxVolume: 50,
    enableTutorial: true,
    enableHaptics: true
};
