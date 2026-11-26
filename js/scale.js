/**
 * Fit the design stage (720×1560 — same as gameConfig.designWidth/Height
 * and the <canvas> attributes) to any phone without squashing UI proportions.
 */
(function () {
    const DESIGN_W = 720;
    const DESIGN_H = 1560;
    let raf = 0;

    function viewportSize() {
        const vv = window.visualViewport;
        if (vv && vv.width > 0 && vv.height > 0) {
            return { w: vv.width, h: vv.height };
        }
        return {
            w: Math.max(1, window.innerWidth || document.documentElement.clientWidth || DESIGN_W),
            h: Math.max(1, window.innerHeight || document.documentElement.clientHeight || DESIGN_H)
        };
    }

    function fitGameWorld() {
        const world = document.getElementById('game-world');
        const viewport = document.getElementById('viewport');
        if (!world) return;

        const { w, h } = viewportSize();
        const scale = Math.max(w / DESIGN_W, h / DESIGN_H);

        if (viewport) {
            viewport.style.width = w + 'px';
            viewport.style.height = h + 'px';
        }

        world.style.width = DESIGN_W + 'px';
        world.style.height = DESIGN_H + 'px';
        world.style.transformOrigin = 'center center';
        world.style.transform = `translateZ(0) scale(${scale})`;

        document.documentElement.style.setProperty('--ll-scale', String(scale));
        document.documentElement.style.setProperty('--ll-vw', w + 'px');
        document.documentElement.style.setProperty('--ll-vh', h + 'px');
    }

    function scheduleFit() {
        if (raf) return;
        raf = window.requestAnimationFrame(() => {
            raf = 0;
            fitGameWorld();
        });
    }

    function bind() {
        fitGameWorld();
        window.addEventListener('resize', scheduleFit, { passive: true });
        window.addEventListener('orientationchange', () => {
            window.setTimeout(scheduleFit, 50);
            window.setTimeout(scheduleFit, 280);
        });
        window.addEventListener('pageshow', scheduleFit);
        if (window.visualViewport) {
            window.visualViewport.addEventListener('resize', scheduleFit, { passive: true });
            window.visualViewport.addEventListener('scroll', scheduleFit, { passive: true });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bind);
    } else {
        bind();
    }

    window.fitLetterLinkWorld = fitGameWorld;
})();
