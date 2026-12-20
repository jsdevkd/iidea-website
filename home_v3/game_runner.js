(function () {
'use strict';
const W$ = window.__homeWorld;
if (!W$ || !W$.cityInfo || !W$.litMat || !W$.realm) return;
const Q = new URLSearchParams(location.search);
if (Q.get('runner') === '0') return;
const { THREE, camera, scene } = W$;
const V3 = THREE.Vector3;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, clamp01 = x => clamp(x, 0, 1);
const smooth = t => t * t * (3 - 2 * t), smoother = t => t * t * t * (t * (t * 6 - 15) + 10);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const spring = (x, v, t, w, dt) => { const k = Math.exp(-w * dt), d = x - t, e = v + w * d; return [t + (d + e * dt) * k, (v - w * e * dt) * k]; };
const mod = (a, n) => ((a % n) + n) % n;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const light = () => document.body.classList.contains('light');
const FULL = W$.tier === 'full';
const rnd = Math.random;
const pick = a => a[Math.floor(rnd() * a.length)];

const S = 0.26;
const LEVEL = new V3(0, -2, -1500);                 // away from the realm and from the palace gate's point light
const TILE = 40, ROAD_Y = 0.06, KERB = 10.8, MEDIAN = 0.3;
const LANES = [-2.05, -5.55, -9.05], LANE_W = 3.5, NL = LANES.length, ZC = LANES[1], ONCOMING = [2.05, 5.55, 9.05];
const START_X = 10;
const PHC = W$.ph ? W$.ph.cls : null;                       // read once the game's code arrives, by which time the first frames have settled a phone's class
const RANGE = FULL ? 300 : PHC === 'C' ? 100 : PHC === 'B' ? 120 : PHC === 'A' ? 150 : 170, BEHIND = 20;
const BODY_H = 0.8;                                  // every road body is this tall, so a contact normal is never vertical
const VEH = {
    veh_auto: { hx: 1.35, hz: 0.72, mass: 300, wreck: 11, name: 'an auto', len: 1.33 },
    veh_hatch: { hx: 1.97, hz: 0.97, mass: 1000, wreck: 9, name: 'a car', len: 1.95 },
    veh_sedan: { hx: 2.27, hz: 0.98, mass: 1300, wreck: 9, name: 'a car', len: 2.25 },
    veh_bus: { hx: 5.46, hz: 1.4, mass: 9000, wreck: 6, name: 'a bus', len: 5.35 },
    veh_scooter: { hx: 0.82, hz: 0.34, mass: 140, wreck: 13, name: 'a scooter', len: 0.85 } };
const CAR = { hx: 1.38, hz: 0.72, mass: 300, acc: 6.5, brake: 11, engBrake: 2.6, vrev: 3, wMax: 1.5, gripSlip: 2.2 };
const STEER = { vLat: 4.7, up: 15, down: 22, k: 13, grip: 40, settle: 0.8, yawK: 0.5, roll: 0.0062 };
const PHYS_DT = 1 / 120;
const PAINTS = { veh_auto: ['#FFFFFF'], veh_hatch: ['#C8CCD2', '#2F3A4A', '#8E2A2A', '#E9E4D8', '#3E6B8A', '#B9B3A6', '#1E1E22'], veh_sedan: ['#E9E4D8', '#20242C', '#6B6F78', '#7A1E22'],
    veh_bus: ['#2F5DA8', '#C8402E'], veh_scooter: ['#C8CCD2', '#1F2A44', '#8E2A2A', '#E9E4D8', '#D9A42B'] };
const LAMPS = { veh_hatch: [[0, 1.93, 0.66, 0.57], [1, -1.94, 0.85, 0.69], [2, 1.9, 0.655, 0.77], [2, -1.94, 0.68, 0.69]], veh_sedan: [[0, 2.23, 0.66, 0.57], [1, -2.24, 0.855, 0.61], [2, 2.2, 0.655, 0.77], [2, -2.24, 0.735, 0.61]],
    veh_bus: [[0, 5.32, 0.635, 0.95], [1, -5.32, 0.78, 1.06], [2, 5.32, 0.63, 1.15], [2, -5.32, 1.11, 1.06]], veh_auto: [[0, 1.34, 0.79, 0], [1, -1.35, 0.56, 0.42], [2, 1.26, 0.96, 0.21], [2, -1.35, 0.665, 0.42]],
    veh_scooter: [[0, 0.67, 0.99, 0], [1, -0.84, 0.56, 0], [2, 0.64, 0.957, 0.12], [2, -0.81, 0.617, 0.1]] };
const ENDS = { vehicle: ['vehicle', 'You hit {v}'], barrier: ['barrier', 'You hit the roadworks barrier'], boom: ['barrier', 'You hit the boom gate'], train: ['barrier', 'You crossed in front of the train'],
    red: ['rule', 'You jumped a red light'], zebra: ['rule', 'You did not stop at the crossing'], school: ['rule', 'Too fast past the school'], late: ['late', 'The bell rang'], wrecked: ['wrecked', 'Your auto gave out'] };
const PROGRAMMES = [
    { tag: 'B.SC', name: 'B.Sc. Game Design', spec: '3 years · Class 12 entry · 20 seats' },
    { tag: 'B.DES', name: 'B.Des. Game Design', spec: '4 years · Class 12 entry · 20 seats' },
    { tag: 'M.DES', name: 'M.Des. Game Design', spec: '8 semesters · A degree in design, arts or technology · 20 seats' },
    { tag: 'PGDP', name: 'PGDP Game Design', spec: '5 semesters · Any bachelor’s degree · 20 seats' } ];
const cruiseOf = p => Math.min(10.5 + 1.3 * (p - 1), 17.5), PUSH = 5;
const legOf = p => Math.min(700 + 60 * (p - 1), 1000);
const bellOf = p => Math.round(legOf(p) / cruiseOf(p) * Math.max(1.45, 1.8 - 0.05 * p));
const fmtBell = b => { const m = Math.floor(b / 60), s = Math.floor(b % 60); return `${m}:${s < 10 ? '0' : ''}${s}`; };
const DISTRICT = ['Rajwada', 'Sarafa', 'Vijay Nagar', 'Palasia', 'Ring Road'];      // real names on invented streets: where each period starts
const HO = { clearFrom: 130, yieldFrom: 110, made: 40, dec: 1.83, hold: 4.4, arcMin: 6.6, departS: 2.2, controlS: 1.78 };
const CP = { key: 'iidea_road_cp', freeTo: 4, retries: 3, fade: 400, hold: 0.4, clear: 70, on: Q.get('retry') !== '0' };
const arcEase = u => { const R = 0.22, P = 1 / (1 - R); u = clamp01(u); if (u > 0.5) return 1 - arcEase(1 - u); if (u < R) { const x = u / R; return P * R * x * x * x * (1 - x / 2); } return P * (R / 2 + u - R); };

let CANNON = null, physLoading = null;
function physics() {
    if (!physLoading) physLoading = import('https://cdn.jsdelivr.net/npm/cannon-es@0.20.0/+esm')
        .catch(() => import('https://cdn.jsdelivr.net/npm/cannon-es@0.20.0/dist/cannon-es.js'))
        .then(m => (CANNON = m)).catch(e => { physLoading = null; throw e; });
    return physLoading;
}

const css = document.createElement('style');
css.textContent = `
body.runner .stagebox, body.runner .hud.tl, body.runner .hud.tr, body.runner #hudgame, body.runner .wpt, body.runner .bh-count, body.runner .g3-obj,
body.runner .g3-toast, body.runner .g3-pin, body.runner .g3-ed, body.runner .dr, body.runner .bh-layer, body.runner .eg-hud, body.runner .rail, body.runner .cue { visibility: hidden !important; opacity: 0 !important; }
body.runner .st, body.runner .st.on, body.runner .st .copy { visibility: hidden !important; }   /* the stage copy sets visible on itself, so the box alone cannot hide it */
html.runner, html.runner body { overflow: hidden; overscroll-behavior: none; }
body.runner { touch-action: none; -webkit-user-select: none; user-select: none; }
.rn-fade { position: fixed; inset: 0; z-index: 9; background: #03040a; opacity: 0; pointer-events: none; transition: opacity 0.35s; }
.rn-fade.on { opacity: 1; pointer-events: auto; }
.rn { position: fixed; inset: 0; z-index: 7; pointer-events: none; visibility: hidden; color: var(--ink); font-family: 'Orbitron', sans-serif; }
body.runner .rn { visibility: visible; }
.rn-plate { background: rgba(var(--scrim), 0.62); border: 1px solid var(--line); transition: background-color 0.8s, border-color 0.8s, color 0.8s; }
.rn-per, .rn-bell, .rn-dash b, .rn-dash > span, .rn-leave, .rn kbd, .rn-route, .rn-route u, .rn-route i { transition: color 0.8s, background-color 0.8s, border-color 0.8s; }
.rn-top { position: absolute; left: 50%; top: max(14px, env(safe-area-inset-top)); transform: translateX(-50%); text-align: center; padding: 7px 14px 8px; min-width: 190px; }
.rn-per { font-size: 10px; letter-spacing: 0.24em; color: var(--muted); }
.rn-bell { font-size: 26px; font-weight: 700; letter-spacing: 0.04em; font-variant-numeric: tabular-nums; line-height: 1.15; margin-top: 1px; }
.rn-top.low .rn-bell { color: #ff9a6b; } body.light .rn-top.low .rn-bell { color: #c2410c; }
.rn-top.made .rn-bell { font-size: 20px; line-height: 30px; margin-top: 1px; letter-spacing: 0.14em; color: var(--accent); }
.rn-bellk { font-style: normal; font-size: 10px; font-weight: 600; letter-spacing: 0.16em; color: var(--muted); margin-right: 7px; vertical-align: 0.42em; transition: color 0.8s; } .rn-top.made .rn-bellk { display: none; }
.dr-go.rn-go:not(:hover):not(:focus-visible) { background: rgba(var(--scrim), 0.94); }
.rn-route { position: relative; height: 2px; margin: 7px 2px 1px; background: var(--line); }
.rn-route u { display: block; position: absolute; left: 0; top: 0; height: 100%; width: 100%; background: var(--accent); transform-origin: left; transform: scaleX(0); }
.rn-route i { position: absolute; top: 50%; right: -1px; width: 7px; height: 7px; margin-top: -3.5px; background: var(--ink); transform: rotate(45deg); }
.rn-dash { position: absolute; right: max(16px, env(safe-area-inset-right)); bottom: max(16px, env(safe-area-inset-bottom)); text-align: right; padding: 8px 12px 9px; min-width: 96px; }
.rn-dash b { display: block; font-size: 28px; font-weight: 700; line-height: 1; font-variant-numeric: tabular-nums; }
.rn-dash > span { display: block; font-size: 10px; letter-spacing: 0.22em; color: var(--accent); margin-top: 5px; }
.rn-dash.warn b { color: #ff9a6b; } body.light .rn-dash.warn b { color: #c2410c; }
.rn-body { display: none; margin-top: 8px; font-size: 10px; letter-spacing: 0.18em; color: var(--muted); text-align: left; }
.rn-body.on { display: block; }
.rn-body i { display: block; height: 4px; margin-top: 4px; background: rgba(var(--scrim), 0.7); border: 1px solid var(--line); overflow: hidden; }
.rn-body u { display: block; height: 100%; background: var(--accent); transform-origin: left; }
.rn-body.low u { background: #ff7a45; } body.light .rn-body.low u { background: #c2410c; }
.rn-leave { position: absolute; right: max(16px, env(safe-area-inset-right)); top: max(14px, env(safe-area-inset-top)); pointer-events: auto; font-family: 'Orbitron', sans-serif; font-size: 10px; letter-spacing: 0.2em;
    color: var(--accent); padding: 10px 12px; min-height: 40px; cursor: pointer; display: flex; align-items: center; gap: 8px; touch-action: manipulation; }
.rn kbd { font-family: 'Orbitron', sans-serif; font-size: 10px; border: 1px solid var(--line); padding: 3px 6px 2px; color: var(--ink); background: rgba(var(--scrim), 0.5); }
.rn-line { position: absolute; left: 50%; bottom: max(14px, env(safe-area-inset-bottom)); transform: translateX(-50%); font-family: 'Rajdhani', system-ui, sans-serif; font-size: 18px; font-weight: 600;
    padding: 6px 14px 7px; background: rgba(var(--scrim), 0.88); border-left: 2px solid var(--accent); white-space: nowrap; max-width: calc(100vw - 24px); opacity: 0; transition: opacity 0.35s, background-color 0.8s, border-color 0.8s; }
.rn-line.on { opacity: 1; } .rn-line.q { font-size: 14px; font-weight: 500; background: rgba(var(--scrim), 0.6); border-left-color: transparent; }
.rn-hint { position: absolute; left: max(16px, env(safe-area-inset-left)); bottom: max(16px, env(safe-area-inset-bottom)); display: flex; gap: 14px; white-space: nowrap; font-size: 10px; letter-spacing: 0.14em; color: var(--muted); padding: 8px 12px; transition: opacity 0.8s; }
.rn-hint span { display: flex; gap: 5px; align-items: center; }
.rn-hint.dim { opacity: 0; }
.rn-hint .pad { display: none; } body.rn-pad .rn-hint .pad { display: flex; } body.rn-pad .rn-hint .kb { display: none; }
body.rn-touch .rn-hint { display: none; }
.rn-count { position: absolute; left: 50%; top: 38%; transform: translate(-50%, -50%); font-size: 96px; line-height: 1.1; font-weight: 700; color: var(--accent); opacity: 0; padding: 2px 30px 6px; background: rgba(var(--scrim), 0.96); border: 1px solid var(--line); }
.rn-pause { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); padding: 14px 20px; font-size: 12px; letter-spacing: 0.22em; display: none; text-align: center; }
.rn-pause.on { display: block; } .rn-pause span { display: block; font-size: 10px; color: var(--muted); margin-top: 6px; letter-spacing: 0.16em; }
.rn-pads { display: none; } body.rn-touch .rn-pads { display: flex; }
.rn-pads { position: absolute; left: 50%; bottom: max(16px, env(safe-area-inset-bottom)); transform: translateX(-50%); gap: 8px; transition: opacity 0.35s; }
body.rn-stop .rn-pads, body.rn-stop .rn-thumb, body.rn-stop .rn-hint { opacity: 0; visibility: hidden; }   /* the game has the wheel: nothing to press, and nothing under a resting thumb */
.rn-dash { transition: opacity 0.35s, background-color 0.8s, border-color 0.8s; } body.rn-bay .rn-dash { opacity: 0; }
.rn-pads button { pointer-events: auto; touch-action: none; -webkit-touch-callout: none; -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; width: 64px; height: 52px;
    font-family: 'Orbitron', sans-serif; font-size: 10px; letter-spacing: 0.12em; color: var(--ink); background: rgba(var(--scrim), 0.5); border: 1px solid var(--line); }
.rn-pads button.on { border-color: var(--accent); color: var(--accent); background: rgba(var(--scrim), 0.78); }
.rn-thumb { position: absolute; left: 50%; bottom: calc(max(16px, env(safe-area-inset-bottom)) + 66px); transform: translateX(-50%); width: min(92vw, 420px); text-align: center; display: none;
    font-size: 10px; letter-spacing: 0.12em; line-height: 1.6; padding: 6px 10px; color: #fff; text-shadow: 0 1px 5px rgba(0, 0, 0, 0.8); transition: opacity 0.8s; }
.rn-thumb::before { content: '‹'; font-size: 16px; line-height: 1; margin-right: 10px; opacity: 0.7; vertical-align: -1px; } .rn-thumb::after { content: '›'; font-size: 16px; line-height: 1; margin-left: 10px; opacity: 0.7; vertical-align: -1px; }
body.rn-touch .rn-thumb { display: block; } .rn-thumb.dim { opacity: 0; }
/* the thumb stick (owner, 2026-12-20): no buttons on the road. A ring shows where the thumb landed, only while it is down; the dot follows the drag */
.rn-ring { position: absolute; left: 0; top: 0; width: calc(var(--r, 60px) * 2); height: calc(var(--r, 60px) * 2); border: 1px solid rgba(255, 255, 255, 0.4); border-radius: 50%; pointer-events: none; display: none; opacity: 0; transition: opacity 0.12s; will-change: transform; }
.rn-ring i { position: absolute; left: 50%; top: 50%; width: 36px; height: 36px; margin: -18px 0 0 -18px; border-radius: 50%; background: rgba(var(--scrim), 0.5); border: 1px solid var(--accent); }
body.rn-touch.rn-stick .rn-ring { display: block; } .rn-ring.on { opacity: 1; } body.light .rn-ring { border-color: rgba(15, 23, 42, 0.4); }
body.rn-stick .rn-pads, body.rn-stick .rn-chev { display: none !important; }
body.rn-stick .rn-thumb { max-width: calc(100vw - 32px); white-space: normal; } body.rn-stick .rn-thumb::before, body.rn-stick .rn-thumb::after { content: none; }
@media (prefers-reduced-motion: reduce) { .rn-ring { transition: none; } }
body.rn-replay .rn-top, body.rn-replay .rn-dash, body.rn-replay .rn-hint, body.rn-replay .rn-thumb, body.rn-replay .rn-pads { visibility: hidden; }
body.rn-ended .rn-top, body.rn-ended .rn-dash, body.rn-ended .rn-hint, body.rn-ended .rn-thumb, body.rn-ended .rn-pads, body.rn-ended .rn-leave { visibility: hidden; }   /* the run is over: nothing left to drive with */
body.rn-paused .rn-line { opacity: 0; }
.rn-end.guard, .rn-card.guard { pointer-events: none; }   /* a tap meant for something else does not land on a button that has just appeared */
body.rn-touch .rn-dash { bottom: calc(max(16px, env(safe-area-inset-bottom)) + 62px); }
body.rn-touch .rn-line { bottom: calc(max(16px, env(safe-area-inset-bottom)) + 100px); font-size: 16px; }
.rn-end { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -46%); width: min(620px, calc(100vw - 32px)); max-height: calc(100svh - 32px); overflow: auto;
    pointer-events: auto; padding: 24px 26px 16px; opacity: 0; visibility: hidden; transition: opacity 0.4s, transform 0.4s, visibility 0s 0.4s; background: rgba(var(--scrim), 0.96);
    border: 1px solid var(--line); -webkit-backdrop-filter: blur(4px); backdrop-filter: blur(4px); font-family: 'Rajdhani', system-ui, sans-serif; }
.rn-end.on { opacity: 1; visibility: visible; transform: translate(-50%, -50%); transition: opacity 0.4s, transform 0.4s; }
.rn-end .k { font-family: 'Orbitron', sans-serif; font-size: 11px; letter-spacing: 0.24em; color: var(--accent); margin: 0 0 8px; }
.rn-end .nb { display: none; margin-left: 10px; font-size: 10px; padding: 3px 7px; border: 1px solid var(--accent); }
.rn-end.best .nb { display: inline-block; }
.rn-end h3 { font-family: 'Orbitron', sans-serif; font-size: clamp(20px, 2.2vw, 27px); margin: 0 0 16px; line-height: 1.2; }
.rn-close { font-family: 'Rajdhani', system-ui, sans-serif; font-size: 18px; font-weight: 600; color: var(--muted); margin: -10px 0 14px; } .rn-close:empty { display: none; }
.rn-res { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 0 0 16px; }
.rn-res div { border-top: 1px solid var(--line); padding-top: 8px; }
.rn-res b { display: block; font-family: 'Orbitron', sans-serif; font-size: 18px; font-variant-numeric: tabular-nums; }
.rn-res span { display: block; font-family: 'Orbitron', sans-serif; font-size: 10px; letter-spacing: 0.16em; color: var(--muted); margin-top: 4px; }
.rn-end .row { display: flex; flex-wrap: wrap; }
.rn-keep { font-size: 17px; font-weight: 600; line-height: 1.25; color: var(--muted); margin: 10px 0 6px; } .rn-keep:empty { display: none; }
.rn-fresh { display: none; width: fit-content; pointer-events: auto; font-family: 'Orbitron', sans-serif; font-size: 11px; letter-spacing: 0.14em; color: var(--ink); background: var(--rd-plate, rgba(var(--scrim), 0.85)); border: 0; padding: 0 10px; min-height: 44px; margin-top: -8px; cursor: pointer; text-decoration: underline; text-decoration-color: var(--line); text-underline-offset: 5px; touch-action: manipulation; }
.rn-fresh.on { display: block; } .rn-fresh:hover, .rn-fresh:focus-visible { color: var(--accent); text-decoration-color: var(--accent); }
.rn-end .row2 { display: flex; flex-wrap: wrap; gap: 10px; border-top: 1px solid var(--line); padding-top: 12px; margin-top: 4px; }
.rn-end .row2 button { font-family: 'Orbitron', sans-serif; font-size: 11px; letter-spacing: 0.12em; color: var(--ink); background: none; border: 0; padding: 12px 6px; min-height: 44px;
    cursor: pointer; text-decoration: underline; text-decoration-color: var(--line); text-underline-offset: 5px; touch-action: manipulation; }
.rn-end .row2 button:hover, .rn-end .row2 button:focus-visible { color: var(--accent); text-decoration-color: var(--accent); }
.rn-link { font-family: 'Orbitron', sans-serif; font-size: 11px; letter-spacing: 0.12em; color: var(--ink); padding: 14px 6px; text-decoration: underline; text-decoration-color: var(--line); text-underline-offset: 5px; }
.rn-link:hover, .rn-link:focus-visible { color: var(--accent); }
.rn-card { position: absolute; right: max(24px, env(safe-area-inset-right)); top: 50%; transform: translate(12px, -50%); width: min(400px, 30vw); max-height: calc(100svh - 32px); overflow: auto; pointer-events: auto; padding: 18px 20px 12px; opacity: 0; visibility: hidden;
    transition: opacity 0.25s, transform 0.25s, visibility 0s 0.25s, background-color 0.8s, border-color 0.8s; background: rgba(var(--scrim), 0.96); border: 1px solid var(--line); -webkit-backdrop-filter: blur(4px); backdrop-filter: blur(4px); font-family: 'Rajdhani', system-ui, sans-serif; }
.rn-card.on { opacity: 1; visibility: visible; transform: translate(0, -50%); transition: opacity 0.4s, transform 0.4s, background-color 0.8s, border-color 0.8s; }
.rn-card .k { font-family: 'Orbitron', sans-serif; font-size: 11px; letter-spacing: 0.24em; color: var(--accent); margin: 0 0 8px; transition: color 0.8s; }
.rn-card h3 { font-family: 'Orbitron', sans-serif; font-size: 21px; margin: 0 0 4px; line-height: 1.2; }
.rn-card .spec { font-size: 17px; font-weight: 600; color: var(--muted); margin: 0 0 14px; max-width: none; line-height: 1.3; transition: color 0.8s; }
.rn-tot { display: none; }
.rn-pay { display: grid; grid-template-columns: 1fr auto; gap: 3px 0; margin: 0 0 12px; font-size: 16px; font-weight: 600; border-top: 1px solid var(--line); padding-top: 10px; }
.rn-pay b { font-family: 'Orbitron', sans-serif; font-size: 13px; font-variant-numeric: tabular-nums; text-align: right; align-self: center; padding-left: 16px; }
.rn-pay .tot { margin-top: 5px; padding-top: 6px; border-top: 1px solid var(--line); font-family: 'Orbitron', sans-serif; font-size: 11px; letter-spacing: 0.16em; color: var(--accent); }
.rn-pay .tot + b { margin-top: 5px; padding-top: 6px; border-top: 1px solid var(--line); font-size: 17px; color: var(--accent); }
body.runner .eg-toast { bottom: auto; top: calc(max(14px, env(safe-area-inset-top)) + 80px); }
.rn-card .row { display: flex; flex-wrap: wrap; gap: 8px; }
.rn-card .row .btn { flex: 1 1 148px; margin: 0; padding: 14px 8px; min-height: 44px; font-size: 11px; line-height: 1.2; text-align: center; white-space: nowrap; cursor: pointer; touch-action: manipulation; }
.rn-card .row button.btn { color: var(--ink); font-variant-numeric: tabular-nums; transform: translateZ(0); }
.rn-card .row button.btn:hover, .rn-card .row button.btn:focus-visible { color: var(--accent); }
.rn-dl { display: block; position: relative; width: fit-content; margin-left: auto; font-family: 'Orbitron', sans-serif; font-size: 10px; letter-spacing: 0.16em; color: var(--muted); padding: 10px 2px 22px; margin-bottom: -14px; text-decoration: underline; text-decoration-color: var(--line); text-underline-offset: 4px; touch-action: manipulation; transition: color 0.8s; }

.rn-dl:hover, .rn-dl:focus-visible { color: var(--accent); text-decoration-color: var(--accent); }
.rn-cardbar { height: 2px; background: var(--line); } .rn-cardbar u { display: block; height: 100%; background: var(--accent); transform-origin: left; transform: scaleX(0); will-change: transform; }
.rn-card.held .rn-cardbar u { background: var(--muted); }
.rn-live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; }
@media (max-width: 767px) {
    .rn-top { left: max(12px, env(safe-area-inset-left)); transform: none; text-align: left; top: max(10px, env(safe-area-inset-top)); min-width: 150px; padding: 6px 10px 7px; } .rn-bell { font-size: 22px; } .rn-top.made .rn-bell { font-size: 17px; line-height: 25px; }
    .rn-leave { right: max(12px, env(safe-area-inset-right)); top: max(10px, env(safe-area-inset-top)); min-height: 44px; } .rn-leave kbd { display: none; }
    .rn-dash, body.rn-touch .rn-dash { right: max(12px, env(safe-area-inset-right)); top: calc(max(10px, env(safe-area-inset-top)) + 54px); bottom: auto; min-width: 76px; padding: 6px 10px 7px; } .rn-dash b { font-size: 22px; } .rn-dash > span { margin-top: 3px; }
    .rn-count { font-size: 76px; padding: 0 24px 4px; }
    .rn-line { white-space: normal; width: max-content; text-align: center; }
    .rn-res { grid-template-columns: repeat(2, 1fr); }
    .rn-end { padding: 18px 16px 10px; } .rn-end .btn { margin-right: 10px; padding: 14px 16px; }
}
/* portrait: the same frame the camera calls portrait. The card stays under the auto: at most 28% of the height, its links clear of where the Brake pad was */
@media (max-aspect-ratio: 9/10) {
    .rn-card { left: max(12px, env(safe-area-inset-left)); right: max(12px, env(safe-area-inset-right)); width: auto; top: auto; bottom: max(10px, env(safe-area-inset-bottom)); transform: translate(0, 12px); padding: 10px 12px 6px; display: flex; flex-direction: column; overflow: hidden; background: rgba(var(--scrim), 0.96); -webkit-backdrop-filter: none; backdrop-filter: none; } .rn-card.on { transform: none; }
    .rn-card .k { font-size: 10px; letter-spacing: 0.18em; margin: 0 0 3px; } .rn-card h3 { font-size: 15px; margin: 0 0 1px; } .rn-card .spec { font-size: 14px; line-height: 1.2; margin: 0 0 7px; }
    .rn-tot { display: block; position: absolute; right: 12px; top: 8px; font-family: 'Orbitron', sans-serif; font-size: 11px; letter-spacing: 0.06em; font-weight: 700; color: var(--accent); font-variant-numeric: tabular-nums; transition: color 0.8s; }
    .rn-card .row { order: 2; flex-wrap: nowrap; } .rn-card .row .btn { flex: 1 1 0; } .rn-dl { order: 3; align-self: flex-end; margin: 8px 0 -26px; padding: 4px 2px 28px; z-index: 1; }   /* 44 px to tap, downward over the score rows, 8 px clear of the buttons above */
    body.rn-cardup .rn-top { opacity: 0; }   /* the card says the same thing */
    .rn-pay { order: 4; grid-template-columns: 1fr auto 1fr auto; gap: 0 12px; font-size: 14px; margin: 0 0 5px; padding-top: 3px; } .rn-pay b { font-size: 11px; padding-left: 0; } .rn-pay .tot, .rn-pay .tot + b { display: none; }
    .rn-cardbar { order: 5; }
}
@media (max-height: 480px) and (orientation: landscape) {
    .rn-line, body.rn-touch .rn-line { bottom: auto; top: 74px; font-size: 15px; padding: 4px 10px 5px; }
    .rn-top { padding: 5px 12px 6px; } .rn-bell { font-size: 19px; } .rn-top.made .rn-bell { font-size: 15px; line-height: 22px; }
    .rn-end { padding: 12px 16px 8px; } .rn-end h3 { margin-bottom: 8px; } .rn-res { margin-bottom: 8px; }
    .rn-card { padding: 8px 12px 5px; top: max(58px, env(safe-area-inset-top)); bottom: auto; right: max(12px, env(safe-area-inset-right)); left: auto; width: max(270px, 36vw); transform: translate(12px, 0); max-height: calc(100svh - 64px); } .rn-card.on { transform: none; } .rn-card .k { margin-bottom: 2px; font-size: 10px; } .rn-card h3 { font-size: 15px; margin-bottom: 0; } .rn-card .spec { font-size: 14px; line-height: 1.15; margin-bottom: 4px; } .rn-pay { font-size: 14px; gap: 0; padding-top: 4px; margin-bottom: 5px; } .rn-card .row { gap: 6px; flex-wrap: nowrap; } .rn-card .row .btn { flex: 1 1 auto; padding: 13px 4px; font-size: 10px; letter-spacing: 0.1em; } .rn-dl { margin-bottom: -7px; }
}
@media (prefers-reduced-motion: reduce) { .rn-end, .rn-card, .rn-fade, .rn-line, .rn-plate, .rn-pads { transition: none; } }
/* trophies wait for the stop and land in clear sky, the speed box gone since the wheels have stopped */
body.rn-bay .rn-dash { opacity: 0; transition: opacity 0.4s; }
body.runner .eg-toast em { display: none; }
body.rn-stop .eg-toast { left: auto; right: max(16px, env(safe-area-inset-right)); top: calc(max(14px, env(safe-area-inset-top)) + 76px); transform: translateY(8px); } body.rn-stop .eg-toast.on { transform: none; }
/* held sideways, on any device, words go above the roof, not across the auto. At the stop they go down to the road: the sky and the palace are the shot */
@media (min-aspect-ratio: 9/10) { body.rn-touch .rn-thumb { width: max-content; background: rgba(var(--scrim), 0.72); color: var(--ink); text-shadow: none; } body.rn-bay .rn-line, body.rn-touch.rn-bay .rn-line { top: auto; bottom: max(14px, env(safe-area-inset-bottom)); } }
@media (min-aspect-ratio: 9/10) and (min-height: 481px) { .rn-line, body.rn-touch .rn-line { bottom: auto; top: max(calc(max(14px, env(safe-area-inset-top)) + 72px), 21%); } body.rn-bay .rn-line, body.rn-touch.rn-bay .rn-line { top: auto; bottom: max(14px, env(safe-area-inset-bottom)); } body.rn-touch .rn-thumb { bottom: auto; top: calc(max(calc(max(14px, env(safe-area-inset-top)) + 72px), 21%) + 40px); } }
@media (max-height: 480px) and (orientation: landscape) { body.rn-touch .rn-thumb { bottom: auto; top: 106px; padding: 4px 10px; } .rn-count { font-size: 56px; top: 46%; padding: 0 20px 2px; } .rn-close { font-size: 16px; margin: -4px 0 8px; } }
@media (max-width: 379px) { body.rn-touch .rn-line { font-size: 15px; } }
@media (max-aspect-ratio: 9/10) and (max-height: 700px) { body.rn-touch .rn-line { bottom: auto; top: calc(max(10px, env(safe-area-inset-top)) + 116px); } body.rn-touch.rn-bay .rn-line { top: auto; bottom: calc(max(16px, env(safe-area-inset-bottom)) + 100px); } .rn-pay { display: none; } .rn-dl { margin: 2px 0 -8px; } }
/* day: near solid plates and dark labels, 4.5 to 1 or better */
@media (max-aspect-ratio: 9/10) { body.light.rn-touch .rn-thumb { width: max-content; background: rgba(var(--scrim), 0.72); color: var(--ink); text-shadow: none; } }   /* A6-06: upright by day the hint sits on light road, so it gets the plate the sideways hint has. By night white on the dark road already reads */
body.light .rn-plate { background: rgba(var(--scrim), 0.88); } body.light .rn-leave, body.light .rn-dash > span { color: #24358f; } body.rn-touch .rn-leave kbd { display: none; }
.rn-menu, .rn-chev, .rn-pm, .rn-pmk, .rn-pads svg { display: none; }
html.ph .rn-leave { display: none; } html.ph body:not(.rn-can) .rn-leave { display: flex; }
html.ph body.rn-can .rn-menu { display: flex; align-items: center; justify-content: center; position: absolute; right: max(12px, env(safe-area-inset-right)); top: max(8px, env(safe-area-inset-top)); width: 44px; height: 44px; padding: 0; pointer-events: auto; cursor: pointer; color: var(--ink); touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
html.ph body.rn-paused .rn-menu, html.ph body.rn-replay .rn-menu, html.ph body.rn-ended .rn-menu, html.ph body.rn-stop .rn-menu { visibility: hidden; }
/* the pause menu: three plain choices, Resume first */
html.ph .rn-pause { padding: 16px; font-size: 13px; letter-spacing: 0.2em; text-align: center; width: min(300px, calc(100vw - 48px)); background: rgba(var(--scrim), 0.96); pointer-events: auto; }
html.ph .rn-pause > span { display: none; }
html.ph .rn-pm { display: grid; gap: 8px; margin-top: 12px; }
html.ph .rn-pm button { min-height: 48px; font-family: 'Orbitron', sans-serif; font-size: 13px; letter-spacing: 0.08em; color: var(--ink); background: none; border: 1px solid var(--line); cursor: pointer; touch-action: manipulation; pointer-events: auto; -webkit-tap-highlight-color: transparent; }
html.ph .rn-pm button.pri { color: rgb(var(--scrim)); background: var(--ink); border-color: var(--ink); }
html.ph .rn-pm button { padding: 4px 8px; line-height: 1.2; }
html.ph .rn-pmk:not(:empty) { display: block; font-family: 'Rajdhani', system-ui, sans-serif; font-size: 15px; font-weight: 600; letter-spacing: 0; color: var(--muted); margin: 6px 0 0; }
/* two faint chevrons: where the thumbs go, brighter while held */
html.ph body.rn-touch .rn-chev { display: block; position: absolute; bottom: calc(env(safe-area-inset-bottom) + 106px); width: 28px; height: 48px; opacity: 0.42; pointer-events: none; transition: opacity 0.12s; }
html.ph body.rn-touch .rn-chev.on { opacity: 1; }
html.ph .rn-chev.l { left: max(12px, env(safe-area-inset-left)); } html.ph .rn-chev.r { right: max(12px, env(safe-area-inset-right)); }
html.ph .rn-chev::before { content: ''; position: absolute; top: 12px; width: 22px; height: 22px; border: solid #fff; border-width: 0 0 3px 3px; box-shadow: -1px 1px 0 rgba(0, 0, 0, 0.55); }
html.ph .rn-chev.l::before { left: 8px; transform: rotate(45deg); } html.ph .rn-chev.r::before { right: 8px; transform: rotate(-135deg); }
html.ph body.rn-stop .rn-chev, html.ph body.rn-replay .rn-chev, html.ph body.rn-ended .rn-chev, html.ph body.rn-paused .rn-chev { visibility: hidden; }
/* three jobs that look like three jobs: Brake solid, Horn small, Push outlined. The row ends where Apply ends on the tour, and clears the home bar */
html.ph .rn-pads { bottom: calc(20px + env(safe-area-inset-bottom)); gap: 19px; align-items: flex-end; }
html.ph .rn-pads button { width: 84px; height: 56px; font-size: 13px; letter-spacing: 0.06em; }
html.ph .rn-pads .brk { color: rgb(var(--scrim)); background: var(--ink); border-color: var(--ink); font-weight: 700; }
html.ph .rn-pads .push { background: rgba(var(--scrim), 0.5); border: 2px solid var(--ink); font-weight: 700; }
html.ph .rn-pads .horn { width: 44px; height: 44px; padding: 0; background: rgba(var(--scrim), 0.5); display: flex; align-items: center; justify-content: center; }
html.ph .rn-pads .horn span { display: none; } html.ph .rn-pads .horn svg { display: block; }
html.ph .rn-pads .brk.on { color: #02110f; background: var(--accent); border-color: var(--accent); }
html.ph .rn-pads .push.on { color: var(--accent); border-color: var(--accent); background: rgba(var(--scrim), 0.78); }
html.ph body.rn-touch .rn-thumb { bottom: calc(env(safe-area-inset-bottom) + 160px); }
html.ph body.rn-touch .rn-line { bottom: calc(env(safe-area-inset-bottom) + 160px); max-width: calc(100vw - 104px); white-space: normal; width: max-content; text-align: center; }
html.ph body.rn-touch:has(.rn-line.on) .rn-thumb { opacity: 0; }
html.ph body.rn-touch .rn-line { text-wrap: balance; } html.ph body.rn-paused .rn-pads { opacity: 0.25; }
/* short upright phones (most Androids with the address bar showing): the line sits under the strip, so its bottom must let go, or it stretches from the strip to 160 px above the road edge and covers the auto (owner's phone, 2026-12-20) */
@media (max-aspect-ratio: 9/10) and (max-height: 700px) { html.ph body.rn-touch .rn-line { bottom: auto; } html.ph body.rn-touch.rn-bay .rn-line { top: auto; bottom: calc(env(safe-area-inset-bottom) + 160px); } }
/* upright phones: one strip on top, the clock in the middle of it, the sky stays open */
@media (max-aspect-ratio: 9/10) and (max-width: 767px) {
    html.ph .rn-top { left: max(12px, env(safe-area-inset-left)); right: calc(max(12px, env(safe-area-inset-right)) + 52px); top: max(8px, env(safe-area-inset-top)); transform: none; height: 44px; padding: 0 10px; display: flex; align-items: center; gap: 16px; text-align: left; }
    html.ph .rn-per { font-size: 13px; line-height: 1.2; letter-spacing: 0; white-space: pre-line; color: var(--ink); }
    html.ph .rn-bell { display: flex; flex-direction: column; font-size: 19px; margin: 0; line-height: 1; }
    html.ph .rn-bellk { display: block; font-size: 13px; line-height: 1.2; letter-spacing: 0; margin: 0 0 1px; }
    html.ph .rn-top.made .rn-bell { font-size: 13px; line-height: 1; letter-spacing: 0.04em; margin: 0; } html.ph .rn-top.made .rn-bellk { display: none; }
    html.ph .rn-route { position: absolute; left: 0; right: 0; bottom: 0; height: 2px; margin: 0; }
    html:root.ph body.rn-touch .rn-dash { top: max(8px, env(safe-area-inset-top)); bottom: auto; right: calc(max(12px, env(safe-area-inset-right)) + 52px + 10px); height: 44px; display: flex; flex-direction: column-reverse; align-items: flex-end; justify-content: center; gap: 1px; padding: 0; background: none; border: 0; }
    html.ph .rn-dash b { font-size: 19px; } html.ph .rn-dash > span { font-size: 13px; line-height: 1.2; letter-spacing: 0; margin: 0; color: var(--muted); }
    html.ph body:not(.rn-can) .rn-leave { right: max(12px, env(safe-area-inset-right)); top: max(8px, env(safe-area-inset-top)); width: 52px; height: 44px; min-height: 44px; padding: 0; align-items: center; justify-content: center; font-family: 'Rajdhani', system-ui, sans-serif; font-size: 15px; font-weight: 600; letter-spacing: 0; }
    html.ph .rn-end .nb { font-size: 13px; letter-spacing: 0.04em; padding: 1px 6px; margin-left: 8px; }
    html.ph .rn-body { position: absolute; right: 0; top: calc(100% + 6px); width: 110px; margin: 0; padding: 4px 6px 5px; font-size: 13px; letter-spacing: 0; color: var(--ink); background: rgba(var(--scrim), 0.72); }
    /* results dock at the bottom like the arrival card: the buttons where a thumb already is */
    html.ph .rn-end { left: max(12px, env(safe-area-inset-left)); right: max(12px, env(safe-area-inset-right)); width: auto; top: auto; bottom: calc(12px + env(safe-area-inset-bottom)); transform: translateY(12px); display: flex; flex-direction: column; padding: 14px 14px 8px; }
    html.ph .rn-end.on { transform: none; }
    html.ph .rn-end .k { font-size: 13px; letter-spacing: 0.1em; margin-bottom: 6px; } html.ph .rn-end h3 { font-size: 17px; margin-bottom: 4px; } html.ph .rn-close { font-size: 15px; margin: 0 0 8px; }
    html.ph .rn-res { grid-template-columns: repeat(2, 1fr); gap: 6px 10px; margin-bottom: 4px; order: 1; } html.ph .rn-res span { font-size: 13px; letter-spacing: 0; }
    html.ph .rn-keep { order: 3; font-size: 15px; margin: 0 0 8px; }
    html.ph .rn-end .row2 { order: 2; border-top: 0; padding-top: 0; margin: 0; justify-content: space-between; flex-wrap: wrap; gap: 0 6px; } html.ph .rn-end .row2 [data-act="fresh"] { flex: 1 0 100%; text-align: left; } html.ph .rn-end .row2 button, html.ph .rn-link { font-family: 'Rajdhani', system-ui, sans-serif; font-size: 15px; font-weight: 600; letter-spacing: 0; padding: 12px 2px; white-space: nowrap; }
    html.ph .rn-end .row { order: 4; flex-wrap: nowrap; gap: 8px; } html.ph .rn-end .row .btn { flex: 1 1 0; margin: 0; min-height: 52px; padding: 0 8px; display: flex; align-items: center; justify-content: center; text-align: center; line-height: 1.25; letter-spacing: 0.08em; text-wrap: balance; } html.ph .rn-end .row .btn.primary { flex: 1.7 1 0; }
}
/* phones on their side (L1): the strip top left, the buttons narrow and spread along the bottom, Brake at the left third, Horn and Push at the right third. Not the side edges, that is where the steering thumbs rest */
@media (orientation: landscape) and (max-height: 500px) {
    html.ph .rn-res { grid-template-columns: repeat(4, 1fr); } html.ph .rn-res span { font-size: 13px; letter-spacing: 0; margin-top: 2px; } html.ph .rn-keep { font-size: 15px; margin: 6px 0 0; }
    html.ph .rn-end .k { font-size: 13px; letter-spacing: 0.1em; margin-bottom: 4px; } html.ph .rn-end .nb { font-size: 13px; letter-spacing: 0.04em; padding: 1px 6px; margin-left: 8px; } html.ph .rn-leave { font-size: 13px; letter-spacing: 0.06em; top: max(8px, env(safe-area-inset-top)); min-height: 44px; }   /* A6-10: 44 px to tap here too (the 767 px rule never matches a phone on its side), level with the pause icon so the card below keeps its gap */
    html.ph .rn-end .row2 { flex-wrap: nowrap; justify-content: space-between; gap: 6px; padding-top: 2px; margin-top: 4px; } html.ph .rn-end .row2 button, html.ph .rn-link { font-family: 'Rajdhani', system-ui, sans-serif; font-size: 15px; font-weight: 600; letter-spacing: 0; padding: 12px 2px; white-space: nowrap; }
    html.ph .rn-top { left: max(12px, env(safe-area-inset-left)); top: max(8px, env(safe-area-inset-top)); transform: none; width: 340px; height: 44px; padding: 0 10px; display: flex; align-items: center; gap: 16px; text-align: left; }
    html.ph .rn-per { font-size: 13px; line-height: 1.2; letter-spacing: 0; white-space: pre-line; color: var(--ink); }
    html.ph .rn-bell { display: flex; flex-direction: column; font-size: 19px; margin: 0; line-height: 1; }
    html.ph .rn-bellk { display: block; font-size: 13px; line-height: 1.2; letter-spacing: 0; margin: 0 0 1px; }
    html.ph .rn-top.made .rn-bell { font-size: 13px; line-height: 1; letter-spacing: 0.04em; margin: 0; } html.ph .rn-top.made .rn-bellk { display: none; }
    html.ph .rn-route { position: absolute; left: 0; right: 0; bottom: 0; height: 2px; margin: 0; }
    html:root.ph body.rn-touch .rn-dash { left: calc(max(12px, env(safe-area-inset-left)) + 340px - 106px); right: auto; top: max(8px, env(safe-area-inset-top)); bottom: auto; height: 44px; display: flex; flex-direction: column-reverse; align-items: flex-end; justify-content: center; gap: 1px; padding: 0; background: none; border: 0; }
    html.ph .rn-dash b { font-size: 19px; } html.ph .rn-dash > span { font-size: 13px; line-height: 1.2; letter-spacing: 0; margin: 0; color: var(--muted); }
    html.ph .rn-body { position: absolute; left: 0; top: calc(100% + 6px); width: 110px; margin: 0; padding: 4px 6px 5px; font-size: 13px; letter-spacing: 0; color: var(--ink); background: rgba(var(--scrim), 0.72); }
    html.ph .rn-pads { left: 0; right: 0; width: 100%; transform: none; display: block; bottom: calc(8px + env(safe-area-inset-bottom)); height: 44px; pointer-events: none; }
    html.ph body.rn-touch .rn-pads { display: block; }
    html.ph .rn-pads button { position: absolute; bottom: 0; width: 76px; height: 44px; }
    html.ph .rn-pads .brk { left: calc(33.3% - 38px); } html.ph .rn-pads .push { left: calc(66.6% - 38px); } html.ph .rn-pads .horn { width: 44px; left: calc(66.6% - 38px - 8px - 44px); }
    html.ph body.rn-touch .rn-chev { bottom: calc(env(safe-area-inset-bottom) + 8px); }
    html.ph body.rn-touch .rn-thumb { bottom: auto; top: calc(max(8px, env(safe-area-inset-top)) + 52px); }
    html.ph body.rn-touch .rn-line { bottom: auto; top: calc(max(8px, env(safe-area-inset-top)) + 52px); max-width: calc(100vw - 32px); }
}
/* tablets (T1): one row along the bottom edge, spread, at least 72x64, each swallowing its own touches */
@media (min-width: 768px) and (min-height: 501px) {
    html.ph .rn-pads { left: 0; right: 0; width: 100%; transform: none; bottom: calc(24px + env(safe-area-inset-bottom)); height: 64px; pointer-events: none; }
    html.ph body.rn-touch .rn-pads { display: block; }
    html.ph .rn-pads button { position: absolute; bottom: 0; width: 96px; height: 64px; }
    html.ph .rn-pads .brk { left: calc(33.3% - 48px); } html.ph .rn-pads .push { left: calc(66.6% - 48px); } html.ph .rn-pads .horn { width: 64px; height: 64px; left: calc(50% - 32px); }
    html.ph body.rn-touch .rn-chev { bottom: calc(env(safe-area-inset-bottom) + 32px); }
    html:root.ph body.rn-touch .rn-dash { bottom: calc(24px + env(safe-area-inset-bottom) + 80px); pointer-events: none; }
    html.ph .rn-per { font-size: 13px; letter-spacing: 0.08em; } html.ph .rn-bellk { font-size: 13px; letter-spacing: 0.06em; } html.ph .rn-dash > span { font-size: 13px; letter-spacing: 0.06em; }
}`;
document.head.appendChild(css);

const el = (tag, cls, html, parent = document.body) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; parent.appendChild(e); return e; };
const hudgame = document.getElementById('hudgame');
if (!hudgame) return;
const GO_TITLE = 'PLAY ROAD TO iIDEA', GO_SUB = 'Make it before the bell';
if (W$.ph && !W$.drive) {
    const st = document.createElement('style'); st.textContent = `.dr-go { pointer-events: auto; display: flex; align-items: center; gap: 12px; font: inherit; color: var(--ink); cursor: pointer; text-align: left;
    background: var(--rd-plate, rgba(var(--scrim), 0.85)); border: 1px solid var(--accent); padding: 10px 14px 10px 12px; touch-action: manipulation; transition: background-color 0.25s, color 0.25s; }
.dr-go i { width: 0; height: 0; border: 7px solid transparent; border-left: 11px solid var(--accent); margin-right: -4px; transition: border-color 0.25s; }
.dr-go b { display: block; font-family: 'Orbitron', sans-serif; font-size: 12px; letter-spacing: 0.18em; color: var(--accent); font-weight: 700; transition: color 0.25s; }
.dr-go span { display: block; font-size: 15px; font-weight: 600; margin-top: 2px; }
.dr-go:hover, .dr-go:focus-visible { background: var(--accent); color: #02110f; }
.dr-go:hover b, .dr-go:focus-visible b { color: #02110f; } .dr-go:hover i, .dr-go:focus-visible i { border-left-color: #02110f; }
body.light .dr-go:hover, body.light .dr-go:focus-visible, body.light .dr-go:hover b, body.light .dr-go:focus-visible b { color: #fff; }
body.light .dr-go:hover i, body.light .dr-go:focus-visible i { border-left-color: #fff; }
body.light .dr-go b { color: var(--rd-acc, #2a3fb8); }
.dr-go[aria-busy="true"] { cursor: progress; }
.dr-go[disabled] { opacity: 0.55; cursor: default; }`; document.head.appendChild(st);
    hudgame.removeAttribute('aria-hidden'); const mmc = document.getElementById('minimap'); if (mmc) mmc.setAttribute('aria-hidden', 'true');
}
const go = document.createElement('button'); go.type = 'button'; go.className = 'dr-go rn-go';
go.innerHTML = `<i aria-hidden="true"></i><div><b>${GO_TITLE}</b><span>${GO_SUB}</span></div>${coarse ? '' : '<kbd aria-hidden="true">R</kbd>'}`;
go.setAttribute('aria-label', 'Play Road to iIDEA: an endless drive, make it before the bell');
const after = hudgame.querySelector('.dr-go') || hudgame.querySelector('.obj');
if (after) after.after(go); else hudgame.appendChild(go);
const goFresh = document.createElement('button'); goFresh.type = 'button'; goFresh.className = 'rn-fresh'; goFresh.textContent = 'START FROM PERIOD 1'; go.after(goFresh);
const fadeEl = el('div', 'rn-fade'); fadeEl.setAttribute('aria-hidden', 'true');
const rn = el('div', 'rn', `
<div class="rn-top rn-plate"><div class="rn-per">PERIOD 1 · B.SC</div><div class="rn-bell"><i class="rn-bellk">BELL IN</i><span>1:00</span></div><div class="rn-route"><u></u><i></i></div></div>
<button class="rn-leave rn-plate" type="button">LEAVE <kbd>ESC</kbd></button>
<button class="rn-menu rn-plate" type="button" aria-label="Pause"><svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M5 3h3.5v14H5zM11.5 3H15v14h-3.5z" fill="currentColor"/></svg></button>
<div class="rn-chev l" aria-hidden="true"></div><div class="rn-chev r" aria-hidden="true"></div>
<div class="rn-line" aria-hidden="true"></div>
<div class="rn-count" aria-hidden="true"></div>
<div class="rn-dash rn-plate"><b>0</b><span>KM/H</span><div class="rn-body"><span>BODY</span><i><u></u></i></div></div>
<div class="rn-hint rn-plate"><span class="kb"><kbd>A</kbd><kbd>D</kbd> STEER</span><span class="kb"><kbd>W</kbd> PUSH</span><span class="kb"><kbd>S</kbd> BRAKE</span><span class="kb"><kbd>H</kbd> HORN</span>
  <span class="pad">STICK STEER</span><span class="pad">RT PUSH</span><span class="pad">LT BRAKE</span><span class="pad">X HORN</span></div>
<div class="rn-thumb" aria-hidden="true">HOLD LEFT OR RIGHT TO STEER</div>
<div class="rn-ring" aria-hidden="true"><i></i></div>
<div class="rn-pads" aria-hidden="true"><button class="brk" type="button">BRAKE</button><button class="horn" type="button" aria-label="Horn"><span>HORN</span><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M3 9.5h4.5L15 5v14l-7.5-4.5H3zM17.5 8.5a5 5 0 0 1 0 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg></button><button class="push" type="button">PUSH</button></div>
<div class="rn-pause rn-plate">PAUSED<span>${coarse ? 'TAP' : 'PRESS ANY KEY'} TO GO ON</span><p class="rn-pmk"></p><div class="rn-pm"><button type="button" class="pri" data-pm="resume">RESUME</button><button type="button" data-pm="again">TRY AGAIN</button><button type="button" data-pm="fresh" hidden>START FROM PERIOD 1</button><button type="button" data-pm="leave">LEAVE</button></div></div>
<div class="rn-layer"></div>
<div class="rn-card" role="status">
  <p class="k"></p><b class="rn-tot"></b><h3></h3><p class="spec"></p>
  <div class="rn-pay"></div>
  <div class="row"><a class="btn primary" href="admissions.html" data-apply-card>APPLY</a><button class="btn" type="button" data-act="next">NEXT PERIOD</button></div>
  <a class="rn-dl" href="assets/docs/iIDEA-Prospectus-2026-27.pdf" download>DOWNLOAD PROSPECTUS</a>
  <div class="rn-cardbar"><u></u></div>
</div>
<div class="rn-end" role="dialog" aria-modal="false" aria-labelledby="rn-end-h">
  <p class="k">RIDE ENDED <span class="nb">NEW BEST</span></p>
  <h3 id="rn-end-h"></h3><p class="rn-close"></p>
  <div class="rn-res"><div><b data-r="period">1</b><span>PERIOD</span></div><div><b data-r="dist">0 m</b><span>DISTANCE</span></div>
    <div><b data-r="score">0</b><span>RUN SCORE</span></div><div><b data-r="best">0</b><span>BEST</span></div></div>
  <div class="row"><button class="btn primary" type="button" data-act="again">TRY AGAIN</button><a class="btn" href="admissions.html" data-apply>APPLY</a></div>
  <p class="rn-keep"></p>
  <div class="row2"><button type="button" data-act="fresh" hidden>START FROM PERIOD 1</button><a class="rn-link" href="assets/docs/iIDEA-Prospectus-2026-27.pdf" download>DOWNLOAD PROSPECTUS</a><button type="button" data-act="leave">BACK TO THE TOUR</button></div>
</div>
<div class="rn-live" aria-live="polite"></div>`);
const $ = s => rn.querySelector(s);
const ui = { per: $('.rn-per'), bell: $('.rn-bell'), bellV: $('.rn-bell span'), top: $('.rn-top'), route: $('.rn-route u'), leave: $('.rn-leave'), line: $('.rn-line'), count: $('.rn-count'), speed: $('.rn-dash b'), body: $('.rn-body'), bodyU: $('.rn-body u'),
    hint: $('.rn-hint'), thumb: $('.rn-thumb'), end: $('.rn-end'), layer: $('.rn-layer'), live: $('.rn-live'), brk: $('.rn-pads .brk'), horn: $('.rn-pads .horn'), push: $('.rn-pads .push'), pause: $('.rn-pause'), card: $('.rn-card'), cardBar: $('.rn-cardbar u'), stick: $('.rn-ring'), stickKnob: $('.rn-ring i') };
const say = t => { ui.live.textContent = ''; requestAnimationFrame(() => { ui.live.textContent = t; }); };
const setTxt = (e, t) => { if (e.textContent !== t) e.textContent = t; };
let lineT = 0;
function line(text, secs = 3, quiet) { if (state === 'card' || state === 'results') return; setTxt(ui.line, text); ui.line.classList.add('on'); ui.line.classList.toggle('q', !!quiet); lineT = secs; }
const seen = (() => { try { return JSON.parse(localStorage.getItem('iidea_road_seen')) || {}; } catch (e) { return {}; } })();
function firstTime(key, text, secs) { if (seen[key]) return; seen[key] = 1; try { localStorage.setItem('iidea_road_seen', JSON.stringify(seen)); } catch (e) {} line(text, secs); }
const popQ = [];
function pop(text) { if (popQ.length < 2) popQ.push([text, run.t]); }      // a score line takes its turn in the one message slot, never on top of another, and is dropped if it has waited over 2.5 s
const snd = () => W$.sound || null;
const sound = (n, o) => { const s = snd(); if (s && s.play) try { s.play(n, o); } catch (e) {} };
const event = detail => window.dispatchEvent(new CustomEvent('iidea:event', { detail: Object.assign({ type: 'run' }, detail) }));
let bestScore = 0, bestDist = 0, bestPeriod = 0;
try { bestScore = +localStorage.getItem('iidea_road_best') || 0; bestDist = +localStorage.getItem('iidea_road_dist') || 0; bestPeriod = +localStorage.getItem('iidea_road_period') || 0; } catch (e) {}
function noteBest(score) {
    if (score > bestScore) bestScore = score; if (run.d > bestDist) bestDist = Math.round(run.d); if (run.period > bestPeriod) bestPeriod = run.period;
    try { localStorage.setItem('iidea_road_best', String(bestScore)); localStorage.setItem('iidea_road_dist', String(bestDist)); localStorage.setItem('iidea_road_period', String(bestPeriod)); } catch (e) {}
}
const nf = n => Math.round(n).toLocaleString('en-IN');
const retriesLeft = n => `${n} ${n === 1 ? 'retry' : 'retries'} left`;
function cpRead() { try { const c = JSON.parse(sessionStorage.getItem(CP.key)), ok = x => Number.isFinite(x) && x >= 0; return c && Number.isInteger(c.period) && c.period >= 2 && ok(c.score) && ok(c.gateX) && c.gateX % TILE === 0 && ok(c.stop) && ok(c.d) && Number.isInteger(c.left) && c.left >= 0 && c.left <= CP.retries ? c : null; } catch (e) { return null; } }
let cp = CP.on ? cpRead() : null;
function cpWrite() { try { if (cp) sessionStorage.setItem(CP.key, JSON.stringify(cp)); else sessionStorage.removeItem(CP.key); } catch (e) {} entryText(); window.dispatchEvent(new CustomEvent('iidea:cp')); }
function entryText() {
    go.querySelector('b').textContent = cp ? `CARRY ON, PERIOD ${cp.period}` : GO_TITLE; go.querySelector('span').textContent = cp ? `Your score stands at ${nf(cp.score)}` : GO_SUB;
    go.setAttribute('aria-label', cp ? `Carry on with Road to iIDEA from Period ${cp.period}` : 'Play Road to iIDEA: an endless drive, make it before the bell'); goFresh.classList.toggle('on', !!cp);
}
entryText();
const tryLabel = () => !cp ? 'TRY AGAIN' : cp.period > CP.freeTo ? `TRY AGAIN FROM PERIOD ${cp.period}` : `TRY PERIOD ${cp.period} AGAIN`;

const TILES_DIR = 'home_v3/runner/tiles/', TILES_V = '?v=20261105a', HERO_GLB = 'home_v3/runner/hero/hero_auto.glb?v=20261104a';
let lv = null, lvLoading = null, lmRestP = null;
const loadBits = { phys: 0, tiles: 0, lmD: 0, lmN: 0 };
const loadPct = () => lv ? 1 : (loadBits.phys * 0.1 + loadBits.tiles * 0.66 + loadBits.lmD * 0.11 + loadBits.lmN * 0.11);
const tex = url => new Promise((ok, no) => new THREE.TextureLoader().load(url, t => { t.flipY = false; t.anisotropy = 4; ok(t); }, undefined, no));
const lmTex = n => tex(TILES_DIR + 'runner_tiles_lm_' + (n ? 'night' : 'day') + '.webp' + TILES_V);
function lmFirst() {
    if (!W$.ph) return null;                                             // a desktop preloads both while stage 01 is on screen
    const n0 = cp && cp.night != null ? cp.night : W$.night(), open = DAYPART[mod((cp ? cp.period : 1) - 1 + (n0 > 0.5 ? 3 : 0), DAYPART.length)];
    return open <= 0.3 ? 0 : open >= 0.85 ? 1 : null;                   // where the world's uCityN is 0 or 1: one map is all the street reads
}
const LM_NK = new V3(0.94, 0.87, 0.76), LM_ONE = new V3(1, 1, 1);
function lmRest() {
    if (!lv || lv.lmLeft == null || lmRestP) return;
    const n = lv.lmLeft;
    lmRestP = lmTex(n).then(t => { lv.own[n ? 'uLMNight' : 'uLMDay'].value = t; lv.own.uLMNk.value = LM_ONE; lv.lmLeft = null; }).catch(e => { lmRestP = null; console.warn('road lightmap, later', e); });
}
function loadLevel() {
    if (!lvLoading) lvLoading = (async () => {
        const K = W$.cityKit;
        const draco = new THREE.DRACOLoader(); draco.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/libs/draco/');
        const gl = new THREE.GLTFLoader(); gl.setDRACOLoader(draco);
        const one = (k, pr) => pr.then(v => { loadBits[k] = 1; return v; });
        const first = lmFirst(), lmOne = first == null ? null : lmTex(first).then(t => { loadBits.lmD = loadBits.lmN = 1; return t; });
        const [gltf, lmD, lmN, lay, hero] = await Promise.all([new Promise((ok, no) => gl.load(TILES_DIR + 'runner_tiles.glb' + TILES_V, g => { loadBits.tiles = 1; ok(g); }, e => { if (e && e.loaded) loadBits.tiles = Math.min(0.98, e.loaded / (e.total || 2.6e6)); }, no)),
            lmOne || one('lmD', lmTex(0)), lmOne || one('lmN', lmTex(1)), fetch(TILES_DIR + 'runner_tiles.json' + TILES_V).then(r => r.json()),
            new Promise(ok => gl.load(HERO_GLB, ok, undefined, () => ok(null)))]);      // your own auto; if it fails to load, the traffic model drives instead
        if (!window.__runnerTileSigns) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = TILES_DIR + 'tile_signs.js' + TILES_V; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
        if (document.fonts) await document.fonts.ready;
        const cv = document.createElement('canvas'); cv.width = cv.height = K.ATLAS_N; const g = cv.getContext('2d');
        const gv = document.createElement('canvas'); gv.width = gv.height = K.GLOW_N; const gg = gv.getContext('2d'); gg.fillStyle = '#000'; gg.fillRect(0, 0, K.GLOW_N, K.GLOW_N);
        for (const t of lay.tiles) for (const sg of t.signs) if (sg.rect) (window.__runnerTileSigns.handles(sg) ? window.__runnerTileSigns.draw : K.drawSign)(g, gg, sg, ...sg.rect);
        const tA = new THREE.CanvasTexture(cv), tG = new THREE.CanvasTexture(gv);
        for (const t of [tA, tG]) { t.flipY = false; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; }
        let heroGeo = null; if (hero) (hero.scene.getObjectByName('veh_auto') || hero.scene).traverse(o => { if (o.isMesh && !heroGeo) heroGeo = o.geometry; });
        lv = { gltf, lay, heroGeo, lmLeft: first == null ? null : 1 - first, own: { uLMDay: { value: lmD }, uLMNight: { value: lmN }, uLMNk: { value: first === 0 ? LM_NK : LM_ONE }, uAtlas: { value: tA }, uGlowA: { value: tG }, uCamL: { value: new V3() } },
            byName: Object.fromEntries(lay.tiles.map(t => [t.name, t])), free: {} };
        return lv;
    })().catch(e => { lvLoading = null; throw e; });
    return lvLoading;
}
const withOffset = vs => vs.replace('uniform float uPx;', 'uniform float uPx; uniform float uTileX;').replace('vL = position;', 'vL = position + vec3(uTileX, 0.0, 0.0);').replace('? 2.0e-6 : 0.0) * gl_Position.w;', '? 2.0e-6 : 0.0) * ' + (CAM_NEAR / 0.5).toFixed(3) + ' * gl_Position.w;')      // the city paint's depth bias is fixed in NDC, tuned for the world's near plane of 0.5: the same street distance at ours
    .replace('gl_Position = projectionMatrix * viewMatrix * worldPosition;', 'gl_Position = projectionMatrix * (modelViewMatrix * vec4(pos, 1.0));');      // relative to the camera: the level sits 1,500 units from the origin and the road goes on, and in float32 world space the depth rounds to centimetres
const withFade = fs => fs.replace('uniform float uCityN, uCityHaze, uShK;', 'uniform float uTileFade, uCityN, uCityHaze, uShK; uniform vec3 uLMNk;').replace('texture2D(uLMNight, vLM).rgb', 'texture2D(uLMNight, vLM).rgb * mix(vec3(1.0), uLMNk, step(abs(floor(vC.a * 255.0 + 0.5) - 3.5), 1.0))').replace('max(fogF(vW), hz)', 'max(max(fogF(vW), hz), uTileFade)');
function tileMat(kind, fade) {
    const m = W$.cityKit.mats[kind];
    return new THREE.ShaderMaterial({ uniforms: Object.assign({}, m.uniforms, lv.own, { uTileX: { value: 0 }, uTileFade: fade }), vertexShader: withOffset(m.vertexShader), fragmentShader: withFade(m.fragmentShader), lights: true,
        extensions: m.extensions, side: m.side, transparent: m.transparent, depthWrite: m.depthWrite, defines: Object.assign({}, m.defines) });
}
let liveMat = null, waterMat = null;
function makeTile(name) {
    const src = lv.gltf.scene.getObjectByName('tile_' + name); if (!src) return null;
    const node = src.clone(true), mats = {}, cut = [], fade = { value: 1 };
    node.traverse(o => {
        if (!o.isMesh) return;
        const nm = o.material && o.material.name;
        if (nm === 'live') o.material = liveMat;
        else if (nm === 'water') o.material = waterMat;
        else if (W$.cityKit.mats[nm]) { o.material = mats[nm] || (mats[nm] = tileMat(nm, fade)); if (nm === 'cutout') cut.push(o); }
        o.castShadow = nm !== 'cutout' && nm !== 'water' && PHC !== 'B' && PHC !== 'C'; o.receiveShadow = true;   // M5: 75k of the shadow pass's 108k on class B
    });
    cut.forEach(o => { mats.cutoutFringe = mats.cutoutFringe || tileMat('cutoutFringe', fade); const f = new THREE.Mesh(o.geometry, mats.cutoutFringe); f.position.copy(o.position); f.quaternion.copy(o.quaternion); f.scale.copy(o.scale); f.renderOrder = 1; f.receiveShadow = true; o.parent.add(f); });
    const parts = {}; node.traverse(o => { if (o.name) parts[o.name] = o; });
    node.visible = false; root.add(node);
    const refl = FULL ? reflections(lv.byName[name]) : null; if (refl) { node.add(refl); refl.visible = false; }
    return { name, node, mats, parts, solids: null, data: lv.byName[name], fade, refl };
}
function reflections(tile) {
    const RL = (tile.lights || []).filter(l => l.kind !== 'gate'); if (!RL.length) return null;
    const rp = [], rc = [], rk = [], idx = [];
    RL.forEach((l, i) => { const c = new THREE.Color(l.c).convertSRGBToLinear(), I = clamp(Math.log(l.e) / 6.8, 0.3, 1) * (l.kind === 'street' ? 1.3 : 1);
        for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { rp.push(...l.p); rc.push(c.r * I, c.g * I, c.b * I); rk.push(cx, cy); }
        idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(rc, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(rk, 2)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uCamS: lv.own.uCamL, uTileX: { value: 0 }, uRoad: { value: KERB }, uCityN: W$.G.uCityN },
        vertexShader: `attribute vec3 aCol; attribute vec2 aK; uniform vec3 uCamS; uniform float uTileX, uRoad; varying vec3 vCol; varying vec2 vK; varying float vOk;
void main(){ vec3 cam = uCamS - vec3(uTileX, 0.0, 0.0);
  float ry = 0.07; vec3 M = vec3(position.x, 2.0 * ry - position.y, position.z);
  float t = (cam.y - ry) / max(cam.y - M.y, 1e-3); vec3 P = cam + (M - cam) * t;
  vec2 dir = cam.xz - P.xz; float dist = length(dir); dir /= max(dist, 1e-3); vec2 sd = vec2(-dir.y, dir.x);
  float len = 0.8 + dist * 0.09 + position.y * 0.25, wid = 0.28 + position.y * 0.035;
  vec3 q = vec3(P.x, ry + 0.012, P.z) + vec3(dir.x, 0.0, dir.y) * aK.y * len + vec3(sd.x, 0.0, sd.y) * aK.x * wid;
  vOk = step(abs(P.z), uRoad - 0.2) * step(0.0, t); vCol = aCol; vK = aK;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.0); }`,
        fragmentShader: `uniform float uCityN; varying vec3 vCol; varying vec2 vK; varying float vOk;
void main(){ float a = exp(-vK.x * vK.x * 3.2) * pow(1.0 - abs(vK.y), 1.4) * (0.65 + 0.35 * sin(vK.y * 13.0 + vK.x * 2.0));
  gl_FragColor = vec4(vCol * a * 0.32 * uCityN * vOk, 1.0); }` }));
    m.frustumCulled = false; m.renderOrder = 4; return m;
}
const logoTex = { t: null, wait: [] };
function logoOn(part) {
    if (!part || !part.isMesh) return;
    if (!logoTex.t) { logoTex.t = 1; const img = new Image(); img.onload = () => { const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 / (img.naturalWidth / img.naturalHeight)); const g = c.getContext('2d'); 
            g.drawImage(img, 0, 0, c.width, c.height); const tx = new THREE.CanvasTexture(c); tx.flipY = false; tx.encoding = THREE.sRGBEncoding; tx.anisotropy = 8; logoTex.t = tx; for (const m of logoTex.wait) logoPaint(m); logoTex.wait.length = 0; };
        img.src = 'assets/images/idea_logo_white.svg'; }
    if (logoTex.t === 1) logoTex.wait.push(part); else logoPaint(part);
}
function logoPaint(part) { part.material = new THREE.MeshBasicMaterial({ map: logoTex.t, transparent: true, depthWrite: false, toneMapped: false }); part.renderOrder = 7; }
function takeTile(name) { const list = lv.free[name] || (lv.free[name] = []); return list.pop() || makeTile(name); }

