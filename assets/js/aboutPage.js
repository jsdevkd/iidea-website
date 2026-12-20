/**
 * aboutPage.js  —  iIDEA About Page Canvas Engines
 *
 * Uses the same proven architecture as instrHero.js (perspective grid +
 * nodes + particles + radar) for the hero, then adds constellation and
 * warp engines for the remaining sections.
 *
 * Classes:
 *   ABHeroCanvas          — perspective grid · nodes · particles · radar
 *   ABConstellationCanvas — instructor star-map with hover tooltip
 *   ABWarpCanvas          — warp-speed star streaks
 *
 * Power management: every engine exposes setActive(bool). Because the
 * sticky card stack keeps all sections mounted in the viewport for the
 * whole scroll, engines are paused via ScrollTrigger the moment their
 * card is covered by the next one (§7b in initAboutPage) — otherwise
 * every canvas renders full-viewport frames simultaneously (scroll lag).
 * Engines are also delta-time normalized so 120Hz+ displays don't run
 * animations at double speed.
 *
 * Entry point: window.initAboutPage(container)
 */

'use strict';

/* ─────────────────────────────────────────────────────────────────
   INSTRUCTOR DATA  (placeholder — swap with real data)
   ───────────────────────────────────────────────────────────────── */
const AB_INSTRUCTORS = [
    { key: 'william-gauthier', name: 'William Gauthier', role: 'Lead Game Designer', flag: '🇻🇳', photo: 'assets/images/instructors/william-gauthier-card.webp', games: ['Gameloft', 'Ketchapp', 'Nano Tribe'], nx: 0.72, ny: 0.28 },
    { key: 'arnav-sanghavi', name: 'Arnav Sanghavi', role: 'Technical Designer', flag: '🇨🇦', photo: 'assets/images/instructors/arnav-sanghavi-card.webp', games: ['Gears of War Series', 'The Coalition'], nx: 0.62, ny: 0.55 },
    { key: 'maahi-likhari', name: 'Maahi Likhari', role: 'Senior Technical Artist', flag: '🇨🇦', photo: 'assets/images/instructors/maahi-likhari-card.webp', games: ['Hogwarts Legacy', 'Halo Infinite', 'Skate'], nx: 0.80, ny: 0.65 },
    { key: 'alexandre-ultre', name: 'Alexandre Ultré', role: 'Founder & Producer', flag: '🇫🇷', photo: 'assets/images/instructors/alexandre-ultre-card.webp', games: ['Nereus Games', 'Original IP'], nx: 0.56, ny: 0.22 },
    { key: 'seigris-park', name: 'Seigris Park', role: 'UI / Concept Artist', flag: '🇨🇦', photo: 'assets/images/instructors/seigris-park-card.webp', games: ['Star Wars Zero Company', '2K Interactive'], nx: 0.88, ny: 0.45 },
    { key: null, name: 'To Be Announced', role: 'Full-Time Faculty (TBD)', flag: '🌐', photo: null, games: ['AAA Veteran', 'Recruiting'], nx: 0.68, ny: 0.78 },
    { key: null, name: 'To Be Announced', role: 'Full-Time Faculty (TBD)', flag: '🌐', photo: null, games: ['AAA Veteran', 'Recruiting'], nx: 0.76, ny: 0.42 },
    { key: null, name: 'To Be Announced', role: 'Masterclass Faculty (TBD)', flag: '🌐', photo: null, games: ['AAA Veteran', 'Recruiting'], nx: 0.58, ny: 0.68 },
];

/* ─────────────────────────────────────────────────────────────────
   HELPERS
   ───────────────────────────────────────────────────────────────── */
const _isMobile  = () => window.innerWidth <= 768;
const _isTablet  = () => window.innerWidth <= 1024;
const _prefersRM = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// perf: weak/older devices (set by the inline <head> probe / FPS governor). Lite
// engines draw fewer nodes/particles/stars and cap fps. Capable devices unchanged.
const _perfLite  = () => !!(window.__PERF && window.__PERF.lite);
const _isGM      = () => document.body.classList.contains('game-mode');
const _lerp      = (a, b, k) => a + (b - a) * k;

function _nodeColor()  { return _isGM() ? '0,255,204'   : '67,97,238'; }
function _partColor()  { return _isGM() ? '255,0,255'   : '114,9,183'; }
function _bgVoidRgb()  { return _isGM() ? '7,7,15'      : '243,246,251'; }

/* ─────────────────────────────────────────────────────────────────
   ABHeroCanvas
   Exact same architecture as instrHero.js — perspective grid,
   floating nodes with proximity glow, particle dust, radar sweep.
   Class-based for clean Barba destroy().
   ───────────────────────────────────────────────────────────────── */
class ABHeroCanvas {
    constructor(canvasEl) {
        this._c   = canvasEl;
        this._ctx = canvasEl.getContext('2d');
        this._running = false;
        this._raf = null;
        this._nodes = []; this._particles = [];
        this._radarAngle = 0;
        this._mxRaw = 0; this._myRaw = 0;
        this._mxS   = 0; this._myS   = 0;
        this._globalT = 0; this._lastTs = 0;

        const mobile = _isMobile();
        this._cfg = mobile ? {
            nodes: 35, particles: 12, connR: 0,
            gridH: 8, gridV: 6, radar: false, dpr: 1.5, fps: 40
        } : {
            nodes: 55, particles: 25, connR: 110,
            gridH: 14, gridV: 12, radar: true, dpr: 1.4, fps: 60
        };
        // perf: weak devices get a lighter hero — fewer nodes/particles, sparser
        // grid, no radar sweep, 30fps. Layered on top of the mobile/desktop base.
        if (_perfLite()) {
            const c = this._cfg;
            c.nodes     = Math.round(c.nodes * 0.5);
            c.particles = Math.round(c.particles * 0.4);
            c.gridH     = Math.max(6, Math.round(c.gridH * 0.6));
            c.gridV     = Math.max(4, Math.round(c.gridV * 0.6));
            c.connR     = mobile ? 0 : 80;
            c.radar     = false;
            c.fps       = 30;
        }
        this._frameMs = 1000 / this._cfg.fps;
        this._mobile  = mobile;

        this._disabled = _prefersRM(); // reduced motion: one static frame, never loop
        this._active   = true;         // scroll visibility — driven by setActive()

        // Bind handlers to keep reference for removeEventListener
        this._onMM  = e => { this._mxRaw = e.clientX; this._myRaw = e.clientY; };
        this._onRes = () => {
            if (document.body.classList.contains('menu-open')) return;
            clearTimeout(this._rzTimer);
            this._rzTimer = setTimeout(() => this._resize(), 150);
        };
        this._onVis = () => this._sync();

        if (!mobile) document.addEventListener('mousemove', this._onMM, { passive: true });
        window.addEventListener('resize', this._onRes, { passive: true });
        document.addEventListener('visibilitychange', this._onVis);

        this._resize(); // also paints the static first frame while paused
        this._sync();
    }

    /** Scroll-visibility gate — §7b pauses the engine while its card is
        offscreen or covered by the stack. */
    setActive(on) { this._active = !!on; this._sync(); }

    _sync() {
        const want = this._active && !this._disabled && !document.hidden;
        if (want === this._running) return;
        this._running = want;
        cancelAnimationFrame(this._raf);
        if (want) { this._lastTs = 0; this._raf = requestAnimationFrame(ts => this._tick(ts)); }
    }

    _resize() {
        // Use the hero section's dimensions (not the canvas's offsetWidth which may be 0)
        const section = this._c.closest('.ab-hero') || this._c.parentElement;
        const W = section ? section.offsetWidth  : window.innerWidth;
        const H = section ? section.offsetHeight : window.innerHeight;
        if (!W || !H) { // layout not settled yet — a 0-sized buffer would stay blank forever
            clearTimeout(this._rzTimer);
            this._rzTimer = setTimeout(() => this._resize(), 120);
            return;
        }
        const dpr = Math.min(window.devicePixelRatio || 1, this._cfg.dpr);
        this._c.width  = W * dpr;
        this._c.height = H * dpr;
        this._c.style.width  = W + 'px';
        this._c.style.height = H + 'px';
        this._ctx.setTransform(1, 0, 0, 1, 0, 0);
        this._ctx.scale(dpr, dpr);
        this._W = W; this._H = H;
        // Respawn only when width actually changes — mobile URL-bar height
        // changes must not re-randomize every node (visible "jump" glitch)
        if (W !== this._spawnW) { this._spawn(); this._spawnW = W; }
        if (!this._running) this._renderFrame(this._globalT || 0);
    }

