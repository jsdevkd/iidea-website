(function () {
'use strict';
const W$ = window.__homeWorld;
if (!W$ || !W$.birds || !W$.after || !W$.THREE) return;
const { THREE, camera, scene } = W$;
const V3 = THREE.Vector3;
const coarse = matchMedia('(pointer: coarse)').matches;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const light = () => document.body.classList.contains('light');
const KILL_PX = 44, TAP_PX = 72, BOSS_EVERY = 15, BOSS_HP = 100, DRAIN = 75, REGEN = 15, TAP_DMG = 22;
const FLOCK = W$.birds, NB = FLOCK.n;

const css = document.createElement('style');
css.textContent = `
.bh-count { position: fixed; z-index: 4; right: max(18px, env(safe-area-inset-right)); top: calc(max(18px, env(safe-area-inset-top)) + 46px); display: flex; align-items: baseline; gap: 8px;
    font-family: 'Orbitron', sans-serif; font-size: 10px; letter-spacing: 0.2em; padding: 6px 10px; background: rgba(var(--scrim), 0.55); border: 1px solid var(--line);
    pointer-events: none; opacity: 0; transition: opacity 0.5s; }
@media (max-width: 767px) { .bh-count { right: max(12px, env(safe-area-inset-right)); top: calc(max(10px, env(safe-area-inset-top)) + 54px); } }
.bh-count.on { opacity: 1; }
.bh-count b { font-size: 15px; font-weight: 700; letter-spacing: 0.08em; color: var(--ink); font-variant-numeric: tabular-nums; transition: color 0.25s; }
.bh-count b.hit { color: var(--accent); }
.bh-count span { color: var(--muted); letter-spacing: 0.2em; }
.bh-layer { position: fixed; inset: 0; z-index: 3; pointer-events: none; overflow: hidden; }
.bh-pop { position: absolute; left: 0; top: 0; font-family: 'Orbitron', sans-serif; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; color: var(--accent);
    text-shadow: 0 1px 4px rgba(var(--scrim), 0.9); white-space: nowrap; animation: bhPop 0.85s ease-out forwards; }
.bh-pop.big { font-size: 13px; color: var(--ink); }
@keyframes bhPop { from { opacity: 1; translate: -50% -50%; } to { opacity: 0; translate: -50% calc(-50% - 26px); } }
.bh-boss { position: absolute; left: 0; top: 0; width: 84px; margin-left: -42px; opacity: 0; transition: opacity 0.3s; font-family: 'Orbitron', sans-serif; }
.bh-boss.on { opacity: 1; }
.bh-boss.under { top: 74px; }   /* under the boss when the space above it is behind the header or off screen (the transform still marks 46 px above the bird) */
.bh-boss span { display: block; text-align: center; font-size: 10px; letter-spacing: 0.22em; color: var(--ink); text-shadow: 0 1px 4px rgba(var(--scrim), 0.9); margin-bottom: 4px; }
.bh-boss i { display: block; height: 3px; background: rgba(var(--scrim), 0.6); border: 1px solid var(--line); }
.bh-boss u { display: block; height: 100%; background: var(--accent); transform-origin: left; }
@media (prefers-reduced-motion: reduce) { .bh-pop { animation-duration: 0.01s; } }`;
document.head.appendChild(css);
const counter = document.createElement('div'); counter.className = 'bh-count'; counter.setAttribute('aria-hidden', 'true');
counter.innerHTML = `<span>BIRDS</span><b>000</b><span>${coarse ? 'TAP BIRDS' : 'HOVER BIRDS'}</span>`;
document.body.appendChild(counter);
const countEl = counter.querySelector('b');
const layer = document.createElement('div'); layer.className = 'bh-layer'; layer.setAttribute('aria-hidden', 'true'); document.body.appendChild(layer);
const bossUI = document.createElement('div'); bossUI.className = 'bh-boss'; bossUI.innerHTML = '<span>BOSS</span><i><u></u></i>'; layer.appendChild(bossUI);
const bossFill = bossUI.querySelector('u');
function pop(x, y, text, big) {
    const e = document.createElement('div'); e.className = 'bh-pop' + (big ? ' big' : ''); e.textContent = text; layer.appendChild(e);
    const v = W$.view(), w = e.offsetWidth, h = e.offsetHeight, top = (five() ? keep.hb : 0) + 30 + h / 2;
    e.style.left = Math.min(Math.max(x, 8 + w / 2), v.W - 8 - w / 2) + 'px'; e.style.top = Math.min(Math.max(y, top), v.H - 8 - h / 2) + 'px';
    setTimeout(() => e.remove(), 900);
}

const NF = W$.tier === 'full' ? 96 : 48;
const fPos = new Float32Array(NF * 3), fA = new Float32Array(NF), fRot = new Float32Array(NF), fSize = new Float32Array(NF);
const fVel = Array.from({ length: NF }, () => new V3()), fLife = new Float32Array(NF), fSpin = new Float32Array(NF);
const fGeo = new THREE.BufferGeometry();
fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3)); fGeo.setAttribute('aA', new THREE.BufferAttribute(fA, 1));
fGeo.setAttribute('aRot', new THREE.BufferAttribute(fRot, 1)); fGeo.setAttribute('aSize', new THREE.BufferAttribute(fSize, 1));
const fTex = (() => {                       // one feather: a vane either side of a shaft, soft at the edges
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    g.translate(32, 32); g.rotate(-0.5);
    const grd = g.createLinearGradient(0, -26, 0, 26); grd.addColorStop(0, 'rgba(255,255,255,0.95)'); grd.addColorStop(1, 'rgba(255,255,255,0.55)');
    g.fillStyle = grd; g.beginPath(); g.moveTo(0, -27); g.bezierCurveTo(11, -14, 10, 12, 0, 26); g.bezierCurveTo(-9, 12, -10, -14, 0, -27); g.fill();
    g.strokeStyle = 'rgba(120,120,130,0.8)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, -24); g.lineTo(0, 29); g.stroke();
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
})();
const fMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ZeroFactor,
    uniforms: { uTex: { value: fTex }, uCol: { value: new THREE.Color() }, uPx: W$.G.uPx },
    vertexShader: `attribute float aA, aRot, aSize; uniform float uPx; varying float vA, vRot;
void main(){ vA = aA; vRot = aRot; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uPx / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D uTex; uniform vec3 uCol; varying float vA, vRot;
void main(){ vec2 q = gl_PointCoord - 0.5; float c = cos(vRot), s = sin(vRot); q = vec2(c * q.x - s * q.y, s * q.x + c * q.y) + 0.5;
  vec4 t = texture2D(uTex, q); float a = t.a * vA; if (a < 0.02) discard; gl_FragColor = vec4(uCol * t.rgb, a); }`
});
const feathers = new THREE.Points(fGeo, fMat); feathers.frustumCulled = false; feathers.renderOrder = 7; scene.add(feathers);
let fNext = 0;
function burst(at, n, spread) {
    for (let k = 0; k < n; k++) {
        const i = fNext; fNext = (fNext + 1) % NF;
        fPos[i * 3] = at.x + (Math.random() - 0.5) * 0.3; fPos[i * 3 + 1] = at.y + (Math.random() - 0.5) * 0.3; fPos[i * 3 + 2] = at.z + (Math.random() - 0.5) * 0.3;
        const a = Math.random() * Math.PI * 2, sp = (0.6 + Math.random() * 1.2) * spread;
        fVel[i].set(Math.cos(a) * sp, 0.4 + Math.random() * 0.9, Math.sin(a) * sp);
        fLife[i] = 1.6 + Math.random() * 0.9; fA[i] = 1; fRot[i] = Math.random() * 6.28; fSpin[i] = (Math.random() - 0.5) * 3; fSize[i] = 0.3 + Math.random() * 0.16;
    }
}
function stepFeathers(dt, t) {
    let live = false;
    for (let i = 0; i < NF; i++) {
        if (fLife[i] <= 0) { if (fA[i] !== 0) fA[i] = 0; continue; }
        live = true; fLife[i] -= dt;
        const v = fVel[i]; v.y = Math.max(-0.55, v.y - 2.2 * dt);          // light: they reach a slow fall almost at once
        v.x *= Math.exp(-dt * 1.6); v.z *= Math.exp(-dt * 1.6);
        const sway = Math.sin(t * 2.4 + i) * 0.35;
        fPos[i * 3] += (v.x + sway) * dt; fPos[i * 3 + 1] += v.y * dt; fPos[i * 3 + 2] += (v.z + sway * 0.6) * dt;
        fRot[i] += fSpin[i] * dt; fA[i] = Math.min(1, fLife[i] / 0.6);
    }
    fGeo.attributes.position.needsUpdate = fGeo.attributes.aA.needsUpdate = fGeo.attributes.aRot.needsUpdate = fGeo.attributes.aSize.needsUpdate = true;
    feathers.visible = live;
}