const LINc = hex => new THREE.Color(hex).convertSRGBToLinear();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new V3(), _s = new V3(), _z0 = new THREE.Matrix4().makeScale(0, 0, 0);
const M4 = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) => _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz));
class Pool {
    constructor(geo, mat, cap, shadow = true) {
        this.im = new THREE.InstancedMesh(geo, mat, cap); this.cap = cap; this.used = new Uint8Array(cap); this.free = []; for (let i = cap - 1; i >= 0; i--) this.free.push(i);
        this.im.castShadow = shadow; this.im.receiveShadow = true; this.im.frustumCulled = false; root.add(this.im);
        for (let i = 0; i < cap; i++) this.im.setMatrixAt(i, _z0);
        const w = new THREE.Color(1, 1, 1); for (let i = 0; i < cap; i++) this.im.setColorAt(i, w);   // r128 binds instanceColor per program: every pool carries it from the start
        this.im.count = 0;
    }
    take() { if (!this.free.length) return -1; if (W$.ph) { let k = 0; for (let j = 1; j < this.free.length; j++) if (this.free[j] < this.free[k]) k = j; const l = this.free.length - 1, t = this.free[k]; this.free[k] = this.free[l]; this.free[l] = t; } const i = this.free.pop(); this.used[i] = 1; this.count(); return i; }
    put(i) { if (i < 0) return; this.im.setMatrixAt(i, _z0); this.free.push(i); this.used[i] = 0; this.count(); this.dirty = true; }
    count() { let h = this.cap - 1; while (h >= 0 && !this.used[h]) h--; this.im.count = h + 1; }      // only draw up to the last one in use: parked instances still cost their vertices
    set(i, m) { this.im.setMatrixAt(i, m); this.dirty = true; }
    color(i, c) { this.im.setColorAt(i, c); if (this.im.instanceColor) this.im.instanceColor.needsUpdate = true; }
    flush() { if (this.dirty) { this.im.instanceMatrix.needsUpdate = true; this.dirty = false; } }
}

