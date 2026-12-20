(function () {
'use strict';
const W$ = window.__homeWorld;
if (!W$ || !W$.cityInfo || !W$.litMat) return;
const { THREE, camera } = W$;
const V3 = THREE.Vector3;
const Q = new URLSearchParams(location.search);
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, clamp01 = x => clamp(x, 0, 1);
const smoother = t => t * t * t * (t * (t * 6 - 15) + 10);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const mod = (a, n) => ((a % n) + n) % n;
const wrapPi = a => mod(a + Math.PI, Math.PI * 2) - Math.PI;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const light = () => document.body.classList.contains('light');
const holds = W$.holds;

const ROAD_Y = 0.06, ROAD_Z = 7, WALK_Z = 10.5, LANE_Z = -3.5;
const START_X = -50, FINISH_X = 52, END_X = 70.6, WEST_X = -68;
const GATES = [
    { x: -34.5, tag: 'B.SC', name: 'B.Sc. Game Design', spec: '3 years · Class 12 entry · 20 seats' },
    { x: -6, tag: 'B.DES', name: 'B.Des. Game Design', spec: '4 years · Class 12 entry · 20 seats' },
    { x: 22, tag: 'M.DES', name: 'M.Des. Game Design', spec: '8 semesters · A degree in design, arts or technology · 20 seats' },
    { x: 40, tag: 'PGDP', name: 'PGDP Game Design', spec: '5 semesters · Any bachelor’s degree · 20 seats' }
];
const CAR = { hx: 1.3, hy: 0.48, hz: 0.62, mass: 300, vmax: 13, acc: 5.2, brake: 11, vrev: 4, racc: 3.5, roll: 0.05, drag: 0.0045,
    steer: 1.85, grip: 9, gripHand: 1.8 };
const TSIZE = { veh_auto: [1.3, 0.9, 0.7], veh_hatch: [1.95, 0.76, 0.86], veh_sedan: [2.25, 0.74, 0.9], veh_bus: [5.25, 1.6, 1.25], veh_scooter: [0.8, 0.6, 0.36] };
const IDM = { a: 2.0, b: 3.0, T: 1.2, s0: 2.0 };

let CANNON = null, loading = null;
function physics() {
    if (!loading) loading = import('https://cdn.jsdelivr.net/npm/cannon-es@0.20.0/+esm')
        .catch(() => import('https://cdn.jsdelivr.net/npm/cannon-es@0.20.0/dist/cannon-es.js'))
        .then(m => (CANNON = m))
        .catch(e => { loading = null; throw e; });
    return loading;
}

const css = document.createElement('style');
css.textContent = `
.dr-go { pointer-events: auto; display: flex; align-items: center; gap: 12px; font: inherit; color: var(--ink); cursor: pointer; text-align: left;
    background: var(--rd-plate, rgba(var(--scrim), 0.85)); border: 1px solid var(--accent); padding: 10px 14px 10px 12px; touch-action: manipulation;
    transition: background-color 0.25s, color 0.25s; }
.dr-go i { width: 0; height: 0; border: 7px solid transparent; border-left: 11px solid var(--accent); margin-right: -4px; transition: border-color 0.25s; }
.dr-go b { display: block; font-family: 'Orbitron', sans-serif; font-size: 12px; letter-spacing: 0.18em; color: var(--accent); font-weight: 700; transition: color 0.25s; }
.dr-go span { display: block; font-size: 15px; font-weight: 600; margin-top: 2px; }
.dr-go kbd, .dr kbd { font-family: 'Orbitron', sans-serif; font-size: 10px; letter-spacing: 0.08em; border: 1px solid var(--line); padding: 3px 6px 2px; color: var(--ink);
    background: rgba(var(--scrim), 0.5); }
.dr-go:hover, .dr-go:focus-visible { background: var(--accent); color: #02110f; }
.dr-go:hover b, .dr-go:focus-visible b { color: #02110f; } .dr-go:hover i, .dr-go:focus-visible i { border-left-color: #02110f; }
body.light .dr-go:hover, body.light .dr-go:focus-visible, body.light .dr-go:hover b, body.light .dr-go:focus-visible b { color: #fff; }
body.light .dr-go:hover i, body.light .dr-go:focus-visible i { border-left-color: #fff; }
body.light .dr-go b { color: var(--rd-acc, #2a3fb8); }   /* the label by day was --accent on the street, 2.17:1; the readability sheet's day accent is 6.5:1 */
.dr-go[aria-busy="true"] { cursor: progress; }
.dr-go[disabled] { opacity: 0.55; cursor: default; }
body.drive .stagebox, body.drive .g3-obj, body.drive .g3-toast, body.drive .hudgame .obj, body.drive .dr-go, body.drive .wpt { visibility: hidden !important; opacity: 0 !important; }   /* J9: the waypoint keeps the tour's frozen distance and met the count down digit */
html.drive, html.drive body { overflow: hidden; overscroll-behavior: none; }
body.drive { touch-action: none; -webkit-user-select: none; user-select: none; }
.dr { position: fixed; inset: 0; z-index: 6; pointer-events: none; visibility: hidden; opacity: 0; transition: opacity 0.45s, visibility 0s 0.45s; color: var(--ink); }
body.drive .dr { visibility: visible; opacity: 1; transition: opacity 0.45s; }
.dr-top { position: absolute; left: 50%; top: 18px; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 7px; }
/* timer, BEST line, speed readout, LEAVE and RESET float over the street: on the readability sheet's plate (text shadows retired), measured by day timer 1.0:1, BEST 1.0 to 2.2, KM/H 1.4 to 1.6, LEAVE 1.8 to 2.6 without it */
.dr-time { font-family: 'Orbitron', sans-serif; font-size: 26px; font-weight: 700; letter-spacing: 0.06em; font-variant-numeric: tabular-nums; padding: 3px 12px;
    background: var(--rd-plate, rgba(var(--scrim), 0.85)); }
.dr-best { font-family: 'Orbitron', sans-serif; font-size: 10px; letter-spacing: 0.22em; color: var(--muted); padding: 2px 10px; background: var(--rd-plate, rgba(var(--scrim), 0.85)); }
.dr-chips { display: flex; gap: 6px; }
.dr-chips u { display: block; text-decoration: none; font-family: 'Orbitron', sans-serif; font-size: 10px; letter-spacing: 0.14em; padding: 5px 8px 4px;
    border: 1px solid var(--line); background: rgba(var(--scrim), 0.55); color: var(--muted); transition: background-color 0.4s, color 0.4s, border-color 0.4s; }
.dr-chips u.on { background: var(--accent); border-color: var(--accent); color: #02110f; } body.light .dr-chips u.on { color: #fff; }
.dr-leave { position: absolute; right: 18px; top: 92px; pointer-events: auto; font-family: 'Orbitron', sans-serif; font-size: 10px; letter-spacing: 0.2em; color: var(--accent);
    background: var(--rd-plate, rgba(var(--scrim), 0.85)); border: 1px solid var(--line); padding: 9px 12px; cursor: pointer; display: flex; align-items: center; gap: 8px; touch-action: manipulation; }
.dr-leave:hover, .dr-leave:focus-visible { border-color: var(--accent); }
body.light .dr-leave, body.light .dr-speed span { color: var(--rd-acc, #2a3fb8); }
.dr-speed { position: absolute; right: 24px; bottom: 24px; text-align: right; font-family: 'Orbitron', sans-serif; padding: 8px 12px; background: var(--rd-plate, rgba(var(--scrim), 0.85)); }
.dr-speed b { display: block; font-size: 40px; font-weight: 700; line-height: 1; font-variant-numeric: tabular-nums; }
.dr-speed span { display: block; font-size: 10px; letter-spacing: 0.24em; color: var(--accent); margin-top: 6px; }
.dr-speed em { display: block; font-style: normal; font-size: 10px; letter-spacing: 0.2em; color: var(--muted); margin-top: 10px; }
.dr-hint { position: absolute; left: 50%; bottom: 24px; transform: translateX(-50%); display: flex; gap: 18px; align-items: center; white-space: nowrap;
    font-family: 'Orbitron', sans-serif; font-size: 10px; letter-spacing: 0.18em; color: var(--muted); padding: 8px 14px; background: rgba(var(--scrim), 0.5); transition: opacity 0.6s; }
.dr-hint span { display: flex; gap: 5px; align-items: center; }
.dr-hint.dim { opacity: 0.35; }
.dr-hint .dr-pad { display: none; } body.drive-pad .dr-hint .dr-pad { display: flex; } body.drive-pad .dr-hint .dr-kb { display: none; }
.dr-cp { position: absolute; left: 24px; bottom: 196px; max-width: min(420px, 80vw); padding: 8px 18px 9px 12px; border-left: 2px solid var(--accent);
    background: linear-gradient(90deg, rgba(var(--scrim), 0.78), rgba(var(--scrim), 0)); opacity: 0; transform: translateX(-12px); transition: opacity 0.4s, transform 0.4s; }
.dr-cp.on { opacity: 1; transform: none; }
.dr-cp span { display: block; font-family: 'Orbitron', sans-serif; font-size: 10px; letter-spacing: 0.24em; color: var(--accent); }
.dr-cp b { display: block; font-weight: 600; font-size: 19px; margin-top: 3px; }
.dr-cp em { display: block; font-style: normal; font-size: 15px; color: var(--muted); margin-top: 1px; }
.dr-count { position: absolute; left: 50%; top: 42%; transform: translate(-50%, -50%); font-family: 'Orbitron', sans-serif; font-weight: 700; font-size: 84px; letter-spacing: 0.04em;
    color: var(--accent); text-shadow: 0 2px 14px rgba(var(--scrim), 0.9); opacity: 0; }
.dr-end { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -46%); width: min(560px, calc(100vw - 32px)); max-height: calc(100svh - 32px); overflow: auto;
    pointer-events: auto; background: rgba(var(--scrim), 0.88); border: 1px solid var(--line); padding: 26px 28px 18px; opacity: 0; visibility: hidden;
    transition: opacity 0.45s, transform 0.45s, visibility 0s 0.45s; -webkit-backdrop-filter: blur(4px); backdrop-filter: blur(4px); }
.dr-end.on { opacity: 1; visibility: visible; transform: translate(-50%, -50%); transition: opacity 0.45s, transform 0.45s; }
.dr-end .k { font-family: 'Orbitron', sans-serif; font-size: 11px; letter-spacing: 0.24em; color: var(--accent); margin: 0 0 8px; }
.dr-end h3 { font-family: 'Orbitron', sans-serif; font-size: clamp(20px, 2.2vw, 28px); margin: 0 0 18px; line-height: 1.15; }
.dr-end .nb { display: none; margin-left: 10px; font-size: 10px; letter-spacing: 0.2em; padding: 3px 7px; border: 1px solid var(--accent); color: var(--accent); vertical-align: middle; }
.dr-end.best .nb { display: inline-block; }
.dr-res { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 0 0 20px; }
.dr-res div { border-top: 1px solid var(--line); padding-top: 8px; }
.dr-res b { display: block; font-family: 'Orbitron', sans-serif; font-size: 20px; font-variant-numeric: tabular-nums; }
.dr-res span { display: block; font-family: 'Orbitron', sans-serif; font-size: 10px; letter-spacing: 0.18em; color: var(--muted); margin-top: 4px; }
.dr-end .row { display: flex; flex-wrap: wrap; gap: 0; }
.dr-end .row2 { display: flex; flex-wrap: wrap; gap: 10px; border-top: 1px solid var(--line); padding-top: 14px; margin-top: 4px; }
.dr-end .row2 button { font-family: 'Orbitron', sans-serif; font-size: 11px; letter-spacing: 0.16em; color: var(--ink); background: none; border: 0; padding: 10px 6px;
    cursor: pointer; text-decoration: underline; text-decoration-color: var(--line); text-underline-offset: 5px; touch-action: manipulation; }
.dr-end .row2 button:hover, .dr-end .row2 button:focus-visible { color: var(--accent); text-decoration-color: var(--accent); }
.dr-touch { display: none; }
body.drive-touch .dr-touch { display: block; } body.drive-touch .dr-hint, body.drive-touch #minimap { display: none; }   /* the pad needs that corner */
.dr-touch button { position: absolute; pointer-events: auto; touch-action: none; -webkit-touch-callout: none; -webkit-user-select: none; user-select: none;
    border: 1px solid var(--line); background: rgba(var(--scrim), 0.45); color: var(--ink); font-family: 'Orbitron', sans-serif; font-size: 11px; letter-spacing: 0.16em;
    display: flex; align-items: center; justify-content: center; -webkit-tap-highlight-color: transparent; }
.dr-touch button.on { background: rgba(var(--scrim), 0.75); border-color: var(--accent); color: var(--accent); }
.dr-touch .l, .dr-touch .r { width: 76px; height: 76px; bottom: calc(18px + env(safe-area-inset-bottom)); }
.dr-touch .l { left: calc(16px + env(safe-area-inset-left)); } .dr-touch .r { left: calc(102px + env(safe-area-inset-left)); }
.dr-touch .l i, .dr-touch .r i { width: 0; height: 0; border: 12px solid transparent; }
.dr-touch .l i { border-right: 18px solid currentColor; margin-left: -14px; } .dr-touch .r i { border-left: 18px solid currentColor; margin-right: -14px; }
.dr-touch .gas { right: calc(16px + env(safe-area-inset-right)); bottom: calc(18px + env(safe-area-inset-bottom)); width: 84px; height: 112px; }
.dr-touch .brk { right: calc(110px + env(safe-area-inset-right)); bottom: calc(18px + env(safe-area-inset-bottom)); width: 72px; height: 76px; }
body.drive-touch .dr-speed { bottom: calc(146px + env(safe-area-inset-bottom)); right: calc(18px + env(safe-area-inset-right)); }
body.drive-touch .dr-speed b { font-size: 30px; }
.dr.res .dr-touch, .dr.res .dr-speed, .dr.res .dr-hint, .dr.res .dr-cp, .dr.res .dr-reset, .dr.res .dr-stuck { visibility: hidden; opacity: 0; }   /* the results panel stands alone */
.dr-stuck { position: absolute; left: 50%; top: 34%; transform: translateX(-50%); font-family: 'Orbitron', sans-serif; font-size: 11px; letter-spacing: 0.2em;
    color: var(--ink); background: rgba(var(--scrim), 0.72); border: 1px solid var(--accent); padding: 10px 14px; opacity: 0; transition: opacity 0.4s; white-space: nowrap; }
.dr-stuck.on { opacity: 1; }
.dr-reset { display: none; }
body.drive-touch .dr-reset { display: flex; position: absolute; right: calc(12px + env(safe-area-inset-right)); top: calc(64px + env(safe-area-inset-top)); pointer-events: auto;
    min-height: 44px; min-width: 64px; align-items: center; justify-content: center; font-family: 'Orbitron', sans-serif; font-size: 10px; letter-spacing: 0.2em;
    color: var(--ink); background: var(--rd-plate, rgba(var(--scrim), 0.85)); border: 1px solid var(--line); touch-action: manipulation; }
.dr-live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; }
@media (max-width: 767px) {
    .dr-top { top: calc(14px + env(safe-area-inset-top)); gap: 5px; }
    .dr-time { font-size: 22px; }
    .dr-chips u { font-size: 10px; padding: 4px 6px 3px; letter-spacing: 0.1em; }
    .dr-leave { right: calc(12px + env(safe-area-inset-right)); top: calc(12px + env(safe-area-inset-top)); padding: 10px 12px; min-height: 44px; min-width: 64px; justify-content: center; }
    .dr-leave kbd { display: none; }
    body.drive .hud.tl, body.drive .hud.tr { visibility: hidden; }   /* the day / night switch (44 px, top right, from responsive.css) would sit under LEAVE */
    .dr-cp { left: 50%; top: calc(108px + env(safe-area-inset-top)); bottom: auto; transform: translate(-50%, -8px); width: calc(100vw - 32px); text-align: center;
        border-left: 0; border-top: 2px solid var(--accent); background: rgba(var(--scrim), 0.72); padding: 8px 12px 9px; }
    .dr-cp.on { transform: translate(-50%, 0); }
    .dr-cp b { font-size: 16px; } .dr-cp em { font-size: 13px; }
    .dr-count { font-size: 64px; }
    .dr-end { padding: 20px 18px 12px; }
    .dr-res { grid-template-columns: repeat(2, 1fr); }
    .dr-end .btn { margin-right: 10px; padding: 14px 16px; }
}
@media (max-height: 480px) and (orientation: landscape) {
    .dr-top { top: 8px; gap: 4px; } .dr-time { font-size: 20px; } .dr-leave { top: 10px; }
    .dr-cp { top: 74px; } .dr-touch .gas { height: 92px; } body.drive-touch .dr-speed { bottom: calc(124px + env(safe-area-inset-bottom)); }
    /* the end panel is centred and up to 358 px tall: at 390 high it covered the timer and the programme chips (9 to 12 px) and the zone block. It starts below them
       (the timer block ends at y 73) and scrolls inside itself when the room is shorter than the content. LEAVE (top 10, right 18) printed over GRAPHICS and the
       day / night switch (31 px, both covered): neither has a job during a run, LEAVE and ESC do. */
    .dr-end { top: calc(50% + 36px); max-height: calc(100svh - 84px); padding: 14px 18px 8px; } .dr-end h3 { margin-bottom: 10px; } .dr-res { margin-bottom: 10px; }
    body.drive .hud.tr { visibility: hidden; }
}
/* the top right buttons (trophy, sound, GRAPHICS, day / night) are 377 px wide since the sound and trophy buttons joined them: below about 960 px they run under the centred
   timer (71 px at 768x1024, the timer covering the trophy button). None of them has a job during a run: LEAVE and ESC do. */
@media (max-width: 960px) { body.drive .hud.tr { visibility: hidden; } }
/* touch targets: LEAVE is 126 x 39 (the 44 px minimum was only set under 768 px wide) and the three text actions of the end panel (BACK TO THE TOUR, DRIVE AGAIN,
   FLY TO THE CAMPUS) are 34 px tall at every size */
@media (pointer: coarse) { .dr-leave { min-height: 44px; } .dr-end .row2 button { min-height: 44px; } }
/* tablets: RESET (touch only, top 64, right 12, 44 tall) sat on LEAVE, which is at top 92 from 768 px wide up (16 px of overlap at 768x1024 and 1024x768): it goes under LEAVE,
   right edges aligned. Phones and short landscape put LEAVE at top 10 to 12, so RESET at 64 is clear of it there. */
@media (min-width: 768px) and (min-height: 481px) and (pointer: coarse) { body.drive-touch .dr-reset { top: calc(144px + env(safe-area-inset-top)); right: calc(18px + env(safe-area-inset-right)); } }
@media (prefers-reduced-motion: reduce) { .dr-cp, .dr-end, .dr-chips u, .dr { transition: none; } }`;
document.head.appendChild(css);

const el = (tag, cls, html, parent = document.body) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; parent.appendChild(e); return e; };
const hudgame = document.getElementById('hudgame');
const objEl = hudgame && hudgame.querySelector('.obj');
if (!hudgame || !objEl) return;
hudgame.removeAttribute('aria-hidden');                    // the objective is real content now, with a real control under it
const mmCanvas = document.getElementById('minimap'); if (mmCanvas) mmCanvas.setAttribute('aria-hidden', 'true');
const go = document.createElement('button'); go.type = 'button'; go.className = 'dr-go';
go.innerHTML = `<i aria-hidden="true"></i><div><b>TAKE THE WHEEL</b><span>Drive there yourself</span></div>${coarse ? '' : '<kbd aria-hidden="true">E</kbd>'}`;
go.setAttribute('aria-label', 'Take the wheel: drive to the campus yourself');
if (Q.has('trial')) objEl.after(go);

const dr = el('div', 'dr', `
<div class="dr-top"><div class="dr-time">0:00.0</div><div class="dr-best">BEST <span>NONE YET</span></div>
  <div class="dr-chips">${GATES.map(g => `<u><span>${g.tag}</span></u>`).join('')}</div></div>
<button class="dr-leave" type="button">LEAVE <kbd>ESC</kbd></button>
<button class="dr-reset" type="button">RESET</button>
<div class="dr-stuck" aria-hidden="true"></div>
<div class="dr-cp"><span></span><b></b><em></em></div>
<div class="dr-count" aria-hidden="true"></div>
<div class="dr-speed"><b>0</b><span>KM/H</span><em>CONES DOWN 0</em></div>
<div class="dr-hint">
  <span class="dr-kb"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> DRIVE</span><span class="dr-kb"><kbd>SPACE</kbd> HANDBRAKE</span><span class="dr-kb"><kbd>R</kbd> LAST GATE</span>
  <span class="dr-pad">LEFT STICK STEER</span><span class="dr-pad">RT GAS</span><span class="dr-pad">LT BRAKE</span><span class="dr-pad">A HANDBRAKE</span><span class="dr-pad">Y LAST GATE</span><span class="dr-pad">B LEAVE</span>
</div>
<div class="dr-touch" aria-hidden="true"><button class="l" type="button" data-k="left"><i></i></button><button class="r" type="button" data-k="right"><i></i></button>
  <button class="brk" type="button" data-k="brake">BRAKE</button><button class="gas" type="button" data-k="gas">GAS</button></div>
<div class="dr-end" role="dialog" aria-modal="false" aria-labelledby="dr-end-h">
  <p class="k">RUN COMPLETE <span class="nb">NEW BEST</span></p>
  <h3 id="dr-end-h">You made it to campus</h3>
  <div class="dr-res"><div><b data-r="time">0:00.0</b><span>TIME</span></div><div><b data-r="best">0:00.0</b><span>BEST</span></div>
    <div><b data-r="gates">4/4</b><span>PROGRAMMES</span></div><div><b data-r="cones">0</b><span>CONES DOWN</span></div></div>
  <div class="row"><a class="btn primary" href="admissions.html" data-apply>APPLY NOW</a><a class="btn" href="assets/docs/iIDEA-Prospectus-2026-27.pdf" download>DOWNLOAD PROSPECTUS</a></div>
  <div class="row2"><button type="button" data-act="fly">FLY TO THE CAMPUS</button><button type="button" data-act="again">DRIVE AGAIN</button><button type="button" data-act="leave">BACK TO THE TOUR</button></div>
</div>
<div class="dr-live" aria-live="polite"></div>`);
const $ = s => dr.querySelector(s);
const ui = { time: $('.dr-time'), best: $('.dr-best span'), chips: [...dr.querySelectorAll('.dr-chips u')], leave: $('.dr-leave'), cp: $('.dr-cp'), count: $('.dr-count'),
    speed: $('.dr-speed b'), cones: $('.dr-speed em'), hint: $('.dr-hint'), end: $('.dr-end'), live: $('.dr-live'), stuck: $('.dr-stuck'), reset: $('.dr-reset') };
const fmt = t => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`; };
let best = null; try { const v = +localStorage.getItem('iidea_ride_best'); if (v > 0) best = v; } catch (e) {}
const say = t => { ui.live.textContent = ''; requestAnimationFrame(() => { ui.live.textContent = t; }); };

const input = { gas: 0, brake: 0, steer: 0, hand: false }, qa = { steer: 0 };
const keys = new Set(), touch = new Set();
let kbSteer = 0, device = coarse ? 'touch' : 'kb', padSeen = false, padPrev = {};
function setDevice(d) {
    if (d === device) return; device = d;
    document.body.classList.toggle('drive-touch', d === 'touch'); document.body.classList.toggle('drive-pad', d === 'pad');
}
const KEYS = { KeyW: 'gas', ArrowUp: 'gas', KeyS: 'brake', ArrowDown: 'brake', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'hand' };
const typing = e => { const t = e.target; return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); };
window.addEventListener('keydown', e => {
    if (typing(e)) return;
    if (state === 'idle') { if (e.code === 'KeyE' && !e.repeat && ctaLive()) { e.preventDefault(); start(); } return; }
    if (e.code === 'Escape') { e.preventDefault(); leave(); return; }
    if (state === 'results') return;
    if (e.code === 'KeyR' && !e.repeat) { respawn(); return; }
    const k = KEYS[e.code]; if (!k) return;
    e.preventDefault(); keys.add(k); setDevice('kb');
});
window.addEventListener('keyup', e => { const k = KEYS[e.code]; if (k) keys.delete(k); });
window.addEventListener('blur', () => { keys.clear(); touch.clear(); dr.querySelectorAll('.dr-touch button.on').forEach(b => b.classList.remove('on')); });
window.addEventListener('gamepadconnected', () => { padSeen = true; });
window.addEventListener('wheel', e => { if (state !== 'idle') e.preventDefault(); }, { passive: false });
window.addEventListener('touchmove', e => { if (state !== 'idle' && !e.target.closest('.dr-end')) e.preventDefault(); }, { passive: false });
dr.querySelectorAll('.dr-touch button').forEach(b => {
    const k = b.dataset.k;
    const on = e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) {} touch.add(k); b.classList.add('on'); setDevice('touch'); };
    const off = () => { touch.delete(k); b.classList.remove('on'); };
    b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
    b.addEventListener('contextmenu', e => e.preventDefault());
});
document.addEventListener('pointerdown', e => { if (state !== 'idle' && e.pointerType === 'touch') setDevice('touch'); }, { passive: true });
function readPad() {
    if (!padSeen || !navigator.getGamepads) return null;
    const pads = navigator.getGamepads(); let gp = null; for (const p of pads) if (p && p.connected) { gp = p; break; }
    if (!gp) return null;
    const ax = gp.axes[0] || 0, dz = 0.14, st = Math.abs(ax) > dz ? (ax - Math.sign(ax) * dz) / (1 - dz) : 0;
    const bt = i => gp.buttons[i] || { pressed: false, value: 0 };
    const r = { steer: st, gas: Math.max(bt(7).value, bt(12).pressed ? 1 : 0), brake: Math.max(bt(6).value, bt(13).pressed ? 1 : 0), hand: bt(0).pressed,
        y: bt(3).pressed, b: bt(1).pressed || bt(9).pressed };
    const edge = k => r[k] && !padPrev[k]; r.yDown = edge('y'); r.bDown = edge('b'); r.aDown = r.hand && !padPrev.hand;
    padPrev = { y: r.y, b: r.b, hand: r.hand };
    if (Math.abs(st) > 0.2 || r.gas > 0.2 || r.brake > 0.2 || r.hand || r.y || r.b) setDevice('pad');
    return r;
}
function readInput(dt) {
    const pad = readPad();
    const kt = (keys.has('right') || touch.has('right') ? 1 : 0) - (keys.has('left') || touch.has('left') ? 1 : 0);
    kbSteer = damp(kbSteer, kt, kt === 0 ? 10 : 5.5, dt);              // digital steering eased in, released faster
    input.steer = clamp(kbSteer + (pad ? pad.steer : 0) + qa.steer, -1, 1);
    input.gas = Math.max(keys.has('gas') || touch.has('gas') ? 1 : 0, pad ? pad.gas : 0);
    input.brake = Math.max(keys.has('brake') || touch.has('brake') ? 1 : 0, pad ? pad.brake : 0);
    input.hand = keys.has('hand') || !!(pad && pad.hand);
    if (pad && pad.yDown) respawn();
    if (pad && pad.bDown) leave();
}

let info = null, root = null, built = false;
let carMesh = null, carLamps = null, paintU = { value: new THREE.Color() };
const props = [];                         // { body, mesh, i, home: [x, y, z, yaw], kind }
const meshes = {};                        // instanced meshes per prop kind
const gateMeshes = [];
const course = [];                        // gantries and props: only in the world during a run, so the approved stage 01 view is untouched
const showCourse = on => course.forEach(o => { o.visible = on; });

function colorGeo(geo, hex) {
    const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, c = new THREE.Color(hex).convertSRGBToLinear(), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (g.attributes.uv) g.deleteAttribute('uv'); return g;
}
function merge(list) {
    let n = 0; for (const g of list) n += g.attributes.position.count;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3); let o = 0;
    for (const g of list) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); C.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; }
    const m = new THREE.BufferGeometry();
    m.setAttribute('position', new THREE.BufferAttribute(P, 3)); m.setAttribute('normal', new THREE.BufferAttribute(N, 3)); m.setAttribute('color', new THREE.BufferAttribute(C, 3));
    m.computeBoundingSphere(); return m;
}
const boxG = (sx, sy, sz, x, y, z, hex) => colorGeo(new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z), hex);
function coneGeo() {
    const parts = [boxG(0.4, 0.04, 0.4, 0, -0.33, 0, '#1C1C1F')];
    const bands = [[-0.31, -0.1, '#F06414'], [-0.1, -0.02, '#F2F2EE'], [-0.02, 0.1, '#F06414'], [0.1, 0.16, '#F2F2EE'], [0.16, 0.35, '#F06414']];
    const r = y => 0.165 + (0.032 - 0.165) * (y + 0.31) / 0.66;
    for (const [y0, y1, hex] of bands) {
        const h = y1 - y0, g = new THREE.CylinderGeometry(r(y1), r(y0), h, 14, 1, y1 < 0.3).translate(0, y0 + h / 2, 0);
        parts.push(colorGeo(g, hex));
    }
    return merge(parts);
}
function barricadeGeo() {                  // a 1.6 m board, red and white, on two A frames
    const parts = [];
    for (let k = 0; k < 8; k++) parts.push(boxG(0.2, 0.28, 0.04, -0.7 + k * 0.2, 0.2, 0, k % 2 ? '#F2F2EE' : '#D3321F'));
    for (const sx of [-0.62, 0.62]) for (const sz of [-1, 1]) {
        const leg = new THREE.BoxGeometry(0.05, 0.86, 0.05); leg.rotateX(sz * 0.16); leg.translate(sx, -0.04, sz * 0.07);
        parts.push(colorGeo(leg, '#2B2D33'));
    }
    return merge(parts);
}
const crateGeo = () => merge([boxG(0.6, 0.6, 0.6, 0, 0, 0, '#B48655'), boxG(0.61, 0.08, 0.61, 0, 0, 0, '#D9C29A')]);   // a carton with a tape band
const PROPS = [];
for (let x = -12; x <= 10; x += 4.4) PROPS.push(['cone', x, LANE_Z, 0]);
for (const x of [33.2, 34.6, 36, 43.4, 44.8, 46.2]) PROPS.push(['cone', x, -0.55, 0]);
PROPS.push(['bar', 38.2, -0.66, 0], ['bar', 41.2, -0.66, 0]);
for (const x of [45, 48]) PROPS.push(['cone', x, LANE_Z, 0]);
for (const [dx, dy, dz] of [[0, 0, -0.33], [0, 0, 0.33], [0, 0, 0.99], [0, 0.6, 0], [0, 0.6, 0.66], [0, 1.2, 0.33]]) PROPS.push(['crate', 55.5 + dx, LANE_Z - 0.33 + dz, dy]);

function gateTex(g, i) {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 208; const c = cv.getContext('2d');
    const accent = light() ? '#4361ee' : '#00ffcc';
    c.fillStyle = '#0d0f18'; c.fillRect(0, 0, 1024, 208);
    c.fillStyle = accent; c.fillRect(0, 0, 14, 208); c.fillRect(14, 200, 1010, 8);
    c.textBaseline = 'alphabetic'; c.fillStyle = '#ffffff';
    if (g) {
        c.font = '700 66px Orbitron, sans-serif'; c.fillText(g.name.toUpperCase(), 52, 104);
        c.fillStyle = accent; c.font = '500 28px Orbitron, sans-serif';
        c.fillText(`CHECKPOINT ${i + 1} OF 4 · ${g.spec.split(' · ')[0].toUpperCase()}`, 54, 160);
    } else {
        const logo = gateTex.logo;
        if (logo && logo.complete && logo.naturalWidth) { const h = 120, w = h * logo.naturalWidth / logo.naturalHeight; c.drawImage(logo, 52, 44, w, h); c.fillStyle = accent; c.font = '700 54px Orbitron, sans-serif'; c.fillText('CAMPUS', 52 + w + 34, 104); c.font = '500 28px Orbitron, sans-serif'; c.fillText('FINISH', 52 + w + 36, 156); }
        else { c.font = '700 66px Orbitron, sans-serif'; c.fillText('iIDEA CAMPUS', 52, 104); c.fillStyle = accent; c.font = '500 28px Orbitron, sans-serif'; c.fillText('FINISH', 54, 160); }
    }
    const t = new THREE.CanvasTexture(cv); t.anisotropy = 4; t.encoding = THREE.sRGBEncoding; return t;
}
gateTex.logo = new Image(); gateTex.logo.src = 'assets/images/idea_logo_white.svg';   // the official mark, never redrawn
let gateTheme = null;
function drawGates() {
    gateTheme = light();
    gateMeshes.forEach((m, i) => { const old = m.material.map; m.material.map = gateTex(GATES[i] || null, i); m.material.needsUpdate = true; if (old) old.dispose(); });
}
function buildVisuals() {
    root = info.root;
    const metal = W$.litMat({ rough: 0.55 });
    const gx = [...GATES.map(g => g.x), FINISH_X];
    const frame = merge([new THREE.CylinderGeometry(0.11, 0.13, 6.7, 10).translate(0, 3.35, -7.2), new THREE.CylinderGeometry(0.11, 0.13, 6.7, 10).translate(0, 3.35, 7.2),
        new THREE.BoxGeometry(0.28, 0.34, 14.8).translate(0, 6.45, 0), new THREE.BoxGeometry(0.14, 1.5, 6.7).translate(0.05, 5.55, LANE_Z)].map(g => colorGeo(g, '#363A42')));
    gx.forEach((x, i) => {
        const f = new THREE.Mesh(frame, metal); f.position.set(x, ROAD_Y - 0.06, 0); f.castShadow = f.receiveShadow = true; root.add(f);
        const b = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 1.32), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        b.rotation.y = -Math.PI / 2; b.position.set(x - 0.05, 5.55, LANE_Z); root.add(b); gateMeshes.push(b); course.push(f, b);
    });
    if (gateTex.logo.complete) drawGates(); else { drawGates(); gateTex.logo.onload = drawGates; }
    const propMat = W$.litMat({ rough: 0.62 });
    const geos = { cone: coneGeo(), bar: barricadeGeo(), crate: crateGeo() };
    for (const k in geos) {
        const n = PROPS.filter(p => p[0] === k).length;
        const im = new THREE.InstancedMesh(geos[k], propMat, n); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; root.add(im); meshes[k] = { im, n: 0 };
        course.push(im);
    }
    showCourse(false);
    const mat = W$.litMat({ rough: 0.3, vertex: { pars: 'uniform vec3 uPaint;', main: `
#ifdef USE_COLOR
  if (color.x > 0.6 && color.y > 0.4 && color.z < 0.12) vColor.xyz = uPaint;
#endif` } });
    const ob = mat.onBeforeCompile; mat.onBeforeCompile = sh => { ob(sh); sh.uniforms.uPaint = paintU; };
    paintU.value.set(light() ? '#4361ee' : '#00ffcc').convertSRGBToLinear();
    carMesh = new THREE.Mesh(info.protos.veh_auto, mat); carMesh.castShadow = carMesh.receiveShadow = true; carMesh.visible = false; root.add(carMesh);
    const lg = new THREE.BufferGeometry(), L = 100;
    const lamps = [[1.3, 0, 0.79, 0], [-1.34, -0.42, 0.5, 1], [-1.34, 0.42, 0.5, 1]];
    lg.setAttribute('position', new THREE.Float32BufferAttribute(new Array(9).fill(0), 3));
    lg.setAttribute('aDir', new THREE.Float32BufferAttribute([1, 0, 0, 1, 0, 0, 1, 0, 0], 3));
    lg.setAttribute('aMove', new THREE.Float32BufferAttribute([0, L / 2, L, 0, L / 2, L, 0, L / 2, L], 3));
    lg.setAttribute('aOff', new THREE.Float32BufferAttribute(lamps.flatMap(l => l.slice(0, 3)), 3));
    lg.setAttribute('aRed', new THREE.Float32BufferAttribute(lamps.map(l => l[3]), 1));
    carLamps = new THREE.Points(lg, info.lampMat); carLamps.frustumCulled = false; carLamps.renderOrder = 8; carMesh.add(carLamps);
    built = true;
}