    _spawn() {
        const { nodes, particles } = this._cfg;
        const W = this._W, H = this._H;
        this._nodes = Array.from({ length: nodes }, () => ({
            x: Math.random() * W,   y: Math.random() * H,
            vx:(Math.random()-.5)*.28, vy:(Math.random()-.5)*.28,
            r:  Math.random() * 2 + .7,
            op: Math.random() * .38 + .10,
            pp: Math.random() * Math.PI * 2,
            ps: Math.random() * .0008 + .0006,
        }));
        this._particles = Array.from({ length: particles }, () => ({
            x: Math.random() * W,   y: Math.random() * H,
            vx:(Math.random()-.5)*.10, vy:(Math.random()-.5)*.10,
            r:  Math.random() * .9 + .3,
            op: Math.random() * .16 + .04,
        }));
    }

    _grid() {
        const ctx = this._ctx;
        const W = this._W, H = this._H;
        const vpX = W * .5, vpY = H * .44;
        const drift = (this._globalT * .000022) % 1;
        const nc = _nodeColor();

        ctx.save();
        for (let i = 0; i <= this._cfg.gridH; i++) {
            const raw = ((i / this._cfg.gridH) + drift) % 1;
            const tt  = Math.pow(raw, .38);
            const y   = vpY + (H - vpY) * tt;
            if (y < vpY) continue;
            const spread = tt * W * .72;
            const alpha  = tt * .13;
            ctx.strokeStyle = `rgba(${nc},${alpha})`;
            ctx.lineWidth = .7;
            ctx.beginPath();
            ctx.moveTo(vpX - spread, y); ctx.lineTo(vpX + spread, y);
            ctx.stroke();
            if (alpha > .07 && i % 3 === 0) {
                const g = ctx.createRadialGradient(vpX, y, 0, vpX, y, 5);
                g.addColorStop(0, `rgba(${nc},${alpha * 1.6})`);
                g.addColorStop(1, `rgba(${nc},0)`);
                ctx.fillStyle = g;
                ctx.beginPath(); ctx.arc(vpX, y, 5, 0, Math.PI * 2); ctx.fill();
            }
        }
        for (let i = 0; i <= this._cfg.gridV; i++) {
            const tt = i / this._cfg.gridV;
            const xB = W * .04 + tt * W * .92;
            const iC = Math.abs(tt - .5) < .15;
            ctx.strokeStyle = `rgba(${nc},${.05 + (iC ? .025 : 0)})`;
            ctx.lineWidth = .5;
            ctx.beginPath(); ctx.moveTo(vpX, vpY); ctx.lineTo(xB, H + 10); ctx.stroke();
        }
        ctx.restore();
    }

    _drawNodes() {
        const ctx = this._ctx;
        const nc  = _nodeColor();
        const pc  = _partColor();
        const mxS = this._mxS, myS = this._myS;

        // Connections
        if (this._cfg.connR > 0) {
            const r2 = this._cfg.connR ** 2;
            ctx.save(); ctx.lineWidth = .45;
            for (let i = 0; i < this._nodes.length; i++) {
                for (let j = i + 1; j < this._nodes.length; j++) {
                    const a = this._nodes[i], b = this._nodes[j];
                    const dx = b.x - a.x, dy = b.y - a.y;
                    const dSq = dx * dx + dy * dy;
                    if (dSq < r2) {
                        const pct = 1 - Math.sqrt(dSq) / this._cfg.connR;
                        ctx.strokeStyle = `rgba(${nc},${pct * .10})`;
                        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
                    }
                }
            }
            ctx.restore();
        }

        // Nodes
        this._nodes.forEach(n => {
            const pulse = Math.sin(this._globalT * n.ps + n.pp) * .5 + .5;
            const dx = n.x - mxS, dy = n.y - myS;
            const glow = this._mobile ? 0 : Math.max(0, 1 - Math.sqrt(dx*dx+dy*dy) / 180);
            const op  = Math.min(.88, n.op + glow * .5);
            const rad = n.r * (1 + pulse * .4 + glow * 1.1);
            if (glow > .08) {
                const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, rad * 5);
                g.addColorStop(0, `rgba(${nc},${glow * .18})`);
                g.addColorStop(1, `rgba(${nc},0)`);
                ctx.fillStyle = g;
                ctx.beginPath(); ctx.arc(n.x, n.y, rad * 5, 0, Math.PI * 2); ctx.fill();
            }
            ctx.fillStyle = `rgba(${nc},${op})`;
            ctx.beginPath(); ctx.arc(n.x, n.y, rad, 0, Math.PI * 2); ctx.fill();
        });

        // Particle dust
        this._particles.forEach(p => {
            ctx.globalAlpha = p.op;
            ctx.fillStyle = `rgba(${pc},1)`;
            ctx.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2); // Optimization: fillRect is 10x faster than arc pathing
        });
        ctx.globalAlpha = 1;
    }

    _radar() {
        if (!this._cfg.radar) return;
        this._radarAngle += .011;
        const ctx = this._ctx;
        const shortDesktop = this._W >= 1025 && this._H <= 850;
        const cx = this._W - 82, cy = shortDesktop ? 156 : 82, r = 48;
        const nc = _nodeColor();
        ctx.save(); ctx.translate(cx, cy);
        ctx.strokeStyle = `rgba(${nc},.22)`; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(0,0,r,0,Math.PI*2); ctx.stroke();
        ctx.strokeStyle = `rgba(${nc},.10)`;
        ctx.beginPath(); ctx.arc(0,0,r*.55,0,Math.PI*2); ctx.stroke();
        ctx.strokeStyle = `rgba(${nc},.10)`; ctx.lineWidth = .6;
        ctx.beginPath(); ctx.moveTo(-r,0); ctx.lineTo(r,0); ctx.moveTo(0,-r); ctx.lineTo(0,r); ctx.stroke();
        ctx.rotate(this._radarAngle);
        ctx.beginPath(); ctx.moveTo(0,0); ctx.arc(0,0,r,-Math.PI/5,0); ctx.closePath();
        ctx.fillStyle = `rgba(${nc},.10)`; ctx.fill();
        ctx.strokeStyle = `rgba(${nc},.65)`; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(r,0); ctx.stroke();
        ctx.restore();
    }

    _physics() {
        this._mxS = _lerp(this._mxS, this._mxRaw, .05);
        this._myS = _lerp(this._myS, this._myRaw, .05);
        const W = this._W, H = this._H;
        this._nodes.forEach(n => {
            if (!this._mobile) {
                const dx = this._mxS - n.x, dy = this._myS - n.y;
                const d = Math.sqrt(dx*dx + dy*dy);
                if (d < 220 && d > 0) { const f = .012/d; n.vx += dx*f; n.vy += dy*f; }
            }
            const spd = Math.sqrt(n.vx*n.vx + n.vy*n.vy);
            if (spd > .8) { n.vx = n.vx/spd*.8; n.vy = n.vy/spd*.8; }
            n.vx *= .984; n.vy *= .984; n.x += n.vx; n.y += n.vy;
            if (n.x < -20) n.x = W+20; else if (n.x > W+20) n.x = -20;
            if (n.y < -20) n.y = H+20; else if (n.y > H+20) n.y = -20;
        });
        this._particles.forEach(p => {
            p.x += p.vx; p.y += p.vy;
            if (p.x < -10) p.x = W+10; else if (p.x > W+10) p.x = -10;
            if (p.y < -10) p.y = H+10; else if (p.y > H+10) p.y = -10;
        });
    }

    _renderFrame(ts) {
        this._globalT = ts;
        this._ctx.clearRect(0, 0, this._W, this._H);
        this._physics();
        this._grid();
        this._drawNodes();
        if (this._cfg.radar) this._radar();
    }

    _tick(ts) {
        if (!this._running) return;
        const dt = ts - this._lastTs;
        if (dt >= this._frameMs) {
            this._lastTs = ts - (dt % this._frameMs);
            this._renderFrame(ts);
        }
        this._raf = requestAnimationFrame(ts => this._tick(ts));
    }

    destroy() {
        this._running = false;
        this._active  = false;
        cancelAnimationFrame(this._raf);
        clearTimeout(this._rzTimer);
        if (!this._mobile) document.removeEventListener('mousemove', this._onMM);
        window.removeEventListener('resize', this._onRes);
        document.removeEventListener('visibilitychange', this._onVis);
    }
}

/* ─────────────────────────────────────────────────────────────────
   ABConstellationCanvas
   Instructor star-map: background stars + Bezier connections +
   pulsing nodes + hover tooltip + radar sweep.
   Fixed: canvas sized from section parent, connections cached.
   ───────────────────────────────────────────────────────────────── */