let built = false, root = null, state = 'idle', world = null, car = null, mats = null, kerbBodies = [];
const pools = {}, cars = [], people = [], props = [], chain = [];
const pl = { x: START_X, z: LANES[1], y: 0, yaw: 0, v: 0, vf: 0, vzCmd: 0, m: 0, w: 0, steer: 0, brake: 0, throttle: 0, roll: 0, rollV: 0, pitch: 0, pitchV: 0, heave: 0, heaveV: 0, slip: 0, accel: 0, revT: 0, lift: 0, liftO: null, wet: false, pullOut: false, kerbT: 0, kerbV: 0 };
let run = null;
const cam = { x: 0, xv: 0, z: 0, zv: 0, lead: 0, leadv: 0, y: 0, yv: 0, side: 0, sidev: 0, ok: false, E: null, arc: 0, arcT: 0, arcDur: 1, arcDir: 1, clearY: 0, clearV: 0 };

const TINT = `
#ifdef USE_INSTANCING_COLOR
  vColor.xyz = color.xyz * (min(min(color.x, color.y), color.z) > 0.9 ? instanceColor.xyz : vec3(1.0));
#endif`;
const GRP = { GROUND: 1, WALL: 2, CAR: 4, TRAFFIC: 8, PROP: 16, PUSHED: 32 };   // PUSHED: a vehicle the physics owns; scripted traffic never tests against scripted traffic
const MASK_T = GRP.CAR | GRP.PROP | GRP.PUSHED, MASK_P = GRP.CAR | GRP.WALL | GRP.TRAFFIC | GRP.PUSHED | GRP.PROP;
let lampGeo = null, lampPts = null, lampMat = null, NLAMP = 0, blobMat = null;
const lampFree = [];
const aSp = {}, aSt = {};                        // per vehicle pool: the wheel and state attributes
function buildLevel() {
    const info = W$.cityInfo(), K = W$.cityKit;
    root = new THREE.Group(); root.position.copy(LEVEL); root.scale.setScalar(S); root.userData.keep = true; root.visible = false; scene.add(root);
    liveMat = W$.litMat({ rough: 0.45 });
    waterMat = new THREE.MeshStandardMaterial({ color: 0x14231f, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.85 });
    const vehMat = W$.litMat({ rough: 0.32, vertex: { pars: '/* road */', main: '' } }); K.spin.patch(vehMat, { instanced: true, seed: 0.37 });
    const ob = vehMat.onBeforeCompile, mark = '#if (defined(ACTOR_VEH) || defined(ACTOR_SPIN)) && defined(USE_COLOR)';
    vehMat.onBeforeCompile = (sh, r) => { ob.call(vehMat, sh, r); sh.vertexShader = sh.vertexShader.replace(mark, TINT + '\n' + mark); };
    const CAP = { veh_auto: 9, veh_hatch: 9, veh_sedan: 9, veh_bus: 5, veh_scooter: 9 };
    for (const k in VEH) { if (!info.protos[k]) continue;
        const g = info.protos[k].clone(), n = CAP[k];
        aSp[k] = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); aSp[k].setUsage(THREE.DynamicDrawUsage); g.setAttribute('aSpin', aSp[k]);
        aSt[k] = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); aSt[k].setUsage(THREE.DynamicDrawUsage); g.setAttribute('iState', aSt[k]);
        pools[k] = new Pool(g, vehMat, n, PHC !== 'B' && PHC !== 'C'); pools[k].bodies = [];
    }
    const walkMat = W$.litMat({ rough: 0.9, solid: true, vertex: { pars: '/* road */', main: TINT } }); K.walk.patch(walkMat, { instanced: true });
    const walkDepth = K.walk.depth({ instanced: true });
    for (const k of ['person', 'person_kurta', 'person_saree', 'person_school']) if (info.protos[k]) {
        const n = k === 'person' ? 36 : 14, g = info.protos[k].clone();
        if (!g.attributes._limb) g.setAttribute('_limb', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4));
        const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aWalk', a); aSp[k] = a;
        pools[k] = new Pool(g, walkMat, n, PHC !== 'B' && PHC !== 'C'); pools[k].im.customDepthMaterial = walkDepth;
    }
    const blobTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#000'; g.shadowColor = '#000'; g.shadowBlur = 15; g.fillRect(16, 16, 32, 32); return new THREE.CanvasTexture(c); })();
    blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: 0.6, color: 0x000000, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    pools.blob = new Pool(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), blobMat, 90, false); pools.blob.im.renderOrder = 2;
    const propGeo = name => { const n = lv.gltf.scene.getObjectByName('prop_' + name); let g = null; if (n) n.traverse(o => { if (o.isMesh && !g) g = o.geometry; }); if (!g) return null; const c = lv.lay.props[name].center; return g.clone().translate(-c[0], -c[1], -c[2]); };
    const pg = { cone: propGeo('cone'), barricade: propGeo('barricade'), pothole: propGeo('pothole') };
    if (pg.cone) pools.cone = new Pool(pg.cone, liveMat, 44, PHC !== 'B' && PHC !== 'C');
    if (pg.barricade) pools.barricade = new Pool(pg.barricade, liveMat, 24, PHC !== 'B' && PHC !== 'C');
    if (pg.pothole) pools.pothole = new Pool(pg.pothole, liveMat, 14, false);
    NLAMP = 260; const L = 100, A = n => new THREE.Float32BufferAttribute(new Float32Array(n), n / NLAMP);
    lampGeo = new THREE.BufferGeometry();
    lampGeo.setAttribute('position', A(NLAMP * 3)); lampGeo.setAttribute('aDir', A(NLAMP * 3)); lampGeo.setAttribute('aOff', A(NLAMP * 3)); lampGeo.setAttribute('aState', A(NLAMP * 3));
    lampGeo.setAttribute('aRed', new THREE.Float32BufferAttribute(new Float32Array(NLAMP), 1));
    const mv = A(NLAMP * 3); for (let i = 0; i < NLAMP; i++) { mv.array[i * 3 + 1] = L / 2; mv.array[i * 3 + 2] = L; lampGeo.attributes.position.array[i * 3 + 1] = -999; lampGeo.attributes.aDir.array[i * 3] = 1; } lampGeo.setAttribute('aMove', mv);
    for (const k of ['position', 'aDir', 'aOff', 'aState', 'aRed']) lampGeo.attributes[k].setUsage(THREE.DynamicDrawUsage);
    lampMat = info.lampMat.clone(); lampMat.uniforms = info.lampMat.uniforms;
    lampMat.fragmentShader = lampMat.fragmentShader.replace('varying float vA, vR, vS;', 'uniform float uCityN; varying float vA, vR, vS;').replace('vR > 0.5 ? vec3(1.0, 0.12, 0.08)', 'vR > 0.5 ? mix(vec3(1.0, 0.012, 0.008), vec3(1.0, 0.12, 0.08), uCityN)').replace('exp(-r2 * 5.0) * 0.35', 'exp(-r2 * 5.0) * 0.35 * uCityN');
    lampPts = new THREE.Points(lampGeo, lampMat); lampPts.frustumCulled = false; lampPts.renderOrder = 8; root.add(lampPts);
    for (let i = NLAMP - 1; i >= 0; i--) lampFree.push(i);
    buildAuto(info); buildPalace(); buildPhysics(); buildDust();
    built = true;
}

let autoMesh = null, autoLamps = null, autoSpin = null;
const shirtU = { value: LINc('#B3263A') }, paintU = { value: new THREE.Color() }, bodyU = { value: new THREE.Color(-1, -1, -1) }, dmgU = { value: 0 }, fillU = { value: new THREE.Vector2(0.3, 0.1) };
let paintDay = null, paintNight = null;
function applyLivery() {                  // the secrets panel's liveries: the canopy takes the theme you set off in unless the livery fixes it
    const e = W$.eggs, p = e && e.paint ? e.paint() : null; paintDay = paintNight = null; bodyU.value.setRGB(-1, -1, -1);
    if (p && p.id !== 'classic') { if (p.roof) { paintDay = paintNight = LINc(p.roof); } if (p.body) bodyU.value.copy(LINc(p.body)); }
}
window.addEventListener('iidea:livery', applyLivery);
const PAINT_DAY = LINc('#4361ee'), PAINT_NIGHT = LINc('#00ffcc');
function buildAuto(info) {
    const K = W$.cityKit;
    const mat = W$.litMat({ rough: 0.3, vertex: { pars: 'uniform vec3 uPaint, uBody, uShirt; uniform float uDmg; varying float vPaintM;', main: `
  vPaintM = 0.0;
#ifdef USE_COLOR
  if (color.x > 0.6 && color.y > 0.4 && color.z < 0.12) { vColor.xyz = uPaint; vPaintM = 1.0; }
  else if (position.x < -0.3 && position.y > 0.6 && abs(color.x - 0.451) < 0.03 && color.y < 0.04) vColor.xyz = uShirt;
  else if (position.x < -0.3 && position.y > 0.2 && abs(color.x - 0.195) < 0.02 && abs(color.y - 0.042) < 0.012 && abs(color.z - 0.102) < 0.02) vColor.xyz = vec3(0.027, 0.042, 0.091);
  else if (position.x > -0.3 && position.y > 0.6 && abs(color.x - 0.451) < 0.03 && abs(color.y - 0.323) < 0.03 && abs(color.z - 0.15) < 0.03) vColor.xyz = vec3(0.159, 0.127, 0.056);
  else if (uBody.x >= 0.0 && color.y > 0.14 && color.x < 0.12 && color.z < 0.12) vColor.xyz = uBody;
#endif
  { float sag = uDmg * smoothstep(1.2, 1.7, position.y);                 // a beaten canopy: it sags at one corner, and that is all the damage you see
    transformed.y -= sag * (0.085 + 0.05 * sin(position.x * 2.3 + position.z * 3.1));
    transformed.z += sag * 0.05; }` } });
    const ob = mat.onBeforeCompile; mat.onBeforeCompile = (sh, r) => { ob(sh, r); sh.uniforms.uPaint = paintU; sh.uniforms.uBody = bodyU; sh.uniforms.uShirt = shirtU; sh.uniforms.uDmg = dmgU; sh.uniforms.uFill = fillU;
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPaintM; uniform vec3 uPaint; uniform vec2 uFill;')
            .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  diffuseColor.rgb *= 1.0 - vPaintM * uFill.x; totalEmissiveRadiance += uPaint * vPaintM * uFill.y;'); };
    autoSpin = K.spin.patch(mat, { instanced: false, seed: 0.52 });
    const os = mat.onBeforeCompile; mat.onBeforeCompile = (sh, r) => { os.call(mat, sh, r); sh.vertexShader = sh.vertexShader.replace('fract(sin(((wh.w - 9.0) * 16.0 + 1.0) * 12.9898 + seed * 78.233) * 43758.5453) > 0.5', 'wh.w > 9.03'); };
    autoMesh = new THREE.Mesh(lv.heroGeo || info.protos.veh_auto, mat); autoMesh.castShadow = autoMesh.receiveShadow = true; autoMesh.frustumCulled = false; root.add(autoMesh);
    autoLamps = K.spin.lamps('veh_auto'); autoLamps.material = lampMat; autoMesh.add(autoLamps);
    if (lv.heroGeo) autoMesh.add(autoInk());
}
function autoInk() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 58px Arial, Helvetica, sans-serif'; g.fillText('MP 09 iIDEA', 256, 66, 484);
    g.font = '700 74px "Kohinoor Devanagari", "Noto Sans Devanagari", "Devanagari Sangam MN", "Nirmala UI", sans-serif'; g.fillText('हॉर्न प्लीज़', 256, 194, 484);
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.encoding = THREE.sRGBEncoding;
    const m = new THREE.MeshBasicMaterial({ map: t, color: 0x120f0a, transparent: true, depthWrite: false, toneMapped: false }), grp = new THREE.Group();
    const quad = (x, y, w, h, v0, v1) => { const q = new THREE.PlaneGeometry(w, h).rotateY(-Math.PI / 2), uv = q.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) > 0.5 ? v1 : v0); const n = new THREE.Mesh(q, m); n.position.set(x, y, 0); n.renderOrder = 3; grp.add(n); };
    quad(-1.3438, 0.535, 0.3, 0.075, 0.52, 0.98); quad(-1.3474, 0.9725, 0.62, 0.155, 0.02, 0.48);
    return grp;
}

let palace = null;
function buildPalace() {
    const parts = [];
    scene.traverse(o => { if (!o.isMesh || !o.geometry || !o.geometry.attributes.position || o.isInstancedMesh || o.geometry.isInstancedBufferGeometry) return;
        const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox; if (b.min.x < -10 || b.max.x > 10 || b.min.z < -11 || b.max.z > 12 || b.max.y > 15 || b.min.y < -2 || b.max.y < 0.5) return;
        let mine = false; o.traverseAncestors(a => { if (a === root) mine = true; }); if (!mine) parts.push(o); });
    palace = new THREE.Group(); palace.visible = false; root.add(palace);
    for (const o of parts) { const c = new THREE.Mesh(o.geometry, o.material); c.position.copy(o.position); c.quaternion.copy(o.quaternion); c.scale.copy(o.scale); c.castShadow = false; c.receiveShadow = true; palace.add(c); }
}

function buildPhysics() {
    const C = CANNON;
    world = new C.World({ gravity: new C.Vec3(0, -9.82, 0) });
    world.broadphase = new C.SAPBroadphase(world); world.broadphase.axisIndex = 0;   // the street runs along x
    world.allowSleep = true; world.solver.iterations = 10;
    const M = n => new C.Material(n);
    mats = { ground: M('ground'), wall: M('wall'), car: M('car'), prop: M('prop'), traffic: M('traffic') };
    const CM = (a, b, f, r) => world.addContactMaterial(new C.ContactMaterial(mats[a], mats[b], { friction: f, restitution: r }));
    CM('car', 'wall', 0.02, 0); CM('car', 'traffic', 0.05, 0.2); CM('car', 'prop', 0, 0.12); CM('traffic', 'traffic', 0.1, 0.1); CM('traffic', 'wall', 0.05, 0.1);
    CM('prop', 'ground', 0.6, 0.12); CM('prop', 'prop', 0.5, 0.05); CM('prop', 'wall', 0.4, 0.2); CM('prop', 'traffic', 0.4, 0.12);
    const ground = new C.Body({ mass: 0, material: mats.ground, shape: new C.Plane(), collisionFilterGroup: GRP.GROUND, collisionFilterMask: GRP.PROP });
    ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0); ground.position.set(0, ROAD_Y, 0); world.addBody(ground);
    const wall = (z, hz) => { const b = new C.Body({ mass: 0, material: mats.wall, shape: new C.Box(new C.Vec3(120, 1.5, hz)), collisionFilterGroup: GRP.WALL, collisionFilterMask: GRP.CAR | GRP.PUSHED | GRP.PROP });
        b.position.set(0, 1.5, z); b.userData = { kind: 'kerb' }; world.addBody(b); kerbBodies.push(b); return b; };
    wall(-KERB - 0.4, 0.4); wall(0, MEDIAN);
    car = new C.Body({ mass: CAR.mass, material: mats.car, shape: new C.Box(new C.Vec3(CAR.hx, BODY_H, CAR.hz)), linearDamping: 0, angularDamping: 0.3, allowSleep: false, collisionFilterGroup: GRP.CAR, collisionFilterMask: GRP.WALL | GRP.TRAFFIC | GRP.PUSHED | GRP.PROP });
    car.linearFactor.set(1, 0, 1); car.angularFactor.set(0, 1, 0); world.addBody(car);
    car.addEventListener('collide', onCarCollide);
    world.addEventListener('preStep', carStep);
}
function trafficBody(type, pool, i) {
    const C = CANNON, v = VEH[type];
    if (pool.bodies[i]) return pool.bodies[i];
    const b = new C.Body({ mass: v.mass, type: C.Body.KINEMATIC, material: mats.traffic, shape: new C.Box(new C.Vec3(v.hx, BODY_H, v.hz)), allowSleep: false, linearDamping: 0.3, angularDamping: 0.7,
        collisionFilterGroup: GRP.TRAFFIC, collisionFilterMask: MASK_T });
    b.linearFactor.set(1, 0, 1); b.angularFactor.set(0, 1, 0); b.position.set(0, -50, 0); b.collisionResponse = false; b.collisionFilterMask = 0; world.addBody(b); pool.bodies[i] = b;
    b.addEventListener('collide', e => { const o = b.userData && b.userData.o; const u = e.body.userData; if (o && u && u.kind === 'traffic' && o.dyn > 0 && u.o.dyn <= 0 && Math.abs(e.contact.getImpactVelocityAlongNormal()) > 1) toDynamic(u.o); });
    return b;
}
const PROP = { cone: { mass: 2.5, half: 0.36, shape: () => new CANNON.Cylinder(0.05, 0.19, 0.72, 10) }, barricade: { mass: 14, half: 0.53, shape: () => new CANNON.Box(new CANNON.Vec3(0.3, 0.53, 0.76)) } };
const propFree = { cone: [], barricade: [] };
function spawnProp(kind, x, z, yaw = 0) {
    const pool = pools[kind]; if (!pool) return null; const i = pool.take(); if (i < 0) return null;
    let b = propFree[kind].pop();
    if (!b) { const P = PROP[kind]; b = new CANNON.Body({ mass: P.mass, material: mats.prop, shape: P.shape(), linearDamping: 0.05, angularDamping: 0.12, collisionFilterGroup: GRP.PROP, collisionFilterMask: GRP.GROUND | GRP.WALL | GRP.CAR | GRP.TRAFFIC | GRP.PUSHED | GRP.PROP });
        b.allowSleep = true; b.sleepSpeedLimit = 0.25; b.sleepTimeLimit = 0.4; world.addBody(b); }
    b.collisionResponse = true; b.position.set(x, ROAD_Y + PROP[kind].half + 0.002, z); b.quaternion.setFromEuler(0, yaw, 0); b.velocity.setZero(); b.angularVelocity.setZero();
    b.collisionFilterMask = GRP.GROUND | GRP.WALL | GRP.CAR | GRP.TRAFFIC | GRP.PUSHED | GRP.PROP; b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position); b.interpolatedQuaternion.copy(b.quaternion); b.aabbNeedsUpdate = true; b.sleep();
    const o = { kind, pool: kind, i, body: b, x, synced: false }; b.userData = { kind, o }; props.push(o); return o;
}
function retireProp(o) { pools[o.pool].put(o.i); const b = o.body; b.collisionFilterMask = 0; b.collisionResponse = false; b.position.set(0, -60, 0); b.velocity.setZero(); b.angularVelocity.setZero(); b.aabbNeedsUpdate = true; b.sleep(); propFree[o.kind].push(b); o.dead = true; }
function syncProps() {
    for (const o of props) { if (o.dead) continue; const b = o.body;
        if (o.x < pl.x - 40) { retireProp(o); continue; }
        if (o.kick) {                                                    // a knock throws it clear: it tumbles on the road and hits what it hits, but it cannot jam against your bumper
            const k = o.kick, heavy = o.kind === 'barricade'; o.kick = 0; b.wakeUp(); b.collisionFilterMask &= ~GRP.CAR; const side = b.position.z > pl.z ? 1 : -1;
            b.velocity.set(pl.vf * (heavy ? 0.9 : 1.05) + rnd() * 1.5, (heavy ? 1.6 : 2.2) + rnd() * 1.4 * Math.min(1, k / 8), side * (0.8 + rnd() * 2) + (b.position.z - pl.z) * 0.8);
            b.angularVelocity.set((rnd() - 0.5) * 9, (rnd() - 0.5) * 6, -(4 + rnd() * 6)); }
        if (b.sleepState === 2 && o.synced) continue;
        const ip = b.interpolatedPosition, iq = b.interpolatedQuaternion; _p.set(ip.x, ip.y, ip.z); _q.set(iq.x, iq.y, iq.z, iq.w); _s.set(1, 1, 1); _m.compose(_p, _q, _s); pools[o.pool].set(o.i, _m); o.x = ip.x; o.synced = true; }
}

