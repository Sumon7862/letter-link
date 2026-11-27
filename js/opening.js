/**
 * App splash screen (Play page). Native logo splash is skipped.
 */
(function () {
    const opening = document.getElementById('opening-screen');
    const playButton = document.getElementById('play-button');
    const viewport = document.getElementById('viewport');
    const ctaLabel = playButton ? playButton.querySelector('.cta-label') : null;

    if (!opening || !playButton) return;

    if (viewport) {
        viewport.classList.add('is-booting');
        viewport.classList.remove('is-revealing');
        viewport.setAttribute('data-boot', '1');
    }
    opening.removeAttribute('hidden');
    opening.setAttribute('aria-hidden', 'false');
    opening.classList.add('is-entering');

    // Native splash is held until the early boot script (or this backup) dismisses it.
    let splashDismissed = false;
    function dismissNativeSplash() {
        if (splashDismissed) return;
        const tryDismiss = () => {
            try {
                if (window.LetterLinkSplash && typeof window.LetterLinkSplash.dismiss === 'function') {
                    window.LetterLinkSplash.dismiss();
                    return true;
                }
            } catch (_) { /* web */ }
            return false;
        };
        if (tryDismiss()) {
            splashDismissed = true;
            return;
        }
        let tries = 0;
        const timer = window.setInterval(() => {
            if (tryDismiss() || ++tries > 60) {
                window.clearInterval(timer);
                splashDismissed = true;
            }
        }, 50);
    }
    const logo = opening.querySelector('.opening-logo');
    const revealThenDismiss = () => {
        window.requestAnimationFrame(() => window.requestAnimationFrame(dismissNativeSplash));
    };
    if (logo && !logo.complete) {
        logo.addEventListener('load', revealThenDismiss, { once: true });
        logo.addEventListener('error', revealThenDismiss, { once: true });
        window.setTimeout(revealThenDismiss, 1000);
    } else {
        revealThenDismiss();
    }
    window.setTimeout(dismissNativeSplash, 3200);

    let starting = false;

    function nextFrame() {
        return new Promise(resolve => window.requestAnimationFrame(() => resolve()));
    }

    function waitForTransition(el, fallbackMs) {
        return new Promise(resolve => {
            let done = false;
            const finish = () => {
                if (done) return;
                done = true;
                el.removeEventListener('transitionend', onEnd);
                resolve();
            };
            const onEnd = (event) => {
                if (event.target === el && (event.propertyName === 'opacity' || event.propertyName === 'transform')) {
                    finish();
                }
            };
            el.addEventListener('transitionend', onEnd);
            window.setTimeout(finish, fallbackMs);
        });
    }

    async function startGame() {
        if (starting) return;
        starting = true;
        playButton.disabled = true;

        try {
            if (typeof window.fitLetterLinkWorld === 'function') {
                window.fitLetterLinkWorld();
            }
            await window.runLetterLink();
            if (typeof window.fitLetterLinkWorld === 'function') {
                window.fitLetterLinkWorld();
                window.setTimeout(window.fitLetterLinkWorld, 60);
            }

            if (viewport) {
                viewport.classList.add('is-revealing');
                viewport.classList.remove('is-booting');
                viewport.removeAttribute('data-boot');
            }

            await nextFrame();
            await nextFrame();
            opening.classList.remove('is-entering');
            void opening.offsetWidth;
            opening.classList.add('is-leaving');
            await waitForTransition(opening, 400);
        } catch (error) {
            console.error('[Letter Link] Failed to start:', error);
            opening.classList.remove('is-leaving');
            playButton.disabled = false;
            if (ctaLabel) ctaLabel.textContent = 'Play';
            else playButton.textContent = 'Play';
            starting = false;
            if (viewport) {
                viewport.classList.add('is-booting');
                viewport.classList.remove('is-revealing');
                viewport.setAttribute('data-boot', '1');
            }
            const title = document.getElementById('level-title');
            if (title) title.textContent = 'Load error — check console';
            const hud = document.getElementById('level-hud-value');
            if (hud) hud.textContent = 'ERR';
            return;
        }

        if (viewport) {
            viewport.classList.remove('is-revealing');
            viewport.style.pointerEvents = '';
        }
        opening.hidden = true;
        opening.setAttribute('aria-hidden', 'true');
    }

    playButton.addEventListener('click', startGame);
    playButton.addEventListener('touchend', (event) => {
        event.preventDefault();
        startGame();
    }, { passive: false });

    window.LetterLinkOpening = { startGame };
})();