class ABConstellationCanvas {
    constructor(canvasEl, data, cardEl) {
        this._c    = canvasEl;
        this._ctx  = canvasEl.getContext('2d');
        this._data = data;
        this._card = cardEl;
        this._raf  = null;
        this._running = false;
        this._hovered = null;
        this._t = 0;
        this._radarAngle = 0;
        this._stars = [];
        this._conns = [];          // cached connection pairs
        this._nodeAlpha = new Array(data.length).fill(0);
        this._animated = false;
        this._W = 0; this._H = 0;
        this._disabled = _prefersRM();
        this._active   = true;
        this._lastTs   = 0;
        this._dt       = 0.016;
        this._tapSelected = false;

        this._onMM  = e => this._handleMove(e);
        this._onML  = () => this._handleLeave();
        this._onTS  = e => this._handleTouch(e);
        this._onClick = e => this._handleClick(e);
        this._onRes = () => {
            if (document.body.classList.contains('menu-open')) return;
            clearTimeout(this._rzTimer);
            this._rzTimer = setTimeout(() => this._resize(), 150);
        };
        this._onVis = () => this._sync();

        canvasEl.addEventListener('mousemove',  this._onMM);
        canvasEl.addEventListener('mouseleave', this._onML);
        canvasEl.addEventListener('touchstart', this._onTS, { passive: true });
        canvasEl.addEventListener('click',      this._onClick);
        window.addEventListener('resize',       this._onRes, { passive: true });
        document.addEventListener('visibilitychange', this._onVis);

        this._resize();
        this._buildStars();
        // Star background renders immediately (even before animateIn)
        if (this._disabled) this._draw();
        else this._sync();
    }

    /** Scroll-visibility gate — see §7b in initAboutPage. */
    setActive(on) { this._active = !!on; this._sync(); }

    _sync() {
        const want = this._active && !this._disabled && !document.hidden;
        if (want === this._running) return;
        this._running = want;
        cancelAnimationFrame(this._raf);
        if (want) { this._lastTs = 0; this._raf = requestAnimationFrame(ts => this._tick(ts)); }
    }

    _resize() {
        const section = this._c.closest('.ab-masters') || this._c.parentElement;
        const W = section ? section.offsetWidth  : window.innerWidth;
        const H = section ? section.offsetHeight : window.innerHeight;
        if (!W || !H) { // layout not settled yet — retry instead of committing a blank buffer
            clearTimeout(this._rzTimer);
            this._rzTimer = setTimeout(() => this._resize(), 120);
            return;
        }
        // 1.5 dpr cap: decorative glow dots don't need retina resolution and
        // full-viewport 2x buffers are a major fill-rate cost
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        this._c.width  = W * dpr;
        this._c.height = H * dpr;
        this._c.style.width  = W + 'px';
        this._c.style.height = H + 'px';
        this._ctx.setTransform(1, 0, 0, 1, 0, 0);
        this._ctx.scale(dpr, dpr);
        this._W = W; this._H = H;
        this._cacheConns(); // re-cache after resize (coords depend on W/H)
        if (this._running === false && this._stars.length) this._draw(); // keep static frame fresh while paused
    }

    _buildStars() {
        this._stars = Array.from({ length: _perfLite() ? 44 : 80 }, () => ({  // perf: sparser constellation on weak devices
            x: Math.random(), y: Math.random(),
            r: .4 + Math.random() * 1,
            phase: Math.random() * Math.PI * 2,
        }));
    }

    _nodePos(i) {
        const d = this._data[i];
        // Nodes placed in right 55% of canvas so they don't cover the text overlay
        const xMin = _isMobile() ? 0.04 : 0.38;
        return {
            x: xMin * this._W + d.nx * (1 - xMin) * this._W,
            y: d.ny * this._H,
        };
    }

    _cacheConns() {
        // Clean, structured constellation geometry matching original design (Image 1)
        this._conns = [
            [3, 0], // Alexandre (0.56, 0.22) -> William (0.72, 0.28)
            [0, 6], // William (0.72, 0.28) -> TBD2 (0.76, 0.42)
            [6, 4], // TBD2 (0.76, 0.42) -> Seigris (0.88, 0.45)
            [6, 1], // TBD2 (0.76, 0.42) -> Arnav (0.62, 0.55)
            [1, 7], // Arnav (0.62, 0.55) -> TBD3 (0.58, 0.68)
            [7, 5], // TBD3 (0.58, 0.68) -> TBD1 (0.68, 0.78)
            [5, 2], // TBD1 (0.68, 0.78) -> Maahi (0.80, 0.65)
            [2, 6]  // Maahi (0.80, 0.65) -> TBD2 (0.76, 0.42)
        ];
    }

    _handleMove(e) {
        const rect = this._c.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        this._checkHover(mx, my);
        if (this._hovered !== null) this._positionCard(e.clientX, e.clientY);
    }

    _handleLeave() {
        this._hovered = null;
        if (this._card) this._card.classList.remove('is-visible');
    }

    _handleTouch(e) {
        const t = e.touches[0];
        const rect = this._c.getBoundingClientRect();
        const prev = this._hovered;
        this._checkHover(t.clientX - rect.left, t.clientY - rect.top);
        // First tap selects a star (shows the info card) — flag it so the
        // synthesized click that follows doesn't instantly navigate away.
        this._tapSelected = this._hovered !== null && this._hovered !== prev;
        // Card stays at fixed bottom on mobile (CSS handles position)
    }

    _handleClick() {
        if (this._hovered === null) return;
        if (this._tapSelected) { this._tapSelected = false; return; } // tap #1 = select only
        const n = this._data[this._hovered];
        const targetUrl = n && n.key ? `instructors.html?member=${n.key}` : 'instructors.html';
        // Barba keeps the SPA transition; hard navigation only as fallback
        if (window.barba && typeof window.barba.go === 'function') window.barba.go(targetUrl);
        else window.location.href = targetUrl;
    }

    _checkHover(mx, my) {
        const count = _isMobile() ? Math.min(6, this._data.length) : this._data.length;
        let hit = null;
        for (let i = 0; i < count; i++) {
            const p = this._nodePos(i);
            const d = Math.sqrt((mx-p.x)**2 + (my-p.y)**2);
            if (d < 26) { hit = i; break; }
        }
        this._hovered = hit;
        if (this._disabled) this._draw(); // reduced motion: repaint the static frame for hover state
        if (this._card) {
            if (hit !== null) {
                const n = this._data[hit];
                const photoEl = this._card.querySelector('.ab-masters__card-photo');
                if (photoEl) {
                    if (n.photo) {
                        photoEl.src = n.photo;
                        photoEl.alt = n.name;
                        photoEl.style.display = 'block';
                    } else {
                        photoEl.style.display = 'none';
                    }
                }
                const flagEl = this._card.querySelector('.ab-masters__card-flag');
                if (flagEl) flagEl.textContent = n.flag || '';
                const nameEl = this._card.querySelector('.ab-masters__card-name');
                if (nameEl) nameEl.textContent = n.name;
                const roleEl = this._card.querySelector('.ab-masters__card-role');
                if (roleEl) roleEl.textContent = n.role;
                const linkEl = this._card.querySelector('.ab-masters__card-link');
                if (linkEl) {
                    linkEl.href = n.key ? `instructors.html?member=${n.key}` : 'instructors.html';
                    linkEl.textContent = n.key ? 'View Profile Dossier →' : 'View Faculty List →';
                }
                const ul = this._card.querySelector('.ab-masters__card-games');
                if (ul) ul.innerHTML = n.games.map(g => `<li>${g}</li>`).join('');
                this._card.classList.add('is-visible');
            } else {
                this._card.classList.remove('is-visible');
            }
        }
    }

    _positionCard(cx, cy) {
        if (!this._card || _isMobile()) return;
        const cW = 240, cH = 200;
        let left = cx + 22, top = cy - 70;
        if (left + cW > window.innerWidth - 10) left = cx - cW - 22;
        if (top < 10) top = 10;
        if (top + cH > window.innerHeight - 10) top = window.innerHeight - cH - 10;
        this._card.style.left = left + 'px';
        this._card.style.top  = top + 'px';
    }

    animateIn() {
        if (this._animated) return;
        if (_prefersRM()) {
            this._nodeAlpha.fill(1);
            this._animated = true;
            this._draw(); // loop is off under reduced motion — paint the final state once
            return;
        }
        this._animated = true;
        this._data.forEach((_, i) => {
            const delay = i * 80;
            setTimeout(() => {
                const start = performance.now();
                const fade = (now) => {
                    this._nodeAlpha[i] = Math.min(1, (now - start) / 700);
                    if (this._nodeAlpha[i] < 1) requestAnimationFrame(fade);
                };
                requestAnimationFrame(fade);
            }, delay);
        });
    }

    _tick(ts) {
        if (!this._running) return;
        // Delta time: identical animation speed on 60Hz and 120Hz+ displays
        this._dt = this._lastTs ? Math.min((ts - this._lastTs) / 1000, 0.05) : 0.016;
        this._lastTs = ts;
        this._t += this._dt;
        this._draw();
        this._raf = requestAnimationFrame(ts => this._tick(ts));
    }