let world = null, car = null, mats = null;
function buildPhysics() {
    const C = CANNON;
    world = new C.World({ gravity: new C.Vec3(0, -9.82, 0) });
    world.broadphase = new C.SAPBroadphase(world); world.broadphase.axisIndex = 0;   // the street runs along x
    world.allowSleep = true; world.solver.iterations = 8;
    const M = n => new C.Material(n);
    mats = { ground: M('ground'), wall: M('wall'), car: M('car'), prop: M('prop'), traffic: M('traffic') };
    const CM = (a, b, f, r) => world.addContactMaterial(new C.ContactMaterial(mats[a], mats[b], { friction: f, restitution: r }));
    CM('car', 'ground', 0, 0); CM('car', 'wall', 0.02, 0.2); CM('car', 'prop', 0.3, 0.12); CM('car', 'traffic', 0.05, 0.2);
    CM('prop', 'ground', 0.6, 0.12); CM('prop', 'prop', 0.5, 0.05); CM('prop', 'wall', 0.4, 0.2); CM('prop', 'traffic', 0.4, 0.12);
    const ground = new C.Body({ mass: 0, material: mats.ground, shape: new C.Plane() });
    ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0); ground.position.set(0, ROAD_Y, 0); world.addBody(ground);
    const wall = (cx, cy, cz, hx, hy, hz) => { const b = new C.Body({ mass: 0, material: mats.wall, shape: new C.Box(new C.Vec3(hx, hy, hz)) }); b.position.set(cx, cy, cz); world.addBody(b); return b; };
    wall(0, 0.8, -ROAD_Z - 0.3, 90, 0.8, 0.3); wall(0, 0.8, ROAD_Z + 0.3, 90, 0.8, 0.3); wall(0, 0.8, 0, 90, 0.8, 0.08);
    wall(WEST_X - 0.3, 0.8, -ROAD_Z / 2, 0.3, 0.8, ROAD_Z / 2 + 0.4); wall(END_X + 0.3, 0.8, -ROAD_Z / 2, 0.3, 0.8, ROAD_Z / 2 + 0.4);
    for (const [x0, x1, s, h, d] of info.lay.buildings) wall((x0 + x1) / 2, h / 2, s * (WALK_Z + d / 2), (x1 - x0) / 2, h / 2, d / 2);   // the shop blocks
    for (const t of info.traffic) {
        const [hx, hy, hz] = TSIZE[t.k] || [t.len / 2, 0.8, 0.8]; t.hx = hx; t.hz = hz; t.hy = hy;
        const b = new C.Body({ mass: 0, type: C.Body.KINEMATIC, material: mats.traffic, shape: new C.Box(new C.Vec3(hx, hy, hz)) });
        b.allowSleep = false; b.position.set(0, -50, 0); world.addBody(b); t.body = b;
    }
    car = new C.Body({ mass: CAR.mass, material: mats.car, shape: new C.Box(new C.Vec3(CAR.hx, CAR.hy, CAR.hz)), linearDamping: 0.01, angularDamping: 0.5, allowSleep: false });
    car.angularFactor.set(0, 1, 0); world.addBody(car);
    car.addEventListener('collide', e => { if (e.body && e.body.material === mats.traffic) bumps++; });
    const shapes = { cone: () => new C.Cylinder(0.032, 0.17, 0.68, 10), bar: () => new C.Box(new C.Vec3(0.8, 0.45, 0.13)), crate: () => new C.Box(new C.Vec3(0.3, 0.3, 0.3)) };
    const mass = { cone: 2.5, bar: 9, crate: 3.5 }, half = { cone: 0.34, bar: 0.45, crate: 0.3 };
    for (const [k, x, z, y] of PROPS) {
        const b = new C.Body({ mass: mass[k], material: mats.prop, shape: shapes[k](), linearDamping: 0.05, angularDamping: 0.12 });
        b.allowSleep = true; b.sleepSpeedLimit = 0.2; b.sleepTimeLimit = 0.4;
        const m = meshes[k]; props.push({ body: b, kind: k, mesh: m.im, i: m.n++, home: [x, ROAD_Y + half[k] + (y || 0) + 0.002, z] });
        world.addBody(b);
    }
    world.addEventListener('preStep', carStep);
}
function placeProps() {
    for (const p of props) { const b = p.body; b.position.set(...p.home); b.quaternion.set(0, 0, 0, 1); b.velocity.setZero(); b.angularVelocity.setZero();
        b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position); b.interpolatedQuaternion.copy(b.quaternion); b.sleep(); }
    syncProps(true);
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new V3(), _s = new V3(1, 1, 1), _e = new THREE.Euler();
function syncProps(all) {
    const dirty = new Set();
    for (const p of props) {
        const b = p.body; if (!all && b.sleepState === 2 && p.synced) continue;
        const ip = b.interpolatedPosition || b.position, iq = b.interpolatedQuaternion || b.quaternion;
        _p.set(ip.x, ip.y, ip.z); _q.set(iq.x, iq.y, iq.z, iq.w); _m.compose(_p, _q, _s); p.mesh.setMatrixAt(p.i, _m); dirty.add(p.mesh); p.synced = true;
    }
    dirty.forEach(m => { m.instanceMatrix.needsUpdate = true; });
}
function conesDown() { let n = 0; for (const p of props) if (p.kind !== 'crate') { const q = p.body.quaternion; const up = 1 - 2 * (q.x * q.x + q.z * q.z); if (up < 0.6) n++; } return n; }

