/**
 * NavCanvas Animation — Institute-Themed Particle Engine
 *
 * Shapes (all education/institute relevant):
 *   idle        → ambient drifting particle field
 *   home        → Classical Academic Building (Greek-revival columns + pediment)
 *   about       → Open Book (two pages + spine + text lines)
 *   programs    → Diploma Scroll (rolled parchment + wax seal)
 *   instructors → Mortarboard / Graduation Cap (board + crown + tassel)
 *   admissions  → Archway / Gateway (pillars + semicircular arch + steps)
 *   contact     → Envelope (body + V-flap + address lines + stamp)
 *   seminar     → Live Stream (screen + play button + LIVE dot + broadcast waves)
 *
 * Fixes vs previous version:
 *   • Scale reduced from 0.65 → 0.58 of min(w,h) to prevent cropping
 *   • idle spiral radius capped so fast-approach particles stay inside canvas
 *   • All new shapes keep |bx| ≤ scale * 0.90 and |by| ≤ scale * 0.85
 *   • Removed radar-pulse effect from contact (no longer relevant)
 *   • Per-shape rotations tuned to highlight each shape's 3-D nature
 */

class NavCanvas {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        if (!this.canvas) return;

        this.ctx = this.canvas.getContext('2d', { alpha: true });
        this.particles = [];

        this.particleCount = window.innerWidth < 768 ? 900 : 7000;
        this.isRunning = false;

        // Color pairs per section — kept institution-appropriate
        this.themes = {
            idle: { colors: ['#334155', '#64748B'] }, // Slate
            home: { colors: ['#4361EE', '#1E3A8A'] }, // Academic Blue
            about: { colors: ['#7C3AED', '#4C1D95'] }, // Scholarly Purple
            programs: { colors: ['#0891B2', '#164E63'] }, // Academic Teal
            instructors: { colors: ['#D97706', '#92400E'] }, // Gold / Amber
            admissions: { colors: ['#059669', '#065F46'] }, // Institutional Green
            contact: { colors: ['#DC2626', '#7F1D1D'] }, // Red / Crimson
            seminar: { colors: ['#DB2777', '#831843'] }  // Broadcast Magenta
        };

        this.gameModeThemes = {
            colors: ['#00FFCC', '#FF00FF'] // Neon Cyan / Neon Pink
        };

        this.currentTarget = 'idle';
        this.currentColors = this.themes.idle.colors;

        this.mouse = { x: -1000, y: -1000, active: false };
        this.time = 0;

        this.lastWidth = -1;
        this.lastHeight = -1;
        this.resizeTimer = null;
        this.wasHidden = true;

        this.PI = Math.PI;
        this.TWO_PI = Math.PI * 2;
        this.HALF_PI = Math.PI / 2;

