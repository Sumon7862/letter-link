/**
 * Full-screen brand opening with smooth enter / leave into the game.
 */
(function () {
    const opening = document.getElementById('opening-screen');
    const playButton = document.getElementById('play-button');
    const viewport = document.getElementById('viewport');
    const ctaLabel = playButton ? playButton.querySelector('.cta-label') : null;

    if (!opening || !playButton) return;

    // Viewport starts with is-booting in HTML; keep it until Play finishes boot.
    if (viewport) {
        viewport.classList.add('is-booting');
        viewport.setAttribute('data-boot', '1');
    }
    opening.removeAttribute('hidden');
    opening.setAttribute('aria-hidden', 'false');
    opening.classList.add('is-entering');

    let starting = false;

    function wait(ms) {
        return new Promise(resolve => window.setTimeout(resolve, ms));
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
        if (ctaLabel) ctaLabel.textContent = 'Loading…';
        else playButton.textContent = 'Loading…';

        try {
            // Boot the game while splash stays fully opaque and viewport stays hidden.
            if (typeof window.fitLetterLinkWorld === 'function') {
                window.fitLetterLinkWorld();
            }
            await window.runLetterLink();
            if (typeof window.fitLetterLinkWorld === 'function') {
                window.fitLetterLinkWorld();
                window.setTimeout(window.fitLetterLinkWorld, 60);
            }

            if (viewport) {
                viewport.classList.remove('is-booting');
                viewport.removeAttribute('data-boot');
            }

            opening.classList.remove('is-entering');
            void opening.offsetWidth;
            opening.classList.add('is-leaving');
            await waitForTransition(opening, 780);
            await wait(40);
        } catch (error) {
            console.error('[Letter Link] Failed to start:', error);
            opening.classList.remove('is-leaving');
            playButton.disabled = false;
            if (ctaLabel) ctaLabel.textContent = 'Play';
            else playButton.textContent = 'Play';
            starting = false;
            if (viewport) {
                viewport.classList.add('is-booting');
                viewport.setAttribute('data-boot', '1');
            }
            const title = document.getElementById('level-title');
            if (title) title.textContent = 'Load error — check console';
            return;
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
