/* homeCanvas.js – Optimised Canvas-based parallax scene for the home page hero
 * Performance approach:
 *   - Static gradients (fog, atmosphere) cached at init/resize — never created per-frame
 *   - Vignette pre-rendered to OffscreenCanvas once — each frame is a single drawImage
 *   - Zero ctx.shadowBlur in the hot path (most expensive canvas op on all hardware)
 *   - Mobile: 30 fps cap, particles disabled, rays disabled, auto-pan only
 *   - prefers-reduced-motion: disables all animation, draws static scene
 */
(function () {
    'use strict';

    // Mirror the same tier detection as homeGame.js so homeCanvas can throttle independently
    const HC        = navigator.hardwareConcurrency || 4;
    const PERF_TIER = HC >= 8 ? 2 : HC >= 4 ? 1 : 0;

    const BASE = 'assets/images/home_page_multi_layer_effect_images/';
    // Opening animation gate (CLAUDE.md 4.28): the loader holds its exit until the hero
    // can draw a real frame, so nothing pops in behind it. Fires once per page load.
    function heroReady(state) {
        if (window.__heroReady) return;
        window.__heroReady = state;
        window.dispatchEvent(new Event('iidea:hero-ready'));
    }

    const LAYERS = {
        sky: { src: BASE + '00_BG_Sky_Center.avif', depth: 0.02 },
        mountains: { src: BASE + '01_BG_FarMountains_Center.avif', depth: 0.04 },
        hills: { src: BASE + '02_BG_MidHills_Center.avif', depth: 0.08 },
        idea: { src: BASE + '04_MG_IdeaCliff_CenterLeft.avif', depth: 0.15 },
        ufo: { src: BASE + '03_MG_UFOStructure_CenterRight.avif', depth: 0.20 },
        man: { src: BASE + '06_MG_ManOnCliff_Right.avif', depth: 0.25 },
        drone: { src: BASE + '05_MG_Drone_Left.avif', depth: 0.30 },
        palm: { src: BASE + '07_FG_LargePalm_TopLeft.avif', depth: 0.50 },
        leavesbl: { src: BASE + '08_FG_Leaves_BtmLeft.avif', depth: 0.50 },
        leavesbr: { src: BASE + '09_FG_Leaves_BtmRight.avif', depth: 0.50 },
    };

    // Mobile portrait layer set — a purpose-composed vertical cover-art, split
    // into the same parallax depths as desktop. Drawn cover-fit (see _drawMLayer)
    // so the composition holds on tall phone viewports instead of side-cropping
    // the wide desktop scene. Back group (bg/sky/mountains) draws at loop step 1,
    // front group (idea/man/leaves) at step 7 — game scene-text still breathes
    // between them. Total ~88KB AVIF vs ~800KB desktop set.
    const MBASE = 'assets/images/home_page_multi_layer_effect_images_portrait/';
    const M_LAYERS = {
        m_bg:        { src: MBASE + 'Background.avif',                 depth: 0.00 },
        m_sky:       { src: MBASE + '00_BG_Sky_Center.avif',          depth: 0.03 },
        m_mountains: { src: MBASE + '01_BG_FarMountains_Center.avif', depth: 0.07 },
        m_idea:      { src: MBASE + '04_MG_IdeaCliff_CenterLeft.avif', depth: 0.16 },
        m_man:       { src: MBASE + '06_MG_ManOnCliff_Right.avif',    depth: 0.24 },
        m_leaves:    { src: MBASE + '09_FG_Leaves_BtmRight.avif',     depth: 0.55 },
    };
    const M_BACK  = ['m_bg', 'm_sky', 'm_mountains'];
    const M_FRONT = ['m_idea', 'm_man', 'm_leaves'];

    class HomeParallaxCanvas {
        constructor(canvas) {
            this.canvas = canvas;
            this.ctx = canvas.getContext('2d');
            this.imgs = {};
            this.faded = {};
            this._cache = {};   // Pre-baked gradients & OffscreenCanvases (no per-frame alloc)
            this.particles = [];
            this.ripples = [];
            this.raf = null;
            this.t0 = null;
            this._lastT = 0;   // For mobile 30-fps throttle

            this.W = 0; this.H = 0; this.dpr = 1;

            this.smoothX = 0; this.smoothY = 0;
            this.targetX = 0; this.targetY = 0;

            this.isMobile = window.innerWidth < 768;
            this.gyroActive = false;
            this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            this.touchX0 = 0; this.touchY0 = 0;

            // Time-of-day (0=night, 1=full day). Game engine controls this via setTimeOfDay().
            this._tod = 1;
            this._stars = this._genStars();
            this._shootStar = null;
            this.onReady = null;  // Called once images load + rAF starts

            this._resize = this._onResize.bind(this);
            this._mouse = this._onMouse.bind(this);
            this._orient = this._onOrient.bind(this);
            this._tstart = this._onTouchStart.bind(this);
            this._tmove = this._onTouchMove.bind(this);
            this._click = this._onClick.bind(this);
            this._loop = this._loop.bind(this);

            this._init();
        }

        // ─────────────────────────────────────────────────────────────────────
        // Init
        // ─────────────────────────────────────────────────────────────────────

        async _init() {
            this._onResize();
            window.addEventListener('resize', this._resize);
            try {
                await this._loadAll();
            } catch (e) {
                console.warn('[HomeCanvas] Image load error:', e);
                heroReady('error');   // never leave the opening waiting on a hero that failed
                return;
            }
            this._buildFaded();
            this._rebuildCaches(this.W, this.H);
            // On mobile, pre-bake sky+mountains (depth 0.02–0.04) into a static
            // OffscreenCanvas. They move <0.2px total, so the bake is imperceptible.
            // Each frame becomes one fast GPU→GPU drawImage instead of two large AVIF blits.
            if (this.isMobile) this._rebuildMobileBg(this.W, this.H);
            // Load the purpose-built portrait parallax stack on mobile. Until it
            // resolves the loop falls back to the baked landscape mobileBg.
            if (this.isMobile) this._loadMobile();
            // Particles only on desktop — too expensive on mobile
            if (!this.reduced && !this.isMobile) this._spawnParticles();
            this._bindEvents();
            this.t0 = performance.now();
            this.isIntersecting = true;

            if ('IntersectionObserver' in window) {
                const observer = new IntersectionObserver((entries) => {
                    this.isIntersecting = entries[0].isIntersecting;
                }, { rootMargin: "50px" });
                observer.observe(this.canvas);
                this._observer = observer;
            }

            requestAnimationFrame(this._loop);
            if (this.onReady) this.onReady();
            // The first real hero frame can now be drawn (on phones that means the
            // portrait stack, which catches its own errors): release the opening's gate.
            if (this.isMobile) this._loadMobile().then(() => heroReady(true));
            else heroReady(true);
        }

        // ─────────────────────────────────────────────────────────────────────
        // Canvas sizing
        // ─────────────────────────────────────────────────────────────────────

        _onResize() {
            // Skip resize when menu is open — overflow:hidden shifts viewport width by scrollbar width
            if (document.body.classList.contains('menu-open')) return;
            this.ctx = this.canvas.getContext('2d', { alpha: false, desynchronized: true });
            // Hero-canvas backing-store resolution — this is what governs how crisp the
            // canvas-drawn hero headline ("India's First / AAA & Mobile Game / …") looks.
            //   Desktop stays at 1.0: the landscape scene blits a dozen large AVIF layers
            //   every mouse-parallax frame, and rendering those at Retina 2× forces ~4× the
            //   fill-rate → the documented pointer-parallax lag. Keep it capped there.
            //   Mobile is a different workload: the layer set is the small pre-composed
            //   portrait stack (~88KB) and there is NO high-frequency mouse parallax — so a
            //   2× (Retina) backing store is affordable, and it is what turns the headline
            //   from a 1× raster the phone upscales ~3× (blurry) into sharp text.
            //   perf-lite (weak) devices stay at 1.0 to protect the frame budget; the
            //   runtime FPS governor remains the backstop.
            const _mob    = window.innerWidth < 768;
            const _dprCap = (_mob && !(window.__PERF && window.__PERF.lite)) ? 2 : 1;
            this.dpr = Math.min(window.devicePixelRatio || 1, _dprCap);
            this.smoothX = 0;
            this.W = this.canvas.clientWidth || window.innerWidth;
            this.H = this.canvas.clientHeight || window.innerHeight;
            // Setting canvas.width resets the context transform, so scale after
            this.canvas.width = this.W * this.dpr;
            this.canvas.height = this.H * this.dpr;
            this.ctx.scale(this.dpr, this.dpr);
            this.isMobile = window.innerWidth < 768;
            // Rebuild cached gradients/offscreens for the new size
            if (Object.keys(this.imgs).length) {
                this._rebuildCaches(this.W, this.H);
                if (this.isMobile) this._rebuildMobileBg(this.W, this.H);
            }
            // Rotated / resized into mobile after load — lazy-load portrait stack
            if (this.isMobile && !this._mReady) this._loadMobile();
        }

        // ─────────────────────────────────────────────────────────────────────
        // Image loading
        // ─────────────────────────────────────────────────────────────────────

        _loadAll() {
            return Promise.all(
                Object.entries(LAYERS).map(([k, v]) =>
                    new Promise((resolve, reject) => {
                        const img = new Image();
                        img.decoding = 'async';   // perf: decode off the main thread (eases the load hang)
                        img.onload = () => { this.imgs[k] = img; resolve(); };
                        img.onerror = reject;
                        img.src = v.src;
                    })
                )
            );
        }

        // Load portrait layer images (mobile only). Idempotent — repeated calls
        // return the in-flight promise. Sets this._mReady once all layers decode.
        _loadMobile() {
            if (this._mLoading) return this._mLoading;
            this._mImgs = this._mImgs || {};
            this._mLoading = Promise.all(
                Object.entries(M_LAYERS).map(([k, v]) =>
                    new Promise((resolve, reject) => {
                        const img = new Image();
                        img.decoding = 'async';   // perf: decode off the main thread (eases the load hang)
                        img.onload = () => { this._mImgs[k] = img; resolve(); };
                        img.onerror = reject;
                        img.src = v.src;
                    })
                )
            ).then(() => { this._mReady = true; })
             .catch((e) => { console.warn('[HomeCanvas] portrait layers failed:', e); });
            return this._mLoading;
        }

        // Draw one portrait layer cover-fit (fills the smaller viewport dimension,
        // centered) with a small overscan cushion, offset by its parallax depth.
        // Each layer is pre-positioned within the 574×1030 frame, so a shared
        // transform stacks them into the original composition; differing depths
        // give the parallax spread. Partial layers reveal the layer beneath (never
        // the cleared canvas), so no gap-fill is needed beyond the base layer.
        _drawMLayer(key, ox, oy, W, H) {
            const img = this._mImgs && this._mImgs[key];
            if (!img) return;
            const d = M_LAYERS[key].depth;
            const iw0 = img.naturalWidth, ih0 = img.naturalHeight;
            const scale = Math.max(W / iw0, H / ih0) * 1.04; // cover + cushion
            const iw = iw0 * scale, ih = ih0 * scale;
            const x = (W - iw) / 2 + ox(d);
            const y = (H - ih) / 2 + oy(d);
            this.ctx.drawImage(img, x, y, iw, ih);
        }

        _drawMobileBack(ox, oy, W, H) {
            for (let i = 0; i < M_BACK.length; i++) this._drawMLayer(M_BACK[i], ox, oy, W, H);
        }

        _drawMobileFront(ox, oy, W, H) {
            for (let i = 0; i < M_FRONT.length; i++) this._drawMLayer(M_FRONT[i], ox, oy, W, H);
        }

        // ─────────────────────────────────────────────────────────────────────
        // OffscreenCanvas gradient mask — built ONCE for hills seam blending.
        // destination-in rule: draw an opaque rect over the FULL image first,
        // then the fade zone — otherwise undrawn pixels (alpha=0) erase the
        // destination entirely and the layer disappears.
        // Mountains are drawn raw (no compositing) — safer and faster.
        // ─────────────────────────────────────────────────────────────────────

        _buildFaded() {
            this.faded.hills = this._makeFaded(this.imgs.hills, (c, w, h) => {
                // Fade zone: top 16% transparent → opaque
                const g = c.createLinearGradient(0, 0, 0, h * 0.16);
                g.addColorStop(0, 'rgba(0,0,0,0)');
                g.addColorStop(1, 'rgba(0,0,0,1)');
                c.fillStyle = g;
                c.fillRect(0, 0, w, h * 0.16);
                // Rest of image: fully opaque (must be explicit with destination-in)
                c.fillStyle = 'rgba(0,0,0,1)';
                c.fillRect(0, h * 0.16, w, h * 0.84);
            });
        }

        _makeFaded(img, drawMask) {
            const w = img.naturalWidth, h = img.naturalHeight;
            let off, oc;
            if (typeof OffscreenCanvas !== 'undefined') {
                off = new OffscreenCanvas(w, h);
                oc = off.getContext('2d');
            } else {
                off = document.createElement('canvas');
                off.width = w; off.height = h;
                oc = off.getContext('2d');
            }
            oc.drawImage(img, 0, 0);
            oc.globalCompositeOperation = 'destination-in';
            drawMask(oc, w, h);
            oc.globalCompositeOperation = 'source-over';
            return off;
        }

        // ─────────────────────────────────────────────────────────────────────
        // Cache static gradients & vignette OffscreenCanvas.
        // Called once after images load, and again on every resize.
        // Zero gradient allocations happen inside the render loop.
        // ─────────────────────────────────────────────────────────────────────

        _rebuildCaches(W, H) {
            const ctx = this.ctx;

            // Fog: static linear gradient at the bottom 14%
            const fh = H * 0.14;
            const fg = ctx.createLinearGradient(0, H - fh, 0, H);
            fg.addColorStop(0, 'rgba(220,200,170,0)');
            fg.addColorStop(1, 'rgba(220,200,170,0.18)');
            this._cache.fogGrad = fg;
            this._cache.fogY = H - fh;
            this._cache.fogH = fh;

            // Atmosphere overlay: static diagonal gradient
            const ag = ctx.createLinearGradient(0, 0, W, H);
            ag.addColorStop(0, 'rgba(255,180,110,0.45)');
            ag.addColorStop(1, 'rgba( 80, 50, 20,0.08)');
            this._cache.atmosGrad = ag;

            // Vignette: pre-render to OffscreenCanvas so each frame is just drawImage
            // This avoids creating a RadialGradient object every single frame
            const vc = (typeof OffscreenCanvas !== 'undefined')
                ? new OffscreenCanvas(W, H)
                : Object.assign(document.createElement('canvas'), { width: W, height: H });
            const vctx = vc.getContext('2d');
            const vg = vctx.createRadialGradient(W / 2, H / 2, W * 0.28, W / 2, H / 2, W * 0.82);
            vg.addColorStop(0, 'rgba(0,0,0,0)');
            vg.addColorStop(1, 'rgba(0,0,0,0.38)');
            vctx.globalAlpha = 0.55;
            vctx.fillStyle = vg;
            vctx.fillRect(0, 0, W, H);
            this._cache.vignette = vc;

            // Light rays (desktop only) — geometry + gradients cached; only opacity
            // changes per frame so globalAlpha is used instead of per-frame allocation.
            const rCx = W * 0.72, rCy = H * 0.08;
            const rLen = Math.hypot(W, H);
            const rSun = ctx.createRadialGradient(rCx, rCy, 0, rCx, rCy, W * 0.45);
            rSun.addColorStop(0,   'rgba(255,220,120,0.22)');
            rSun.addColorStop(0.5, 'rgba(255,200,80,0.08)');
            rSun.addColorStop(1,   'rgba(255,200,80,0)');
            this._cache.raySunGrad = rSun;
            // Beam definitions: angle, half-width fraction, base opacity, anim amplitude, freq, phase
            const beamDefs = [
                { a: 200, w: 0.025, bo: 0.060, ao: 0.020, f: 0.70, p: 0 },
                { a: 215, w: 0.018, bo: 0.050, ao: 0.015, f: 0.90, p: 1.0 },
                { a: 235, w: 0.030, bo: 0.070, ao: 0.020, f: 0.50, p: 2.0 },
                { a: 250, w: 0.015, bo: 0.040, ao: 0.010, f: 1.10, p: 0.5 },
            ];
            this._cache.rayBeams = beamDefs.map(b => {
                const ar = b.a * Math.PI / 180;
                const tx = rCx + Math.cos(ar) * rLen, ty = rCy + Math.sin(ar) * rLen;
                const px = -Math.sin(ar) * W * b.w,  py = Math.cos(ar) * W * b.w;
                // Gradient goes from full-opaque to transparent; globalAlpha scales the beam opacity
                const g = ctx.createLinearGradient(rCx, rCy, tx, ty);
                g.addColorStop(0, 'rgba(255,220,120,1)');
                g.addColorStop(1, 'rgba(255,220,120,0)');
                return { g, px, py, cx: rCx, cy: rCy, tx, ty, bo: b.bo, ao: b.ao, f: b.f, p: b.p };
            });
        }

        // Pre-bake sky + mountains into a single OffscreenCanvas for mobile.
        // These two layers have parallax depth 0.02 / 0.04 = <0.2px movement at
        // mobile viewport sizes, so a static bake is visually identical and
        // replaces two large AVIF drawImage calls with one fast GPU→GPU blit.
        _rebuildMobileBg(W, H) {
            const sky = this.imgs.sky, mtns = this.imgs.mountains;
            if (!sky || !mtns) return;
            const oc = (typeof OffscreenCanvas !== 'undefined')
                ? new OffscreenCanvas(W, H)
                : Object.assign(document.createElement('canvas'), { width: W, height: H });
            const oc2 = oc.getContext('2d');

            // Sky
            const sw = Math.max(W, H * (sky.naturalWidth / Math.max(1, sky.naturalHeight))) * 1.04;
            const sh = sw * sky.naturalHeight / sky.naturalWidth;
            oc2.drawImage(sky, -(sw - W) / 2, -(sh - H) / 2, sw, sh);

            // Mountains — scale to cover full viewport height, then bottom-anchor
            const mwByWidth  = Math.max(W, H * 1.6) * 1.25;
            const mwByHeight = H * (mtns.naturalWidth / Math.max(1, mtns.naturalHeight));
            const mw = Math.max(mwByWidth, mwByHeight);
            const mh = mw * mtns.naturalHeight / mtns.naturalWidth;
            oc2.drawImage(mtns, -(mw - W) / 2, H - mh, mw, mh);

            this._cache.mobileBg = oc;
        }

        // ─────────────────────────────────────────────────────────────────────
        // Atmospheric particles — desktop only
        // ─────────────────────────────────────────────────────────────────────

        _spawnParticles() {
            for (let i = 0; i < 45; i++) this.particles.push(this._makeParticle(false));
        }

        _makeParticle(atBottom) {
            const hue = 28 + Math.random() * 22;
            const a   = 0.12 + Math.random() * 0.32;
            return {
                x:   Math.random() * this.W,
                y:   atBottom ? this.H * 0.65 : Math.random() * this.H * 0.65,
                vx:  (Math.random() - 0.5) * 0.30,
                vy:  -(0.30 + Math.random() * 0.50),
                r:   0.8 + Math.random() * 1.4,
                a, hue,
                // Pre-baked fillStyle — eliminates template-literal allocation on every draw call
                fs: `hsla(${Math.round(hue)},88%,78%,${a.toFixed(2)})`,
            };
        }

        // ─────────────────────────────────────────────────────────────────────
        // Events
        // ─────────────────────────────────────────────────────────────────────

        _bindEvents() {
            const cv = this.canvas;
            if (!this.isMobile) {
                document.addEventListener('mousemove', this._mouse, { passive: true });
            } else {
                if (window.DeviceOrientationEvent) {
                    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
                        cv.addEventListener('click', () => {
                            DeviceOrientationEvent.requestPermission()
                                .then(s => { if (s === 'granted') window.addEventListener('deviceorientation', this._orient); })
                                .catch(() => { });
                        }, { once: true });
                    } else {
                        window.addEventListener('deviceorientation', this._orient);
                    }
                }
                cv.addEventListener('touchstart', this._tstart, { passive: true });
                cv.addEventListener('touchmove', this._tmove, { passive: true });
            }
            cv.addEventListener('click', this._click);
        }

        _onMouse(e) {
            this.targetX = (e.clientX / window.innerWidth) - 0.5;
            this.targetY = (e.clientY / window.innerHeight) - 0.5;
        }

        _onOrient(e) {
            if (e.gamma === null) return;
            this.gyroActive = true;
            this.targetX = Math.max(-0.5, Math.min(0.5, e.gamma / 45));
            this.targetY = Math.max(-0.5, Math.min(0.5, ((e.beta || 0) - 40) / 40));
        }

        _onTouchStart(e) {
            if (!e.touches.length) return;
            this.touchX0 = e.touches[0].clientX;
            this.touchY0 = e.touches[0].clientY;
        }

        _onTouchMove(e) {
            if (!e.touches.length) return;
            const dx = (e.touches[0].clientX - this.touchX0) / this.W;
            const dy = (e.touches[0].clientY - this.touchY0) / this.H;
            this.targetX = Math.max(-0.5, Math.min(0.5, -dx * 2));
            this.targetY = Math.max(-0.5, Math.min(0.5, -dy * 2));
        }

        _onClick(e) {
            const r = this.canvas.getBoundingClientRect();
            this.ripples.push({ x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now() });
        }

        // ─────────────────────────────────────────────────────────────────────
        // Render loop
        // ─────────────────────────────────────────────────────────────────────

        _loop(now) {
            this.raf = requestAnimationFrame(this._loop);

            if (!this.isIntersecting && window.scrollY >= 100) return; // Skip work if offscreen and not at the top of the page

            // Throttle to ~30 fps on mobile and low-end desktop — halves GPU/CPU load
            const frameBudget = 33;
            if (now - this._lastT < frameBudget) return;
            // Delta-time in 60fps-normalised units. Capped at 4 frames to prevent
            // huge jumps after tab switches or long GC pauses.
            const _frameDelta = this._lastT > 0 ? Math.min((now - this._lastT) / 16.67, 4) : 1;
            this._lastT = now;

            const t = (now - this.t0) / 1000;
            const W = this.W, H = this.H;
            const ctx = this.ctx;

            // Smooth parallax
            if (!this.reduced && this.isMobile && !this.gyroActive) {
                // Gentle auto-pan on mobile without gyro
                this.targetX = Math.sin(t * 0.25) * 0.15;
                this.targetY = Math.sin(t * 0.18 + 1.0) * 0.08;
            }
            // Frame-rate independent lerp: 15% per 60fps frame regardless of actual Hz.
            // pow(0.85, delta) = 0.85 at 60fps, 0.7225 at 30fps (2 frames), etc.
            const _plaxLerp = 1 - Math.pow(0.85, _frameDelta);
            this.smoothX += (this.targetX - this.smoothX) * _plaxLerp;
            this.smoothY += (this.targetY - this.smoothY) * _plaxLerp;

            const MS = Math.min(W, H) * 0.06;
            const ox = d => this.smoothX * d * MS * -1;
            const oy = d => this.smoothY * d * MS * -1;

            ctx.clearRect(0, 0, W, H);

            // 1. Sky + Mountains
            if (this.isMobile && this._mReady) {
                // Portrait parallax — back group (bg/sky/mountains), cover-fit
                this._drawMobileBack(ox, oy, W, H);
            } else if (this.isMobile && this._cache.mobileBg) {
                // Pre-baked single OffscreenCanvas blit — replaces 2 large AVIF drawImages
                ctx.drawImage(this._cache.mobileBg, 0, 0, W, H);
            } else {
                this._drawSky(ox, oy, W, H);
                // 2. Mountains — raw PNG directly on sky, no compositing
                this._drawMountains(ox, oy, W, H);
            }

            // 1b. Night layer (stars, moon, dark tint) — skipped when tod=1 (full day)
            if (this._tod < 0.999) this._drawNightLayer(t, W, H);

            // 3. Light rays — desktop only; faded in as day approaches
            if (!this.reduced && !this.isMobile && this._tod > 0.25) this._drawRays(t, W, H);

            // 4. Particles — desktop only
            if (!this.reduced && !this.isMobile) this._drawParticles(W, H);

            // 5. Hills (top-faded OffscreenCanvas) — desktop landscape only; the
            // portrait stack has no separate hills layer (mountains cover it).
            if (!(this.isMobile && this._mReady)) this._drawHills(ox, oy, W, H);

            // 6. Ground fog — single fillRect using cached gradient
            this._drawFog();

            // 6b. Mid-frame hook — external engines draw between fog and cliff
            if (typeof this.onMidFrame === 'function') this.onMidFrame(this.ctx, W, H);

            // 7. Foreground
            if (this.isMobile && this._mReady) {
                // Portrait parallax — front group (idea cliff / man / leaves)
                this._drawMobileFront(ox, oy, W, H);
            } else {
                // IDEA cliff
                this._drawIdea(ox, oy, W, H);

                // 8–11. Detail layers: UFO, man, drone, palm/leaves.
                // Skipped on mobile — too small to matter at 390px, and each
                // ctx.drawImage(AVIF) costs ~0.5–1ms CPU on mobile browsers.
                if (!this.isMobile) {
                    this._drawUFO(ox, oy, t, W, H);
                    this._drawMan(ox, oy, W, H);
                    this._drawDrone(ox, oy, t, W, H);
                    this._drawFG(ox, oy, W, H);
                }
            }

            // 12. Atmosphere overlay — cached gradient, single fillRect
            this._drawAtmosphere(W, H);

            // 13. Vignette — single drawImage from pre-baked OffscreenCanvas
            this._drawVignette(W, H);

            // 14. Click ripples
            this._drawRipples(now);
        }

        // ─────────────────────────────────────────────────────────────────────
        // Layer draw methods
        // ─────────────────────────────────────────────────────────────────────

        _drawSky(ox, oy, W, H) {
            const img = this.imgs.sky;
            if (!img) return;
            const d = LAYERS.sky.depth;
            const coverW = Math.max(W, H * (img.naturalWidth / Math.max(1, img.naturalHeight)));
            const iw = coverW * 1.04;
            const ih = iw * img.naturalHeight / img.naturalWidth;
            this.ctx.drawImage(img, ox(d) - (iw - W) / 2, oy(d) - (ih - H) / 2, iw, ih);
        }

        _drawRays(t, W, H) {
            const ctx = this.ctx;
            if (!this._cache.raySunGrad || !this._cache.rayBeams) return;
            ctx.save();
            // Radial sun glow — cached gradient, single fillRect (no per-frame allocation)
            ctx.fillStyle = this._cache.raySunGrad;
            ctx.fillRect(0, 0, W, H);
            // 4 animated beams — cached geometry & gradient objects.
            // globalAlpha controls per-beam pulse opacity; visual result is identical to
            // the old per-frame createLinearGradient approach.
            this._cache.rayBeams.forEach(b => {
                ctx.globalAlpha = b.bo + Math.sin(t * b.f + b.p) * b.ao;
                ctx.fillStyle = b.g;
                ctx.beginPath();
                ctx.moveTo(b.cx + b.px, b.cy + b.py);
                ctx.lineTo(b.tx + b.px, b.ty + b.py);
                ctx.lineTo(b.tx - b.px, b.ty - b.py);
                ctx.lineTo(b.cx - b.px, b.cy - b.py);
                ctx.closePath();
                ctx.fill();
            });
            ctx.restore(); // also resets globalAlpha to 1
        }

        _drawParticles(W, H) {
            const ctx = this.ctx;
            // No save/restore — particles don't change ctx state persistently
            this.particles.forEach(p => {
                p.x += p.vx; p.y += p.vy;
                if (p.y < -4) Object.assign(p, this._makeParticle(true));
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                ctx.fillStyle = p.fs; // pre-baked string — zero allocation per frame
                ctx.fill();
            });
        }

        _drawMountains(ox, oy, W, H) {
            const img = this.imgs.mountains;
            if (!img) return;
            const d = LAYERS.mountains.depth;
            // Scale so the mountain covers at least the full viewport height AND width
            const byWidth  = Math.max(W, H * 1.6) * 1.25;
            const byHeight = H * (img.naturalWidth / Math.max(1, img.naturalHeight));
            const iw = Math.max(byWidth, byHeight);
            const ih = iw * img.naturalHeight / img.naturalWidth;
            this.ctx.drawImage(img, ox(d) - (iw - W) / 2, H - ih + oy(d), iw, ih);
        }

        _drawHills(ox, oy, W, H) {
            const src = this.faded.hills || this.imgs.hills;
            if (!src) return;
            const img = this.imgs.hills;
            const d = LAYERS.hills.depth;
            const coverW = Math.max(W, H * 1.6);
            const iw = coverW * 1.25;
            const ih = iw * img.naturalHeight / img.naturalWidth;
            this.ctx.drawImage(src, ox(d) - (iw - W) / 2, oy(d) + H - ih + (H * 0.05), iw, ih);
        }

        _drawFog() {
            // Single fillRect with a cached gradient — no per-frame allocation
            if (!this._cache.fogGrad) return;
            this.ctx.fillStyle = this._cache.fogGrad;
            this.ctx.fillRect(0, this._cache.fogY, this.W, this._cache.fogH);
        }

        _drawIdea(ox, oy, W, H) {
            const img = this.imgs.idea;
            if (!img) return;
            const d = LAYERS.idea.depth;
            const coverW = Math.max(W, H * 1.2);
            let iw = coverW * 0.60;
            if (iw < 300) iw = 300;
            const ih = iw * img.naturalHeight / img.naturalWidth;
            this.ctx.drawImage(img, ox(d) - (iw * 0.05), oy(d) + H - ih, iw, ih);
        }

        _drawUFO(ox, oy, t, W, H) {
            const img = this.imgs.ufo;
            if (!img) return;
            const d = LAYERS.ufo.depth;
            const coverW = Math.max(W, 800);
            const iw = coverW * 0.15;
            const ih = iw * img.naturalHeight / img.naturalWidth;
            const bx = Math.min(W * 0.75, W - iw - 20) + ox(d);
            const bobY = this.reduced ? 0 : Math.sin(t * (2 * Math.PI / 5.2)) * 12;
            const tilt = this.reduced ? 0 : Math.sin(t * (2 * Math.PI / 8.3)) * 1.8;
            const by = Math.max(H * 0.20, 80) + oy(d) + bobY;
            const cx = bx + iw / 2, cy = by + ih / 2;
            const ctx = this.ctx;
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(tilt * Math.PI / 180);
            // Energy ring — double-stroke glow instead of shadowBlur (shadowBlur is
            // a full Gaussian CPU blur per frame; double-stroke is compositor-free)
            if (!this.reduced && !this.isMobile) {
                const pulse = 1 + Math.sin(t * (2 * Math.PI / 2.1)) * 0.08;
                const ringA = 0.45 + Math.sin(t * 3.1) * 0.15;
                const rx = iw * 0.50 * pulse, ry = ih * 0.11 * pulse;
                ctx.save();
                // Outer soft halo (thick, low opacity)
                ctx.strokeStyle = `rgba(100,210,255,${(ringA * 0.35).toFixed(2)})`;
                ctx.lineWidth = 6;
                ctx.beginPath();
                ctx.ellipse(0, ih * 0.02, rx, ry, 0, 0, Math.PI * 2);
                ctx.stroke();
                // Inner crisp ring
                ctx.strokeStyle = `rgba(100,210,255,${ringA.toFixed(2)})`;
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.ellipse(0, ih * 0.02, rx, ry, 0, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }
            ctx.drawImage(img, -iw / 2, -ih / 2, iw, ih);
            ctx.restore();
        }

        _drawMan(ox, oy, W, H) {
            const img = this.imgs.man;
            if (!img) return;
            const d = LAYERS.man.depth;
            const coverW = Math.max(W, H * 1.2);
            let iw = coverW * 0.35;
            if (iw < 200) iw = 200;
            const ih = iw * img.naturalHeight / img.naturalWidth;
            this.ctx.drawImage(img, W - iw * 0.8 + ox(d), H - ih + oy(d), iw, ih);
        }

        _drawDrone(ox, oy, t, W, H) {
            const img = this.imgs.drone;
            if (!img) return;
            const d = LAYERS.drone.depth;
            const coverW = Math.max(W, 800);
            const iw = coverW * 0.22;
            const ih = iw * img.naturalHeight / img.naturalWidth;
            const bobY = this.reduced ? 0 : Math.sin(t * (2 * Math.PI / 3.8) + 2.2) * 14;
            const bank = this.reduced ? 0 : Math.sin(t * (2 * Math.PI / 4.5)) * 2.8;
            const bx = Math.max(W * 0.02, 10) + ox(d);
            const by = H - ih - Math.min(H * 0.15, 100) + oy(d) + bobY;
            const cx = bx + iw / 2, cy = by + ih / 2;
            const ctx = this.ctx;
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(bank * Math.PI / 180);
            // Rotor discs — no shadowBlur, just transparent fills
            if (!this.reduced) {
                const rr = iw * 0.13;
                const fa = 0.10 + Math.abs(Math.sin(t * 60)) * 0.06;
                const rotors = [
                    { x: -iw * 0.34, y: -ih * 0.20 }, { x: iw * 0.34, y: -ih * 0.20 },
                    { x: -iw * 0.34, y: ih * 0.20 }, { x: iw * 0.34, y: ih * 0.20 },
                ];
                ctx.fillStyle = `rgba(210,230,250,${fa})`;
                rotors.forEach(r => {
                    ctx.beginPath();
                    ctx.ellipse(r.x, r.y, rr, rr * 0.22, 0, 0, Math.PI * 2);
                    ctx.fill();
                });
            }
            ctx.drawImage(img, -iw / 2, -ih / 2, iw, ih);
            ctx.restore();
        }

        _drawAtmosphere(W, H) {
            // Single fillRect using pre-cached gradient — O(1), no allocation
            if (!this._cache.atmosGrad) return;
            const ctx = this.ctx;
            ctx.save();
            ctx.globalCompositeOperation = 'overlay';
            ctx.fillStyle = this._cache.atmosGrad;
            ctx.fillRect(0, 0, W, H);
            ctx.restore();
        }

        _drawFG(ox, oy, W, H) {
            const ctx = this.ctx;
            const d = LAYERS.palm.depth;
            const coverW = Math.max(W, H * 1.5);

            if (this.imgs.palm) {
                const img = this.imgs.palm;
                const iw = coverW * 0.25;
                const ih = iw * img.naturalHeight / img.naturalWidth;
                ctx.drawImage(img, W - iw * 0.7 + ox(d), H - ih + oy(d), iw, ih);
            }
            if (this.imgs.leavesbl) {
                const img = this.imgs.leavesbl;
                const iw = coverW * 0.25;
                const ih = iw * img.naturalHeight / img.naturalWidth;
                ctx.drawImage(img, ox(d) - (iw * 0.2), H - ih + oy(d), iw, ih);
            }
            if (this.imgs.leavesbr) {
                const img = this.imgs.leavesbr;
                const iw = coverW * 0.20;
                const ih = iw * img.naturalHeight / img.naturalWidth;
                ctx.drawImage(img, ox(d) - (iw * 0.12), oy(d) - (ih * 0.12), iw, ih);
            }
        }

        _drawVignette(W, H) {
            // Pre-baked OffscreenCanvas — zero GPU shader cost, just a texture blit
            if (!this._cache.vignette) return;
            this.ctx.drawImage(this._cache.vignette, 0, 0, W, H);
        }

        _drawRipples(now) {
            const ctx = this.ctx;
            this.ripples = this.ripples.filter(r => {
                const el = now - r.t;
                if (el > 800) return false;
                const prog = el / 800;
                ctx.save();
                ctx.beginPath();
                ctx.arc(r.x, r.y, prog * 120, 0, Math.PI * 2);
                ctx.strokeStyle = `rgba(255,220,120,${(1 - prog) * 0.55})`;
                ctx.lineWidth = 1.8;
                ctx.stroke();
                ctx.restore();
                return true;
            });
        }

        // ─────────────────────────────────────────────────────────────────────
        // Night layer: dark tint + stars + moon + shooting star + dawn glow
        // Called only when _tod < 1; drawn BEFORE mountains so they silhouette
        // ─────────────────────────────────────────────────────────────────────

        _genStars() {
            return Array.from({ length: 200 }, () => ({
                x: Math.random(),
                y: Math.random() * 0.52,   // upper 52% of frame (sky area)
                r: Math.random() * 1.15 + 0.25,
                ph: Math.random() * Math.PI * 2,
                spd: 0.7 + Math.random() * 1.3,
            }));
        }

        _drawNightLayer(t, W, H) {
            const tod = this._tod;
            const ctx = this.ctx;

            // ── Dark sky overlay ──────────────────────────────────────────────
            const nightA = Math.pow(Math.max(0, 1 - tod), 1.4);
            if (nightA > 0.005) {
                ctx.save();
                ctx.globalAlpha = nightA * 0.92;
                // Deeper navy at pre-dawn, slightly warmer as tod approaches 0.5
                const warm = Math.max(0, (tod - 0.3) / 0.4);
                ctx.fillStyle = `rgb(${Math.round(4 + warm * 18)},${Math.round(6 + warm * 10)},${Math.round(22 + warm * 8)})`;
                ctx.fillRect(0, 0, W, H);
                ctx.restore();
            }

            // ── Stars ─────────────────────────────────────────────────────────
            const starA = Math.max(0, 1 - tod * 2.2);
            if (starA > 0.01) {
                ctx.save();
                this._stars.forEach(s => {
                    const twinkle = 0.45 + Math.sin(t * s.spd + s.ph) * 0.55;
                    ctx.globalAlpha = starA * twinkle;
                    ctx.fillStyle = '#fff';
                    ctx.beginPath();
                    ctx.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2);
                    ctx.fill();
                });
                ctx.restore();
            }

            // ── Moon (crescent, fades by dawn) ────────────────────────────────
            const moonA = Math.max(0, 1 - tod / 0.42);
            if (moonA > 0.02) {
                const mr = Math.min(W, H) * 0.038;
                const mx = W * 0.14, my = H * 0.11;
                ctx.save();
                ctx.globalAlpha = moonA * 0.92;
                // Moon body
                ctx.fillStyle = '#ddd9c8';
                ctx.beginPath();
                ctx.arc(mx, my, mr, 0, Math.PI * 2);
                ctx.fill();
                // Crescent: cut a circle offset to the right
                ctx.globalCompositeOperation = 'destination-out';
                ctx.fillStyle = 'rgba(0,0,0,0.9)';
                ctx.beginPath();
                ctx.arc(mx + mr * 0.38, my - mr * 0.08, mr * 0.80, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }

            // ── Shooting star ─────────────────────────────────────────────────
            const ss = this._shootStar;
            if (ss && starA > 0.05) {
                const elT = t - ss.t0;
                const prog = elT / ss.dur;
                if (prog > 1) {
                    this._shootStar = null;
                } else {
                    const sx = (ss.x0 + ss.dx * prog) * W;
                    const sy = (ss.y0 + ss.dy * prog) * H;
                    const tailLen = W * 0.09 * (1 - prog * 0.6);
                    const ex = sx - Math.cos(ss.ang) * tailLen;
                    const ey = sy - Math.sin(ss.ang) * tailLen;
                    ctx.save();
                    const g = ctx.createLinearGradient(ex, ey, sx, sy);
                    g.addColorStop(0, 'rgba(255,255,255,0)');
                    g.addColorStop(1, `rgba(255,255,240,${(1 - prog) * starA * 0.95})`);
                    ctx.strokeStyle = g;
                    ctx.lineWidth = 1.6;
                    ctx.beginPath();
                    ctx.moveTo(ex, ey);
                    ctx.lineTo(sx, sy);
                    ctx.stroke();
                    ctx.restore();
                }
            }

            // ── Horizon glow (dawn/dusk bell-curve, peaks at tod≈0.45) ────────
            if (tod > 0.15 && tod < 0.88) {
                const p = (tod - 0.15) / 0.73;           // 0→1 over the range
                const env = p * (1 - p) * 4;               // bell: peak ≈0.5
                const a = env * 0.40;
                if (a > 0.005) {
                    ctx.save();
                    const hy = H * 0.40;
                    const dg = ctx.createRadialGradient(W * 0.5, hy, 0, W * 0.5, hy, W * 0.55);
                    dg.addColorStop(0, `rgba(255,145,55,${a})`);
                    dg.addColorStop(0.5, `rgba(230,80,25,${a * 0.35})`);
                    dg.addColorStop(1, 'rgba(200,50,0,0)');
                    ctx.fillStyle = dg;
                    ctx.fillRect(0, 0, W, H);
                    ctx.restore();
                }
            }
        }

        // ── Public API ─────────────────────────────────────────────────────────

        setTimeOfDay(t) {
            this._tod = Math.max(0, Math.min(1, t));
        }

        spawnShootingStar() {
            if (this._tod > 0.5 || this._shootStar) return;
            const ang = 0.28 + Math.random() * 0.45;   // gentle diagonal
            this._shootStar = {
                x0: 0.05 + Math.random() * 0.55,
                y0: 0.02 + Math.random() * 0.22,
                dx: Math.cos(ang) * 0.38,
                dy: Math.sin(ang) * 0.20,
                ang,
                dur: 1.4 + Math.random() * 1.0,
                t0: this.t0 ? (performance.now() - this.t0) / 1000 : 0,
            };
        }

        // ─────────────────────────────────────────────────────────────────────
        // Cleanup — call before navigating away (Barba leave hook)
        // ─────────────────────────────────────────────────────────────────────

        destroy() {
            cancelAnimationFrame(this.raf);
            this.raf = null;
            if (this._observer) {
                this._observer.disconnect();
                this._observer = null;
            }
            window.removeEventListener('resize', this._resize);
            document.removeEventListener('mousemove', this._mouse);
            window.removeEventListener('deviceorientation', this._orient);
            this.canvas.removeEventListener('touchstart', this._tstart);
            this.canvas.removeEventListener('touchmove', this._tmove);
            this.canvas.removeEventListener('click', this._click);
        }
    }

    window.HomeParallaxCanvas = HomeParallaxCanvas;
}());