let bumps = 0, accel = 0;
function onWall() {
    const C = world.contacts;
    for (let i = 0; i < C.length; i++) { const c = C[i]; if ((c.bi === car && c.bj.material === mats.wall) || (c.bj === car && c.bi.material === mats.wall)) return true; }
    return false;
}
function carStep() {
    const h = world.dt || 1 / 60, b = car, q = b.quaternion, v = b.velocity;
    const yaw = 2 * Math.atan2(q.y, q.w), fx = Math.cos(yaw), fz = -Math.sin(yaw), rx = Math.sin(yaw), rz = Math.cos(yaw);
    const vf = v.x * fx + v.z * fz, vr = v.x * rx + v.z * rz;
    const go = state === 'run', gas = go ? input.gas : 0, brk = go ? input.brake : state === 'done' ? 0.6 : 0;
    let a = 0;
    if (gas > 0) a += gas * CAR.acc * Math.max(0, 1 - Math.pow(Math.max(0, vf) / CAR.vmax, 2));
    if (brk > 0) a += vf > 0.3 ? -brk * CAR.brake : vf > -CAR.vrev && state === 'run' ? -brk * CAR.racc : 0;
    if (!go && state !== 'done') a = -vf * 6;                          // held on the line during the countdown
    a -= vf * CAR.roll + vf * Math.abs(vf) * CAR.drag;
    if (Math.abs(vf) < 0.05 && gas === 0 && brk === 0) a = -vf / h;
    v.x += fx * a * h; v.z += fz * a * h; accel = a;
    const grip = Math.min(1, (input.hand && go ? CAR.gripHand : onWall() ? CAR.gripHand * 1.5 : CAR.grip) * h);
    v.x -= rx * vr * grip; v.z -= rz * vr * grip;
    const sp = Math.abs(vf), auth = Math.max(go && (gas > 0 || brk > 0) ? 0.3 : 0, clamp01(sp / 3.5));   // some steering at walking pace
    const steerK = CAR.steer * auth * (1 - 0.4 * clamp01(sp / CAR.vmax)) * (input.hand ? 1.35 : 1);
    const target = go ? -input.steer * steerK * (vf < -0.2 ? -1 : 1) : 0;
    b.angularVelocity.y += (target - b.angularVelocity.y) * Math.min(1, 10 * h);
}

