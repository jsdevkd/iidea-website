/* ================================================================
   iIDEA — Home: PHANTOM GRID  (v3)
   ================================================================
   Systems
   ──────
   1. SceneText   — 4 scroll phases drawn behind the mountain via
                    homeCanvas.onMidFrame hook (between fog + cliff)
   2. PGrid       — perspective grid, nodes, scanline, HUD brackets
   3. BirdFlock   — boids with bezier wings, dodge/panic, banking,
                    mouse-kill, death-burst, kill counter

   Canvas stack
   ────────────
   z=0  #hero-canvas   homeCanvas.js (full scene; text injected mid-frame)
   z=1  .hg-grid-cv    grid overlay
   z=2  .hg-bird-cv    birds (pointer-events: auto → cursor crosshair)
   z=3  .hg-hud-*      HTML HUD (kill count, coords)
   ================================================================ */

(function () {
    'use strict';

    // Grid / bird canvas backing-store resolution. Desktop stays at 1 (the documented
    // "games don't need Retina" perf call). Mobile non-lite gets 2 so the perspective
    // grid and bird strokes are as crisp as the (now Retina) hero headline instead of a
    // 1× raster the phone upscales ~3×. Recomputed in _resize() so it tracks orientation
    // / breakpoint changes; perf-lite (weak) devices stay at 1. The per-frame render
    // reads this same `DPR`, so sizing (W*DPR) and ctx.scale(DPR,DPR) stay in lockstep.
    const _computeDPR = () => {
        const mob = window.innerWidth <= 768;
        const cap = (mob && !(window.__PERF && window.__PERF.lite)) ? 2 : 1;
        return Math.min(window.devicePixelRatio || 1, cap);
    };
    let DPR = _computeDPR();
    // Cached per-frame — updated once at the top of _loop() instead of
    // calling classList.contains / window.innerWidth dozens of times per frame.
    let _mobV = window.innerWidth <= 768;
    let _gmV  = false;

    // Hardware performance tier — determines bird count and visual fidelity.
    // 0=low (<4 cores), 1=med (4–7 cores), 2=high (8+ cores)
    const PERF_TIER = (() => {
        const c = navigator.hardwareConcurrency || 4;
        let t = c >= 8 ? 2 : c >= 4 ? 1 : 0;
        // perf: older/weaker-device signals downgrade the tier (fewer birds, lighter fidelity)
        const mem = navigator.deviceMemory || 8;
        const saveData = !!(navigator.connection && navigator.connection.saveData);
        const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (mem <= 4 || saveData || reduced) t = Math.max(0, t - 1);
        if (mem <= 2) t = 0;
        // perf: the global signal (feature detection / runtime FPS governor / ?perf=lite)
        // set on <html> before this engine boots forces the lowest tier.
        if (window.__PERF && window.__PERF.lite) t = 0;
        return t;
    })();
    const mob   = () => _mobV;
    const gm    = () => _gmV;
    const ACCENT  = () => _gmV ? '#00ffcc' : '#4361ee';
    const ACRGBA  = (a) => _gmV ? `rgba(0,255,204,${a})` : `rgba(67,97,238,${a})`;

    /* ─────────────────────────────────────────────────────────────
       UTIL — seeded random
    ───────────────────────────────────────────────────────────── */
    function mkRng(s) {
        s = (s ^ 0xDEADBEEF) >>> 0;
        return () => { s ^= s << 13; s ^= s >> 17; s ^= s << 5; return (s >>> 0) / 0x100000000; };
    }

    /* ══════════════════════════════════════════════════════════════
       SYSTEM 1 — SCENE TEXT  (professional clip-reveal technique)

       Each line uses the CSS "overflow:hidden + translateY" trick
       replicated in Canvas:
         ctx.beginPath() → ctx.rect(clip band) → ctx.clip()
         text starts BELOW the clip band and rises INTO view
         as enterProgress 0→1 (easeOutQuart)

       Exit: all lines drift 12px UP + fade simultaneously
             with easeInCubic acceleration — feels like a cut

       One phase visible at a time (windows are mutually exclusive).
       Sky veil is a full-width linear gradient drawn once per frame
       so text is always readable against the bright mountain scene.
     ══════════════════════════════════════════════════════════════ */
    class SceneText {
        constructor() {
            this.scrollP = 0;
            // Time-based load intro for Phase 0: the headline must be visible at
            // rest (client 2026-08-20 — "I shouldn't need to scroll"), so a short
            // timed reveal stands in for the scroll the user hasn't done yet.
            // Scroll still owns the exit (and re-entry when scrolling back up).
            this.introP   = 0;
            this._introT0 = 0;
            this._introMs = (window.matchMedia &&
                window.matchMedia('(prefers-reduced-motion: reduce)').matches) ? 1 : 1100;
        }

        // ── Easing ──────────────────────────────────────────────────
        _easeOutQuart(t) { t = Math.min(1, Math.max(0, t)); return 1 - Math.pow(1 - t, 4); }
        _easeInCubic(t)  { t = Math.min(1, Math.max(0, t)); return t * t * t; }

        // ── Per-line progress (enter + exit) ────────────────────────
        //   enter: staggered per line index
        //   exit:  all lines together (fast, snappy)
        _lineP(phaseP0, phaseP1, lineIdx) {
            const sp       = this.scrollP;
            const ENTER_D  = 0.05;   // scroll range to complete entrance (faster, crisper entry)
            const STAGGER  = 0.012;  // stagger between consecutive lines (tighter alignment)
            const EXIT_D   = 0.045;  // scroll range to complete exit (punchier cut-away)
            const EXIT_S   = phaseP1 - EXIT_D - 0.008; // exit starts here

            const enterStart = phaseP0 + 0.025 + lineIdx * STAGGER;
            let enterRaw     = (sp - enterStart) / ENTER_D;
            // Phase 0 only: the load intro (staggered per line) can substitute for
            // scroll, so the headline is fully entered at scrollP = 0.
            if (phaseP0 === 0) {
                const introRaw = (this.introP - lineIdx * 0.14) / 0.55;
                enterRaw = Math.max(enterRaw, introRaw);
            }
            const enter = this._easeOutQuart(enterRaw);

            const exitRaw    = (sp - EXIT_S) / EXIT_D;
            const exit       = this._easeInCubic(exitRaw);

            return { enter, exit, visible: enter > 0.005 };
        }

        // ── Horizontal sky veil (drawn once, covers whole sky zone) ──
        //   A strong dark-to-transparent band so text always pops
        //   against the bright mountain scene.
        _skyVeil(ctx, W, H) {
            const sp = this.scrollP;
            // Overall presence: on from load (intro) or p=0.02, out after p=0.90.
            // The intro floor keeps the headline readable at rest (scrollP = 0).
            const a = Math.max(this.introP, Math.min(1, sp / 0.03)) *
                      (1 - Math.max(0, (sp - 0.88) / 0.10));
            if (a < 0.005) return;

            const isMob = mob();
            const veilH = isMob ? H * 0.92 : H * 0.76;
            const vs    = isMob ? 0.93 : 0.84;

            // Cache the gradient: recreate only when opacity or canvas size changes.
            // Rounding a to 2dp gives at most ~100 rebuilds per scroll, not 60/sec.
            const aKey = Math.round(a * 100);
            if (!this._veilGrad || this._veilGradKey !== aKey || this._veilH !== veilH) {
                this._veilGradKey = aKey;
                this._veilH       = veilH;
                const g = ctx.createLinearGradient(0, 0, 0, veilH);
                g.addColorStop(0,    `rgba(2,5,20,${(a * vs).toFixed(3)})`);
                g.addColorStop(0.38, `rgba(2,5,20,${(a * vs * 0.86).toFixed(3)})`);
                g.addColorStop(0.68, `rgba(2,5,20,${(a * vs * 0.44).toFixed(3)})`);
                g.addColorStop(1,    'rgba(2,5,20,0)');
                this._veilGrad = g;
            }

            ctx.save();
            ctx.fillStyle = this._veilGrad;
            ctx.fillRect(0, 0, W, veilH);
            ctx.restore();
        }

        // ── Single-line clip reveal ──────────────────────────────────
        //   Soft shadow for bg contrast, crisp fill for sharp letterforms.
        _revealLine(ctx, text, x, lineY, clipH, font, color, enter, exit, align = 'left') {
            if (enter < 0.005) return;
            const alpha = enter * (1 - exit);
            if (alpha < 0.005) return;

            // Travel distance: text starts clipH below lineY, rises into clip band
            const currentY = lineY + clipH * (1 - enter) - 14 * exit;

            ctx.save();
            ctx.beginPath();
            ctx.rect(-100, lineY - 100, W_PLACEHOLDER + 200, clipH + 100);  // full-width horizontal clip band, expanded to prevent shadow clipping
            ctx.clip();

            ctx.globalAlpha  = alpha;
            ctx.font         = font;
            ctx.textAlign    = align;
            ctx.textBaseline = 'top';

            ctx.shadowColor   = 'rgba(0, 2, 15, 0.82)';
            ctx.shadowBlur    = mob() ? 10 : 16;
            ctx.shadowOffsetX = 0;
            ctx.shadowOffsetY = mob() ? 2 : 4;
            ctx.fillStyle     = color;
            ctx.fillText(text, x, currentY);

            ctx.restore();
        }

        // ── Monospace label (tag line above each phase block) ────────
        _tag(ctx, text, x, y, fz, alpha, align = 'left') {
            if (alpha < 0.01) return;
            ctx.save();
            ctx.globalAlpha  = alpha * 0.62;
            ctx.font         = `600 ${fz}px "Rajdhani","Segoe UI",sans-serif`;
            ctx.textAlign    = align;
            ctx.textBaseline = 'top';
            ctx.fillStyle    = ACRGBA(1);
            ctx.fillText(text, x, y);
            ctx.restore();
        }

        // ── Phase 0: India's First / AAA & Mobile Game / Design College ──
        _phase0(ctx, W, H) {
            const isG   = gm();
            const isMob = mob();
            const fz    = Math.min(Math.round(W * 0.061), Math.round(H * 0.085), 56);
            const fzM   = isMob ? Math.min(Math.round(W * 0.063), 26) : fz;
            const lh    = fzM * 1.18;
            const clipH = fzM * 1.38;
            const barW  = isMob ? 3 : 4;
            const barGap = isMob ? 9 : 14;
            const x     = (isMob ? W * 0.04 : W * 0.07) + barW + barGap;
            const y0    = Math.max(H * 0.26, 160);   // pushed lower
            const font  = `700 ${fzM}px "Rajdhani","Segoe UI",sans-serif`;
            const tagFz = Math.round(fzM * 0.16);
            const lines = ["India's First", "AAA & Mobile Game", "Design College"];

            const maxEnter = this._lineP(0.00, 0.22, 0).enter;
            if (maxEnter < 0.005 && this._lineP(0.00, 0.22, 2).enter < 0.005) return;

            const { enter: e0, exit: x0 } = this._lineP(0.00, 0.22, 0);
            const blockA = e0 * (1 - x0);

            // Left accent bar — animates in with the first line
            if (blockA > 0.01) {
                ctx.save();
                ctx.globalAlpha = blockA * 0.90;
                ctx.fillStyle   = ACCENT();
                const barX  = x - barW - barGap;
                const barH  = lh * 2 + clipH;
                ctx.fillRect(barX, y0, barW, barH * e0);
                ctx.restore();
            }

            // Eyebrow tag
            this._tag(ctx, '01 / VISION', x, y0 - tagFz * 2.6, tagFz, blockA);

            // Letter-spacing for a refined, airy headline
            ctx.letterSpacing = isMob ? '0.4px' : '0.8px';

            lines.forEach((line, i) => {
                const { enter, exit } = this._lineP(0.00, 0.22, i);
                // Hierarchy: eyebrow line is dimmer, main line full white, accent line uses ACCENT
                const col = i === 2 ? ACCENT()
                          : i === 0 ? (isG ? 'rgba(235,255,248,0.60)' : 'rgba(238,241,255,0.60)')
                          :            (isG ? 'rgba(235,255,248,0.97)' : 'rgba(255,255,255,0.97)');
                this._revealLine(ctx, line, x, y0 + i * lh, clipH, font, col, enter, exit, 'left');
            });

            ctx.letterSpacing = '0px';

            // Underline beneath "Design College"
            const { enter: eL, exit: xL } = this._lineP(0.00, 0.22, 2);
            const lineA = eL * (1 - xL);
            if (lineA > 0.02) {
                ctx.save();
                ctx.globalAlpha = lineA * 0.70;
                ctx.strokeStyle = ACCENT();
                ctx.lineWidth   = isMob ? 2 : 3;
                const ulY = y0 + 2 * lh + fzM * 1.12;
                const ulW = fzM * 3.4;
                ctx.beginPath();
                ctx.moveTo(x, ulY);
                ctx.lineTo(x + ulW * eL, ulY);
                ctx.stroke();
                ctx.restore();
            }
        }

        // ── Phase 1: iIDEA identity — center ────────────────────────
        _phase1(ctx, W, H) {
            const isG = gm();
            const fz  = Math.min(Math.round(W * 0.052), Math.round(H * 0.070), 56);
            const fzM = mob() ? Math.min(Math.round(W * 0.052), 24) : fz;
            const lh  = fzM * 1.08;
            const clipH = fzM * 1.30;
            const cx  = W * 0.5;
            const y0  = mob() ? Math.max(H * 0.18, 150) : Math.max(H * 0.13, 140);
            const font = `800 ${fzM}px "Rajdhani","Segoe UI",sans-serif`;
            const tagFz = Math.round(fzM * 0.22);
            const lines = ['BUILT BY INTERNATIONAL', 'INDUSTRY VETERANS'];

            const { enter: e0, exit: x0 } = this._lineP(0.24, 0.46, 0);
            if (e0 < 0.005) return;

            this._tag(ctx, '02 / INSTITUTION', cx, y0 - tagFz * 2.4, tagFz, e0 * (1 - x0), 'center');

            lines.forEach((line, i) => {
                const { enter, exit } = this._lineP(0.24, 0.46, i);
                const col = isG ? 'rgba(235,255,248,0.92)' : 'rgba(238,241,255,0.92)';
                this._revealLine(ctx, line, cx, y0 + i * lh, clipH, font, col, enter, exit, 'center');
            });
        }

        // ── Phase 3: CTA — centered, bold ───────────────────────────
        _phase3(ctx, W, H) {
            const isG = gm();
            const isMob = mob();
            const fz  = Math.min(Math.round(W * 0.058), Math.round(H * 0.082), 60);
            const fzM = isMob ? Math.min(Math.round(W * 0.073), 28) : fz;
            const lh  = fzM * 1.12;
            const clipH = fzM * 1.32;
            const cx  = W * 0.5;
            // Mobile: 0.25H, not 0.14H — the portrait leaf layer (§4.10c) hangs to
            // ~0.23H top-left and was covering the "A" of APPLICATIONS (client
            // screenshot 2026-09-07). _positionCTA mirrors this — keep them in sync.
            const y0  = isMob ? Math.max(H * 0.25, 190) : Math.max(H * 0.12, 124);
            const font = `700 ${fzM}px "Rajdhani","Segoe UI",sans-serif`;
            const tagFz = Math.round(fzM * 0.20);
            const lines = ['APPLICATIONS', 'NOW OPEN'];

            const { enter: e0, exit: x0 } = this._lineP(0.74, 1.00, 0);
            if (e0 < 0.005) return;

            this._tag(ctx, '03 / ADMISSIONS', cx, y0 - tagFz * 2.2, tagFz, e0 * (1 - x0), 'center');

            ctx.letterSpacing = isMob ? '1px' : '2px';

            lines.forEach((line, i) => {
                const { enter, exit } = this._lineP(0.74, 1.00, i);
                const isAccent = i === 1;
                const col = isAccent ? ACCENT()
                          : isG      ? 'rgba(235,255,248,0.95)'
                          :            'rgba(238,241,255,0.95)';
                this._revealLine(ctx, line, cx, y0 + i * lh, clipH, font, col, enter, exit, 'center');
            });

            ctx.letterSpacing = '0px';

            // Animated accent bar below CTA
            const { enter: eBar, exit: xBar } = this._lineP(0.74, 1.00, 1);
            const barA = eBar * (1 - xBar);
            if (barA > 0.02) {
                ctx.save();
                ctx.globalAlpha = barA * 0.7;
                ctx.strokeStyle = ACCENT();
                ctx.lineWidth   = 1.5;
                const barY = y0 + lh * 2 + fzM * 0.18;
                const bw   = fzM * 2.4;
                ctx.beginPath();
                ctx.moveTo(cx - bw * 0.5, barY);
                ctx.lineTo(cx - bw * 0.5 + bw * eBar, barY);
                ctx.stroke();
                ctx.restore();
            }
        }

        // ── Main entry point ─────────────────────────────────────────
        draw(ctx, W, H) {
            // Patch in W so _revealLine clip rect fills full width
            // (avoids passing W through every call)
            W_PLACEHOLDER = W;
            // Advance the load intro. It starts as the opening animation's dissolve
            // begins (body.loader-out, set on EVERY loader path incl. skips and the
            // failsafe) so the reveal is seen, not spent behind the overlay. The
            // no-overlay check is a belt and braces fallback if the class never lands.
            if (this.introP < 1) {
                if (!this._introT0) {
                    const b = document.body;
                    if (b.classList.contains('loaded') &&
                        (b.classList.contains('loader-out') || !document.getElementById('site-loader'))) {
                        this._introT0 = performance.now();
                    }
                } else {
                    this.introP = Math.min(1, (performance.now() - this._introT0) / this._introMs);
                }
            }
            this._skyVeil(ctx, W, H);
            this._phase0(ctx, W, H);
            this._phase1(ctx, W, H);
            this._phase3(ctx, W, H);
        }
    }

    // Module-level W that clip rects read (avoids threading W through every helper)
    let W_PLACEHOLDER = 0;

    /* ══════════════════════════════════════════════════════════════
       SYSTEM 2 — PERSPECTIVE GRID
    ══════════════════════════════════════════════════════════════ */
    class PGrid {
        constructor() { this._nodes = []; }

        resize(W, H) {
            this._W = W; this._H = H;
            this._buildNodes(W, H);
        }

        _buildNodes(W, H) {
            const rng  = mkRng(0xABCD_EF01);
            const vpx  = W * 0.5;
            const vpy  = H * 0.56;
            this._nodes = [];

            let gap = H * 0.036;
            let y   = vpy + gap;
            const hYs = [];
            while (y < H * 0.92) { hYs.push(y); gap *= 1.38; y += gap; }

            const vCount = mob() ? 8 : 14;
            const fanW   = Math.PI * 0.28;
            for (const lineY of hYs) {
                for (let i = 0; i < vCount; i++) {
                    const t  = vCount === 1 ? 0 : i / (vCount - 1) - 0.5;
                    const ang = t * fanW * 2;
                    const x  = vpx + Math.tan(ang) * (lineY - vpy);
                    if (x < -W * 0.1 || x > W * 1.1) continue;
                    this._nodes.push({ x, y: lineY, ph: rng() * Math.PI * 2, sp: 0.5 + rng() * 1.5 });
                }
            }
        }

        draw(ctx, W, H, t, sp) {
            const isG  = gm();
            const base = (isG ? 0.26 : 0.16) * (0.55 + sp * 0.45);
            const vpx  = W * 0.5;
            const vpy  = H * 0.56;
            const vCount = mob() ? 8 : 14;
            const fanW   = Math.PI * 0.28;

            ctx.save();

            // ── Corner HUD brackets ────────────────────────────────
            const sz  = mob() ? 20 : 30;
            const pad = mob() ? 12 : 18;
            ctx.globalAlpha = base * 1.8;
            ctx.strokeStyle = isG ? 'rgba(0,255,204,0.85)' : 'rgba(67,97,238,0.8)';
            ctx.lineWidth   = 1.3;
            [
                [pad, pad, 1, 1], [W - pad, pad, -1, 1],
                [pad, H - pad, 1, -1], [W - pad, H - pad, -1, -1]
            ].forEach(([cx2, cy2, sx2, sy2]) => {
                ctx.beginPath();
                ctx.moveTo(cx2 + sx2 * sz, cy2);
                ctx.lineTo(cx2, cy2);
                ctx.lineTo(cx2, cy2 + sy2 * sz);
                ctx.stroke();
            });

            ctx.restore();
        }
    }

    /* ══════════════════════════════════════════════════════════════
       SYSTEM 3 — BIRD FLOCK
       - Boids: separation / alignment / cohesion
       - Mouse dodge: avoidance force at 150px, panic inside 90px
       - Banking: tilt based on turning rate
       - Detailed shape: bezier wings + body + head + beak + tail
       - Kill: death particle burst + kill counter
    ══════════════════════════════════════════════════════════════ */
    class Birds {
        constructor(W, H) {
            this.W = W; this.H = H;
            this.list   = [];
            this.deaths = [];
            this.scores = [];
            this.bosses = [];
            this.kills  = 0;
            this.mouseX = -9999;
            this.mouseY = -9999;
            this.onKill = null;
            this._spawn();
        }

        _spawn() {
            const rng = mkRng(0xF00D_BABE);
            const n   = mob()
                ? (PERF_TIER === 0 ? 4 : 6)
                : (PERF_TIER === 0 ? 7 : PERF_TIER === 1 ? 12 : 16);
            for (let i = 0; i < n; i++) {
                const ang = rng() * Math.PI * 2;
                const spd = 0.6 + rng() * 1.0;
                this.list.push({
                    x: this.W * (0.1 + rng() * 0.8),
                    y: this.H * (0.06 + rng() * 0.44),
                    vx: Math.cos(ang) * spd,
                    vy: Math.sin(ang) * spd,
                    pvx: Math.cos(ang) * spd,  // previous vx for bank
                    pvy: Math.sin(ang) * spd,
                    phase:  rng() * Math.PI * 2,
                    size:   8 + rng() * 5,
                    bank:   0,
                    panic:  0
                });
            }
        }

        _mkBird(x, y) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 0.7 + Math.random() * 0.9;
            return {
                x, y,
                vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
                pvx: Math.cos(ang) * spd, pvy: Math.sin(ang) * spd,
                phase: Math.random() * Math.PI * 2,
                size:  8 + Math.random() * 5,
                bank:  0, panic: 0
            };
        }

        update(t, dt) {
            const { W, H, list } = this;
            const MAX_SPD  = 1.9;
            // All radii in CSS pixels — birds world is CSS pixel space.
            const KILL_R   = 44;
            const AVOID_R  = 90;
            const SENSE_R  = 160;
            // Pre-computed radius² for boid checks — avoids 3 multiplications per pair
            const SEP_R2   = 784;    // 28*28
            const ALN_R2   = 4900;   // 70*70
            const COH_R2   = 10000;  // 100*100
            const toKill   = [];

            for (let i = 0; i < list.length; i++) {
                const b = list[i];

                // ── Boid forces ──────────────────────────────────
                let sx = 0, sy = 0;
                let ax = 0, ay = 0, an = 0;
                let cx2 = 0, cy2 = 0, cn = 0;

                for (let j = 0; j < list.length; j++) {
                    if (i === j) continue;
                    const o  = list[j];
                    const dx = b.x - o.x;
                    const dy = b.y - o.y;
                    const d2 = dx * dx + dy * dy;
                    // Early exit: outside max cohesion radius — skip all 3 boid checks
                    if (d2 >= COH_R2) continue;
                    cx2 += o.x; cy2 += o.y; cn++;
                    if (d2 < ALN_R2) { ax += o.vx; ay += o.vy; an++; }
                    if (d2 < SEP_R2) { const d = Math.sqrt(d2) || 1; sx += dx / d; sy += dy / d; }
                }

                const f = 0.016;
                b.vx += sx * f * 1.6;
                b.vy += sy * f * 1.6;
                if (an) { b.vx += ((ax / an) - b.vx) * f * 0.85; b.vy += ((ay / an) - b.vy) * f * 0.85; }
                if (cn) { b.vx += (cx2 / cn - b.x) * f * 0.005;  b.vy += (cy2 / cn - b.y) * f * 0.005; }

                // ── Mouse sense + dodge + panic ──────────────────
                const mdx = b.x - this.mouseX;
                const mdy = b.y - this.mouseY;
                const md2 = mdx * mdx + mdy * mdy;
                const md  = Math.sqrt(md2) || 1;

                if (md < KILL_R) {
                    toKill.push(i);
                } else if (md < SENSE_R) {
                    // Escalating avoidance force — birds DODGE toward escape
                    const avoidStr = (1 - md / SENSE_R) * 0.18;
                    b.vx += (mdx / md) * avoidStr;
                    b.vy += (mdy / md) * avoidStr;

                    // Panic level: max inside AVOID_R, decreasing toward SENSE_R
                    const newPanic = md < AVOID_R
                        ? 1 - (md - KILL_R) / (AVOID_R - KILL_R)
                        : (1 - (md - AVOID_R) / (SENSE_R - AVOID_R)) * 0.5;
                    b.panic = Math.max(b.panic, Math.max(0, newPanic));

                    // Panic erratic: add perpendicular jitter
                    if (b.panic > 0.4) {
                        const perp = Math.sin(t * 8 + b.phase);
                        b.vx += (-mdy / md) * perp * b.panic * 0.06;
                        b.vy += ( mdx / md) * perp * b.panic * 0.06;
                    }
                }
                // Panic decay
                b.panic = Math.max(0, b.panic - 0.015 * dt);

                // ── Sky floor boundary ───────────────────────────
                const margin = 55;
                if (b.x < margin)       b.vx += 0.04;
                if (b.x > W - margin)   b.vx -= 0.04;
                if (b.y < 15)           b.vy += 0.05;
                if (b.y > H * 0.50)     b.vy -= 0.07;

                // ── Speed clamp (panic = faster) ─────────────────
                const maxSpd = MAX_SPD * (1 + b.panic * 0.8);
                const spd    = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1;
                if (spd > maxSpd) { b.vx = b.vx / spd * maxSpd; b.vy = b.vy / spd * maxSpd; }

                // ── Banking (tilt based on turn rate) ────────────
                const curAng  = Math.atan2(b.vy, b.vx);
                const prevAng = Math.atan2(b.pvy, b.pvx);
                let dAng = curAng - prevAng;
                if (dAng > Math.PI)  dAng -= Math.PI * 2;
                if (dAng < -Math.PI) dAng += Math.PI * 2;
                b.bank = b.bank * 0.82 + dAng * 7;

                b.pvx = b.vx; b.pvy = b.vy;
                b.x += b.vx * dt;
                b.y += b.vy * dt;
            }

            // Kill (reverse-splice)
            for (let k = toKill.length - 1; k >= 0; k--) {
                const idx = toKill[k];
                const b   = list[idx];
                this._burst(b.x, b.y, PERF_TIER === 0 ? 6 : 12);
                list.splice(idx, 1);
                this.kills++;
                
                // Spawn score text
                this.scores.push({ x: b.x, y: b.y, text: "+1", life: 60, age: 0 });
                
                // Spawn boss occasionally
                if (this.kills % 15 === 0 && this.bosses.length === 0) {
                    this.bosses.push({
                        x: W * 0.5, y: -50, vx: 0, vy: 0.5,
                        hp: 100, maxHp: 100, phase: 0,
                        size: mob() ? 18 : 24, state: 'enter'
                    });
                }
                
                if (this.onKill) this.onKill(this.kills);
            }

            // Respawn from edges
            const target = mob()
                ? (PERF_TIER === 0 ? 4 : 6)
                : (PERF_TIER === 0 ? 7 : PERF_TIER === 1 ? 12 : 16);
            while (this.list.length < target) {
                const side = Math.floor(Math.random() * 4);
                let nx, ny;
                if      (side === 0) { nx = Math.random() * W;   ny = -15; }
                else if (side === 1) { nx = W + 15;               ny = Math.random() * H * 0.48; }
                else if (side === 2) { nx = Math.random() * W;   ny = H * 0.46; }
                else                 { nx = -15;                  ny = Math.random() * H * 0.48; }
                this.list.push(this._mkBird(nx, ny));
            }

            // Advance death particles
            for (let i = this.deaths.length - 1; i >= 0; i--) {
                const d = this.deaths[i];
                d.age += dt * 16.67;
                if (d.age > d.life) { this.deaths.splice(i, 1); continue; }
                for (const p of d.particles) { p.x += p.vx; p.y += p.vy; p.vy += 0.04; }
            }

            // Advance scores
            for (let i = this.scores.length - 1; i >= 0; i--) {
                const s = this.scores[i];
                s.age += dt * 60;
                s.y -= dt * 30;
                if (s.age > s.life) this.scores.splice(i, 1);
            }

            // Advance bosses
            for (let i = this.bosses.length - 1; i >= 0; i--) {
                const b = this.bosses[i];
                b.phase += dt * 4;
                
                if (b.y > H * 0.2 && b.state === 'enter') b.state = 'roam';
                if (b.state === 'roam') {
                    b.vx = Math.sin(t * 1.5) * 1.8;
                    b.vy = Math.cos(t * 0.9) * 0.6;
                    if (b.x < 150) b.vx += 1.5;
                    if (b.x > W - 150) b.vx -= 1.5;
                }
                b.x += b.vx; b.y += b.vy;

                // Hit detection (Hover tracking)
                const dx = b.x - this.mouseX;
                const dy = b.y - this.mouseY;
                if (Math.hypot(dx, dy) < b.size * 2) {
                    b.hp -= dt * 75; 
                    if (Math.random() < 0.2) this._burst(b.x + (Math.random()-0.5)*20, b.y + (Math.random()-0.5)*20, 3);
                } else {
                    b.hp = Math.min(b.maxHp, b.hp + dt * 15);
                }

                if (b.hp <= 0) {
                     this._burst(b.x, b.y, 60);
                     this.scores.push({ x: b.x, y: b.y, text: "BOSS ERADICATED +50", life: 120, age: 0 });
                     this.kills += 50;
                     if (this.onKill) this.onKill(this.kills);
                     this.bosses.splice(i, 1);
                     for (const bird of this.list) bird.panic = 1.0; // Panic flock
                }
            }
        }

        // Instant tap-kill: kills birds & damages boss within radius
        tapKill(tx, ty, radius) {
            const r2 = radius * radius;
            let killed = 0;
            for (let i = this.list.length - 1; i >= 0; i--) {
                const b  = this.list[i];
                const dx = b.x - tx, dy = b.y - ty;
                if (dx*dx + dy*dy < r2) {
                    this._burst(b.x, b.y, 14);
                    this.scores.push({ x: b.x, y: b.y, text: '+1', life: 60, age: 0 });
                    this.list.splice(i, 1);
                    this.kills++;
                    killed++;
                    if (this.kills % 15 === 0 && this.bosses.length === 0) {
                        this.bosses.push({
                            x: this.W * 0.5, y: -50, vx: 0, vy: 0.5,
                            hp: 100, maxHp: 100, phase: 0,
                            size: mob() ? 18 : 24, state: 'enter'
                        });
                    }
                }
            }
            // Tap also damages bosses in range
            for (const b of this.bosses) {
                const dx = b.x - tx, dy = b.y - ty;
                if (dx*dx + dy*dy < (radius * 2.5) * (radius * 2.5)) {
                    b.hp -= 22;
                    this._burst(b.x + (Math.random()-0.5)*14, b.y + (Math.random()-0.5)*14, 4);
                }
            }
            if (killed && this.onKill) this.onKill(this.kills);
            return killed;
        }

        _burst(x, y, n = 10) {
            const particles = [];
            for (let i = 0; i < n; i++) {
                const ang = (i / n) * Math.PI * 2 + Math.random() * 0.5;
                const spd = 1.5 + Math.random() * 3;
                particles.push({
                    x, y,
                    vx: Math.cos(ang) * spd,
                    vy: Math.sin(ang) * spd - 0.5,
                    r:  0.8 + Math.random() * 1.6
                });
            }
            this.deaths.push({ particles, age: 0, life: n > 20 ? 800 : 420 });
        }

        /* ── Detailed bird shape ─────────────────────────────────────
           Body (filled teardrop) + bezier wings + head + beak + tail
        ─────────────────────────────────────────────────────────── */
        _drawBird(ctx, b, t) {
            const ang  = Math.atan2(b.vy, b.vx);
            const sz   = b.size;
            const flapSpeed = 3.6 + b.panic * 3.5;
            const flap = Math.sin(t * flapSpeed + b.phase); // -1 .. +1
            const isG  = gm();
            const baseAlpha = 0.75 + b.panic * 0.2;

            ctx.save();
            ctx.translate(b.x, b.y);
            ctx.rotate(ang);
            ctx.rotate(b.bank * 0.18);   // banking tilt

            const col    = isG ? `rgba(0,255,204,${baseAlpha})` : `rgba(215,222,255,${baseAlpha})`;

            // ── Wings (bezier) ─────────────────────────────────
            ctx.strokeStyle = col;
            ctx.lineWidth   = sz * 0.13;
            ctx.lineCap     = 'round';
            ctx.beginPath();
            // Upper wing
            ctx.moveTo(0, 0);
            ctx.bezierCurveTo(-sz * 0.22, flap * sz * 0.42, -sz * 0.52, flap * sz * 0.72, -sz * 0.74, flap * sz * 0.50);
            // Lower wing
            ctx.moveTo(0, 0);
            ctx.bezierCurveTo(-sz * 0.22, -flap * sz * 0.42, -sz * 0.52, -flap * sz * 0.72, -sz * 0.74, -flap * sz * 0.50);
            ctx.stroke();

            // Secondary wing feathers (thin, only on mid/high-tier desktop)
            if (!mob() && PERF_TIER >= 1) {
                ctx.lineWidth = sz * 0.06;
                ctx.globalAlpha = baseAlpha * 0.55;
                ctx.beginPath();
                ctx.moveTo(-sz * 0.35, flap * sz * 0.32);
                ctx.bezierCurveTo(-sz * 0.48, flap * sz * 0.55, -sz * 0.65, flap * sz * 0.60, -sz * 0.80, flap * sz * 0.38);
                ctx.moveTo(-sz * 0.35, -flap * sz * 0.32);
                ctx.bezierCurveTo(-sz * 0.48, -flap * sz * 0.55, -sz * 0.65, -flap * sz * 0.60, -sz * 0.80, -flap * sz * 0.38);
                ctx.stroke();
                ctx.globalAlpha = 1;
            }

            // ── Body (filled teardrop) ─────────────────────────
            ctx.fillStyle = col;
            ctx.lineWidth  = 0;
            ctx.beginPath();
            ctx.moveTo(sz * 0.52, 0);
            ctx.bezierCurveTo(sz * 0.30,  sz * 0.12, -sz * 0.30,  sz * 0.10, -sz * 0.46, 0);
            ctx.bezierCurveTo(-sz * 0.30, -sz * 0.10,  sz * 0.30, -sz * 0.12,  sz * 0.52, 0);
            ctx.fill();

            // ── Head ──────────────────────────────────────────
            ctx.beginPath();
            ctx.arc(sz * 0.56, 0, sz * 0.16, 0, Math.PI * 2);
            ctx.fill();

            // ── Beak ──────────────────────────────────────────
            ctx.strokeStyle = col;
            ctx.lineWidth   = sz * 0.09;
            ctx.lineCap     = 'round';
            ctx.beginPath();
            ctx.moveTo(sz * 0.70, -sz * 0.04);
            ctx.lineTo(sz * 0.88,  sz * 0.03);
            ctx.stroke();

            // ── Tail feathers ──────────────────────────────────
            ctx.lineWidth = sz * 0.08;
            ctx.beginPath();
            ctx.moveTo(-sz * 0.44, 0);
            ctx.lineTo(-sz * 0.72, -sz * 0.16);
            ctx.moveTo(-sz * 0.44, 0);
            ctx.lineTo(-sz * 0.76,  sz * 0.02);
            ctx.moveTo(-sz * 0.44, 0);
            ctx.lineTo(-sz * 0.72,  sz * 0.16);
            ctx.stroke();

            ctx.restore();
        }

        draw(ctx, W, H, t) {
            const isG = gm();
            ctx.save();

            // ── Living birds ───────────────────────────────────
            for (const b of this.list) {
                this._drawBird(ctx, b, t);
            }

            // ── Bosses — APEX DRONE ────────────────────────────
            for (const b of this.bosses) {
                const col    = isG ? '#ff0055' : '#ff3366';
                const lowHp  = b.hp < b.maxHp * 0.35;
                const flash  = lowHp && (t * 14 % 2 < 1);
                const hpR    = b.hp / b.maxHp;
                const sz     = b.size;
                ctx.save();
                ctx.translate(b.x, b.y);

                // ── 1. Outer halo (breathing) ─────────────────
                const halo = 0.12 + 0.07 * Math.sin(t * 2.8);
                ctx.beginPath();
                ctx.arc(0, 0, sz * 2.4, 0, Math.PI * 2);
                ctx.strokeStyle = flash ? 'rgba(255,255,255,0.18)' : col;
                ctx.lineWidth   = 1;
                ctx.globalAlpha = flash ? 0.5 : halo;
                ctx.stroke();
                ctx.globalAlpha = 1;

                // ── 2. Outer hex ring (slow CW rotation) ──────
                ctx.save();
                ctx.rotate(b.phase * 0.28);
                ctx.beginPath();
                for (let i = 0; i < 6; i++) {
                    const a = i * Math.PI / 3;
                    const r = sz * 1.7;
                    i === 0 ? ctx.moveTo(Math.cos(a)*r, Math.sin(a)*r)
                             : ctx.lineTo(Math.cos(a)*r, Math.sin(a)*r);
                }
                ctx.closePath();
                ctx.strokeStyle = flash ? '#ffffff' : col;
                ctx.lineWidth   = flash ? 2 : 1.4;
                ctx.globalAlpha = flash ? 0.95 : 0.55;
                ctx.stroke();
                // Vertex nodes
                for (let i = 0; i < 6; i++) {
                    const a = i * Math.PI / 3;
                    const r = sz * 1.7;
                    ctx.beginPath();
                    ctx.arc(Math.cos(a)*r, Math.sin(a)*r, 2.5, 0, Math.PI * 2);
                    ctx.fillStyle = flash ? '#ffffff' : col;
                    ctx.globalAlpha = flash ? 1 : 0.8;
                    ctx.fill();
                }
                ctx.restore();

                // ── 3. Inner hex ring (faster CCW) ────────────
                ctx.save();
                ctx.rotate(-b.phase * 0.65 + Math.PI / 6);
                ctx.beginPath();
                for (let i = 0; i < 6; i++) {
                    const a = i * Math.PI / 3;
                    const r = sz * 1.05;
                    i === 0 ? ctx.moveTo(Math.cos(a)*r, Math.sin(a)*r)
                             : ctx.lineTo(Math.cos(a)*r, Math.sin(a)*r);
                }
                ctx.closePath();
                ctx.strokeStyle = flash ? '#ffffff' : col;
                ctx.lineWidth   = 1;
                ctx.globalAlpha = flash ? 0.8 : 0.38;
                ctx.stroke();
                ctx.restore();

                // ── 4. Energy tendrils (3, pulsing) ───────────
                const tAlpha = 0.25 + 0.14 * Math.sin(t * 5.1 + b.phase);
                ctx.globalAlpha = flash ? 0.6 : tAlpha;
                ctx.strokeStyle = flash ? '#ffffff' : col;
                ctx.lineWidth   = 1;
                for (let i = 0; i < 3; i++) {
                    const a = (i / 3) * Math.PI * 2 + b.phase * 0.8;
                    const r1 = sz * 1.7;
                    const r2 = sz * 2.3 + Math.sin(t * 3.7 + i * 2.1) * sz * 0.22;
                    ctx.beginPath();
                    ctx.moveTo(Math.cos(a)*r1, Math.sin(a)*r1);
                    ctx.lineTo(Math.cos(a)*r2, Math.sin(a)*r2);
                    ctx.stroke();
                }
                ctx.globalAlpha = 1;

                // ── 5. Diamond core (spinning) ─────────────────
                ctx.save();
                ctx.rotate(Math.PI / 4 + b.phase * 0.38);
                const cs = sz * 0.58 * (1 + 0.06 * Math.sin(t * 6.1));
                ctx.beginPath();
                ctx.moveTo(0, -cs); ctx.lineTo(cs * 0.6, 0);
                ctx.lineTo(0,  cs); ctx.lineTo(-cs * 0.6, 0);
                ctx.closePath();
                ctx.fillStyle   = flash ? '#ffffff' : col;
                ctx.globalAlpha = flash ? 1 : 0.92;
                ctx.fill();
                // Inner cross lines on diamond
                ctx.strokeStyle = flash ? 'rgba(0,0,0,0.4)' : 'rgba(0,0,0,0.25)';
                ctx.lineWidth   = 0.8;
                ctx.globalAlpha = 0.5;
                ctx.beginPath();
                ctx.moveTo(0, -cs); ctx.lineTo(0, cs);
                ctx.moveTo(-cs * 0.6, 0); ctx.lineTo(cs * 0.6, 0);
                ctx.stroke();
                ctx.restore();

                // Core center pip
                ctx.beginPath();
                ctx.arc(0, 0, sz * 0.14, 0, Math.PI * 2);
                ctx.fillStyle   = flash ? '#000' : (isG ? '#000912' : '#fff');
                ctx.globalAlpha = 0.85;
                ctx.fill();
                ctx.globalAlpha = 1;

                // ── 6. Segmented HP arc (12 segments) ─────────
                const segs   = 12;
                const filled = Math.round(hpR * segs);
                const arcR   = sz * 1.95;
                const gap    = 0.18;
                ctx.lineCap  = 'round';
                ctx.lineWidth = 3;
                for (let i = 0; i < segs; i++) {
                    const sa = -Math.PI / 2 + (i / segs) * Math.PI * 2 + gap / 2;
                    const ea = -Math.PI / 2 + ((i + 1) / segs) * Math.PI * 2 - gap / 2;
                    ctx.beginPath();
                    ctx.arc(0, 0, arcR, sa, ea);
                    if (i < filled) {
                        ctx.strokeStyle = col;
                        ctx.globalAlpha = flash ? (0.5 + 0.5 * (t * 9 % 1)) : 0.88;
                    } else {
                        ctx.strokeStyle = col;
                        ctx.globalAlpha = 0.18;
                    }
                    ctx.stroke();
                }
                ctx.globalAlpha = 1;

                // ── 7. Low-HP exclamation flash ────────────────
                if (lowHp && flash) {
                    ctx.textAlign    = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.font         = `900 ${Math.round(sz * 0.42)}px "Orbitron",monospace`;
                    ctx.fillStyle    = '#ffffff';
                    ctx.globalAlpha  = 0.95;
                    ctx.fillText('!', 0, 0);
                    ctx.globalAlpha  = 1;
                    ctx.textBaseline = 'alphabetic';
                }

                ctx.restore();
            }

            // ── Dead particles — batched, no save/restore per particle ──
            if (this.deaths.length) {
                const partCol = isG ? '#00ffcc' : '#ff6677';
                ctx.save();
                ctx.strokeStyle = partCol;
                ctx.lineCap = 'round';
                for (const d of this.deaths) {
                    const progress = d.age / d.life;
                    const pA = (1 - progress) * 0.88;
                    if (pA < 0.02) continue;
                    ctx.globalAlpha = pA;
                    ctx.lineWidth = Math.max(0.3, 1.2 * (1 - progress));
                    ctx.beginPath();
                    for (const p of d.particles) {
                        // Compute endpoints via unit vector — no translate/rotate needed
                        const spd = Math.sqrt(p.vx * p.vx + p.vy * p.vy) || 1;
                        const ux = p.vx / spd, uy = p.vy / spd;
                        const len = p.r * 2;
                        ctx.moveTo(p.x - ux * len, p.y - uy * len);
                        ctx.lineTo(p.x + ux * len, p.y + uy * len);
                    }
                    ctx.stroke();
                }
                ctx.restore();
            }

            // ── Floating Scores ────────────────────────────────
            ctx.textAlign = 'center';
            ctx.font = '900 24px "Inter", sans-serif';
            ctx.fillStyle = isG ? '#00ffcc' : '#4361ee';
            for (const s of this.scores) {
                const a = Math.max(0, 1 - (s.age / s.life));
                if (a < 0.02) continue;
                ctx.globalAlpha = a;
                ctx.fillText(s.text, s.x, s.y);
            }

            ctx.restore();
        }
    }

    /* ══════════════════════════════════════════════════════════════
       MAIN ENGINE
    ══════════════════════════════════════════════════════════════ */
    class PhantomGridEngine {
        constructor(container) {
            this._con    = container;
            this._raf    = null;
            this._scrollP = 0;
            this._tgtP   = 0;
            this._ts     = 0;
            this._dead   = false;
            this._W      = 0;
            this._H      = 0;

            this._cvRect       = null; // cached canvas bounding rect — updated on resize only
            this._onRes        = this._onResize.bind(this);
            this._onMouse      = this._onMouseMove.bind(this);
            this._onTouch      = this._onTouchMove.bind(this);
            this._onTouchStart = this._onTouchStart.bind(this);
            window.addEventListener('resize',      this._onRes,        { passive: true });
            window.addEventListener('mousemove',   this._onMouse,      { passive: true });
            window.addEventListener('touchmove',   this._onTouch,      { passive: true });
            window.addEventListener('touchstart',  this._onTouchStart, { passive: true });
        }

        start(hpc) {
            this._hpc = hpc;
            const section = this._con.querySelector('.hg-hero');
            if (!section) return;
            this._section = section;
            const sticky  = this._con.querySelector('.hg-sticky') || section;

            // ── Canvases — single merged canvas (grid + birds) ───
            // One GPU texture instead of two = one fewer compositor pass per frame.
            this._gameCv  = this._mkCv('hg-game-cv', sticky);
            // desynchronized: true lets the GPU present the canvas without waiting
            // for the compositor sync, reducing the chance that canvas drawing
            // stalls the main thread and delays mousemove event dispatch.
            this._gameCtx = this._gameCv.getContext('2d', { desynchronized: true });

            // ── Systems ──────────────────────────────────────────
            this._sceneText = new SceneText();
            this._pgrid     = new PGrid();

            // ── Inject text into homeCanvas mid-frame ────────────
            if (hpc) hpc.onMidFrame = (ctx, W, H) => this._sceneText.draw(ctx, W, H);

            this._resize(true);
            this._setupST();
            this._setupHUD();

            // Pause RAF when hero is not in viewport (saves GPU on long pages)
            this._visible = true;
            if ('IntersectionObserver' in window) {
                this._observer = new IntersectionObserver(
                    e => { this._visible = e[0].isIntersecting; },
                    { rootMargin: '100px' }
                );
                this._observer.observe(section);
            }

            this._loop(performance.now());
        }

        _mkCv(cls, parent) {
            const cv = document.createElement('canvas');
            cv.className = cls;
            cv.setAttribute('aria-hidden', 'true');
            parent.appendChild(cv);
            return cv;
        }

        _resize(force) {
            const sticky = this._con.querySelector('.hg-sticky') || this._con.querySelector('.hg-hero');
            const W = sticky ? sticky.clientWidth  : window.innerWidth;
            const H = sticky ? sticky.clientHeight : window.innerHeight;
            if (!force && Math.abs(W - this._W) < 2 && Math.abs(H - this._H) < 2) return;
            this._W = W; this._H = H;
            DPR = _computeDPR();   // re-evaluate on every real resize (orientation / breakpoint)

            if (this._gameCv) {
                this._gameCv.width  = W * DPR; this._gameCv.height = H * DPR;
                this._gameCv.style.width = W + 'px'; this._gameCv.style.height = H + 'px';
            }

            // Birds and grid live in CSS pixel space — the context is pre-scaled
            // by DPR so 1 drawing unit = 1 CSS pixel. Using W*DPR here would place
            // birds at 2× the correct position on retina displays.
            this._pgrid.resize(W, H);
            this._birds = new Birds(W, H);
            this._birds.onKill = n => this._onKill(n);
            this._cvRect = null; // invalidate after canvas is resized/repositioned

            // Anchor the Phase-3 CTA button directly beneath the canvas-rendered
            // "APPLICATIONS / NOW OPEN" headline so they read as one group on
            // every device — the headline lives on the canvas, so the button
            // can't be a CSS sibling; we mirror the headline's layout math here.
            this._positionCTA(W, H);
        }

        // Place .hg-phase3-action just below the Phase-3 headline + accent bar.
        // Mirrors the geometry in SceneText._phase3 (textBaseline:'top').
        _positionCTA(W, H) {
            if (!W || !H) return;
            const isMob = mob();

            // ── Phase 3 — centred under "APPLICATIONS / NOW OPEN" ──
            const action = this._con.querySelector('.hg-phase3-action');
            if (action) {
                const fz = isMob
                    ? Math.min(Math.round(W * 0.073), 28)
                    : Math.min(Math.round(W * 0.058), Math.round(H * 0.082), 60);
                const y0 = isMob ? Math.max(H * 0.25, 190) : Math.max(H * 0.12, 124);
                const lh = fz * 1.12;
                const barY = y0 + lh * 2 + fz * 0.18;   // bottom of the accent bar
                const top  = Math.round(barY + fz * 1.2); // breathing room after headline
                // Set ONLY `top` (inline !important beats both CSS rules). The action
                // is a full-width flex row, so the button is centred by the layout —
                // `transform` is left entirely to GSAP (it writes it every scrub
                // frame), avoiding a positioning tug-of-war.
                action.style.setProperty('top', top + 'px', 'important');
            }

            // ── Phase 0 — left-aligned under "India's First / AAA & Mobile Game /
            // Design College" (§4.10g). Mirrors SceneText._phase0 exactly (fz, lh,
            // clipH, x, y0) so the button hangs ~0.7em off the third line on every
            // viewport. Sets ONLY top/left — transform stays GSAP's (scroll exit).
            // If _phase0's layout math changes, change this with it.
            const a0 = this._con.querySelector('.hg-phase0-action');
            if (a0) {
                const fz0   = isMob ? Math.min(Math.round(W * 0.063), 26)
                                    : Math.min(Math.round(W * 0.061), Math.round(H * 0.085), 56);
                const lh0   = fz0 * 1.18;
                const clip0 = fz0 * 1.38;
                const barW  = isMob ? 3 : 4;
                const barGap = isMob ? 9 : 14;
                const x0    = (isMob ? W * 0.04 : W * 0.07) + barW + barGap;
                const y00   = Math.max(H * 0.26, 160);
                const bottom0 = y00 + lh0 * 2 + clip0;        // bottom edge of line 3
                a0.style.setProperty('top',  Math.round(bottom0 + fz0 * 0.7) + 'px', 'important');
                a0.style.setProperty('left', Math.round(x0) + 'px', 'important');
            }
        }

        _setupST() {
            if (!window.gsap || !window.ScrollTrigger) {
                // No GSAP — fall back to static hero: panels and hint visible via CSS
                this._section.classList.add('hg-static');
                return;
            }
            const sec = this._section;

            this._st = ScrollTrigger.create({
                trigger: sec, start: 'top top', end: 'bottom bottom', scrub: true,
                onUpdate: s => { this._tgtP = s.progress; }
            });

            const left  = this._con.querySelector('.hg-panel--left');
            const right = this._con.querySelector('.hg-panel--right');
            const hint  = this._con.querySelector('.page-hero-scroll-hint');
            if (!left || !right) return;

            gsap.set(right, { autoAlpha: 0, x: 72 });
            // Card starts hidden on all viewports; it enters mid-scroll in Phase 2
            // (P≈0.48) and is never shown at rest. Mobile matches desktop.
            gsap.set(left, { autoAlpha: 0, x: -72 });
            // Hint is visible at rest (overrides the inline opacity:0 used to
            // avoid a flash before the engine boots), fades out as scroll begins
            if (hint) gsap.set(hint, { autoAlpha: 1 });

            const applyBtn = this._con.querySelector('.hg-phase3-action');
            if (applyBtn) {
                gsap.set(applyBtn, { autoAlpha: 0, y: 30, scale: 0.95 });
            }

            this._tl = gsap.timeline({
                scrollTrigger: { trigger: sec, start: 'top top', end: 'bottom bottom', scrub: 0.75 }
            });
            this._tl
                // Scroll hint: visible at rest, fades out once the user starts scrolling
                .to(hint,  { autoAlpha: 0, duration: 0.06 }, 0.06);

            this._tl
                // Panels enter in Phase 2 (0.48 - 0.72) — center is clear
                .to(left,  { autoAlpha: 1, x: 0, duration: 0.06, ease: 'power2.out' }, 0.48)
                .to(right, { autoAlpha: 1, x: 0, duration: 0.06, ease: 'power2.out' }, 0.50)
                // Both panels exit before Phase 3 CTA appears at P=0.74
                .to(right, { autoAlpha: 0, x: 72, duration: 0.06, ease: 'power2.in' }, 0.66)
                .to(left,  { autoAlpha: 0, x: -72, duration: 0.06, ease: 'power2.in' }, 0.66);

            if (applyBtn) {
                this._tl.to(applyBtn, { autoAlpha: 1, y: 0, scale: 1, duration: 0.10, ease: 'power3.out' }, 0.80)
                        .to(applyBtn, { autoAlpha: 0, y: -16, duration: 0.07, ease: 'power2.in' }, 0.94);
            }

            // Phase-0 CTA: on screen at rest — CSS runs its load intro on the inner
            // wrapper (§4.10g), so nothing is gsap.set here. Scroll owns only the
            // exit, timed with the headline's own cut-away (_lineP EXIT_S for phase 0
            // = 0.22 − 0.045 − 0.008 ≈ 0.167). Reverses on scroll-back like the headline.
            const cta0 = this._con.querySelector('.hg-phase0-action');
            if (cta0) {
                this._tl.to(cta0, { autoAlpha: 0, y: -14, duration: 0.05, ease: 'power2.in' }, 0.155);
            }

            this._tl.set({}, {}, 1.0);
        }

        _setupHUD() {
            this._coordEl = this._con.querySelector('#hud-coord');
            this._killEl  = this._con.querySelector('#hud-kills');
            this._lat = 22.7196;
            this._lon = 75.8577;
            // Show touch hint on mobile, hover hint on desktop
            const tip = this._con.querySelector('.hg-hud-kills-tip');
            if (tip) tip.textContent = mob() ? 'tap enemies' : 'hover birds';
        }

        _onKill(n) {
            if (this._killEl) {
                this._killEl.textContent = String(n).padStart(3, '0');
                this._killEl.classList.add('hg-hud-flash');
                setTimeout(() => this._killEl?.classList.remove('hg-hud-flash'), 280);
            }
        }

        _onMouseMove(e) {
            if (!this._birds || !this._gameCv) return;
            // Cache the rect — getBoundingClientRect() forces a layout reflow.
            // Calling it on every mousemove (100–300 Hz) causes severe jank.
            // The canvas only moves on resize, so one read per resize is enough.
            if (!this._cvRect) this._cvRect = this._gameCv.getBoundingClientRect();
            this._birds.mouseX = e.clientX - this._cvRect.left;
            this._birds.mouseY = e.clientY - this._cvRect.top;
        }

        _onTouchMove(e) {
            if (!this._birds || !this._gameCv || !e.touches[0]) return;
            if (!this._cvRect) this._cvRect = this._gameCv.getBoundingClientRect();
            this._birds.mouseX = e.touches[0].clientX - this._cvRect.left;
            this._birds.mouseY = e.touches[0].clientY - this._cvRect.top;
        }

        _onTouchStart(e) {
            if (!this._birds || !this._gameCv || !e.touches[0]) return;
            if (!this._cvRect) this._cvRect = this._gameCv.getBoundingClientRect();
            const tx = e.touches[0].clientX - this._cvRect.left;
            const ty = e.touches[0].clientY - this._cvRect.top;
            // Update aim position immediately on tap
            this._birds.mouseX = tx;
            this._birds.mouseY = ty;
            // Tap-to-kill: 72px radius on mobile
            const killed = this._birds.tapKill(tx, ty, 72);
            // Spawn tap ripple for visual feedback
            if (!this._tapRipples) this._tapRipples = [];
            this._tapRipples.push({ x: tx, y: ty, r: 0, maxR: 80, age: 0, life: 28, killed });
        }

        _loop(ts) {
            if (this._dead) return;
            this._raf = requestAnimationFrame(t => this._loop(t));

            // Skip rendering when hero section is scrolled off-screen
            if (!this._visible) return;

            // Keep the decorative game layer at a steady ~30fps so pointer and
            // scrolling interactions keep priority on the main thread.
            if (ts - this._ts < 32) return;

            // Update per-frame caches — one DOM/window read each instead of dozens
            _gmV  = document.body.classList.contains('game-mode');
            _mobV = window.innerWidth <= 768;

            const dt = Math.min((ts - this._ts) / 16.67, 2);
            this._ts = ts;
            const t  = ts * 0.001;

            // One smoothing constant on every viewport. Mobile used to run 0.16
            // ("snappier") on top of a 220vh hero — together they made the whole
            // journey blow past in one flick (client 2026-09-07: "scrolling is too
            // fast"). The hero is now 380vh on mobile (style.css); keep this at 0.11.
            this._scrollP += (this._tgtP - this._scrollP) * 0.11;
            this._sceneText.scrollP = this._scrollP;

            // Grid
            // Grid + Birds on a single canvas — one clear, one save/restore, one GPU texture
            const gameCtx = this._gameCtx;
            if (gameCtx && this._W) {
                gameCtx.save();
                gameCtx.scale(DPR, DPR);
                gameCtx.clearRect(0, 0, this._W, this._H);
                this._pgrid.draw(gameCtx, this._W, this._H, t, this._scrollP);
                if (this._birds) {
                    this._birds.update(t, dt);
                    this._birds.draw(gameCtx, this._W, this._H, t);
                }
                // Tap ripples (mobile touch feedback)
                if (this._tapRipples && this._tapRipples.length) {
                    const isG = _gmV;
                    for (let i = this._tapRipples.length - 1; i >= 0; i--) {
                        const rp = this._tapRipples[i];
                        rp.age++;
                        rp.r = (rp.age / rp.life) * rp.maxR;
                        const alpha = (1 - rp.age / rp.life) * 0.75;
                        if (alpha < 0.02) { this._tapRipples.splice(i, 1); continue; }
                        const col = rp.killed
                            ? (isG ? '#00ffcc' : '#4361ee')
                            : 'rgba(255,255,255,0.5)';
                        gameCtx.save();
                        gameCtx.globalAlpha = alpha;
                        gameCtx.strokeStyle = col;
                        gameCtx.lineWidth   = 2;
                        gameCtx.beginPath();
                        gameCtx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
                        gameCtx.stroke();
                        // Inner crosshair pip
                        gameCtx.lineWidth = 1;
                        gameCtx.globalAlpha = alpha * 0.7;
                        const pip = 8;
                        gameCtx.beginPath();
                        gameCtx.moveTo(rp.x - pip, rp.y); gameCtx.lineTo(rp.x + pip, rp.y);
                        gameCtx.moveTo(rp.x, rp.y - pip); gameCtx.lineTo(rp.x, rp.y + pip);
                        gameCtx.stroke();
                        gameCtx.restore();
                    }
                }
                gameCtx.restore();
            }

            // HUD coordinate drift — DOM write every 10 frames (invisible change at 60fps anyway)
            if (this._coordEl) {
                this._hudTick = ((this._hudTick || 0) + 1) % 10;
                if (this._hudTick === 0) {
                    const dlat = Math.sin(t * 0.07) * 0.0003;
                    const dlon = Math.cos(t * 0.05) * 0.0004;
                    this._coordEl.textContent =
                        `${(this._lat + dlat).toFixed(4)}°N / ${(this._lon + dlon).toFixed(4)}°E`;
                }
            }
        }

        _onResize() {
            // Skip when menu is open — overflow:hidden shifts viewport by scrollbar width
            if (document.body.classList.contains('menu-open')) return;
            this._cvRect = null; // canvas may reposition — invalidate cached rect
            clearTimeout(this._resT);
            this._resT = setTimeout(() => this._resize(false), 200);
        }

        destroy() {
            this._dead = true;
            cancelAnimationFrame(this._raf);
            if (this._observer) { this._observer.disconnect(); this._observer = null; }
            clearTimeout(this._resT);
            window.removeEventListener('resize',     this._onRes);
            window.removeEventListener('mousemove',  this._onMouse);
            window.removeEventListener('touchmove',  this._onTouch);
            window.removeEventListener('touchstart', this._onTouchStart);
            if (this._st)       { this._st.kill();       this._st       = null; }
            if (this._tl)       { this._tl.kill();       this._tl       = null; }
            if (this._headerST) { this._headerST.kill(); this._headerST = null; }
            document.querySelector('.site-header')?.classList.remove('hg-is-hero');
            if (this._hpc) this._hpc.onMidFrame = null;
            if (this._gameCv?.parentNode) this._gameCv.remove();
        }
    }

    window.PhantomGridEngine = PhantomGridEngine;
    window.HomeGameEngine    = PhantomGridEngine;
}());
