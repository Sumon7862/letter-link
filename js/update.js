/**
 * Play Store update offer modal.
 */
(function () {
    const overlay = document.getElementById('update-offer-overlay');
    const laterButton = document.getElementById('update-later-button');
    const updateButton = document.getElementById('update-now-button');
    const copyEl = document.getElementById('update-offer-copy');

    if (!overlay || !laterButton || !updateButton) return;

    function isOpen() {
        return overlay.classList.contains('show') && !overlay.hidden;
    }

    function showUpdateOffer(info) {
        if (copyEl && info && info.versionCode) {
            copyEl.textContent = 'Version update ready on Play Store. Update now for the latest fixes and levels.';
        }
        overlay.hidden = false;
        overlay.setAttribute('aria-hidden', 'false');
        void overlay.offsetWidth;
        overlay.classList.add('show');
    }

    function hideUpdateOffer() {
        overlay.classList.remove('show');
        overlay.hidden = true;
        overlay.setAttribute('aria-hidden', 'true');
    }

    function snooze() {
        hideUpdateOffer();
        try {
            if (window.LetterLinkApp && typeof window.LetterLinkApp.snoozeUpdate === 'function') {
                window.LetterLinkApp.snoozeUpdate();
            }
        } catch (_) { /* web */ }
    }

    function startUpdate() {
        hideUpdateOffer();
        try {
            if (window.LetterLinkApp && typeof window.LetterLinkApp.startUpdate === 'function') {
                window.LetterLinkApp.startUpdate();
                return;
            }
        } catch (_) { /* web */ }
        try {
            if (window.LetterLinkApp && typeof window.LetterLinkApp.openStore === 'function') {
                window.LetterLinkApp.openStore();
            }
        } catch (_) { /* web */ }
    }

    laterButton.addEventListener('click', snooze);
    updateButton.addEventListener('click', startUpdate);
    overlay.addEventListener('click', (event) => {
        if (event.target === overlay) snooze();
    });

    window.LetterLinkUpdate = {
        offer(info) {
            showUpdateOffer(info || { available: true });
        },
        showUpdateOffer,
        hideUpdateOffer,
        isOpen
    };

    // Ask native to re-check once the web bridge is up.
    window.setTimeout(() => {
        try {
            if (window.LetterLinkApp && typeof window.LetterLinkApp.checkUpdate === 'function') {
                window.LetterLinkApp.checkUpdate();
            }
        } catch (_) { /* web */ }
    }, 2200);
})();