function trafficStep(dt, time) {
    const T = info.traffic, K = W$.cityKit, loops = info.loops, cx = car.position.x, cz = car.position.z, cvx = car.velocity.x, cvz = car.velocity.z;
    const byLoop = loops.map(() => []);
    for (const t of T) {
        if (t.u == null) { const a = t.im.geometry.attributes.iMove.array; t.spd = a[t.i * 3]; t.u = mod(time * t.spd + a[t.i * 3 + 1], loops[t.loop].L); t.parked = false; t.at = K.trafficAt(t.u, t.loop); t.v = t.at.v; }
        t.at = K.trafficAt(t.u, t.loop);
        if (!t.parked) byLoop[t.loop].push(t);
    }
    byLoop.forEach((list, li) => {
        const lp = loops[li], n = list.length; list.sort((a, b) => a.u - b.u);
        for (let j = 0; j < n; j++) {
            const t = list[j], lead = list[(j + 1) % n], P = t.at, v0 = t.spd * P.k;
            let gap = n > 1 ? mod(lead.at.d - P.d, lp.Lr) - lead.hx - t.hx : 1e9, vl = lead.v;
            if (state !== 'idle' && carMesh.visible) {                       // you, ahead of it on its line (straight or in a turn)
                const fx = Math.cos(P.h), fz = Math.sin(P.h), dx = cx - P.x, dz = cz - P.z, along = dx * fx + dz * fz, lat = Math.abs(dz * fx - dx * fz);
                if (along > 0 && lat < t.hz + CAR.hz + 0.15) { const g = along - t.hx - CAR.hx; if (g < gap) { gap = g; vl = Math.max(0, cvx * fx + cvz * fz); } }
            }
            let v = t.v;
            if (gap <= 0.05) v = Math.max(0, v - 12 * dt);                  // cut up: an emergency stop, never an instant one
            else {
                const ss = IDM.s0 + v * IDM.T + v * (v - vl) / (2 * Math.sqrt(IDM.a * IDM.b));
                const acc = IDM.a * (1 - Math.pow(v / Math.max(0.1, v0), 4) - Math.pow(Math.max(0, ss) / gap, 2));
                v = clamp(v + Math.max(-9, acc) * dt, 0, v0);
            }
            t.v = v;
        }
        for (const t of list) {
            t.u = mod(t.u + t.v / Math.max(t.at.k, 0.05) * dt, lp.L);
            const ph = mod(t.u - time * t.spd, lp.L), P = K.trafficAt(t.u, t.loop);
            t.im.geometry.attributes.iMove.array[t.i * 3 + 1] = ph;
            const la = info.lamps.array; for (let k = 0; k < t.ln; k++) la[(t.l0 + k) * 3 + 1] = ph;
            const b = t.body; b.position.set(P.x, ROAD_Y + t.hy, P.z); b.quaternion.setFromEuler(0, P.yaw, 0); b.velocity.set(t.v * Math.cos(P.h), 0, t.v * Math.sin(P.h));
            b.collisionResponse = true;
        }
    });
    for (const t of T) if (t.parked) { t.body.collisionResponse = false; t.body.position.set(0, -50, 0); t.body.velocity.setZero(); }
    for (const t of T) t.im.geometry.attributes.iMove.needsUpdate = true;
    info.lamps.needsUpdate = true;
}
const KEEP = W$.tier === 'full' ? 8 : 6;
function thinTraffic() {
    info.loops.forEach((lp, li) => {
        const list = info.traffic.filter(t => t.loop === li).sort((a, b) => a.u - b.u), step = Math.max(1, list.length / KEEP);
        list.forEach((t, j) => { t.parked = !(j === 0 || Math.floor(j / step) !== Math.floor((j - 1) / step)); W$.cityKit.trafficState(t, t.parked ? { hidden: true } : null); });
    });
}
function unthinTraffic() {
    info.loops.forEach((lp, li) => {
        const all = info.traffic.filter(t => t.loop === li), parked = all.filter(t => t.parked);
        for (const p of parked) {
            const act = all.filter(t => !t.parked).sort((a, b) => a.u - b.u);
            let bs = 0, bg = -1;
            for (let j = 0; j < act.length; j++) { const a = act[j], b = act[(j + 1) % act.length]; const g = mod(b.u - a.u, lp.L) || lp.L; if (g > bg) { bg = g; bs = a.u + g / 2; } }
            p.u = mod(bs, lp.L); p.parked = false; W$.cityKit.trafficState(p, null);
        }
    });
}
function trafficRelease(time) {
    unthinTraffic();
    for (const t of info.traffic) {                                       // write the rejoined phases once, then hand back to the shader
        const L = info.loops[t.loop].L, ph = mod(t.u - time * t.spd, L); t.im.geometry.attributes.iMove.array[t.i * 3 + 1] = ph;
        const la = info.lamps.array; for (let k = 0; k < t.ln; k++) la[(t.l0 + k) * 3 + 1] = ph;
        t.im.geometry.attributes.iMove.needsUpdate = true;
        t.u = null; if (t.body) t.body.position.set(0, -50, 0);
    }
    info.lamps.needsUpdate = true;
}
function clearSpot(x, z) {
    for (const t of info.traffic) {
        if (t.parked || t.u == null) continue;
        for (let g = 0; g < 6; g++) { const P = W$.cityKit.trafficAt(t.u, t.loop); if (Math.abs(P.z - z) > t.hz + CAR.hz + 0.3 || Math.abs(P.x - x) > t.hx + CAR.hx + 3) break; t.u = mod(t.u + 9 + Math.random() * 3, info.loops[t.loop].L); }
    }
}