const bossGeo = (() => {
    const g = new THREE.BufferGeometry();
    const P = [0, 0, 0.3, -0.07, 0, -0.2, 0.07, 0, -0.2,
        0, 0, 0.06, 0, 0, -0.12, 0.34, 0.01, -0.06,   0.34, 0.01, -0.06, 0, 0, 0.06, 0.62, 0.0, -0.16,
        0, 0, 0.06, -0.34, 0.01, -0.06, 0, 0, -0.12,   -0.34, 0.01, -0.06, -0.62, 0.0, -0.16, 0, 0, 0.06,
        0, 0, -0.18, 0.12, 0, -0.42, 0.03, 0, -0.3,   0, 0, -0.18, -0.03, 0, -0.3, -0.12, 0, -0.42];
    const Wg = [0, 0, 0,  0, 0, 0.55,  0.55, 0, 1,  0, 0.55, 0,  0.55, 1, 0,  0, 0, 0,  0, 0, 0];
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aWing', new THREE.Float32BufferAttribute(Wg, 1));
    return g;
})();
const bossMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { uTime: W$.G.uTime, uCol: { value: new THREE.Color() }, uFlap: { value: 1 } },
    vertexShader: `attribute float aWing; uniform float uTime, uFlap; void main(){ vec3 p = position; float f = sin(uTime * 3.2) * uFlap;
  p.y += aWing * f * 0.22 * abs(p.x) / 0.62; gl_Position = projectionMatrix * modelViewMatrix * vec4(p * 2.6, 1.0); }`,
    fragmentShader: `uniform vec3 uCol; void main(){ gl_FragColor = vec4(uCol, 0.0); }`   // alpha 0: reactive for the TAA, like the flock
});
const boss = new THREE.Mesh(bossGeo, bossMat); boss.visible = false; boss.frustumCulled = false; scene.add(boss);
const B = { on: false, hp: BOSS_HP, t: 0, a: 0, enter: 0, pos: new V3(), prev: new V3(), shake: 0 };
function bossPath(t, out) {                  // a slow wide figure eight in front of the palace, above the gate
    const a = t * 0.16;
    return out.set(Math.sin(a) * 15, 13 + Math.sin(a * 2) * 2.2, 9 + Math.cos(a) * 6);
}

