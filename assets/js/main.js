/* =========================================
   iIDEA - Core Logic
   Stack: GSAP + Barba.js
   ========================================= */

// Stored so Barba can skip killing it on page transitions
let headerScrollTrigger = null;

// Shared menu state — lets Barba close the menu before any page transition
let menuState = { isOpen: false, forceClose: null };

// ── Shared motion vocabulary (one easing/duration language site-wide) ──────
// GSAP-named eases that mirror the CSS motion tokens in tokens.css. Any tween
// that omits an ease inherits EASE.expo via gsap.defaults() below, so reveals,
// transitions and micro-interactions across every page share one feel.
const EASE = {
    expo:   'expo.out',       // entrances / reveals  (≈ --token-ease-snappy)
    quart:  'quart.out',      // UI moves / toggles   (≈ --token-ease-quart)
    bounce: 'back.out(1.4)',  // playful overshoot    (≈ --token-ease-bounce)
    smooth: 'power2.inOut'    // ambient / crossfades (≈ --token-ease-inout)
};

// ── Runtime FPS governor (perf safety-net) ─────────────────────────────────
// Feature detection (cores/RAM/data-saver) in the inline <head> probe catches
// most weak devices, but some report healthy specs yet throttle thermally
// (older/cheap laptops). This samples REAL frame cadence ~1.5s after load and,
// if the main thread can't sustain a usable rate, promotes the device to lite:
// it sets html.perf-lite (CSS lightens at once) and a sessionStorage flag so
// every subsequent page/navigation boots fully in lite mode. Conservative by
// design — it never downgrades a device that stays above the floor, and it
// abstains entirely if the tab is ever hidden during the sample (which would
// starve rAF and read as a false stall).
function initPerfGovernor() {
    if (!window.__PERF || window.__PERF.lite) return;                 // nothing to downgrade
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const DURATION = 2200, MIN_FPS = 24;
    let first = 0, last = 0, frames = 0, raf = 0, hiddenDuringSample = false;
    const onVis = () => { if (document.hidden) hiddenDuringSample = true; };

    function finish(fps) {
        document.removeEventListener('visibilitychange', onVis);
        if (fps != null && !hiddenDuringSample && fps < MIN_FPS) {
            try { sessionStorage.setItem('iidea_perf_lite', '1'); } catch (e) {}
            window.__PERF.lite = true;
            document.documentElement.classList.add('perf-lite');
        }
    }
    function sample(ts) {
        if (document.hidden) { finish(null); return; }               // don't judge a backgrounded tab
        if (!first) { first = last = ts; raf = requestAnimationFrame(sample); return; }
        frames++; last = ts;
        const elapsed = ts - first;
        if (elapsed < DURATION) { raf = requestAnimationFrame(sample); return; }
        finish((frames * 1000) / elapsed);
    }

    document.addEventListener('visibilitychange', onVis);
    // Delay so first-load boot cost doesn't skew the idle sample.
    const kickoff = setTimeout(() => { raf = requestAnimationFrame(sample); }, 1500);
    if (!window.__cleanupRegistry) window.__cleanupRegistry = [];
    window.__cleanupRegistry.push(() => {
        clearTimeout(kickoff); cancelAnimationFrame(raf);
        document.removeEventListener('visibilitychange', onVis);
    });
}

document.addEventListener('DOMContentLoaded', () => {
    // CDN failure guard: without GSAP/Barba the animation layer can't run.
    // Reveal everything statically so the site degrades to plain multi-page HTML
    // instead of a black screen (reveal targets start at opacity:0 / visibility:hidden).
    if (!window.gsap || !window.ScrollTrigger || !window.barba) {
        document.body.classList.add('loaded', 'no-anim', 'loader-out');
        document.documentElement.classList.add('ld-on');   // drop the first paint shell
        return;
    }

    // House motion defaults: any tween that omits ease/duration inherits the
    // shared language. This does NOT touch globalTimeline.timeScale, so the
    // reduced-motion contract (below) and the loader's explicit-duration
    // timeline are unaffected.
    gsap.defaults({ ease: EASE.expo, duration: 0.6 });

    // Respect reduced motion: a huge timeScale completes every tween near-instantly,
    // so content always reaches its visible end state. (timeScale(0) would freeze
    // reveals at opacity:0 and the loader on screen — a permanent black page.)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        gsap.config({ autoSleep: 60, force3D: false });
        gsap.globalTimeline.timeScale(100);
    }

    // Audit Fix: Ensure ScrollTrigger refreshes after images load (fixes layout calcs)
    window.addEventListener('load', () => {
        if (window.ScrollTrigger) ScrollTrigger.refresh();
        initPerfGovernor();   // perf: auto-drop to lite mode if real FPS is too low (thermal throttling)
    });

    initLoader();
    initHeader();   // runs ONCE — never called again
    if (window.GCursor) window.GCursor.init();  // custom cursor (cursor.js)
    initBarba();

    // First load: Barba transitions only fire on *subsequent* navigations,
    // so we manually run page animations here for the initial page.
    const firstContainer = document.querySelector('[data-barba="container"]');
    if (firstContainer) {
        initHeroAnimation(firstContainer);
        initGlobalScrollReveals(firstContainer);

        if (firstContainer.dataset.barbaNamespace === 'about') {
            if (window.initAboutPage) window.initAboutPage(firstContainer);
        }

        if (firstContainer.dataset.barbaNamespace === 'instructors') {
            initInstructors(firstContainer);
        }

        if (firstContainer.dataset.barbaNamespace === 'contact') {
            initContactPage(firstContainer);
        }

        if (firstContainer.dataset.barbaNamespace === 'programs') {
            initPrograms(firstContainer);
        }

        if (firstContainer.dataset.barbaNamespace === 'admissions') {
            initAdmissions(firstContainer);
        }

        if (firstContainer.dataset.barbaNamespace === 'course') {
            initCoursePage(firstContainer);
        }

        if (firstContainer.dataset.barbaNamespace === 'media') {
            if (window.initMediaPage) window.initMediaPage(firstContainer);
        }

        if (firstContainer.dataset.barbaNamespace === 'article') {
            if (window.initArticlePage) window.initArticlePage(firstContainer);
        }

        if (firstContainer.dataset.barbaNamespace === 'seminar') {
            initSeminar(firstContainer);
        }
    }
});