const held = [];
function holdCrossers(time) {
    if (held.length) return;
    const side = { '-1': 0, '1': 0 };
    for (const c of info.crossers) {
        const at = c.im.geometry.attributes.iMove, a = at.array, k = c.i * 3, spd = a[k], ph = a[k + 1], Lc = a[k + 2];
        if (!(spd > 0)) continue;
        const w = W$.cityKit.walkerAt(c.im, c.i, time), z = w.z, s = z < 0 ? -1 : 1, zs = Math.abs(z) < 8.4 ? s * (7.75 + 0.45 * (side[s]++ % 3)) : z;
        c.im.getMatrixAt(c.i, _m); held.push({ c, spd, ph, Lc, s0: w.s, m: _m.clone(), zs });
        _s.setFromMatrixScale(_m); _m.makeRotationY(zs < 0 ? -Math.PI / 2 : Math.PI / 2).scale(_s).setPosition(c.x + (Math.random() - 0.5) * 1.2, 0.21, zs); _s.set(1, 1, 1);
        c.im.setMatrixAt(c.i, _m); a[k] = 0; a[k + 1] = 0; c.im.instanceMatrix.needsUpdate = true; at.needsUpdate = true;
    }
}
function releaseCrossers(time) {
    for (const h of held) {
        const { c, Lc } = h, at = c.im.geometry.attributes.iMove, a = at.array, k = c.i * 3, Ls = c.Ls, Lt = Math.PI * 0.45;
        const dist = clamp(c.dir > 0 ? h.zs + 27.5 : 27.5 - h.zs, 0, Ls), s = h.s0 > Ls + Lt ? 2 * Ls + Lt - dist : dist;   // walk on from where they stood, the way they were going
        a[k] = h.spd; a[k + 1] = mod(s - time * h.spd, Lc);
        c.im.setMatrixAt(c.i, h.m); c.im.instanceMatrix.needsUpdate = true; at.needsUpdate = true;
    }
    held.length = 0;
}

