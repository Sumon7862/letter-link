/**
 * Android / system back → confirmation before leaving the game.
 */
(function () {
    const overlay = document.getElementById('exit-confirm-overlay');
    const stayButton = document.getElementById('exit-cancel-button');
    const exitButton = document.getElementById('exit-confirm-button');

    if (!overlay || !stayButton || !exitButton) return;

    function isOpen() {
        return overlay.classList.contains('show') && !overlay.hidden;
    }

    function showExitConfirm() {
        overlay.hidden = false;
        overlay.setAttribute('aria-hidden', 'false');
        void overlay.offsetWidth;
        overlay.classList.add('show');
    }

    function hideExitConfirm() {
        overlay.classList.remove('show');
        overlay.hidden = true;
        overlay.setAttribute('aria-hidden', 'true');
    }

    function exitApp() {
        hideExitConfirm();
        try {
            if (window.LetterLinkApp && typeof window.LetterLinkApp.exit === 'function') {
                window.LetterLinkApp.exit();
                return;
            }
        } catch (_) { /* web */ }
        try {
            window.close();
        } catch (_) { /* ignore */ }
    }

    stayButton.addEventListener('click', hideExitConfirm);
    exitButton.addEventListener('click', exitApp);
    overlay.addEventListener('click', (event) => {
        if (event.target === overlay) hideExitConfirm();
    });

    window.LetterLinkBack = {
        handle() {
            if (window.LetterLinkUpdate && typeof window.LetterLinkUpdate.isOpen === 'function' && window.LetterLinkUpdate.isOpen()) {
                window.LetterLinkUpdate.hideUpdateOffer();
                try {
                    if (window.LetterLinkApp && typeof window.LetterLinkApp.snoozeUpdate === 'function') {
                        window.LetterLinkApp.snoozeUpdate();
                    }
                } catch (_) { /* web */ }
                return true;
            }
            if (isOpen()) {
                hideExitConfirm();
                return true;
            }
            if (typeof window.LetterLinkCloseTopOverlay === 'function' && window.LetterLinkCloseTopOverlay()) {
                return true;
            }
            showExitConfirm();
            return true;
        },
        showExitConfirm,
        hideExitConfirm,
        isOpen
    };

    document.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') return;
        if (!isOpen()) return;
        event.preventDefault();
        hideExitConfirm();
    }, true);
})();