        this.init();
        this.bindEvents();
    }

    // ─── Setup ───────────────────────────────────────────────────────────────

    init() {
        this.resize();
        window.addEventListener('resize', () => { if (!document.body.classList.contains('menu-open')) setTimeout(() => this.resize(), 100); });

        for (let i = 0; i < this.particleCount; i++) {
            this.particles.push({
                x: Math.random() * (this.canvas.width || 400),
                y: Math.random() * (this.canvas.height || 400),
                baseX: 0, baseY: 0, baseZ: 0,
                vx: 0, vy: 0,
                size: Math.random() * 1.5 + 0.5,
                colorIndex: Math.random() > 0.5 ? 0 : 1,
                friction: Math.random() * 0.04 + 0.82,
                spring: Math.random() * 0.02 + 0.04,
                phase: Math.random() * this.TWO_PI
            });
        }

        this.assignTargets(this.currentTarget);
    }

    resize() {
        const parent = this.canvas.parentElement;
        // Guard against both dimensions — if either is 0 the canvas would break
        if (!parent || parent.clientWidth === 0 || parent.clientHeight === 0) return;

        const dpr = window.devicePixelRatio || 1;
        this.canvas.width = parent.clientWidth * dpr;
        this.canvas.height = parent.clientHeight * dpr;
        this.canvas.style.width = parent.clientWidth + 'px';
        this.canvas.style.height = parent.clientHeight + 'px';
        this.ctx.scale(dpr, dpr);

        this.lastWidth = parent.clientWidth;
        this.lastHeight = parent.clientHeight;

        if (this.particles.length > 0) this.assignTargets(this.currentTarget);
    }

    bindEvents() {
        this.canvas.addEventListener('mousemove', (e) => {
            const r = this.canvas.getBoundingClientRect();
            this.mouse.x = e.clientX - r.left;
            this.mouse.y = e.clientY - r.top;
            this.mouse.active = true;
        });
        this.canvas.addEventListener('mouseleave', () => {
            this.mouse.active = false;
            this.mouse.x = -1000;
            this.mouse.y = -1000;
        });
        document.addEventListener('touchmove', (e) => {
            const r = this.canvas.getBoundingClientRect();
            if (e.touches.length > 0) {
                this.mouse.x = e.touches[0].clientX - r.left;
                this.mouse.y = e.touches[0].clientY - r.top;
                this.mouse.active = true;
            }
        }, { passive: true });
        document.addEventListener('touchend', () => { this.mouse.active = false; });
        window.addEventListener('themeChanged', () => {
            const gm = document.body.classList.contains('game-mode');
            this.currentColors = gm ? this.gameModeThemes.colors : this.themes[this.currentTarget].colors;
        });
    }

    // ─── Public API ──────────────────────────────────────────────────────────

    setTarget(targetName) {
        if (!this.themes[targetName]) return;
        this.currentTarget = targetName;

        const isGameMode = document.body.classList.contains('game-mode');
        this.currentColors = isGameMode ? this.gameModeThemes.colors : this.themes[targetName].colors;

        if (this.canvas.clientWidth === 0) this.resize();
        this.assignTargets(targetName);
        // Shatter burst on transition
        this.particles.forEach(p => {
            p.vx += (Math.random() - 0.5) * 50;
            p.vy += (Math.random() - 0.5) * 50;
        });
    }

    start() {
        if (this.isRunning) return;
        this.isRunning = true;
        this.time = 0;
        this.render();
    }

    stop() { this.isRunning = false; }

    // ─── Shape Definitions ───────────────────────────────────────────────────
    /**
     * Assigns baseX/Y/Z for every particle.
     * Convention: center of canvas = (0,0). Z+ = toward viewer.
     * After 3-D projection, targetX = cx + x3 * (fov / (viewerDist + z2)).
     * At bz=0 and no rotation, scaleProjected ≈ fov/viewerDist ≈ 0.57.
     * Safe bx range to avoid cropping: |bx| < cx / 0.57 ≈ cx * 1.75
     */
    assignTargets(shapeName) {
        const width = this.canvas.clientWidth;
        const height = this.canvas.clientHeight;
        const isMobile = window.innerWidth < 768;

        // Scale: 0.625 of the smaller canvas dimension prevents any 
        // 3D projections from breaching the frame layout while being 25% larger.
        const scale = Math.min(width, height) * 0.625;

        // Temporarily override Math.random to make structural generation deterministic 
        // across resizes. This ensures the particles don't shuffle/"reposition" their layout.
        const originalRandom = Math.random;
        let _seed = 0x9E3779B9;
        Math.random = () => {
            _seed ^= _seed << 13; _seed ^= _seed >> 17; _seed ^= _seed << 5;
            return ((_seed >>> 0) / 4294967296);
        };

        try {

        this.particles.forEach((p, i) => {
            let bx = 0, by = 0, bz = 0;
            const t = i / this.particleCount;

            p.spring = Math.random() * 0.02 + 0.04;
            p.wave = 0; // > 0 only for the seminar broadcast arcs (pulsed in render)

            if (isMobile) {
                // Mobile: ambient drifting field
                bx = (Math.random() * 1.2 - 0.1) * width - width / 2;
                by = (Math.random() * 1.2 - 0.1) * height - height / 2;
                p.spring = 0.001;

            } else {
                switch (shapeName) {

                    // ── IDLE — Ambient spiral galaxy ──────────────────────────
                    case 'idle': {
                        const ang = t * this.PI * 14;
                        // Radius capped so zooming-toward-camera effect doesn't crop
                        const r = (0.12 + (i % 6) * 0.09) * scale * 1.05;
                        bx = Math.cos(ang) * r;
                        by = Math.sin(ang) * r;
                        bz = (Math.random() - 0.5) * 1200;
                        p.spring = 0.004;
                        break;
                    }

                    // ── HOME — Classical Academic Building ────────────────────
                    // Greek-revival: pediment triangle → entablature → 6 columns
                    // → stylobate → 4 steps.  bz kept tiny → no perspective crop.
                    case 'home': {
                        const bW = scale * 1.02;   // total building width
                        const bH = scale * 0.82;   // column zone height
                        const pedH = scale * 0.22;   // pediment extra height above entablature
                        const entY = -bH * 0.5;      // Y of entablature (column tops)
                        const pedY = entY - pedH;    // Y of pediment peak
                        const baseY = bH * 0.5;      // Y of column bottoms / stylobate

                        if (t < 0.09) {
                            // Pediment — two sloping lines meeting at apex
                            const side = Math.random() > 0.5 ? 1 : -1;
                            const along = Math.random();
                            bx = side * along * bW * 0.48;
                            by = pedY + along * pedH;

                        } else if (t < 0.21) {
                            // Entablature — dense horizontal band
                            bx = (Math.random() - 0.5) * bW * 1.01;
                            by = entY + (Math.random() - 0.5) * scale * 0.09;

                        } else if (t < 0.60) {
                            // 6 Columns — tight vertical lines
                            const colFrac = (t - 0.21) / 0.39;
                            const colIdx = Math.floor(colFrac * 6);
                            const colX = (colIdx / 5 - 0.5) * bW * 0.80;
                            bx = colX + (Math.random() - 0.5) * 9;
                            by = entY + bH * Math.random();

                        } else if (t < 0.72) {
                            // Stylobate — base band
                            bx = (Math.random() - 0.5) * bW * 1.01;
                            by = baseY + (Math.random() - 0.5) * 11;

                        } else if (t < 0.87) {
                            // 4 Steps — each progressively wider
                            const stIdx = Math.floor(Math.random() * 4);
                            bx = (Math.random() - 0.5) * bW * (1.0 + stIdx * 0.09);
                            by = baseY + 16 + stIdx * 17;

                        } else {
                            // Frieze detail — small dots in the entablature band
                            bx = (Math.random() - 0.5) * bW * 0.76;
                            by = entY + scale * 0.045 + Math.random() * scale * 0.055;
                        }
                        bz = (Math.random() - 0.5) * 18;
                        break;
                    }

                    // ── ABOUT — Open Book ─────────────────────────────────────
                    // Spine at center, two rectangular pages, text-line particle rows.
                    case 'about': {
                        const pageW = scale * 0.42;
                        const pageH = scale * 0.65;

                        if (t < 0.04) {
                            // Spine — narrow vertical line
                            bx = (Math.random() - 0.5) * 9;
                            by = (Math.random() - 0.5) * pageH;

                        } else if (t < 0.34) {
                            // Left page surface
                            bx = -(Math.random() * pageW + 10);
                            by = (Math.random() - 0.5) * pageH;

                        } else if (t < 0.64) {
                            // Right page surface
                            bx = Math.random() * pageW + 10;
                            by = (Math.random() - 0.5) * pageH;

                        } else if (t < 0.82) {
                            // 8 text-line rows — left page
                            const li = Math.floor(Math.random() * 8);
                            const lineLen = 0.55 + Math.random() * 0.38;
                            by = (li / 7 - 0.5) * pageH * 0.80;
                            bx = -(12 + Math.random() * pageW * lineLen);

                        } else {
                            // 8 text-line rows — right page
                            const li = Math.floor(Math.random() * 8);
                            const lineLen = 0.55 + Math.random() * 0.38;
                            by = (li / 7 - 0.5) * pageH * 0.80;
                            bx = 12 + Math.random() * pageW * lineLen;
                        }
                        bz = (Math.random() - 0.5) * 12;
                        break;
                    }

                    // ── PROGRAMS — Diploma / Certificate Scroll ───────────────
                    // Horizontal parchment with cylindrical rolled ends and wax seal.
                    case 'programs': {
                        const sHW = scale * 0.68;  // scroll half-width (center to end)
                        const sHH = scale * 0.38;  // scroll half-height
                        const rollR = scale * 0.065; // radius of rolled end caps

                        if (t < 0.13) {
                            // Left end-cap — vertical ellipse (side of roll)
                            const a = Math.random() * this.TWO_PI;
                            bx = -sHW + Math.cos(a) * rollR * 0.45;
                            by = Math.sin(a) * sHH;
                            bz = Math.cos(a) * rollR;

                        } else if (t < 0.26) {
                            // Right end-cap
                            const a = Math.random() * this.TWO_PI;
                            bx = sHW + Math.cos(a) * rollR * 0.45;
                            by = Math.sin(a) * sHH;
                            bz = Math.cos(a) * rollR;

                        } else if (t < 0.60) {
                            // Main scroll body
                            bx = (Math.random() - 0.5) * sHW * 1.82;
                            by = (Math.random() - 0.5) * sHH * 1.92;
                            bz = (Math.random() - 0.5) * 10;

                        } else if (t < 0.74) {
                            // Top and bottom edges (boundary lines)
                            const side = Math.random() > 0.5 ? 1 : -1;
                            bx = (Math.random() - 0.5) * sHW * 1.82;
                            by = side * sHH;
                            bz = (Math.random() - 0.5) * 12;

                        } else if (t < 0.88) {
                            // 5 lines of text / content
                            const li = Math.floor(Math.random() * 5);
                            const lineLen = 0.45 + Math.random() * 0.42;
                            by = (li / 4 - 0.5) * sHH * 1.22;
                            bx = (Math.random() - 0.5) * sHW * 1.35 * lineLen;
                            bz = 6;

                        } else {
                            // Wax seal — small dense circle at lower-center
                            const sealA = Math.random() * this.TWO_PI;
                            const sealR = Math.random() * scale * 0.088;
                            bx = Math.cos(sealA) * sealR;
                            by = sHH * 0.52 + Math.sin(sealA) * sealR * 0.82;
                            bz = 14;
                        }
                        break;
                    }

                    // ── INSTRUCTORS — Mortarboard / Graduation Cap ────────────
                    // Square board → round crown → tassel cord hanging from corner.
                    // Slow continuous Y-rotation shows full 3-D structure.
                    case 'instructors': {
                        const boardHW = scale * 0.50; // board half-width
                        const crownR = scale * 0.20; // crown cylinder radius
                        const crownH = scale * 0.19; // crown height
                        const boardY = -(crownH * 0.5 + 6); // board center Y

                        if (t < 0.24) {
                            // Square board — filled
                            bx = (Math.random() - 0.5) * boardHW * 2;
                            by = boardY + (Math.random() - 0.5) * boardHW * 2;
                            bz = (Math.random() - 0.5) * 8;

                        } else if (t < 0.42) {
                            // Board edges — dense outline
                            const side = Math.floor(Math.random() * 4);
                            const along = Math.random() - 0.5;
                            if (side === 0) { bx = along * boardHW * 2; by = boardY - boardHW; }
                            else if (side === 1) { bx = along * boardHW * 2; by = boardY + boardHW; }
                            else if (side === 2) { bx = -boardHW; by = boardY + along * boardHW * 2; }
                            else { bx = boardHW; by = boardY + along * boardHW * 2; }
                            bz = (Math.random() - 0.5) * 6;

                        } else if (t < 0.66) {
                            // Crown / dome — filled ellipse-cylinder below board
                            const a = Math.random() * this.TWO_PI;
                            const r = crownR * Math.sqrt(Math.random()); // filled disc
                            bx = Math.cos(a) * r;
                            by = boardY + boardHW * 0.18 + crownH * Math.random();
                            bz = Math.sin(a) * crownR * 0.30; // flattened depth

                        } else if (t < 0.75) {
                            // Button at crown center-top
                            const btnA = Math.random() * this.TWO_PI;
                            const btnR = Math.random() * scale * 0.038;
                            bx = Math.cos(btnA) * btnR;
                            by = boardY - boardHW * 0.06;
                            bz = 10;

                        } else {
                            // Tassel — cord + tassel end hanging from one corner
                            const tasLen = scale * 0.52;
                            const tasFrac = Math.random();
                            const swing = Math.sin(tasFrac * this.PI * 2.5) * 14;
                            bx = boardHW * 0.88 + swing;
                            by = boardY + boardHW * 0.08 + tasFrac * tasLen;
                            bz = 2;
                        }
                        break;
                    }

                    // ── ADMISSIONS — Archway / Gateway ────────────────────────
                    // Two stone pillars + semicircular arch + keystone + steps.
                    // Symbol of entrance / beginning a new chapter.
                    case 'admissions': {
                        const archR = scale * 0.32;  // inner arch radius
                        const pilW = scale * 0.11;  // pillar width
                        const pilH = scale * 0.80;  // pillar height
                        const pilCX = archR + pilW * 0.5; // pillar centre X (= scale*0.375)
                        // Arch centre Y: top of pillars
                        const archCY = -(pilH * 0.5) + archR;

                        if (t < 0.30) {
                            // Left pillar
                            bx = -pilCX + (Math.random() - 0.5) * pilW;
                            by = archCY + pilH * (Math.random() - 0.08);
                            bz = (Math.random() - 0.5) * 22;

                        } else if (t < 0.60) {
                            // Right pillar
                            bx = pilCX + (Math.random() - 0.5) * pilW;
                            by = archCY + pilH * (Math.random() - 0.08);
                            bz = (Math.random() - 0.5) * 22;

                        } else if (t < 0.82) {
                            // Semicircular arch — upper half only
                            const a = Math.random() * this.PI;  // 0..PI
                            const rr = archR * (1 + (Math.random() - 0.5) * 0.06);
                            bx = -Math.cos(a) * rr;              // cos(0)=1 → right end
                            by = archCY - Math.sin(a) * rr;      // sin>0 → upward
                            bz = (Math.random() - 0.5) * 16;

                        } else if (t < 0.92) {
                            // Keystone — accent cluster at arch apex
                            bx = (Math.random() - 0.5) * 22;
                            by = archCY - archR + (Math.random() - 0.5) * 22;
                            bz = 6;

                        } else {
                            // 3 Steps at base — progressively wider
                            const stIdx = Math.floor(Math.random() * 3);
                            bx = (Math.random() - 0.5) * (pilCX + pilW * 0.5) * 2 * (1.10 + stIdx * 0.12);
                            by = archCY + pilH * 0.90 + 14 + stIdx * 16;
                            bz = 0;
                        }
                        break;
                    }

                    // ── CONTACT — Envelope ────────────────────────────────────
                    // Classic letter: rectangle body, front V-flap, back X-diagonals,
                    // address lines, stamp corner.
                    // ── SEMINAR — Live Stream ─────────────────────────────────
                    // A screen with a play button and a LIVE dot, broadcast waves
                    // radiating from both sides, on a small stand. The waves pulse
                    // outward in render() (p.wave), like a signal going out.
                    case 'seminar': {
                        const sHW = scale * 0.50;          // screen half-width
                        const sHH = scale * 0.31;          // screen half-height
                        const sCY = -scale * 0.08;         // screen centre Y

                        if (t < 0.24) {
                            // Screen bezel — dense rectangle outline
                            const side = Math.floor(Math.random() * 4);
                            const along = Math.random() - 0.5;
                            const jit = (Math.random() - 0.5) * 6;
                            if (side === 0) { bx = along * sHW * 2; by = sCY - sHH + jit; }
                            else if (side === 1) { bx = along * sHW * 2; by = sCY + sHH + jit; }
                            else if (side === 2) { bx = -sHW + jit; by = sCY + along * sHH * 2; }
                            else { bx = sHW + jit; by = sCY + along * sHH * 2; }
                            bz = (Math.random() - 0.5) * 8;

                        } else if (t < 0.34) {
                            // Screen glass — sparse fill
                            bx = (Math.random() - 0.5) * sHW * 1.9;
                            by = sCY + (Math.random() - 0.5) * sHH * 1.9;
                            bz = (Math.random() - 0.5) * 6;

                        } else if (t < 0.52) {
                            // Play button — filled triangle pointing right
                            const tH = sHH * 0.42;         // triangle half-height at its base
                            const x0 = -tH * 0.62, x1 = tH * 0.95;
                            const f = 1 - Math.sqrt(Math.random()); // 0 = base edge, 1 = tip (area-uniform)
                            bx = x0 + (x1 - x0) * f;
                            by = sCY + (Math.random() - 0.5) * 2 * tH * (1 - f);
                            bz = 10;

                        } else if (t < 0.58) {
                            // LIVE dot — dense disc in the screen's top-left corner
                            const a = Math.random() * this.TWO_PI;
                            const r = Math.sqrt(Math.random()) * scale * 0.035;
                            bx = -sHW * 0.80 + Math.cos(a) * r;
                            by = sCY - sHH * 0.70 + Math.sin(a) * r;
                            bz = 12;

                        } else if (t < 0.62) {
                            // "LIVE" label bar beside the dot
                            bx = -sHW * 0.80 + scale * 0.06 + Math.random() * scale * 0.14;
                            by = sCY - sHH * 0.70 + (Math.random() - 0.5) * scale * 0.035;
                            bz = 12;

                        } else if (t < 0.90) {
                            // Broadcast waves — 3 arcs either side of the screen
                            const side = Math.random() > 0.5 ? 1 : -1;
                            const ring = Math.floor(Math.random() * 3);
                            const r = sHH * (0.55 + ring * 0.32);
                            const a = (Math.random() - 0.5) * this.PI * 0.55;
                            bx = side * (sHW + scale * 0.05 + Math.cos(a) * r - sHH * 0.45);
                            by = sCY + Math.sin(a) * r;
                            bz = (Math.random() - 0.5) * 10;
                            p.wave = ring + 1;

                        } else if (t < 0.95) {
                            // Stand neck
                            bx = (Math.random() - 0.5) * scale * 0.05;
                            by = sCY + sHH + Math.random() * scale * 0.12;
                            bz = 0;

                        } else {
                            // Stand base
                            bx = (Math.random() - 0.5) * sHW * 0.85;
                            by = sCY + sHH + scale * 0.13 + (Math.random() - 0.5) * 6;
                            bz = (Math.random() - 0.5) * 20;
                        }
                        break;
                    }

                    case 'contact': {
                        const eHW = scale * 0.76;  // envelope half-width
                        const eHH = scale * 0.48;  // envelope half-height

                        if (t < 0.22) {
                            // Envelope body — rectangle outline (4 sides)
                            const segLen = 0.22 / 4;
                            const seg = Math.floor(t / segLen);
                            const along = (t % segLen) / segLen;
                            if (seg === 0) { bx = (along - 0.5) * eHW * 2; by = -eHH; }
                            else if (seg === 1) { bx = eHW; by = (along - 0.5) * eHH * 2; }
                            else if (seg === 2) { bx = (along - 0.5) * eHW * 2; by = eHH; }
                            else { bx = -eHW; by = (along - 0.5) * eHH * 2; }
                            bz = (Math.random() - 0.5) * 10;

                        } else if (t < 0.50) {
                            // Front V-flap — two lines from top corners to centre
                            const along = Math.random();
                            const side = Math.random() > 0.5 ? 1 : -1;
                            bx = side * (eHW - along * eHW);
                            by = -eHH + along * eHH;
                            bz = 6;

                        } else if (t < 0.70) {
                            // Back diagonals (sealed X)
                            const along = Math.random();
                            const side = Math.random() > 0.5 ? 1 : -1;
                            bx = side * (along - 0.5) * eHW * 1.70;
                            by = (along - 0.5) * eHH * 1.70;
                            bz = -8;

                        } else if (t < 0.84) {
                            // Address lines — 3 short horizontal rows (left-aligned)
                            const li = Math.floor(Math.random() * 3);
                            const len = 0.48 + Math.random() * 0.30;
                            by = (li - 1) * eHH * 0.32;
                            bx = -eHW * 0.60 + Math.random() * eHW * len;
                            bz = 4;

                        } else {
                            // Stamp — dense small rectangle, top-right corner
                            bx = eHW * 0.64 + (Math.random() - 0.5) * eHW * 0.17;
                            by = -eHH * 0.64 + (Math.random() - 0.5) * eHH * 0.22;
                            bz = 8;
                        }
                        break;
                    }
                } // end switch
            } // end desktop

            p.baseX = bx;
            p.baseY = by;
            p.baseZ = bz;
        });
        } finally {
            Math.random = originalRandom; // Restore global PRNG
        }
    }

    // ─── Render Loop ─────────────────────────────────────────────────────────

    render() {
        if (!this.isRunning) return;

        // Read the PARENT's live dimensions to check for window resizes
        const parent = this.canvas.parentElement;
        const pw = parent ? parent.clientWidth : 0;
        const ph = parent ? parent.clientHeight : 0;

        // Skip drawing when menu is closed (0 height) to save GPU
        if (pw === 0 || ph === 0) {
            this.wasHidden = true;
            requestAnimationFrame(() => this.render());
            return;
        }

        // First frame after menu becomes visible — snap particles to canvas center
        // so they don't spring in from (0,0) causing a visible positional jump.
        if (this.wasHidden) {
            this.wasHidden = false;
            // Use intrinsic canvas dimensions to calculate the true center
            const snapCx = (this.canvas.width / (window.devicePixelRatio || 1)) / 2;
            const snapCy = (this.canvas.height / (window.devicePixelRatio || 1)) / 2;
            this.particles.forEach(p => {
                p.x = snapCx;
                p.y = snapCy;
                p.vx = 0;
                p.vy = 0;
            });
        }

        // Trigger resize whenever parent changes size, but debounce to avoid
        // crushing performance via continuous re-allocation during GSAP CSS height transition.
        // Skip resize entirely while the menu overlay is still animating its height
        const overlay = this.canvas.closest('.menu-overlay');
        const overlayFullyOpen = overlay && overlay.offsetHeight >= window.innerHeight * 0.95;
        
        if ((pw !== this.lastWidth || ph !== this.lastHeight) && overlayFullyOpen) {
            this.lastWidth = pw;
            this.lastHeight = ph;
            clearTimeout(this.resizeTimer);
            this.resizeTimer = setTimeout(() => {
                if (this.canvas.clientWidth > 0 && this.canvas.clientHeight > 0) {
                    this.resize();
                }
            }, 300);
        }

        // --- DECOUPLED MATH SYSTEM ---
        // For physics rendering, strictly use the canvas's locked intrinsic layout grid.
        // This PREVENTS particles from "falling" or chasing the CSS boundaries while they animate!
        const dpr = window.devicePixelRatio || 1;
        const width = this.canvas.width / dpr;
        const height = this.canvas.height / dpr;

        this.time += 0.064; // 4× speed (doubled from 0.032)
        const isMobile = window.innerWidth < 768;
        
        let cx = width / 2;
        let cy = height / 2;

        const isGameMode = document.body.classList.contains('game-mode');
        this.currentColors = isGameMode ? this.gameModeThemes.colors : this.themes[this.currentTarget].colors;

        // Transparent clear — background comes from CSS on the menu overlay
        this.ctx.clearRect(0, 0, width, height);

        // ── Per-shape rotation ──────────────────────────────────────────────
        let rotX = 0, rotY = 0, rotZ = 0;

        switch (this.currentTarget) {
            case 'idle':
                // Slow rolling spiral
                rotZ = Math.sin(this.time * 0.20) * 0.22;
                rotX = Math.cos(this.time * 0.12) * 0.18;
                break;
            case 'home':
                // Barely-there sway — buildings shouldn't spin
                rotY = Math.sin(this.time * 0.30) * 0.07;
                rotX = Math.sin(this.time * 0.22) * 0.04;
                break;
            case 'about':
                // Oscillate like pages being turned
                rotY = Math.sin(this.time * 0.42) * 0.24;
                break;
            case 'programs':
                // Rock scroll to show cylindrical depth
                rotY = Math.sin(this.time * 0.48) * 0.30;
                rotX = Math.sin(this.time * 0.30) * 0.08;
                break;
            case 'instructors':
                // Continuous slow spin — shows 3-D cap from all sides
                rotY = this.time * 0.42;
                rotX = Math.sin(this.time * 0.22) * 0.14;
                break;
            case 'admissions':
                // Gentle perspective shift on archway
                rotY = Math.sin(this.time * 0.44) * 0.18;
                rotX = Math.cos(this.time * 0.30) * 0.10;
                break;
            case 'seminar':
                // Gentle sway, like a screen facing an audience
                rotY = Math.sin(this.time * 0.36) * 0.20;
                rotX = Math.sin(this.time * 0.26) * 0.06;
                break;
            case 'contact':
                // Slight wobble like a letter on a desk
                rotX = Math.sin(this.time * 0.38) * 0.14;
                rotY = Math.sin(this.time * 0.28) * 0.18;
                break;
        }

        const cosX = Math.cos(rotX), sinX = Math.sin(rotX);
        const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
        const cosZ = Math.cos(rotZ), sinZ = Math.sin(rotZ);

        // Perspective
        const fov = Math.max(width, height) * 0.80;
        const viewerDistance = Math.max(width, height) * 1.40;

        // ── Draw particles ──────────────────────────────────────────────────
        this.particles.forEach(p => {
            let bx = p.baseX;
            let by = p.baseY;
            let bz = p.baseZ;

            // Seminar: broadcast arcs pulse outward from the screen, inner ring first
            if (this.currentTarget === 'seminar' && p.wave) {
                const pulse = 1 + 0.09 * Math.max(0, Math.sin(this.time * 1.6 - p.wave * 0.9));
                bx *= pulse;
            }

            // Idle: particles stream toward / away from camera continuously
            if (this.currentTarget === 'idle') {
                bz += (this.time * 780) % 1400;
                if (bz > 700) bz -= 1400;
            }

            // 3-D rotation (YXZ order)
            const y1 = by * cosX - bz * sinX;
            const z1 = by * sinX + bz * cosX;
            const x2 = bx * cosY + z1 * sinY;
            const z2 = -bx * sinY + z1 * cosY;
            const x3 = x2 * cosZ - y1 * sinZ;
            const y3 = x2 * sinZ + y1 * cosZ;

            // Perspective projection — clamp to avoid extreme close-up scaling
            const safeZ = Math.max(viewerDistance + z2, 80);
            let scaleP = fov / safeZ;
            if (scaleP > 3.5) scaleP = 3.5; // tighter cap prevents blowout

            let targetX = cx + x3 * scaleP;
            let targetY = cy + y3 * scaleP;

            // Mobile override — flat animated drift
            if (isMobile) {
                targetX = cx + bx + Math.cos(p.phase + this.time) * 20;
                targetY = cy + by + Math.sin(p.phase + this.time) * 20;
            }

            // Mouse repulsion
            if (this.mouse.active) {
                const dxm = this.mouse.x - p.x;
                const dym = this.mouse.y - p.y;
                if (Math.abs(dxm) < 180 && Math.abs(dym) < 180) {
                    const dist = Math.sqrt(dxm * dxm + dym * dym);
                    if (dist < 180 && dist > 0.1) {
                        const force = (180 - dist) / 180;
                        p.vx -= (dxm / dist) * force * 6;
                        p.vy -= (dym / dist) * force * 6;
                    }
                }
            }

            // Spring physics
            p.vx += (targetX - p.x) * p.spring;
            p.vy += (targetY - p.y) * p.spring;
            p.vx *= p.friction;
            p.vy *= p.friction;
            p.x += p.vx;
            p.y += p.vy;

            // Draw
            const drawSize = Math.max(0.4, Math.min(p.size * (isMobile ? 1 : scaleP), 5.5));
            const alpha = (!isMobile && scaleP < 1)
                ? Math.max(0.1, scaleP * 0.95)
                : 1.0;

            this.ctx.globalAlpha = alpha;
            this.ctx.fillStyle = this.currentColors[p.colorIndex];
            this.ctx.beginPath();
            this.ctx.arc(p.x, p.y, drawSize, 0, this.TWO_PI);
            this.ctx.fill();
        });

        this.ctx.globalAlpha = 1.0;

        // ── Connection lines (idle + mobile ambient) ────────────────────────
        if (this.currentTarget === 'idle' || isMobile) {
            this.ctx.strokeStyle = this.currentColors[0];
            this.ctx.lineWidth = 0.5;
            this.ctx.globalAlpha = isMobile ? 0.28 : 0.14;

            const checkCount = Math.min(this.particles.length, 120);
            const connectDist = isMobile ? 80 : 68;
            const sqDist = connectDist * connectDist;

            this.ctx.beginPath();
            for (let i = 0; i < checkCount; i++) {
                const p1 = this.particles[i];
                for (let j = i + 1; j < checkCount; j++) {
                    const p2 = this.particles[j];
                    const dx = p1.x - p2.x;
                    const dy = p1.y - p2.y;
                    if (Math.abs(dx) < connectDist && Math.abs(dy) < connectDist) {
                        if (dx * dx + dy * dy < sqDist) {
                            this.ctx.moveTo(p1.x, p1.y);
                            this.ctx.lineTo(p2.x, p2.y);
                        }
                    }
                }
            }
            this.ctx.stroke();
            this.ctx.globalAlpha = 1.0;
        }

        requestAnimationFrame(() => this.render());
    }
}

window.NavCanvas = NavCanvas;