    _draw() {
        const ctx = this._ctx;
        const W = this._W, H = this._H;
        const nc = _nodeColor();
        const gm = _isGM();

        // Trail clear
        ctx.fillStyle = `rgba(${_bgVoidRgb()},0.2)`;
        ctx.fillRect(0, 0, W, H);

        // Background stars
        for (const s of this._stars) {
            const a = 0.25 + 0.2 * Math.sin(this._t * 0.7 + s.phase);
            ctx.globalAlpha = a;
            ctx.fillStyle = gm ? '#fff' : 'rgba(0,0,0,0.5)';
            ctx.fillRect(s.x * W - s.r, s.y * H - s.r, s.r * 2, s.r * 2); // Optimization: fillRect is 10x faster than arc pathing
        }
        ctx.globalAlpha = 1;

        if (!this._animated) return;

        const count = _isMobile() ? Math.min(6, this._data.length) : this._data.length;

        // Radar sweep (desktop only)
        if (!_isMobile()) {
            this._radarAngle += 0.36 * this._dt;
            const rx = W * .72, ry = H * .5, rR = Math.max(W, H) * .7;
            ctx.save();
            ctx.globalAlpha = 0.05;
            ctx.fillStyle = `rgba(${nc},1)`;
            ctx.beginPath();
            ctx.moveTo(rx, ry);
            ctx.arc(rx, ry, rR, this._radarAngle - Math.PI / 7, this._radarAngle);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        }

        // Connection lines
        for (const [ai, bi] of this._conns) {
            if (ai >= count || bi >= count) continue;
            const pa = this._nodePos(ai);
            const pb = this._nodePos(bi);
            const isHov = (this._hovered === ai || this._hovered === bi);
            const alpha = isHov ? 0.45 : 0.1;
            const blendA = Math.min(this._nodeAlpha[ai], this._nodeAlpha[bi]);

            ctx.globalAlpha = alpha * blendA;
            ctx.strokeStyle = `rgba(${nc},1)`;
            ctx.lineWidth = isHov ? 1 : 0.5;

            // Bezier arc
            const cpx = (pa.x + pb.x) / 2 + (pa.y - pb.y) * 0.12;
            const cpy = (pa.y + pb.y) / 2 + (pb.x - pa.x) * 0.12;
            ctx.beginPath();
            ctx.moveTo(pa.x, pa.y);
            ctx.quadraticCurveTo(cpx, cpy, pb.x, pb.y);
            ctx.stroke();

            // Travelling dot on hovered connection
            if (isHov && blendA > 0.5) {
                const p = ((this._t * 0.28) % 1);
                const tx = (1-p)*(1-p)*pa.x + 2*(1-p)*p*cpx + p*p*pb.x;
                const ty = (1-p)*(1-p)*pa.y + 2*(1-p)*p*cpy + p*p*pb.y;
                ctx.globalAlpha = 0.9;
                ctx.fillStyle = `rgba(${nc},1)`;
                ctx.beginPath(); ctx.arc(tx, ty, 2.5, 0, Math.PI * 2); ctx.fill();
            }
        }

        // Nodes
        for (let i = 0; i < count; i++) {
            const p = this._nodePos(i);
            const a = this._nodeAlpha[i];
            if (a <= 0.01) continue;
            const isHov = this._hovered === i;
            const baseR = 8;
            const curR  = isHov ? 14 : baseR + Math.sin(this._t * 1.4 + i * 0.9) * 1.2;

            // Outer pulse ring
            const ringR = curR + 5 + Math.sin(this._t * 1.8 + i) * 3;
            ctx.globalAlpha = 0.18 * a;
            ctx.strokeStyle = `rgba(${nc},1)`;
            ctx.lineWidth = 0.8;
            ctx.beginPath(); ctx.arc(p.x, p.y, ringR, 0, Math.PI * 2); ctx.stroke();

            // Glow on hover
            if (isHov) {
                ctx.globalAlpha = 0.3 * a;
                const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 40);
                g.addColorStop(0, `rgba(${nc},0.5)`);
                g.addColorStop(1, `rgba(${nc},0)`);
                ctx.fillStyle = g;
                ctx.beginPath(); ctx.arc(p.x, p.y, 40, 0, Math.PI * 2); ctx.fill();
            }

            // Node core
            ctx.globalAlpha = a;
            ctx.shadowColor = `rgba(${nc},1)`;
            ctx.shadowBlur  = isHov ? 20 : 0;
            ctx.fillStyle   = `rgba(${nc},1)`;
            ctx.beginPath(); ctx.arc(p.x, p.y, curR, 0, Math.PI * 2); ctx.fill();
            ctx.shadowBlur  = 0;

            // Name label beside hovered node
            if (isHov) {
                const name = this._data[i].name;
                const lx = p.x + curR + 12, ly = p.y + 4;
                ctx.globalAlpha = 0.5;
                ctx.strokeStyle = `rgba(${nc},1)`;
                ctx.lineWidth = 0.6;
                ctx.beginPath(); ctx.moveTo(p.x + curR, p.y); ctx.lineTo(lx - 4, ly - 4); ctx.stroke();
                ctx.globalAlpha = 1;
                ctx.fillStyle = gm ? '#00FFCC' : '#000000';
                ctx.font = `700 12px "Rajdhani", sans-serif`;
                ctx.textAlign = 'left';
                ctx.fillText(name, lx, ly);
            }
        }
        ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    }

    destroy() {
        this._running = false;
        this._active  = false;
        cancelAnimationFrame(this._raf);
        clearTimeout(this._rzTimer);
        this._c.removeEventListener('mousemove',  this._onMM);
        this._c.removeEventListener('mouseleave', this._onML);
        this._c.removeEventListener('touchstart', this._onTS);
        this._c.removeEventListener('click',      this._onClick);
        window.removeEventListener('resize',      this._onRes);
        document.removeEventListener('visibilitychange', this._onVis);
    }
}

/* ─────────────────────────────────────────────────────────────────
   ABWarpCanvas
   Warp-speed star streaks. Mouse direction bias. animateIn() ramps
   up speed. Game mode: cyan streaks + 10% magenta.
   ───────────────────────────────────────────────────────────────── */
class ABWarpCanvas {
    constructor(canvasEl) {
        this._c   = canvasEl;
        this._ctx = canvasEl.getContext('2d');
        this._raf = null;
        this._running = false;
        this._stars = [];
        this._speed = 0.001;
        this._mx = 0.5; this._my = 0.5;
        this._W = 0; this._H = 0;
        this._disabled = _prefersRM();
        this._active   = true;
        this._lastTs   = 0;
        this._dtMul    = 1;

        this._onMM  = e => { this._mx = e.clientX / window.innerWidth; this._my = e.clientY / window.innerHeight; };
        this._onRes = () => {
            if (document.body.classList.contains('menu-open')) return;
            clearTimeout(this._rzTimer);
            this._rzTimer = setTimeout(() => this._resize(), 150);
        };
        this._onVis = () => this._sync();

        window.addEventListener('mousemove', this._onMM, { passive: true });
        window.addEventListener('resize',    this._onRes, { passive: true });
        document.addEventListener('visibilitychange', this._onVis);

        this._resize();
        if (this._disabled) { this._speed = 0.007; this._draw(); }
        else this._sync();
    }

    /** Scroll-visibility gate — see §7b in initAboutPage. */
    setActive(on) { this._active = !!on; this._sync(); }

    _sync() {
        const want = this._active && !this._disabled && !document.hidden;
        if (want === this._running) return;
        this._running = want;
        cancelAnimationFrame(this._raf);
        if (want) { this._lastTs = 0; this._raf = requestAnimationFrame(ts => this._tick(ts)); }
    }

    _resize() {
        const section = this._c.closest('.ab-gateway') || this._c.parentElement;
        const W = section ? section.offsetWidth  : window.innerWidth;
        const H = section ? section.offsetHeight : window.innerHeight;
        if (!W || !H) { // layout not settled yet — retry instead of committing a blank buffer
            clearTimeout(this._rzTimer);
            this._rzTimer = setTimeout(() => this._resize(), 120);
            return;
        }
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        this._c.width  = W * dpr;
        this._c.height = H * dpr;
        this._c.style.width  = W + 'px';
        this._c.style.height = H + 'px';
        this._ctx.setTransform(1, 0, 0, 1, 0, 0);
        this._ctx.scale(dpr, dpr);
        this._W = W; this._H = H;
        // Rebuild only on width change — height-only changes (mobile URL bar)
        // must not re-randomize the field (visible "pop")
        if (W !== this._buildW) { this._buildStars(); this._buildW = W; }
        if (!this._running) this._draw();
    }

    _buildStars() {
        const count = _perfLite() ? (_isMobile() ? 44 : 130) : (_isMobile() ? 80 : 300); // perf: fewer warp streaks on weak devices
        this._stars = Array.from({ length: count }, () => ({
            x: Math.random(), y: Math.random(), z: Math.random(), pz: Math.random(),
            mag: Math.random() < 0.1, // stable per-star accent — per-frame rolls strobed
        }));
    }