let state = 'idle', t = 0, runT = 0, gateN = 0, lastGate = -1, blendIn = 0, blendOut = 0, flying = false, prevAA = null, newBest = false;
const view = { roll: 0, rollV: 0, pitch: 0, pitchV: 0, yaw: 0 };
const cam = { pos: new V3(), tgt: new V3(), yaw: 0, ok: false };
let fromPos = new V3(), fromQ = new THREE.Quaternion(), prevX = START_X;
const ctaLive = () => go.isConnected && hudgame.style.visibility === 'visible' && +hudgame.style.opacity > 0.6 && !go.disabled;      // not on the page, no E key (see ?trial=1)

function resetCar(x, z, yaw) {
    car.position.set(x, ROAD_Y + CAR.hy + 0.003, z); car.quaternion.setFromEuler(0, yaw, 0); car.velocity.setZero(); car.angularVelocity.setZero();
    car.previousPosition.copy(car.position); car.interpolatedPosition.copy(car.position); car.interpolatedQuaternion.copy(car.quaternion);
    view.roll = view.rollV = view.pitch = view.pitchV = 0; cam.yaw = yaw; cam.ok = false; prevX = x;
}
function setGates(n) { ui.chips.forEach((c, i) => c.classList.toggle('on', i < n)); }
let cpT = 0;
function checkpoint(i) {
    const g = GATES[i]; gateN = Math.max(gateN, i + 1); lastGate = i; setGates(gateN);
    ui.cp.children[0].textContent = `CHECKPOINT ${i + 1} OF 4`; ui.cp.children[1].textContent = g.name; ui.cp.children[2].textContent = g.spec;
    ui.cp.classList.add('on'); cpT = 3.4; say(`Checkpoint ${i + 1} of 4: ${g.name}. ${g.spec.replace(/ · /g, ', ')}.`);
    const ua = navigator.userActivation;                                // haptics only on touch, only after a real tap (Chrome blocks and logs it otherwise)
    if (navigator.vibrate && device === 'touch' && (!ua || ua.hasBeenActive)) try { navigator.vibrate(12); } catch (e) {}
}
async function start() {
    if (state !== 'idle') return;
    if (!W$.cityInfo() || W$.city().state !== 'ready') return;
    state = 'loading'; go.setAttribute('aria-busy', 'true'); go.querySelector('span').textContent = 'Loading the physics';
    try { await physics(); } catch (e) { state = 'idle'; go.removeAttribute('aria-busy'); go.querySelector('span').textContent = 'Could not load, try again'; return; }
    go.removeAttribute('aria-busy'); go.querySelector('span').textContent = 'Drive there yourself';
    info = W$.cityInfo();
    if (!built) buildVisuals();
    if (!world) buildPhysics();
    W$.setProgress(W$.p); W$.mode = 'drive';
    document.documentElement.classList.add('drive'); document.body.classList.add('drive');
    document.body.classList.toggle('drive-touch', device === 'touch'); document.body.classList.toggle('drive-pad', device === 'pad');
    if (W$.aa) { try { prevAA = W$.aa(); W$.aa('msaa'); } catch (e) { prevAA = null; } }
    W$.G.uLampMax.value = 18 * (window.devicePixelRatio || 1);
    const time = W$.G.uTime.value;
    holdCrossers(time);
    placeProps(); trafficStep(0, time); thinTraffic(); clearSpot(START_X, LANE_Z); resetCar(START_X, LANE_Z, 0);
    carMesh.visible = true; showCourse(true); syncCar(0);
    runT = 0; gateN = 0; lastGate = -1; bumps = 0; newBest = false; setGates(0); ui.time.textContent = fmt(0); ui.best.textContent = best ? fmt(best) : 'NONE YET';
    ui.end.classList.remove('on', 'best'); dr.classList.remove('res'); ui.cp.classList.remove('on'); ui.hint.classList.remove('dim');
    fromPos.copy(camera.position); fromQ.copy(camera.quaternion); blendIn = reduced ? 1 : 0; blendOut = 0; flying = false;
    state = 'in'; t = 0; W$.camHook = hook;
    say('Driving. Reach the campus at the end of the road. Escape leaves.');
}
function countdown(dt) {
    t += dt; const k = Math.floor(t / 0.65), f = t / 0.65 - k;
    const txt = k < 3 ? String(3 - k) : 'GO';
    if (ui.count.textContent !== txt) ui.count.textContent = txt;
    ui.count.style.opacity = (k < 4 ? (k < 3 ? 1 - f * 0.65 : 1 - f) : 0).toFixed(3);
    if (!reduced) ui.count.style.transform = `translate(-50%, -50%) scale(${(1.08 - 0.08 * smoother(Math.min(1, f * 2))).toFixed(3)})`;
    if (k >= 3 && state === 'count') { state = 'run'; say('Go'); }
    if (k >= 4) { ui.count.style.opacity = '0'; return true; }
    return false;
}
function finish() {
    state = 'done'; t = 0; ui.hint.classList.add('dim');
    newBest = !best || runT < best; if (newBest) { best = runT; try { localStorage.setItem('iidea_ride_best', String(runT.toFixed(2))); } catch (e) {} }
    say(`Run complete in ${fmt(runT)}.`);
}
function results() {
    state = 'results';
    const r = k => ui.end.querySelector(`[data-r="${k}"]`);
    r('time').textContent = fmt(runT); r('best').textContent = fmt(best); r('gates').textContent = `${gateN}/4`; r('cones').textContent = String(conesDown());
    ui.end.classList.toggle('best', newBest); ui.end.classList.add('on'); dr.classList.add('res'); ui.cp.classList.remove('on'); cpT = 0;
    keys.clear(); touch.clear(); dr.querySelectorAll('.dr-touch button.on').forEach(b => b.classList.remove('on'));
    setTimeout(() => { const a = ui.end.querySelector('.btn.primary'); if (a && state === 'results') a.focus({ preventScroll: true }); }, 60);
}
function respawn() {
    if (state !== 'run' && state !== 'done') return;
    const x = lastGate >= 0 ? GATES[lastGate].x + 3 : START_X;
    clearSpot(x, LANE_Z); resetCar(x, LANE_Z, 0); stuckT = 0; ui.stuck.classList.remove('on');
    if (state === 'done') { state = 'run'; ui.hint.classList.remove('dim'); }
}
function leave(opts = {}) {
    if (state === 'idle' || state === 'out' || state === 'loading') return;
    ui.end.classList.remove('on'); dr.classList.remove('res'); ui.cp.classList.remove('on'); ui.count.style.opacity = '0';
    flying = !!opts.fly; state = 'out'; blendOut = reduced ? 1 : 0;
    W$.release();
    if (flying) W$.goTo((holds[2][0] + holds[2][1]) / 2, true);
    keys.clear(); touch.clear();
}
function finishLeave() {
    const time = W$.G.uTime.value;
    W$.camHook = null; W$.mode = null; state = 'idle';
    document.documentElement.classList.remove('drive'); document.body.classList.remove('drive', 'drive-touch', 'drive-pad');
    releaseCrossers(time); trafficRelease(time); placeProps(); showCourse(false); carMesh.visible = false;
    W$.G.uLampMax.value = 1e4;
    if (W$.aa && prevAA) try { W$.aa(prevAA); } catch (e) {}
    camera.clearViewOffset(); W$.resize();
    if (!flying) go.focus({ preventScroll: true });
}
ui.leave.addEventListener('click', () => leave());
ui.reset.addEventListener('click', () => respawn());
go.addEventListener('click', () => start());
ui.end.querySelector('[data-act="again"]').addEventListener('click', () => { const s = state; if (s !== 'results') return; restart(); });
ui.end.querySelector('[data-act="fly"]').addEventListener('click', () => leave({ fly: true }));
ui.end.querySelector('[data-act="leave"]').addEventListener('click', () => leave());
function restart() {
    ui.end.classList.remove('on'); dr.classList.remove('res'); placeProps(); clearSpot(START_X, LANE_Z); resetCar(START_X, LANE_Z, 0);
    runT = 0; gateN = 0; lastGate = -1; bumps = 0; newBest = false; setGates(0); ui.time.textContent = fmt(0); ui.best.textContent = best ? fmt(best) : 'NONE YET';
    ui.hint.classList.remove('dim'); state = 'count'; t = 0;
}