function carStep() {
    const h = world.dt || 1 / 60, b = car, q = b.quaternion, v = b.velocity;
    if (v.x < -12) v.x = -12;      // a knock can throw you back, but a car wedged against another must not fire you off at 40 m/s
    for (const o of cars) if (o.dyn > 0 && o.body) { const bv = o.body.velocity; if (bv.x < -12) bv.x = -12; else if (bv.x > 30) bv.x = 30; if (bv.z > 12) bv.z = 12; else if (bv.z < -12) bv.z = -12; }
    const z = b.position.z, roomL = z + KERB - CAR.hz, roomR = -MEDIAN - CAR.hz - z, touching = state === 'run' && !pl.pullOut && (roomL < 0.16 || roomR < 0.16);
    const yaw = 2 * Math.atan2(q.y, q.w), vf = v.x;
    const go = state === 'run';
    if (pl.lift > 0) pl.lift -= h; if (pl.slip > 0) pl.slip -= h;
    const dmg = run ? 1 - 0.12 * (1 - run.body) : 1;
    const cruise = run ? cruiseOf(run.period) : 10, limitV = run && run.limit && !pl.throttle && pl.vf * 3.6 <= run.limit + 0.5 ? run.limit / 3.6 * 0.96 : 1e9, vt = go ? Math.min(limitV, (pl.wet ? 5.5 : (cruise + PUSH * pl.throttle)) * dmg) : 0;
    let a = 0;
    if (go && pl.brake > 0 && vf > 0.2) a = -CAR.brake * pl.brake;
    else if (go && pl.brake > 0) { pl.revT += h; a = pl.revT > 0.4 && vf > -CAR.vrev && noseBlocked(b) ? -2.5 : (vf < -0.05 ? 3 : -vf / h * 0.5); }   // held still; with your nose against something it creeps back, the way out of a corner
    else if (go && (pl.lift > 0 || touchingAhead(b)) && Math.abs(pl.steer) < 0.25) { pl.revT = 0; a = vf > 0.2 ? -2 : 0; }   // just knocked: off the power for a moment, and no driving back into what you hit, unless you are steering out
    else if (go && pl.liftO) { pl.revT = 0; a = vf < 2.2 ? 2.2 : 0; }                                    // steering out from against something: a creep, turning
    else if (go) { pl.revT = 0; a = vf < 0 ? 5 : vf < vt ? CAR.acc * (0.25 + 0.75 * (1 - Math.pow(Math.max(0, vf) / Math.max(vt, 1), 2))) : -CAR.engBrake; if (vf < vt && vf + a * h > vt) a = (vt - vf) / h; }
    else if (state === 'arrive') { const A = run.arr, dz = Math.abs(A.z - b.position.z), d = Math.max(A.x - b.position.x, dz > 0.5 ? dz / 0.6 : -1), vd = Math.min(A.v0, A.lim, Math.max(Math.sqrt(2 * HO.dec * Math.max(0, d)), dz > 0.5 ? 2.2 : 0)); a = clamp((vd - vf) * 4, A.lim < 20 ? -7 : -5, 2.5); if (d < 0.25 && Math.abs(vf) < 0.5) { a = -vf / h; } }      // never parks out in the lane: it rolls on along the bay until it is in
    else if (state === 'depart') a = run.dep < 0 ? 0 : vf < 8 ? 3.2 : 0;      // below zero: a retry's calm shot, while the fade lifts
    else if (state === 'card') a = -vf / h;
    else if (state === 'over') a = vf > 0.1 ? -6.5 : 0;
    else if (state === 'count') a = -vf * 6;
    else if (state === 'results') a = vf > 0.1 ? -6 : 0;
    v.x += a * h; pl.accel = a;
    if (pl.kerbT > 0) { pl.kerbT -= h; if (go && pl.brake <= 0 && v.x < pl.kerbV * 0.94) v.x = pl.kerbV * 0.94; }       // a kerb takes your sideways motion, not your speed: a scrape, not a stop
    const sp = Math.max(0, vf), steer = go ? pl.steer : 0;
    let vz = 0;
    if (state === 'arrive') { const A = run.arr, inBay = !A.h || !A.h.bay || !A.T || b.position.x > A.T.x + A.h.bay[0] + 1.5, lim = Math.min(3.2, sp * 0.6); vz = A.side ? 0 : clamp(((inBay ? A.z : LANES[2]) - z) * 1.6, -lim, lim); }   // the kerb lane until the bay opens: the tile before it may have parked cars. Never across something, and only with the wheels rolling
    else if (state === 'depart') { vz = clamp((LANES[2] - z) * 1.8, -sp * 0.6, sp * 0.6); if (z > -KERB + CAR.hz + 0.35) kerbBodies[0].collisionResponse = true; }
    else if (pl.pullOut) { pl.pullT = (pl.pullT || 0) + h; vz = clamp((LANES[2] - z) * 1.4, 0.8, 3); if (z > -KERB + CAR.hz + 0.35 || pl.pullT > 4) { pl.pullOut = false; pl.pullT = 0; kerbBodies[0].collisionResponse = true; run.hold = null; } }
    else if (Math.abs(steer) > 0.02) { vz = steer * Math.min(STEER.vLat, 1.4 + sp * 0.46) * Math.max(clamp01(Math.abs(vf) / 3), pl.liftO && Math.abs(steer) > 0.25 ? 0.4 : 0); vz *= clamp01((vz < 0 ? roomL : roomR) / 1.2 + 0.02); }
    else if (go && sp > 1 && Math.abs(pl.vzCmd) > 0.05) {
        let zc = LANES[0], best = 1e9; for (const l of LANES) { const d = Math.abs(l - z); if (d < best) { best = d; zc = l; } }
        const d = zc - z; if (d * pl.vzCmd > 0 && Math.abs(d) < STEER.settle) vz = Math.sign(d) * Math.max(0.25, Math.min(Math.abs(pl.vzCmd), Math.abs(d) * 3)); }
    const dv = vz - pl.vzCmd, kind = Math.abs(vz) > Math.abs(pl.vzCmd) && vz * pl.vzCmd >= 0 ? STEER.up : STEER.down;
    pl.vzCmd += clamp(dv * Math.min(1, STEER.k * h), -kind * h, kind * h);
    if (Math.abs(pl.vzCmd) < 0.01 && vz === 0) pl.vzCmd = 0;
    const grip = Math.min(1, (pl.slip > 0 || touching ? CAR.gripSlip : STEER.grip) * h);
    v.z += (pl.vzCmd - v.z) * grip;
    const rev = vf < -0.2 ? -1 : 1;
    const yawWant = -rev * clamp(Math.atan2(pl.vzCmd, Math.max(sp, 5)), -0.5, 0.5) * STEER.yawK;
    const auth = Math.max(clamp01(Math.abs(vf) / 2.2), pl.liftO && Math.abs(steer) > 0.25 ? 0.4 : 0);
    const wWant = clamp((yawWant - yaw) * 11, -CAR.wMax, CAR.wMax) * auth * (pl.slip > 0 ? 0.35 : 1);
    b.angularVelocity.y += (wWant - b.angularVelocity.y) * Math.min(1, 30 * h);
}

function noseBlocked(b) {
    const x = b.position.x, z = b.position.z, front = x + CAR.hx;
    for (const o of cars) { if (o.dead || o.onc || o.x < x) continue; if (o.x - o.hx - front < 1.3 && Math.abs(o.z - z) < o.hz + CAR.hz + 0.1) return true; }
    for (const T of chain) { if (!T.solidRects || T.x > x + 8 || T.x + TILE < x - 2) continue; for (const r of T.solidRects) { const dx = T.x + r[0] - front; if (dx < 1.3 && T.x + r[1] > x && z + CAR.hz > r[2] - 0.1 && z - CAR.hz < r[3] + 0.1) return true; } }
    return b.position.z < -KERB + CAR.hz + 0.25 || b.position.z > -MEDIAN - CAR.hz - 0.25;
}
function touchingAhead(b) {
    const o = pl.liftO; if (!o) return false;
    if (o.dead || o.x - b.position.x > o.hx + CAR.hx + 1.6 || o.x < b.position.x || Math.abs(o.z - b.position.z) > o.hz + CAR.hz + 0.05 || o.v > 3 + b.velocity.x) { pl.liftO = null; return false; }
    return true;
}
function toDynamic(o, secs = 1.5) {
    const b = o.body; if (!b) return;
    if (o.dyn <= 0) { b.type = CANNON.Body.DYNAMIC; b.collisionFilterGroup = GRP.PUSHED; b.collisionFilterMask = MASK_P; }
    o.dyn = Math.max(o.dyn, secs); o.lc = null;
}
const lastSnd = {};
function soundGap(n, o, gap = 0.12) { const now = performance.now() / 1000; if (lastSnd[n] != null && now - lastSnd[n] < gap) return; lastSnd[n] = now; sound(n, o); }
function onCarCollide(e) {
    if (state !== 'run' && run && e.body && e.body.userData && e.body.userData.kind === 'traffic') { run.arrHits = (run.arrHits || 0) + 1; const o = e.body.userData.o; run.arrHitInfo = [state, o.type, +(o.x - pl.x).toFixed(2), +o.z.toFixed(2), +pl.z.toFixed(2), +o.v.toFixed(1), +pl.vf.toFixed(1), !!o.lc, o.dyn > 0, +(run.legEnd - pl.x).toFixed(1)]; }      // the gate for the hand over is none
    if (state !== 'run' || !e.body || !e.body.userData) return;
    const U = e.body.userData, imp = Math.abs(e.contact.getImpactVelocityAlongNormal()), now = W$.G.uTime.value;
    const c = e.contact, pan = clamp((c.bi === car ? c.ni.z : -c.ni.z), -1, 1) * 0.5;
    const key = U.o || U; if (key.hitAt != null && now - key.hitAt < 1.1) { if (U.kind === 'traffic') toDynamic(U.o, 0.5); return; } key.hitAt = now;
    if (U.kind === 'traffic') {
        const o = U.o, V = VEH[o.type];
        run.contacts.push({ t: +now.toFixed(2), imp: +imp.toFixed(2), kind: o.type, dx: +(o.x - pl.x).toFixed(2), dz: +(o.z - pl.z).toFixed(2), ov: +o.v.toFixed(1), pv: +pl.vf.toFixed(1), lc: !!o.lc, path: !!o.path, ind: o.ind, br: +pl.brake.toFixed(1), yaw: +o.yaw.toFixed(2) });
        pl.liftO = o;
        if (imp < 2 || (o.x < pl.x - CAR.hx && o.v > pl.vf - 0.5) || now - (o.dentAt != null ? o.dentAt : -9) < 4 && imp < V.wreck) { toDynamic(o, 0.45); soundGap('nudge', { pan }); pl.slip = Math.max(pl.slip, 0.12); pl.lift = 0.35; run.nudges++; return; }
        toDynamic(o, 1.5); o.shaken = 2.6; pl.lift = 0.8; o.dentAt = now;
        if (imp >= V.wreck) { if (!spendLife()) return over('vehicle', V.name, imp); }
        dent(imp <= 6 ? 0.1 + 0.2 * (imp - 2) / 4 : 0.3 + 0.15 * clamp01((imp - 6) / (V.wreck - 6)), V.name, pan, imp >= 4.2);
        dust((pl.x + o.x) / 2, (pl.z + o.z) / 2, 5); if (o.type !== 'veh_scooter') setTimeout(() => honkFrom(o), 180);
    } else if (U.kind === 'cone') { soundGap('cone', { pan }); if (!U.o.down) { U.o.down = true; U.o.kick = Math.max(imp, 2); run.cones++; car.velocity.x *= 0.985; } }
    else if (U.kind === 'barricade') { soundGap('barrier', { pan }); if (!U.o.down) { U.o.down = true; U.o.kick = Math.max(imp, 2); run.cones++; car.velocity.x *= 0.93; pl.slip = Math.max(pl.slip, 0.2); dust(U.o.body.position.x, U.o.body.position.z, 3); if (imp > 7) dent(0.08, 'a barricade', pan); } }
    else if (U.kind === 'block') {
        pl.lift = 0.8;
        if (imp >= 6) { if (!spendLife()) return over(U.end || 'barrier', U.what || null, imp); }
        if (imp >= 2) { dent(0.1 + 0.2 * clamp01((imp - 2) / 4), 'the barrier', pan, imp >= 4.2); dust(pl.x + CAR.hx, pl.z, 4); } else soundGap('nudge', { pan });
    } else if (U.kind === 'kerb') { soundGap('nudge', { gain: 0.5, pan }, 0.4); pl.slip = Math.max(pl.slip, 0.1); pl.kerbV = Math.hypot(car.velocity.x, car.velocity.z); pl.kerbT = 0.4; if (imp > 3.6) dent(0.05, 'the kerb', pan); }
}
function dent(d, what, pan, hard) {
    run.body = Math.max(hard ? 0 : 0.04, run.body - d);      // only a real hit, 15 km/h or more, can finish the auto off: a soft bump never ends a run by itself
    run.dents++; run.cleanLeg = false; pl.slip = 0.38; pl.pitchV -= 0.5; run.lastHit = what;
    run.log.push([+pl.x.toFixed(1), +pl.z.toFixed(2), +pl.vf.toFixed(1), what, +d.toFixed(2)]);
    sound('dent', { pan, gain: 0.6 + d }); ui.body.classList.add('on'); firstTime('dent', 'A dent costs body. No body, no run.', 2.6);
    if (run.body <= 0) over('wrecked', null, 0);
}
function spendLife() { if (!run.oneup) return false; run.oneup = false; line('Your extra life took that one', 2.4); sound('chime'); pl.slip = 0.5; return true; }

const DUST_N = 40, dustPts = { list: [], pts: null };
function dust(x, z, n) { if (dustPts.list.length > DUST_N - n) return; for (let i = 0; i < n; i++) dustPts.list.push({ x: x + (rnd() - 0.5), y: 0.25 + rnd() * 0.3, z: z + (rnd() - 0.5), vx: pl.vf * 0.5 + (rnd() - 0.5) * 2, vy: 0.5 + rnd() * 0.8, vz: (rnd() - 0.5) * 2, t: 0, life: 0.55 + rnd() * 0.4 }); }
function buildDust() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(DUST_N * 3), 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(new Float32Array(DUST_N), 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uPx: W$.G.uPx, uCol: { value: new THREE.Color() } },
        vertexShader: `attribute float aA; uniform float uPx; varying float vA; void main() { vA = aA; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aA > 0.001 ? (0.55 + (1.0 - aA) * 0.5) * uPx * 0.26 / -mv.z : 0.0; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform vec3 uCol; varying float vA; void main() { float r = length(gl_PointCoord * 2.0 - 1.0); if (r > 1.0) discard; gl_FragColor = vec4(uCol, (1.0 - r) * (1.0 - r) * vA * 0.5); }` });
    dustPts.pts = new THREE.Points(g, m); dustPts.pts.frustumCulled = false; dustPts.pts.renderOrder = 7; root.add(dustPts.pts);
}
function drawDust(dt) {
    const L = dustPts.list, pos = dustPts.pts.geometry.attributes.position.array, al = dustPts.pts.geometry.attributes.aA.array;
    for (let i = L.length - 1; i >= 0; i--) { const d = L[i]; d.t += dt; if (d.t >= d.life) { L.splice(i, 1); continue; } d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.vx *= 1 - 2 * dt; d.vy *= 1 - 1.5 * dt; }
    for (let i = 0; i < DUST_N; i++) { const d = L[i]; if (d) { pos.set([d.x, d.y, d.z], i * 3); al[i] = 1 - d.t / d.life; } else al[i] = 0; }
    dustPts.pts.geometry.attributes.position.needsUpdate = true; dustPts.pts.geometry.attributes.aA.needsUpdate = true;
    dustPts.pts.material.uniforms.uCol.value.set(0xc8bda8).multiplyScalar(1 - 0.7 * W$.night());
}

function chooseTile(x) {
    const d = x - START_X, last = run.recent, table = lv.lay.tiles.filter(t => t.name !== 'campus' && (MIN_D[t.name] != null ? MIN_D[t.name] : t.minDist) <= d);
    const windowN = Math.min(9, Math.max(1, table.length - 1)), recent = last.slice(-windowN);
    const can = table.filter(t => !recent.includes(t.name));
    const list = can.length ? can : table; let sum = 0; for (const t of list) sum += t.weight; let r = rnd() * sum;
    for (const t of list) { r -= t.weight; if (r <= 0) return t.name; } return list[0].name;
}
const P1_TILES = { 0: 'overbridge', 1: 'shops_a', 2: 'shops_b', 12: 'junction' };
const MIN_D = { shops_a: 0, shops_b: 0, market: 0, cng: 0, overbridge: 0, underpass: 120, roadworks: 200, zebra: 160, crossing: 160, junction: 760, school: 800 };
function layTile(name) {
    const T = takeTile(name) || takeTile('shops_a'), x = run.chainEnd;
    T.x = x; T.node.position.x = x; T.node.visible = true; for (const k in T.mats) T.mats[k].uniforms.uTileX.value = x % 8000;
    T.fade.value = x > pl.x + 60 ? 1 : 0; if (T.refl) T.refl.material.uniforms.uTileX.value = x;
    chain.push(T); run.chainEnd += TILE; run.recent.push(name);
    tileHazards(T);
    return T;
}
function clearTile(T) {
    if (T.palace) { T.palace = false; if (palace) palace.visible = false; }
    T.node.visible = false; (lv.free[T.name] = lv.free[T.name] || []).push(T);
    run.rules = run.rules.filter(r => { if (r.T !== T) return true; if (r.done) r.done(); return false; });
    if (T.solids) for (const b of T.solids) { b.collisionFilterMask = 0; b.collisionResponse = false; b.position.y = -60; b.aabbNeedsUpdate = true; }
}
function tileSolids(T, list, end) {           // rigid things in the road: static boxes, kept with the tile and moved with it
    if (!T.solids) { T.solids = []; T.solidRects = list; for (const r of list) { const b = new CANNON.Body({ mass: 0, material: mats.wall, shape: new CANNON.Box(new CANNON.Vec3((r[1] - r[0]) / 2, 1.5, (r[3] - r[2]) / 2)), collisionFilterGroup: GRP.WALL, collisionFilterMask: GRP.CAR | GRP.PUSHED | GRP.PROP });
        b.userData = T.name === 'shops_b' ? { kind: 'block', end: 'vehicle', what: 'a parked car' } : { kind: 'block', end: end || 'barrier' }; world.addBody(b); T.solids.push(b); } }
    T.solids.forEach((b, i) => { const r = T.solidRects[i]; b.collisionFilterMask = GRP.CAR | GRP.PUSHED | GRP.PROP; b.collisionResponse = true; b.position.set(T.x + (r[0] + r[1]) / 2, 1.5, (r[2] + r[3]) / 2); b.aabbNeedsUpdate = true; });
}
function tileHazards(T) {
    const rects = []; const P = run.period, quiet = T.x < START_X + 60;      // a calm first stretch
    for (const r of T.data.solids || []) if (Math.abs(r[2]) > 0.5 || Math.abs(r[3]) > 0.5) rects.push(r);      // the raised median is one long wall already
    for (const h of T.data.hazards) {
        if (h.type === 'roadworks') {
            T.closed = { x0: T.x + h.x0, x1: T.x + h.x1, lanes: h.lanes };
            if (h.cones) for (const c of h.cones) spawnProp('cone', T.x + c[0], c[1]);
            if (h.barricades) for (const c of h.barricades) spawnProp('barricade', T.x + c[0], c[1], c[2] || 0);
            if (h.blocks) rects.push(...h.blocks);
            else rects.push([h.x0 + 6.5, h.x1 - 3, -KERB, LANES[2] + LANE_W / 2 - 0.15]);    // the works behind the barricades (a build with baked barricades)
            run.closures.push(T.closed);
        } else if (h.type === 'potholes' && !quiet && rnd() < 0.55) {
            const n = 1 + Math.floor(rnd() * (P > 2 ? 3 : 2));
            for (let k = 0; k < n; k++) { const pool = pools.pothole; if (!pool) break; const i = pool.take(); if (i < 0) break; const x = T.x + h.x0 + rnd() * (h.x1 - h.x0), z = pick(LANES) + (rnd() - 0.5) * 1.4;
                pool.set(i, M4(x, ROAD_Y + 0.016, z, rnd() * 3.14)); run.holes.push({ i, x, z, r: 0.62 }); }
        } else if (h.type === 'speedbreaker' && !quiet) run.breakers.push({ x: T.x + h.x });
        else if (h.type === 'signal') addSignal(T, h);
        else if (h.type === 'crossing') addCrossing(T, h);
        else if (h.type === 'zebra') addZebra(T, h);
        else if (h.type === 'school') addSchool(T, h);
        else if (h.type === 'busstop') run.stops.push({ x0: T.x + (h.entryX != null ? h.entryX : h.x0), x1: T.x + (h.exitX != null ? h.exitX : h.x1), at: T.x + (h.stopX != null ? h.stopX : (h.x0 + h.x1) / 2), z: h.stopZ != null ? h.stopZ : LANES[2], lane: h.lane != null ? h.lane : 2, used: false });
        else if (h.type === 'merge') { if (h.side === -1 || h.side == null) run.merges.push({ x: T.x + h.x, used: false, T, z0: h.spawnZ != null ? h.spawnZ : -24, zStop: h.stopZ != null ? h.stopZ : -12.6, to: h.toLane != null ? h.toLane : 2 }); }
        else if (h.type === 'campus') { logoOn(T.parts[h.logo]); logoOn(T.parts[h.totem]); if (h.palace && palace) { palace.position.set(T.x + h.palace.x, h.palace.y, h.palace.z); palace.scale.setScalar(h.palace.scale); palace.visible = true; T.palace = true; } if (!run.noCrowd) crowdAt(T, h); }
        else if (h.type === 'underpass') run.waters.push({ x0: T.x + h.x0, x1: T.x + h.x1, lanes: h.deep || [] });
    }
    if (rects.length) tileSolids(T, rects);
}
function planLeg() {
    const C = lv.byName.campus, h = C && C.hazards.find(q => q.type === 'campus'), stopX = h ? h.stopX : 20;
    run.campusX = Math.ceil((run.legStart + legOf(run.period) - stopX) / TILE) * TILE; run.legEnd = run.campusX + stopX; run.bell = bellOf(run.period);
    run.arr = { x: run.legEnd, z: h && h.stopZ != null ? h.stopZ : LANES[2], h: h || null, T: null };
}
function tileAt(x) {
    if (x === run.campusX && lv.byName.campus) return 'campus';
    if (lv.byName.college && x >= run.campusX - 3 * TILE && x <= run.campusX + 2 * TILE) return 'college';
    if (lv.byName.college && x === run.campusX + 3 * TILE) return 'market';
    return run.period === 1 && P1_TILES[x / TILE] ? P1_TILES[x / TILE] : chooseTile(x);
}
function extendChain() {
    for (let g = 0; g < 16 && run.chainEnd < pl.x + RANGE; g++) { const x = run.chainEnd, T = layTile(tileAt(x)); if (x === run.campusX) run.arr.T = T; }
    while (!cam.E && chain.length && chain[0].x + TILE < pl.x - BEHIND) clearTile(chain.shift());      // nothing leaves while the camera is round the side: it looks back along the street
    for (const T of chain) { if (T.fade.value > 0) T.fade.value = Math.max(0, T.fade.value - frameDt * 2); if (T.refl) T.refl.visible = W$.G.uCityN.value > 0.02; }
}