let mx = -1e4, my = -1e4, mouseT = 0;
window.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mx = e.clientX; my = e.clientY; mouseT = performance.now(); } }, { passive: true });
document.documentElement.addEventListener('mouseleave', () => { mx = my = -1e4; });
const prevTap = W$.tapHook;
W$.tapHook = (x, y) => {
    if (prevTap && prevTap(x, y)) return true;
    if (!active()) return false;
    let hit = 0;
    for (let i = 0; i < NB; i++) { const s = scr[i]; if (s.ok && Math.hypot(s.x - x, s.y - y) < TAP_PX) { down(i, true); hit++; } }
    if (hit) pop(x, y, '+' + hit);           // the flock flies tight: one tap can take five, and five "+1" piled into a smear (A6-05)
    if (B.on && bossScr.ok && Math.hypot(bossScr.x - x, bossScr.y - y) < TAP_PX * 1.6) { B.hp -= TAP_DMG; burst(B.pos, 4, 0.8); hit++; }
    return hit > 0;
};

let kills = 0, flash = 0, cool = 0;
const scr = Array.from({ length: NB }, () => ({ x: 0, y: 0, ok: false })), bossScr = { x: 0, y: 0, ok: false };
const outT = new Float32Array(NB);
const _v = new V3(), _w = new V3();
const active = () => !W$.mode && !document.hidden;
function project(p, o) {
    _v.copy(p).project(camera);
    const v = W$.view();
    o.ok = _v.z < 1 && Math.abs(_v.x) < 1.02 && Math.abs(_v.y) < 1.02;
    o.x = (_v.x * 0.5 + 0.5) * v.W; o.y = (-_v.y * 0.5 + 0.5) * v.H;
    return o;
}
function event(boss) { window.dispatchEvent(new CustomEvent('iidea:event', { detail: { type: 'bird', kills, boss: !!boss } })); }
function sound(n) { if (W$.sound && W$.sound.play) try { W$.sound.play(n); } catch (e) {} }
function down(i, quiet) {
    const b = FLOCK.list[i]; if (b.out) return;
    b.out = true; outT[i] = 4 + Math.random() * 2;
    burst(b.at, reduced ? 4 : W$.tier === 'full' ? 9 : 6, 1);
    const s = scr[i]; if (!quiet) pop(s.x, s.y, '+1');
    kills++; flash = 0.28; countEl.textContent = String(kills).padStart(3, '0'); countEl.classList.add('hit');
    sound('bird');
    if (kills % BOSS_EVERY === 0 && !B.on) { B.on = true; B.hp = BOSS_HP; B.enter = 0; B.t = Math.random() * 20; }
    event(false);
}
function bossDown() {
    B.on = false; boss.visible = false; bossUI.classList.remove('on');
    burst(B.pos, reduced ? 10 : 30, 1.6); pop(bossScr.x, bossScr.y, 'BOSS DOWN +50', true);
    kills += 50; flash = 0.5; countEl.textContent = String(kills).padStart(3, '0'); countEl.classList.add('hit');
    for (const b of FLOCK.list) if (b.av) b.av.add(_w.set(Math.random() - 0.5, Math.random() * 0.4, Math.random() - 0.5).multiplyScalar(6));   // the flock panics
    sound('boss'); event(true);
}
function orbitAt(b, t, out) {
    const R = b.f ? 15 : 21, sp = b.f ? 0.09 : -0.065, h = b.f ? 13.5 : 10, a = t * sp * b.s + b.ph * 0.15 + (b.f ? 0 : 2);
    return out.set(Math.cos(a) * R + b.o.x + Math.sin(t * 0.3 + b.ph) * 1.2, h + b.o.y + Math.sin(t * 0.5 + b.ph) * 0.8, Math.sin(a) * R * 0.8 + b.o.z - 2);
}

