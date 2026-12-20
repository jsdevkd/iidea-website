/* ================================================
   iIDEA — Admissions Page Canvas & Animations
   admPage.js  |  loaded on admissions namespace
   ================================================ */

(function () {
'use strict';

// ─── Colour helpers ──────────────────────────────────────────────────────────
function _isGM() { return document.body.classList.contains('game-mode'); }

/* ============================================================
   ADMVortex — hero canvas
   Particles spiral inward from the edges toward a pulsing
   central orb.  Dual-mode: blue (light) / cyan+magenta (game)

   Performance:
   – Offscreen dot-grid canvas, rebuilt only when accent changes
   – Debounced resize (160 ms)
   – prefers-reduced-motion: one static frame, then idle
   – will-change on canvas el
   – Mouse tracking: smooth lerp, particles tilt toward cursor
   – _spawnBurst(): ephemeral burst particles for CTA hover
   ============================================================ */
class ADMVortex {
    constructor(el) {
        this._c   = el;
        this._ctx = el.getContext('2d');
        this._W   = 0; this._H = 0; this._dpr = 1;
        this._cx  = 0; this._cy = 0;
        this._t   = 0;
        this._scan = 0;
        this._particles = [];
        this._burst     = [];
        this._running   = false;
        this._raf       = null;
        this._drawnStatic = false;
        this._visible   = true;   // §5.4 IntersectionObserver gate (see start/destroy)
        this._io        = null;

        // Perf: offscreen grid cache
        this._gridCanvas = null;
        this._gridAc = '';

        // Perf: reduced motion
        this._reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        // Perf: resize debounce
        this._resizeTimer = null;

        // Mouse influence state (normalized -1..1 from canvas center)
        this._mx = 0; this._my = 0;
        this._mxS = 0; this._myS = 0;   // smoothed values

        // Event handlers (stored for cleanup)
        this._onTH = () => { this._gridCanvas = null; };  // invalidate grid on theme change
        document.addEventListener('themeChanged', this._onTH);

        this._onResize = () => {
            clearTimeout(this._resizeTimer);
            this._resizeTimer = setTimeout(() => this._resize(), 160);
        };
        window.addEventListener('resize', this._onResize);

        // Mouse tracking — listen on parent section (canvas has pointer-events:none)
        this._bindMouse();
    }

    start() {
        this._c.style.willChange = 'transform';
        this._resize();
        this._running = true;
        // §5.4: pause drawing when the hero canvas scrolls out of view (the card
        // stack content covers it for most of the page) — pure GPU/CPU saving.
        if ('IntersectionObserver' in window) {
            this._io = new IntersectionObserver(
                (entries) => { this._visible = entries[0].isIntersecting; },
                { threshold: 0 }
            );
            this._io.observe(this._c);
        }
        this._loop();
        return this;
    }

    _bindMouse() {
        this._onMouseMove = (e) => {
            const r = this._c.getBoundingClientRect();
            this._mx = ((e.clientX - r.left) - this._cx) / Math.max(1, this._W / 2);
            this._my = ((e.clientY - r.top)  - this._cy) / Math.max(1, this._H / 2);
        };
        this._onMouseLeave = () => { this._mx = 0; this._my = 0; };

        const hero = this._c.closest('.adm-hero-section');
        if (hero) {
            hero.addEventListener('mousemove',  this._onMouseMove,  { passive: true });
            hero.addEventListener('mouseleave', this._onMouseLeave, { passive: true });
            this._heroEl = hero;
        }
    }

    _resize() {
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5); // perf: cap vortex DPR
        this._dpr = dpr;
        this._W   = this._c.clientWidth  || 800;
        this._H   = this._c.clientHeight || 600;
        this._c.width  = Math.round(this._W * dpr);
        this._c.height = Math.round(this._H * dpr);
        this._ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (this._W < 900) {
            this._cx = this._W / 2;
            this._cy = this._H * 0.68;
        } else {
            this._cx = this._W * 0.70;
            this._cy = this._H / 2;
        }
        this._gridCanvas = null;   // invalidate on resize
        this._drawnStatic = false;
        this._firstDrawn = false;
        this._lastTs = 0;
        this._build();
    }

    _build() {
        const isMob = this._W < 600;
        let N = isMob
            ? 60
            : Math.min(140, Math.floor(this._W * this._H / 5500));
        // perf: ~half the particles on weak/older devices (window.__PERF.lite)
        if (window.__PERF && window.__PERF.lite) N = Math.round(N * 0.5);
        this._particles = Array.from({ length: N }, () => this._spawn(true));
        this._scan = 0;
    }

    _spawn(spread = false) {
        const maxR = Math.hypot(this._cx, this._cy) * 0.96;
        const angle = Math.random() * Math.PI * 2;
        const radius = spread
            ? Math.random() * maxR
            : maxR * (0.65 + Math.random() * 0.35);
        return {
            angle,
            radius,
            angSpeed: 0.004 + Math.random() * 0.007,
            inSpeed:  0.35  + Math.random() * 0.55,
            size:     0.8   + Math.random() * 2.2,
            baseAlpha: 0.25 + Math.random() * 0.65,
            sec: Math.random() < 0.18,   // secondary colour (magenta / purple)
        };
    }

    // ── Offscreen dot-grid ───────────────────────────────────────────────────
    _buildGrid(ac) {
        const gs = 52;
        const cols = Math.ceil(this._W / gs) + 2;
        const rows = Math.ceil(this._H / gs) + 2;
        const offW = cols * gs;
        const offH = rows * gs;

        let off;
        try {
            off = new OffscreenCanvas(offW, offH);
        } catch (_) {
            off = document.createElement('canvas');
            off.width  = offW;
            off.height = offH;
        }
        const oc = off.getContext('2d');
        oc.fillStyle = `rgba(${ac},0.038)`;
        for (let gx = 0; gx < offW; gx += gs) {
            for (let gy = 0; gy < offH; gy += gs) {
                oc.beginPath();
                oc.arc(gx, gy, 1, 0, Math.PI * 2);
                oc.fill();
            }
        }
        this._gridCanvas = off;
        this._gridAc = ac;
    }

    // ── Burst particles (Apply Now hover) ───────────────────────────────────
    _spawnBurst(clientX, clientY) {
        const r = this._c.getBoundingClientRect();
        const lx = clientX - r.left;
        const ly = clientY - r.top;
        for (let i = 0; i < 22; i++) {
            const a = Math.random() * Math.PI * 2;
            const spd = 1.5 + Math.random() * 3.5;
            this._burst.push({
                x: lx, y: ly,
                vx: Math.cos(a) * spd,
                vy: Math.sin(a) * spd - 1.2,
                r: 1 + Math.random() * 2,
                life: 32 + Math.floor(Math.random() * 18),
                maxLife: 50,
            });
        }
    }

    _loop(ts = 0) {
        if (!this._running) return;
        this._raf = requestAnimationFrame((t) => this._loop(t));
        // perf: ~30fps cap in lite mode. Returns before _lastTs updates, so dt
        // stays correct on drawn frames; RAF is already re-scheduled above.
        if (window.__PERF && window.__PERF.lite && this._lastTs && (ts - this._lastTs) < 33) return;
        // Clamp deltaTime: min 4ms, max 50ms (handles tab visibility, lag spikes)
        const dt = Math.min(50, Math.max(4, ts - (this._lastTs || ts))) / 1000;
        this._lastTs = ts;
        // §5.4: RAF stays scheduled, but skip the frame's work while hidden,
        // scrolled off-screen, or detached.
        if (document.hidden || !this._visible || !this._c.isConnected) return;
        if (this._reduced) {
            if (!this._drawnStatic) { this._draw(dt); this._drawnStatic = true; }
            return;
        }
        this._draw(dt);
    }

    _draw(dt = 0.016) {
        const { _ctx: ctx, _W: W, _H: H, _cx: cx, _cy: cy } = this;
        const gm = _isGM();
        const ac  = gm ? '0,255,204'   : '67,97,238';
        const ac2 = gm ? '255,0,255'   : '114,9,183';
        // Trail bg: light mode uses near-white (#F3F6FB = 243,246,251)
        const bgR = gm ? '5,5,16'      : '243,246,251';

        // First frame: fully clear canvas so no transparent artifact
        if (!this._firstDrawn) {
            ctx.fillStyle = `rgb(${bgR})`;
            ctx.fillRect(0, 0, W, H);
            this._firstDrawn = true;
        }

        this._t += dt;
        const T = this._t;

        // ── Smooth mouse lerp (frame-rate independent) ───────────────────
        const lerpFactor = 1 - Math.pow(0.05, dt / 0.016);
        this._mxS += (this._mx - this._mxS) * lerpFactor;
        this._myS += (this._my - this._myS) * lerpFactor;
        const mxS = this._mxS;
        const myS = this._myS;

        // ── Background trail ─────────────────────────────────────────────
        ctx.fillStyle = `rgba(${bgR},${gm ? 0.18 : 0.24})`;
        ctx.fillRect(0, 0, W, H);

        // ── Dot grid (offscreen cached) ───────────────────────────────────
        if (!this._gridCanvas || this._gridAc !== ac) this._buildGrid(ac);
        const gs = 52;
        const gox = (T * 1.8) % gs;
        const goy = (T * 0.9) % gs;
        ctx.save();
        ctx.translate(gox - gs, goy - gs);
        ctx.drawImage(this._gridCanvas, 0, 0);
        ctx.restore();

        // ── Center rings (offset by mouse for parallax feel) ──────────────
        const R1 = Math.min(W, H) * 0.12;
        const R2 = R1 * 0.67;
        const R3 = R1 * 0.33;

        const ocx = cx + mxS * 14;
        const ocy = cy + myS * 10;

        // Outer dashed ring — slow CW
        ctx.save();
        ctx.translate(ocx, ocy);
        ctx.rotate(T * 0.22);
        ctx.strokeStyle = `rgba(${ac},0.55)`;
        ctx.lineWidth = 1;
        ctx.setLineDash([10, 7]);
        ctx.beginPath(); ctx.arc(0, 0, R1, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();

        // Mid dashed ring — CCW, secondary colour
        ctx.save();
        ctx.translate(ocx, ocy);
        ctx.rotate(-T * 0.38);
        ctx.strokeStyle = `rgba(${ac2},0.32)`;
        ctx.lineWidth = 0.8;
        ctx.setLineDash([5, 10]);
        ctx.beginPath(); ctx.arc(0, 0, R2, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();

        // Inner solid pulsing ring
        const pulse = 0.55 + Math.sin(T * 2.2) * 0.35;
        ctx.setLineDash([]);
        ctx.strokeStyle = `rgba(${ac},${pulse})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(ocx, ocy, R3, 0, Math.PI * 2); ctx.stroke();

        // Center glow gradient
        const grd = ctx.createRadialGradient(ocx, ocy, 0, ocx, ocy, R1);
        grd.addColorStop(0, `rgba(${ac},${0.22 + Math.sin(T * 2.2) * 0.1})`);
        grd.addColorStop(0.4, `rgba(${ac},0.06)`);
        grd.addColorStop(1,   `rgba(${ac},0)`);
        ctx.fillStyle = grd;
        ctx.beginPath(); ctx.arc(ocx, ocy, R1, 0, Math.PI * 2); ctx.fill();

        // Center dot
        ctx.fillStyle = `rgba(${ac},${0.8 + Math.sin(T * 3) * 0.2})`;
        ctx.beginPath(); ctx.arc(ocx, ocy, 3.5, 0, Math.PI * 2); ctx.fill();

        // ── HUD spokes ────────────────────────────────────────────────────
        ctx.lineWidth = 0.7;
        ctx.setLineDash([]);
        for (let i = 0; i < 8; i++) {
            const a = (Math.PI / 4) * i + T * 0.04;
            const s = R1 + 6;
            const e = R1 + 18 + Math.sin(T + i * 0.8) * 8;
            ctx.strokeStyle = `rgba(${ac},0.2)`;
            ctx.beginPath();
            ctx.moveTo(ocx + Math.cos(a) * s, ocy + Math.sin(a) * s);
            ctx.lineTo(ocx + Math.cos(a) * e, ocy + Math.sin(a) * e);
            ctx.stroke();
            ctx.fillStyle = `rgba(${ac},0.45)`;
            ctx.beginPath();
            ctx.arc(ocx + Math.cos(a) * e, ocy + Math.sin(a) * e, 1.2, 0, Math.PI * 2);
            ctx.fill();
        }

        // ── Scan line ─────────────────────────────────────────────────────
        this._scan = (this._scan + 0.6) % H;
        const sg = ctx.createLinearGradient(0, this._scan - 3, 0, this._scan + 3);
        sg.addColorStop(0,   `rgba(${ac},0)`);
        sg.addColorStop(0.5, `rgba(${ac},0.28)`);
        sg.addColorStop(1,   `rgba(${ac},0)`);
        ctx.fillStyle = sg;
        ctx.fillRect(0, this._scan - 3, W, 6);

        // ── Particles — with mouse angular tilt ───────────────────────────
        const mBias  = 0.0015;
        const dtScale = dt / 0.016;   // scale all speeds to frame time
        this._particles.forEach(p => {
            // Compute cursor pull angle
            const pxPos = cx + Math.cos(p.angle) * p.radius;
            const pyPos = cy + Math.sin(p.angle) * p.radius;
            const cursorX = cx + mxS * this._W * 0.4;
            const cursorY = cy + myS * this._H * 0.4;
            const toA = Math.atan2(cursorY - pyPos, cursorX - pxPos);
            const diff = Math.atan2(Math.sin(toA - p.angle), Math.cos(toA - p.angle));

            p.angle  += (p.angSpeed + diff * mBias) * dtScale;
            p.radius -= p.inSpeed * dtScale;

            const px = cx + Math.cos(p.angle) * p.radius;
            const py = cy + Math.sin(p.angle) * p.radius;
            const distFrac = Math.max(0, p.radius / (Math.hypot(cx, cy) * 0.9));
            const alpha = p.baseAlpha * Math.min(1, distFrac * 2.5);

            if (alpha > 0.02) {
                ctx.fillStyle = `rgba(${p.sec ? ac2 : ac},${alpha})`;
                ctx.beginPath();
                ctx.arc(px, py, p.size * Math.min(1, distFrac + 0.3), 0, Math.PI * 2);
                ctx.fill();
            }

            if (p.radius < R3 + 4) Object.assign(p, this._spawn(false));
        });

        // ── Burst particles ───────────────────────────────────────────────
        this._burst = this._burst.filter(b => b.life > 0);
        this._burst.forEach(b => {
            b.x  += b.vx;
            b.y  += b.vy;
            b.vy += 0.05;   // mild gravity
            b.life--;
            const a = (b.life / b.maxLife) * 0.85;
            ctx.fillStyle = `rgba(${ac},${a})`;
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
            ctx.fill();
        });
    }

    destroy() {
        this._running = false;
        if (this._raf) cancelAnimationFrame(this._raf);
        if (this._io) this._io.disconnect();
        if (this._c) this._c.style.willChange = 'auto';
        clearTimeout(this._resizeTimer);
        window.removeEventListener('resize', this._onResize);
        document.removeEventListener('themeChanged', this._onTH);
        if (this._heroEl) {
            this._heroEl.removeEventListener('mousemove',  this._onMouseMove);
            this._heroEl.removeEventListener('mouseleave', this._onMouseLeave);
        }
    }
}


/* ============================================================
   initCountdown: live tick to the date in #adm-countdown's data-deadline.
   Returns at once while that block is commented out of admissions.html,
   which it is whenever no deadline is published (CLAUDE.md section 4.29).
   ============================================================ */
function initCountdown(container) {
    const clock = container.querySelector('#adm-countdown');
    if (!clock) return;

    const DEADLINE = new Date(clock.dataset.deadline).getTime();
    const START    = new Date('2026-01-01T00:00:00+05:30').getTime();
    const TOTAL    = DEADLINE - START;

    const els = {
        days: container.querySelector('#adm-cd-days'),
        hrs:  container.querySelector('#adm-cd-hrs'),
        min:  container.querySelector('#adm-cd-min'),
        sec:  container.querySelector('#adm-cd-sec'),
        fill: container.querySelector('#adm-cd-fill'),
    };
    if (!els.days) return;

    function pad(n) { return String(Math.max(0, Math.floor(n))).padStart(2, '0'); }

    function tick() {
        const now  = Date.now();
        const diff = Math.max(0, DEADLINE - now);
        els.days.textContent = pad(diff / 86400000);
        els.hrs.textContent  = pad((diff % 86400000) / 3600000);
        els.min.textContent  = pad((diff % 3600000)  / 60000);
        els.sec.textContent  = pad((diff % 60000)    / 1000);
        if (els.fill) {
            const pct = Math.min(100, Math.max(0, ((now - START) / TOTAL) * 100));
            els.fill.style.transform = 'scaleX(' + (pct / 100) + ')';
        }
    }

    tick();
    const iv = setInterval(tick, 1000);

    if (!window.__cleanupRegistry) window.__cleanupRegistry = [];
    window.__cleanupRegistry.push(() => clearInterval(iv));
}


/* ============================================================
   initAdmissions — called by main.js for this namespace
   ============================================================ */
function initAdmissions(container) {
    if (!container) return;

    // ── Hero canvas vortex ────────────────────────────────────────────────────
    const heroCanvas = container.querySelector('#adm-hero-canvas');
    let vortex = null;
    if (heroCanvas) {
        vortex = new ADMVortex(heroCanvas);
        vortex.start();

        if (!window.__cleanupRegistry) window.__cleanupRegistry = [];
        window.__cleanupRegistry.push(() => vortex.destroy());
    }

    // ── Live countdown ────────────────────────────────────────────────────────
    initCountdown(container);

    // ── Apply Now burst on hover ──────────────────────────────────────────────
    if (vortex) {
        const applyBtn = container.querySelector('.adm-hero-actions .btn-primary');
        if (applyBtn) {
            applyBtn.addEventListener('mouseenter', (e) => {
                vortex._spawnBurst(e.clientX, e.clientY);
            });
            applyBtn.addEventListener('mousemove', (e) => {
                if (Math.random() < 0.2) vortex._spawnBurst(e.clientX, e.clientY);
            });
        }
    }

    // ── Batch card 3D tilt ────────────────────────────────────────────────────
    // Smooth, GPU-friendly 3D tilt. gsap.quickTo lerps toward the latest pointer
    // value with ZERO per-move tween allocation (replaces the raw per-event
    // transform write that read as mechanical). Desktop / fine-pointer only.
    const _finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    container.querySelectorAll('.adm-batch-card').forEach(card => {
        if (window.gsap && _finePointer) {
            gsap.set(card, { transformPerspective: 900, transformOrigin: 'center' });
            const qx = gsap.quickTo(card, 'rotationX', { duration: 0.5, ease: 'quart.out' });
            const qy = gsap.quickTo(card, 'rotationY', { duration: 0.5, ease: 'quart.out' });
            const qt = gsap.quickTo(card, 'y',         { duration: 0.5, ease: 'quart.out' });
            card.addEventListener('mousemove', (e) => {
                const r  = card.getBoundingClientRect();
                const nx = (e.clientX - r.left) / r.width  - 0.5;
                const ny = (e.clientY - r.top)  / r.height - 0.5;
                qx(-ny * 10); qy(nx * 10); qt(-4);
            }, { passive: true });
            card.addEventListener('mouseleave', () => { qx(0); qy(0); qt(0); });
        } else {
            card.addEventListener('mousemove', (e) => {
                const r  = card.getBoundingClientRect();
                const nx = (e.clientX - r.left) / r.width  - 0.5;
                const ny = (e.clientY - r.top)  / r.height - 0.5;
                card.style.transform = `perspective(900px) rotateX(${-ny * 10}deg) rotateY(${nx * 10}deg) translateY(-4px)`;
            }, { passive: true });
            card.addEventListener('mouseleave', () => { card.style.transform = ''; });
        }
    });

    // ── GSAP scroll animations ────────────────────────────────────────────────
    if (window.gsap && window.ScrollTrigger) {
        gsap.registerPlugin(ScrollTrigger);

        // Timeline track fill
        const trackFill = container.querySelector('.adm-brief-track-fill');
        if (trackFill) {
            gsap.fromTo(trackFill,
                { scaleY: 0 },
                {
                    scaleY: 1, transformOrigin: 'top center', ease: 'none',
                    scrollTrigger: {
                        trigger: container.querySelector('.adm-brief-timeline'),
                        start: 'top 70%', end: 'bottom 60%', scrub: 1,
                    }
                }
            );
        }

        // Mission brief entries stagger
        container.querySelectorAll('.adm-brief-entry').forEach((el) => {
            gsap.fromTo(el,
                { opacity: 0, x: -32 },
                {
                    opacity: 1, x: 0, duration: 0.7, ease: 'power2.out',
                    scrollTrigger: { trigger: el, start: 'top 82%', toggleActions: 'play reverse play reverse' }
                }
            );
        });

        // Eligibility items
        container.querySelectorAll('.adm-req-item').forEach((el, i) => {
            gsap.fromTo(el,
                { opacity: 0, x: -24 },
                {
                    opacity: 1, x: 0, duration: 0.5, ease: 'power2.out', delay: i * 0.08,
                    scrollTrigger: { trigger: el, start: 'top 88%', toggleActions: 'play reverse play reverse' }
                }
            );
        });

        // Fee rows
        container.querySelectorAll('.adm-fee-item').forEach((el, i) => {
            gsap.fromTo(el,
                { opacity: 0, y: 16 },
                {
                    opacity: 1, y: 0, duration: 0.5, ease: 'power2.out', delay: i * 0.1,
                    scrollTrigger: { trigger: el, start: 'top 88%', toggleActions: 'play reverse play reverse' }
                }
            );
        });

        // CTA entrance
        const ctaInner = container.querySelector('.admissions-cta-inner');
        if (ctaInner) {
            gsap.fromTo(ctaInner,
                { opacity: 0, y: 40 },
                {
                    opacity: 1, y: 0, duration: 0.9, ease: 'power3.out',
                    scrollTrigger: { trigger: ctaInner, start: 'top 80%', toggleActions: 'play reverse play reverse' }
                }
            );
        }
    }
}

// Expose to main.js via unique key (avoids hoisting conflicts with main.js function decl)
window._admPageInit = initAdmissions;

}());