const IDM_B = 3.4;
const DENSITY = p => clamp(3 + p * 2, 5, 15);      // vehicles alive in your direction
const DRIVER = { veh_bus: { k: 0.47, a: 1.1, T: 1.7, s0: 3 }, veh_auto: { k: 0.66, a: 1.7, T: 1.35, s0: 2.2 }, veh_scooter: { k: 0.84, a: 3.4, T: 0.85, s0: 1.5 }, veh_hatch: { k: 1.0, a: 2.9, T: 1.1, s0: 2.1 }, veh_sedan: { k: 1.22, a: 3.6, T: 0.95, s0: 2.2 } };
const temper = () => { const r = rnd(); return r < 0.3 ? 0.88 : r < 0.75 ? 1 : 1.16; };
const driverSpeed = type => (run ? cruiseOf(run.period) : 10) * DRIVER[type].k * temper() * (0.97 + rnd() * 0.06);
function typeFor(l) { return pick(l === 2 ? ['veh_bus', 'veh_auto', 'veh_auto', 'veh_scooter', 'veh_hatch'] : l === 1 ? ['veh_hatch', 'veh_sedan', 'veh_auto', 'veh_scooter', 'veh_scooter'] : ['veh_sedan', 'veh_sedan', 'veh_sedan', 'veh_hatch', 'veh_hatch']); }
function spawnCar(type, lane, x, v, o2 = {}) {
    const pool = pools[type]; if (!pool) return null; const i = pool.take(); if (i < 0) return null;
    const V = VEH[type], onc = !!o2.oncoming, z = onc ? ONCOMING[lane] : LANES[lane];
    const o = { type, pool: type, i, lane, x, z, yaw: onc ? Math.PI : 0, v, vWant: v, m: rnd() * 50, brake: 0, ind: 0, lean: 0, onc, hx: V.hx, hz: V.hz, len: V.len, dyn: 0, shaken: 0, lc: null, lamps: [], blob: pools.blob.take(), body: null, boost: 0, nm: false, lcCool: 2 + rnd() * 4, leaving: 0 };
    pool.color(i, LINc(pick(PAINTS[type])));
    for (const [kind, lx, ly, lz] of LAMPS[type]) for (const sz of (lz ? [-1, 1] : [0])) { const li = lampFree.pop(); if (li == null) continue; o.lamps.push(li); lampGeo.attributes.aOff.array.set([lx, sz * lz, ly], li * 3); lampGeo.attributes.aRed.array[li] = kind === 2 ? (sz < 0 ? 2 : 3) : kind; }
    lampGeo.attributes.aOff.needsUpdate = true; lampGeo.attributes.aRed.needsUpdate = true;
    if (!onc) { const b = trafficBody(type, pool, i); o.body = b; b.type = CANNON.Body.KINEMATIC; b.collisionFilterGroup = GRP.TRAFFIC; b.collisionFilterMask = MASK_T; b.collisionResponse = true; b.userData = { kind: 'traffic', o }; b.position.set(x, BODY_H + ROAD_Y, z); b.quaternion.setFromEuler(0, 0, 0); b.velocity.set(v, 0, 0); b.angularVelocity.setZero(); b.aabbNeedsUpdate = true; }
    cars.push(o); return o;
}
function retireCar(o) {
    pools[o.pool].put(o.i); if (o.blob >= 0) pools.blob.put(o.blob);
    const a = lampGeo.attributes.position.array; for (const li of o.lamps) { a[li * 3 + 1] = -999; lampFree.push(li); } lampGeo.attributes.position.needsUpdate = true;
    if (o.body) { o.body.type = CANNON.Body.KINEMATIC; o.body.collisionFilterMask = 0; o.body.collisionResponse = false; o.body.position.set(0, -50, 0); o.body.velocity.setZero(); o.body.aabbNeedsUpdate = true; o.body.userData = null; }
    o.dead = true;
}
const laneClosedAt = (l, x0, x1) => run.closures.some(c => c.lanes.includes(l) && x1 > c.x0 - 8 && x0 < c.x1 + 2);
function laneRoom(l, x, need) { for (const o of cars) if (!o.dead && !o.onc && (o.lane === l || (o.lc && o.lc.to === l)) && Math.abs(o.x - x) < need + o.hx) return false; return true; }
function populate(initial) {
    let n = 0; for (const o of cars) if (!o.dead && !o.onc) n++;
    const want = run.script && pl.x < START_X + 470 ? 0 : DENSITY(run.period), far = pl.x + RANGE - 16;
    const tries = initial ? want * 3 : 2;
    for (let t = 0; t < tries && n < want; t++) {
        const behind = !initial && pl.v < 5 && run.hold == null && rnd() < 0.5;
        const x = initial ? pl.x + 45 + rnd() * (RANGE - 60) : behind ? pl.x - 30 - rnd() * 24 : far - rnd() * 18;
        const l = Math.floor(rnd() * NL);
        if (laneClosedAt(l, x - 10, x + 40) || !laneRoom(l, x, 16)) continue;
        let others = 0; for (const o of cars) if (!o.dead && !o.onc && o.lane !== l && Math.abs(o.x - x) < 12) others |= 1 << o.lane;
        if ((others | (1 << l)) === 7) continue;                                   // never all three lanes in the same few metres
        const type = typeFor(l); if (spawnCar(type, l, x, driverSpeed(type))) n++;
    }
    if (!initial && !run.script && run.period >= 2 && state === 'run' && pl.v > 6 && (run.passAt == null || run.t > run.passAt)) {
        run.passAt = run.t + 1;                                                     // no clear lane: look again in a moment
        const x = pl.x - 34 - rnd() * 10, v = Math.min(pl.vf + 3.2 + rnd() * 2.6, cruiseOf(run.period) * 1.45), type = pick(['veh_sedan', 'veh_sedan', 'veh_hatch', 'veh_scooter']);
        if (v > pl.vf + 2.5) for (const l of [0, 1, 2]) { if (Math.abs(LANES[l] - pl.z) < 2.2 || laneClosedAt(l, x, pl.x + 60)) continue;
            let clear = true; for (const o of cars) if (!o.dead && !o.onc && (o.lane === l || (o.lc && o.lc.to === l)) && o.x > x - 12 && o.x < pl.x + 50 && o.v < v - 0.5) { clear = false; break; }
            if (!clear) continue; const o = spawnCar(type, l, x, v); if (o) { o.passer = true; run.passAt = run.t + 5 + rnd() * 6; } break; }
    }
    let m = 0; for (const o of cars) if (!o.dead && o.onc) m++;
    if (m < (FULL ? 7 : PHC === 'C' ? 3 : 4) && run.oncHold == null && Q.get('oncoming') !== '0') { const l = Math.floor(rnd() * 3), x = initial ? pl.x + 30 + rnd() * (RANGE - 40) : far + rnd() * 10, type = pick(['veh_hatch', 'veh_sedan', 'veh_auto', 'veh_scooter', 'veh_bus']);
        let ok = true; for (const o of cars) if (!o.dead && o.onc && o.lane === l && Math.abs(o.x - x) < 26) ok = false; if (ok) spawnCar(type, l, x, 6.5 + l * 0.6 + rnd() * 2, { oncoming: true }); }
}
function leaderOf(o, zExtra) {
    let best = null, bg = 1e9;
    for (const q of cars) { if (q === o || q.dead || q.onc || q.x <= o.x) continue;
        const m = q.hz + o.hz + 0.2; if (Math.abs(q.z - o.z) > m && (zExtra == null || Math.abs(q.z - zExtra) > m)) continue;
        const g = q.x - o.x - q.hx - o.hx; if (g < bg) { bg = g; best = q; } }
    return best;
}
function trafficStep(dt, time) {
    const firsts = [null, null, null], P = run.period, cruise = cruiseOf(P);
    const app = (state === 'run' || state === 'arrive') && pl.x > run.legEnd - Math.max(HO.clearFrom, pl.vf * 9), yieldOn = app && pl.x > run.legEnd - HO.yieldFrom && pl.z > LANES[2] + 0.5;
    if (app && run.oncHold == null) { const h = run.arr.h; run.oncHold = run.campusX + (h && h.arcEnd ? h.arcEnd[0] : 20) + 9; }
    for (const o of cars) { if (o.dead || o.onc) continue; if (o.boost > 0) o.boost -= dt; if (o.shaken > 0) o.shaken -= dt; if (o.lcCool > 0) o.lcCool -= dt; if (o.dyn > 0) continue;
        const l = nearLane(o.z); if (o.x - o.hx > pl.x + CAR.hx + 3 && o.x - pl.x < 60 && (!firsts[l] || o.x < firsts[l].x)) firsts[l] = o; }
    if (state === 'run' && firsts.every(Boolean)) { const xs = firsts.map(o => o.x); if (Math.max(...xs) - Math.min(...xs) < 18) { const f = firsts.reduce((b, o) => o.x > b.x ? o : b); if (!(f.boost > 0) && !f.script) f.boost = 6; } }
    for (const o of cars) {
        if (o.dead) continue;
        if (o.onc) { let held = onHold(o);
            if (!held && run.oncHold != null && o.x > run.oncHold) { let g = o.x - run.oncHold - o.hx; for (const q of cars) if (q !== o && !q.dead && q.onc && q.lane === o.lane && q.x < o.x && q.x > run.oncHold) g = Math.min(g, o.x - q.x - o.hx - q.hx - 2.2); held = g < o.v * o.v / 10 + 1.5; }      // a queue, one behind another
            if (o.relT > 0) { o.relT -= dt; held = true; }
            o.v = held ? Math.max(0, o.v - 5 * dt) : Math.min(o.vWant, o.v + 2 * dt); o.brake = held ? 1 : 0; o.x -= o.v * dt; o.m += o.v * dt; continue; }
        if (o.dyn > 0) {                                                 // pushed: the physics owns it for a moment
            o.dyn -= dt; const b = o.body; o.x = b.position.x; o.z = b.position.z; const q = b.quaternion; o.yaw = 2 * Math.atan2(q.y, q.w);
            const vf = b.velocity.x * Math.cos(o.yaw) - b.velocity.z * Math.sin(o.yaw); o.v = Math.max(0, vf); o.m += vf * dt; o.brake = 1; if (o.shaken > 0) o.ind = 2;
            if (o.dyn <= 0) { b.type = CANNON.Body.KINEMATIC; b.collisionFilterGroup = GRP.TRAFFIC; b.collisionFilterMask = MASK_T; b.angularVelocity.setZero(); o.lane = nearLane(o.z); o.dyn = 0; o.lc = null; o.path = null; }
            continue;
        }
        if (o.path) { pathStep(o, dt); continue; }
        if (o.passer && !o.hk && o.x > pl.x - 14 && o.x < pl.x) { o.hk = true; if (o.type !== 'veh_scooter') honkFrom(o); }
        let vw = o.vWant, stopG = 1e9, ind = 0;
        const zoneA = app && o.x > pl.x - 8 && o.x < run.legEnd + 34;
        if (zoneA) { o.fareX = null; if (o.lane === 2 && !o.lc) { if (laneFree(1, o, 6) && !(Math.abs(o.x - pl.x) < o.hx + CAR.hx + 10 && pl.z > LANES[2] + 0.5)) o.lc = { to: 1, t: 0, wait: 0.2, dur: 1.6, z0: o.z }; else o.boost = Math.max(o.boost, 0.4); }
            if (o.lc && state === 'arrive' && Math.abs(o.x - pl.x) < o.hx + CAR.hx + 3 && (LANES[o.lc.to] - o.z) * (pl.z - o.z) > 0) { o.lane = nearLane(o.z); o.lc = null; o.lcCool = 3; } }      // moving across you as the game pulls you in: it stays where it is
        if (yieldOn && o.z < pl.z && Math.abs(o.x - pl.x) < 24) vw = o.x > pl.x - 2 ? Math.max(vw * 1.5, 13) : vw * 0.3;      // between you and the kerb: beside or ahead of you it gets on, behind you it lets you through
        if (o.boost > 0) vw *= 1.5;
        if (state === 'arrive' && o.x > pl.x + 2) vw = Math.max(vw, 13);      // whatever is ahead when the game takes the wheel gets on, out of the shot
        if (o.shaken > 0) { vw *= 0.6; ind = 2; }
        if (o.type === 'veh_bus' && o.lane === 2 && !o.stop && !o.stopDone) { const st = run.stops.find(q => !q.used && q.x0 > o.x + 4 && q.x0 - o.x < 70); if (st) { o.stop = st; st.used = true; o.stopT = 0; } }
        if (o.stop && (o.lane !== 2 || o.lc)) o.stop = null;              // only from the kerb lane: nobody stops for a bus stop in the middle of the road
        if (o.stop) { const g = o.stop.at - o.x; stopG = Math.max(0.02, g + 0.2); ind = -1; if (o.v < 0.25 && g < 4.5) { o.stopT += dt; if (o.stopT > 3) { o.stop = null; o.stopDone = true; o.lcCool = 3; o.leaving = 1.6; o.bayOut = true; } } }
        if (o.type === 'veh_auto' && P >= 2 && !o.fareDone && !zoneA && o.lane === 2 && o.fareX == null && o.x - pl.x > 30 && o.x - pl.x < 80 && rnd() < 0.24 * dt) o.fareX = o.x + 26;   // a fare at the kerb: hazards first, then a stop
        if (o.fareX != null && (o.lane !== 2 || o.lc)) o.fareX = null;      // only from the kerb lane: moved out for roadworks, the fare is off
        if (o.fareX != null) { ind = 2; const g = o.fareX - o.x - o.hx; if (g < 16) stopG = Math.max(0.02, g); if (o.v < 0.25 && g < 4) { o.fareT = (o.fareT || 0) + dt; if (o.fareT > 2.2) { o.fareX = null; o.fareDone = true; o.leaving = 1; } } }
        if (o.leaving > 0) { o.leaving -= dt; ind = 1; if (o.leaving > 0.4) stopG = Math.min(stopG, o.v > 0.5 ? 1e9 : 0.02); }
        const zEx = o.lc ? LANES[o.lc.to] : null, lead = leaderOf(o, zEx);
        const DR = DRIVER[o.type]; let gap = lead ? lead.x - o.x - lead.hx - o.hx : 1e9, vl = lead ? lead.v : vw, s0 = DR.s0, youG = 1e9;
        if (Math.abs(pl.z - o.z) < o.hz + CAR.hz + 0.25 && pl.x > o.x) { const g = pl.x - o.x - CAR.hx - o.hx; youG = g; if (g < gap) { gap = g; vl = pl.vf; s0 = 7; }
            if (g < 5 && g > 0 && pl.vf < o.v - 1.5 && !o.honked && state === 'run') { o.honked = true; if (o.type !== 'veh_scooter') honkFrom(o); } }       // you cut it up: it brakes and tells you
        else if (o.honked && pl.x < o.x) o.honked = false;
        const closure = run.closures.find(c => c.lanes.includes(o.lane) && c.x1 > o.x && c.x0 - o.x < 90);
        if (closure && !o.lc) { const to = o.lane - 1; if (to >= 0 && laneFree(to, o, 9)) o.lc = { to, t: 0, wait: 0.9, dur: 2.2, z0: o.z }; }
        if (closure) { const g = closure.x0 - o.x - o.hx - (o.lc ? 0 : 3); if (g < gap) { gap = Math.max(0.01, g); vl = 0; } }
        const rg = ruleGap(o); if (rg < gap) { gap = rg; vl = 0; }
        if (stopG < gap) { gap = stopG; vl = 0; }
        for (const w of run.waters) if (o.x > w.x0 && o.x < w.x1) { vw = Math.min(vw, 6); break; }
        for (const r of run.rules) if (r.type === 'school' && o.x > r.x0 - 10 && o.x < r.x1) { vw = Math.min(vw, r.limit / 3.6 * 0.9); break; }
        if (!o.lc && !closure && o.lcCool <= 0 && o.type !== 'veh_bus' && o.type !== 'veh_scooter' && !o.stop && o.fareX == null && lead && gap < 28 && lead.v < vw - 0.8) {
            for (const to of [o.lane - 1, o.lane + 1]) { if (to < 0 || to >= NL || (to === 0 && o.type === 'veh_auto') || laneClosedAt(to, o.x, o.x + 40) || !laneFree(to, o, 10)) continue; o.lc = { to, t: 0, wait: P >= 3 ? 1.0 : 1.2, dur: 2.0, z0: o.z }; break; }
            o.lcCool = 2.2;
        }
        if (!o.lc && !closure && !zoneA && o.lcCool <= 0 && (o.type === 'veh_bus' || o.type === 'veh_auto') && o.lane < 2 && !o.script && !laneClosedAt(o.lane + 1, o.x, o.x + 60) && laneFree(o.lane + 1, o, 12)) {
            let slow = false; for (const q of cars) if (!q.dead && !q.onc && q !== o && q.lane === o.lane + 1 && q.x > o.x && q.x - o.x < 45 && q.v < o.vWant - 1) { slow = true; break; }
            if (!slow) o.lc = { to: o.lane + 1, t: 0, wait: 1.2, dur: 2.4, z0: o.z }; o.lcCool = 3;
        }
        let zGoal = LANES[o.lane], zr = 1.2;
        if (o.stop && o.x > o.stop.x0 - 6) { zGoal = o.stop.z; zr = 1.4; }
        if (o.type === 'veh_scooter') { o.wv = (o.wv || rnd() * 6) + dt;
            if (lead && gap < 14 && lead.v < vw - 0.5) { o.filter = o.filter || (o.lane === 0 ? 1 : o.lane === 2 ? -1 : rnd() < 0.5 ? -1 : 1); }
            else if (!lead || gap > 22) o.filter = 0;
            zGoal += (o.filter ? o.filter * LANE_W / 2 : 0) + Math.sin(o.wv * 0.9) * 0.28; zr = 1.6; if (o.filter && Math.abs(o.z - zGoal) < 0.5) { const l2 = leaderOf(o, null); gap = l2 ? l2.x - o.x - l2.hx - o.hx : 1e9; vl = l2 ? l2.v : vw; if (rg < gap) { gap = rg; vl = 0; } } }
        let v = o.v, acc;
        if (gap <= 0.05) acc = -12;
        else { const ss = s0 + v * DR.T + v * (v - vl) / (2 * Math.sqrt(DR.a * IDM_B)); acc = DR.a * (1 - Math.pow(v / Math.max(0.1, vw), 4) - Math.pow(Math.max(0, ss) / gap, 2)); }
        acc = Math.max(-9, Math.min(acc, DR.a)); v = clamp(v + acc * dt, 0, Math.max(vw, o.v));
        if (youG < 14) v = Math.min(v, Math.max(0, pl.vf) + Math.sqrt(28 * Math.max(0, youG - 0.4)));      // you stopped dead or cut in: it stands on the brakes rather than run you down
        o.v = v; o.x += v * dt; o.m += v * dt;
        o.brake += ((acc < -0.8 || v < 0.3 ? 1 : 0) - o.brake) * Math.min(1, dt * 12);
        o.ind = ind || (o.lc ? Math.sign(LANES[o.lc.to] - o.z) : 0);
        let zv = 0;
        if (o.lc) { const L = o.lc; L.t += dt; if (L.t > L.wait) { L.k = clamp01((L.k || 0) + dt / Math.max(L.dur, Math.min(18 / Math.max(v, 0.5), 5))); const z1 = L.z0 + (LANES[L.to] - L.z0) * smoother(L.k); zv = (z1 - o.z) / Math.max(dt, 1e-3); o.z = z1; if (L.k >= 1) { o.lane = L.to; o.lc = null; o.lcCool = 4; } } }      // the slower it rolls the longer it takes to cross: no sliding sideways at a crawl
        else { const d = zGoal - o.z; if (Math.abs(d) > 0.01) { const z1 = o.z + clamp(d * 1.5, -zr, zr) * dt * clamp01(v / 2); zv = (z1 - o.z) / Math.max(dt, 1e-3); o.z = z1; } }
        const yawT = -Math.atan2(zv, Math.max(v, 4)); o.yaw += (yawT - o.yaw) * Math.min(1, dt * 7);
        o.lean = o.type === 'veh_scooter' ? clamp(-zv * 0.08, -0.22, 0.22) : 0;
        const b = o.body; if (b) { b.position.set(o.x, BODY_H + ROAD_Y, o.z); b.quaternion.setFromEuler(0, o.yaw, 0); b.velocity.set(v * Math.cos(o.yaw), 0, -v * Math.sin(o.yaw)); b.angularVelocity.setZero(); b.aabbNeedsUpdate = true; }
    }
    for (const o of cars) { if (o.dead) continue; if (o.x < pl.x - BEHIND - 40 || (!o.onc && o.x > pl.x + RANGE + 24)) retireCar(o); }
    if (cars.length > 80) for (let i = cars.length - 1; i >= 0; i--) if (cars[i].dead) cars.splice(i, 1);
    if (props.length > 90) for (let i = props.length - 1; i >= 0; i--) if (props[i].dead) props.splice(i, 1);
    if (run.holes.length > 60) { for (const h of run.holes) if (h.x < pl.x - 30 && !h.gone) { pools.pothole.put(h.i); h.gone = true; } run.holes = run.holes.filter(h => !h.gone); }
    if (run.breakers.length > 30) run.breakers = run.breakers.filter(b => b.x > pl.x - 30);
    if (run.closures.length > 12) run.closures = run.closures.filter(c => c.x1 > pl.x - 30);
    if (run.stops.length > 12) run.stops = run.stops.filter(c => c.x1 > pl.x - 30);
    if (run.merges.length > 12) run.merges = run.merges.filter(c => c.x > pl.x - 30);
    if (run.waters.length > 12) run.waters = run.waters.filter(c => c.x1 > pl.x - 30);
    for (const m of run.merges) { if (m.used || m.x - pl.x > 150 || m.x - pl.x < 70 || P < 2 || rnd() > 1.2 * dt) continue; m.used = true;
        const type = pick(['veh_hatch', 'veh_auto', 'veh_sedan', 'veh_scooter']), o = spawnCar(type, m.to, m.x, 0); if (o) { o.z = m.z0; o.yaw = -Math.PI / 2; o.vWant = driverSpeed(type); o.path = { s: 0, x0: m.x, wait: true, zStop: m.zStop, to: m.to }; } }
    if (state === 'run') {
        for (const o of cars) { if (o.dead || o.onc || o.nm || o.dyn > 0 || o.x > pl.x) continue; if (pl.x - o.x > CAR.hx + o.hx + 1) continue;
            const gapZ = Math.abs(o.z - pl.z) - o.hz - CAR.hz; if (gapZ < 0.55 && gapZ > 0 && pl.vf - o.v > 2) { o.nm = true; if (run.near < 40) { run.near++; run.nearPts += 10; pop('Close pass +10'); } } }
        let gl = pl.z + KERB - CAR.hz, gr = -MEDIAN - CAR.hz - pl.z, cars2 = 0;
        for (const o of cars) { if (o.dead || o.onc || Math.abs(o.x - pl.x) > o.hx + CAR.hx) continue; const g = Math.abs(o.z - pl.z) - o.hz - CAR.hz; if (g < 0) continue; cars2++; if (o.z < pl.z) gl = Math.min(gl, g); else gr = Math.min(gr, g); }
        if (cars2 >= 1 && gl < 0.7 && gr < 0.7 && pl.vf > 4) { run.sqT += dt; if (run.sqT > 0.2 && time - run.sqAt > 2.5) { run.sqAt = time; run.squeezes++; run.sqPts += 25; pop('Squeeze +25'); firstTime('squeeze', 'The auto fits where cars do not', 2.4); } } else run.sqT = 0;
    }
}
function pathStep(o, dt) {
    const P = o.path, zStop = P.zStop;
    if (P.wait) {
        const g = zStop - o.z; let vw = o.vWant * 0.7; if (g < 7) vw *= clamp01(g / 7);
        let clear = true; for (const q of cars) if (!q.dead && !q.onc && q !== o && !q.path && Math.abs(q.z - LANES[P.to]) < 2.2 && q.x > P.x0 - 16 && q.x < P.x0 + 22) clear = false;
        const you = Math.abs(pl.z - LANES[P.to]) < 2.3 ? (P.x0 - pl.x) / Math.max(2, pl.vf) : 99; if (you < 2.6 && you > -1) clear = false;
        o.ind = -1; o.brake = g < 6 && !clear ? 1 : 0;
        if (g < 1 && clear) { P.wait = false; P.s = 0; P.z1 = o.z; } else { o.v = clamp(o.v + clamp(vw - o.v, -4 * dt, 2 * dt), 0, 9); o.z = Math.min(zStop, o.z + o.v * dt); o.m += o.v * dt; }
    } else {
        o.v = Math.min(o.vWant, o.v + 2 * dt); const R = LANES[P.to] - P.z1, Lg = R * Math.PI / 2; P.s += o.v * dt; const a = Math.min(1, P.s / Lg) * Math.PI / 2;
        o.x = P.x0 + R * (1 - Math.cos(a)); o.z = P.z1 + R * Math.sin(a); o.yaw = -(Math.PI / 2 - a); o.m += o.v * dt; o.brake = 0; o.ind = -1;
        if (a >= Math.PI / 2 - 1e-3) { o.path = null; o.lane = P.to; o.z = LANES[P.to]; o.yaw = 0; o.ind = 0; }
    }
    const b = o.body; if (b) { b.position.set(o.x, BODY_H + ROAD_Y, o.z); b.quaternion.setFromEuler(0, o.yaw, 0); b.velocity.set(o.v * Math.cos(o.yaw), 0, -o.v * Math.sin(o.yaw)); b.angularVelocity.setZero(); b.aabbNeedsUpdate = true; }
}