const BACK = [[0, 24, 0], [34, 12, 0], [-34, 12, 0], [0, 12, 34], [0, 12, -34], [24, 18, 24], [-24, 18, -24]];
const _t = { x: 0, y: 0, ok: false };
function comeBack(b, time, i) {
    orbitAt(b, time, _w);
    own[i].set(0, 0, 0);                     // b.av is rewritten below
    if (five()) {
        dY[i] = fdY;
        if (!clear(_w, dY[i])) { outT[i] = 0.5; return; }
        b.av = b.av || new V3(); b.av.copy(_w).sub(camera.position).multiplyScalar(2); _w.add(b.av);
        b.av.add(own[i].copy(fit(_w, dY[i], -1e9, _N)).divideScalar(Math.exp(-0.7 / 60))); fed[i] = 1; b.out = false; return;
    }
    fed[i] = 0;
    for (const c of BACK) {
        _v.set(_w.x + c[0], _w.y + c[1], _w.z + c[2]);
        if (!project(_v, _t).ok) { b.av = b.av || new V3(); b.av.set(c[0], c[1], c[2]); b.out = false; return; }
    }
}
const five = () => document.documentElement.classList.contains('five');
const keep = { hb: 76, xr: 1e9, menu: null, at: 0 };   // header bottom, right hand limit, the extras button's box, when measured
const own = Array.from({ length: NB }, () => new V3()), dY = new Float32Array(NB), fed = new Uint8Array(NB);   // fed: its offset is in place
const _N = new V3(), _M = new V3(), _q = new V3(), keepT = { x: 0, y: 0, ok: false };
let bdY = 0, fdY = 0;                         // the boss's drop, the flock's drop (one for all, so the flock keeps its shape)
function measure() {
    const now = performance.now(); if (now - keep.at < 500) return; keep.at = now;
    const h = document.querySelector('.site-header'), r = h && h.getBoundingClientRect();
    keep.hb = Math.max(r && r.bottom > 0 ? r.bottom : 0, innerWidth > 768 ? 80 : 76);   // the header's own box, or the page's --chrome-h
    const m = document.getElementById('fr-menu'), mr = m && getComputedStyle(m).display !== 'none' ? m.getBoundingClientRect() : null;
    keep.menu = mr && mr.width ? [mr.left - 6, mr.top - 6, mr.right + 6, mr.bottom + 6] : null;
    const W = W$.view().W; keep.xr = Math.min(W - 60, keep.menu ? keep.menu[0] : W) - 8;
}
function blocked(x, y) {                     // the header band, the rail column, the extras button
    const W = W$.view().W, m = keep.menu;
    return y < keep.hb + 8 || x > W - 60 || !!(m && x > m[0] && x < m[2] && y > m[1] && y < m[3]);
}
const squeeze = x => { const x0 = keep.xr - 80; return x <= x0 ? x : x0 + 80 * Math.tanh((x - x0) / 80); };   // smooth: a turn, not a wall
function fit(N, dy, floor, out) {
    _q.copy(N).project(camera); keepT.ok = _q.z < 1; if (!keepT.ok) return out.set(0, 0, 0);
    const v = W$.view();
    keepT.x = squeeze((_q.x * 0.5 + 0.5) * v.W); keepT.y = Math.max(floor, (-_q.y * 0.5 + 0.5) * v.H + dy);
    _q.x = keepT.x / v.W * 2 - 1; _q.y = -(keepT.y / v.H * 2 - 1);
    return out.copy(_q.unproject(camera)).sub(N);
}
function clear(N, dy) { fit(N, dy, -1e9, _M); const v = W$.view(); return keepT.ok && keepT.y < v.H && keepT.x > 0 && !blocked(keepT.x, keepT.y); }
function orbitTop(b) {
    const R = b.f ? 15 : 21, h = b.f ? 13.5 : 10, H = W$.view().H; let m = 1e9;
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; _q.set(Math.cos(a) * R + b.o.x, h + b.o.y + 0.8, Math.sin(a) * R * 0.8 + b.o.z - 2).project(camera); if (_q.z < 1) m = Math.min(m, (-_q.y * 0.5 + 0.5) * H); }
    return m;
}
function bossTop() {
    const H = W$.view().H; let m = 1e9;
    for (let k = 0; k < 16; k++) { bossPath(k * Math.PI / 8 / 0.16, _q).project(camera); if (_q.z < 1) m = Math.min(m, (-_q.y * 0.5 + 0.5) * H); }
    return m;
}
const drop = (top, pad) => Math.min(Math.max(keep.hb + pad - top, 0), W$.view().H * 0.4);
function retire(i) { FLOCK.list[i].out = true; outT[i] = 1 + Math.random() * 1.5; scr[i].ok = false; }   // not a kill: no feathers, no count
function keepClear(i, b, dt) {
    const e = Math.exp(-dt * 0.7);
    own[i].multiplyScalar(e);                // the world has just decayed b.av, and this bird's share of it with it
    _N.copy(b.at).sub(own[i]);               // where the world alone would put it
    dY[i] = fdY;
    fit(_N, dY[i], -1e9, _M).divideScalar(Math.exp(-dt * 0.7));   // fed ahead of the next frame's decay
    if (keepT.ok && keepT.x > -20 && keepT.x < W$.view().W + 20 && keepT.y > -20 && blocked(keepT.x, keepT.y)) { retire(i); return; }
    b.av.add(_M).sub(own[i]); own[i].copy(_M); fed[i] = 1;
}

