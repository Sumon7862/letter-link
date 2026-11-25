/**
 * Boot is owned by opening.js (Play button).
 * Keep this file for resize / Capacitor readiness hooks.
 */
(function () {
    if (typeof window.fitLetterLinkWorld === 'function') {
        window.fitLetterLinkWorld();
    }

    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && typeof window.fitLetterLinkWorld === 'function') {
            window.fitLetterLinkWorld();
        }
    });
})();