const PLAN_D = 170;
function lampMats() { if (!lampMats.m) lampMats.m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }); return lampMats.m; }
function liveLamp(part) { if (part && part.isMesh && part.material !== lampMats()) part.material = lampMats(); return part; }
function countFace(part) {
    if (!part || !part.isMesh) return null;
    if (part.userData.face) return part.userData.face;
    const c = document.createElement('canvas'); c.width = 128; c.height = 96; const tx = new THREE.CanvasTexture(c); tx.flipY = false; tx.encoding = THREE.sRGBEncoding; tx.anisotropy = 4;
    part.material = new THREE.MeshBasicMaterial({ map: tx });
    const f = { draw(txt, col) { if (f.t === txt + col) return; f.t = txt + col; const g = c.getContext('2d'); g.fillStyle = '#07080c'; g.fillRect(0, 0, 128, 96); g.fillStyle = col; g.font = '700 66px Orbitron, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 64, 52); tx.needsUpdate = true; } };
    part.userData.face = f; return f;
}
const SIG_COL = { red: '#ff3b30', amber: '#ffb020', green: '#30d158' };
function addSignal(T, h) {
    const r = { type: 'signal', T, stop: T.x + h.stopX, x: T.x + h.sigX, phase: 'red', t: 99, plan: null, lamps: { red: liveLamp(T.parts[h.lamps[0]]), amber: liveLamp(T.parts[h.lamps[1]]), green: liveLamp(T.parts[h.lamps[2]]) }, face: countFace(T.parts[h.count]), crossed: false };
    run.rules.push(r); showSignal(r);
}
function showSignal(r) { for (const k in r.lamps) if (r.lamps[k]) r.lamps[k].visible = k === r.phase; if (r.face) r.face.draw(r.phase === 'amber' ? '' : String(Math.min(99, Math.ceil(r.t))), SIG_COL[r.phase]); }
function signalStep(r, dt) {
    const d = r.stop - (pl.x + CAR.hx), eta = d / Math.max(4, cruiseOf(run.period));
    if (!r.plan && d < PLAN_D) {                                         // plan it once, as you come up to it
        const beat = run.period >= 2 ? rnd() < 0.45 : !!run.script;      // green now, ending as a steady driver arrives: push to make it, or ease off and wait
        if (beat) { r.plan = 'beat'; r.phase = 'green'; r.t = Math.max(2.5, eta - 1.2); } else { r.plan = 'wave'; r.phase = 'red'; r.t = Math.max(1.5, eta - 4); }
    }
    if (!r.plan) { showSignal(r); return; }
    r.t -= dt;
    if (r.phase === 'red' && pl.v < 0.6 && d < 26 && d > -1.5 && r.t > 3) r.t = 3;      // waiting at the line never costs more than 3 s
    if (r.t <= 0) { if (r.phase === 'red') { r.phase = 'green'; r.t = 9; } else if (r.phase === 'green') { r.phase = 'amber'; r.t = 2.2; } else { r.phase = 'red'; r.t = 3; } }
    showSignal(r);
    if (state !== 'run' || r.crossed) return;
    if (r.phase !== 'green' && d < 45 && d > 0) firstTime('signal', 'Ease off, the signal is changing', 2.6);
    if (d < 0 && !r.atLine) r.atLine = r.phase;                         // what the light showed as your bumper reached the line: amber is legal, and a nose just over it at a stop is forgiven
    if (d < -1.4) { r.crossed = true;
        if (r.atLine === 'red') { sound('whistle'); return over('red'); }
        run.cleanN++; run.cleanPts += 20; if (r.atLine === 'green') pop('On green +20'); }
}
function addCrossing(T, h) {
    const parts = T.parts, gates = Object.keys(h.gates || {}).map(n => ({ node: parts[n], open: h.gates[n].open, closed: h.gates[n].closed }));
    const r = { type: 'crossing', T, x: T.x + h.x, gate0: T.x + h.gateX[0], gate1: T.x + h.gateX[1], state: 'idle', t: 0, down: 0, gates, lampA: liveLamp(parts[h.lamps && h.lamps[0]]), lampB: liveLamp(parts[h.lamps && h.lamps[1]]), train: parts[h.trainNode], trainLen: h.trainLen || 81, trainInfo: (T.data.parts && T.data.parts[h.trainNode]) || {}, active: run.period >= 2 && rnd() < 0.6 || !!T.forceCrossing };
    if (r.train) r.train.visible = false; if (r.lampA) r.lampA.visible = false; if (r.lampB) r.lampB.visible = false;
    for (const g of gates) if (g.node) g.node.rotation.x = g.open;
    r.done = () => { if (r.bar) { r.bar.collisionResponse = false; r.bar.position.y = -60; r.bar.aabbNeedsUpdate = true; } if (r.tb) { r.tb.collisionResponse = false; r.tb.position.y = -60; r.tb.aabbNeedsUpdate = true; } if (r.train) r.train.visible = false; };
    run.rules.push(r);
}
const WARN_S = 3.0, LOWER_S = 1.4, RAISE_S = 1.2, TRAIN_V = 26;
function crossingStep(r, dt) {
    if (r.state === 'over') return;
    const d = r.gate0 - (pl.x + CAR.hx), eta = d / Math.max(4, cruiseOf(run.period));
    if (r.state === 'idle') { if (r.active && eta < 8.4 && d > 0) { r.state = 'warn'; r.t = 0; r.dir = rnd() < 0.5 ? 1 : -1; firstTime('train', 'Bells mean a train. Ease off.', 2.6); } else return; }
    r.t += dt;
    const tDown = WARN_S + LOWER_S, tTrain = (r.trainLen + 34) / TRAIN_V, tUp = tDown + tTrain;
    r.down = r.t < WARN_S ? 0 : r.t < tDown ? smooth((r.t - WARN_S) / LOWER_S) : r.t < tUp ? 1 : 1 - smooth((r.t - tUp) / RAISE_S);
    for (const g of r.gates) if (g.node) g.node.rotation.x = g.open + (g.closed - g.open) * r.down;
    const on = r.t < tUp + RAISE_S, fl = Math.floor(r.t * 2.4) % 2 === 0; if (r.lampA) r.lampA.visible = on && fl; if (r.lampB) r.lampB.visible = on && !fl;
    if (on && Math.floor(r.t / 1.25) !== Math.floor((r.t - dt) / 1.25)) sound('bell', { gain: 0.55 });
    if (!r.bar) { const TT = r.T;
        if (!TT.bar) { TT.bar = new CANNON.Body({ mass: 0, material: mats.wall, shape: new CANNON.Box(new CANNON.Vec3(0.12, 1.5, (KERB - MEDIAN) / 2)), collisionFilterGroup: GRP.WALL, collisionFilterMask: GRP.CAR | GRP.PUSHED | GRP.PROP }); TT.bar.userData = { kind: 'block', end: 'boom' }; world.addBody(TT.bar);
            TT.tb = new CANNON.Body({ mass: 0, type: CANNON.Body.KINEMATIC, material: mats.wall, shape: new CANNON.Box(new CANNON.Vec3(1.7, 1.5, r.trainLen / 2)), collisionFilterGroup: GRP.WALL, collisionFilterMask: GRP.CAR }); TT.tb.userData = { kind: 'block', end: 'train' }; world.addBody(TT.tb); }
        r.bar = TT.bar; r.tb = TT.tb; r.bar.position.set(r.gate0, -60, -(KERB + MEDIAN) / 2); r.tb.position.set(r.x, -60, 0); }
    const barOn = r.down > 0.7; r.bar.collisionResponse = barOn; r.bar.position.y = barOn ? 1.5 : -60; r.bar.aabbNeedsUpdate = true;
    const parkZ = r.trainInfo.parkZ != null ? r.trainInfo.parkZ : -33.5, s = (r.t - tDown) * TRAIN_V, front = parkZ + s, zc = front - r.trainLen / 2, running = r.t > tDown && r.t < tUp + 0.2;   // out of the dark north arch, along +z
    if (r.train) { r.train.visible = running; if (running) r.train.position.z = front; }
    r.tb.collisionResponse = running; r.tb.position.set(r.x, running ? 1.5 : -60, zc); r.tb.velocity.set(0, 0, TRAIN_V); r.tb.aabbNeedsUpdate = true;
    if (r.t > tUp + RAISE_S) { r.state = 'over'; r.active = false; r.down = 0; r.tb.velocity.setZero(); if (r.train) r.train.visible = false; if (state === 'run' && pl.x < r.gate1) { run.cleanN++; run.cleanPts += 30; } }
}
function addZebra(T, h) {
    const L = h.lamps || {}, r = { type: 'zebra', T, stop: T.x + h.stopX, x0: T.x + h.x0, x1: T.x + h.x1, state: 'wait', t: 0, group: [], onRoad: false, crossed: false, red: liveLamp(T.parts[L.red]), green: liveLamp(T.parts[L.green]) };
    if (r.red) r.red.visible = false; if (r.green) r.green.visible = true;     // the lamps face you: green for traffic until people go
    const n = 3 + Math.floor(rnd() * 3); for (let k = 0; k < n; k++) { const p = spawnPerson(r.x0 + 0.3 + rnd() * Math.max(1, r.x1 - r.x0 - 0.6), -1, { stand: true }); if (!p) continue; p.z = -KERB - 0.5 - rnd() * 1.6; p.ry = -Math.PI / 2; p.zebra = r; r.group.push(p); }
    r.done = () => { for (const p of r.group) p.zebra = null; };
    run.rules.push(r);
}
function zebraStep(r, dt) {
    const d = r.stop - (pl.x + CAR.hx), eta = d / Math.max(4, cruiseOf(run.period));
    if (r.state === 'wait' && run.period >= 2 && eta < 6.6 && d > 0 && r.group.length) { r.state = 'go'; r.t = 0; if (r.red) r.red.visible = true; if (r.green) r.green.visible = false; firstTime('zebra', 'People crossing. Stop at the line.', 2.6); for (const p of r.group) { p.v = (1.5 + rnd() * 0.25); p.vz = p.v; p.ry = -Math.PI / 2; p.delay = rnd() * 0.5; } }
    if (r.state === 'go') { r.t += dt; r.onRoad = r.group.some(p => p.z > -KERB - 0.1 && p.z < -MEDIAN + 0.1);
        if (r.t > 1.2 && !r.onRoad && r.group.every(p => p.z >= -MEDIAN)) { r.state = 'clear'; if (r.red) r.red.visible = false; if (r.green) r.green.visible = true; } }
    r.holdOnc = r.state === 'go' || r.group.some(p => p.z > MEDIAN && p.z < KERB);
    if (state !== 'run' || r.crossed) return;
    if (d < -0.4) { r.crossed = true; if (r.state === 'go' && r.t > 0.2 && r.group.some(p => p.z < -MEDIAN)) { sound('whistle'); return over('zebra'); } if (r.state !== 'wait') { run.cleanN++; run.cleanPts += 25; pop('Stopped for people +25'); } }
}
function addSchool(T, h) {
    const r = { type: 'school', T, x0: T.x + h.x0, x1: T.x + h.x1, cam: T.x + (h.camX != null ? h.camX : 32), limit: 25, crossed: false };
    run.rules.push(r); const gx = T.x + (h.gateX != null ? h.gateX : 20); for (let n = 0; n < 6; n++) { const p = spawnPerson(gx - 6 + rnd() * 12, -1, { outfit: 'person_school', stand: rnd() < 0.5 }); if (p) p.v *= 0.9; }
}
function schoolStep(r) {
    const d = r.x0 - pl.x; if (d < 70 && pl.x < r.x1) { firstTime('school', 'School zone: 25 km/h', 3); run.limit = r.limit; }
    if (state !== 'run' || r.crossed) return;
    if (pl.x + CAR.hx > r.cam) { r.crossed = true; if (pl.v * 3.6 > r.limit + 2) { sound('whistle'); return over('school'); } run.cleanN++; run.cleanPts += 30; pop('Under 25 past the school +30'); }
}
function rulesStep(dt) { run.limit = 0; for (const r of run.rules) { if (r.type === 'signal') signalStep(r, dt); else if (r.type === 'crossing') crossingStep(r, dt); else if (r.type === 'zebra') zebraStep(r, dt); else if (r.type === 'school') schoolStep(r); if (state !== 'run' && state !== 'over' && state !== 'results') break; } }
function ruleGap(o) {
    let g = 1e9; const front = o.x + o.hx;
    if (run.hold != null && front < run.hold) g = Math.max(0.02, run.hold - front);    // nothing comes through the arrival shot
    for (const r of run.rules) {
        if (r.type === 'signal') { if (r.phase === 'green' || front > r.stop + 0.5) continue; const d = r.stop - front; if (r.phase === 'amber' && o.v * o.v / 8 > d) continue; if (d < g) g = Math.max(0.02, d - 0.4); }
        else if (r.type === 'crossing') { if (r.state !== 'warn' || front > r.gate0 - 0.5) continue; const d = r.gate0 - front; if (r.down < 0.02 && o.v * o.v / 8 > d) continue; if (d < g) g = Math.max(0.02, d - 1); }
        else if (r.type === 'zebra') { if (r.state !== 'go' || front > r.stop + 0.3) continue; const d = r.stop - front; if (d < g) g = Math.max(0.02, d - 0.4); }
    }
    return g;
}
const onHold = o => { for (const r of run.rules) if (r.type === 'zebra' && r.holdOnc && o.x > r.x1 && o.x - r.x1 < 26) return true; if (run.rules.length) for (const r of run.rules) if (r.type === 'crossing' && r.state === 'warn' && o.x > r.gate1 && o.x - r.gate1 < 26) return true; return false; };
function laneFree(to, o, need) {
    if (Math.abs(pl.x - o.x) < need + 2 && Math.abs(pl.z - LANES[to]) < 2.4) return false;
    return laneRoom(to, o.x, need);
}
const nearLane = z => { let b = 0, d = 1e9; for (let l = 0; l < NL; l++) { const e = Math.abs(LANES[l] - z); if (e < d) { d = e; b = l; } } return b; };
function honkFrom(o) { sound('honk', { pan: clamp((o.z - pl.z) * 0.1, -0.8, 0.8), rate: o.type === 'veh_bus' ? 0.7 : o.type === 'veh_scooter' ? 1.4 : 1 }); }
let hornN = 0;                          // how many times the horn went, for the tests
function hornNow() {                 // your horn: vehicles ahead in your lane with room shuffle over; the city answers
    hornN++; sound('horn'); let any = false;
    for (const o of cars) { if (o.dead || o.onc || o.dyn > 0 || o.lc) continue; if (o.x < pl.x || o.x - pl.x > 45) continue; if (Math.abs(o.z - pl.z) > LANE_W * 0.7) continue;
        for (const to of [o.lane + 1, o.lane - 1]) { if (to < 0 || to >= NL || laneClosedAt(to, o.x, o.x + 30) || !laneRoom(to, o.x, 8)) continue; o.lc = { to, t: 0, wait: 0.25, dur: 1.6, z0: o.z }; any = true; break; } }
    if (any && rnd() < 0.5) setTimeout(() => sound('honk', { pan: (rnd() - 0.5), rate: 0.9 + rnd() * 0.3, gain: 0.5 }), 260 + rnd() * 300);
}

const retirePerson = o => { pools[o.pool].put(o.i); if (o.blob >= 0) pools.blob.put(o.blob); o.dead = true; };
const OUTFITS = { person: ['#E63946', '#F1FAEE', '#457B9D', '#5B6B7F', '#2A9D8F', '#E9C46A', '#8D99AE', '#3A86FF'], person_kurta: ['#F4EBDC', '#FFFFFF', '#B8C4CE', '#C9DCE8'],
    person_saree: ['#C1121F', '#D9480F', '#F59F00', '#2B8A3E', '#1864AB', '#A61E4D'], person_school: ['#F8F9FA', '#E7F5FF'] };
function spawnPerson(x, side, o2 = {}) {
    const k = o2.outfit || pick(['person', 'person', 'person_kurta', 'person_saree']), pool = pools[k]; if (!pool) return null; const i = pool.take(); if (i < 0) return null;
    const stand = o2.stand != null ? o2.stand : rnd() < 0.2, dir = rnd() < 0.5 ? 1 : -1;
    const o = { pool: k, i, x, z: side * (11.9 + rnd() * 1.7), v: stand ? 0 : (1.1 + rnd() * 0.5) * (k === 'person_saree' ? 0.88 : 1), dir, ry: stand ? (side > 0 ? -Math.PI / 2 : Math.PI / 2) + (rnd() - 0.5) * 1.4 : (dir > 0 ? 0 : Math.PI), sc: k === 'person_school' ? 0.88 + rnd() * 0.1 : 0.95 + rnd() * 0.1, m: rnd() * 10, seed: rnd(), blob: pools.blob.take() };
    if (side < 0 && run && x > run.campusX - 2 && x < run.campusX + 42) o.z = -14.5;      // on the paving at the campus, not on the red bay
    pool.color(i, LINc(pick(OUTFITS[k]))); people.push(o); return o;
}
function peopleStep(dt) {
    let n = 0;
    for (const o of people) { if (o.dead) continue;
        if (o.duck) { const D = o.duck; D.t += dt; const k = smooth(clamp01(D.t / D.dur)); o.x = D.x0 + (D.x1 - D.x0) * k; o.z = D.z0 + (D.z1 - D.z0) * k; o.sy = D.s0 + (D.s1 - D.s0) * k; o.m += dt * 0.8; o.gy = o.cH ? ROAD_Y : o.gy; if (D.t >= D.dur) { o.duck = null; if (D.seat) { seatTaken(); continue; } o.sy = 1; if (D.walk) o.walkTo = D.walk; } continue; }      // ducking in or out under the hood
        if (o.walkTo) { const W = o.walkTo, dx = W.x - o.x, dz = W.z - o.z, L = Math.hypot(dx, dz); let wv = o.wv || 1.5;
            if (o.sep && run.crowdList) for (const q of run.crowdList) { if (q === o || q.dead || !q.walkTo) continue; const ax = q.x - o.x, az = q.z - o.z; if (ax * ax + az * az < 0.5 && ax * dx + az * dz > 0) { wv *= 0.4; break; } }      // nobody walks through anybody: they fall in behind
            if (L < 0.25) { o.walkTo = W.then || null; o.v = o.walkTo ? o.v : 0; if (!o.walkTo) { if (W.seat) { boardNow(o, W.seat); continue; } if (o.gone) { retirePerson(o); continue; } if (o.keep) { if (W.face != null) o.ry = W.face; } else { o.zebra = null; o.dir = 0; } } } else { o.x += dx / L * wv * dt; o.z += dz / L * wv * dt; o.m += wv * dt; o.ry = Math.atan2(-dz, dx); } }
        else if (o.zebra) { if (o.vz) { if (o.delay > 0) o.delay -= dt; else { o.z += o.vz * dt; o.m += o.vz * dt; } if (o.z > KERB + 1.2) { o.vz = 0; o.v = 1.3; o.zebra = null; o.dir = 1; o.ry = 0; } } }
        else { o.x += o.v * o.dir * dt; o.m += o.v * dt; }
        o.gy = o.cH ? campusY(o) : Math.abs(o.z) < KERB ? ROAD_Y : 0.2;
        if (o.x < pl.x - BEHIND - 30 || (o.zebra && o.zebra.T && o.x < pl.x - 30)) retirePerson(o); else if (!o.zebra) n++; }
    if (people.length > 60) for (let i = people.length - 1; i >= 0; i--) if (people[i].dead) people.splice(i, 1);
    for (let k = n; k < (FULL ? 26 : PHC === 'C' ? 8 : PHC === 'B' ? 10 : 14); k++) spawnPerson(run && pl.x > START_X + 5 ? pl.x + RANGE - 40 + rnd() * 40 : pl.x + 15 + rnd() * (RANGE - 20), rnd() < 0.5 ? -1 : 1);
}

const keys = new Set(), touch = { left: new Set(), right: new Set(), brake: false, push: false }, qa = { steer: 0, throttle: 0, brake: 0, on: false };
const STICK = Q.get('ctl') !== 'pads';
const stk = { id: null, x0: 0, y0: 0, x: 0, y: 0, moved: false }, taps = new Map();
if (STICK) ui.thumb.textContent = 'DRAG: UP TO GO, DOWN TO BRAKE, SIDEWAYS TO STEER. TAP FOR HORN';
const stickR = () => Math.max(48, Math.min(72, Math.min(innerWidth, innerHeight) * 0.16));
function stickDraw() { const R = stickR(); let dx = stk.x - stk.x0, dy = stk.y - stk.y0; const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
    ui.stick.style.setProperty('--r', R + 'px'); ui.stick.style.transform = `translate3d(${stk.x0 - R}px, ${stk.y0 - R}px, 0)`; ui.stickKnob.style.transform = `translate3d(${dx}px, ${dy}px, 0)`; }
function stickEnd() { stk.id = null; ui.stick.classList.remove('on'); }
function stickMove(e) { if (e.pointerId !== stk.id) return; stk.x = e.clientX; stk.y = e.clientY; const R = stickR(), dx = stk.x - stk.x0, dy = stk.y - stk.y0, d = Math.hypot(dx, dy);
    if (d > R) { stk.x0 = stk.x - dx / d * R; stk.y0 = stk.y - dy / d * R; }
    if (!stk.moved && d > 10) { stk.moved = true; ui.thumb.classList.add('dim'); }       // the thumb has found it: the hint has done its job
    stickDraw(); }
function stickRead() { if (stk.id === null) return null; const R = stickR(), dz = 10, ax = v => Math.abs(v) <= dz ? 0 : Math.sign(v) * Math.min(1, (Math.abs(v) - dz) / (R - dz));
    const v = ax(stk.y0 - stk.y); return { steer: ax(stk.x - stk.x0), gas: Math.max(0, v), brake: Math.max(0, -v) }; }
const TOUCH_QA = Q.get('touch') === '1';
let device = coarse || TOUCH_QA ? 'touch' : 'kb', padSeen = false, padPrev = {}, kbSteer = 0;
function setDevice(dv) { if (TOUCH_QA || dv === device) return; device = dv; document.body.classList.toggle('rn-touch', dv === 'touch'); document.body.classList.toggle('rn-pad', dv === 'pad'); }
const typing = e => { const t = e.target; return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); };
const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake' };
let hornQ = false;
window.addEventListener('keydown', e => {
    if (typing(e)) return;
    if (paused) { if (e.code !== 'Escape') { e.preventDefault(); resume(); return; } }
    if (state === 'idle') { if (e.code === 'KeyR' && !e.repeat && ctaLive()) { e.preventDefault(); start(); } return; }
    if (e.code === 'Escape') { e.preventDefault(); leave(); return; }
    if (state === 'results') { if (e.code === 'Enter' && document.activeElement === document.body) { e.preventDefault(); again(); } return; }
    if (state === 'replay') { if (REC.play) REC.play.skip = true; e.preventDefault(); return; }
    if (state === 'arrive') { if (!e.repeat && run.arr.stopT > 0.8 && (KEYS[e.code] || e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); run.arr.skip = true; } return; }
    const k = KEYS[e.code];
    if (state === 'card' && e.repeat && e.code === 'Enter') { e.preventDefault(); return; }      // a key held from before the card does not press its buttons
    if (state === 'card' && e.code === 'Tab') run.cardHold = true;           // reading it with the keyboard
    if (state === 'card' && k && !e.repeat) run.cardKick = true;          // the card closes on a new press, not on a key still held from the drive
    if (k) { e.preventDefault(); keys.add(k); setDevice('kb'); }
    else if (e.code === 'KeyH' || e.code === 'Space') { e.preventDefault(); if (!e.repeat) hornQ = true; setDevice('kb'); }
});
window.addEventListener('keyup', e => { const k = KEYS[e.code]; if (k) keys.delete(k); });
window.addEventListener('blur', () => { keys.clear(); touch.left.clear(); touch.right.clear(); stickEnd(); taps.clear(); touch.brake = touch.push = false; [ui.brk, ui.push].forEach(b => b.classList.remove('on')); });
window.addEventListener('gamepadconnected', () => { padSeen = true; });
const stopWheel = e => { if (state !== 'idle') e.preventDefault(); }, stopTouch = e => { if (state !== 'idle' && !e.target.closest('.rn-end')) e.preventDefault(); };
function playListeners(on) { const f = on ? 'addEventListener' : 'removeEventListener', o = { passive: false }; window[f]('wheel', stopWheel, o); window[f]('touchmove', stopTouch, o); }   // a non passive touch listener makes the browser wait for script before it scrolls: on a phone they exist only during play
if (!W$.ph) playListeners(true);
document.addEventListener('pointerdown', e => {
    if (paused) { if (!W$.ph) resume(); return; }
    if (state === 'replay' && REC.play) { REC.play.skip = true; return; }
    if (state === 'arrive' && run.arr.stopT > 0.8 && !e.target.closest('button, a')) run.arr.skip = true;
    if (state === 'card' && !e.target.closest('button, a, .rn-card') && e.pointerType !== 'mouse') run.cardKick = true;
    if (!(state === 'run' || state === 'count' || state === 'depart') || (e.pointerType === 'mouse' && !TOUCH_QA) || e.target.closest('button, a, .rn-end')) return;
    if (e.clientX < innerWidth * 0.03 || e.clientX > innerWidth * 0.97) return;              // the system's edge swipes
    if (STICK) { if (e.clientY > innerHeight - 20) return;                                       // and the home bar
        setDevice('touch'); taps.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
        if (stk.id === null) { Object.assign(stk, { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, moved: false }); stickDraw(); ui.stick.classList.add('on'); }
        return; }
    setDevice('touch'); ui.thumb.classList.add('dim'); (e.clientX < innerWidth / 2 ? touch.left : touch.right).add(e.pointerId);      // you have found the steering: the hint has done its job
}, { passive: true });
const endTouch = e => { touch.left.delete(e.pointerId); touch.right.delete(e.pointerId);
    const tp = taps.get(e.pointerId); taps.delete(e.pointerId);
    if (tp && e.type === 'pointerup' && state === 'run' && !paused && performance.now() - tp.t < 280 && Math.hypot(e.clientX - tp.x, e.clientY - tp.y) < 12) hornQ = true;   // a tap, not a drag
    if (e.pointerId === stk.id) stickEnd(); };
document.addEventListener('pointermove', stickMove, { passive: true });
document.addEventListener('pointerup', endTouch, { passive: true }); document.addEventListener('pointercancel', endTouch, { passive: true });
let paused = false;
function pauseWords() {
    const paid = cp && run.period > CP.freeTo, out = paid && cp.left <= 0, a = ui.pause.querySelector('[data-pm="again"]');
    a.textContent = tryLabel(); a.hidden = !!out; ui.pause.querySelector('[data-pm="fresh"]').hidden = !cp; ui.pause.querySelector('.rn-pmk').textContent = !cp ? '' : out ? 'No retries left' : `${paid ? retriesLeft(cp.left) + '. ' : ''}You keep ${nf(cp.score)}.`;
}
function pauseRun() { if (state !== 'run' || paused) return; paused = true; pauseWords(); document.body.classList.add('rn-paused'); ui.pause.classList.add('on'); keys.clear(); touch.left.clear(); touch.right.clear(); stickEnd(); taps.clear(); touch.brake = touch.push = false; }
function resume() { if (!paused) return; paused = false; document.body.classList.remove('rn-paused'); ui.pause.classList.remove('on'); }
window.addEventListener('blur', pauseRun);
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseRun(); });
const holdBtn = (b, on, off) => { b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) {} b.classList.add('on'); on(); setDevice('touch'); });
    const end = () => { b.classList.remove('on'); off(); }; b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end); b.addEventListener('lostpointercapture', end);
    b.addEventListener('contextmenu', e => e.preventDefault()); };
holdBtn(ui.brk, () => { touch.brake = true; }, () => { touch.brake = false; });
holdBtn(ui.push, () => { touch.push = true; }, () => { touch.push = false; });
holdBtn(ui.horn, () => { hornQ = true; }, () => {});
function readPad() {
    if (!padSeen || !navigator.getGamepads) return null;
    let gp = null; for (const p of navigator.getGamepads()) if (p && p.connected) { gp = p; break; } if (!gp) return null;
    const bt = i => gp.buttons[i] || { pressed: false, value: 0 }, ax = gp.axes[0] || 0, dz = 0.12, st = Math.abs(ax) > dz ? (ax - Math.sign(ax) * dz) / (1 - dz) : (bt(15).pressed ? 1 : 0) - (bt(14).pressed ? 1 : 0);
    const r = { steer: st, gas: Math.max(bt(7).value, bt(12).pressed ? 1 : 0), brake: Math.max(bt(6).value, bt(13).pressed ? 1 : 0, bt(1).pressed ? 1 : 0), horn: bt(2).pressed, a: bt(0).pressed, quit: bt(9).pressed };
    if (r.horn && !padPrev.horn) hornQ = true;
    if (r.quit && !padPrev.quit && state !== 'idle') leave();
    if (state === 'results' && r.a && !padPrev.a) again();
    padPrev = r; if (Math.abs(st) > 0.2 || r.gas > 0.2 || r.brake > 0.2 || r.horn) setDevice('pad');
    return r;
}
const chevOn = [false, false]; let canPause = null;
function readInput(dt) {
    const pad = readPad();
    const tl = touch.left.size > 0, tr = touch.right.size > 0, both = tl && tr;
    if (W$.ph && (tl !== chevOn[0] || tr !== chevOn[1])) { chevOn[0] = tl; chevOn[1] = tr; chevL.classList.toggle('on', tl); chevR.classList.toggle('on', tr); }
    const kt = (keys.has('right') || (tr && !both) ? 1 : 0) - (keys.has('left') || (tl && !both) ? 1 : 0);
    kbSteer = damp(kbSteer, kt, kt === 0 ? 14 : 12, dt);
    const sk = stickRead();
    pl.steer = clamp(kbSteer + (pad ? pad.steer : 0) + qa.steer + (sk ? sk.steer : 0), -1, 1);
    pl.throttle = Math.max(keys.has('gas') || touch.push ? 1 : 0, pad ? pad.gas : 0, qa.throttle, sk ? sk.gas : 0);
    pl.brake = Math.max(keys.has('brake') || touch.brake || both ? 1 : 0, pad ? pad.brake : 0, qa.brake, sk ? sk.brake : 0);
}

const ctaLive = () => hudgame.style.visibility === 'visible' && +hudgame.style.opacity > 0.6 && !go.disabled && !W$.mode;
const wait = ms => new Promise(r => setTimeout(r, ms));
let saved = null, t = 0, runsThisVisit = 0, lockT = 0, nightStart = 0, nightNow = -1;
async function fade(on, ms = 350) { if (reduced) ms = 0; fadeEl.style.transitionDuration = ms + 'ms'; fadeEl.classList.toggle('on', on); await wait(ms + 30); }
async function start() {
    if (state !== 'idle' || W$.mode || !W$.cityInfo() || W$.city().state !== 'ready') return;
    state = 'loading'; if (W$.ph) playListeners(true); go.setAttribute('aria-busy', 'true'); const sub = go.querySelector('span'); sub.textContent = 'Loading the street';
    const fetchAll = () => Promise.all([physics().then(m => { loadBits.phys = 1; return m; }), loadLevel()]);
    try { try { await fetchAll(); } catch (e) { if (!W$.ph) throw e; console.warn('road level, one more try', e); await wait(1000); await fetchAll(); } }   // M5: a dropped connection on a phone gets one quiet retry
    catch (e) { console.error('road level', e); state = 'idle'; if (W$.ph) playListeners(false); go.removeAttribute('aria-busy'); sub.textContent = 'Could not load, try again'; return; }
    await fade(true);
    try { if (!built) buildLevel(); } catch (e) { console.error('road build', e); state = 'idle'; if (W$.ph) playListeners(false); go.removeAttribute('aria-busy'); sub.textContent = 'Could not load, try again'; await fade(false); return; }
    go.removeAttribute('aria-busy'); entryText();
    saved = { night: W$.night(), haze: W$.G.uCityHaze.value, lamp: W$.G.uLampMax.value, aa: W$.aa ? W$.aa() : null, near: camera.near };
    W$.setProgress(W$.p); W$.mode = 'runner';
    W$.realm(false); root.visible = true;
    if (W$.aa) try { W$.aa('msaa'); } catch (e) {}
    W$.G.uLampMax.value = 18 * (W$.ph ? W$.renderer.getPixelRatio() : window.devicePixelRatio || 1);   // the lamp size cap is in buffer pixels: by the screen's ratio it was 2.4 times too big on a phone
    document.documentElement.classList.add('runner'); document.body.classList.add('runner');
    document.body.classList.toggle('rn-touch', device === 'touch'); document.body.classList.toggle('rn-pad', device === 'pad'); document.body.classList.toggle('rn-stick', STICK);
    W$.camHook = hook; W$.shadowHook = shadow;
    qaGate();
    nightStart = cp && cp.night != null ? cp.night : W$.night();      // a visit carried on keeps the light it set off in
    if (cp) { backToGate(); await covered(); } else reset();
    await fade(false, 450);
    lmRest();                                                            // the count is on: now the other look's lightmap
    say('Road to iIDEA. Steer, push and brake. Reach the campus before the bell. Escape leaves.');
}
function clearWorld() {
    for (const o of cars) if (!o.dead) retireCar(o); cars.length = 0;
    for (const o of props) if (!o.dead) retireProp(o); props.length = 0;
    for (const o of people) if (!o.dead) { pools[o.pool].put(o.i); if (o.blob >= 0) pools.blob.put(o.blob); o.dead = true; } people.length = 0;
    for (const T of chain) clearTile(T); chain.length = 0;
    if (run) { for (const r of run.rules) if (r.done) r.done(); run.rules.length = 0; }
    if (pools.pothole && run) for (const h of run.holes) pools.pothole.put(h.i);
    dustPts.list.length = 0;
}
const newRun = period => ({ period, d: 0, score: 0, legPts: 0, legD0: 0, legT0: 0, hold: null, script: true, scriptI: 0, campusX: 1e9, arr: null, near: 0, nudges: 0, dents: 0, cones: 0, body: 1, oneup: false, cleanLeg: true, legStart: START_X, legEnd: START_X + legOf(period), bell: bellOf(period), t: 0, chainEnd: 0, recent: [], closures: [], holes: [], breakers: [], kinds: new Set(), lastHit: '', ender: null, enderText: '', replay: [], contacts: [], log: [], rules: [], stops: [], merges: [], waters: [], limit: 0, cleanN: 0, cleanPts: 0, nearPts: 0, squeezes: 0, sqPts: 0, sqT: 0, sqAt: -9, legD0: 0, bestBefore: bestScore });
function clearRun(lane) { clearWorld(); REC.list.length = 0; REC.play = null; REC.cam = null; REC.next = 0; document.body.classList.remove('rn-replay'); botQ.length = 0; botLane = lane; qa.brake = qa.steer = 0; }
function placeAuto(x, z) {
    good.x = x; good.z = z; pl.x = x; pl.z = z; pl.yaw = pl.v = pl.vf = pl.m = pl.w = pl.steer = pl.brake = pl.throttle = pl.roll = pl.rollV = pl.pitch = pl.pitchV = pl.heave = pl.heaveV = pl.slip = pl.accel = pl.revT = pl.lift = 0; pl.liftO = null; pl.wet = false; pl.pullOut = false; pl.pullT = 0; pl.kerbT = 0; pl.vzCmd = 0; kbSteer = 0;
    car.position.set(pl.x, BODY_H + ROAD_Y, pl.z); car.quaternion.set(0, 0, 0, 1); car.velocity.setZero(); car.angularVelocity.setZero(); car.previousPosition.copy(car.position); car.interpolatedPosition.copy(car.position); car.interpolatedQuaternion.copy(car.quaternion); car.aabbNeedsUpdate = true;
}
function uiFresh() { document.body.classList.remove('rn-stop', 'rn-bay', 'rn-cardup', 'rn-ended', 'rn-paused'); ui.top.classList.remove('made', 'low'); holdToasts(true, true); popQ.length = 0; ui.end.classList.remove('on', 'best'); ui.card.classList.remove('on', 'held'); ui.line.classList.remove('on'); autoSpin.seed.value = SEAT.on; ui.hint.classList.remove('dim'); ui.thumb.classList.toggle('dim', runsThisVisit > 1); ui.body.classList.remove('on', 'low'); }
function reset() {
    clearRun(1); if (cp) { cp = null; cpWrite(); }
    run = newRun(1);
    try { if (W$.eggs && W$.eggs.has && W$.eggs.has('extra_life_banked')) run.oneup = true; } catch (e) {}
    placeAuto(START_X, LANES[1]); kerbBodies[0].collisionResponse = true;
    planLeg(); extendChain(); populate(true); for (let k = 0; k < 40; k++) peopleStep(0);
    cam.ok = false; cam.E = null; cam.arc = 0; t = 0; state = 'count'; runsThisVisit++; lockT = 0; nightNow = -1; lineT = 0; uiFresh(); shirtU.value.copy(LINc(STUDENT_SHIRTS[0]));
    timeOfDay(1); hudFrame(); applyLivery();
    line(`Get your ${PROGRAMMES[0].name.split(' ')[0]} student to campus before the bell`, 99);      // the one thing a first time player must know
    event({ state: 'start' });                 // every run: the secrets' extra life, if banked, rides in this one and is spent
}
function restoreAt() {
    const c = cp, C = lv.byName.campus, h = C && C.hazards.find(q => q.type === 'campus'), z = h && h.stopZ != null ? h.stopZ : LANES[2];
    clearRun(2);
    run = newRun(c.period); run.script = false; run.t = 1; run.score = c.score; run.d = c.d; run.oneup = !!c.oneup;      // t: past the moment the word GO fades
    placeAuto(c.stop, z); kerbBodies[0].collisionResponse = false;
    run.campusX = c.gateX; run.noCrowd = true; run.chainEnd = c.gateX - 2 * TILE; let gate = null;
    while (run.chainEnd <= c.gateX + 3 * TILE) { const x = run.chainEnd, T = layTile(tileAt(x)); if (x === c.gateX) gate = T; }
    for (let k = 0, N = FULL ? 26 : PHC === 'C' ? 8 : PHC === 'B' ? 10 : 14; k < N; k++) spawnPerson(pl.x - 30 + rnd() * (RANGE + 10), rnd() < 0.5 ? -1 : 1);
    run.noCrowd = false; run.legStart = c.stop; planLeg();
    if (!reduced && gate && h && h.arcEnd) { cam.E = { h, tx: gate.x, ax: c.stop, az: z }; cam.arcDir = -1; cam.arcT = -CP.hold; cam.arcDur = HO.departS; cam.arc = 1; run.oncHold = c.gateX + h.arcEnd[0] + 9; } else { cam.E = null; cam.arc = 0; }
    extendChain(); for (const T of chain) T.fade.value = 0;
    run.hold = pl.x - CAR.hx - 1.5; populate(true);
    for (const o of cars) if (!o.dead && !o.onc && o.lane === 2 && o.x - pl.x < CP.clear) retireCar(o);
    if (cam.E) for (let l = 0; l < NL; l++) { const o = spawnCar(pick(['veh_hatch', 'veh_sedan', 'veh_auto', 'veh_scooter']), l, run.oncHold + 8 + rnd() * 20, 0, { oncoming: true }); if (o) o.vWant = 6.5 + l * 0.6 + rnd() * 2; }
    peopleStep(0);
    cam.ok = false; t = 0; state = 'depart'; run.dep = -CP.hold; run.startLine = false; run.hudSwap = true; runsThisVisit++; lockT = 0; nightNow = -1; lineT = 0; uiFresh(); document.body.classList.add('rn-stop'); ui.count.style.opacity = '0';
    shirtU.value.copy(LINc(STUDENT_SHIRTS[(c.period - 1) % STUDENT_SHIRTS.length])); dmgU.value = 0;
    timeOfDay(1); hudFrame(); applyLivery();
}
function qaGate() { const p = +Q.get('period'); if (!CP.on || !(p >= 2) || qaGate.done) return; qaGate.done = true; const C = lv.byName.campus, h = C && C.hazards.find(q => q.type === 'campus'), stopX = h ? h.stopX : 20; let x = START_X, g = 0; for (let q = 1; q < p; q++) { g = Math.ceil((x + legOf(q) - stopX) / TILE) * TILE; x = g + stopX; } cp = { left: CP.retries, period: p, score: 0, gateX: g, stop: x, d: x - START_X, night: W$.night(), oneup: false }; cpWrite(); }
function backToGate() { try { restoreAt(); } catch (e) { console.error('road checkpoint', e); cp = null; cpWrite(); reset(); } }      // never a black screen: a checkpoint that will not lay starts the run again
const covered = () => Promise.race([wait(150), new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)))]);
let restarting = false;
async function restart() {
    if (restarting) return; restarting = true;
    if (cp) { await fade(true, CP.fade); backToGate(); await covered(); await fade(false, CP.fade); }
    else { await fade(true, 160); reset(); await fade(false, 220); }
    restarting = false;
}
async function again() { if ((state !== 'results' && state !== 'over' && state !== 'replay') || lockT < 0.6) return; await restart(); }
async function startOver() { if (restarting) return; if (cp) { cp = null; cpWrite(); } await restart(); }
const liveScore = () => Math.round(run.score + run.legPts + run.nearPts + run.sqPts + run.cleanPts);
function askFirst(b, act) { const word = b.textContent; let t = 0; const rest = () => { clearTimeout(t); t = 0; b.textContent = word; }; b.addEventListener('click', () => { if (t) { rest(); act(); } else { b.textContent = 'YES, LOSE MY SCORE'; t = setTimeout(rest, 3000); } }); }
async function leave() {
    if (state === 'idle' || state === 'leaving' || state === 'loading') return;
    if (state === 'run') noteBest(liveScore());
    state = 'leaving'; ui.end.classList.remove('on'); ui.card.classList.remove('on'); document.body.classList.remove('rn-stop', 'rn-bay', 'rn-cardup', 'rn-ended', 'rn-paused'); holdToasts(false); popQ.length = 0;
    await fade(true);
    clearWorld();
    root.visible = false; W$.realm(true);
    W$.camHook = null; W$.shadowHook = null; W$.mode = null;
    const key = W$.lights.key, sc = key.shadow.camera;                 // the world's palace shadow framing; the city mode resets its own
    Object.assign(sc, { left: -27, right: 27, top: 27, bottom: -27 }); sc.updateProjectionMatrix(); key.target.position.set(0, 0, -2);
    W$.G.uCityHaze.value = saved.haze; W$.G.uLampMax.value = saved.lamp;
    if (W$.aa && saved.aa) try { W$.aa(saved.aa); } catch (e) {}
    W$.setNight(saved.night);
    document.documentElement.classList.remove('runner'); document.body.classList.remove('runner', 'rn-touch', 'rn-pad', 'rn-replay', 'rn-stick'); stickEnd(); taps.clear();
    cam.E = null; cam.arc = 0; camera.near = saved.near; camera.clearViewOffset(); W$.resize(); W$.release();
    state = 'idle'; if (W$.ph) playListeners(false); keys.clear();
    engineOff();
    await fade(false, 450);
    go.focus({ preventScroll: true });
}
function engineOff() { const s = snd(); if (s && s.engine) try { s.engine({ on: false }); if (s.tyres) s.tyres(0); } catch (e) {} }
function over(id, what, imp) {
    if (state !== 'run') return;
    const E = ENDS[id], left = Math.max(0, Math.round(run.legEnd - pl.x)), kmh = imp > 0 ? Math.round(imp * 3.6) : 0;
    let said = E[1].replace('{v}', what || 'a vehicle'); if (id === 'vehicle' && kmh < 30) said = said.replace('You hit', 'You bumped'); if (kmh) said += ` at ${kmh} km/h`;
    run.ender = id; run.kind = E[0]; run.enderHead = said; run.enderLeft = left ? `${left.toLocaleString('en-IN')} m from campus` : ''; run.enderText = left ? `${said}${id === 'late' ? '' : ','} ${run.enderLeft}` : said; run.kinds.add(E[0]);
    run.hitX = pl.x; run.hitZ = pl.z; state = 'over'; document.body.classList.add('rn-ended'); popQ.length = 0; t = 0; sound(imp >= 6 || id === 'train' ? 'wreck' : id === 'late' ? 'bell' : 'wreck'); engineOff();
    run.score += run.legPts + run.nearPts + run.sqPts + run.cleanPts; run.legPts = run.nearPts = run.sqPts = run.cleanPts = 0;
    const score = Math.round(run.score), dist = Math.round(run.d);
    run.newBest = run.bestBefore > 0 && score > run.bestBefore; noteBest(score);
    run.left = cp ? cp.left : 0; if (cp && run.period > CP.freeTo) { if (cp.left > 0) cp.left--; else { cp = null; run.final = true; } cpWrite(); }
    line(run.enderText, 2);
    event({ state: 'end', distance: dist, score, ender: id, kind: E[0], periods: run.period, squeezes: run.squeezes || 0, kinds: [...run.kinds] });
    say(`${run.enderText}. Period ${run.period}, ${dist} metres.`);
}
function results() {
    state = 'results';
    const r = k => ui.end.querySelector(`[data-r="${k}"]`);
    ui.end.querySelector('h3').textContent = run.enderHead; ui.end.querySelector('.rn-close').textContent = run.enderLeft;
    r('period').textContent = String(run.period); r('dist').textContent = `${Math.round(run.d).toLocaleString('en-IN')} m`; r('score').textContent = Math.round(run.score).toLocaleString('en-IN'); r('best').textContent = bestScore.toLocaleString('en-IN');
    const S = Math.round(run.score), lost = cp ? S - Math.round(cp.score) : 0;
    ui.end.querySelector('[data-act="again"]').textContent = run.final ? 'START FROM PERIOD 1' : tryLabel(); ui.end.querySelector('[data-act="fresh"]').hidden = !cp;
    ui.end.querySelector('.rn-keep').textContent = run.final ? `No retries left. Final score ${nf(S)}.` : !cp ? '' : cp.period > CP.freeTo ? `${retriesLeft(run.left)}. You keep ${nf(cp.score)}.` : `You keep ${nf(cp.score)}.${lost > 0 ? ` You lose this period’s ${nf(lost)}.` : ''}`;
    ui.end.classList.toggle('best', !!run.newBest); ui.end.classList.add('on', 'guard'); ui.line.classList.remove('on'); lineT = 0; setTimeout(() => ui.end.classList.remove('guard'), 500);
    const so = snd(); if (so && so.logo) try { so.logo(); } catch (e) {}
    setTimeout(() => { const b = ui.end.querySelector('[data-act="again"]'); if (b && state === 'results') b.focus({ preventScroll: true }); }, 60);
}
ui.leave.addEventListener('click', () => leave());
const menuBtn = rn.querySelector('.rn-menu'), chevL = rn.querySelector('.rn-chev.l'), chevR = rn.querySelector('.rn-chev.r');
menuBtn.addEventListener('click', () => { if (state === 'run') pauseRun(); else if (state === 'count' && run) run.pauseNext = true; });
ui.pause.querySelector('[data-pm="resume"]').addEventListener('click', () => resume());
ui.pause.querySelector('[data-pm="leave"]').addEventListener('click', () => { resume(); leave(); });
ui.pause.querySelector('[data-pm="again"]').addEventListener('click', async () => { if (state !== 'run') return; noteBest(liveScore()); if (cp && run.period > CP.freeTo) { cp.left = Math.max(0, cp.left - 1); cpWrite(); } resume(); state = 'fade'; engineOff(); await restart(); });
askFirst(ui.pause.querySelector('[data-pm="fresh"]'), async () => { if (state !== 'run') return; noteBest(liveScore()); resume(); state = 'fade'; engineOff(); await startOver(); });
go.addEventListener('click', () => start());
ui.end.querySelector('[data-act="again"]').addEventListener('click', () => again());
ui.end.querySelector('[data-act="leave"]').addEventListener('click', () => leave());
askFirst(ui.end.querySelector('[data-act="fresh"]'), () => { if ((state === 'results' || state === 'over' || state === 'replay') && lockT >= 0.6) startOver(); });
askFirst(goFresh, () => { if (state !== 'idle' || go.disabled) return; cp = null; cpWrite(); start(); });
ui.card.querySelector('[data-act="next"]').addEventListener('click', () => { if (run && run.cardAge > 0.5) nextPeriod(); });
ui.card.addEventListener('pointerenter', e => { if (run && e.pointerType === 'mouse') run.cardHover = true; });
ui.card.addEventListener('pointerleave', e => { if (run && e.pointerType === 'mouse') run.cardHover = false; });
ui.card.addEventListener('pointerdown', e => { if (run && state === 'card' && e.pointerType !== 'mouse' && !e.target.closest('button, a')) run.cardHold = true; });

