/**
 * Full-screen brand opening with smooth enter / leave into the game.
 */
(function () {
    const opening = document.getElementById('opening-screen');
    const playButton = document.getElementById('play-button');
    const viewport = document.getElementById('viewport');
    const ctaLabel = playButton ? playButton.querySelector('.cta-label') : null;

    if (!opening || !playButton) return;

    if (viewport) viewport.classList.add('is-booting');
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

        opening.classList.remove('is-entering');
        // Force style flush so leave transition always runs.
        void opening.offsetWidth;
        opening.classList.add('is-leaving');

        try {
            const boot = (async () => {
                if (typeof window.fitLetterLinkWorld === 'function') {
                    window.fitLetterLinkWorld();
                }
                await window.runLetterLink();
                if (typeof window.fitLetterLinkWorld === 'function') {
                    window.fitLetterLinkWorld();
                    window.setTimeout(window.fitLetterLinkWorld, 60);
                }
            })();

            // Reveal game while opening is mid-fade for a soft crossfade.
            await wait(220);
            if (viewport) viewport.classList.remove('is-booting');
            await Promise.all([
                boot,
                waitForTransition(opening, 780)
            ]);
            await wait(80);
        } catch (error) {
            console.error('[Letter Link] Failed to start:', error);
            opening.classList.remove('is-leaving');
            playButton.disabled = false;
            if (ctaLabel) ctaLabel.textContent = 'Play';
            else playButton.textContent = 'Play';
            starting = false;
            if (viewport) viewport.classList.add('is-booting');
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