// ─── Opening animation: "Level Load" ─────────────────────────────────────────
// A game loading screen (HUD frame, assembling logo, segmented XP bar) in two
// skins, ending in the Aperture: a single sheen crosses the logo, then the logo
// dissolves into an opening that grows out of its own letters and feathers into
// soft light until the page is revealed (WebGL, createLogoAperture below; plan v2,
// "REPLAN: CLEAN", dev_tools/OPENING_ANIMATION_PLAN_v2.md).
// Plays once per tab session. Skin comes from the SAVED
// theme (same rule as components.js), not from body.game-mode, because the body
// class is only corrected after the header mounts.
// body.loader-out is the hand off signal: it is set as the aperture opens (and on
// EVERY path that skips, errors or removes the loader), and the home hero intro
// (homeGame SceneText + .hg-phase0-intro) starts from it, so the headline and
// Apply Now arrive as the page is revealed instead of finishing behind the overlay.
// A visitor who saw it within 7 days (localStorage.iidea_opening_seen) gets the
// quick cut: same code path, shorter positions (about 2.25s instead of 4.02s).
// QA: ?loader=1 replays it (ignores the session flag; the 7 day flag still picks
// the cut), ?loader=quick and ?loader=full force a cut, ?loader=hold freezes the
// full cut at frame 0 (&cut=quick for the quick one). All expose
// window.__iideaLoaderTL so frames can be seeked, and window.__iideaLoaderCtx (tier,
// cut, frame guard verdict, chosen exit). With any of them, &guard=slow forces the
// frame guard to fail (CRT exit, nothing persisted).
function initLoader() {
    // html.ld-on removes the CSS first paint shell (inline <style id="ld-shell"> in every
    // page head). It is set the moment the opening mounts, and markOut sets it too, so every
    // path that skips, errors or removes the loader also clears the shell.
    const shellOff = () => document.documentElement.classList.add('ld-on');
    const markOut = () => { shellOff(); document.body.classList.add('loader-out'); };
    const qaMatch = /[?&]loader=(1|hold|quick|full)\b/.exec(location.search);
    const qa = qaMatch ? qaMatch[1] : '';

    let played = false;
    try { played = !!sessionStorage.getItem('iidea_loader_played'); } catch (e) { /* private mode */ }
    // The seminar page skips it entirely: visitors arrive cold from social links
    // and should see the offer at once.
    const isSeminar = document.body.classList.contains('page-seminar');
    if ((played && !qa) || isSeminar) {
        document.body.classList.add('loaded');
        markOut();
        return;
    }
    // No GSAP: skip rather than inject an overlay nothing can animate away.
    if (!window.gsap) {
        document.body.classList.add('loaded');
        markOut();
        return;
    }
    try { sessionStorage.setItem('iidea_loader_played', 'true'); } catch (e) { /* private mode */ }

    // Reduced motion: no opening at all (the page is simply visible).
    if (!qa && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        document.body.classList.add('loaded');
        markOut();
        return;
    }

    // Scripts arrived so late that the first paint shell has timed out (its 6s CSS
    // failsafe) and the page is already showing (bodyRevealFailsafe, 2.5s). Never drop
    // an opening on top of a page the visitor can already see; it counts as played.
    // Applies under ?loader=1 too, so a throttled QA load exercises it.
    if (qa !== 'hold' && performance.now() > 5800) {
        document.body.classList.add('loaded');
        markOut();
        return;
    }

    let loader = null;
    try {
        buildOpening(qa);
    } catch (err) {
        // Any build/runtime error must never leave an overlay covering the page.
        if (loader) loader.remove();
        document.documentElement.classList.remove('ld-mount');
        document.body.classList.add('loaded');
        markOut();
        if (window.console) console.warn('[loader] skipped:', err);
    }

    function buildOpening(qa) {
        // ── Context ──────────────────────────────────────────────────────────
        let saved = null;
        try { saved = localStorage.getItem('gameMode'); } catch (e) { /* private mode */ }
        // Mirrors components.js: saved value wins, else follow the OS scheme.
        const dark = saved === null
            ? !window.matchMedia('(prefers-color-scheme: light)').matches
            : saved === 'true';
        const lite = !!(window.__PERF && window.__PERF.lite);
        const touch = window.matchMedia('(hover: none)').matches;
        const logoSrc = dark ? 'assets/images/idea_logo_white.svg' : 'assets/images/idea_logo_black_svg_1.svg';
        // The zone being entered, for the status line. A course page names its programme.
        const nsEl = document.querySelector('[data-barba="container"]');
        const ns = nsEl ? nsEl.getAttribute('data-barba-namespace') : '';
        const page = (location.pathname.split('/').pop() || 'index.html').replace(/\.html$/, '');
        const COURSE_ZONE = { 'course-bsc': 'B.SC', 'course-bdes': 'B.DES', 'course-mdes': 'M.DES', 'course-pgdp': 'PGDP' };
        const ZONES = {
            home: 'HOME', about: 'ABOUT', admissions: 'ADMISSIONS', contact: 'CONTACT', instructors: 'FACULTY',
            programs: 'PROGRAMS', course: 'PROGRAMS', media: 'MEDIA', article: 'MEDIA', legal: 'INFO'
        };
        const zone = (ns === 'course' && COURSE_ZONE[page]) || ZONES[ns] || 'WORLD';
        const isHome = ns === 'home';
        // Quick cut for a visitor who saw the opening in the last 7 days (see the timing table).
        let seen = 0;
        try { seen = +localStorage.getItem('iidea_opening_seen') || 0; } catch (e) { /* private mode */ }
        const cutParam = (/[?&]cut=(quick|full)\b/.exec(location.search) || [])[1] || '';
        const quick = qa === 'quick' || cutParam === 'quick' ||
            (qa !== 'full' && qa !== 'hold' && cutParam !== 'full' && seen > 0 && Date.now() - seen < 7 * 864e5);
        // The four programmes, unlocked as the bar fills (the real programme list, CLAUDE.md 4.20).
        const PROGRAMMES = ['B.SC', 'B.DES', 'M.DES', 'PGDP'];
        const CHIP_AT = [22, 45, 68, 90];

        // ── DOM ──────────────────────────────────────────────────────────────
        const rep = (n, html) => new Array(n + 1).join(html);
        loader = document.createElement('div');
        loader.id = 'site-loader';
        // gsap-controlled disables the CSS only auto dismiss (site.js may run before this).
        loader.className = 'gsap-controlled' + (lite ? ' ld-lite' : '');
        loader.setAttribute('data-ld-theme', dark ? 'dark' : 'light');
        loader.setAttribute('aria-hidden', 'true');
        // .ld-cover is the opaque loader background until the aperture opens; then
        // .ld-gl (hidden until then) takes over in the same frame and draws the
        // cover itself, with the opening cut out.
        loader.innerHTML =
            '<div class="ld-cover"></div>' +
            '<canvas class="ld-gl"></canvas>' +
            '<div class="ld-glow"></div>' +
            '<div class="ld-floor"><div class="ld-floor-grid"></div></div>' +
            '<svg class="ld-b ld-b-tl" viewBox="0 0 40 40"><path pathLength="1" d="M1 39V1H39"/></svg>' +
            '<svg class="ld-b ld-b-tr" viewBox="0 0 40 40"><path pathLength="1" d="M1 1H39V39"/></svg>' +
            '<svg class="ld-b ld-b-bl" viewBox="0 0 40 40"><path pathLength="1" d="M1 1V39H39"/></svg>' +
            '<svg class="ld-b ld-b-br" viewBox="0 0 40 40"><path pathLength="1" d="M39 1V39H1"/></svg>' +
            '<div class="ld-top"><span class="ld-p1">PLAYER 1</span><span class="ld-season">SEASON 2026 27</span></div>' +
            '<div class="ld-stage">' +
                '<div class="ld-logo-wrap">' +
                    '<div class="ld-ghost ld-ghost-a"></div>' +
                    '<div class="ld-ghost ld-ghost-b"></div>' +
                    '<img class="ld-logo" src="' + logoSrc + '" alt="" width="336" height="139">' +
                    '<div class="ld-sheen"><i></i></div>' +
                    '<div class="ld-edge"></div>' +
                '</div>' +
                '<p class="ld-tag">AAA AND MOBILE GAME DESIGN COLLEGE</p>' +
                '<div class="ld-xp">' +
                    '<div class="ld-xp-meta"><span class="ld-status">LOADING ENGINE</span><span class="ld-pct">0%</span></div>' +
                    '<div class="ld-segs">' + rep(20, '<i></i>') + '</div>' +
                    '<div class="ld-chips">' + PROGRAMMES.map(p => '<span class="ld-chip">' + p + '</span>').join('') + '</div>' +
                '</div>' +
                '<div class="ld-press">PRESS START</div>' +
            '</div>' +
            '<div class="ld-hint">' + (touch ? 'TAP TO SKIP' : 'PRESS ANY KEY TO SKIP') + '</div>' +
            '<div class="ld-crt"></div>';

        document.body.insertBefore(loader, document.body.firstChild);

        // Body is revealed now; the loader sits on top (z-index 99999) while it plays.
        // html.ld-mount makes the reveal instant (style.css): with the usual 0.5s body
        // fade the root canvas (always the dark --bg-void until the header fixes the
        // theme) would show through the loader as it fades in, a dark flash for light
        // visitors. The shell goes in this same task, so there is no gap frame.
        document.documentElement.classList.add('ld-mount');
        document.body.classList.add('loaded');
        shellOff();
        setTimeout(() => document.body.classList.add('loaded'), 3000);

        // ── Refs ─────────────────────────────────────────────────────────────
        const q = s => loader.querySelector(s);
        const qAll = s => Array.prototype.slice.call(loader.querySelectorAll(s));
        const floor = q('.ld-floor'), glow = q('.ld-glow');
        const brs = qAll('.ld-b path');
        const topL = q('.ld-p1'), topR = q('.ld-season');
        const logoWrap = q('.ld-logo-wrap'), logo = q('.ld-logo');
        const ghostA = q('.ld-ghost-a'), ghostB = q('.ld-ghost-b'), edge = q('.ld-edge');
        const tag = q('.ld-tag'), xp = q('.ld-xp'), press = q('.ld-press'), hint = q('.ld-hint');
        const status = q('.ld-status'), pct = q('.ld-pct');
        const segs = qAll('.ld-segs i');
        const chips = qAll('.ld-chip');
        const cover = q('.ld-cover'), glCanvas = q('.ld-gl');
        const sheen = q('.ld-sheen'), sheenBar = q('.ld-sheen i'), crt = q('.ld-crt');
        const stage = q('.ld-stage');
        const hud = [topL, topR];

        // ── Initial states ───────────────────────────────────────────────────
        gsap.set([floor, glow], { opacity: 0 });
        gsap.set(brs, { strokeDashoffset: 1 });
        gsap.set(hud, { clipPath: 'inset(0 100% 0 0)' });
        gsap.set([logo, ghostA, ghostB], { clipPath: 'inset(0 100% 0 0)' });
        gsap.set(edge, { xPercent: -100, opacity: 0 });
        gsap.set([ghostA, ghostB], { opacity: 0 });
        gsap.set([tag, xp], { opacity: 0, y: 10 });
        gsap.set([press, hint, sheen, crt], { opacity: 0 });
        gsap.set(sheenBar, { xPercent: -110, skewX: -18 });

        // ── State shared by timeline, gate, skip and failsafes ──────────────
        // Gate: the exit waits for the page's load event and, on home, for the hero to be
        // able to draw a real frame (homeCanvas fires iidea:hero-ready), so nothing pops in
        // behind the opening. Never longer than the 4s ceiling.
        let pageLoaded = document.readyState === 'complete';
        let heroOk = !isHome || !!window.__heroReady;
        let released = pageLoaded && heroOk;                  // may the exit start?
        let gateWait = 0;                                     // ms parked at the gate (QA)
        let waiting = false;                                  // timeline parked at the gate
        let skipped = false;
        let done = false;
        let ceilTimer = 0, hardTimer = 0, logoTimer = 0;
        let waitingLogo = false;                              // parked at ignition for the renderer
        let fallback = null;                                  // the CRT exit, once started
        let guardRaf = 0, guardVis = null;
        const W0 = window.innerWidth, H0 = window.innerHeight;

        // Exit tiers. The aperture runs only when the renderer is built (logo field +
        // WebGL), the entrance frame guard did not call the device slow, and the
        // window was not resized or rotated by more than 15%. Anything else, and lite
        // devices from the start, get the CRT power off. Decided at ignition.
        const portal = { ok: false, failed: lite, slow: false, resized: false, field: null, gl: null };
        const guard = { verdict: lite ? 'skipped (lite)' : 'pending', median: 0 };
        let exitMode = '';
        // Everything the shader draws, so every tween just changes this and redraws.
        const bl = { T: 0, Tmax: 1200, time: 0, rect: [0, 0, 1, 1], scale: 1 };

        const tl = gsap.timeline({ paused: true, defaults: { ease: 'power2.out' } });
        if (qa) window.__iideaLoaderTL = tl;

        function finish() {
            if (done) return;
            done = true;
            parallaxOff();
            try { localStorage.setItem('iidea_opening_seen', String(Date.now())); } catch (e) { /* private mode */ }
            clearTimeout(ceilTimer);
            clearTimeout(hardTimer);
            clearTimeout(logoTimer);
            stopGuard();
            window.removeEventListener('load', onPageLoad);
            window.removeEventListener('iidea:hero-ready', onHeroReady);
            window.removeEventListener('keydown', onKey, true);
            window.removeEventListener('resize', onResize);
            loader.removeEventListener('pointerdown', skip);
            tl.kill();
            if (fallback) fallback.kill();
            if (portal.gl) portal.gl.destroy();
            loader.remove();
            document.documentElement.classList.remove('ld-mount');
            document.body.classList.add('loaded');
            markOut();   // also covers the 7s hard failsafe
        }

        function draw() {
            if (!portal.ok || done) return;
            bl.time = tl.time();
            portal.gl.draw(bl);
        }

        // Fits the distance field exactly over the visible <img> (object-fit:
        // contain) and works out how far the opening must travel to clear the
        // farthest corner.
        function align() {
            if (!portal.ok) return;
            const f = portal.field, vb = f.vb;
            const r = logo.getBoundingClientRect();
            const s = Math.min(r.width / vb[2], r.height / vb[3]);
            const lx = r.left + (r.width - vb[2] * s) / 2, ly = r.top + (r.height - vb[3] * s) / 2;
            const k = vb[2] * s / f.iw;                       // CSS px per field texel
            bl.scale = k;
            bl.rect = [lx - f.pad * k, ly - f.pad * k, f.w * k, f.h * k];
            const W = window.innerWidth, H = window.innerHeight;
            const distAt = (x, y) => {
                const qx = Math.min(Math.max(x, bl.rect[0]), bl.rect[0] + bl.rect[2] - 1);
                const qy = Math.min(Math.max(y, bl.rect[1]), bl.rect[1] + bl.rect[3] - 1);
                const i = Math.floor((qy - bl.rect[1]) / k) * f.w + Math.floor((qx - bl.rect[0]) / k);
                return f.sd[i] * k + Math.hypot(x - qx, y - qy);
            };
            // The shader clears a pixel once d + wobble < 0.84 T (feather = 0.16 T), and the
            // wobble swings at most 3% of the short side: solve for the farthest corner, + 2%.
            const far = Math.max(distAt(0, 0), distAt(W, 0), distAt(0, H), distAt(W, H));
            bl.Tmax = 1.02 * (far + Math.min(W, H) * 0.03 + 4) / 0.84;
            portal.gl.resize(W, H);
            report();
        }

        function report() {
            if (!qa) return;
            window.__iideaLoaderCtx = {
                tier: lite ? 'lite' : 'full', cut: quick ? 'quick' : 'full', portalOk: portal.ok, slow: portal.slow, resized: portal.resized,
                guard: guard.verdict, guardMedianMs: guard.median, exit: exitMode || 'undecided', Tmax: Math.round(bl.Tmax),
                zone: zone, home: isHome, pageLoaded: pageLoaded, heroReady: heroOk, gateWaitMs: Math.round(gateWait)
            };
        }

        // Frame guard: the median frame time over the first 25 frames of the
        // entrance. Above 28ms (under about 36fps) the aperture would stutter, so the
        // exit becomes the CRT and the device is promoted to lite for the session,
        // exactly as initPerfGovernor does. Abstains if the tab is hidden while it
        // samples (a starved rAF reads as a false stall).
        function startGuard() {
            if (portal.failed) return;
            const force = /[?&]guard=slow\b/.test(location.search) && !!qa;
            const ts = [];
            let hiddenDuring = document.hidden;
            guardVis = () => { if (document.hidden) hiddenDuring = true; };
            document.addEventListener('visibilitychange', guardVis);
            const step = t => {
                if (done) { stopGuard(); return; }
                ts.push(t);
                if (ts.length < 26) { guardRaf = requestAnimationFrame(step); return; }
                stopGuard();
                if (hiddenDuring && !force) { guard.verdict = 'abstained (hidden)'; report(); return; }
                const d = [];
                for (let i = 1; i < ts.length; i++) d.push(ts[i] - ts[i - 1]);
                d.sort((a, b) => a - b);
                guard.median = +d[d.length >> 1].toFixed(1);
                if (force || guard.median > 28) {
                    guard.verdict = force ? 'slow (forced)' : 'slow';
                    portal.slow = true;
                    if (!force) {
                        try { sessionStorage.setItem('iidea_perf_lite', '1'); } catch (e) { /* private mode */ }
                        if (window.__PERF) window.__PERF.lite = true;
                        document.documentElement.classList.add('perf-lite');
                    }
                } else {
                    guard.verdict = 'ok';
                }
                report();
            };
            guardRaf = requestAnimationFrame(step);
        }

        function stopGuard() {
            cancelAnimationFrame(guardRaf);
            if (guardVis) { document.removeEventListener('visibilitychange', guardVis); guardVis = null; }
        }

        function onResize() {
            if (done || fallback) return;
            // A rotation or a big window change mid opening: the field, the travel and
            // the canvas no longer match, so take the CRT (at once if already opening).
            const big = Math.abs(window.innerWidth - W0) > W0 * 0.15 || Math.abs(window.innerHeight - H0) > H0 * 0.15;
            if (big) {
                portal.resized = true;
                report();
                if (tl.time() >= tl.labels.dive) exitCrt();
                return;
            }
            // Small changes (a phone's URL bar showing or hiding) just refit.
            if (!portal.ok) return;
            align();
            if (tl.time() < tl.labels.dive) opening.invalidate();
            else draw();
        }

        // Pointer parallax (fine pointer only, not lite): the logo drifts a few px with the
        // cursor and the floor slides the other way, so the stage feels alive while loading.
        // Zeroed at ignition, so the aperture aligns to the logo at rest.
        let onPointer = null;
        function parallaxOn() {
            if (touch || lite || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
            const lx = gsap.quickTo(logoWrap, 'x', { duration: 0.6, ease: 'power3' });
            const ly = gsap.quickTo(logoWrap, 'y', { duration: 0.6, ease: 'power3' });
            const fx = gsap.quickTo(floor, 'x', { duration: 0.9, ease: 'power3' });
            onPointer = e => {
                const nx = e.clientX / window.innerWidth * 2 - 1, ny = e.clientY / window.innerHeight * 2 - 1;
                lx(nx * 6); ly(ny * 6); fx(nx * -14);
            };
            window.addEventListener('pointermove', onPointer, { passive: true });
        }
        function parallaxOff() {
            if (!onPointer) return;
            window.removeEventListener('pointermove', onPointer);
            onPointer = null;
            gsap.to(logoWrap, { x: 0, y: 0, duration: 0.25, ease: 'power2.out', overwrite: 'auto' });
            gsap.to(floor, { x: 0, duration: 0.25, ease: 'power2.out', overwrite: 'auto' });
        }

        // CRT power off: the lite and failure exit. The content clears, the whole
        // loader collapses to a thin accent line across the middle, then to a point,
        // then goes out. One clip-path and one 2px line, nothing else to render.
        function exitCrt() {
            if (done || fallback) return;
            tl.pause();
            parallaxOff();
            exitMode = 'crt';
            report();
            loader.classList.remove('ld-ready');
            loader.style.pointerEvents = 'none';
            fallback = gsap.timeline({ onComplete: finish })
                .to([stage, hint, topL, topR, floor, glow, glCanvas], { opacity: 0, duration: 0.14, ease: 'power1.out' }, 0)
                .to(brs, { strokeDashoffset: -1, duration: 0.2, ease: 'power2.in' }, 0)
                .fromTo(loader, { clipPath: 'inset(0% 0% 0% 0%)' },
                    { clipPath: 'inset(49.7% 0% 49.7% 0%)', duration: 0.24, ease: 'power3.in' }, 0.12)
                .to(crt, { opacity: 1, duration: 0.1, ease: 'power1.out' }, 0.22)
                .call(markOut, null, 0.36)            // the page is all but uncovered here
                // fromTo with all four values spelled out: the browser shortens the
                // computed inset to two values, and a plain .to then pairs the numbers
                // wrongly (the bottom edge jumped back to about 6%, re-covering the page)
                .fromTo(loader, { clipPath: 'inset(49.7% 0% 49.7% 0%)' },
                    { clipPath: 'inset(49.7% 49.8% 49.7% 49.8%)', duration: 0.16, ease: 'power2.in', immediateRender: false }, 0.38)
                .to(loader, { opacity: 0, duration: 0.1, ease: 'none' }, 0.5);
            if (qa) window.__iideaLoaderCRT = fallback;
        }

        // Ignition decides the exit. If the renderer is still being built, park
        // briefly for it rather than cut to the CRT at once.
        function ignite() {
            parallaxOff();
            if (portal.slow || portal.resized) { exitCrt(); return; }
            if (portal.ok) {
                exitMode = 'aperture';
                align();
                // Haptic tick, only after a tap: Chrome blocks (and logs) vibrate before any user activation.
                const ua = navigator.userActivation;
                if (touch && navigator.vibrate && ua && ua.hasBeenActive) { try { navigator.vibrate(12); } catch (e) { /* blocked */ } }
                return;
            }
            if (!portal.failed && !done) {
                waitingLogo = true;
                tl.pause();
                logoTimer = setTimeout(() => { waitingLogo = false; exitCrt(); }, 900);
                return;
            }
            exitCrt();
        }

        function portalFailed(err) {
            portal.failed = true;
            portal.ok = false;
            if (window.console) console.warn('[loader] aperture off:', err);
            if (waitingLogo) { waitingLogo = false; clearTimeout(logoTimer); exitCrt(); }
            // Lost mid exit: the canvas is now blank, so just get out of the way.
            else if (tl.time() > tl.labels.ignite) finish();
        }

        if (!portal.failed) {
            fetch(logoSrc)
                .then(res => { if (!res.ok) throw new Error('logo ' + res.status); return res.text(); })
                .then(logoDistanceField)
                .then(field => {
                    if (done) return;
                    const gl = createLogoAperture(glCanvas, field, dark, portalFailed);
                    if (!gl) throw new Error('webgl');
                    portal.field = field;
                    portal.gl = gl;
                    portal.ok = true;
                    align();
                    draw();   // compile and upload now, not on the ignition frame
                    if (waitingLogo) { waitingLogo = false; clearTimeout(logoTimer); ignite(); if (!fallback) tl.resume(); }
                })
                .catch(portalFailed);
        }

        function release() {
            if (released && !waiting) return;
            released = true;
            if (waiting) { waiting = false; gateWait = performance.now() - gateWait; tl.resume(); }
            report();
        }

        function onPageLoad() { pageLoaded = true; if (heroOk) release(); else report(); }
        function onHeroReady() { heroOk = true; if (pageLoaded) release(); else report(); }

        function skip() {
            if (skipped || done || tl.time() >= tl.labels.ignite) return;
            skipped = true;
            released = true;
            if (waiting) gateWait = performance.now() - gateWait;
            waiting = false;
            tl.pause();
            // Fast forward to ignition (never straight to the end), so a skipped
            // opening still gets the sheen and the aperture. ignite() may park or fall back.
            tl.tweenTo('ignite', {
                duration: 0.35, ease: 'power1.in',
                onComplete: () => { if (!done && !waitingLogo && !fallback) tl.play(); }
            });
        }

        function onKey(e) {
            if (e.key === 'Tab' || e.key === 'Shift' || e.metaKey || e.ctrlKey || e.altKey) return;
            skip();
        }

        // ── Timing: one timeline, two cuts ───────────────────────────────────
        // Only positions and durations differ; every beat, gate, guard and exit is shared.
        // Quick: HUD already up (no draw in), a short logo reveal, a fast bar, a shorter
        // sheen and aperture. Full ends at 4.02s, quick at 2.25s (plus any gate wait).
        const C = quick ? {
            floor: 0.2, br: 0, brDur: 0.01, brStagger: 0, top: 0, topDur: 0.01, topStagger: 0,
            logo: 0.05, logoDur: 0.3, logoSteps: 8, ghost: 0.08, ghostDur: 0.3,
            tag: 0.1, xp: 0.1, hint: 0.15, uiDur: 0.3, bar: 0.15, barDur: 0.5, gate: 0.7, fill: 0.2,
            sheen: 0.45, dive: 0.35, open: 1.0, out: 0.45
        } : {
            floor: 0.5, br: 0.1, brDur: 0.55, brStagger: 0.07, top: 0.28, topDur: 0.5, topStagger: 0.08,
            logo: 0.45, logoDur: 0.7, logoSteps: 16, ghost: 0.6, ghostDur: 0.6,
            tag: 0.95, xp: 1.0, hint: 1.1, uiDur: 0.42, bar: 1.0, barDur: 1.0, gate: 2.05, fill: 0.32,
            sheen: 0.6, dive: 0.5, open: 1.15, out: 0.55
        };

        // ── Entrance ─────────────────────────────────────────────────────────
        tl.to([floor, glow], { opacity: 1, duration: C.floor }, 0)
            .to(brs, { strokeDashoffset: 0, duration: C.brDur, stagger: C.brStagger }, C.br)
            .to(hud, { clipPath: 'inset(0 0% 0 0)', duration: C.topDur, ease: 'steps(12)', stagger: C.topStagger }, C.top);

        // Logo assembles in pixel steps behind a travelling scan edge, colour ghosts converge.
        const logoSteps = 'steps(' + C.logoSteps + ')';
        tl.to([logo, ghostA, ghostB], { clipPath: 'inset(0 0% 0 0)', duration: C.logoDur, ease: logoSteps }, C.logo)
            .set(edge, { opacity: 1 }, C.logo)
            .to(edge, { xPercent: 0, duration: C.logoDur, ease: logoSteps }, C.logo)
            .to(edge, { opacity: 0, duration: 0.15 }, C.logo + C.logoDur);

        // Colour ghosts converge onto the logo and are gone once it has landed, so the
        // resting logo is clean (no permanent fringe or offset print).
        if (dark) {
            tl.fromTo(ghostA, { opacity: 0.85, x: -14 }, { opacity: 0, x: 0, duration: C.ghostDur, ease: 'steps(6)' }, C.ghost)
                .fromTo(ghostB, { opacity: 0.85, x: 14 }, { opacity: 0, x: 0, duration: C.ghostDur, ease: 'steps(6)' }, C.ghost);
        } else {
            tl.fromTo(ghostA, { opacity: 0.9, x: -10, y: -8 }, { opacity: 0, x: 0, y: 0, duration: C.ghostDur, ease: 'steps(6)' }, C.ghost)
                .fromTo(ghostB, { opacity: 0.8, x: 10, y: 6 }, { opacity: 0, x: 0, y: 0, duration: C.ghostDur * 0.85, ease: 'steps(5)' }, C.ghost);
        }

        tl.to(tag, { opacity: 1, y: 0, duration: C.uiDur }, C.tag)
            .to(xp, { opacity: 1, y: 0, duration: C.uiDur }, C.xp)
            .to(hint, { opacity: 1, duration: C.uiDur }, C.hint);

        // Speed ramp: the floor grid runs faster as the bar fills (1x to 2.5x), through the
        // Web Animations API so the CSS keyframe keeps its foreshortening and never jumps.
        // (The lite tier has no grid animation, so there is nothing to ramp.)
        const gridEl = q('.ld-floor-grid');
        const gridAnim = gridEl && gridEl.getAnimations ? gridEl.getAnimations()[0] : null;
        if (gridAnim) {
            const ramp = { r: 1 };
            const setRate = () => {
                if (gridAnim.updatePlaybackRate) gridAnim.updatePlaybackRate(ramp.r);
                else gridAnim.playbackRate = ramp.r;
            };
            tl.fromTo(ramp, { r: 1 }, { r: 2.5, duration: C.gate - C.bar, ease: 'power1.inOut', onUpdate: setRate }, C.bar);
        }

        // ── XP bar ───────────────────────────────────────────────────────────
        const prog = { v: 0 };
        const STATUS = ['LOADING ENGINE', 'COMPILING SHADERS', 'BUILDING ZONE: ' + zone, 'PLAYER 1 READY'];
        let lit = -1, unlocked = -1;
        function paint() {
            const n = Math.round(prog.v);
            pct.textContent = n + '%';
            status.textContent = n < 25 ? STATUS[0] : n < 55 ? STATUS[1] : n < 96 ? STATUS[2] : STATUS[3];
            let u = 0;
            while (u < CHIP_AT.length && n >= CHIP_AT[u]) u++;
            if (u !== unlocked) {
                unlocked = u;
                for (let i = 0; i < chips.length; i++) chips[i].classList.toggle('on', i < u);
            }
            const on = Math.floor(n / 5);                    // 0..20 segments
            if (on === lit) return;
            lit = on;
            for (let i = 0; i < segs.length; i++) {
                segs[i].classList.toggle('on', i < on);
                segs[i].classList.toggle('lead', i === on - 1 && n < 100);
            }
        }
        paint();

        // 0 to 90 on a timer; then the timeline parks at the gate until the page has
        // really loaded (or the ceiling hits), so a slow phone is not lied to.
        tl.to(prog, { v: 90, duration: C.barDur, ease: 'power2.out', onUpdate: paint }, C.bar)
            .addLabel('gate', C.gate)
            .call(() => { if (!released) { waiting = true; gateWait = performance.now(); tl.pause(); } }, null, 'gate')
            .to(prog, { v: 100, duration: C.fill, ease: 'power2.inOut', onUpdate: paint }, 'gate')
            .addLabel('ignite', '>')
            .call(() => loader.classList.add('ld-ready'), null, 'ignite')
            .set(press, { opacity: 1 }, 'ignite')
            .call(ignite, null, 'ignite');

        // ── Ignition: one accent sheen crosses the logo. Nothing else moves.
        tl.set(sheen, { opacity: 1 }, 'ignite')
            .fromTo(sheenBar, { xPercent: -110 }, { xPercent: 260, duration: C.sheen, ease: 'power2.inOut' }, 'ignite+=0.04')
            .addLabel('dive', 'ignite+=' + C.dive);

        // ── Aperture: the flat cover hands over to the shader cover in one frame
        // (identical pixels: the logo still sits on top), then the logo fades while
        // the opening grows out of its letters and feathers into soft light.
        // (Sets and tweens, not calls, so a ?loader=hold seek renders it; align()
        // runs lazily at that first render for the same reason.)
        const opening = gsap.fromTo(bl, { T: 0 }, {
            T: () => bl.Tmax, duration: C.open, ease: 'power3.inOut', onUpdate: draw, immediateRender: false
        });
        // the ready blink is a CSS animation (it would override the fade), so drop it first
        tl.call(() => loader.classList.remove('ld-ready'), null, 'dive')
            .set(loader, { pointerEvents: 'none' }, 'dive')
            .set(cover, { visibility: () => { align(); return 'hidden'; } }, 'dive')
            .set(glCanvas, { visibility: 'visible' }, 'dive')
            .to([tag, xp, hint, press, topL, topR, floor, glow], { opacity: 0, duration: 0.3, ease: 'power1.out' }, 'dive')
            .to(brs, { strokeDashoffset: -1, duration: 0.35, ease: 'power2.in', stagger: 0.03 }, 'dive')
            .to(logoWrap, { opacity: 0, duration: 0.35, ease: 'power1.in' }, 'dive+=0.05')
            .add(opening, 'dive')
            .call(markOut, null, 'dive+=' + C.out);   // hero intro starts as the aperture opens

        tl.eventCallback('onComplete', finish);

        // ── Go ───────────────────────────────────────────────────────────────
        if (qa === 'hold') { tl.pause(0); return; }   // QA: freeze at frame 0, no failsafes

        window.addEventListener('load', onPageLoad, { once: true });
        window.addEventListener('iidea:hero-ready', onHeroReady);
        window.addEventListener('keydown', onKey, true);
        window.addEventListener('resize', onResize);
        loader.addEventListener('pointerdown', skip);
        parallaxOn();
        ceilTimer = setTimeout(release, 4000);        // never wait longer than 4s for the page
        // Hard failsafe: if the timeline stalls (background tab, runtime error) the overlay
        // must not cover the page forever.
        hardTimer = setTimeout(finish, 7000);

        // Start once the HUD fonts are ready (or after 500ms), so text does not swap mid animation.
        const fonts = document.fonts && document.fonts.load
            ? Promise.all([document.fonts.load('700 14px Orbitron'), document.fonts.load('600 12px Rajdhani')])
            : Promise.resolve();
        Promise.race([fonts.catch(() => { }), new Promise(r => setTimeout(r, 500))])
            .then(() => { if (!done && !skipped) { tl.play(); startGuard(); } });
    }
}

// ─── Opening animation: logo distance field ──────────────────────────────────
// Rasterises the official logo file (the same file the loader shows, never
// redrawn) and computes a signed distance field from its own pixels: texel
// distance to the nearest ink, negative inside the letters. Packed as 16 bits in
// LUMINANCE_ALPHA, which stays exact under LINEAR filtering because the packing
// is linear. Also returns the raw floats so JS can measure the corners.
// The transform runs in an inline worker (10 to 17ms on a desktop, several times
// that on a phone, while the entrance is animating); main thread if that fails.
function logoDistanceField(svgText) {
    const m = /viewBox="([^"]+)"/.exec(svgText);
    const vb = m ? m[1].trim().split(/[\s,]+/).map(Number) : [];
    if (vb.length !== 4 || !(vb[2] > 0 && vb[3] > 0)) return Promise.reject(new Error('logo viewBox'));
    const IW = 512, PAD = 32, R = 256;                  // field texels across the logo, margin, range
    const IH = Math.round(IW * vb[3] / vb[2]);
    const w = IW + 2 * PAD, h = IH + 2 * PAD;
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }));
        const img = new Image();
        img.onload = () => {
            let alpha;
            try {
                const c = document.createElement('canvas');
                c.width = w; c.height = h;
                const x = c.getContext('2d');
                x.drawImage(img, PAD, PAD, IW, IH);
                const px = x.getImageData(0, 0, w, h).data;
                alpha = new Uint8Array(w * h);
                for (let i = 0; i < alpha.length; i++) alpha[i] = px[i * 4 + 3];
            } catch (err) { reject(err); return; } finally { URL.revokeObjectURL(url); }
            const done = r => resolve({ vb: vb, w: w, h: h, iw: IW, pad: PAD, range: R, sd: r.sd, packed: r.packed });
            const onMain = () => { try { done(fieldFromAlpha(alpha, w, h, R)); } catch (err) { reject(err); } };
            let worker = null, wurl = '';
            try {
                wurl = URL.createObjectURL(new Blob([edt1d.toString(), edt2d.toString(), fieldFromAlpha.toString(),
                    'onmessage=function(e){var d=e.data,r=fieldFromAlpha(d.a,d.w,d.h,d.R);postMessage(r,[r.sd.buffer,r.packed.buffer]);};'],
                    { type: 'text/javascript' }));
                worker = new Worker(wurl);
            } catch (err) { worker = null; }
            if (!worker) { if (wurl) URL.revokeObjectURL(wurl); onMain(); return; }
            const stop = () => { worker.terminate(); URL.revokeObjectURL(wurl); };
            worker.onmessage = e => { stop(); done(e.data); };
            worker.onerror = e => { e.preventDefault(); stop(); onMain(); };
            worker.postMessage({ a: alpha, w: w, h: h, R: R });
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('logo raster')); };
        img.src = url;
    });
}