    animateIn() {
        if (_prefersRM()) { this._speed = 0.007; return; }
        const start = performance.now();
        const ramp = (now) => {
            const t = Math.min((now - start) / 2200, 1);
            this._speed = 0.001 + 0.007 * t;
            if (t < 1) requestAnimationFrame(ramp);
        };
        requestAnimationFrame(ramp);
    }

    _tick(ts) {
        if (!this._running) return;
        // Delta time: identical warp speed on 60Hz and 120Hz+ displays
        const dt = this._lastTs ? Math.min(ts - this._lastTs, 50) : 16.7;
        this._lastTs = ts;
        this._dtMul = dt / 16.7;
        this._draw();
        this._raf = requestAnimationFrame(ts => this._tick(ts));
    }

    _draw() {
        const ctx = this._ctx;
        const W = this._W, H = this._H;
        const gm = _isGM();
        const nc = _nodeColor();
        const k  = this._dtMul || 1;

        ctx.fillStyle = gm ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.22)';
        ctx.fillRect(0, 0, W, H);

        const bx = (this._mx - 0.5) * 0.003 * k;
        const by = (this._my - 0.5) * 0.002 * k;

        for (const s of this._stars) {
            s.pz = s.z;
            s.z -= this._speed * k;
            s.x += bx; s.y += by;
            if (s.z <= 0.01) { s.z = s.pz = 1; s.x = Math.random(); s.y = Math.random(); }

            const sx = (s.x - .5) / s.z * W + W / 2;
            const sy = (s.y - .5) / s.z * H + H / 2;
            const px = (s.x - .5) / s.pz * W + W / 2;
            const py = (s.y - .5) / s.pz * H + H / 2;

            const alpha = Math.min(1, (1 - s.z) * 2);
            ctx.globalAlpha = alpha;

            if (s.z < 0.35) {
                ctx.strokeStyle = gm ? `rgba(0,255,204,${alpha})` : `rgba(67,97,238,${alpha})`;
                ctx.lineWidth = (1 - s.z) * 1.6;
                ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(sx, sy); ctx.stroke();
                // 10% magenta streaks for depth
                if (s.mag) {
                    ctx.strokeStyle = gm ? `rgba(255,0,255,${alpha*0.2})` : `rgba(114,9,183,${alpha*0.25})`;
                    ctx.beginPath(); ctx.moveTo(px+1, py); ctx.lineTo(sx+1, sy); ctx.stroke();
                }
            } else {
                ctx.fillStyle = gm ? `rgba(0,255,204,${alpha})` : `rgba(67,97,238,${alpha})`;
                const r = (1 - s.z) * 1.2;
                ctx.fillRect(sx - r, sy - r, r * 2, r * 2); // Optimization: fillRect is 10x faster than arc pathing
            }
        }
        ctx.globalAlpha = 1;
    }

    destroy() {
        this._running = false;
        this._active  = false;
        cancelAnimationFrame(this._raf);
        clearTimeout(this._rzTimer);
        window.removeEventListener('mousemove', this._onMM);
        window.removeEventListener('resize',    this._onRes);
        document.removeEventListener('visibilitychange', this._onVis);
    }
}

/* ─────────────────────────────────────────────────────────────────
   ABMetricsCanvas
   Light CRT noise background for the metrics section.
   ───────────────────────────────────────────────────────────────── */
class ABMetricsCanvas {
    constructor(canvasEl) {
        this._c   = canvasEl;
        this._ctx = canvasEl.getContext('2d');
        this._raf = null;
        this._running  = false;
        this._active   = true;
        this._disabled = _prefersRM();
        this._lastDraw = 0;
        this._tiny = document.createElement('canvas');
        this._tiny.width = this._tiny.height = 48;
        this._tc = this._tiny.getContext('2d');
        this._imageData = this._tc.createImageData(48, 48); // Pre-allocate buffer to avoid GC thrashing inside the loop

        this._onRes = () => {
            if (document.body.classList.contains('menu-open')) return;
            clearTimeout(this._rzTimer);
            this._rzTimer = setTimeout(() => { this._resize(); if (!this._running) this._draw(); }, 150);
        };
        this._onVis = () => this._sync();
        window.addEventListener('resize', this._onRes, { passive: true });
        document.addEventListener('visibilitychange', this._onVis);
        this._resize();
        if (this._disabled) this._draw(); // static grain texture
        else this._sync();
    }

    /** Scroll-visibility gate — see §7b in initAboutPage. */
    setActive(on) { this._active = !!on; this._sync(); }

    _sync() {
        const want = this._active && !this._disabled && !document.hidden;
        if (want === this._running) return;
        this._running = want;
        cancelAnimationFrame(this._raf);
        if (want) this._raf = requestAnimationFrame(ts => this._tick(ts));
    }

    _resize() {
        const section = this._c.closest('.ab-metrics') || this._c.parentElement;
        const W = section ? section.offsetWidth  : 800;
        const H = section ? section.offsetHeight : 600;
        if (!W || !H) { // layout not settled yet — retry instead of committing a blank buffer
            clearTimeout(this._rzTimer);
            this._rzTimer = setTimeout(() => { this._resize(); if (!this._running) this._draw(); }, 120);
            return;
        }
        // dpr 1: the noise is a 48px tile upscaled with smoothing off —
        // backing-store resolution is invisible, fill cost isn't
        const dpr = 1;
        this._c.width  = W * dpr;
        this._c.height = H * dpr;
        this._c.style.width  = W + 'px';
        this._c.style.height = H + 'px';
        this._ctx.setTransform(1,0,0,1,0,0);
        this._ctx.scale(dpr, dpr);
        this._W = W; this._H = H;
    }

    _tick(ts) {
        if (!this._running) return;
        this._raf = requestAnimationFrame(ts => this._tick(ts));
        // ~12fps: CRT noise reads better when it flickers slowly, and the
        // full-viewport upscale at 60fps+ was a constant GPU drain
        if (ts - this._lastDraw < 80) return;
        this._lastDraw = ts;
        this._draw();
    }

    _draw() {
        const tc = this._tc, sz = 48;
        const id = this._imageData;
        const d = id.data;
        const gm = _isGM();
        for (let i = 0; i < d.length; i += 4) {
            const v = Math.random() * 255 | 0;
            d[i] = v; d[i+1] = v; d[i+2] = v;
            d[i+3] = Math.random() * 160 | 0;
            if (gm && Math.random() < 0.004) { d[i]=0; d[i+1]=255; d[i+2]=200; d[i+3]=255; }
        }
        tc.putImageData(id, 0, 0);
        const ctx = this._ctx;
        ctx.clearRect(0, 0, this._W, this._H);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(this._tiny, 0, 0, this._W, this._H);
    }

    destroy() {
        this._running = false;
        this._active  = false;
        cancelAnimationFrame(this._raf);
        clearTimeout(this._rzTimer);
        window.removeEventListener('resize', this._onRes);
        document.removeEventListener('visibilitychange', this._onVis);
    }
}

/* ─────────────────────────────────────────────────────────────────
   ABSignalCanvas — animated signal-wave + particle grid
   Used as the testimonials section background.
   ───────────────────────────────────────────────────────────────── */
class ABSignalCanvas {
    constructor(canvasEl) {
        this._c = canvasEl;
        this._ctx = canvasEl.getContext('2d');
        this._running = false;
        this._started = false;
        this._active   = true;
        this._disabled = _prefersRM();
        this._lastTs   = 0;
        this._dtMul    = 1;
        this._raf = null;
        this._particles = [];
        this._signals = [];
        this._nodes = [];
        this._t = 0;
    }

    start() {
        if (this._started) return;
        this._started = true;
        this._resize();
        this._build();
        this._buildW = this._W;
        this._onRes = () => {
            clearTimeout(this._rzTimer);
            this._rzTimer = setTimeout(() => {
                const prevH = this._H;
                this._resize();
                if (this._W !== this._buildW) {
                    this._build(); this._buildW = this._W;
                } else if (this._H !== prevH && prevH > 0) {
                    // Height-only change (mobile URL bar): reflow in place
                    // instead of re-randomizing everything
                    const r = this._H / prevH;
                    this._signals.forEach(s => { s.y *= r; });
                    this._particles.forEach(p => { p.y = Math.min(p.y * r, this._H); });
                    this._nodes.forEach(n => { n.y = Math.min(n.y * r, this._H); });
                }
                if (!this._running) this._draw();
            }, 150);
        };
        this._onVis = () => this._sync();
        window.addEventListener('resize', this._onRes, { passive: true });
        document.addEventListener('visibilitychange', this._onVis);
        if (this._disabled) this._draw(); // static frame under reduced motion
        else this._sync();
    }

    /** Scroll-visibility gate — see §7b in initAboutPage. */
    setActive(on) { this._active = !!on; this._sync(); }

    _sync() {
        const want = this._started && this._active && !this._disabled && !document.hidden;
        if (want === this._running) return;
        this._running = want;
        if (this._raf) cancelAnimationFrame(this._raf);
        if (want) { this._lastTs = 0; this._raf = requestAnimationFrame(ts => this._loop(ts)); }
    }

