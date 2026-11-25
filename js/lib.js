/**
 * Standalone shim: progress → localStorage, assets → local files.
 */
(function () {
    const STORAGE_KEY = 'letter-link-progress-v1';
    const DEBUG = false;

    function log(message) {
        if (!DEBUG || typeof console === 'undefined' || !console.log) return;
        console.log('[Letter Link]', message);
    }

    async function saveUserGameState(state) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state || {}));
        return { success: true, userId: 'local', gameId: 'letter-link', state: state || {} };
    }

    async function getUserGameState() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) {
                return { success: true, userId: 'local', gameId: 'letter-link', state: null };
            }
            return { success: true, userId: 'local', gameId: 'letter-link', state: JSON.parse(raw) };
        } catch (error) {
            log(`Corrupt save data cleared: ${error.message}`);
            localStorage.removeItem(STORAGE_KEY);
            return { success: true, userId: 'local', gameId: 'letter-link', state: null };
        }
    }

    async function deleteUserGameState() {
        localStorage.removeItem(STORAGE_KEY);
        return { success: true };
    }

    function getAsset(id) {
        const assets = window.LETTER_LINK_ASSETS || {};
        const asset = assets[id];
        if (!asset) return undefined;
        return Object.assign({ id }, asset);
    }

    window.lib = {
        log,
        getAsset,
        saveUserGameState,
        getUserGameState,
        deleteUserGameState
    };
})();