// Alpha mask to signed distance (floats, and the 16 bit packing). Self contained:
// it is also shipped to the worker as source text, together with the two EDT helpers.
function fieldFromAlpha(a, w, h, R) {
    const n = w * h, INF = 1e20;
    const out = new Float64Array(n), inn = new Float64Array(n);
    for (let i = 0; i < n; i++) {
        const ink = a[i] > 127;
        out[i] = ink ? 0 : INF;
        inn[i] = ink ? INF : 0;
    }
    edt2d(out, w, h);
    edt2d(inn, w, h);
    const sd = new Float32Array(n), packed = new Uint8Array(n * 2);
    for (let i = 0; i < n; i++) {
        const v = out[i] > 0 ? Math.sqrt(out[i]) - 0.5 : 0.5 - Math.sqrt(inn[i]);
        sd[i] = v;
        const e = Math.round(Math.min(1, Math.max(0, v / (2 * R) + 0.5)) * 65535);
        packed[i * 2] = e >> 8;
        packed[i * 2 + 1] = e & 255;
    }
    return { sd: sd, packed: packed };
}

// Exact squared Euclidean distance transform (Felzenszwalb and Huttenlocher), in place.
function edt2d(f, w, h) {
    const n = Math.max(w, h);
    const g = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
    for (let x = 0; x < w; x++) {
        for (let y = 0; y < h; y++) g[y] = f[y * w + x];
        edt1d(g, h, d, v, z);
        for (let y = 0; y < h; y++) f[y * w + x] = d[y];
    }
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) g[x] = f[y * w + x];
        edt1d(g, w, d, v, z);
        for (let x = 0; x < w; x++) f[y * w + x] = d[x];
    }
}

function edt1d(f, n, d, v, z) {
    let k = 0;
    v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < n; q++) {
        let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
        while (s <= z[k]) {
            k--;
            s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
        }
        k++;
        v[k] = q; z[k] = s; z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < n; q++) {
        while (z[k + 1] < q) k++;
        d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
    }
}

// ─── Opening animation: aperture renderer ────────────────────────────────────
// One full screen WebGL1 pass. It draws the loader cover everywhere except where
// the logo's distance is below the opening front T, so at T = 0 the holes are
// exactly the letters (hidden under the logo) and as T grows the opening swells
// out of every letter at once, merging into one shape. The edge feathers from a
// crisp line to about 160px of soft light as it opens, with a faint accent tint
// in the feather and one slow, low amplitude wobble so it is not a mechanical
// offset of the letters. Beyond the field's box the distance is continued as
// (distance at the clamped edge + straight line), which is all the far field needs.
// Returns null if WebGL or the shader is unavailable; onLost fires on context loss.
function createLogoAperture(canvas, field, dark, onLost) {
    let gl = null;
    try {
        gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
    } catch (e) { gl = null; }
    if (!gl) return null;

    const hp = gl.getShaderPrecisionFormat && gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
    const prec = hp && hp.precision > 0 ? 'highp' : 'mediump';
    const VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.0,1.0);}';
    const FS = 'precision ' + prec + ' float;\n' + `
uniform sampler2D uF;
uniform vec2 uRes;     // canvas, CSS px
uniform float uDpr;
uniform vec4 uRect;    // field box on screen, CSS px
uniform float uScale;  // CSS px per field texel
uniform float uRange;  // field range, texels
uniform float uT;      // opening front, CSS px beyond the letters
uniform float uTime;
uniform vec3 uBg, uA;
uniform float uTint;   // accent strength inside the feather
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
void main() {
    vec2 p = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
    vec2 q = clamp(p, uRect.xy, uRect.xy + uRect.zw);
    vec4 t = texture2D(uF, (q - uRect.xy) / uRect.zw);
    float sd = ((t.r * 65280.0 + t.a * 255.0) / 65535.0 - 0.5) * 2.0 * uRange;
    float d = sd * uScale + length(p - q);
    float sz = min(uRes.x, uRes.y);
    // one slow, broad wobble: organic, never busy
    vec2 w = p / max(sz * 0.24, 96.0);
    float n = noise(w + vec2(uTime * 0.12, -uTime * 0.08)) * 0.65 + noise(w * 2.1 + 3.7 - uTime * 0.1) * 0.35 - 0.5;
    float e = d + n * min(uT * 0.2, sz * 0.06) - uT;     // > 0 means still covered
    float f = 0.75 + uT * 0.16;                            // feather: crisp at first, soft light at the end
    float cover = smoothstep(-f, f, e);
    float band = 1.0 - abs(cover * 2.0 - 1.0);             // peaks in the middle of the feather
    vec3 rgb = mix(uBg, uA, band * uTint);
    gl_FragColor = vec4(rgb * cover, cover);
}`;

    function shader(type, src) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
        return s;
    }
    let prog;
    try {
        prog = gl.createProgram();
        gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS));
        gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS));
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
    } catch (err) {
        if (window.console) console.warn('[loader] shader:', err);
        return null;
    }
    gl.useProgram(prog);

    // one triangle that covers the whole screen
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const aLoc = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(aLoc);
    gl.vertexAttribPointer(aLoc, 2, gl.FLOAT, false, 0, 0);

    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE_ALPHA, field.w, field.h, 0, gl.LUMINANCE_ALPHA, gl.UNSIGNED_BYTE, field.packed);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const U = {};
    ['uF', 'uRes', 'uDpr', 'uRect', 'uScale', 'uRange', 'uT', 'uTime', 'uBg', 'uA', 'uTint']
        .forEach(name => { U[name] = gl.getUniformLocation(prog, name); });
    const rgb = hex => [1, 3, 5].map(i => parseInt(hex.substr(i, 2), 16) / 255);
    // Same values as the loader tokens (#site-loader --ld-bg / --ld-a) per skin.
    gl.uniform1i(U.uF, 0);
    gl.uniform1f(U.uRange, field.range);
    gl.uniform3fv(U.uBg, rgb(dark ? '#050510' : '#f3f6fb'));
    gl.uniform3fv(U.uA, rgb(dark ? '#00ffcc' : '#4361ee'));
    gl.uniform1f(U.uTint, dark ? 0.2 : 0.1);

    let lost = false, cw = 1, ch = 1, dpr = 1;
    const onContextLost = e => { e.preventDefault(); lost = true; if (onLost) onLost(new Error('webgl context lost')); };
    canvas.addEventListener('webglcontextlost', onContextLost);

    return {
        resize(width, height) {
            // 1.5x is plenty for a soft moving edge, and keeps the fill cheap on phones
            dpr = Math.min(window.devicePixelRatio || 1, 1.5);
            cw = width; ch = height;
            const bw = Math.round(width * dpr), bh = Math.round(height * dpr);
            if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
        },
        draw(s) {
            if (lost) return;
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.uniform2f(U.uRes, cw, ch);
            gl.uniform1f(U.uDpr, canvas.width / cw);
            gl.uniform4f(U.uRect, s.rect[0], s.rect[1], s.rect[2], s.rect[3]);
            gl.uniform1f(U.uScale, s.scale);
            gl.uniform1f(U.uT, s.T);
            gl.uniform1f(U.uTime, s.time);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        },
        destroy() {
            canvas.removeEventListener('webglcontextlost', onContextLost);
            const ext = gl.getExtension('WEBGL_lose_context');
            if (ext && !lost) ext.loseContext();
        }
    };
}

// ─── Update Active Menu Link (called on every Barba transition) ───────────────
function updateActiveMenuLink() {
    const menuItems = document.querySelectorAll('.menu-item');
    const currentPage = window.location.pathname.split('/').pop() || 'index.html';

    // Course pages live under Programs — mark the Programs nav item active
    const courseParentMap = {
        'course-bsc.html': 'programs.html',
        'course-bdes.html': 'programs.html',
        'course-mdes.html': 'programs.html',
        'course-pgdp.html': 'programs.html',
    };
    const effectivePage = courseParentMap[currentPage] || currentPage;

    menuItems.forEach(item => {
        const href = item.getAttribute('href');
        const isActive = href === effectivePage ||
            (effectivePage === 'index.html' && href === 'index.html');
        item.classList.toggle('active', isActive);
    });
}

// ─── Header (runs ONCE) ───────────────────────────────────────────────────────
function initHeader() {
    gsap.registerPlugin(ScrollTrigger);

    // 1. Slide header in from top
    gsap.to('.site-header', {
        y: 0,
        duration: 1.2,
        ease: 'power3.out',
        delay: 0.2
    });

    // 2. Toggle .header--scrolled after 40px — keep reference so Barba never kills it
    headerScrollTrigger = ScrollTrigger.create({
        start: 'top -40',
        end: 99999,
        toggleClass: { className: 'header--scrolled', targets: '.site-header' }
    });

    // 3. Menu elements
    const menuTrigger = document.querySelector('.menu-trigger');
    const menuOverlay = document.querySelector('.menu-overlay');
    const menuItems = document.querySelectorAll('.menu-item');

    if (!menuTrigger || !menuOverlay) return;

    // Set initial state — items slide in from 12px below (subtle entrance per spec)
    // Empty NodeList check: GSAP warns "target [object NodeList] not found" on empty lists
    if (menuItems.length) gsap.set(menuItems, { y: 12, opacity: 0 });

    menuState.isOpen = false;

    // Mark active page link on initial load
    updateActiveMenuLink();

    // Burger timeline — clearProps on reverse so CSS :not(.active):hover effect works again
    const burgerTl = gsap.timeline({
        paused: true,
        onReverseComplete: () => {
            gsap.set(['.bar-1', '.bar-2'], { clearProps: 'all' });
        }
    });
    burgerTl
        .to('.bar-1', { rotation: 45, y: 5, duration: 0.3, backgroundColor: '#ffffff' }, 0)
        .to('.bar-2', { rotation: -45, y: -5, duration: 0.3, backgroundColor: '#ffffff' }, 0);

    // Instant close — kept for edge cases (curtain must already cover screen when called)
    menuState.forceClose = () => {
        if (!menuState.isOpen) return;
        menuState.isOpen = false;
        menuTrigger.classList.remove('active');
        menuTrigger.setAttribute('aria-expanded', 'false');
        document.body.classList.remove('menu-open');
        burgerTl.pause(0);
        gsap.set(['.bar-1', '.bar-2'], { clearProps: 'all' });
        if (menuItems.length) gsap.set(menuItems, { y: 12, opacity: 0 });
        gsap.set(menuOverlay, { height: 0 });
    };

    // Graceful animated close — called simultaneously with curtain slide-in during navigation.
    // Curtain covers the animation so users see a clean wipe, not a snap.
    menuState.animatedClose = () => {
        if (!menuState.isOpen) return;
        menuState.isOpen = false;
        menuTrigger.classList.remove('active');
        menuTrigger.setAttribute('aria-expanded', 'false');
        // menu-open removed in onComplete so scrollbar only returns after overlay is gone
        burgerTl.reverse();
        if (navCanvasAnimation) navCanvasAnimation.stop();
        if (menuItems.length) gsap.to(menuItems, {
            opacity: 0, y: 12, duration: 0.2, overwrite: true,
            onComplete: () => { gsap.set(menuItems, { y: 12, opacity: 0 }); }
        });
        gsap.to(menuOverlay, {
            height: 0, duration: 0.5, ease: 'power4.in',
            onComplete: () => { document.body.classList.remove('menu-open'); }
        });
    };

    // 4. Toggle menu on hamburger click
    menuTrigger.addEventListener('click', () => {
        menuState.isOpen = !menuState.isOpen;

        if (menuState.isOpen) {
            menuTrigger.classList.add('active');
            menuTrigger.setAttribute('aria-expanded', 'true');
            document.body.classList.add('menu-open');
            burgerTl.play();

            // Fix: Force 100vh calculation so `navCanvas` can properly resolve 
            // geometry mappings before the animation even starts.
            if (navCanvasAnimation) {
                const initH = menuOverlay.style.height;
                menuOverlay.style.height = '100vh';
                menuOverlay.offsetHeight; // trigger reflow
                navCanvasAnimation.resize();
                menuOverlay.style.height = initH; // revert
            }

            // Overlay height
            gsap.to(menuOverlay, {
                height: '100vh', duration: 0.7, ease: 'power4.inOut',
                onStart: () => {
                    if (navCanvasAnimation) { navCanvasAnimation.start(); }
                }
            });

            // Atmospheric content entrance — fade only, no y/scale so canvas doesn't reposition
            const contentGrid = document.querySelector('.menu-content-grid');
            if (contentGrid) {
                gsap.fromTo(contentGrid,
                    { opacity: 0 },
                    { opacity: 1, duration: 0.45, ease: 'cubic-bezier(0.2, 0.8, 0.2, 1)', delay: 0.25 }
                );
            }

            // Stagger items in from 12px below — then hand opacity BACK to CSS so hover-dimming works
            if (menuItems.length) gsap.to(menuItems, {
                y: 0, opacity: 1,
                duration: 0.4, stagger: 0.08, ease: 'power3.out',
                delay: 0.35, overwrite: true,
                onComplete: () => { gsap.set(menuItems, { clearProps: 'opacity' }); }
            });

        } else {
            menuTrigger.classList.remove('active');
            menuTrigger.setAttribute('aria-expanded', 'false');
            closeAllSubmenus();
            // Keep menu-open on body until overlay fully collapses so the
            // scrollbar re-appears only AFTER the overlay is gone — prevents
            // a ~17px width jitter triggering canvas resize mid-animation.
            burgerTl.reverse();

            // Pause particles when menu closes (resume on next open)
            if (navCanvasAnimation) navCanvasAnimation.stop();

            // Fade items down and out, then reset for next open
            if (menuItems.length) gsap.to(menuItems, {
                opacity: 0, y: 12, duration: 0.18, overwrite: true,
                onComplete: () => { gsap.set(menuItems, { y: 12, opacity: 0 }); }
            });

            // Close overlay with a slight delay so items disappear first
            gsap.to(menuOverlay, {
                height: 0, duration: 0.55, ease: 'power4.in', delay: 0.1,
                onComplete: () => { document.body.classList.remove('menu-open'); }
            });
        }
    });

    // 5. Canvas Animation initialization
    let navCanvasAnimation = null;
    if (document.getElementById('nav-canvas')) {
        navCanvasAnimation = new window.NavCanvas('nav-canvas');
        navCanvasAnimation.start();
    }

    menuItems.forEach((item) => {
        item.addEventListener('mouseenter', () => {
            if (!navCanvasAnimation) return;
            const targetShape = item.dataset.navTarget;
            if (targetShape) {
                navCanvasAnimation.setTarget(targetShape);
            }
        });
    });

    // Reset to idle when leaving the nav area
    const navContainer = document.querySelector('.menu-nav');
    if (navContainer) {
        navContainer.addEventListener('mouseleave', () => {
            if (navCanvasAnimation) {
                navCanvasAnimation.setTarget('idle');
            }
        });
    }

    // ── Submenu: mobile tap toggle ────────────────────────────────────────────
    // Desktop uses pure CSS :hover; mobile needs JS because touch has no hover.
    const submenuGroups = document.querySelectorAll('.menu-item-group');
    submenuGroups.forEach(group => {
        const trigger = group.querySelector('.has-submenu');
        if (!trigger) return;

        trigger.addEventListener('click', (e) => {
            if (window.innerWidth <= 1024 || window.matchMedia('(hover: none)').matches) {
                const isOpen = group.classList.contains('submenu-open');
                // First tap opens the submenu; a second tap on the already-open
                // parent falls through and navigates (CLAUDE.md §5.5) — without
                // this, narrow desktop windows could never reach the parent page.
                if (isOpen) return;
                e.preventDefault();
                e.stopPropagation();
                // Close any other open submenus first
                submenuGroups.forEach(g => {
                    if (g !== group) {
                        g.classList.remove('submenu-open');
                        const otherTrigger = g.querySelector('.has-submenu');
                        if (otherTrigger) otherTrigger.setAttribute('aria-expanded', 'false');
                    }
                });
                group.classList.add('submenu-open');
                trigger.setAttribute('aria-expanded', 'true');
            }
            // Desktop: link navigates normally; submenu is CSS :hover-driven
        });
    });

    // Helper: close all open submenus (called on menu close)
    function closeAllSubmenus() {
        submenuGroups.forEach(g => {
            g.classList.remove('submenu-open');
            const t = g.querySelector('.has-submenu');
            if (t) t.setAttribute('aria-expanded', 'false');
        });
    }

    // Update force closures — also close any open submenus on every menu close
    const originalForceClose = menuState.forceClose;
    menuState.forceClose = () => {
        closeAllSubmenus();
        if (originalForceClose) originalForceClose();
    };

    const originalAnimatedClose = menuState.animatedClose;
    menuState.animatedClose = () => {
        closeAllSubmenus();
        if (originalAnimatedClose) originalAnimatedClose();
    };
}

// ─── Shared Three.js loader ───────────────────────────────────────────────────
// One promise for the whole session. The old per-call injection raced: rapid
// Barba navigations injected three.min.js again while a previous copy was
// still downloading ("Multiple instances of Three.js" warning + duplicate
// megabytes parsed). Used by initCoursePage and initGlobe.
function loadThreeOnce(onReady) {
    if (typeof THREE !== 'undefined') { onReady(); return; }
    if (!window.__threePromise) {
        window.__threePromise = new Promise(resolve => {
            const s = document.createElement('script');
            s.src = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
            s.onload = resolve;
            document.head.appendChild(s);
        });
    }
    window.__threePromise.then(onReady);
}

// ─── Course Pages ─────────────────────────────────────────────────────────────
/* ============================================================
   initCurriculumTabs — § 3 "What You Will Master" year tabs
   ------------------------------------------------------------
   Added 2026-08-26 with the B.Sc./B.Des. curriculum rewrite. Plain
   class-toggle show/hide, deliberately NOT GSAP-driven: majesticCanvas
   reveals the .cur-tabs / .cur-panels wrappers, so no tween ever owns an
   individual module card's opacity (a card inside a display:none panel
   would otherwise stay at opacity 0 once its tab was selected).
   Scoped to `container` per §3.3. Registers cleanup per §3.4.
   ============================================================ */
function initCurriculumTabs(container) {
    const root = container.querySelector('.curriculum-years');
    if (!root) return;

    const tabs   = Array.from(root.querySelectorAll('.cur-tab'));
    const panels = Array.from(root.querySelectorAll('.cur-panel'));
    if (!tabs.length || tabs.length !== panels.length) return;

    const tabBar = root.querySelector('.cur-tabs');

    function select(idx) {
        // .majestic-panel sections are min-height:100vh and vertically centred, so
        // swapping in a shorter/taller panel re-centres the WHOLE section and the
        // tab bar slides out from under the pointer mid-scroll. Record where the
        // bar sits, swap, then re-pin it to the same viewport position.
        const before = tabBar ? tabBar.getBoundingClientRect().top : null;

        tabs.forEach((t, i) => {
            const on = i === idx;
            t.classList.toggle('is-active', on);
            t.setAttribute('aria-selected', on ? 'true' : 'false');
            t.tabIndex = on ? 0 : -1;
        });
        panels.forEach((p, i) => p.classList.toggle('is-active', i === idx));

        if (before !== null) {
            const drift = tabBar.getBoundingClientRect().top - before;
            if (Math.abs(drift) > 1) window.scrollBy(0, drift);
        }

        // Panel heights differ, so everything below phase-3 shifts. Let layout
        // settle first, then re-measure — ScrollTrigger caches start positions
        // and will not notice a DOM-driven height change on its own.
        if (window.ScrollTrigger) {
            requestAnimationFrame(() => ScrollTrigger.refresh());
        }
    }

    function onClick(e) {
        const i = tabs.indexOf(e.currentTarget);
        if (i > -1) select(i);
    }

    function onKeydown(e) {
        const i = tabs.indexOf(e.currentTarget);
        if (i < 0) return;
        let next = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown')     next = (i + 1) % tabs.length;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp')   next = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home')                               next = 0;
        else if (e.key === 'End')                                next = tabs.length - 1;
        if (next === null) return;
        e.preventDefault();
        select(next);
        tabs[next].focus();
    }

    tabs.forEach(t => {
        t.addEventListener('click', onClick);
        t.addEventListener('keydown', onKeydown);
    });

    if (!window.__cleanupRegistry) window.__cleanupRegistry = [];
    window.__cleanupRegistry.push(() => {
        tabs.forEach(t => {
            t.removeEventListener('click', onClick);
            t.removeEventListener('keydown', onKeydown);
        });
    });
}


function initCoursePage(container) {
    initCurriculumTabs(container);

    // Inject the majestic canvas element if missing directly to body (outside Barba container)
    let canvas = document.getElementById('majestic-canvas');
    if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.id = 'majestic-canvas';
        canvas.className = 'majestic-bg';
        document.body.insertBefore(canvas, document.body.firstChild);
    }
    canvas.style.display = 'block';

    function loadMajesticCanvas() {
        if (window.MajesticCanvas && typeof window.MajesticCanvas.init === 'function') {
            window.MajesticCanvas.init(container);
            return;
        }
        // Same dedupe as loadThreeOnce — don't inject the script twice when
        // a second course page is visited while the first copy still loads
        if (!window.__majesticPromise) {
            window.__majesticPromise = new Promise(resolve => {
                const s = document.createElement('script');
                s.src = 'assets/js/majesticCanvas.js?v=20261221seminar2';
                s.onload = resolve;
                document.head.appendChild(s);
            });
        }
        window.__majesticPromise.then(() => {
            if (window.MajesticCanvas && typeof window.MajesticCanvas.init === 'function') {
                window.MajesticCanvas.init(container);
            }
        });
    }

    loadThreeOnce(loadMajesticCanvas);
}

// ─── Seminar Page ─────────────────────────────────────────────────────────────
// seminarPage.js is only included by seminar.html, so a Barba navigation into
// the page from elsewhere loads it on demand (same dedupe as loadThreeOnce).
function initSeminar(container) {
    if (window.initSeminarPage) { window.initSeminarPage(container); return; }
    if (!window.__seminarPromise) {
        window.__seminarPromise = new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = 'assets/js/seminarPage.js?v=20261221seminar2';
            s.onload = resolve;
            s.onerror = () => { window.__seminarPromise = null; reject(new Error('seminarPage.js failed to load')); };
            document.head.appendChild(s);
        });
    }
    window.__seminarPromise
        .then(() => { if (window.initSeminarPage) window.initSeminarPage(container); })
        .catch(err => console.error('[seminar]', err));
}