    _resize() {
        const sec = this._c.parentElement;
        const W = sec.offsetWidth, H = sec.offsetHeight;
        if (!W || !H) { // layout not settled yet — retry instead of committing a blank buffer
            clearTimeout(this._rzTimer);
            this._rzTimer = setTimeout(() => { this._resize(); if (this._started && this._W) this._build(); }, 120);
            return;
        }
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        this._c.width  = W * dpr;
        this._c.height = H * dpr;
        this._c.style.width  = W + 'px';
        this._c.style.height = H + 'px';
        this._W = W; this._H = H;
        this._ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    _build() {
        const W = this._W, H = this._H;
        this._particles = Array.from({ length: _perfLite() ? (_isMobile() ? 12 : 22) : (_isMobile() ? 20 : 40) }, () => ({  // perf: fewer signal particles on weak devices
            x: Math.random() * W,
            y: Math.random() * H,
            vx: (Math.random() - 0.5) * 0.25,
            vy: (Math.random() - 0.5) * 0.25,
            r:  Math.random() * 1.2 + 0.4,
            ph: Math.random() * Math.PI * 2,
        }));
        this._signals = Array.from({ length: 3 }, (_, i) => ({
            y:    H * (0.22 + i * 0.28),
            ph:   Math.random() * Math.PI * 2,
            amp:  6 + Math.random() * 10,
            freq: 0.007 + Math.random() * 0.004,
            spd:  0.012 + Math.random() * 0.008,
        }));
        this._nodes = Array.from({ length: _perfLite() ? 4 : (_isMobile() ? 5 : 8) }, () => ({  // perf: fewer signal nodes on weak devices
            x: Math.random() * W, y: Math.random() * H,
            ph: Math.random() * Math.PI * 2,
        }));
    }

    _loop(ts) {
        if (!this._running) return;
        // Delta time: identical speed on 60Hz and 120Hz+ displays
        const dt = this._lastTs ? Math.min((ts - this._lastTs) / 1000, 0.05) : 1 / 60;
        this._lastTs = ts;
        this._dtMul = dt * 60;
        this._draw();
        this._raf = requestAnimationFrame(ts => this._loop(ts));
    }

    _draw() {
        const { _ctx: ctx, _W: W, _H: H } = this;
        const gm = _isGM();
        const ac = gm ? '0,255,204' : '67,97,238';
        const ac2 = gm ? '255,0,255' : '114,9,183';
        const k = this._dtMul || 1;
        this._t += 0.4 * k;
        const t = this._t;

        ctx.clearRect(0, 0, W, H);

        /* Background */
        ctx.fillStyle = gm ? 'rgba(4,6,18,0.92)' : 'rgba(254,254,254,0.92)';
        ctx.fillRect(0, 0, W, H);

        /* Dot grid */
        if (!_isMobile()) {
            ctx.fillStyle = `rgba(${ac},0.045)`;
            const g = 55;
            for (let gx = g / 2; gx < W; gx += g) {
                for (let gy = g / 2; gy < H; gy += g) {
                    ctx.fillRect(gx, gy, 1, 1);
                }
            }
        }

        /* Signal wave lines */
        this._signals.forEach(s => {
            ctx.beginPath();
            for (let x = 0; x <= W; x += 3) {
                const y = s.y + Math.sin(x * s.freq + t * s.spd + s.ph) * s.amp;
                x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
            }
            ctx.strokeStyle = `rgba(${ac},0.14)`;
            ctx.lineWidth = 1;
            ctx.stroke();
        });

        /* Nodes with connection lines */
        const nodes = this._nodes;
        nodes.forEach((n, i) => {
            n.ph += 0.008 * k;
            const pulse = 0.35 + Math.sin(n.ph) * 0.2;
            /* Connect to closest 2 other nodes */
            nodes.forEach((m, j) => {
                if (j <= i) return;
                const dx = m.x - n.x, dy = m.y - n.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < 200) {
                    const a = (1 - dist / 200) * 0.12;
                    ctx.beginPath();
                    ctx.moveTo(n.x, n.y);
                    ctx.lineTo(m.x, m.y);
                    ctx.strokeStyle = `rgba(${ac},${a})`;
                    ctx.lineWidth = 0.8;
                    ctx.stroke();
                }
            });
            /* Node dot */
            ctx.fillStyle = `rgba(${ac},${pulse})`;
            ctx.fillRect(n.x - 2, n.y - 2, 4, 4); // Optimization: fillRect is 10x faster than arc pathing
        });

        /* Drifting particles */
        this._particles.forEach(p => {
            p.x += p.vx * k; p.y += p.vy * k;
            if (p.x < 0) p.x = W; if (p.x > W) p.x = 0;
            if (p.y < 0) p.y = H; if (p.y > H) p.y = 0;
            p.ph += 0.015 * k;
            const a = 0.15 + Math.abs(Math.sin(p.ph)) * 0.3;
            ctx.fillStyle = `rgba(${ac2},${a})`;
            ctx.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2); // Optimization: fillRect is 10x faster than arc pathing
        });

        /* Horizontal scan sweep */
        const sweepY = ((t * 0.8) % H);
        const sweepGrad = ctx.createLinearGradient(0, sweepY - 60, 0, sweepY + 60);
        sweepGrad.addColorStop(0, `rgba(${ac},0)`);
        sweepGrad.addColorStop(0.5, `rgba(${ac},0.04)`);
        sweepGrad.addColorStop(1, `rgba(${ac},0)`);
        ctx.fillStyle = sweepGrad;
        ctx.fillRect(0, sweepY - 60, W, 120);
    }

    destroy() {
        this._running = false;
        this._active  = false;
        if (this._raf) cancelAnimationFrame(this._raf);
        clearTimeout(this._rzTimer);
        if (this._onRes) window.removeEventListener('resize', this._onRes);
        if (this._onVis) document.removeEventListener('visibilitychange', this._onVis);
    }
}

/* ─────────────────────────────────────────────────────────────────
   _initDepthDissolve — "Depth-Stack" section handoff
   Each section is already `position:sticky; top:0` in CSS.
   As the NEXT section rises from below:
     OUTGOING card slowly zooms out and blurs — scale + blur +
       a MILD brightness dim. Its content stays fully visible
       inside the frosted card (client feedback 2026-06-12: the old
       content fade-out + dark waterline sweep made the receding
       section read as a black void instead of a receding card).
     INCOMING card arrives slightly small + rounded over the
       receding one (deck-of-cards feel) and settles flush as it
       locks to the top.
   Content is NEVER animated here — leaf elements belong to the
   _flowDissolve reveals; two scrubbed writers on one element
   flicker (see CLAUDE.md §4.12).
   Transforms go on .ab-stack-card ONLY — never the sticky wrap
   (CLAUDE.md §4.11). Scrub-driven, so it reverses natively in
   both scroll directions.
   ───────────────────────────────────────────────────────────────── */
function _initDepthDissolve(container, gsap, ScrollTrigger) {
    if (!gsap || !ScrollTrigger) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Skip on mobile — sticky stack is disabled, sections flow naturally
    if (window.innerWidth <= 768) return;

    const wraps = Array.from(container.querySelectorAll('.ab-stack-wrap'));
    if (wraps.length < 2) return;

    wraps.forEach((wrap, i) => {
        const card = wrap.querySelector('.ab-stack-card');
        const nextWrap = wraps[i + 1];
        if (!card || !nextWrap) return; // last card — nothing to dissolve into
        const nextCard = nextWrap.querySelector('.ab-stack-card');

        const tl = gsap.timeline({
            scrollTrigger: {
                trigger: nextWrap,
                start: 'top bottom',
                end:   'top top',
                scrub: 0.9,
                invalidateOnRefresh: true,
            },
        });

        // 1) Outgoing card slowly zooms out behind frosted glass — content
        //    stays visible (no fade-to-black). Mild brightness only; the
        //    rounded corners are clipped by the card's overflow:hidden.
        //    Opacity stays 1 — a translucent card leaked the raw void
        //    behind the stack and read as black.
        //    MUST be fromTo with the identity filter spelled out: tweening
        //    filter from computed 'none' makes GSAP zero-fill the start
        //    values, i.e. brightness(0) — the card snapped to pure black
        //    at the start of every handoff (the original "goes black" bug).
        tl.fromTo(card,
            { scale: 1, borderRadius: 0, filter: 'blur(0px) brightness(1)' },
            {
                scale: 0.93,
                borderRadius: 26,
                filter: 'blur(5px) brightness(0.85)',
                transformOrigin: 'center 30%',
                ease: 'power1.inOut',
                duration: 1,
                immediateRender: false,
            }, 0);

        // 2) Incoming card arrives slightly small + rounded over the receding
        //    one, then settles flush as it locks to the top of the viewport
        if (nextCard) {
            tl.fromTo(nextCard,
                { scale: 0.965, borderRadius: 24 },
                { scale: 1, borderRadius: 0, ease: 'power2.out', duration: 1 },
                0
            );
        }
    });
}

