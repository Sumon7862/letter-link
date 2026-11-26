/**
 * Standalone shim: progress → localStorage, assets → local files.
 * STORAGE_KEY version bump only when the on-disk shape is intentionally incompatible.
 */
(function () {
    const STORAGE_KEY = 'letter-link-progress-v1';
    const DEBUG = false;

    function log(message) {
        if (!DEBUG || typeof console === 'undefined' || !console.log) return;
        console.log('[Letter Link]', message);
    }

    async function saveUserGameState(state) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state || {}));
            return { success: true, userId: 'local', gameId: 'letter-link', state: state || {} };
        } catch (error) {
            log(`Failed to save progress: ${error && error.message ? error.message : error}`);
            return {
                success: false,
                userId: 'local',
                gameId: 'letter-link',
                state: state || {},
                error: error && error.message ? error.message : 'storage_unavailable'
            };
        }
    }

    async function getUserGameState() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) {
                return { success: true, userId: 'local', gameId: 'letter-link', state: null };
            }
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                throw new Error('Invalid save shape');
            }
            return { success: true, userId: 'local', gameId: 'letter-link', state: parsed };
        } catch (error) {
            log(`Corrupt save data cleared: ${error.message}`);
            try { localStorage.removeItem(STORAGE_KEY); } catch (_) { /* ignore */ }
            return { success: true, userId: 'local', gameId: 'letter-link', state: null };
        }
    }

    async function deleteUserGameState() {
        try {
            localStorage.removeItem(STORAGE_KEY);
        } catch (error) {
            log(`Failed to delete progress: ${error && error.message ? error.message : error}`);
        }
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