// ─── Barba.js ─────────────────────────────────────────────────────────────────
function initBarba() {
    // ── Shutter Gate ─────────────────────────────────────────────────────────
    // Two panels close from top + bottom simultaneously, meeting at center.
    // Their neon inner edges converge → seam flashes → shutters fly apart.
    // Much more cinematic than a strip wipe; feels like a game loading gate.
    const topShutter = document.createElement('div');
    topShutter.className = 't-shutter t-shutter-top';

    const botShutter = document.createElement('div');
    botShutter.className = 't-shutter t-shutter-bot';

    // Thin neon line that flashes at the seam when shutters meet
    const seam = document.createElement('div');
    seam.className = 't-seam';

    document.body.append(topShutter, botShutter, seam);

    // Park shutters outside viewport — GSAP manages all transforms from here
    gsap.set(topShutter, { yPercent: -100 }); // above screen
    gsap.set(botShutter, { yPercent: 100 }); // below screen

    // Barba owns scroll (leave() resets to 0,0). The browser's automatic
    // restoration on back/forward fought that reset and landed mid-page
    // with stale ScrollTrigger state.
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

    barba.init({
        timeout: 5000,        // default 2s hard-navigates on slow connections
        preventRunning: true, // ignore clicks while a transition is in flight
        prevent: ({ el }) => { const h = el && el.getAttribute && el.getAttribute('href'); return h === 'index.html' || h === './' || h === '/'; },   // the home is its own page, 3D with no Barba: a full load
        transitions: [{
            name: 'shutter-gate',

            async leave() {
                // Menu animated close runs simultaneously — shutters hide it
                if (menuState.animatedClose) menuState.animatedClose();

                // Both shutters slam inward and meet at center. Engines keep
                // animating until they're hidden — destroying them before
                // this tween froze the old page visibly during the close.
                await gsap.to([topShutter, botShutter], {
                    yPercent: 0,
                    duration: 0.44,
                    ease: 'power3.inOut'
                });

                // Neon discharge at the seam where shutters collide
                gsap.to(seam, { opacity: 1, duration: 0.06 });
                gsap.to(seam, { opacity: 0, duration: 0.28, delay: 0.10 });

                // Old page is hidden behind the shutters — now tear it down.
                // Home page canvas + game cleanup
                if (window._homeGame)  { window._homeGame.destroy();  window._homeGame  = null; }
                if (window._heroCanvas) { window._heroCanvas.destroy(); window._heroCanvas = null; }

                // Instructor page cleanup (parallax, scroll listeners, hover timelines)
                if (window.__instrCleanup) window.__instrCleanup();

                // Contact page globe cleanup (Three.js renderer + event listeners)
                if (window.__globeCleanup) window.__globeCleanup();

                // Generic cleanup registry (e.g. initWhyIidea ScrollTrigger + listeners).
                // Isolate each entry — one throwing cleanup must not abort the
                // transition and leave the site stuck behind closed shutters.
                if (window.__cleanupRegistry) {
                    window.__cleanupRegistry.forEach(fn => {
                        try { fn(); } catch (err) { console.error('[barba] cleanup failed:', err); }
                    });
                    window.__cleanupRegistry = [];
                }

                // Remove page-specific body classes (Fix #2 — cleanup)
                document.body.classList.remove('page-contact');
                document.body.classList.remove('page-course');

                // Cleanly destroy and dispose of Three.js objects and scroll listeners on leaving
                if (window.MajesticCanvas && typeof window.MajesticCanvas.destroy === 'function') {
                    window.MajesticCanvas.destroy();
                }

                // Hold briefly — seam fades + browser paints new page under shutters
                await new Promise(r => setTimeout(r, 180));

                // Invisible cleanup
                ScrollTrigger.getAll().forEach(st => {
                    if (st !== headerScrollTrigger) st.kill();
                });
                window.scrollTo(0, 0);
            },

            async enter(data) {
                // Ensure header is visible on new page (fixes hidden hamburger bug)
                const siteHeader = document.querySelector('.site-header');
                if (siteHeader) {
                    siteHeader.style.transform = 'translateY(0)';
                }

                // New page starts invisible until shutters have cleared
                gsap.set(data.next.container, { opacity: 0 });

                // Brief paint pause
                await new Promise(r => setTimeout(r, 40));

                // New content fades in as shutters begin to part — house easing
                // for a smoother settle (opacity ONLY: the container stays the
                // single opacity owner; no transform that could disturb sticky
                // pins or ScrollTrigger.refresh measurement on enter).
                gsap.to(data.next.container, { opacity: 1, duration: 0.4, ease: 'expo.out' });

                // Shutters fly apart — top exits upward, bottom exits downward
                await gsap.to([topShutter, botShutter], {
                    yPercent: (i) => i === 0 ? -100 : 100,
                    duration: 0.44,
                    ease: 'power3.inOut'
                });
                // Shutters are now back at their parked positions — ready for next use
            },

            afterEnter(data) {
                // Sync HEAD tags (e.g., stylesheets specific to the new page like course.css)
                const newHeadMatch = data.next.html.match(/<head[^>]*>([\s\S.]*?)<\/head>/i);
                if (newHeadMatch) {
                    const tempDiv = document.createElement('div');
                    tempDiv.innerHTML = newHeadMatch[1];
                    const newStyles = Array.from(tempDiv.querySelectorAll('link[rel="stylesheet"]'));
                    const oldStyles = Array.from(document.head.querySelectorAll('link[rel="stylesheet"]'));
                    
                    newStyles.forEach(newStyle => {
                        const exists = oldStyles.some(oldStyle => oldStyle.getAttribute('href') === newStyle.getAttribute('href'));
                        if (!exists) {
                            const link = document.createElement('link');
                            link.rel = 'stylesheet';
                            link.href = newStyle.getAttribute('href');
                            document.head.appendChild(link);
                        }
                    });
                }

                // Fix: Remove old page-specific classes before adding new ones
                const oldPageClasses = [...document.body.classList].filter(c => c.startsWith('page-'));
                oldPageClasses.forEach(c => document.body.classList.remove(c));

                // Sync page-specific body classes from incoming HTML
                const bodyMatch = data.next.html.match(/<body[^>]*class="([^"]*)"/i);
                if (bodyMatch) {
                    const newClasses = bodyMatch[1].split(/\s+/);
                    newClasses.forEach(cls => {
                        if (cls && cls !== 'game-mode' && cls !== 'menu-open' && cls !== 'loaded') {
                            document.body.classList.add(cls);
                        }
                    });
                }

                const titleMatch = data.next.html.match(/<title[^>]*>([^<]*)<\/title>/i);
                if (titleMatch) document.title = titleMatch[1];

                // Fire analytics virtual pageview
                if (typeof gtag !== 'undefined') {
                    gtag('event', 'page_view', { page_path: window.location.pathname });
                }

                // Fix #1: Update active menu link to match new page
                updateActiveMenuLink();

                // Swap cursor to match new page theme
                if (window.GCursor) window.GCursor.setNamespace(data.next.namespace);

                // Isolate page inits — a throwing init must not abort
                // afterEnter (the deferred ScrollTrigger.refresh below still
                // has to run or every reveal on the new page breaks).
                try {
                    initHeroAnimation(data.next.container);
                    initGlobalScrollReveals(data.next.container);

                    if (data.next.namespace === 'about') {
                        if (window.initAboutPage) window.initAboutPage(data.next.container);
                    }

                    if (data.next.namespace === 'instructors') {
                        initInstructors(data.next.container, data.next.url);
                    }

                    if (data.next.namespace === 'contact') {
                        initContactPage(data.next.container);
                    }

                    if (data.next.namespace === 'programs') {
                        initPrograms(data.next.container);
                    }

                    if (data.next.namespace === 'admissions') {
                        initAdmissions(data.next.container);
                    }

                    if (data.next.namespace === 'course') {
                        initCoursePage(data.next.container);
                    }

                    if (data.next.namespace === 'media') {
                        if (window.initMediaPage) window.initMediaPage(data.next.container);
                    }

                    if (data.next.namespace === 'article') {
                        if (window.initArticlePage) window.initArticlePage(data.next.container);
                    }

                    if (data.next.namespace === 'seminar') {
                        initSeminar(data.next.container);
                    }
                } catch (err) {
                    console.error('[barba] page init failed:', err);
                }

                // Fix #4: Deferred ScrollTrigger refresh — runs after all page inits
                // have created their pinned sections so calculations are correct
                requestAnimationFrame(() => {
                    ScrollTrigger.refresh();
                });
            }
        }]
    });
}

// ─── Global Scroll Reveals & GTA 6 Section Stacking ──────────────────────────
function initGlobalScrollReveals(container) {
    if (!container || !container.querySelectorAll) return;
    gsap.registerPlugin(ScrollTrigger);

    // Only process sections NOT already pinned by page-specific inits
    // Skip .majestic-panel — course pages use their own canvas-driven reveals
    const sections = gsap.utils.toArray(
        container.querySelectorAll('section:not([data-reveal-skip]):not(.majestic-panel)')
    );

    const bgFallback = getComputedStyle(document.body).getPropertyValue('--bg-secondary').trim()
        || (document.body.classList.contains('game-mode') ? '#0c0c14' : '#ffffff');

    sections.forEach((sec, i) => {
        // Give each section a solid background so it masks the one behind it
        const bg = getComputedStyle(sec).backgroundColor;
        if (bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent') {
            sec.style.backgroundColor = bgFallback;
        }
        sec.style.position = 'relative';
        sec.style.zIndex = i + 10;
        sec.style.overflow = 'hidden'; // prevents yPercent bleed into adjacent sections

        // Scale-push: previous section shrinks as next scrolls over it (GTA 6 depth)
        if (i < sections.length - 1) {
            gsap.to(sec, {
                scale: 0.96, autoAlpha: 0.75, yPercent: -4,
                ease: 'none',
                scrollTrigger: {
                    trigger: sections[i + 1],
                    start: 'top bottom',
                    end: 'top top',
                    scrub: 0.8
                }
            });
        }
    });

    // Fix #5: Use gsap.fromTo() so animations work reliably on Barba re-visits

    // Heading reveal — cinematic slide-up. Resets while offscreen so the
    // journey replays when scrolling back up as well as down.
    container.querySelectorAll('section:not([data-reveal-skip]):not(.majestic-panel) h2, section:not([data-reveal-skip]):not(.majestic-panel) h3').forEach(el => {
        gsap.fromTo(el,
            { y: 50, opacity: 0 },
            {
                y: 0, opacity: 1, duration: 0.9, ease: 'power3.out',
                scrollTrigger: { trigger: el, start: 'top 88%', toggleActions: 'play reverse play reverse' }
            }
        );
    });

    // Body text reveal
    container.querySelectorAll('section:not([data-reveal-skip]):not(.majestic-panel) p').forEach(el => {
        if (el.closest('.hero, .hero-section, .page-hero-section, .instr-hero-section')) return;
        gsap.fromTo(el,
            { y: 24, opacity: 0 },
            {
                y: 0, opacity: 1, duration: 0.7, ease: 'power2.out',
                scrollTrigger: { trigger: el, start: 'top 90%', toggleActions: 'play reverse play reverse' }
            }
        );
    });

    // Card / step stagger (generic only, specialized cards have their own inits)
    container.querySelectorAll(
        'section:not([data-reveal-skip]):not(.majestic-panel) .card'
    ).forEach((el, i) => {
        gsap.fromTo(el,
            { y: 36, opacity: 0, scale: 0.97 },
            {
                y: 0, opacity: 1, scale: 1,
                duration: 0.65, delay: (i % 4) * 0.07, ease: 'power3.out',
                scrollTrigger: { trigger: el, start: 'top 88%', toggleActions: 'play reverse play reverse' }
            }
        );
    });
}

// ─── Hero entrance (runs on every page after Barba transition) ───────────────
function initHeroAnimation(container) {
    const title = container.querySelector('.hero-title');
    const subtitle = container.querySelector('.hero-subtitle');
    if (title) {
        gsap.from(title, { y: 60, opacity: 0, duration: 0.85, ease: 'power3.out', delay: 0.08 });
    }
    if (subtitle) {
        gsap.from(subtitle, { y: 28, opacity: 0, duration: 0.65, ease: 'power3.out', delay: 0.28 });
    }

    // ── Home Page: Canvas Parallax Scene + Signal Awakening game ─────────────
    const heroCanvas = container.querySelector('#hero-canvas');
    if (heroCanvas && window.HomeParallaxCanvas) {
        if (!window._heroCanvas) {
            window._heroCanvas = new window.HomeParallaxCanvas(heroCanvas);
        }
        // Boot game engine once canvas images are ready
        if (window.HomeGameEngine && !window._homeGame) {
            const startGame = () => {
                if (window._homeGame) return;
                window._homeGame = new window.HomeGameEngine(container);
                window._homeGame.start(window._heroCanvas);
            };
            // Images already loaded (e.g. Barba revisit with cached _heroCanvas)
            if (window._heroCanvas && Object.keys(window._heroCanvas.imgs).length >= 8) {
                setTimeout(startGame, 80);
            } else {
                // Wait for onReady callback fired after _init() completes
                window._heroCanvas.onReady = startGame;
            }
            // Failsafe: if the engine never boots (image decode failure, slow
            // network, context loss), reveal the hero content statically so the
            // page is never a content-less canvas.
            setTimeout(() => {
                if (!window._homeGame) {
                    const heroSec = container.querySelector('.hg-hero');
                    if (heroSec) heroSec.classList.add('hg-static');
                }
            }, 7000);
        }
    }
}


// ─── Canvas Icon Engine ────────────────────────────────────────────────────────
class WIDIconCanvas {
    constructor(wrap, type) {
        this.wrap = wrap;
        this.type = type;
        this.t = 0;
        this._gm = document.body.classList.contains('game-mode');

        // getComputedStyle gives accurate size regardless of GSAP transforms
        const csw = parseFloat(getComputedStyle(wrap).width);
        const sz = Math.max(isNaN(csw) ? 120 : Math.round(csw), 100);
        const dpr = Math.min(devicePixelRatio || 1, 1.5); // perf: cap DPR
        this.sz = sz;

        this.cvs = document.createElement('canvas');
        this.cvs.width = Math.round(sz * dpr);
        this.cvs.height = Math.round(sz * dpr);
        this.cvs.style.width = sz + 'px';
        this.cvs.style.height = sz + 'px';
        this.ctx = this.cvs.getContext('2d');
        this.ctx.scale(dpr, dpr);
        wrap.innerHTML = '';
        wrap.appendChild(this.cvs);

        this.mx = -999; this.my = -999;

        if (type === 'gamepad') { this._btnLit = [-1, 0]; }
        if (type === 'terrain') { this._off = 0; }
        if (type === 'pixels') {
            // Space Invader 8x8 — iconic game symbol
            const IV = [
                0, 1, 0, 0, 0, 0, 1, 0,
                0, 0, 1, 0, 0, 1, 0, 0,
                0, 1, 1, 1, 1, 1, 1, 0,
                1, 1, 0, 1, 1, 0, 1, 1,
                1, 1, 1, 1, 1, 1, 1, 1,
                1, 0, 1, 0, 0, 1, 0, 1,
                0, 0, 0, 1, 1, 0, 0, 0,
                0, 1, 0, 0, 0, 0, 1, 0
            ];
            this._px = IV.map(on => ({ on, ox: 0, oy: 0, vx: 0, vy: 0 }));
        }
        if (type === 'network') {
            const s = sz;
            this._layers = [
                [{ x: s * .15, y: s * .22 }, { x: s * .15, y: s * .50 }, { x: s * .15, y: s * .78 }],
                [{ x: s * .50, y: s * .34 }, { x: s * .50, y: s * .66 }],
                [{ x: s * .85, y: s * .50 }]
            ];
            this._pulses = [];
            this._NN_EDGES = [[0, 3], [0, 4], [1, 3], [1, 4], [2, 3], [2, 4], [3, 5], [4, 5]];
        }

        this._onMM = e => { const r = this.cvs.getBoundingClientRect(); this.mx = e.clientX - r.left; this.my = e.clientY - r.top; };
        this._onML = () => { this.mx = -999; this.my = -999; };
        this._onTM = e => { if (e.touches[0]) { const r = this.cvs.getBoundingClientRect(); this.mx = e.touches[0].clientX - r.left; this.my = e.touches[0].clientY - r.top; } };
        this._onTE = () => { this.mx = -999; this.my = -999; };
        this._onTH = () => { this._gm = document.body.classList.contains('game-mode'); };
        this.cvs.addEventListener('mousemove', this._onMM);
        this.cvs.addEventListener('mouseleave', this._onML);
        this.cvs.addEventListener('touchmove', this._onTM, { passive: true });
        this.cvs.addEventListener('touchend', this._onTE);
        document.addEventListener('themeChanged', this._onTH);

        this._raf = null;
        this._running = false;
        this._active = false;
        this._lastTs = 0;
        this._onVisIC = () => this._sync();
        document.addEventListener('visibilitychange', this._onVisIC);
        this._draw(); // static first frame — animation starts via setActive()
    }

    /** Pause/resume gate. initWhyIidea drives this from a ScrollTrigger so
        the four icon canvases only animate while the WID section is on
        screen (previously they ran for the page's whole lifetime). Mobile
        and reduced-motion paths never activate them → static icons. */
    setActive(on) { this._active = !!on; this._sync(); }

    _sync() {
        const want = this._active && !document.hidden;
        if (want === this._running) return;
        this._running = want;
        cancelAnimationFrame(this._raf);
        if (want) {
            this._lastTs = 0;
            const loop = (ts) => {
                if (!this._running) return;
                // Delta time: same speed on 60Hz and 120Hz+ displays
                const dt = this._lastTs ? Math.min((ts - this._lastTs) / 1000, 0.05) : 0.016;
                this._lastTs = ts;
                this.t += dt;
                this._draw();
                this._raf = requestAnimationFrame(loop);
            };
            this._raf = requestAnimationFrame(loop);
        }
    }

    get _col() { return this._gm ? '#00FFCC' : '#4361ee'; }
    get _col2() { return this._gm ? '#FF00FF' : '#7209b7'; }

    destroy() {
        this._running = false;
        this._active = false;
        cancelAnimationFrame(this._raf);
        this.cvs.removeEventListener('mousemove', this._onMM);
        this.cvs.removeEventListener('mouseleave', this._onML);
        this.cvs.removeEventListener('touchmove', this._onTM);
        this.cvs.removeEventListener('touchend', this._onTE);
        document.removeEventListener('themeChanged', this._onTH);
        document.removeEventListener('visibilitychange', this._onVisIC);
    }

    _arc(x, y, r) { this.ctx.beginPath(); this.ctx.arc(x, y, r, 0, Math.PI * 2); }

    _rrect(x, y, w, h, r) {
        const c = this.ctx;
        c.beginPath();
        c.moveTo(x + r, y);
        c.arcTo(x + w, y, x + w, y + h, r);
        c.arcTo(x + w, y + h, x, y + h, r);
        c.arcTo(x, y + h, x, y, r);
        c.arcTo(x, y, x + w, y, r);
        c.closePath();
    }

    _draw() {
        this.ctx.clearRect(0, 0, this.sz, this.sz);
        switch (this.type) {
            case 'gamepad': this._gamepad(); break;
            case 'terrain': this._terrain(); break;
            case 'pixels': this._pixels(); break;
            case 'network': this._network(); break;
        }
    }