/* ─────────────────────────────────────────────────────────────────
   initAboutPage — master entry point
   ───────────────────────────────────────────────────────────────── */
window.initAboutPage = function initAboutPage(container) {
    if (!container || !container.querySelector('.ab-hero')) return;
    if (container._abInited) return;
    container._abInited = true;

    if (!window.__cleanupRegistry) window.__cleanupRegistry = [];

    const engines = [];
    const reg = e => { engines.push(e); return e; };
    const engineBindings = []; // [canvasEl, engine] — wired to scroll visibility in §7b
    const gsap = window.gsap;
    const ScrollTrigger = window.ScrollTrigger;
    const reduced = _prefersRM();

    /* ── 0. REDUCED MOTION: force CSS-hidden elements visible ── */
    // The entrance timeline and flow reveals are skipped entirely under
    // prefers-reduced-motion, but these elements start hidden in the CSS
    // (opacity:0 / translateY(100%)). Without this block, reduced-motion
    // visitors got a blank hero. (timeScale(100) can't help — it only
    // accelerates tweens that exist.)
    if (reduced && gsap) {
        const hiddenByCss = container.querySelectorAll(
            '.ab-corner, .ab-skill-chip, .ab-hud-tl, .ab-hud-tr, .ab-hud-bl, .ab-hud-br, .ab-hero__sub'
        );
        if (hiddenByCss.length) gsap.set(hiddenByCss, { autoAlpha: 1 });
        const titleInners = container.querySelectorAll('.ab-hero__title-inner');
        if (titleInners.length) gsap.set(titleInners, { y: 0 });
    }

    /* ── 1. HERO CANVAS ──────────────────────────────────────── */
    const heroCanvasEl = container.querySelector('#ab-hero-canvas');
    if (heroCanvasEl) engineBindings.push([heroCanvasEl, reg(new ABHeroCanvas(heroCanvasEl))]);

    /* ── 1b. HERO — HUD bar fill animation (after 0.5s) ─────── */
    container.querySelectorAll('.ab-hud-bar-fill').forEach(fill => {
        const pct = parseFloat(fill.dataset.fill || '100');
        setTimeout(() => { fill.style.transform = 'scaleX(' + (pct / 100) + ')'; }, 600);
    });

    /* ── 1c. HERO — entrance sequence ───────────────────────── */
    if (!reduced) {
        const corners  = container.querySelectorAll('.ab-hero .ab-corner');
        const chips    = container.querySelectorAll('.ab-skill-chip');
        const hudPanels= container.querySelectorAll('.ab-hud-tl,.ab-hud-tr,.ab-hud-bl,.ab-hud-br');
        const tag      = container.querySelector('.ab-hero .ab-tag');
        const titleInners = container.querySelectorAll('.ab-hero__title-inner');
        const sub      = container.querySelector('.ab-hero__sub');
        const cta      = container.querySelector('.ab-hero__cta');
        const hint     = container.querySelector('.ab-hero .page-hero-scroll-hint');

        const tl = gsap.timeline({ delay: 0.12 });

        if (corners.length)  tl.to(corners,   { autoAlpha: 1, stagger: 0.06, duration: 0.4, ease: 'power2.out' }, 0);
        if (hudPanels.length)tl.to(hudPanels,  { autoAlpha: 1, stagger: 0.08, duration: 0.5, ease: 'power2.out' }, 0.1);
        if (chips.length)    tl.to(chips,      { autoAlpha: 1, stagger: 0.07, duration: 0.4, ease: 'power2.out' }, 0.25);
        if (tag)             tl.fromTo(tag,    { autoAlpha:0, y:14 }, { autoAlpha:1, y:0, duration:0.5, ease:'power2.out' }, 0.3);

        // Title clip-path slide-up
        if (titleInners.length) {
            tl.fromTo(titleInners,
                { y: '105%' },
                { y: '0%', stagger: 0.1, duration: 0.75, ease: 'power3.out' },
                0.42);
        }
        if (sub)  tl.fromTo(sub,  { autoAlpha:0, y:18 }, { autoAlpha:1, y:0, duration:0.55, ease:'power2.out' }, 0.78);
        if (cta)  tl.fromTo(cta,  { autoAlpha:0, y:14 }, { autoAlpha:1, y:0, duration:0.5,  ease:'power2.out' }, 0.95);
        if (hint) tl.fromTo(hint, { autoAlpha:0 },        { autoAlpha:1, duration:0.5 }, 1.15);
    }

    /* ── 1d. HERO CONTENT EXIT ──────────────────────────────────
       Handled by the depth-dissolve cascade (§7): .ab-hero__content and
       .page-hero-scroll-hint drift out with the receding card. The old
       dedicated scrub here was a SECOND writer on the same elements over
       the same scroll range — the two fought every frame (flicker). */

    /* ══════════════════════════════════════════════════════════════
       2–6. FLOW DISSOLVE — pure opacity, scroll-scrubbed reveals
       ─────────────────────────────────────────────────────────────
       No x / y / scale / rotation. Elements dissolve in as their
       section flows into view, driven by scroll position (scrub).
       A gentle stagger across sibling elements creates the ripple
       of water flowing through each section. Reversible by default
       — scrubbing back re-hides elements as the section recedes.
       ══════════════════════════════════════════════════════════════ */

    /**
     * Dissolve a group of elements in, linked to scroll progress.
     * Pure opacity — no positional transforms.
     */
    function _flowDissolve(sec, els, ScrollTrigger, opts) {
        if (!sec || !els || !els.length) return;
        opts = opts || {};
        gsap.set(els, { autoAlpha: 0 });

        const isMob = _isMobile();

        if (isMob) {
            // Mobile: toggleActions reveal — scrub doesn't reliably fire on
            // mobile after Barba transitions due to stale scroll measurements.
            // Resets while offscreen so the journey replays scrolling back up.
            gsap.fromTo(els,
                { autoAlpha: 0 },
                {
                    autoAlpha: 1,
                    stagger:   opts.stagger  || 0.07,
                    duration:  opts.duration || 0.5,
                    ease:      'power1.inOut',
                    scrollTrigger: {
                        trigger:  sec,
                        start:    opts.start || 'top 88%',
                        toggleActions: 'play reverse play reverse',
                    },
                }
            );
        } else {
            // Desktop: scrub-linked dissolve for premium scroll experience.
            // End at 'top 20%' — the reveal must FINISH before the card locks
            // to the viewport top, because that's the exact moment the next
            // card starts rising and the depth-dissolve cascade takes over.
            // (The old 'center 38%' overlapped the cascade — both scrubbed
            // opacity on the section at once — and was unreachable for the
            // last section, so the gateway content never fully revealed.)
            const tl = gsap.timeline({ paused: true });
            tl.to(els, {
                autoAlpha: 1,
                stagger:   opts.stagger  || 0.07,
                duration:  opts.duration || 0.5,
                ease:      'power1.inOut',
            });
            ScrollTrigger.create({
                trigger:           sec,
                start:             opts.start || 'top 82%',
                end:               opts.end   || 'top 20%',
                scrub:             0.55,
                animation:         tl,
                invalidateOnRefresh: true,
            });
        }
    }

    /* ── 2. METRICS ──────────────────────────────────────────── */
    const metricsSection = container.querySelector('.ab-metrics');
    if (metricsSection) {
        const noiseEl = metricsSection.querySelector('.ab-metrics__canvas');
        if (noiseEl) engineBindings.push([noiseEl, reg(new ABMetricsCanvas(noiseEl))]);

        if (!reduced) {
            const metEls = Array.from(metricsSection.querySelectorAll(
                '.ab-metrics__db-header, .ab-metric-row'
            ));
            _flowDissolve(metricsSection, metEls, ScrollTrigger);
        }

        // Count-up + bar fill — WeakSet guard (runs once only, even with scrub reversals)
        const _countedRows = new WeakSet();
        metricsSection.querySelectorAll('.ab-metric-row').forEach(row => {
            const target  = parseInt(row.dataset.value, 10) || 0;
            const fillPct = parseInt(row.dataset.fill,  10) || 80;
            const countEl = row.querySelector('.ab-metric__count');
            const barFill = row.querySelector('.ab-metric__bar-fill');
            ScrollTrigger.create({
                trigger: row,
                start: 'top 82%',
                onEnter: () => {
                    if (_countedRows.has(row)) return;
                    _countedRows.add(row);
                    if (barFill) gsap.to(barFill, { scaleX: fillPct / 100, duration: 1.6, ease: 'power2.out', delay: 0.1 });
                    if (countEl) {
                        gsap.to({ val: 0 }, {
                            val: target, duration: 1.8, ease: 'power2.out', delay: 0.15,
                            onUpdate: function () { countEl.textContent = Math.round(this.targets()[0].val); },
                        });
                    }
                },
            });
        });
    }

    /* ── 3. MASTERS ──────────────────────────────────────────── */
    const mastersSection = container.querySelector('.ab-masters');
    if (mastersSection) {
        const canvasEl = mastersSection.querySelector('#ab-masters-canvas');
        const cardEl   = mastersSection.querySelector('#ab-masters-card');
        let constellation = null;
        if (canvasEl) {
            constellation = reg(new ABConstellationCanvas(canvasEl, AB_INSTRUCTORS, cardEl));
            engineBindings.push([canvasEl, constellation]);
        }

        if (!reduced) {
            const mOverlayEls = Array.from(mastersSection.querySelectorAll(
                '.ab-masters__overlay .ab-tag, .ab-masters__overlay .ab-masters__title, .ab-masters__overlay .ab-masters__sub, .ab-masters__overlay .ab-masters__link'
            ));
            _flowDissolve(mastersSection, mOverlayEls, ScrollTrigger, { start: 'top 80%' });
        }

        // Constellation one-shot (internal _animated guard prevents double-fire)
        if (constellation) {
            ScrollTrigger.create({
                trigger: mastersSection,
                start: 'top 65%',
                onEnter: () => constellation.animateIn(),
            });
        }
    }

    /* ── 4. PATHS ────────────────────────────────────────────── */
    const pathsSection = container.querySelector('.ab-paths');
    if (pathsSection) {
        const cards = pathsSection.querySelectorAll('.ab-path-card');

        function openCard(card) {
            if (card.classList.contains('is-open')) return;
            cards.forEach(c => { if (c !== card && c.classList.contains('is-open')) closeCard(c); });
            card.classList.add('is-open');
            const panel = card.querySelector('.ab-path-card__panel');
            if (panel) {
                panel.setAttribute('aria-hidden', 'false');
                gsap.fromTo(panel, { y: '100%', autoAlpha: 0 }, { y: '0%', autoAlpha: 1, duration: 0.48, ease: 'power3.out' });
            }
        }

        function closeCard(card) {
            const panel = card.querySelector('.ab-path-card__panel');
            if (panel) {
                gsap.to(panel, {
                    y: '100%', autoAlpha: 0, duration: 0.38, ease: 'power3.in',
                    onComplete: () => { card.classList.remove('is-open'); panel.setAttribute('aria-hidden', 'true'); },
                });
            } else {
                card.classList.remove('is-open');
            }
        }

        cards.forEach(card => {
            card.addEventListener('click', e => {
                if (e.target.closest('.ab-path-card__panel-close')) return;
                if (e.target.closest('.ab-path-card__panel')) return;
                openCard(card);
            });
            const closeBtn = card.querySelector('.ab-path-card__panel-close');
            if (closeBtn) closeBtn.addEventListener('click', e => { e.stopPropagation(); closeCard(card); });
        });

        if (!reduced) {
            const pathEls = [
                pathsSection.querySelector('.ab-paths__header'),
                ...Array.from(cards),
            ].filter(Boolean);
            _flowDissolve(pathsSection, pathEls, ScrollTrigger, { stagger: 0.08 });
        }
    }

    /* ── 5. WID SECTION (standalone — own scroll-pin, untouched) */
    if (typeof window.initWhyIidea === 'function') {
        window.initWhyIidea(container);
    }

    /* ── 5b. TESTIMONIALS ────────────────────────────────────── */
    const testCanvasEl = container.querySelector('#ab-test-canvas');
    if (testCanvasEl) {
        const signal = reg(new ABSignalCanvas(testCanvasEl));
        signal.start();
        engineBindings.push([testCanvasEl, signal]);
    }

    const testSection = container.querySelector('.ab-testimonials');
    if (testSection && !reduced) {
        const testEls = Array.from(testSection.querySelectorAll(
            '.ab-testimonials__db-header, .ab-test-card, .ab-testimonials__trust'
        ));
        _flowDissolve(testSection, testEls, ScrollTrigger, { stagger: 0.09 });
    }

    /* ── 6. GATEWAY ──────────────────────────────────────────── */
    const gatewaySection = container.querySelector('.ab-gateway');
    if (gatewaySection) {
        const warpEl = gatewaySection.querySelector('#ab-gateway-canvas');
        let warp = null;
        if (warpEl) {
            warp = reg(new ABWarpCanvas(warpEl));
            engineBindings.push([warpEl, warp]);
        }

        if (!reduced) {
            const gwEls = Array.from(gatewaySection.querySelectorAll(
                '.ab-corner, .ab-gateway__overline, .ab-gateway__title, .ab-gateway__sub, .ab-gateway__actions, .ab-gateway__urgency'
            ));
            _flowDissolve(gatewaySection, gwEls, ScrollTrigger, { stagger: 0.1, start: 'top 80%' });
        }

        // Warp canvas one-shot fire
        if (warp) {
            ScrollTrigger.create({
                trigger: gatewaySection,
                start: 'top 65%',
                onEnter: () => warp.animateIn(),
            });
        }
    }

    /* ── 7. SCROLL CARD STACK ───────────────────────────────── */
    _initDepthDissolve(container, gsap, ScrollTrigger);

    /* ── 7b. ENGINE POWER MANAGEMENT ────────────────────────── */
    // The sticky card stack keeps every passed section pinned (and
    // technically "visible") behind the current one for the entire page
    // scroll, so IntersectionObserver can't help — without this gate all
    // five canvas engines rendered full-viewport frames simultaneously,
    // which was the main source of scroll lag. Each engine runs only from
    // "its wrap enters the viewport" until "the next sibling fully covers
    // it". The same ranges are correct for the mobile normal-flow layout.
    engineBindings.forEach(([el, engine]) => {
        if (!el || !engine || typeof engine.setActive !== 'function') return;
        if (!ScrollTrigger) return; // engines default to running
        const wrap = el.closest('.ab-stack-wrap');
        if (!wrap) return; // not in the stack — leave engine self-managed
        const cover = wrap.nextElementSibling;
        const st = ScrollTrigger.create({
            trigger: wrap,
            start: 'top bottom',
            endTrigger: cover || wrap,
            end: cover ? 'top top' : 'bottom top',
            onToggle: self => engine.setActive(self.isActive),
        });
        engine.setActive(st.isActive);
    });

    /* ── 7c. STICKY MEASUREMENT FIX ─────────────────────────── */
    // ScrollTrigger measures getBoundingClientRect during refresh. Once a
    // wrap is STUCK its rect sits at the viewport top instead of its
    // scroll-flow position, so any mid-scroll refresh (window resize, late
    // image loads) recomputed every about-page trigger wrong and broke all
    // reveals until a full reload. Neutralising sticky for the duration of
    // the (synchronous) refresh makes rects match flow positions again.
    const stackWraps = Array.from(container.querySelectorAll('.ab-stack-wrap'));
    if (ScrollTrigger && stackWraps.length) {
        const unstick = () => stackWraps.forEach(w => { w.style.position = 'relative'; });
        const restick = () => stackWraps.forEach(w => { w.style.position = ''; });
        ScrollTrigger.addEventListener('refreshInit', unstick);
        ScrollTrigger.addEventListener('refresh', restick);
        window.__cleanupRegistry.push(() => {
            ScrollTrigger.removeEventListener('refreshInit', unstick);
            ScrollTrigger.removeEventListener('refresh', restick);
        });
    }

    /* ── 8. HEADER TRANSPARENCY on hero ─────────────────────── */
    // Keep header background transparent while .ab-hero is in viewport.
    // Same pattern as homeGame.js .hg-is-hero.
    const hdr = document.querySelector('.site-header');
    const heroSec = container.querySelector('.ab-hero');
    if (hdr && heroSec && ScrollTrigger) {
        const addHero   = () => hdr.classList.add('hg-is-hero');
        const rmHero    = () => hdr.classList.remove('hg-is-hero');
        const heroHeaderST = ScrollTrigger.create({
            trigger: heroSec,
            start: 'top top',
            end: 'bottom top',
            onEnter: addHero, onLeave: rmHero,
            onEnterBack: addHero, onLeaveBack: rmHero,
        });
        addHero(); // transparent on first load
        window.__cleanupRegistry.push(() => { heroHeaderST.kill(); rmHero(); });
    }

    /* ── Theme change listener ──────────────────────────────── */
    // Canvas engines read _isGM() per-frame — no explicit update needed.

    /* ── Cleanup ─────────────────────────────────────────────── */
    window.__cleanupRegistry.push(function cleanupAbout() {
        engines.forEach(e => { if (e && typeof e.destroy === 'function') e.destroy(); });
        engines.length = 0;
        // Kill all ScrollTriggers whose trigger is inside this container
        if (window.ScrollTrigger) {
            ScrollTrigger.getAll().forEach(st => {
                try {
                    if (st.vars && st.vars.trigger && container.contains(st.vars.trigger)) st.kill();
                } catch (_) {}
            });
        }
        container._abInited = false;
    });
};