const _a = new V3(), _b = new V3(), _c = new V3(), _wq = new THREE.Quaternion(), _look = new THREE.Matrix4(), _up = new V3(0, 1, 0);
function syncCar(dt) {
    const ip = car.interpolatedPosition || car.position, iq = car.interpolatedQuaternion || car.quaternion;
    const yaw = 2 * Math.atan2(iq.y, iq.w);
    const vf = car.velocity.x * Math.cos(yaw) - car.velocity.z * Math.sin(yaw), w = car.angularVelocity.y;
    const rollT = clamp(CAR.roll * vf * w * 0.08, -0.06, 0.06), pitchT = clamp(accel * 0.0055, -0.04, 0.03);
    if (dt > 0) {
        const k = 9, z = 0.8;
        view.rollV += (k * k * (rollT - view.roll) - 2 * z * k * view.rollV) * dt; view.roll += view.rollV * dt;
        view.pitchV += (k * k * (pitchT - view.pitch) - 2 * z * k * view.pitchV) * dt; view.pitch += view.pitchV * dt;
    }
    carMesh.position.set(ip.x, ip.y - CAR.hy, ip.z);
    carMesh.rotation.set(view.roll, yaw, view.pitch, 'YZX');
    view.yaw = yaw;
    return vf;
}
function chasePose(dt) {
    const port = W$.view().portrait, x = carMesh.position;
    const dist = port ? 7.8 : 5.9, up = port ? 3.9 : 2.45, ahead = port ? 9 : 6;
    if (!cam.ok) cam.yaw = view.yaw;
    const dy = wrapPi(view.yaw - cam.yaw); cam.yaw += dy * (1 - Math.exp(-4.2 * dt));
    const fx = Math.cos(cam.yaw), fz = -Math.sin(cam.yaw);
    _a.set(x.x - fx * dist, x.y + up, x.z - fz * dist);
    _b.set(x.x + Math.cos(view.yaw) * ahead, x.y + 0.9, x.z - Math.sin(view.yaw) * ahead);
    if (!cam.ok) { cam.pos.copy(_a); cam.tgt.copy(_b); cam.ok = true; }
    else { cam.pos.lerp(_a, 1 - Math.exp(-8 * dt)); cam.tgt.lerp(_b, 1 - Math.exp(-12 * dt)); }
    cam.pos.z = clamp(cam.pos.z, -WALK_Z + 1.2, WALK_Z - 1.2);           // never inside a shop front
}
function driveFov() {
    const v = W$.view(), aspect = v.W / v.H;
    if (!v.portrait) return 50;
    return clamp(THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(31)) / aspect)), 50, 76);
}
const PAINT_DAY = new THREE.Color('#4361ee').convertSRGBToLinear(), PAINT_NIGHT = new THREE.Color('#00ffcc').convertSRGBToLinear();
const _cq = new THREE.Quaternion();
let speedTxt = '', conesTxt = '', stuckT = 0;
function hook(cameraRef, dt, time) {
    dt = Math.min(dt, 0.05);
    const pathPos = _c.copy(camera.position), pathQ = _wq.copy(camera.quaternion), pathFov = W$.view().fov, vw = camera.view;
    const pathOX = vw && vw.enabled ? vw.offsetX : 0, pathOY = vw && vw.enabled ? vw.offsetY : 0;
    readInput(dt);
    if (state === 'in' || state === 'count' || state === 'run' || state === 'done' || state === 'results' || state === 'out') {
        trafficStep(dt, time);
        world.step(1 / 60, dt, 4);
        syncProps(false);
    }
    const vf = syncCar(dt);
    paintU.value.lerp(light() ? PAINT_DAY : PAINT_NIGHT, 1 - Math.exp(-3 * dt));
    if (gateTheme !== light()) drawGates();
    if (state === 'in') { blendIn = Math.min(1, blendIn + dt / 1.5); if (blendIn >= 1) { state = 'count'; t = 0; } }
    if (state === 'count' || (state === 'run' && t < 3.2)) countdown(dt);
    if (state === 'run') {
        runT += dt; ui.time.textContent = fmt(runT);
        const x = car.position.x;
        GATES.forEach((g, i) => { if (i >= gateN && prevX < g.x && x >= g.x) checkpoint(i); });
        if (prevX < FINISH_X && x >= FINISH_X && gateN === 4) finish();
        if (runT > 6) ui.hint.classList.add('dim');
        prevX = x;
    }
    if (state === 'done') { t += dt; if (t > 1.3) results(); }
    stuckT = state === 'run' && (input.gas > 0 || input.brake > 0) && Math.abs(vf) < 0.6 ? stuckT + dt : 0;
    const sOn = stuckT > 1.5;
    if (sOn !== ui.stuck.classList.contains('on')) {
        ui.stuck.textContent = device === 'touch' ? 'STUCK? TAP RESET' : device === 'pad' ? 'STUCK? PRESS Y TO RESET' : 'STUCK? PRESS R TO RESET';
        ui.stuck.classList.toggle('on', sOn);
    }
    if (cpT > 0 && (cpT -= dt) <= 0) ui.cp.classList.remove('on');
    const st = String(Math.round(Math.abs(vf) * 3.6)), ct = `CONES DOWN ${conesDown()}`;
    if (st !== speedTxt) ui.speed.textContent = speedTxt = st;
    if (ct !== conesTxt) ui.cones.textContent = conesTxt = ct;
    chasePose(dt);
    let w = 1;
    if (state === 'in') w = smoother(blendIn);
    if (state === 'out') { blendOut = Math.min(1, blendOut + dt / (flying ? 1.8 : 1.2)); w = 1 - smoother(blendOut); }
    const cp = root.localToWorld(_a.copy(cam.pos)), cw = root.localToWorld(_b.copy(cam.tgt));
    _look.lookAt(cp, cw, _up); const cq = _cq.setFromRotationMatrix(_look);
    camera.position.copy(pathPos).lerp(cp, w);
    camera.quaternion.copy(pathQ).slerp(cq, w);
    const fov = pathFov + (driveFov() - pathFov) * w;
    if (Math.abs(camera.fov - fov) > 1e-3) { camera.fov = fov; camera.updateProjectionMatrix(); }
    const v = W$.view();
    camera.setViewOffset(v.W, v.H, pathOX * (1 - w), pathOY * (1 - w), v.W, v.H);
    if (state === 'out' && blendOut >= 1) finishLeave();
}