    _gamepad() {
        const { ctx, sz: s, t, mx, my, _col } = this;
        const c = s / 2;
        const hover = mx > 0 && mx < s && my > 0 && my < s;

        // Body shell
        const bw = s * 0.82, bh = s * 0.50, bx = (s - bw) / 2, by = (s - bh) / 2;
        this._rrect(bx, by, bw, bh, bh * 0.44);
        ctx.strokeStyle = _col; ctx.lineWidth = 1.8;
        ctx.globalAlpha = 0.60 + 0.18 * Math.sin(t * 1.4); ctx.stroke();
        ctx.fillStyle = _col; ctx.globalAlpha = 0.06; ctx.fill();
        ctx.globalAlpha = 1;

        // L1 / R1 bumpers
        [
            [bx + s * 0.04, by, bx + bw * 0.41, by - s * 0.09],
            [bx + bw * 0.59, by, bx + bw - s * 0.04, by - s * 0.09]
        ].forEach(([x1, y1, x2, y2]) => {
            ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo((x1 + x2) / 2, Math.min(y1, y2) * 0.97, x2, y2);
            ctx.strokeStyle = _col; ctx.lineWidth = 1.5; ctx.globalAlpha = 0.45; ctx.stroke(); ctx.globalAlpha = 1;
        });

        // D-pad
        const dpx = bx + bw * 0.24, dpy = c, ds = s * 0.072;
        ctx.fillStyle = _col; ctx.globalAlpha = 0.65;
        [[0, -2.2], [0, 1.2], [-2.2, 0], [1.2, 0], [0, 0]].forEach(([dx, dy]) =>
            ctx.fillRect(dpx + dx * ds - ds / 2, dpy + dy * ds - ds / 2, ds, ds));
        ctx.globalAlpha = 1;

        // ABXY buttons
        const btX = bx + bw * 0.76, btY = c, br = s * 0.052;
        const BCOL = ['#f59e0b', '#ef4444', '#22c55e', '#3b82f6'];
        const BPOS = [[0, -2.4], [2.4, 0], [0, 2.4], [-2.4, 0]];
        if (hover && Math.random() < 0.025)
            this._btnLit = [Math.floor(Math.random() * 4), t + 0.45];
        BPOS.forEach(([ox, oy], i) => {
            const lit = hover && i === this._btnLit[0] && t < this._btnLit[1];
            this._arc(btX + ox * br, btY + oy * br, br);
            ctx.fillStyle = lit ? BCOL[i] : _col;
            ctx.globalAlpha = lit ? 1 : 0.50;
            if (lit) { ctx.shadowColor = BCOL[i]; ctx.shadowBlur = 14; }
            ctx.fill(); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
        });

        // Analog sticks
        [[bx + bw * 0.36, c + s * 0.11], [bx + bw * 0.64, c + s * 0.11]].forEach(([jx, jy], i) => {
            const tx = hover ? (mx - c) / c * 5 * (i ? -0.5 : 0.5) : 0;
            const ty = hover ? (my - c) / c * 4 * 0.5 : 0;
            this._arc(jx, jy, s * 0.072);
            ctx.strokeStyle = _col; ctx.lineWidth = 1.5; ctx.globalAlpha = 0.40; ctx.stroke(); ctx.globalAlpha = 1;
            this._arc(jx + tx, jy + ty, s * 0.036);
            ctx.fillStyle = _col; ctx.globalAlpha = 0.90; ctx.fill(); ctx.globalAlpha = 1;
        });

        // Home button
        this._arc(c, c - s * 0.055, s * 0.040);
        ctx.fillStyle = _col; ctx.globalAlpha = 0.30 + 0.20 * Math.sin(t * 2.0); ctx.fill(); ctx.globalAlpha = 1;

        // Select / Start
        [-s * 0.10, s * 0.10].forEach(ox => {
            this._arc(c + ox, c - s * 0.055, s * 0.018);
            ctx.fillStyle = _col; ctx.globalAlpha = 0.32; ctx.fill(); ctx.globalAlpha = 1;
        });
    }

    _terrain() {
        const { ctx, sz: s, t, mx, my, _col, _col2 } = this;
        const hover = mx > 0 && mx < s && my > 0 && my < s;
        this._off += hover ? 0.026 : 0.010;
        const o = this._off, amp = hover ? 0.20 : 0.12;

        // Stars
        [[s * .78, s * .12], [s * .88, s * .26], [s * .14, s * .16], [s * .24, s * .34], [s * .91, s * .08]].forEach(([sx, sy], i) => {
            this._arc(sx, sy, 1.5);
            ctx.fillStyle = _col;
            ctx.globalAlpha = 0.35 + 0.30 * Math.sin(t * 1.4 + i * 1.1); ctx.fill(); ctx.globalAlpha = 1;
        });

        // 3 mountain layers (back to front)
        [[0.80, amp * 0.9, 0.85, 0.55], [0.66, amp * 1.1, 1.5, 0.48], [0.54, amp, 2.2, 0.42]]
            .forEach(([yb, a, sp, al], li) => {
                ctx.beginPath();
                for (let x = 0; x <= s; x += 2) {
                    const y = s * yb - s * a * Math.sin(x / s * Math.PI * 2 * sp + o * (1 + li * 0.3));
                    x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
                }
                ctx.lineTo(s, s); ctx.lineTo(0, s); ctx.closePath();
                ctx.fillStyle = _col; ctx.globalAlpha = al * 0.13; ctx.fill();
                ctx.strokeStyle = _col; ctx.lineWidth = 1.6; ctx.globalAlpha = al; ctx.stroke();
                ctx.globalAlpha = 1;
            });

        // Peak flag
        const peakX = s * 0.5;
        const peakY = s * 0.54 - s * amp * Math.sin(peakX / s * Math.PI * 2 * 2.2 + o);
        ctx.beginPath(); ctx.moveTo(peakX, peakY - 2); ctx.lineTo(peakX, peakY - s * 0.12);
        ctx.strokeStyle = hover ? _col2 : _col; ctx.lineWidth = 1.5;
        ctx.globalAlpha = 0.8; ctx.stroke(); ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.moveTo(peakX, peakY - s * 0.12);
        ctx.lineTo(peakX + s * 0.07, peakY - s * 0.09);
        ctx.lineTo(peakX, peakY - s * 0.06);
        ctx.closePath();
        ctx.fillStyle = hover ? _col2 : _col;
        if (hover) { ctx.shadowColor = _col; ctx.shadowBlur = 10; }
        ctx.globalAlpha = 0.90; ctx.fill(); ctx.shadowBlur = 0; ctx.globalAlpha = 1;

        // Ground + perspective grid
        ctx.beginPath(); ctx.moveTo(0, s * 0.86); ctx.lineTo(s, s * 0.86);
        ctx.strokeStyle = _col; ctx.lineWidth = 1; ctx.globalAlpha = 0.22; ctx.stroke(); ctx.globalAlpha = 1;
        for (let xi = 0; xi <= 5; xi++) {
            const x0 = (xi / 5) * s;
            ctx.beginPath(); ctx.moveTo(x0, s * 0.86); ctx.lineTo(s / 2 + (x0 - s / 2) * 0.1, s);
            ctx.strokeStyle = _col; ctx.lineWidth = 0.8; ctx.globalAlpha = 0.10; ctx.stroke(); ctx.globalAlpha = 1;
        }
    }

    _pixels() {
        const { ctx, sz: s, t, mx, my, _col } = this;
        const cols = 8, pad = s * 0.09;
        const cell = (s - pad * 2) / cols;
        const r = cell * 0.40;
        const hover = mx > 0 && mx < s && my > 0 && my < s;

        this._px.forEach((px, i) => {
            if (!px.on) return;
            const col = i % cols, row = Math.floor(i / cols);
            const bx = pad + col * cell + cell / 2;
            const by = pad + row * cell + cell / 2;

            if (hover) {
                const dx = (bx + px.ox) - mx, dy = (by + px.oy) - my;
                const dist = Math.hypot(dx, dy);
                if (dist < s * 0.40 && dist > 0) {
                    const force = ((s * 0.40 - dist) / (s * 0.40)) * 1.8;
                    px.vx += (dx / dist) * force;
                    px.vy += (dy / dist) * force;
                }
            }
            px.vx += -px.ox * 0.16; px.vy += -px.oy * 0.16;
            px.vx *= 0.80; px.vy *= 0.80;
            px.ox += px.vx; px.oy += px.vy;

            const prox = hover ? Math.max(0, 1 - Math.hypot(bx + px.ox - mx, by + px.oy - my) / (s * 0.42)) : 0;
            const pulse = 0.65 + 0.35 * Math.sin(t * 1.7 + i * 0.50);

            if (prox > 0.25) { ctx.shadowColor = _col; ctx.shadowBlur = 9 * prox; }
            ctx.beginPath();
            ctx.rect(bx + px.ox - r, by + px.oy - r, r * 2, r * 2);
            ctx.fillStyle = _col;
            ctx.globalAlpha = Math.min(1, pulse + prox * 0.45); ctx.fill();
            ctx.shadowBlur = 0; ctx.globalAlpha = 1;
        });
    }

    _network() {
        const { ctx, sz: s, t, mx, my, _col, _col2 } = this;
        const allNodes = this._layers.flat();

        if (Math.random() < 0.016)
            this._pulses.push({ e: Math.floor(Math.random() * this._NN_EDGES.length), p: 0 });

        // Edges
        this._NN_EDGES.forEach(([a, b], ei) => {
            const na = allNodes[a], nb = allNodes[b];
            const mid = { x: (na.x + nb.x) / 2, y: (na.y + nb.y) / 2 };
            const glow = mx > 0 ? Math.max(0, 1 - Math.hypot(mid.x - mx, mid.y - my) / (s * 0.45)) : 0;
            ctx.beginPath(); ctx.moveTo(na.x, na.y); ctx.lineTo(nb.x, nb.y);
            ctx.strokeStyle = _col; ctx.lineWidth = 0.8 + glow * 1.8;
            ctx.globalAlpha = 0.14 + glow * 0.55 + 0.06 * Math.sin(t * 2 + ei);
            ctx.stroke(); ctx.globalAlpha = 1;
        });

        // Data pulses
        this._pulses = this._pulses.filter(pu => {
            pu.p += 0.020;
            if (pu.p > 1) return false;
            const [a, b] = this._NN_EDGES[pu.e];
            const na = allNodes[a], nb = allNodes[b];
            const px = na.x + (nb.x - na.x) * pu.p;
            const py = na.y + (nb.y - na.y) * pu.p;
            ctx.shadowColor = _col; ctx.shadowBlur = 7;
            this._arc(px, py, 2.8);
            ctx.fillStyle = _col; ctx.globalAlpha = 0.95; ctx.fill();
            ctx.shadowBlur = 0; ctx.globalAlpha = 1;
            return true;
        });

        // Nodes
        allNodes.forEach((n, i) => {
            const isOut = i === 5, isHid = i >= 3 && i <= 4;
            const dist = mx > 0 ? Math.hypot(n.x - mx, n.y - my) : 999;
            const glow = Math.max(0, 1 - dist / (s * 0.28));
            const baseR = isOut ? s * 0.072 : isHid ? s * 0.048 : s * 0.038;
            const nodeR = baseR * (1 + glow * 0.5) + (isOut ? Math.sin(t * 1.5) * 1.5 : 0);
            const col = isOut ? _col2 : _col;

            if (glow > 0.15 || isOut) {
                ctx.strokeStyle = col; ctx.lineWidth = 1;
                this._arc(n.x, n.y, nodeR + 4.5);
                ctx.globalAlpha = (glow + (isOut ? 0.25 : 0)) * 0.45; ctx.stroke(); ctx.globalAlpha = 1;
            }
            if (glow > 0.2 || isOut) { ctx.shadowColor = col; ctx.shadowBlur = 10 + 6 * glow; }
            this._arc(n.x, n.y, nodeR);
            ctx.fillStyle = col;
            ctx.globalAlpha = 0.45 + glow * 0.55 + (isOut ? 0.20 : 0.08) * Math.sin(t * 2 + i);
            ctx.fill(); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
        });

        // Tiny layer labels
        ctx.fillStyle = _col; ctx.font = Math.round(s * 0.072) + 'px monospace'; ctx.textAlign = 'center';
        ctx.globalAlpha = 0.22;
        [['IN', s * .15], ['HID', s * .50], ['OUT', s * .85]].forEach(([label, lx]) => ctx.fillText(label, lx, s * 0.93));
        ctx.globalAlpha = 1; ctx.textAlign = 'left';
    }
}

// ─── WID Dancing Robot Canvas ─────────────────────────────────────────────────
class WIDRobotCanvas {
    constructor(wrap) {
        this._wrap = wrap;
        this._canvas = document.createElement('canvas');
        this._canvas.style.cssText = 'width:100%;height:100%;display:block;';
        wrap.appendChild(this._canvas);
        this._ctx = this._canvas.getContext('2d');
        this._t = 0;
        this._resize();
        this._onResize = () => this._resize();
        window.addEventListener('resize', this._onResize);
        this._raf = requestAnimationFrame(this._tick.bind(this));
    }

    _resize() {
        const dpr = Math.min(window.devicePixelRatio, 1.5); // perf: cap DPR
        const r = this._wrap.getBoundingClientRect();
        const w = r.width || 180, h = r.height || 260;
        this._canvas.width = w * dpr;
        this._canvas.height = h * dpr;
        this._ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this._w = w; this._h = h;
    }

    _tick() {
        this._t += 0.018;
        this._draw();
        this._raf = requestAnimationFrame(this._tick.bind(this));
    }

    _css(v, fb) {
        return getComputedStyle(document.documentElement).getPropertyValue(v).trim() || fb;
    }

    _rr(x, y, w, h, r, fill) {
        const c = this._ctx;
        c.beginPath();
        c.moveTo(x + r, y); c.lineTo(x + w - r, y);
        c.arcTo(x + w, y, x + w, y + r, r);
        c.lineTo(x + w, y + h - r);
        c.arcTo(x + w, y + h, x + w - r, y + h, r);
        c.lineTo(x + r, y + h);
        c.arcTo(x, y + h, x, y + h - r, r);
        c.lineTo(x, y + r);
        c.arcTo(x, y, x + r, y, r);
        c.closePath();
        c.fillStyle = fill; c.fill();
    }

    _draw() {
        const c = this._ctx, t = this._t, W = this._w, H = this._h;
        c.clearRect(0, 0, W, H);
        const c1 = this._css('--accent-primary', '#4361ee');
        const c2 = this._css('--accent-secondary', '#7209b7');

        const beat = Math.sin(t * Math.PI * 2 * 1.8);
        const beat2 = Math.cos(t * Math.PI * 2 * 1.8);
        const bob = beat * 5;

        // Fit robot (~140w × 220h units) into canvas
        const S = Math.min(W / 160, H / 240) * 0.88;
        c.save();
        c.translate(W * 0.5, H * 0.50);
        c.scale(S, S);

        // ── Legs (behind body) ──
        c.save(); c.translate(0, bob);
        const swing = beat * 20;
        // Left leg
        c.save(); c.translate(-18, 38); c.rotate(swing * Math.PI / 180);
        this._rr(-10, 0, 20, 46, 8, c1);
        this._rr(-14, 42, 28, 14, 5, c2);
        c.restore();
        // Right leg
        c.save(); c.translate(18, 38); c.rotate(-swing * Math.PI / 180);
        this._rr(-10, 0, 20, 46, 8, c1);
        this._rr(-14, 42, 28, 14, 5, c2);
        c.restore();

        // ── Body ──
        this._rr(-32, -22, 64, 62, 10, c1);
        this._rr(-18, -8, 36, 28, 6, c2); // chest panel
        // Chest light pulse
        const pulse = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 1.8);
        c.save(); c.shadowColor = '#fff'; c.shadowBlur = 6 + pulse * 14;
        this._rr(-7, 0, 14, 14, 3, '#fff');
        c.restore();
        // Shoulder bolts
        c.fillStyle = c2;
        c.beginPath(); c.arc(-32, -14, 5, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.arc(32, -14, 5, 0, Math.PI * 2); c.fill();

        // ── Arms ──
        const la = 0.45 + beat * 0.75;
        const ra = -(0.45 + beat * 0.75);
        c.save(); c.translate(-38, -14); c.rotate(la);
        this._rr(-8, 0, 16, 44, 8, c1);
        c.beginPath(); c.arc(0, 48, 9, 0, Math.PI * 2); c.fillStyle = c2; c.fill();
        c.restore();
        c.save(); c.translate(38, -14); c.rotate(ra);
        this._rr(-8, 0, 16, 44, 8, c1);
        c.beginPath(); c.arc(0, 48, 9, 0, Math.PI * 2); c.fillStyle = c2; c.fill();
        c.restore();

        // ── Head ──
        c.save(); c.translate(0, -22 + bob * 0.4); c.rotate(beat2 * 4 * Math.PI / 180);
        c.shadowColor = c1; c.shadowBlur = 14;
        this._rr(-26, -52, 52, 48, 12, c1);
        c.shadowBlur = 0;
        // Antenna
        c.strokeStyle = c2; c.lineWidth = 4; c.lineCap = 'round';
        c.beginPath(); c.moveTo(0, -52); c.lineTo(0, -72); c.stroke();
        c.save(); c.shadowColor = c2; c.shadowBlur = 12;
        c.beginPath(); c.arc(0, -77, 6, 0, Math.PI * 2); c.fillStyle = c2; c.fill();
        c.restore();
        // Eyes
        const blink = Math.sin(t * 0.7) > 0.9;
        if (!blink) {
            c.save(); c.shadowColor = '#fff'; c.shadowBlur = 10; c.fillStyle = '#fff';
            c.beginPath(); c.ellipse(-12, -35, 8, 9, 0, 0, Math.PI * 2); c.fill();
            c.beginPath(); c.ellipse(12, -35, 8, 9, 0, 0, Math.PI * 2); c.fill();
            c.restore();
            c.fillStyle = c2;
            c.beginPath(); c.arc(-12 + beat * 3, -35, 4, 0, Math.PI * 2); c.fill();
            c.beginPath(); c.arc(12 + beat * 3, -35, 4, 0, Math.PI * 2); c.fill();
        } else {
            c.strokeStyle = '#fff'; c.lineWidth = 3; c.lineCap = 'round';
            c.beginPath(); c.moveTo(-18, -35); c.lineTo(-6, -35); c.stroke();
            c.beginPath(); c.moveTo(6, -35); c.lineTo(18, -35); c.stroke();
        }
        // Mouth
        c.strokeStyle = beat > 0.2 ? '#fff' : c2; c.lineWidth = 3; c.lineCap = 'round';
        if (beat > 0.2) {
            c.beginPath(); c.arc(0, -17, 9, 0.1 * Math.PI, 0.9 * Math.PI); c.stroke();
        } else {
            c.beginPath(); c.moveTo(-9, -18); c.lineTo(9, -18); c.stroke();
        }
        c.restore(); // head
        c.restore(); // bob

        // ── Floating music notes ──
        for (let i = 0; i < 3; i++) {
            const phase = (t * 0.55 + i * 0.75) % 2;
            if (phase > 1) continue;
            const nx = W * 0.5 + S * (52 + i * 16);
            const ny = H * 0.50 + S * (-60) - phase * 70 * S;
            const alpha = phase < 0.7 ? 0.85 : (1 - (phase - 0.7) / 0.3) * 0.85;
            c.save();
            c.globalAlpha = alpha;
            c.fillStyle = i % 2 === 0 ? c2 : c1;
            c.strokeStyle = i % 2 === 0 ? c2 : c1;
            c.lineWidth = 2;
            c.beginPath(); c.ellipse(nx, ny, 6, 4.5, -0.45, 0, Math.PI * 2); c.fill();
            c.beginPath(); c.moveTo(nx + 5.5, ny); c.lineTo(nx + 5.5, ny - 14); c.stroke();
            c.restore();
        }

        c.restore(); // global
    }

    destroy() {
        cancelAnimationFrame(this._raf);
        window.removeEventListener('resize', this._onResize);
        if (this._canvas.parentNode) this._canvas.parentNode.removeChild(this._canvas);
    }
}