const _a = new V3(), _b = new V3(), _c1 = new V3(), _c2 = new V3(), _w = new V3(), _look = new THREE.Matrix4(), _up = new V3(0, 1, 0), _cq = new THREE.Quaternion();
let speedTxt = '', bellTxt = '', frameDt = 0;
function hook(cameraRef, dt, time) {
    dt = Math.min(dt, 0.05); frameDt = dt;
    readInput(dt);
    if (botOn && state === 'run') botThink();
    if (state === 'count') countdown(dt);
    const live = (state === 'run' && !paused) || state === 'over' || state === 'count' || state === 'results' || state === 'arrive' || state === 'card' || state === 'depart';
    if (live && cardRests()) cardStep(dt);
    else if (live) {
        if (state === 'run' || state === 'arrive' || state === 'depart') { extendChain(); populate(false); }
        trafficStep(dt, time); peopleStep(dt); rulesStep(dt);
        for (const b of kerbBodies) { b.position.x = pl.x; b.aabbNeedsUpdate = true; }
        world.step(PHYS_DT, dt, 8);
        keepSane();
        syncProps(); readCar(dt);
        if (state === 'run' || state === 'over') record(time);
        if (state === 'run') stepRun(dt, time);
        else if (state === 'arrive') arriveStep(dt);
        else if (state === 'card') cardStep(dt);
        else if (state === 'depart') departStep(dt);
        if (state === 'arrive' || state === 'card' || state === 'depart') { const s = snd(); if (s && s.engine) try { s.engine({ on: true, speed: pl.v, throttle: state === 'depart' ? 0.6 : 0, damage: 1 - run.body }); if (s.tyres) s.tyres(0); } catch (e) {} }      // the note follows the auto all the way to the kerb, and away again
        if (state === 'run' || state === 'arrive' || state === 'card' || state === 'depart') timeOfDay(dt);
        arcStep(dt);
    }
    if (state === 'over') { t += dt; if (t > 0.75) { if (run.kind === 'vehicle' || run.kind === 'barrier' || run.kind === 'wrecked') startReplay(); else if (t > 1.15) results(); } }
    if (state === 'replay') replayStep(dt);
    if (state === 'over' || state === 'results' || state === 'replay') lockT += dt;
    drawAll(dt, time);
    camPose(dt);
    root.worldToLocal(lv.own.uCamL.value.copy(camera.position));
    hudFrame();
    if (lineT > 0 && (lineT -= dt) <= 0) ui.line.classList.remove('on');
    if (lineT <= 0 && popQ.length) { const p = popQ.shift(); if (state === 'run' && run.t - p[1] < 2.5) line(p[0], 1.1); }
}
function countdown(dt) {
    t += dt;
    if (runsThisVisit > 1) { setTxt(ui.count, 'GO'); ui.count.style.opacity = Math.max(0, 1 - t / 0.5).toFixed(3); if (t > 0.35) { state = 'run'; t = 0; lineT = 1.6; if (run.pauseNext) pauseRun(); } return; }   // 3, 2, 1 on the first run only
    const k = Math.floor(t / 0.65), f = t / 0.65 - k, txt = k < 3 ? String(3 - k) : 'GO';
    setTxt(ui.count, txt); ui.count.style.opacity = (k < 3 ? 1 : k < 4 ? 1 - f : 0).toFixed(3);
    if (k >= 3) { state = 'run'; t = 0; say('Go'); lineT = 1.6; if (run.pauseNext) pauseRun(); }
}
const good = { x: START_X, z: LANES[1] };
function keepSane() {
    const p = car.position, v = car.velocity, ok = isFinite(p.x) && isFinite(p.z) && isFinite(v.x) && isFinite(v.z) && Math.abs(v.x) < 45 && Math.abs(v.z) < 45 && p.z > -16 && p.z < 1 && Math.abs(p.x - good.x) < 30;
    if (ok) { good.x = p.x; good.z = p.z; }
    else { run.blow = (run.blow || 0) + 1; run.blowInfo = run.blowInfo || { x: p.x, z: p.z, vx: v.x, vz: v.z, gx: good.x, st: state, near: cars.filter(o => !o.dead && !o.onc && Math.abs(o.x - good.x) < 14).map(o => [o.type, +(o.x - good.x).toFixed(1), +o.z.toFixed(1), o.dyn > 0 ? 'dyn' : 'kin', +o.body.velocity.x.toFixed(1)]), rules: run.rules.filter(r => r.type === 'crossing').map(r => [r.state, +(r.gate0 - good.x).toFixed(1), +(r.down || 0).toFixed(2)]) };
        const z = clamp(isFinite(good.z) ? good.z : LANES[1], -KERB + CAR.hz, -MEDIAN - CAR.hz); p.set(good.x, BODY_H + ROAD_Y, z); v.setZero(); car.angularVelocity.setZero(); car.force.setZero(); car.torque.setZero(); car.quaternion.set(0, 0, 0, 1); car.previousPosition.copy(p); car.interpolatedPosition.copy(p); car.interpolatedQuaternion.copy(car.quaternion); car.aabbNeedsUpdate = true; pl.heave = pl.heaveV = pl.vzCmd = 0; }
    for (const o of cars) { if (o.dead || o.onc || !(o.dyn > 0)) continue; const b = o.body, bp = b.position, bv = b.velocity; if (!isFinite(bp.x) || !isFinite(bp.z) || !isFinite(bv.x) || Math.abs(bv.x) > 60 || Math.abs(bv.z) > 60 || !isFinite(b.quaternion.y)) { bp.set(isFinite(o.x) ? o.x : good.x + 30, BODY_H + ROAD_Y, LANES[o.lane]); bv.setZero(); b.angularVelocity.setZero(); b.quaternion.set(0, 0, 0, 1); b.force.setZero(); b.torque.setZero(); b.aabbNeedsUpdate = true; run.blow = (run.blow || 0) + 1; } }
}
function readCar(dt) {
    const q = car.quaternion, acc = world.accumulator || 0, yaw = 2 * Math.atan2(q.y, q.w);
    pl.x = car.position.x + car.velocity.x * acc; pl.z = car.position.z + car.velocity.z * acc; pl.yaw = yaw + car.angularVelocity.y * acc;
    pl.vf = car.velocity.x; pl.v = Math.abs(pl.vf); pl.w = car.angularVelocity.y; pl.m += pl.vf * dt;      // the dial shows speed along the road: steering does not change it
    const rollT = clamp(-STEER.roll * pl.vzCmd * clamp01(pl.vf / 6), -0.05, 0.05), pitchT = clamp(pl.accel * 0.0062, -0.055, 0.032), kS = 10, zS = 0.75;
    [pl.roll, pl.rollV] = spring(pl.roll, pl.rollV, rollT, kS, dt);
    pl.pitchV += (kS * kS * (pitchT - pl.pitch) - 2 * zS * kS * pl.pitchV) * dt; pl.pitch += pl.pitchV * dt;
    pl.heaveV += (14 * 14 * (0 - pl.heave) - 2 * 0.5 * 14 * pl.heaveV) * dt; pl.heave += pl.heaveV * dt;
}
function jolt(k) { pl.heaveV += k * 2.2; pl.pitchV += k * (rnd() < 0.5 ? 0.8 : -0.8); }
function stepRun(dt, time) {
    run.t += dt; run.d = Math.max(run.d, pl.x - START_X);
    if (run.t < 0.7) ui.count.style.opacity = Math.max(0, 1 - run.t / 0.6).toFixed(3); else if (ui.count.style.opacity !== '0') ui.count.style.opacity = '0';
    if (run.t > 6) { ui.hint.classList.add('dim'); ui.thumb.classList.add('dim'); }
    if (hornQ) { hornQ = false; hornNow(); }
    if (!run.made && !cam.E) { run.bell -= dt; if (run.bell <= 0) { run.bell = 0; return over('late'); } }
    run.legPts += Math.max(0, pl.vf) * dt * (1 + 0.5 * pl.throttle);
    if (run.script) scriptStep();
    if (cp && run.period > CP.freeTo && !cp.told && lineT <= 0) { cp.told = true; cpWrite(); line(`From here on you have ${cp.left} retries`, 3); }      // said once, as the new rule starts
    for (const h of run.holes) if (!h.hit && Math.abs(h.x - pl.x) < CAR.hx + h.r * 0.5 && Math.abs(h.z - pl.z) < CAR.hz + h.r * 0.4) { h.hit = true; jolt(pl.v > 6 ? 0.5 : 0.2); soundGap('nudge', { gain: 0.7 }); if (pl.v > 8) { car.velocity.x *= 0.92; firstTime('pothole', 'Steer round the potholes', 2.4); if (pl.throttle > 0.5) dent(0.03, 'a pothole', 0); } }
    for (const b of run.breakers) if (!b.hit && pl.x + CAR.hx > b.x) { b.hit = true; const fast = pl.v > 7, hard = pl.v > cruiseOf(run.period) + 1.5; jolt(hard ? 0.9 : fast ? 0.55 : 0.25); soundGap('nudge', { gain: fast ? 1 : 0.5 }); if (fast) { car.velocity.x *= 0.9; firstTime('breaker', 'Ease off for speed breakers', 2.4); } if (hard) dent(0.04, 'a speed breaker', 0); }
    if (state !== 'run') return;
    pl.wet = false; for (const w of run.waters) if (pl.x > w.x0 && pl.x < w.x1 && w.lanes.includes(nearLane(pl.z))) { pl.wet = true; if (!w.hit) { w.hit = true; sound('splash', { gain: 0.8 }); firstTime('water', 'Deep water slows you. The dry lane is by the median.', 2.6); } }
    if (pl.x >= run.legEnd - HO.made) { run.made = true; ui.top.classList.add('made'); ui.top.classList.remove('low'); say('On time.'); beginArrive(); return; }      // the clock stops here and the game has the wheel
    const s = snd(); if (s && s.engine) try { s.engine({ on: true, speed: pl.v, throttle: pl.throttle, damage: 1 - run.body }); if (s.tyres) s.tyres(pl.brake > 0.2 && pl.v > 4 ? clamp01((pl.v - 4) / 12) * pl.brake : pl.slip > 0.1 && pl.v > 4 ? 0.5 : 0); } catch (e) {}
}
const REC = { list: [], gap: 1 / 30, next: 0 };
function record(time) {
    if (reduced || time < REC.next) return; REC.next = time + REC.gap;
    const near = []; for (const o of cars) if (!o.dead && Math.abs(o.x - pl.x) < 45) near.push([o, o.x, o.z, o.yaw, o.m, o.v, o.brake, o.ind]);
    REC.list.push({ t: time, x: pl.x, z: pl.z, yaw: pl.yaw, roll: pl.roll, pitch: pl.pitch, m: pl.m, vf: pl.vf, steer: pl.steer, near });
    if (REC.list.length > 75) REC.list.shift();
}
function startReplay() {
    if (reduced || REC.list.length < 12) { results(); return; }
    const L = REC.list; let i0 = 0; const end = L[L.length - 1].t; for (let i = 0; i < L.length; i++) if (L[i].t < end - 2.2) i0 = i;
    const hit = L[L.length - 1], ix = run.hitX != null ? run.hitX : hit.x, iz = run.hitZ != null ? run.hitZ : hit.z;
    state = 'replay'; document.body.classList.add('rn-replay');
    REC.play = { i: i0, f: 0, speed: 0.72, cam: [ix - 0.5, 1.75, iz + 9.5], tgt: [ix + 0.6, 0.95, iz] };
    REC.cam = REC.play.cam; REC.tgt = REC.play.tgt;
    line(run.enderText, 3);
}
function replayStep(dt) {
    const P = REC.play, L = REC.list; if (!P) return results();
    P.f += dt * P.speed / REC.gap; while (P.f >= 1 && P.i < L.length - 1) { P.f -= 1; P.i++; }
    const a = L[P.i], b = L[Math.min(P.i + 1, L.length - 1)], k = clamp01(P.f), mix = (u, v) => u + (v - u) * k;
    pl.x = mix(a.x, b.x); pl.z = mix(a.z, b.z); pl.yaw = mix(a.yaw, b.yaw); pl.roll = mix(a.roll, b.roll); pl.pitch = mix(a.pitch, b.pitch); pl.m = mix(a.m, b.m); pl.vf = mix(a.vf, b.vf); pl.steer = mix(a.steer, b.steer);
    for (const n of a.near) { const o = n[0]; if (o.dead) continue; const c = b.near.find(q => q[0] === o) || n; o.x = mix(n[1], c[1]); o.z = mix(n[2], c[2]); o.yaw = mix(n[3], c[3]); o.m = mix(n[4], c[4]); o.v = n[5]; o.brake = n[6]; o.ind = n[7]; }
    if (P.i >= L.length - 1 || P.skip) { REC.play = null; document.body.classList.remove('rn-replay'); const e = L[L.length - 1]; if (P.skip) { pl.x = e.x; pl.z = e.z; pl.yaw = e.yaw; pl.m = e.m; for (const n of e.near) { const o = n[0]; if (!o.dead) { o.x = n[1]; o.z = n[2]; o.yaw = n[3]; } } } results(); }
}
function arrivalTime(D, v0) { let v = Math.max(0, pl.vf), d = D, t = 0; for (let i = 0; i < 400 && d > 0.3; i++) { const a = clamp((Math.min(v0, Math.sqrt(2 * HO.dec * d)) - v) * 4, -5, 2.5); v = Math.max(0, v + a * 0.05); d -= v * 0.05; t += 0.05; } return t; }
function beginArrive() {
    state = 'arrive'; const A = run.arr; A.t = 0; A.stopT = null; A.lim = 1e9; A.side = false; A.skip = false; kerbBodies[0].collisionResponse = false; A.v0 = Math.max(pl.vf, 6);
    run.hold = pl.x - CAR.hx - 1.5; keys.clear(); qa.steer = 0; touch.left.clear(); touch.right.clear(); stickEnd(); taps.clear(); document.body.classList.add('rn-stop'); holdToasts(true);
    if (!reduced && A.h && A.h.arcEnd && A.T) { cam.E = { h: A.h, tx: A.T.x, ax: A.x, az: A.z }; cam.arcDir = 1; cam.arcT = 0; cam.arcDur = Math.max(HO.arcMin, arrivalTime(A.x - pl.x, A.v0)); }
    line('On time. Pulling in.', 2.4);
}
function arcStep(dt) {
    if (!cam.E) return;
    cam.arcT += dt; const u = clamp01(cam.arcT / cam.arcDur), e = arcEase(u);
    cam.arc = cam.arcDir > 0 ? e : 1 - e;
    if (cam.arcDir < 0 && u >= 1) { cam.E = null; cam.arc = 0; releaseFarSide(); }      // back behind you: the far side moves again and the clock is yours
}
function releaseFarSide() { run.oncHold = null; for (const o of cars) if (!o.dead && o.onc && o.v < 0.5) o.relT = rnd() * 1.8; }      // not all at once: a queue breaks up, it does not arrive as a convoy
function arriveStep(dt) {
    const A = run.arr; A.t += dt;
    let lim = 1e9, side = false; const zT = A.h && A.T && pl.x > A.T.x + A.h.bay[0] + 1.5 ? A.z : LANES[2], zLo = Math.min(pl.z, zT), zHi = Math.max(pl.z, zT);
    for (const o of cars) { if (o.dead || o.onc) continue; const dx = o.x - pl.x, gap = Math.abs(dx) - o.hx - CAR.hx, room = o.hz + CAR.hz + 0.25; if (o.z < zLo - room || o.z > zHi + room) continue;
        if (dx > 0 && gap < 18) lim = Math.min(lim, Math.max(0, o.v - 1) + Math.sqrt(6 * Math.max(0, gap - 1.5)));
        if (gap < 1.2) { side = true; if (dx > -2) lim = Math.min(lim, Math.max(o.v - 4, 2.2)); } }
    A.lim = lim; A.side = side;
    crowdStep(A);
    if (A.stopT == null && ((A.x - pl.x < 0.4 && pl.v < 0.5 && Math.abs(A.z - pl.z) < 0.5) || A.t > 16)) { if (A.t > 16) run.arrTimeouts = (run.arrTimeouts || 0) + 1; A.stopT = 0; wheelsStopped(A); }
    if (A.stopT == null) return;
    A.stopT += dt; storyStep(dt);
    if (A.stopT >= HO.hold || A.skip) openCard();
}
function wheelsStopped(A) {
    sound('arrival'); document.body.classList.add('rn-bay');
    const clean = run.cleanLeg, cleanPay = run.cleanPts * (clean ? 2 : 1), timePay = Math.round(run.bell * 5), legPay = Math.round(run.legPts), skill = run.sqPts + run.nearPts, total = legPay + timePay + cleanPay + skill;
    run.score += total; run.pay = { clean, cleanPay, timePay, legPay, skill };
    if (CP.on) { cp = Object.assign(cp || { left: CP.retries }, { period: run.period + 1, score: run.score, gateX: run.campusX, stop: run.legEnd, d: run.d, night: nightStart, oneup: run.oneup }); cpWrite(); }
    noteBest(Math.round(run.score));
    event({ state: 'period', period: run.period, distance: Math.round(run.d), score: Math.round(run.score), clean, bell: +run.bell.toFixed(1), bellFull: bellOf(run.period) });
    if (!oneToast(3000)) line(clean ? 'Not a scratch. Well driven.' : 'Well driven.', 2.1);      // a trophy says it better, and one message at a time
    run.story = { t: 0, off: false, go: false, seated: false, next: run.nextStudent || null, tx: A.T ? A.T.x : A.x - 13, h: A.h, x: pl.x, z: pl.z };
    for (const o of run.crowdList || []) if (!o.dead && o.crowd !== 'next' && !o.boards) o.wv = 1.85;
    run.crowdBell = true;
}
function storyStep(dt) {
    const S = run.story; if (!S) return; S.t += dt;
    if (!S.off && S.t > 0.7) { S.off = true; studentOff(S); }
    if (!S.go && S.t > 2.2) { S.go = true; studentNext(S); }
    if (!S.seated && S.t > (S.next ? 7 : 3.6)) seatTaken();     // nobody came after all: the seat is taken anyway
    if (!S.skipSaid && S.t > 2.25 && state === 'arrive') { S.skipSaid = true; line(device === 'touch' ? 'Tap to skip' : 'Any key to skip', HO.hold - S.t, true); }
}
function studentOff(S) {
    autoSpin.seed.value = SEAT.off;
    const p = S.h ? spawnPerson(S.x, -1, { outfit: 'person', stand: false }) : null; if (!p) return;
    pools.person.color(p.i, shirtU.value);                      // the one you could see through the rear window
    p.zebra = { arrival: true }; p.vz = 0; p.dir = 0; p.v = 0; p.wv = 2; p.cH = S.h; p.sc = 1; p.gone = true; p.sep = true; p.ry = Math.PI / 2; p.sy = 0.76; p.x = S.x - 0.7; p.z = S.z + 0.17;
    p.duck = { t: 0, dur: 0.6, x0: p.x, z0: p.z, x1: S.x - 0.62, z1: S.z - 1.12, s0: 0.76, s1: 1, walk: { x: S.tx + 14.6, z: -14.4, then: routeIn(S.tx, S.h, 0, 1) } };
    if (run.crowdList) run.crowdList.push(p);
}
function studentNext(S) {
    const n = S.next; if (!n || n.dead) return; n.crowd = null; n.wv = run.closeWant ? 3 : 1.6; n.cH = S.h; S.shirt = n.shirt; n.sep = false;
    n.walkTo = { x: S.x - 0.62, z: S.z - 1.05, seat: S };
}
function boardNow(n, S) { n.ry = -Math.PI / 2; n.duck = { t: 0, dur: run.closeWant ? 0.3 : 0.6, x0: n.x, z0: n.z, x1: S.x - 0.7, z1: S.z + 0.17, s0: 1, s1: 0.76, seat: true }; }
function seatTaken() { const S = run.story; if (S) S.seated = true; autoSpin.seed.value = SEAT.on; if (S && S.shirt) shirtU.value.copy(S.shirt); const n = S && S.next; if (n && !n.dead) retirePerson(n); }
function routeIn(tx, h, j, side) {
    const dx = tx + h.door[0];
    return { x: tx + h.gateX + j * 2.2, z: h.gateZ, then: { x: dx + j * 1.3, z: h.door[2], then: { x: dx + j * 0.95, z: -25.3, then: { x: dx + side * (5.2 + rnd() * 0.8), z: -27 - rnd() * 0.6 } } } };
}
function campusY(o) {
    const h = o.cH, s = h.steps, z = o.z, kerb = h.bay[2];
    if (z > kerb + 0.1) return ROAD_Y; if (z > kerb - 0.1) return ROAD_Y + (s.y0 - ROAD_Y) * smooth((kerb + 0.1 - z) / 0.2);
    const n = 3, T = (s.z0 - s.z1) / n, R = (s.y1 - s.y0) / n, q = (s.z0 + 0.22 - z) / T; if (q <= 0) return s.y0; if (q >= n) return s.y1;
    const i = Math.floor(q); return s.y0 + R * (i + smooth(clamp01((q - i) / 0.4)));
}
const CROWD_SHIRTS = ['#F1FAEE', '#8D99AE', '#5B6B7F', '#C9CDD4', '#6F7F5A'], STUDENT_SHIRTS = ['#B3263A', '#2A9D8F', '#3A86FF', '#E9C46A'], LANE_J = [-0.75, 0.55, -0.3, 0.85, -0.55, 0.3, -0.85, 0.65];
function crowdAt(T, h) {
    const tx = T.x, st = h.stand, N = FULL ? 13 : 10, list = []; run.crowdList = list; run.crowdBell = false; run.nextStudent = null;
    const mk = (x, z, kind) => { const o = spawnPerson(tx + x, -1, { outfit: kind === 'next' || rnd() < 0.62 ? 'person' : rnd() < 0.6 ? 'person_kurta' : 'person_saree', stand: true }); if (!o) return null;
        o.x = tx + x; o.z = z; o.v = 0; o.dir = 0; o.vz = 0; o.zebra = { arrival: true }; o.cH = h; o.crowd = kind; o.keep = true; o.sep = true; o.ry = Math.atan2(z - h.door[2], tx + h.door[0] - o.x) + (rnd() - 0.5) * 0.9; if (o.pool === 'person') pools.person.color(o.i, LINc(pick(CROWD_SHIRTS))); list.push(o); return o; };
    const nf = Math.round(N * 0.5), inForecourt = [];
    for (let i = 0; i < nf; i++) { const a = i / nf, o = mk(st[0] + 0.3 + (st[1] - st[0] - 0.6) * ((a * 3.7 + rnd() * 0.3) % 1), st[2] + 0.5 + (st[3] - st[2] - 0.9) * ((a * 1.61 + rnd() * 0.25) % 1), 'stand'); if (o) inForecourt.push(o); }
    inForecourt.sort((a, b) => a.z - b.z).forEach((o, i) => { o.go = 2.2 + i * 0.75; o.j = LANE_J[i % LANE_J.length]; });      // in ones and twos from the front, not on a switch
    const nw = N - nf; for (let i = 0; i < nw; i++) { const left = i % 2 === 0, o = mk(left ? 3 + rnd() * 8.5 : 23 + rnd() * 14, -14.1 - rnd() * 0.5, 'walk'); if (o) { o.go = rnd() * 5.5; o.j = LANE_J[(nf + i) % LANE_J.length]; } }
    const nxt = mk(h.door[0] + 0.8, h.door[2] - 0.9, 'next'); if (nxt) { nxt.ry = -Math.PI / 2; nxt.sep = false; nxt.shirt = LINc(STUDENT_SHIRTS[run.period % STUDENT_SHIRTS.length]); pools.person.color(nxt.i, nxt.shirt); run.nextStudent = nxt; }
}
function crowdStep(A) {
    const L = run.crowdList; if (!L || !A.T) return; const tx = A.T.x, h = A.h;
    for (const o of L) { if (o.dead || !o.crowd || o.walkTo) continue;
        if (o.crowd === 'next') { o.crowd = 'waits'; o.wv = 1.5; o.walkTo = { x: tx + h.door[0] - 0.8, z: h.door[2] + 0.4, then: { x: tx + h.gateX - 1.4, z: h.gateZ, then: { x: tx + h.stopX + 2.1, z: -15.2, then: { x: tx + h.stopX + 1.6, z: -14.25, face: -Math.PI * 0.75 } } } }; continue; }
        if (o.crowd === 'waits') continue;
        if (A.t < o.go) continue;
        const via = o.x < tx + 14.4 || o.x > tx + 19.6, r = routeIn(tx, h, o.j || 0.5, (o.j || 0.5) < 0 ? -1 : 1);
        o.wv = (run.crowdBell ? 1.85 : 1.45) * (0.92 + rnd() * 0.16); o.crowd = null; o.gone = true; o.walkTo = via ? { x: clamp(o.x, tx + 14.6, tx + 19.4), z: -14.35, then: r } : r; }
}
function openCard() {
    state = 'card'; run.cardT = 0; run.cardAge = 0; run.cardKick = false; run.cardHold = false; run.cardHover = false; run.closeWant = false; ui.card.classList.remove('held'); ui.card.classList.add('guard'); document.body.classList.add('rn-cardup'); holdToasts(true, true);
    const g = PROGRAMMES[(run.period - 1) % 4], { clean, cleanPay, timePay, legPay, skill } = run.pay;
    ui.card.querySelector('.k').textContent = `PERIOD ${run.period} · ON TIME`;
    ui.card.querySelector('h3').textContent = g.name; ui.card.querySelector('.spec').textContent = g.spec;
    const rows = [['Distance', legPay], ['Time bonus', timePay], [clean ? 'Clean driving ×2' : 'Clean driving', cleanPay]]; if (skill) rows.push(['Close driving', skill]);
    const scoreTxt = Math.round(run.score).toLocaleString('en-IN');
    ui.card.querySelector('.rn-pay').innerHTML = rows.map(r => `<span>${r[0]}</span><b>+${r[1].toLocaleString('en-IN')}</b>`).join('') + `<span class="tot">RUN SCORE</span><b>${scoreTxt}</b>`;
    ui.card.querySelector('.rn-tot').textContent = `RUN SCORE ${scoreTxt}`;
    ui.card.querySelector('[data-apply-card]').textContent = `Apply for ${g.name.split(' ')[0]}`;
    ui.card.classList.add('on'); ui.line.classList.remove('on'); lineT = 0;
    run.dayP = run.period + 1;                                  // the light moves on behind the card
    say(`Period ${run.period} complete. ${g.name}. ${g.spec.replace(/ · /g, ', ')}. Score ${Math.round(run.score)}.`);
    setTimeout(() => { if (state === 'card') { const b = ui.card.querySelector('[data-act="next"]'); if (b && device !== 'touch') b.focus({ preventScroll: true }); } }, 60);
}
function holdToasts(on, cut) { const e = W$.eggs; if (e && e.holdToasts) try { e.holdToasts(on, cut); } catch (x) {} }
function oneToast(ms) { const e = W$.eggs; if (e && e.oneToast) try { return e.oneToast(ms); } catch (x) {} return false; }
const CARD_S = 7;
let nextTxt = '';
function setNext(txt) { if (txt !== nextTxt) { nextTxt = txt; ui.card.querySelector('[data-act="next"]').textContent = txt; } }
const cardRests = () => !!W$.ph && state === 'card' && !!run && !!run.story && !!run.story.seated && !run.closeWant && (!cam.E || cam.arcT >= cam.arcDur);
W$.stillWorld = () => paused || cardRests();
function cardStep(dt) {
    run.cardAge += dt; storyStep(dt); if (run.cardAge > 0.5) ui.card.classList.remove('guard');
    const A = run.arr; A.t += dt; if (A.stopT != null) A.stopT += dt; crowdStep(A);
    const held = run.cardHold || run.cardHover; if (!held) run.cardT += dt;
    ui.card.classList.toggle('held', held); ui.cardBar.style.transform = `scaleX(${clamp01(run.cardT / CARD_S).toFixed(3)})`;
    setNext(held ? `GO TO PERIOD ${run.period + 1}` : `PERIOD ${run.period + 1} IN ${Math.max(1, Math.ceil(CARD_S - run.cardT))}`);
    if (run.closeWant ? run.story && run.story.seated : run.cardT > CARD_S || (run.cardAge > 1 && run.cardKick)) nextPeriod();
}
function nextPeriod() {
    if (state !== 'card') return;
    if (run.story && !run.story.seated) {                       // the auto does not leave without its student: skipped ahead, they hurry
        if (!run.closeWant) { run.closeWant = true; const S = run.story; if (!S.off) { S.off = true; studentOff(S); } if (!S.go) { S.go = true; studentNext(S); } else if (S.next && !S.next.dead) S.next.wv = 3; }
        return; }
    ui.card.classList.remove('on'); document.body.classList.remove('rn-bay', 'rn-cardup'); if (document.activeElement && ui.card.contains(document.activeElement)) document.activeElement.blur();
    run.hudP = run.period; run.period++; run.script = false; run.cleanLeg = true; run.legStart = run.legEnd; run.legPts = 0; run.cleanPts = 0; run.nearPts = 0; run.sqPts = 0; run.near = 0; run.body = Math.min(1, run.body + 0.2); if (run.body > 0.999) ui.body.classList.remove('on');
    run.closures = run.closures.filter(c => c.x1 > pl.x - 5);
    planLeg(); state = 'depart'; run.dep = 0; pl.pullOut = false; run.startLine = false; run.hudSwap = false;
    if (cam.E) { cam.arcDir = -1; cam.arcT = 0; cam.arcDur = HO.departS; }
}
function departStep(dt) {
    run.dep += dt;
    if (run.dep > 0.28 && !run.hudSwap) { run.hudSwap = true; run.made = false; run.hudP = 0; ui.top.classList.remove('made'); }      // the card has gone: the new period's numbers come up
    if (run.dep > 1.2 && !run.startLine) { run.startLine = true;                                                                       // and its words, once the road ahead is what you are looking at
        const g = PROGRAMMES[(run.period - 1) % 4], where = DISTRICT[(run.period - 1) % DISTRICT.length]; line(`Period ${run.period} · ${where} · ${g.name.split(' ')[0]} student on board`, 2.9); say(`Period ${run.period}. ${where}. A ${g.name} student. ${fmtBell(run.bell)} on the bell.`); }
    if (run.dep < HO.controlS) return;
    state = 'run'; document.body.classList.remove('rn-stop'); REC.list.length = 0;
    if (pl.z < -KERB + CAR.hz + 0.2) pl.pullOut = true; else { kerbBodies[0].collisionResponse = true; run.hold = null; }
    if (!cam.E) releaseFarSide();
}
const SEAT = { on: 0.13, off: -1 };
function scriptStep() {
    const d = pl.x - START_X, i = run.scriptI, touchy = device === 'touch';
    const here = (at, f) => { if (run.scriptI === i && d >= at) { run.scriptI = i + 1; f(); } };
    if (i === 0) here(10, () => { if (!touchy) firstTime('steer', device === 'pad' ? 'The left stick steers' : 'A and D steer. Nothing here but road.', 3); });     // on a phone the plate above the buttons already says it
    else if (i === 1) here(55, () => firstTime('push', touchy ? 'Hold PUSH to go faster, BRAKE stops you' : 'Hold W to go faster, S brakes', 3));
    else if (i === 2) here(90, () => { const l = nearLane(pl.z), o = spawnCar(pick(['veh_sedan', 'veh_hatch']), l, pl.x + 58, 6); if (o) { o.script = true; o.lcCool = 40; } });
    else if (i === 3) here(140, () => firstTime('pass', 'Slower traffic: steer round it', 2.6));
    else if (i === 4) here(215, () => { const x = pl.x + 74; for (const l of [0, 1]) { const o = spawnCar('veh_auto', l, x, 6.2); if (o) { o.script = true; o.lcCool = 40; } } if (!laneClosedAt(2, x - 10, x + 60)) { const o = spawnCar('veh_bus', 2, x - 1, 6.2); if (o) { o.script = true; o.lcCool = 40; o.stopDone = true; } } });
    else if (i === 5) here(345, () => firstTime('gap', 'Your auto fits between them. Hold the lane line.', 3.2));
    else if (i === 6) here(420, () => { for (const o of cars) if (o.script && !o.dead) { o.script = false; o.lcCool = 0; o.vWant = driverSpeed(o.type) * 1.15; } });   // the lesson is over: the wall opens
}
function hudFrame() {
    if (!run) return;
    { const c = state === 'run' || state === 'count'; if (c !== canPause) { canPause = c; document.body.classList.toggle('rn-can', c); } }   // the pause icon while there is a run to lose, the plain Leave at the stops
    const P = run.hudP || run.period;                  // the period just finished stays up until its card has gone: one set of words at a time
    setTxt(ui.per, W$.ph && innerWidth < 1000 ? `PERIOD ${P}\n${PROGRAMMES[(P - 1) % 4].tag}` : `PERIOD ${P} · ${PROGRAMMES[(P - 1) % 4].tag}`);
    const bt = run.made ? 'ON TIME' : fmtBell(Math.ceil(run.bell)); if (bt !== bellTxt) { bellTxt = bt; ui.bellV.textContent = bt; }
    ui.top.classList.toggle('low', !run.made && run.bell < 10);
    ui.route.style.transform = `scaleX(${(run.made ? 1 : clamp01((pl.x - run.legStart) / Math.max(1, run.legEnd - run.legStart))).toFixed(4)})`;
    const st = String(Math.round(pl.v * 3.6)); if (st !== speedTxt) { speedTxt = st; ui.speed.textContent = st; }
    ui.speed.parentElement.classList.toggle('warn', !!run.limit && pl.v * 3.6 > run.limit);
    if (ui.body.classList.contains('on')) { ui.bodyU.style.transform = `scaleX(${clamp01(run.body).toFixed(3)})`; ui.body.classList.toggle('low', run.body < 0.3); }
}
const DAYPART = [0, 0.04, 0.58, 1, 1, 0.46], dayMove = { from: 0, to: 0, t: 1, T: 1 };
function timeOfDay(dt) {
    if (!run) return;
    const idx = mod((run.dayP || run.period) - 1 + (nightStart > 0.5 ? 3 : 0), DAYPART.length), want = DAYPART[idx];
    if (nightNow < 0) { dayMove.from = dayMove.to = want; dayMove.t = dayMove.T = 1; }
    else if (want !== dayMove.to) { lmRest(); dayMove.from = nightNow; dayMove.to = want; dayMove.t = 0; dayMove.T = Math.abs(want - nightNow) / 0.13; }
    if (dayMove.t < dayMove.T) dayMove.t += dt;
    const v = dayMove.from + (dayMove.to - dayMove.from) * smooth(clamp01(dayMove.t / dayMove.T));
    if (v !== nightNow) { nightNow = v; W$.setNight(v); W$.G.uCityHaze.value = 1.0;
        const w = smooth(clamp01(Math.abs(v - 0.5) / 0.09)); if (w < 1) { W$.G.uGlow.value.multiplyScalar(w); if (W$.lights && W$.lights.rim) W$.lights.rim.intensity *= w; } }
}