const prefetch = () => { physics().catch(() => {}); };
let fetched = false;
W$.after.push(() => {
    const ready = W$.city().state === 'ready';
    if (go.disabled === ready) go.disabled = !ready;
    if (!fetched && ready && +hudgame.style.opacity > 0.3) { fetched = true; (window.requestIdleCallback || setTimeout)(prefetch); }
    if (state === 'idle' && padSeen && ctaLive()) { const p = readPad(); if (p && p.aDown) start(); }
});
if (Q.get('drive') === '1') {
    const wait = () => { if (W$.city().state === 'ready' && W$.cityInfo()) start(); else setTimeout(wait, 200); };
    wait();
}

W$.drive = {
    start, leave, restart, respawn,
    state: () => state,
    input(o) { Object.assign(qa, o); },
    keys(list) { keys.clear(); for (const k of list || []) keys.add(k); },
    probe() {
        if (!car) return { state };
        const p = car.position, q = car.quaternion;
        return { state, x: +p.x.toFixed(2), y: +p.y.toFixed(3), z: +p.z.toFixed(2), yaw: +(2 * Math.atan2(q.y, q.w)).toFixed(3), v: +car.velocity.length().toFixed(2),
            t: +runT.toFixed(2), gates: gateN, cones: conesDown(), bumps, best,
            traffic: info.traffic.map(t => t.u == null || t.parked ? null : +t.v.toFixed(1)).filter(v => v != null),
            awake: props.filter(p => p.body.sleepState !== 2).length };
    }
};
})();