// ─── "Why IIDEA Exists" Section ───────────────────────────────────────────────
function initWhyIidea(container = document) {
    const section = container.querySelector('.wid-section');
    if (!section) return;

    section.dataset.revealSkip = '';

    // ── DOM refs (new class names) ────────────────────────────────────────────
    const icons     = [...section.querySelectorAll('.wid-icon')];  // 4 corner icons
    const heading   = section.querySelector('.wid-heading');        // heading container
    const words     = [...section.querySelectorAll('.wid-word')];   // WHY, IIDEA, EXISTS
    const textLayer = section.querySelector('.wid-text');           // text container
    const lines     = [...section.querySelectorAll('.wid-line')];   // paragraphs
    const robot     = null;
    const hint      = section.querySelector('.wid-hint');

    // ── Cleanup ───────────────────────────────────────────────────────────────
    let _st = null, _icons = [], _robot = null, _iconST = null;
    function cleanup() {
        if (_st) { _st.kill(); _st = null; }
        if (_iconST) { _iconST.kill(); _iconST = null; }
        gsap.killTweensOf([heading, textLayer, ...words, ...icons, ...lines, robot, hint].filter(Boolean));
        _icons.forEach(ic => ic.destroy()); _icons = [];
        if (_robot) { _robot.destroy(); _robot = null; }
    }
    if (!window.__cleanupRegistry) window.__cleanupRegistry = [];
    window.__cleanupRegistry.push(cleanup);

    // ── Canvas icons ──────────────────────────────────────────────────────────
    ['gamepad', 'terrain', 'pixels', 'network'].forEach((type, i) => {
        if (icons[i]) _icons.push(new WIDIconCanvas(icons[i], type));
    });

    // Robot canvas intentionally disabled.

    // ── Reduced-motion: show everything statically ────────────────────────────
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        gsap.set(words,     { autoAlpha: 1, y: 0 });
        gsap.set(lines,     { autoAlpha: 1, y: 0 });
        gsap.set(icons,     { x: 0, y: 0, rotation: 0, autoAlpha: 1 });
        if (robot) gsap.set(robot, { autoAlpha: 1, x: 0 });
        return;
    }

    // ── Mobile: skip pin animation — show text content statically ─────────────
    // The 600% scroll pin creates blank space on mobile. Show content directly.
    if (window.matchMedia('(max-width: 768px), (pointer: coarse)').matches) {
        gsap.set(heading,   { autoAlpha: 0 });
        gsap.set(words,     { autoAlpha: 0 });
        gsap.set(textLayer, { autoAlpha: 1 });
        gsap.set(lines,     { autoAlpha: 1, y: 0 });
        gsap.set(icons,     { autoAlpha: 0.5, x: 0, y: 0, rotation: 0 });
        if (robot) gsap.set(robot, { autoAlpha: 1, x: 0 });
        if (hint) hint.classList.add('hidden');
        return;
    }

    // ── Initial states — autoAlpha keeps visibility in sync automatically ─────
    gsap.set(heading,   { autoAlpha: 0 });
    gsap.set(words,     { autoAlpha: 0, y: 40 });
    gsap.set(textLayer, { autoAlpha: 0 });
    gsap.set(lines,     { autoAlpha: 0, y: 26 });
    if (robot) gsap.set(robot, { autoAlpha: 0, x: '18vw' });
    // Icons start at corner positions, softly visible so section never looks blank
    gsap.set(icons, { autoAlpha: 0.22, x: 0, y: 0, rotation: 0 });

    // ── Timeline ──────────────────────────────────────────────────────────────
    // Phase 1 (0 → 0.4):   icons fade up to full opacity
    // Phase 2 (0.2 → 0.9): heading + words stagger in
    // Phase 3 (1.2 → 1.8): heading + icons fade out (clear stage) AND text + robot enter seamlessly
    const tl = gsap.timeline({
        scrollTrigger: {
            trigger: section,
            start: 'top top',
            end: '+=280%',
            pin: true,
            // pinReparent: moves element to <body> during pin so Barba container
            // transforms (page transitions) don't break position:fixed placement.
            pinReparent: true,
            scrub: 0.8,
            onUpdate: (self) => {
                if (hint) hint.classList.toggle('hidden', self.progress > 0.02);
            }
        }
    });
    _st = tl.scrollTrigger;

    // Phase 1: icons pulse to full brightness
    if (icons[0]) tl.to(icons[0], { autoAlpha: 1, duration: 0.4, ease: 'power2.out' }, 0);
    if (icons[1]) tl.to(icons[1], { autoAlpha: 1, duration: 0.4, ease: 'power2.out' }, 0.05);
    if (icons[2]) tl.to(icons[2], { autoAlpha: 1, duration: 0.4, ease: 'power2.out' }, 0.1);
    if (icons[3]) tl.to(icons[3], { autoAlpha: 1, duration: 0.4, ease: 'power2.out' }, 0.15);

    // Phase 2: heading fades in, words stagger up (overlaps Phase 1 slightly)
    tl.to(heading, { autoAlpha: 1, duration: 0.4, ease: 'power2.out' }, 0.2)
      .to(words,   { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.08, ease: 'back.out(1.4)' }, 0.2);

    // Phase 3: Outbound overlap - heading + icons fade out WHILE text + robot fade in seamlessly
    tl.to(heading, { autoAlpha: 0, duration: 0.5, ease: 'power2.inOut' }, 1.2)
      .to(words,   { autoAlpha: 0, duration: 0.4 }, 1.2);
    if (icons[0]) tl.to(icons[0], { autoAlpha: 0, duration: 0.4 }, 1.25);
    if (icons[1]) tl.to(icons[1], { autoAlpha: 0, duration: 0.4 }, 1.27);
    if (icons[2]) tl.to(icons[2], { autoAlpha: 0, duration: 0.4 }, 1.30);
    if (icons[3]) tl.to(icons[3], { autoAlpha: 0, duration: 0.4 }, 1.32);

    // Phase 4: Text layer reveals, lines stagger in, robot enters (overlapped with outbound)
    tl.to(textLayer, { autoAlpha: 1, duration: 0.4, ease: 'power2.out' }, 1.35);
    if (robot) tl.to(robot, { autoAlpha: 1, x: 0, duration: 0.8, ease: 'power3.out' }, 1.35);
    tl.to(lines, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.2, ease: 'power2.out' }, 1.45);

    // Icon canvases animate only while the WID section is on screen:
    // 100% approach + 280% pin + 100% exit. Outside that range four RAF
    // loops were running for the page's entire lifetime.
    if (_icons.length) {
        _iconST = ScrollTrigger.create({
            trigger: section,
            start: 'top bottom',
            end: '+=480%',
            onToggle: self => _icons.forEach(ic => ic.setActive(self.isActive)),
        });
        _icons.forEach(ic => ic.setActive(_iconST.isActive));
    }
}

// ─── Contact Page ─────────────────────────────────────────────────────────────
// ─── Contact Globe (Three.js) ─────────────────────────────────────────────────
function initGlobe(container) {
    const canvas = container.querySelector('#globe-canvas');
    if (!canvas || window.innerWidth < 320) return;

    // Dynamically load Three.js if not already available (needed for Barba navigation)
    if (typeof THREE === 'undefined') {
        loadThreeOnce(() => initGlobe(container));
        return;
    }

    // perf: on weak/older devices (window.__PERF.lite) the globe is the single
    // heaviest thing on the site — drop antialias, halve the point cloud + star
    // field, and throttle to 30fps. Capable devices render the full-fidelity globe.
    const _lite = !!(window.__PERF && window.__PERF.lite);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.z = 4.2;
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: !_lite });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, window.innerWidth < 768 ? 1 : 1.5)); // perf: cap globe DPR for older devices

    const isGame = () => document.body.classList.contains('game-mode');

    const dotMat = new THREE.PointsMaterial({ color: isGame() ? 0x00e7c2 : 0x4361ee, size: 0.018, transparent: true, opacity: isGame() ? 0.5 : 0.8 });
    const ring1Mat = new THREE.MeshBasicMaterial({ color: isGame() ? 0x7b2fff : 0x7209b7, side: THREE.DoubleSide, transparent: true, opacity: isGame() ? 0.35 : 0.6 });
    const ring2Mat = new THREE.MeshBasicMaterial({ color: isGame() ? 0x00ccaa : 0x4361ee, side: THREE.DoubleSide, transparent: true, opacity: isGame() ? 0.18 : 0.4 });
    const starMat = new THREE.PointsMaterial({ color: isGame() ? 0x00e7c2 : 0x4361ee, size: 0.025, transparent: true, opacity: isGame() ? 0.2 : 0.5 });

    const _seg = _lite ? 40 : 64;   // perf: fewer sphere segments → fewer points in lite mode
    const dotSphere = new THREE.Points(new THREE.SphereGeometry(1.6, _seg, _seg), dotMat);
    scene.add(dotSphere);

    const ring1 = new THREE.Mesh(new THREE.RingGeometry(2.0, 2.03, 128), ring1Mat);
    ring1.rotation.x = Math.PI / 2.5;
    scene.add(ring1);

    const ring2 = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.32, 128), ring2Mat);
    ring2.rotation.x = Math.PI / 1.8;
    ring2.rotation.y = Math.PI / 6;
    scene.add(ring2);

    const _starN = _lite ? 200 : 500;   // perf: smaller star field in lite mode
    const starPos = new Float32Array(_starN * 3);
    for (let i = 0; i < _starN * 3; i++) starPos[i] = (Math.random() - 0.5) * 25;
    const starGeom = new THREE.BufferGeometry();
    starGeom.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const stars = new THREE.Points(starGeom, starMat);
    scene.add(stars);

    let tgtX = 0, tgtY = 0, curX = 0, curY = 0, _rafId;

    const _mouseHandler = e => {
        tgtX = (e.clientY / window.innerHeight - 0.5) * 0.5;
        tgtY = (e.clientX / window.innerWidth - 0.5) * 0.7;
    };
    const _resizeHandler = () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    };
    const _themeHandler = e => {
        const g = e.detail.isGameMode;
        dotMat.color.setHex(g ? 0x00e7c2 : 0x4361ee);
        dotMat.opacity = g ? 0.5 : 0.8;
        ring1Mat.color.setHex(g ? 0x7b2fff : 0x7209b7);
        ring1Mat.opacity = g ? 0.35 : 0.6;
        ring2Mat.color.setHex(g ? 0x00ccaa : 0x4361ee);
        ring2Mat.opacity = g ? 0.18 : 0.4;
        starMat.color.setHex(g ? 0x00e7c2 : 0x4361ee);
        starMat.opacity = g ? 0.2 : 0.5;
    };

    document.addEventListener('mousemove', _mouseHandler);
    window.addEventListener('resize', _resizeHandler);
    window.addEventListener('themeChanged', _themeHandler);

    let _gLast = 0;
    (function animate() {
        _rafId = requestAnimationFrame(animate);
        // §5.4: keep the RAF scheduled but skip all scene work while the tab is
        // hidden or the canvas has been detached (Barba navigation) — rendering
        // resumes instantly when the page is visible again.
        if (document.hidden || !renderer.domElement.isConnected) return;
        // perf: ~30fps cap in lite mode (halves globe cost on weak devices; RAF
        // stays scheduled so it resumes at full cadence if the tab regains focus).
        if (_lite) { const now = performance.now(); if (now - _gLast < 33) return; _gLast = now; }
        dotSphere.rotation.y += 0.002;
        ring1.rotation.z += 0.001;
        ring2.rotation.z -= 0.0008;
        curX += (tgtX - curX) * 0.03;
        curY += (tgtY - curY) * 0.03;
        scene.rotation.x = curX;
        scene.rotation.y = curY;
        renderer.render(scene, camera);
    })();

    window.__globeCleanup = () => {
        cancelAnimationFrame(_rafId);
        document.removeEventListener('mousemove', _mouseHandler);
        window.removeEventListener('resize', _resizeHandler);
        window.removeEventListener('themeChanged', _themeHandler);
        renderer.dispose();
        window.__globeCleanup = null;
    };
}