W$.after.push((dt, time) => {
    const on = active();
    let seen = 0;
    const ph = five(); if (ph) { measure(); let t = 1e9; for (const b of FLOCK.list) t = Math.min(t, orbitTop(b)); fdY = drop(t, 18); }
    for (let i = 0; i < NB; i++) {
        const b = FLOCK.list[i];
        if (b.out) {
            outT[i] -= dt;
            if (outT[i] <= 0) comeBack(b, time, i);
            scr[i].ok = false; continue;
        }
        if (!b.at) { scr[i].ok = false; continue; }
        project(b.at, scr[i]);
        if (ph) {
            if (fed[i] && scr[i].ok && blocked(scr[i].x, scr[i].y)) { retire(i); continue; }   // fed: not on the first frame, before its offset is in
            keepClear(i, b, dt); if (b.out) continue;
        } else if (fed[i]) { b.av.sub(own[i]); own[i].set(0, 0, 0); fed[i] = 0; }   // the layout left the phone's: give the world its orbit back
        if (scr[i].ok) seen++;
    }
    counter.classList.toggle('on', on && (seen > 0 || B.on));
    if (flash > 0 && (flash -= dt) <= 0) countEl.classList.remove('hit');
    const mouseLive = performance.now() - mouseT < 3000;
    cool -= dt;
    if (on && mouseLive && cool <= 0) {          // the flocks fly tight in 3D: one bird at a time, the closest, so a sweep picks them off
        let best = -1, bd = KILL_PX;
        for (let i = 0; i < NB; i++) { const s = scr[i]; if (!s.ok) continue; const d = Math.hypot(s.x - mx, s.y - my); if (d < bd) { bd = d; best = i; } }
        if (best >= 0) { down(best); cool = 0.12; }
    }
    if (B.on) {
        B.t += dt; B.enter = Math.min(1, B.enter + dt / 2.5);
        bossPath(B.t, _w); B.prev.copy(B.pos);
        B.pos.copy(_w).lerp(_v.set(_w.x * 2.2, _w.y + 14, _w.z), 1 - B.enter * B.enter * (3 - 2 * B.enter));
        if (ph) { bdY = drop(bossTop(), 26); B.pos.add(fit(B.pos, bdY, keep.hb + 26, _M)); }   // a phone: its path, and its entry from high, below the header
        boss.position.copy(B.pos); boss.visible = on;
        const dir = _w.copy(B.pos).sub(B.prev); if (dir.lengthSq() > 1e-8) boss.lookAt(_v.copy(B.pos).add(dir));
        project(B.pos, bossScr);
        const hovered = on && mouseLive && bossScr.ok && Math.hypot(bossScr.x - mx, bossScr.y - my) < KILL_PX * 1.8;
        B.hp = Math.min(BOSS_HP, B.hp + (hovered ? -DRAIN : REGEN) * dt);
        if (hovered && Math.random() < 0.18) burst(B.pos, 1, 0.5);
        bossUI.classList.toggle('on', on && bossScr.ok);
        if (bossScr.ok) {
            const W = W$.view().W, lx = Math.min(Math.max(bossScr.x, 46), W - 46);   // the 84 px label kept whole on screen
            const room = bossScr.y - 50 - ((ph ? keep.hb : 0) + 4), under = bossUI.classList.contains('under');
            if (under ? room > 40 : room < 0) bossUI.classList.toggle('under', !under);   // 40 px of slack, so it does not hop above and below
            bossUI.style.transform = `translate3d(${lx.toFixed(1)}px, ${(bossScr.y - 46).toFixed(1)}px, 0)`; bossFill.style.transform = `scaleX(${Math.max(0, B.hp / BOSS_HP).toFixed(3)})`;
        }
        if (B.hp <= 0) bossDown();
    }
    const dark = !light();
    fMat.uniforms.uCol.value.set(dark ? '#c9d2e6' : '#ffffff');
    bossMat.uniforms.uCol.value.set(dark ? '#120f16' : '#2a211c');
    stepFeathers(dt, time);
});

W$.hunt = {
    get kills() { return kills; },
    probe() { return { kills, boss: B.on ? +B.hp.toFixed(1) : null, bossAt: B.on && bossScr.ok ? [Math.round(bossScr.x), Math.round(bossScr.y)] : null, out: FLOCK.list.filter(b => b.out).length, seen: scr.filter(s => s.ok).length,
        screen: scr.map((s, i) => s.ok ? [i, Math.round(s.x), Math.round(s.y)] : null).filter(Boolean) }; },
    hit(i) { if (scr[i] && scr[i].ok) down(i); },
    boss() { if (!B.on) { B.on = true; B.hp = BOSS_HP; B.enter = 0; B.t = 0; } },
    reset() { kills = 0; countEl.textContent = '000'; B.on = false; boss.visible = false; bossUI.classList.remove('on'); for (const b of FLOCK.list) b.out = false; }
};
})();