function drawAll(dt, time) {
    const lp = lampGeo.attributes.position.array, ld = lampGeo.attributes.aDir.array, ls = lampGeo.attributes.aState.array;
    const dirty = new Set();
    for (const o of cars) {
        if (o.dead) continue;
        const pool = pools[o.pool], k = o.type;
        pool.set(o.i, M4(o.x, ROAD_Y, o.z, o.yaw));
        aSp[k].array[o.i * 2] = o.m; aSp[k].array[o.i * 2 + 1] = o.v; dirty.add(aSp[k]);
        aSt[k].array.set([o.brake, o.ind, o.lean || 0, 0], o.i * 4); dirty.add(aSt[k]);
        if (o.blob >= 0) pools.blob.set(o.blob, M4(o.x, ROAD_Y + 0.004, o.z, o.yaw, o.len * 2.75, 1, o.hz * 2 * 1.75));
        const cy = Math.cos(o.yaw), sy = -Math.sin(o.yaw);
        for (const li of o.lamps) { lp[li * 3] = o.x; lp[li * 3 + 1] = ROAD_Y; lp[li * 3 + 2] = o.z; ld[li * 3] = cy; ld[li * 3 + 2] = sy; ls[li * 3] = o.brake; ls[li * 3 + 1] = o.ind; }
    }
    lampGeo.attributes.position.needsUpdate = true; lampGeo.attributes.aDir.needsUpdate = true; lampGeo.attributes.aState.needsUpdate = true;
    for (const o of people) {
        if (o.dead) continue;
        const gy = o.gy != null ? o.gy : 0.2;
        pools[o.pool].set(o.i, M4(o.x, gy, o.z, o.ry, o.sc, o.sc * (o.sy || 1), o.sc));
        aSp[o.pool].array.set([o.m, o.walkTo ? (o.wv || 1.5) : o.zebra && !o.vz ? 0 : o.v, o.seed], o.i * 3); dirty.add(aSp[o.pool]);
        if (o.blob >= 0) pools.blob.set(o.blob, M4(o.x, gy + 0.005, o.z, 0, 0.95, 1, 0.8));
    }
    dirty.forEach(a => { a.needsUpdate = true; });
    for (const k in pools) pools[k].flush();
    autoMesh.position.set(pl.x, ROAD_Y + pl.heave, pl.z);
    autoMesh.rotation.set(pl.roll, pl.yaw, pl.pitch, 'YZX');
    autoSpin.spin.value.set(pl.m, pl.vf);
    const brakeLit = state === 'run' && pl.brake > 0.05 ? 1 : state === 'over' || (state === 'arrive' && pl.accel < -1) ? 1 : 0;
    const indLit = state === 'arrive' ? (run.arr.stopT == null ? -1 : 0) : state === 'depart' ? 1 : 0, wheelT = state === 'arrive' || state === 'depart' ? clamp(pl.vzCmd / 3, -1, 1) : pl.steer;      // the game indicates and turns the wheel when it has it
    autoSpin.state.value.set(brakeLit, indLit, 0, -wheelT * 0.42);
    autoLamps.userData.set(brakeLit, indLit, 0);
    paintU.value.copy(paintDay || (nightStart > 0.5 ? PAINT_NIGHT : PAINT_DAY));      // one paint for the whole run: it does not change with the time of day
    fillU.value.y = 0.1 * (1 - 0.6 * W$.night());
    dmgU.value += ((run ? clamp01((1 - run.body) * 1.25) : 0) - dmgU.value) * Math.min(1, dt * 6);
    if (run && run.body < 0.25 && (state === 'run' || state === 'card' || state === 'arrive') && dustPts.list.length < DUST_N - 2 && Math.floor(time * 3.2) !== Math.floor((time - dt) * 3.2)) dustPts.list.push({ x: pl.x - 0.9, y: 0.75, z: pl.z + 0.15, vx: pl.vf * 0.75, vy: 0.75, vz: 0, t: 0, life: 1.1 });   // a thin wisp under a quarter: the only smoke there is
    if (pl.blob == null) pl.blob = pools.blob.take();
    if (pl.blob >= 0) { pools.blob.set(pl.blob, M4(pl.x, ROAD_Y + 0.004, pl.z, pl.yaw, 3.9, 1, 2.4)); pools.blob.flush(); }
    blobMat.opacity = 0.5 - 0.15 * W$.night();
    drawDust(dt);
}
let shadowTick = 0; const shSun = new V3();
function shadow(key, G) {
    const ka = cam.E ? cam.arc : 0; root.localToWorld(_w.set(pl.x + 16 - 12 * ka, 0, ZC - 8.5 * ka));
    key.target.position.copy(_w); key.target.updateMatrixWorld(); key.position.copy(_w).addScaledVector(G.uSunDir.value, 80);
    const sc = key.shadow.camera; if (sc.right !== 15) { Object.assign(sc, { left: -15, right: 15, top: 15, bottom: -15 }); sc.updateProjectionMatrix(); }
    if (PHC === 'C') { G.uShK.value = 0; return; }             // M5: class C has the soft blobs under everything and no shadow map at all
    const jump = shSun.dot(G.uSunDir.value) < 0.995; shSun.copy(G.uSunDir.value);
    G.uShK.value = 1; if (jump || !W$.ph || !(shadowTick++ % W$.ph.shadowEvery())) W$.renderer.shadowMap.needsUpdate = true;   // a phone redraws it every 2nd or 3rd frame
}
const ARC_PORT = { end: [15.8, 1.5, 9.2], look: [17, 6.5, -21], shift: 0.136 }, ARC_DESK_SHIFT = 0.27;
const CAM_NEAR = 0.14;                               // about 0.5 m of street: the world's own near plane is 1.9 m, which cuts open anything passing close
function camPose(dt) {
    const v = W$.view(), port = v.portrait;
    const sp = clamp01(pl.v / 22);
    const dist = port ? 7.2 : 5.6, up = (port ? 4.7 : 3.0) + 0.3 * sp, ahead = port ? 9.5 : 12, follow = port ? 0.55 : 0.32;
    let zT = ZC + (pl.z - ZC) * follow; const leadT = reduced ? 0 : (pl.vzCmd / STEER.vLat) * (0.35 + 0.35 * sp);
    if (cam.ok) for (const o of cars) { if (o.dead || o.onc || o.type !== 'veh_bus' || Math.abs(pl.z - o.z) < o.hz + CAR.hz) continue; const dx = Math.abs(o.x - cam.x) - o.hx, room = o.hz + 0.75; if (dx > 8 || Math.abs(zT - o.z) >= room) continue;
        zT += ((pl.z > o.z ? o.z + room : o.z - room) - zT) * smooth(clamp01((8 - dx) / 6)); }
    if (camera.near !== CAM_NEAR) { camera.near = CAM_NEAR; camera.updateProjectionMatrix(); }
    if (!cam.ok) { cam.clearY = 0; cam.clearV = 0; cam.x = pl.x - dist - 1.5; cam.xv = pl.vf; cam.z = zT; cam.zv = 0; cam.lead = 0; cam.leadv = 0; cam.y = up; cam.yv = 0; cam.side = 0; cam.sidev = 0; cam.ok = true; }
    [cam.x, cam.xv] = spring(cam.x, cam.xv, pl.x - dist, 15, dt);       // the lag behind the auto grows with speed: about 1.2 m more at the top, and it soaks up a sudden stop
    [cam.z, cam.zv] = spring(cam.z, cam.zv, zT, port ? 12 : 7, dt);      // tighter in portrait: the frame is narrow, so any lag swings the auto a long way across it
    [cam.lead, cam.leadv] = spring(cam.lead, cam.leadv, leadT, 4.5, dt);
    let clear = up; for (const o of cars) { if (o.dead || o.onc) continue; if (Math.abs(o.x - cam.x) < o.hx + 1.2 && Math.abs(o.z - cam.z) < o.hz + 0.7) clear = Math.max(clear, o.type === 'veh_bus' ? 4.3 : 2.9); }
    [cam.y, cam.yv] = spring(cam.y, cam.yv, clear, 5, dt);
    const sideT = (state === 'over' || state === 'results') && !reduced ? 1 : 0;
    [cam.side, cam.sidev] = spring(cam.side, cam.sidev, sideT, 2.6, dt);
    const ang = cam.side * 1.0, d2 = pl.x - cam.x;
    _a.set(pl.x - Math.cos(ang) * d2, cam.y + cam.side * 0.5, cam.z * (1 - cam.side) + (pl.z + Math.sin(ang) * d2 * 1.1) * cam.side);
    _b.set(pl.x + ahead * (1 - cam.side * 0.92), 0.95, (cam.z + (pl.z - cam.z) * 0.18 + cam.lead) * (1 - cam.side) + pl.z * cam.side);
    let fovK = 0, fovE = 0, shiftE = 0;
    if (cam.E && cam.arc > 1e-4) {                                        // the hand over: one unbroken move round the auto. Worked out from the auto, as a bearing and a distance, so the auto cannot leave the frame
        const E = cam.E, h = E.h, end = port ? ARC_PORT.end : h.arcEnd, look = port ? ARC_PORT.look : h.arcLook, k = cam.arc;
        const ex = E.tx + end[0] - E.ax, ez = end[2] - E.az, cx = _a.x - pl.x, cz = _a.z - pl.z;
        let thC = Math.atan2(cz, cx); if (thC < 0) thC += Math.PI * 2;     // behind you is half a turn round, whichever side of your line the chase camera is on: the sweep goes by the road side
        const th = thC + (Math.atan2(ez, ex) - thC) * k, r = Math.hypot(cx, cz) + (Math.hypot(ex, ez) - Math.hypot(cx, cz)) * k;
        const hC = Math.atan2(_b.z - _a.z, _b.x - _a.x), hE = Math.atan2(look[2] - end[2], look[0] - end[0]), q = 1 - k, hd = cam.arcDir > 0 ? hC + (hE - hC) * k : th - Math.PI + (hC - thC + Math.PI) * q * q + (hE - Math.atan2(ez, ex) + Math.PI) * k;      // in: a steady turn. Out: aimed at the auto, less an offset, and the chase pose's own offset drains first because it is large while you sit in the bay
        const pC = Math.atan2(_b.y - _a.y, Math.hypot(_b.x - _a.x, _b.z - _a.z)), pt = pC * (1 - k);      // level at the end: the frame shifts instead, so the verticals stay vertical
        const nx = pl.x + r * Math.cos(th), nz = pl.z + r * Math.sin(th); let need = 0;
        for (const o of cars) { if (o.dead) continue; const bus = o.type === 'veh_bus', far = bus && o.v > 1; if (Math.abs(o.x - nx) < o.hx + (far ? 7 : 2) && Math.abs(o.z - nz) < o.hz + (far ? 2 : 1.2)) need = Math.max(need, bus ? 4.5 : 2.7); }
        [cam.clearY, cam.clearV] = spring(cam.clearY, cam.clearV, need, 4, dt);
        const y = Math.max(_a.y + (end[1] - _a.y) * k + 0.9 * Math.sin(Math.PI * k), cam.clearY * smooth(clamp01((1 - k) / 0.2)));
        _a.set(nx, y, nz); _b.set(nx + Math.cos(hd) * Math.cos(pt) * 10, y + Math.sin(pt) * 10, nz + Math.sin(hd) * Math.cos(pt) * 10);
        fovK = k; fovE = port ? 2 * Math.atan(Math.min(0.612, Math.max(0.282 / (v.W / v.H), 0.4))) * 180 / Math.PI : h.arcFov * Math.max(1, 1.5 / (v.W / v.H)); shiftE = port ? ARC_PORT.shift : ARC_DESK_SHIFT;
    }
    if ((state === 'replay' || state === 'results') && REC.cam) { _a.set(...REC.cam); _b.set(...REC.tgt); }
    const cp = root.localToWorld(_a), ct = root.localToWorld(_b);
    camera.position.copy(cp); _look.lookAt(cp, ct, _up); camera.quaternion.copy(_cq.setFromRotationMatrix(_look));
    let fov = port ? clamp(THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(31)) / (v.W / v.H))), 50, 76) : 52;
    if (fovK > 0) { const D = Math.PI / 360, a = Math.tan(fov * D), b = Math.tan(fovE * D); fov = Math.atan(a + (b - a) * fovK) / D; }
    if (Math.abs(camera.fov - fov) > 1e-3) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.setViewOffset(v.W, v.H, 0, -shiftE * fovK * v.H, v.W, v.H);
}

let botOn = false, botLane = 1, botLatency = 0.55;
const botQ = [];
function botDecide() {
    const ttc = [1e9, 1e9, 1e9], beside = [false, false, false], laneV = [99, 99, 99];
    for (const o of cars) {
        if (o.dead || o.onc) continue; const ahead = o.x - pl.x; if (ahead < -9 || ahead > 110) continue;
        if (ahead > 0 && ahead < 55) { const l = nearLane(o.z); laneV[l] = Math.min(laneV[l], o.v); }
        const ls = o.lc ? [o.lane, o.lc.to] : o.path ? [2] : [nearLane(o.z)];
        const gap = Math.abs(ahead) - o.hx - CAR.hx;
        for (const l of ls) { if (Math.abs(ahead) < o.hx + CAR.hx + 3 || (ahead > 0 && gap < (pl.vf - o.v) * 1.3 + 2)) beside[l] = true; if (ahead > 0) ttc[l] = Math.min(ttc[l], Math.max(0, gap) / Math.max(0.05, pl.vf - o.v * (o.lc || o.fareX != null || o.stop ? 0.3 : 1))); }
    }
    for (const c of run.closures) for (const l of c.lanes) { const a = c.x0 - pl.x; if (a < 90 && c.x1 > pl.x + CAR.hx) { const near = a < 0 ? 0 : a; ttc[l] = Math.min(ttc[l], near / Math.max(1, pl.vf)); if (a < 6) beside[l] = true; } }
    for (const w of run.waters) if (w.x1 > pl.x && w.x0 - pl.x < 60) for (const l of w.lanes) ttc[l] = Math.min(ttc[l], 2);
    for (const h of run.holes) { if (h.hit) continue; const a = h.x - pl.x; if (a > 2 && a < 40) ttc[nearLane(h.z)] = Math.min(ttc[nearLane(h.z)], 3.5); }
    let best = botLane, bs = -1;
    for (let l = 0; l < NL; l++) { let ok = true; const sg = l > botLane ? 1 : -1; if (l !== botLane) for (let k = botLane + sg; ; k += sg) { if (beside[k]) ok = false; if (k === l) break; }
        if (!ok) continue; const sc = Math.min(ttc[l], 8) - Math.abs(l - botLane) * 0.15 + 3.5 * Math.min(1, laneV[l] / cruiseOf(run.period)); if (sc > bs + 0.25) { bs = sc; best = l; } }
    let brake = ttc[botLane] < 1.7 || ttc[nearLane(pl.z)] < 1.4;
    if (brake && pl.vf < 2.5 && botLane !== nearLane(pl.z) && ttc[botLane] > 1.7) brake = false;      // stopped with a clear lane beside: you cannot steer at a standstill, so roll and turn out
    const stopD = pl.vf * pl.vf / (2 * 8.5) + 2.2 + pl.vf * (botLatency + 0.1);
    for (const r of run.rules) {
        if (r.type === 'signal' && !r.crossed && r.plan) { const d = r.stop - (pl.x + CAR.hx); if (d > -1 && d < 90) { const eta = d / Math.max(2, pl.vf); if (r.phase === 'red' ? d < stopD + 1 : r.phase === 'amber' ? (d < stopD + 1 && eta > r.t - 0.1) : (eta > r.t + 1.5 && d < stopD + 1)) brake = true; } }
        else if (r.type === 'crossing' && r.state === 'warn') { const d = r.gate0 - (pl.x + CAR.hx); if (d > -1 && d < stopD + 2 && (r.t < WARN_S + LOWER_S || r.down > 0.03)) brake = true; }
        else if (r.type === 'zebra' && r.state === 'go' && !r.crossed) { const d = r.stop - (pl.x + CAR.hx); if (d > -0.3 && d < stopD + 1.5) brake = true; }
        else if (r.type === 'school' && !r.crossed) { const d = r.cam - (pl.x + CAR.hx); if (d > 0 && d < 90 && pl.v * 3.6 > 23 && d < (pl.vf * pl.vf - 40) / (2 * 8.5) + 4 + pl.vf * (botLatency + 0.1)) brake = true; }
    }
    return { best, brake, push: !brake && !run.limit && ttc[best] > 6 && run.bell < (run.legEnd - pl.x) / cruiseOf(run.period) * 1.05 };
}
function botThink() {
    const d = botDecide(); botQ.push({ t: run.t + botLatency, d });
    while (botQ.length && botQ[0].t <= run.t) { const q = botQ.shift().d; if (Math.abs(LANES[botLane] - pl.z) < 0.7 || pl.vf < 3) botLane = q.best; qa.brake = q.brake ? 1 : 0; qa.throttle = q.push ? 1 : 0; }
    const e = LANES[botLane] - pl.z; qa.steer = Math.abs(e) < 0.45 ? 0 : clamp(e * 0.8, -1, 1);   // close to its line it lets go and carries on in
}

let fetched = false;
W$.after.push(() => {
    const ready = W$.city().state === 'ready';
    if (go.disabled === ready) go.disabled = !ready;
    if (!fetched && !W$.ph && ready && +hudgame.style.opacity > 0.3) { fetched = true; (window.requestIdleCallback || setTimeout)(() => { physics().catch(() => {}); loadLevel().catch(() => {}); }); }
});
if (Q.get('runner') === 'go') { const w0 = () => { if (W$.city().state === 'ready' && W$.cityInfo()) start(); else setTimeout(w0, 200); }; w0(); }
W$.runner = {
    start, leave, again, resume, loadPct,
    retryNow() { if (!cp || state === 'idle') return false; restoreAt(); return true; },
    checkpoint(c) { if (c !== undefined) { cp = c ? Object.assign({ left: CP.retries, d: c.stop - START_X, night: nightStart, oneup: false }, c) : null; cpWrite(); } return cp; },
    state: () => state,
    bot(on, o = {}) { botOn = !!on; botLatency = o.perfect ? 0 : (o.latency != null ? o.latency : 0.55); botLane = 1; botQ.length = 0; if (!on) { qa.steer = qa.brake = qa.throttle = 0; } },
    keys(list) { keys.clear(); for (const k of list || []) keys.add(k); },
    input(o) { Object.assign(qa, o); },
    reset() { if (state !== 'idle') reset(); },
    probe() {
        if (!run) return { state };
        return { state, d: +run.d.toFixed(1), x: +pl.x.toFixed(2), z: +pl.z.toFixed(3), yaw: +pl.yaw.toFixed(3), y: +car.position.y.toFixed(3), v: +pl.v.toFixed(2), vf: +pl.vf.toFixed(2), steer: +pl.steer.toFixed(3), brake: pl.brake, throttle: pl.throttle, w: +pl.w.toFixed(3),
            roll: +pl.roll.toFixed(4), pitch: +pl.pitch.toFixed(4), squeezes: run.squeezes, clean: run.cleanN, legEnd: run.legEnd, score: Math.round(run.score + run.legPts), body: +run.body.toFixed(3), bell: +run.bell.toFixed(1), period: run.period, dents: run.dents, nudges: run.nudges, cones: run.cones, near: run.near, ender: run.ender, text: run.enderText, kind: run.kind,
            cars: cars.filter(o => !o.dead && !o.onc).length, oncoming: cars.filter(o => !o.dead && o.onc).length, people: people.filter(o => !o.dead).length, props: props.filter(o => !o.dead).length, tiles: chain.map(T => T.name), night: +W$.night().toFixed(2), bodies: world ? world.bodies.length : 0,
            cam: [+camera.position.x.toFixed(2), +camera.position.y.toFixed(2), +camera.position.z.toFixed(2)] };
    },
    force(kind, ahead = 16, lane) {
        if (state !== 'run') return false;
        const l = lane != null ? lane : nearLane(pl.z), x = pl.x + ahead;
        if (kind === 'bus') return !!spawnCar('veh_bus', l, x, 0);
        if (kind === 'car') return !!spawnCar('veh_sedan', l, x, 0);
        if (kind === 'scooter') return !!spawnCar('veh_scooter', l, x, 0);
        if (kind === 'cone') return !!spawnProp('cone', x, LANES[l]);
        if (kind === 'barricade') return !!spawnProp('barricade', x, LANES[l]);
        if (kind === 'late') { run.bell = 0.02; return true; }
        if (kind === 'body') { run.body = 0.05; return true; }
        return false;
    },
    clearTraffic() { for (const o of cars) if (!o.dead && !o.onc) retireCar(o); },
    debug: { get horns() { return hornN; }, stk, pl, cam, cars, props, people, chain, qa, HO, CP, legOf, bellOf, TILE, START_X, pop, popQ, get seat() { return autoSpin.seed.value > 0; }, get palace() { return palace; }, botQ, botDecide, get botLane() { return botLane; }, get botLatency() { return botLatency; }, get run() { return run; }, get car() { return car; }, get world() { return world; }, get root() { return root; }, get lv() { return lv; }, pools }
};
})();