function initContactPage(container) {
    if (!container) container = document;
    if (!container.querySelector('.contact-hero-section')) return;

    initGlobe(container);
    gsap.registerPlugin(ScrollTrigger);
    document.body.classList.add('page-contact');

    // ── DOM refs ─────────────────────────────────────────────────────────────
    const heroSection = container.querySelector('.contact-hero-section');
    const showcaseSection = container.querySelector('.contact-showcase-section');
    const infoTag = container.querySelector('.info-tag');
    const heroTitle = container.querySelector('.contact-hero-title');
    const heroSub = container.querySelector('.contact-hero-sub');
    const details = container.querySelectorAll('.detail-item');
    const trustChips = container.querySelectorAll('.trust-chip');
    const formCard = container.querySelector('.contact-form-card');
    const scrollHint = container.querySelector('.contact-scroll-hint');
    const showcaseTag = container.querySelector('.showcase-tag');
    const showcaseHeading = container.querySelector('.showcase-heading');
    const showcaseSub = container.querySelector('.showcase-sub');
    const testimonial = container.querySelector('.showcase-testimonial');
    const ctaBtn = container.querySelector('.showcase-cta');
    const statBlocks = container.querySelectorAll('.stat-block');
    const statNumbers = container.querySelectorAll('.stat-number');

    if (heroSection) heroSection.dataset.revealSkip = '';
    if (showcaseSection) showcaseSection.dataset.revealSkip = '';

    const isMobile = window.innerWidth <= 768;

    // ── MOBILE: both sections stack in document flow — no crossfade ──────────
    if (isMobile) {
        // Ensure showcase is fully visible (CSS sets opacity:0/scale:1.04 for desktop)
        if (showcaseSection) gsap.set(showcaseSection, { opacity: 1, scale: 1, clearProps: 'all' });
        if (showcaseSection) showcaseSection.style.pointerEvents = 'auto';

        // Hide scroll hint on mobile (only relevant for desktop crossfade)
        if (scrollHint) gsap.set(scrollHint, { display: 'none' });

        // Simple scroll-reveal for hero content — using fromTo for Barba re-entry safety
        const heroTlM = gsap.timeline({ delay: 0.2 });
        if (infoTag)   heroTlM.fromTo(infoTag,   { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: 'power3.out' }, 0);
        if (heroTitle) heroTlM.fromTo(heroTitle,  { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.65, ease: 'power3.out' }, 0.1);
        if (heroSub)   heroTlM.fromTo(heroSub,    { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: 'power3.out' }, 0.22);
        if (details.length) heroTlM.fromTo(details, { x: -16, opacity: 0 }, { x: 0, opacity: 1, duration: 0.4, stagger: 0.07, ease: 'power3.out' }, 0.3);
        if (trustChips.length) heroTlM.fromTo(trustChips, { y: 8, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35, stagger: 0.05, ease: 'power3.out' }, 0.48);
        if (formCard)  heroTlM.fromTo(formCard,   { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.55, ease: 'power3.out' }, 0.18);

        // WhatsApp button animation
        const waBtn = container.querySelector('.whatsapp-btn');
        if (waBtn) heroTlM.fromTo(waBtn, { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, ease: 'power3.out' }, 0.55);

        // Showcase: scroll-reveal via ScrollTrigger
        const showcaseItemsM = [showcaseTag, showcaseHeading, showcaseSub, testimonial, ctaBtn].filter(Boolean);
        if (showcaseItemsM.length) {
            gsap.set(showcaseItemsM, { opacity: 0, y: 24 });
            ScrollTrigger.create({
                trigger: showcaseSection,
                start: 'top 75%',
                onEnter: () => gsap.to(showcaseItemsM, { opacity: 1, y: 0, stagger: 0.09, duration: 0.55, ease: 'power3.out' }),
            });
        }
        if (statBlocks.length) {
            gsap.set(statBlocks, { opacity: 0, y: 16 });
            ScrollTrigger.create({
                trigger: showcaseSection,
                start: 'top 70%',
                onEnter: () => {
                    gsap.to(statBlocks, { opacity: 1, y: 0, stagger: 0.07, duration: 0.45, ease: 'power3.out' });
                    statNumbers.forEach(el => {
                        const target = parseInt(el.dataset.target, 10) || 0;
                        const obj = { val: 0 };
                        gsap.to(obj, { val: target, duration: 2, ease: 'power2.out', onUpdate: () => { el.textContent = Math.round(obj.val); } });
                    });
                },
            });
        }

        // Cleanup: nothing crossfade-specific to remove
        const _prevGlobeCleanup = window.__globeCleanup;
        window.__globeCleanup = () => { if (_prevGlobeCleanup) _prevGlobeCleanup(); };
        return; // skip desktop crossfade setup
    }

    // ── DESKTOP: crossfade view-switch system ─────────────────────────────────

    // Showcase: initial hidden state (CSS also sets this — ensure on Barba re-entry)
    gsap.set(showcaseSection, { opacity: 0, scale: 1.04, immediateRender: true });

    const showcaseItems = [showcaseTag, showcaseHeading, showcaseSub].filter(Boolean);
    gsap.set(showcaseItems, { opacity: 0, y: 28 });
    if (statBlocks.length) gsap.set(statBlocks, { opacity: 0, y: 20, scale: 0.95 });
    if (testimonial) gsap.set(testimonial, { opacity: 0, y: 28 });
    if (ctaBtn) gsap.set(ctaBtn, { opacity: 0, y: 16 });

    // ── Hero entrance ─────────────────────────────────────────────────────────
    const heroTl = gsap.timeline({ delay: 0.3 });
    if (infoTag) heroTl.from(infoTag, { y: 20, opacity: 0, duration: 0.6, ease: 'power3.out' }, 0);
    if (heroTitle) heroTl.from(heroTitle, { y: 40, opacity: 0, duration: 0.8, ease: 'power3.out' }, 0.1);
    if (heroSub) heroTl.from(heroSub, { y: 20, opacity: 0, duration: 0.6, ease: 'power3.out' }, 0.25);
    if (details.length) heroTl.from(details, { x: -20, opacity: 0, duration: 0.5, stagger: 0.08, ease: 'power3.out' }, 0.35);
    if (trustChips.length) heroTl.from(trustChips, { y: 10, opacity: 0, scale: 0.9, duration: 0.4, stagger: 0.06, ease: 'power3.out' }, 0.55);
    if (formCard) heroTl.from(formCard, { y: 30, opacity: 0, duration: 0.7, ease: 'power3.out' }, 0.2);
    if (scrollHint) heroTl.from(scrollHint, { opacity: 0, duration: 0.5 }, 0.85);

    // ── Crossfade timeline ────────────────────────────────────────────────────
    const crossfadeTl = gsap.timeline({ paused: true });

    if (scrollHint) crossfadeTl.to(scrollHint, { opacity: 0, duration: 0.25, ease: 'power2.in' }, 0);

    // Hero recedes — removed filter:blur (causes layout jank on repaint)
    crossfadeTl.to(heroSection, {
        opacity: 0,
        scale: 0.92,
        duration: 0.75,
        ease: 'power3.inOut'
    }, 0);

    // Showcase emerges
    crossfadeTl.to(showcaseSection, {
        opacity: 1,
        scale: 1,
        duration: 0.75,
        ease: 'power3.out'
    }, 0.05);

    crossfadeTl.to(showcaseItems, {
        opacity: 1, y: 0,
        duration: 0.5, stagger: 0.08, ease: 'power3.out'
    }, 0.40);

    if (statBlocks.length) {
        crossfadeTl.to(statBlocks, {
            opacity: 1, y: 0, scale: 1,
            duration: 0.45, stagger: 0.06, ease: 'power3.out'
        }, 0.55);
    }

    if (testimonial) crossfadeTl.to(testimonial, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' }, 0.72);
    if (ctaBtn) crossfadeTl.to(ctaBtn, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' }, 0.85);

    crossfadeTl.add(() => {
        statNumbers.forEach(el => {
            const target = parseInt(el.dataset.target, 10) || 0;
            const obj = { val: 0 };
            gsap.to(obj, {
                val: target, duration: 2, ease: 'power2.out',
                onUpdate: () => { el.textContent = Math.round(obj.val); }
            });
        });
    }, 0.55);

    // ── Scroll / touch trigger ────────────────────────────────────────────────
    let _view = 'hero';
    let _blocked = false;
    const BLOCK_MS = 1100;

    const _normDelta = (e) => {
        let d = e.deltaY;
        if (e.deltaMode === 1) d *= 40;
        if (e.deltaMode === 2) d *= window.innerHeight;
        return Math.sign(d);
    };

    const _go = (dir) => {
        if (_blocked || crossfadeTl.isActive()) return;
        _blocked = true;
        setTimeout(() => { _blocked = false; }, BLOCK_MS);

        document.body.style.overflow = 'hidden';

        if (dir === 'down') {
            _view = 'showcase';
            if (showcaseSection) showcaseSection.style.pointerEvents = 'auto';
            if (heroSection) heroSection.style.pointerEvents = 'none';
            crossfadeTl.timeScale(1).play().then(() => { document.body.style.overflow = ''; });
        } else {
            _view = 'hero';
            if (heroSection) heroSection.style.pointerEvents = '';
            if (showcaseSection) showcaseSection.style.pointerEvents = 'none';
            crossfadeTl.timeScale(1.2).reverse().then(() => { document.body.style.overflow = ''; });
        }
    };

    const _onWheel = (e) => {
        const dir = _normDelta(e);
        if (dir === 0) return;
        if (_view === 'hero' && dir > 0) { e.preventDefault(); _go('down'); }
        else if (_view === 'showcase' && dir < 0 && window.scrollY < 20) { e.preventDefault(); _go('up'); }
    };

    let _touchY0 = 0;
    const _onTouchStart = (e) => { _touchY0 = e.touches[0].clientY; };
    const _onTouchEnd = (e) => {
        const dy = _touchY0 - e.changedTouches[0].clientY;
        if (_view === 'hero' && dy > 50) { _go('down'); }
        else if (_view === 'showcase' && dy < -50 && window.scrollY < 20) { _go('up'); }
    };

    window.addEventListener('wheel', _onWheel, { passive: false });
    window.addEventListener('touchstart', _onTouchStart, { passive: true });
    window.addEventListener('touchend', _onTouchEnd, { passive: true });

    // ── Cleanup ───────────────────────────────────────────────────────────────
    const _prevGlobeCleanup = window.__globeCleanup;
    window.__globeCleanup = () => {
        document.body.style.overflow = ''; // safety: restore if Barba fires mid-transition
        // Kill crossfade timeline to prevent stale state on re-entry
        crossfadeTl.kill();
        window.removeEventListener('wheel', _onWheel);
        window.removeEventListener('touchstart', _onTouchStart);
        window.removeEventListener('touchend', _onTouchEnd);
        if (_prevGlobeCleanup) _prevGlobeCleanup();
    };

    // Math CAPTCHA logic removed. Form submission is handled entirely by site.js
}

// ─── Instructor Hero: Command Interface ───────────────────────────────────────
function initInstrHero(container) {
    const heroSection = container.querySelector('.instr-hero-section');
    if (!heroSection) return null;

    // Exclude this heavily pinned section from global stacking reveal
    heroSection.dataset.revealSkip = '';

    const IS_MOBILE = window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 768;
    const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Canvas engine (defined in instrHero.js)
    const heroCanvas = heroSection.querySelector('#instr-hero-canvas');
    if (heroCanvas && window.InstrHeroEngine) window.InstrHeroEngine.init(heroCanvas);

    // DOM refs
    const silLayer = heroSection.querySelector('.instr-sil-layer');
    const beams = heroSection.querySelector('.instr-beams');
    const hudTl = heroSection.querySelector('.hud-tl');
    const hudTr = heroSection.querySelector('.hud-tr');
    const hudBl = heroSection.querySelector('.hud-bl');
    const hudBr = heroSection.querySelector('.hud-br');
    const corners = heroSection.querySelectorAll('.instr-corner');
    const skillChips = heroSection.querySelectorAll('.instr-skill-chip');
    const heroTag = heroSection.querySelector('.instr-hero-tag');
    const heroTitle = heroSection.querySelector('.instr-hero-title');
    const heroSub = heroSection.querySelector('.instr-hero-sub');
    const heroCta = heroSection.querySelector('.instr-hero-cta');
    const heroContent = heroSection.querySelector('.instr-hero-content');
    const scrollHint = heroSection.querySelector('.instr-hero-scroll-hint');

    if (REDUCED) {
        // Skip animations — make everything visible immediately
        [heroTag, heroTitle, heroSub, heroCta, scrollHint, silLayer, beams].forEach(el => {
            if (el) gsap.set(el, { opacity: 1, y: 0 });
        });
        if (corners.length) gsap.set(corners, { opacity: 1 });
        [hudTl, hudTr, hudBl, hudBr].filter(Boolean).forEach(el => gsap.set(el, { opacity: 1 }));
        if (skillChips.length) gsap.set(skillChips, { opacity: 1, x: 0 });
        return { cleanup: () => { if (window.InstrHeroEngine) window.InstrHeroEngine.destroy(); } };
    }

    // Load directly into the composed "Meet the Instructors" hero state.
    gsap.set([heroTag, heroTitle, heroSub, heroCta], { opacity: 1, y: 0 });
    gsap.set([silLayer, beams], { opacity: 1 });
    if (corners.length) gsap.set(corners, { opacity: 1 });
    gsap.set([hudTl, hudTr, hudBl, hudBr].filter(Boolean), { opacity: 1 });
    if (skillChips.length) gsap.set(skillChips, { opacity: 1, x: 0 });

    // ── Scroll-pinned timeline — 4 cinematic phases ────────────────────────────
    const pinEnd = IS_MOBILE ? '+=40%' : '+=100%';

    const heroTl = gsap.timeline({
        scrollTrigger: {
            trigger: heroSection,
            start: 'top top',
            end: pinEnd,
            pin: true,
            pinSpacing: true,
            scrub: 1.2,
            anticipatePin: 1
        }
    });

    // Start loaded at the composed hero state; scroll now only adds depth/exit.
    heroTl
        .to(skillChips, { opacity: 1, x: 0, duration: .08, stagger: .04, ease: 'power2.out' }, 0.57)
        .to(silLayer, { scale: 1.04, duration: .28, ease: 'none' }, 0.55);

    // Phase 4 (85–100%): Exit — everything fades as scene accelerates
    heroTl
        .to(heroContent, { opacity: 0, y: -38, duration: .13 }, 0.87)
        .to(skillChips, { opacity: 0, duration: .10 }, 0.87)
        .to(silLayer, { opacity: 0, scale: 1.08, duration: .13 }, 0.88)
        .to(corners, { opacity: 0, duration: .08, stagger: .02 }, 0.90)
        .to([hudTl, hudTr, hudBl, hudBr].filter(Boolean), { opacity: 0, duration: .10 }, 0.88)
        .to(scrollHint, { opacity: 0, duration: .08 }, 0.87);

    // ── Mouse parallax on DOM layers (desktop only) ────────────────────────────
    let pRaf = null, tiltX = 0, tiltY = 0, tgtX = 0, tgtY = 0;

    function onMouse(e) {
        tgtX = (e.clientX / window.innerWidth - .5) * 22;
        tgtY = (e.clientY / window.innerHeight - .5) * 14;
    }

    function parallaxLoop() {
        tiltX += (tgtX - tiltX) * .06;
        tiltY += (tgtY - tiltY) * .06;
        if (silLayer) gsap.set(silLayer, { x: tiltX * 1.2, y: tiltY * 0.8, overwrite: 'auto' });
        if (heroContent) gsap.set(heroContent, { x: tiltX * -0.5, y: tiltY * -0.3, overwrite: 'auto' });
        pRaf = requestAnimationFrame(parallaxLoop);
    }

    if (!IS_MOBILE) {
        document.addEventListener('mousemove', onMouse, { passive: true });
        pRaf = requestAnimationFrame(parallaxLoop);
    }

    return {
        cleanup() {
            if (window.InstrHeroEngine) window.InstrHeroEngine.destroy();
            if (!IS_MOBILE) document.removeEventListener('mousemove', onMouse);
            if (pRaf) cancelAnimationFrame(pRaf);
        }
    };
}

// ─── Instructors Page ─────────────────────────────────────────────────────────
function initInstructors(container, urlObj) {
    // Init hero first (runs even if stack section is absent)
    const heroCtrl = initInstrHero(container);

    if (!container.querySelector('.instr-stack-section')) return;


    // ── Member data ──────────────────────────────────────────────────────────
    // Order = popup navigation order: Full-Time first (William, Arnav),
    // then Masterclass (Maahi, Alexandre, Seigris). Client 2026-07-03:
    // no nationality anywhere; consistent Field / Employer / Location stats;
    // shipped games & IPs called out in bios and journeys.
    const MEMBERS = {
        'william-gauthier': {
            name: 'William Gauthier',
            position: 'GAME DESIGN',
            photo: 'assets/images/instructors/william-gauthier-profile.webp',
            bio: 'William has spent a decade in the games industry fueled by his passion for game design. He has worked at multiple credible studios such as Ketchapp (acquired by Ubisoft), Nano Tribe, Myra and Gameloft, and his expertise in defining and building engaging game mechanics for games played by millions of players across the world is irrefutable. His mentorship strategically puts students on the path to becoming the best game designer they can be, whatever end expertise they choose, with a strong foundation for anyone who loves games and is eager to build them.',
            links: [
                { label: 'LinkedIn', href: 'https://www.linkedin.com/in/wgauthier' },
                { label: 'Gameloft Saigon', href: 'https://www.gameloft.com/gameloft-studios/saigon' }
            ],
            stats: { titles: 'DESIGN', titlesLabel: 'FIELD', years: 'GAMELOFT', yearsLabel: 'EMPLOYER', spec: 'VIETNAM', specLabel: 'LOCATION' },
            timeline: [
                { year: 'RUBIKA', text: 'Studied Game Design at Rubika, France, one of Europe’s top game schools.' },
                { year: 'KETCHAPP', text: 'Game Designer at Ketchapp (acquired by Ubisoft), crafting mobile hits played by millions.' },
                { year: 'NANO TRIBE', text: 'Game Designer at Nano Tribe, deepening his craft in systems and mechanics design.' },
                { year: 'GAMELOFT', text: 'Game Designer at Gameloft Saigon, building engaging mechanics for global mobile titles.' },
                { year: 'iIDEA', text: 'Sets up the strong game-design foundation every iIDEA student builds on.' }
            ],
            faq: [
                {
                    q: 'What will students learn from William?',
                    a: 'How to define and build engaging game mechanics, the craft behind games played by millions, and how to think like a designer regardless of which specialisation you finally choose.'
                },
                {
                    q: 'What is his classroom focus?',
                    a: 'A strong game-design foundation: mechanics, player engagement and the practical habits of a working designer, built up from a decade across Ketchapp, Nano Tribe, Myra and Gameloft.'
                }
            ]
        },
        'arnav-sanghavi': {
            name: 'Arnav Sanghavi',
            position: 'TECHNICAL DESIGNER / PROGRAMMER',
            photo: 'assets/images/instructors/arnav-sanghavi-profile.webp',
            bio: 'Arnav is passionate about learning new technologies and staying updated with industry trends. He leverages his expertise in game programming to create engaging and immersive gaming experiences, drawing on years of experience working on the Gears of War series at The Coalition. His teaching helps students develop a deep technical understanding of game development that is on par with AAA production: how the work gets done, and how a high-quality IP enjoyed by millions of players worldwide gets shipped.',
            links: [
                { label: 'LinkedIn', href: 'https://www.linkedin.com/in/arnavsanghavi' },
                { label: 'The Coalition', href: 'https://www.thecoalitionstudio.com/' }
            ],
            stats: { titles: 'TECH DESIGN', titlesLabel: 'FIELD', years: 'COALITION', yearsLabel: 'EMPLOYER', spec: 'CANADA', specLabel: 'LOCATION' },
            timeline: [
                { year: 'KPU', text: 'Studied Game Development at Kwantlen Polytechnic University, Canada.' },
                { year: 'BLINK MEDIA', text: 'Game Programmer, building his production foundations in shipped game code.' },
                { year: 'COALITION', text: 'Technical Designer at The Coalition (Xbox Game Studios), working on the Gears of War series.' },
                { year: 'iIDEA', text: 'Brings AAA-grade technical design and programming workflows into the classroom.' }
            ],
            faq: [
                {
                    q: 'What will students learn from Arnav?',
                    a: 'A deep technical understanding of game development on par with AAA production: how the work actually gets done and how a high-quality IP played by millions gets shipped.'
                },
                {
                    q: 'What is his classroom focus?',
                    a: 'Game programming and technical design: engine workflows, production-grade code habits and the technology trends shaping modern AAA development.'
                }
            ]
        },
        'maahi-likhari': {
            name: 'Maahi Likhari',
            position: 'TECHNICAL ART',
            photo: 'assets/images/instructors/maahi-likhari-profile.webp',
            bio: 'Maahi has worked on some of the most renowned IPs in gaming: Hogwarts Legacy, Halo Infinite and Skate. His AAA experience in the rapidly growing field of Technical Art is vital to bringing the magic of our beloved games alive: a field that is widely misunderstood and constantly facing labour shortages. His guidance helps students understand its importance and true standing in the industry while learning AAA-standard workflows. He has recently joined forces with 2K to head into his next AAA adventure, and bring iIDEA along.',
            links: [
                { label: 'LinkedIn', href: 'https://www.linkedin.com/in/maahilikhari' },
                { label: '2K', href: 'https://2k.com/' }
            ],
            stats: { titles: 'TECH ART', titlesLabel: 'FIELD', years: '2K', yearsLabel: 'EMPLOYER', spec: 'CANADA', specLabel: 'LOCATION' },
            timeline: [
                { year: 'RUBIKA & KPU', text: 'Studied Game Design at Rubika and Kwantlen Polytechnic University, Canada.' },
                { year: 'SPRUNG', text: 'Technical Artist at Sprung Studios, contributing to AAA titles including Hogwarts Legacy, Halo Infinite and Skate.' },
                { year: '2K', text: 'Senior Technical Artist at 2K, heading into his next AAA adventure on a new IP.' },
                { year: 'iIDEA', text: 'Brings AAA-standard technical art workflows and pipeline thinking into iIDEA.' }
            ],
            faq: [
                {
                    q: 'What will students learn from Maahi?',
                    a: 'What Technical Art really is, its importance and true standing in the industry, and the AAA-standard workflows used on titles like Hogwarts Legacy, Halo Infinite and Skate.'
                },
                {
                    q: 'What is his classroom focus?',
                    a: 'AAA technical-art pipelines: bridging art and engineering, engine workflows and the production polish that brings the magic of games alive.'
                }
            ]
        },
        'alexandre-ultre': {
            name: 'Alexandre Ultré',
            position: 'DESIGN / PRODUCTION',
            photo: 'assets/images/instructors/alexandre-ultre-profile.webp',
            bio: 'Al is a designer and entrepreneur who has spent his career creating from scratch, building ideas into stories, games, startups and more. As founder, designer and producer at Nereus Games, and having founded his own ventures and consulted startups on multiple continents, he brings valuable, hard-won lessons into the classroom.',
            links: [
                { label: 'LinkedIn', href: 'https://www.linkedin.com/in/aultre' },
                { label: 'Portfolio', href: 'https://aultre.me' },
                { label: 'Nereus Games', href: 'https://nereus.games' }
            ],
            stats: { titles: 'DESIGN', titlesLabel: 'FIELD', years: 'NEREUS', yearsLabel: 'EMPLOYER', spec: 'FRANCE', specLabel: 'LOCATION' },
            timeline: [
                { year: 'ORIGINS', text: 'Built a career creating from scratch, turning ideas into stories, games and startups.' },
                { year: 'VENTURES', text: 'Founded his own ventures and consulted startups on multiple continents.' },
                { year: 'NEREUS', text: 'Founder, designer and producer at Nereus Games, developing original IP.' },
                { year: 'iIDEA', text: 'Brings from-scratch design, production and venture-building experience into the classroom.' }
            ],
            faq: [
                {
                    q: 'What will students learn from Alexandre?',
                    a: 'How to take an idea from a blank page to a structured concept, then shape it into a story, game, startup or product with real production constraints.'
                },
                {
                    q: 'What is his classroom focus?',
                    a: 'Practical design thinking, production judgment and the habits needed to build original work from scratch.'
                }
            ]
        },
        'seigris-park': {
            name: 'Seigris Park',
            position: 'UI / CONCEPT ARTIST',
            photo: 'assets/images/instructors/seigris-park-profile.webp',
            bio: 'Seigris has been in the industry for over half a decade and has worked on AAA IPs like Star Wars, and is currently part of the incredible 2K team cooking up their new unannounced IP. His industry skills and experience as a Concept and UI Artist shape how a player engages with game systems and mechanics. Developing a visual eye is necessary while building games, and Seigris’ mentorship guides students to unlock their creative potential. His industry insights and training put you on the path to becoming a great UI Artist.',
            links: [
                { label: 'LinkedIn', href: 'https://www.linkedin.com/in/seigrispark' },
                { label: '2K', href: 'https://2k.com/' }
            ],
            stats: { titles: 'UI ART', titlesLabel: 'FIELD', years: '2K', yearsLabel: 'EMPLOYER', spec: 'CANADA', specLabel: 'LOCATION' },
            timeline: [
                { year: 'SFU', text: 'Studied Game Art at Simon Fraser University, Canada.' },
                { year: 'LUNARCH', text: 'Started in the industry at Lunarch Studios, sharpening his UI and concept craft.' },
                { year: 'BIT REACTOR', text: 'Senior UI/UX Designer, working on Star Wars Zero Company.' },
                { year: '2K', text: 'Expert UI Artist at 2K, working on a new unannounced IP.' },
                { year: 'iIDEA', text: 'Guides students to develop the visual eye behind great game UI and concept art.' }
            ],
            faq: [
                {
                    q: 'What will students learn from Seigris?',
                    a: 'How concept and UI art shape the way players engage with game systems and mechanics, and how to develop the visual eye every game builder needs.'
                },
                {
                    q: 'What is his classroom focus?',
                    a: 'UI and concept art for games: creative exploration, AAA production insight from Star Wars Zero Company and 2K, and the training to become a great UI Artist.'
                }
            ]
        },
    };

    const MEMBER_KEYS = Object.keys(MEMBERS);

    // ── DOM refs ─────────────────────────────────────────────────────────────
    const popup = container.querySelector('#instr-popup');
    const closeBtn = container.querySelector('#instr-popup-close');
    const backdrop = container.querySelector('#instr-popup-backdrop');
    const scanEl = container.querySelector('#instr-scan');
    const counterEl = container.querySelector('#instr-counter');
    const scroller = container.querySelector('#instr-popup-scroller');
    const nameItems = container.querySelectorAll('.instr-name-item');
    const bgShapes = container.querySelectorAll('.bg-shape');

    // Footer nav
    const footPrevBtn = container.querySelector('#instr-foot-prev');
    const footNextBtn = container.querySelector('#instr-foot-next');
    const prevNameEl = container.querySelector('#instr-prev-name');
    const nextNameEl = container.querySelector('#instr-next-name');
    const footDotsEl = container.querySelector('#instr-foot-dots');

    let isPopupOpen = false;
    let activeMember = null;
    let isBuilt = false;
    let scrollRaf = null;
    let popupWheelHandler = null;
    let _focusTrapHandler = null;
    let _triggerElement = null; // stores the button that opened popup
    const seenKeys = new Set();

    // ── Popup height: computed from real header height ────────────────────────
    // Reads the site header's current offsetHeight so any screen size or
    // dynamic header resize (e.g. sticky shrink) is always reflected correctly.
    function setPopupHeight() {
        if (!popup) return;
        const header = document.querySelector('.site-header');
        const headerH = header ? header.offsetHeight : 0;
        popup.style.height = `${window.innerHeight - headerH - 3}px`;
    }

    const onResize = () => {
        setPopupHeight();
        fitProfileNames();
    };
    window.addEventListener('resize', onResize, { passive: true });
    // Set initial height immediately (popup is hidden off-screen but needs a size)
    setPopupHeight();

    // ── GSAP initial state ───────────────────────────────────────────────────
    if (popup) gsap.set(popup, { y: '100%' });
    if (backdrop) gsap.set(backdrop, { opacity: 0, pointerEvents: 'none' });

    // ── Collect character SVGs from the name list ────────────────────────────
    const CHAR_SVGS = {};
    nameItems.forEach(item => {
        const key = item.dataset.member;
        const svg = item.querySelector('svg.instr-character');
        if (key && svg) CHAR_SVGS[key] = svg.cloneNode(true);
    });

    // ── Inject footer dots ───────────────────────────────────────────────────
    const footDots = [];
    if (footDotsEl) {
        MEMBER_KEYS.forEach(() => {
            const dot = document.createElement('button');
            dot.className = 'instr-foot-dot';
            dot.setAttribute('aria-label', 'Go to instructor');
            footDotsEl.appendChild(dot);
            footDots.push(dot);
        });
        footDots.forEach((dot, i) => {
            dot.addEventListener('click', () => scrollToMember(MEMBER_KEYS[i]));
        });
    }

    // ── Build all profiles into scroller (called once on first open) ─────────
    function buildAllProfiles() {
        if (!scroller) return;
        scroller.innerHTML = '<div class="instr-sections-wrapper"></div>';
        const wrapper = scroller.querySelector('.instr-sections-wrapper');

        MEMBER_KEYS.forEach(key => {
            const m = MEMBERS[key];

            const section = document.createElement('div');
            section.className = 'instr-profile-section';
            section.dataset.member = key;

            section.innerHTML = `
                <div class="instr-profile-left${m.photo ? ' instr-profile-left--photo' : ''}">
                    <div class="instr-char-display"></div>
                    <div class="instr-stat-block">
                        <div class="instr-stat">
                            <span class="instr-stat-val" data-stat="titles">${m.stats.titles}</span>
                            <span class="instr-stat-key">${m.stats.titlesLabel || 'TITLES'}</span>
                        </div>
                        <div class="instr-stat">
                            <span class="instr-stat-val" data-stat="years">${m.stats.years}</span>
                            <span class="instr-stat-key">${m.stats.yearsLabel || 'YRS EXP'}</span>
                        </div>
                        <div class="instr-stat">
                            <span class="instr-stat-val">${m.stats.spec}</span>
                            <span class="instr-stat-key">${m.stats.specLabel || 'FIELD'}</span>
                        </div>
                    </div>
                </div>
                <div class="instr-profile-right">
                    <p class="instr-profile-discipline">${m.position}</p>
                    <h2 class="instr-profile-name">${m.name}</h2>
                    <p class="instr-profile-bio">${m.bio}</p>
                    ${m.links ? `
                        <div class="instr-profile-links">
                            ${m.links.map(link => `<a class="instr-profile-link" href="${link.href}" target="_blank" rel="noopener noreferrer">${link.label}</a>`).join('')}
                        </div>
                    ` : ''}
                    <div class="instr-section-div"><span>The Journey</span></div>
                    <div class="instr-timeline">
                        ${m.timeline.map(ev => `
                            <div class="instr-milestone">
                                <span class="instr-milestone-year">${ev.year}</span>
                                <div class="instr-milestone-bar"></div>
                                <p class="instr-milestone-text">${ev.text}</p>
                            </div>
                        `).join('')}
                    </div>
                    <div class="instr-section-div"><span>Q &amp; A</span></div>
                    <div class="instr-qa-list">
                        ${m.faq.map(item => `
                            <div class="instr-qa-item">
                                <button class="instr-qa-toggle-btn" aria-expanded="false">
                                    <span class="instr-qa-q">${item.q}</span>
                                    <span class="instr-qa-icon" aria-hidden="true">+</span>
                                </button>
                                <div class="instr-qa-answer">
                                    <p class="instr-qa-a">${item.a}</p>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;

            // Inject character placeholder image (or SVG fallback)
            const charDiv = section.querySelector('.instr-char-display');
            if (m.photo) {
                const img = document.createElement('img');
                img.src = m.photo;
                img.alt = m.name;
                img.className = 'instr-char-photo';
                img.loading = 'lazy';
                img.width = 200;
                img.height = 260;
                charDiv.appendChild(img);
            } else if (CHAR_SVGS[key]) {
                charDiv.appendChild(CHAR_SVGS[key].cloneNode(true));
            }

            // Wire Q&A accordion for this section
            section.querySelectorAll('.instr-qa-toggle-btn').forEach(btn => {
                const answerEl = btn.nextElementSibling;
                const iconEl = btn.querySelector('.instr-qa-icon');
                gsap.set(answerEl, { height: 0, opacity: 0, overflow: 'hidden' });

                btn.addEventListener('click', () => {
                    const isOpen = btn.getAttribute('aria-expanded') === 'true';
                    if (isOpen) {
                        btn.setAttribute('aria-expanded', 'false');
                        iconEl.textContent = '+';
                        gsap.to(answerEl, { height: 0, opacity: 0, duration: 0.30, ease: 'power2.in' });
                    } else {
                        // Close sibling items
                        section.querySelectorAll('.instr-qa-toggle-btn[aria-expanded="true"]').forEach(other => {
                            other.setAttribute('aria-expanded', 'false');
                            other.querySelector('.instr-qa-icon').textContent = '+';
                            gsap.to(other.nextElementSibling, { height: 0, opacity: 0, duration: 0.22, ease: 'power2.in' });
                        });
                        btn.setAttribute('aria-expanded', 'true');
                        iconEl.textContent = '\u00d7';
                        gsap.to(answerEl, { height: 'auto', opacity: 1, duration: 0.44, ease: 'power3.out' });
                    }
                });
            });

            wrapper.appendChild(section);
        });

        fitProfileNames();
    }

    function fitProfileName(el) {
        if (!el) return;
        const parent = el.parentElement;
        if (!parent) return;

        el.classList.add('is-fit-name');
        el.style.fontSize = '';
        el.style.letterSpacing = '';

        const maxWidth = el.clientWidth || parent.clientWidth;
        if (!maxWidth) return;

        const computed = window.getComputedStyle(el);
        const baseSize = parseFloat(computed.fontSize) || 48;
        const minSize = window.innerWidth <= 768 ? 22 : 30;
        let size = baseSize;

        while (size > minSize && el.scrollWidth > maxWidth) {
            size -= 1;
            el.style.fontSize = size + 'px';
        }

        if (el.scrollWidth > maxWidth) {
            el.style.letterSpacing = '0';
            while (size > 18 && el.scrollWidth > maxWidth) {
                size -= 1;
                el.style.fontSize = size + 'px';
            }
        }
    }

    function fitProfileNames() {
        if (!scroller) return;
        scroller.querySelectorAll('.instr-profile-name').forEach(fitProfileName);
    }

    // ── Smooth-scroll scroller to a member's section ─────────────────────────
    function scrollToMember(key, instant) {
        if (!scroller) return;
        if (window.innerWidth >= 1024) {
            const idx = MEMBER_KEYS.indexOf(key);
            if (idx === -1) return;
            const target = idx * scroller.clientWidth;
            if (instant) {
                gsap.set(scroller, { scrollLeft: target });
            } else {
                gsap.to(scroller, { scrollLeft: target, duration: 0.55, ease: 'power2.inOut', overwrite: true });
            }
        } else {
            const sec = scroller.querySelector('[data-member="' + key + '"]');
            if (!sec) return;
            if (instant) {
                scroller.scrollTop = sec.offsetTop;
            } else {
                scroller.scrollTo({ top: sec.offsetTop, behavior: 'smooth' });
            }
        }
    }

    // ── Set active instructor (updates counter, dots, footer labels) ──────────
    function setActive(key) {
        if (key === activeMember) return;
        activeMember = key;

        const idx = MEMBER_KEYS.indexOf(key);
        const total = MEMBER_KEYS.length;

        if (counterEl) {
            counterEl.textContent =
                String(idx + 1).padStart(2, '0') + ' / ' + String(total).padStart(2, '0');
        }

        footDots.forEach((d, i) => d.classList.toggle('is-active', i === idx));

        if (footPrevBtn) footPrevBtn.disabled = idx === 0;
        if (footNextBtn) footNextBtn.disabled = idx === total - 1;
        if (prevNameEl) prevNameEl.textContent = idx > 0 ? MEMBERS[MEMBER_KEYS[idx - 1]].name : '\u2014';
        if (nextNameEl) nextNameEl.textContent = idx < total - 1 ? MEMBERS[MEMBER_KEYS[idx + 1]].name : '\u2014';
    }

    // ── Animate a section's content when it first scrolls into view ──────────
    function animateSection(key, sectionEl) {
        const m = MEMBERS[key];
        if (!m || !sectionEl) return;

        // Count-up stats only when the value is numeric.
        ['titles', 'years'].forEach((attr) => {
            const el = sectionEl.querySelector('[data-stat="' + attr + '"]');
            if (!el) return;
            const raw = String(m.stats[attr] ?? '');
            if (!/^\d+$/.test(raw)) {
                el.textContent = raw;
                return;
            }
            const target = parseInt(raw, 10);
            const counter = { val: 0 };
            gsap.to(counter, {
                val: target,
                duration: 1.4,
                ease: 'power2.out',
                onUpdate: () => { el.textContent = Math.round(counter.val); }
            });
        });

        // Character pop-in
        const charDiv = sectionEl.querySelector('.instr-char-display');
        if (charDiv) {
            gsap.from(charDiv, { opacity: 0, scale: 0.86, duration: 0.55, ease: 'back.out(1.4)', clearProps: 'all' });
        }

        // Right panel children stagger
        const right = sectionEl.querySelector('.instr-profile-right');
        if (right) {
            gsap.from(Array.from(right.children), {
                opacity: 0, y: 22,
                duration: 0.50, stagger: 0.07,
                ease: 'power3.out', clearProps: 'all',
                onComplete: fitProfileNames
            });
        }

        // Timeline milestones
        const milestones = sectionEl.querySelectorAll('.instr-milestone');
        if (milestones.length) {
            gsap.from(milestones, {
                opacity: 0, x: -20,
                duration: 0.45, stagger: 0.09,
                ease: 'power3.out', delay: 0.28, clearProps: 'all'
            });
        }
    }

    // ── Update active instructor from current scroll position ─────────────────
    // Uses scroller midpoint to decide which section is "active".
    function updateActiveFromScroll() {
        if (!scroller || !isPopupOpen) return;
        let activeKey = null;

        if (window.innerWidth >= 1024) {
            const idx = Math.round(scroller.scrollLeft / Math.max(1, scroller.clientWidth));
            activeKey = MEMBER_KEYS[Math.max(0, Math.min(MEMBER_KEYS.length - 1, idx))];
        } else {
            const mid = scroller.scrollTop + scroller.clientHeight * 0.4;
            scroller.querySelectorAll('.instr-profile-section').forEach(sec => {
                if (sec.offsetTop <= mid) activeKey = sec.dataset.member;
            });
        }

        if (activeKey) {
            if (!seenKeys.has(activeKey)) {
                seenKeys.add(activeKey);
                animateSection(activeKey, scroller.querySelector('[data-member="' + activeKey + '"]'));
            }
            setActive(activeKey);
        }
    }

    // ── Scan line sweep on open ───────────────────────────────────────────────
    function animateScanLine() {
        if (!scanEl || !popup) return;
        gsap.fromTo(scanEl,
            { y: 0, opacity: 0.9 },
            { y: popup.clientHeight, opacity: 0, duration: 1.3, ease: 'power1.inOut' }
        );
    }

    // ── Open popup ────────────────────────────────────────────────────────────
    function openPopup(key) {
        _triggerElement = document.activeElement; // remember trigger for focus restore
        isPopupOpen = true;

        // Build sections on first open
        if (!isBuilt) {
            buildAllProfiles();
            isBuilt = true;
        }

        // Ensure popup height is correct for current viewport before sliding in
        setPopupHeight();
        scrollToMember(key, true);
        setActive(key);

        // Backdrop fade in
        gsap.set(backdrop, { pointerEvents: 'auto' });
        gsap.to(backdrop, { opacity: 1, duration: 0.28, ease: 'power2.out' });

        // Slide popup up
        popup.setAttribute('aria-hidden', 'false');
        gsap.fromTo(popup,
            { y: '100%' },
            {
                y: '0%', duration: 0.50, ease: 'power3.out',
                onComplete: () => {
                    if (window.innerWidth >= 1024) ScrollTrigger.refresh();
                    fitProfileNames();
                    // Jump instantly to the clicked instructor
                    scrollToMember(key, true);
                    // Animate the first visible section
                    if (!seenKeys.has(key)) {
                        seenKeys.add(key);
                        const sec = scroller.querySelector('[data-member="' + key + '"]');
                        animateSection(key, sec);
                    }
                    setActive(key);
                    animateScanLine();
                    // Start scroll-tracking
                    scroller.addEventListener('scroll', onScrollerScroll, { passive: true });

                    // Focus trap: move focus into popup and cycle within it
                    if (closeBtn) closeBtn.focus();
                    _focusTrapHandler = (e) => {
                        if (e.key !== 'Tab') return;
                        const focusable = popup.querySelectorAll(
                            'button:not([disabled]), a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
                        );
                        if (!focusable.length) return;
                        const first = focusable[0];
                        const last = focusable[focusable.length - 1];
                        if (e.shiftKey && document.activeElement === first) {
                            e.preventDefault(); last.focus();
                        } else if (!e.shiftKey && document.activeElement === last) {
                            e.preventDefault(); first.focus();
                        }
                    };
                    document.addEventListener('keydown', _focusTrapHandler);

                    // Desktop: convert vertical wheel into smooth horizontal panel navigation.
                    // Design: accumulate delta → fire once threshold is reached → cooldown
                    // prevents double-fire without ever dropping mid-animation events.
                    if (window.innerWidth >= 1024) {
                        let wheelLastStep = 0;   // timestamp of last navigation
                        let wheelAccum = 0;   // accumulated delta since last step
                        const STEP_GAP = 500;    // ms: min time between two panel steps
                        const THRESH = 30;     // px: accumulated delta before triggering

                        popupWheelHandler = (e) => {
                            // Right panel owns its own vertical scroll — don't steal
                            if (e.target.closest('.instr-profile-right')) return;
                            e.preventDefault();

                            const now = Date.now();
                            // Still in cooldown — discard (don't accumulate so
                            // inertia events after lift don't sneak in later)
                            if (now - wheelLastStep < STEP_GAP) return;

                            // Normalise delta across deltaMode values
                            // LINE mode (~Firefox mouse) → multiply to get pixels
                            const raw = e.deltaMode === 1 ? e.deltaY * 40
                                : e.deltaMode === 2 ? e.deltaY * 800
                                    : e.deltaY;
                            wheelAccum += raw !== 0 ? raw : e.deltaX;

                            // Not enough scroll yet — wait for more events
                            if (Math.abs(wheelAccum) < THRESH) return;

                            const dir = wheelAccum > 0 ? 1 : -1;
                            wheelAccum = 0;       // reset accumulator
                            wheelLastStep = now;    // start cooldown

                            const curIdx = activeMember ? MEMBER_KEYS.indexOf(activeMember) : 0;
                            const newIdx = Math.max(0, Math.min(MEMBER_KEYS.length - 1, curIdx + dir));
                            if (newIdx === curIdx) return;
                            scrollToMember(MEMBER_KEYS[newIdx]);
                        };

                        scroller.addEventListener('wheel', popupWheelHandler, { passive: false });
                    }
                }
            }
        );
    }

    // ── Close popup ──────────────────────────────────────────────────────────
    function closePopup() {
        if (!isPopupOpen) return;
        isPopupOpen = false;

        scroller.removeEventListener('scroll', onScrollerScroll);

        if (popupWheelHandler) {
            scroller.removeEventListener('wheel', popupWheelHandler);
            popupWheelHandler = null;
        }

        // Remove focus trap and restore focus to trigger
        if (_focusTrapHandler) {
            document.removeEventListener('keydown', _focusTrapHandler);
            _focusTrapHandler = null;
        }

        gsap.set(backdrop, { pointerEvents: 'none' });
        gsap.to(backdrop, { opacity: 0, duration: 0.24, ease: 'power2.in' });
        gsap.to(popup, {
            y: '100%', duration: 0.44, ease: 'power3.in',
            onComplete: () => {
                popup.setAttribute('aria-hidden', 'true');
                activeMember = null;
                // Restore focus to the element that opened the popup
                if (_triggerElement && _triggerElement.focus) _triggerElement.focus();
            }
        });
    }

    // ── Scroll handler (rAF-throttled) ───────────────────────────────────────
    function onScrollerScroll() {
        if (scrollRaf) return;
        scrollRaf = requestAnimationFrame(() => {
            scrollRaf = null;
            updateActiveFromScroll();
        });
    }

    // ── 1. Parallax 3D background (desktop mouse-driven) ────────────────────
    const section = container.querySelector('.instr-stack-section');
    let parallaxCleanup = null;

    if (window.innerWidth >= 1024 && bgShapes.length && section) {
        // Pre-build one quickTo per axis per shape: zero per-move tween
        // allocation (the old per-event gsap.to() churned dozens of tweens/sec
        // across 7 shapes — the high-severity instructors smoothness issue).
        const setters = Array.from(bgShapes).map(shape => {
            const depth = parseFloat(shape.dataset.depth) || 0.3;
            const amount = (1 - depth) * 48;
            return {
                amount,
                x: gsap.quickTo(shape, 'x', { duration: 1.2, ease: 'power2.out' }),
                y: gsap.quickTo(shape, 'y', { duration: 1.2, ease: 'power2.out' })
            };
        });
        const onMouseMove = (e) => {
            const mxN = e.clientX / window.innerWidth - 0.5;
            const myN = e.clientY / window.innerHeight - 0.5;
            setters.forEach(s => { s.x(mxN * s.amount); s.y(myN * s.amount); });
        };
        section.addEventListener('mousemove', onMouseMove, { passive: true });
        parallaxCleanup = () => section.removeEventListener('mousemove', onMouseMove);
    }

    // ── 2. Name item hover interactions ─────────────────────────────────────
    const hoverTls = new Map();
    const isTouchDevice = window.matchMedia('(pointer: coarse)').matches;

    nameItems.forEach(item => {
        const charDefault = item.querySelector('.char-default');
        const charHover = item.querySelector('.char-hover-item');
        const charWrap = item.querySelector('.instr-character-wrap');
        const nameBtn = item.querySelector('.instr-name-btn');
        const label = item.querySelector('.instr-hover-label');
        const character = item.querySelector('.instr-character');

        // TBD slot cards have no character overlay/label — build the hover
        // timeline only from the parts that exist (guards keep GSAP quiet).
        if (!isTouchDevice && charWrap) gsap.set(charWrap, { opacity: 0 });
        if (label) gsap.set(label, { opacity: 0, y: 4 });

        const hoverTl = gsap.timeline({ paused: true });
        if (charWrap) hoverTl.to(charWrap, { opacity: 1, duration: 0.22, ease: 'power2.out' }, 0);
        if (charHover) hoverTl.to(charHover, { opacity: 1, duration: 0.25, ease: 'power2.out' }, 0.14);
        if (character) hoverTl.to(character, { y: -8, duration: 0.28, ease: 'power2.out' }, 0);
        if (nameBtn) hoverTl.to(nameBtn, { y: -5, duration: 0.28, ease: 'power2.out' }, 0);
        if (label) hoverTl.to(label, { opacity: 1, y: 0, duration: 0.22, ease: 'power2.out' }, 0.06);

        hoverTls.set(item, hoverTl);

        if (isTouchDevice) {
            if (charWrap) gsap.set(charWrap, { opacity: 1 });
            return;
        }

        item.addEventListener('mouseenter', () => {
            item.classList.add('is-hovered');
            hoverTl.play();
        });
        item.addEventListener('mouseleave', () => {
            item.classList.remove('is-hovered');
            hoverTl.reverse();
        });
    });

    // ── 3. ScrollTrigger entrance for entire instructors database ───────────
    gsap.registerPlugin(ScrollTrigger);
    
    const dbHeader = container.querySelector('.instr-db-header');
    const dbLine = container.querySelector('.instr-db-line');
    
    // Set initial hidden states for coordinated reveal
    if (dbHeader) gsap.set(dbHeader, { opacity: 0, y: -20 });
    if (dbLine) gsap.set(dbLine, { scaleX: 0, transformOrigin: 'left center' });
    
    nameItems.forEach(item => {
        gsap.set(item, { 
            opacity: 0, 
            y: 70, 
            scale: 0.94, 
            rotationX: 15,
            transformPerspective: 1000
        });
    });

    // Single ScrollTrigger timeline that sweeps the entire section in beautifully
    const revealTl = gsap.timeline({
        scrollTrigger: {
            trigger: section || container.querySelector('.instr-names-list'),
            start: 'top 82%',
            toggleActions: 'play none none none'
        }
    });

    if (dbHeader) {
        revealTl.to(dbHeader, { opacity: 1, y: 0, duration: 0.7, ease: 'power2.out' }, 0);
    }
    if (dbLine) {
        revealTl.to(dbLine, { scaleX: 1, duration: 0.8, ease: 'power3.inOut' }, 0.2);
    }

    nameItems.forEach((item, i) => {
        revealTl.to(item, {
            opacity: 1,
            y: 0,
            scale: 1,
            rotationX: 0,
            duration: 0.9,
            ease: 'power3.out'
        }, 0.3 + i * 0.08);

        // Active neon scanline sweep on entrance
        const scanline = item.querySelector('.tbd-scanline');
        if (scanline) {
            revealTl.fromTo(scanline, 
                { top: '0%' }, 
                { top: '100%', duration: 1.2, ease: 'power1.inOut' }, 
                0.3 + i * 0.08
            );
        }
    });

    // ── 4. Event listeners & Full-Card Clicks ───────────────────────────────
    nameItems.forEach(item => {
        const card = item.querySelector('.instr-card-container');
        if (card) {
            card.addEventListener('click', () => {
                // TBD slot cards have no data-member — dossier stays locked
                const key = item.dataset.member;
                if (!key || !MEMBERS[key]) return;
                openPopup(key);
            });
        }
    });

    // Close popup
    if (closeBtn) closeBtn.addEventListener('click', closePopup);
    if (backdrop) backdrop.addEventListener('click', closePopup);

    const onKeyDown = (e) => { if (e.key === 'Escape' && isPopupOpen) closePopup(); };
    document.addEventListener('keydown', onKeyDown);

    // Auto-open dossier if URL contains ?member=... parameter
    try {
        let targetMember = null;
        if (urlObj) {
            if (urlObj.query && urlObj.query.member) {
                targetMember = urlObj.query.member;
            } else if (urlObj.search) {
                targetMember = new URLSearchParams(urlObj.search).get('member');
            } else if (urlObj.href) {
                targetMember = new URLSearchParams(urlObj.href.split('?')[1] || '').get('member');
            }
        }
        if (!targetMember) {
            const params = new URLSearchParams(window.location.search);
            targetMember = params.get('member') || window.location.hash.replace('#', '');
        }
        if (targetMember && MEMBERS[targetMember]) {
            setTimeout(() => {
                const targetItem = container.querySelector(`[data-member="${targetMember}"]`);
                if (targetItem) {
                    targetItem.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
                openPopup(targetMember);
            }, 350);
        }
    } catch (err) {}

    // Footer prev/next — smooth-scroll to adjacent section
    if (footPrevBtn) {
        footPrevBtn.addEventListener('click', () => {
            const idx = MEMBER_KEYS.indexOf(activeMember);
            if (idx > 0) scrollToMember(MEMBER_KEYS[idx - 1]);
        });
    }
    if (footNextBtn) {
        footNextBtn.addEventListener('click', () => {
            const idx = MEMBER_KEYS.indexOf(activeMember);
            if (idx < MEMBER_KEYS.length - 1) scrollToMember(MEMBER_KEYS[idx + 1]);
        });
    }

    // Resize: nothing to sync for content-height sections
    // (scroller just reflows naturally)

    // ── 5. Cleanup for Barba navigation ─────────────────────────────────────
    window.__instrCleanup = () => {
        if (parallaxCleanup) parallaxCleanup();
        if (heroCtrl) heroCtrl.cleanup();
        if (scroller) scroller.removeEventListener('scroll', onScrollerScroll);
        document.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('resize', onResize);
        hoverTls.forEach(tl => tl.kill());
        hoverTls.clear();
        window.__instrCleanup = null;
    };
}

// ─── Programs Page ────────────────────────────────────────────────────────────
function initPrograms(container) {
    gsap.registerPlugin(ScrollTrigger);

    // Fix #5: Use gsap.fromTo() for reliable Barba re-visit animations

    // Staggered card entrance
    const cards = container.querySelectorAll('.prog-card');
    cards.forEach((card, i) => {
        gsap.fromTo(card,
            { opacity: 0, y: 48 },
            {
                opacity: 1, y: 0,
                duration: 0.72,
                ease: 'power3.out',
                delay: i * 0.07,
                scrollTrigger: {
                    trigger: card,
                    start: 'top 88%',
                    toggleActions: 'play none none none'
                }
            }
        );
    });

    // Section heading entrance
    const hdr = container.querySelector('.programs-section-hdr');
    if (hdr) {
        gsap.fromTo(hdr,
            { opacity: 0, y: 32 },
            {
                opacity: 1, y: 0, duration: 0.7, ease: 'power3.out',
                scrollTrigger: { trigger: hdr, start: 'top 88%', toggleActions: 'play none none none' }
            }
        );
    }

    // Counter animation for stats
    const statNums = container.querySelectorAll('.prog-stat-num');
    statNums.forEach(el => {
        const target = parseInt(el.dataset.target, 10) || 0;
        el.textContent = '0'; // Reset for re-visit
        const obj = { val: 0 };
        ScrollTrigger.create({
            trigger: el,
            start: 'top 80%',
            onEnter: () => {
                gsap.to(obj, {
                    val: target,
                    duration: 1.8,
                    ease: 'power2.out',
                    onUpdate: () => { el.textContent = Math.round(obj.val); }
                });
            },
            onLeaveBack: () => {
                gsap.killTweensOf(obj);
                obj.val = 0;
                el.textContent = '0';
            }
        });
    });
}

// ─── Admissions Page ─────────────────────────────────────────────────────────
function initAdmissions(container) {
    // Delegate to admPage.js which handles canvas, countdown, and all animations.
    // admPage.js registers itself as window._admPageInit to avoid hoisting conflicts.
    if (window._admPageInit) {
        window._admPageInit(container);
        return;
    }
    // Fallback: basic animations if admPage.js not loaded
    gsap.registerPlugin(ScrollTrigger);
    container.querySelectorAll('.adm-req-item').forEach((item, i) => {
        gsap.fromTo(item, { opacity: 0, x: -24 }, {
            opacity: 1, x: 0, duration: 0.55, ease: 'power3.out', delay: i * 0.06,
            scrollTrigger: { trigger: item, start: 'top 90%', toggleActions: 'play none none none' }
        });
    });
    container.querySelectorAll('.adm-batch-card').forEach((card, i) => {
        gsap.fromTo(card, { opacity: 0, y: 24 }, {
            opacity: 1, y: 0, duration: 0.6, ease: 'power3.out', delay: i * 0.12,
            scrollTrigger: { trigger: card, start: 'top 88%', toggleActions: 'play none none none' }
        });
    });
    const ctaInner = container.querySelector('.admissions-cta-inner');
    if (ctaInner) {
        gsap.fromTo(ctaInner, { opacity: 0, y: 40 }, {
            opacity: 1, y: 0, duration: 0.8, ease: 'power3.out',
            scrollTrigger: { trigger: ctaInner, start: 'top 85%', toggleActions: 'play none none none' }
        });
    }
}
