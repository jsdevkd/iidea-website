(function () {
'use strict';
const W$ = window.__homeWorld;
if (!W$ || !W$.after || !W$.renderer) return;
const { THREE, scene, camera, renderer } = W$;
const holds = W$.holds;
const full = W$.tier === 'full';
const clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const last = holds.length - 1;
function presence(p, i, pre, post) {
    const [a, b] = holds[i];
    return (i === 0 ? 1 : sstep(a - pre, a, p)) * (i === last ? 1 : 1 - sstep(b, b + post, p));
}
const el = (tag, cls, html, parent = document.body) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; parent.appendChild(e); return e; };
const phone = () => innerWidth < 768;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const light = () => document.body.classList.contains('light');

const V = '20261220quiet';
for (const href of ['home_v3/readability.css', 'home_v3/roster.css', 'home_v3/responsive.css']) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href + '?v=' + V; document.head.appendChild(l); }
{ const r = document.createElement('script'); r.src = 'home_v3/roster.js?v=' + V; r.defer = true; document.head.appendChild(r); }

const css = document.createElement('style');
css.textContent = `
.g3-obj { position: fixed; left: 24px; bottom: 24px; z-index: 4; pointer-events: none; opacity: 0; visibility: hidden; color: var(--ink);
    border-left: 2px solid var(--accent); padding: 7px 18px 7px 12px; background: linear-gradient(90deg, rgba(var(--scrim), 0.62), rgba(var(--scrim), 0)); }
.g3-obj span, .g3-toast span { display: block; font-family: 'Orbitron', sans-serif; font-size: 10px; letter-spacing: 0.24em; color: var(--accent); }
.g3-obj b, .g3-toast b { display: block; font-weight: 600; font-size: 19px; letter-spacing: 0.01em; margin-top: 3px; }
.g3-obj em { display: block; font-style: normal; font-family: 'Orbitron', sans-serif; font-size: 11px; letter-spacing: 0.16em; color: var(--muted); margin-top: 2px; }
.g3-toast { position: fixed; left: 24px; bottom: 112px; z-index: 4; pointer-events: none; opacity: 0; color: var(--ink);
    padding: 8px 18px 8px 12px; border-left: 2px solid var(--accent); background: linear-gradient(90deg, rgba(var(--scrim), 0.7), rgba(var(--scrim), 0));
    transition: opacity 0.5s, transform 0.5s; transform: translateX(-12px); }
.g3-toast.on { opacity: 1; transform: none; }
.g3-pin { position: fixed; left: 0; top: 0; z-index: 1; display: flex; flex-direction: column; align-items: center; width: 200px; margin-left: -100px;
    text-decoration: none; color: var(--ink); opacity: 0; visibility: hidden; will-change: transform, opacity; pointer-events: auto; }
.g3-pin i { width: 14px; height: 14px; border: 2px solid var(--accent); transform: rotate(45deg); background: rgba(var(--scrim), 0.45); transition: background-color 0.25s, transform 0.25s; }
.g3-pin b { font-family: 'Orbitron', sans-serif; font-size: 11px; letter-spacing: 0.14em; margin-top: 10px; white-space: nowrap; text-shadow: 0 1px 4px rgba(var(--scrim), 0.95); }
.g3-pin span { font-family: 'Orbitron', sans-serif; font-size: 10px; letter-spacing: 0.14em; color: var(--muted); margin-top: 3px; white-space: nowrap; text-shadow: 0 1px 4px rgba(var(--scrim), 0.95); }
.g3-pin u { position: absolute; top: -18px; width: 0; height: 0; border: 6px solid transparent; border-bottom-color: var(--accent); display: none; }
.g3-pin.edge u { display: block; } .g3-pin.edge span { display: none; }
.g3-pin.hot i, .g3-pin:hover i, .g3-pin:focus-visible i { background: var(--accent); transform: rotate(45deg) scale(1.15); }
.st .card.hot { border-color: var(--accent); }
.g3-ed { position: fixed; inset: 0; z-index: 1; pointer-events: none; opacity: 0; visibility: hidden; font-family: 'Orbitron', sans-serif; }
.g3-ed-box { position: absolute; border: 1px solid var(--line); }
.g3-ed-box::before, .g3-ed-box::after { content: ''; position: absolute; width: 14px; height: 14px; border: 2px solid var(--accent); }
.g3-ed-box::before { left: -2px; top: -2px; border-right: 0; border-bottom: 0; }
.g3-ed-box::after { right: -2px; bottom: -2px; border-left: 0; border-top: 0; }
.g3-ed-bar { position: absolute; left: 0; right: 0; bottom: 100%; margin-bottom: 8px; display: flex; justify-content: space-between; gap: 16px;
    font-size: 10px; letter-spacing: 0.2em; color: var(--muted); white-space: nowrap; }
.g3-ed-bar b { color: var(--accent); font-weight: 500; }
.g3-ed-cut { position: absolute; width: 1px; background: var(--accent); opacity: 0.85; }
.g3-ed-lbl { position: absolute; transform: translateX(-50%); font-size: 10px; letter-spacing: 0.22em; color: var(--ink); white-space: nowrap;
    padding: 5px 8px; background: rgba(var(--scrim), 0.62); }
@media (max-width: 767px) {
    .g3-obj { left: 16px; bottom: 16px; } .g3-obj b { font-size: 15px; } .g3-toast { left: 16px; bottom: 16px; } .g3-toast b { font-size: 15px; }
    body:has(.g3-toast.on) .g3-obj, body:has(.g3-toast.on) .hudgame { opacity: 0 !important; }   /* the toast takes the tracker's place */
    .g3-ed-bar { font-size: 10px; letter-spacing: 0.14em; }   /* the 10 px floor: readability.css sets it too, this keeps the source honest */
}
@media (prefers-reduced-motion: reduce) { .g3-toast { transition: none; } }`;
document.head.appendChild(css);

const OBJ = [
    null,                                                            // 00: the title screen asks you to start instead
    null,                                                            // 01: the city keeps its own tracker with the distance
    ['OBJECTIVE', 'Choose your programme', '4 PROGRAMMES · 20 SEATS EACH'],
    ['OBJECTIVE', 'Learn the whole pipeline', 'WIREFRAME · LIGHTING · LIT'],
    ['OBJECTIVE', 'Join the next cohort', '20 SEATS IN EACH PROGRAMME']
];
const OBJ3 = { 2: 'LIGHTING · LIT', 3: OBJ[3][2] };
let edN = 3;
const obj = el('div', 'g3-obj', '<span></span><b></b><em></em>'); obj.setAttribute('aria-hidden', 'true');
{ const hg = document.getElementById('hudgame');
  if (hg && window.ResizeObserver) new ResizeObserver(() => { const r = hg.getBoundingClientRect(), s = document.documentElement.style;
      s.setProperty('--hudgame-h', Math.ceil(r.height) + 'px'); s.setProperty('--hudgame-w', Math.ceil(r.width) + 'px'); }).observe(hg); }
const toast = el('div', 'g3-toast', '<span>OBJECTIVE COMPLETE</span><b>Reached the iIDEA campus</b>'); toast.setAttribute('aria-hidden', 'true');
const cue = document.querySelector('.cue'); if (cue && cue.firstChild) cue.firstChild.textContent = 'SCROLL TO START';
let objShown = -1, prevStage = 0, prevP = 0, toastT = 0;
function hud(dt, p, stage) {
    let best = -1, bestA = 0;
    for (let i = 2; i <= last; i++) { const a = presence(p, i, 0.035, 0.035); if (a > bestA) { bestA = a; best = i; } }
    if (best !== objShown && best >= 0) {
        const [s, b, e] = OBJ[best]; obj.children[0].textContent = s; obj.children[1].textContent = b; obj.children[2].textContent = best === 3 ? OBJ3[edN] : e; objShown = best;
    }
    obj.style.opacity = bestA.toFixed(3); obj.style.visibility = bestA > 0.01 ? 'visible' : 'hidden';
    const arrive = holds[2][0] - 0.004;
    if (prevP < arrive && p >= arrive) { toast.classList.add('on'); toastT = 3.2; }
    if (p < holds[1][1] || p > holds[2][1]) { if (toastT || toast.classList.contains('on')) toast.classList.remove('on'); toastT = 0; }   // the note belongs to the arrival: on leaving stage 02 it clears, or it read OBJECTIVE COMPLETE over PRESS START (E18)
    if (toastT > 0 && (toastT -= dt) <= 0) toast.classList.remove('on');
    prevStage = stage; prevP = p;
}

const META = {
    bsc: ['B.SC. GAME DESIGN', '3 YEARS', 'course-bsc.html', 'After Class 12'], bdes: ['B.DES. GAME DESIGN', '4 YEARS', 'course-bdes.html', 'After Class 12'],
    mdes: ['M.DES. GAME DESIGN', '8 SEMESTERS, 2 YEARS', 'course-mdes.html', 'After a degree in design, arts or technology'], pgdp: ['PGDP GAME DESIGN', '5 SEMESTERS, 15 MONTHS', 'course-pgdp.html', "After any bachelor's degree"]
};
const ORDER = ['bsc', 'bdes', 'mdes', 'pgdp'];                    // same order as the stage 02 cards
const cards = [...document.querySelectorAll('.st[data-stage="2"] .card')];
const pins = (W$.prog || []).filter(P => META[P.name]).map(P => {
    const [name, meta, href, entry] = META[P.name];
    const a = el('a', 'g3-pin', `<u></u><i></i><b>${name}</b><span>${meta}</span>`);
    a.href = href; a.setAttribute('aria-label', `${name}, ${meta}, ${entry}`); a.tabIndex = -1;
    const card = cards[ORDER.indexOf(P.name)];
    const hot = on => { a.classList.toggle('hot', on); if (card) card.classList.toggle('hot', on); };
    a.addEventListener('pointerenter', () => hot(true)); a.addEventListener('pointerleave', () => hot(false));
    if (card) { card.addEventListener('pointerenter', () => hot(true)); card.addEventListener('pointerleave', () => hot(false)); }
    return { a, w: new THREE.Vector3(P.x, P.y + 4.2 + P.a * 0.35, P.z) };
});
const _v = new THREE.Vector3();
const copy2 = document.querySelector('.st[data-stage="2"] .copy');
const railEl = document.querySelector('.rail');
const sa = { t: 0, r: 0, b: 0, l: 0 };
const saProbe = el('div', null, ''); saProbe.setAttribute('aria-hidden', 'true');
saProbe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
function readSafe() { const c = getComputedStyle(saProbe); sa.t = parseFloat(c.paddingTop) || 0; sa.r = parseFloat(c.paddingRight) || 0; sa.b = parseFloat(c.paddingBottom) || 0; sa.l = parseFloat(c.paddingLeft) || 0; }
function measurePins() {      // layout sizes (the transform on a pin does not change them): the label's half width and the pin's height with and without the edge arrow
    for (const pin of pins) {
        const a = pin.a, b = a.children[2], s = a.children[3], was = a.classList.contains('edge');
        a.classList.remove('edge'); pin.hw = Math.max(b.offsetWidth, s.offsetWidth) / 2; pin.hN = a.offsetHeight;
        a.classList.add('edge'); pin.hwE = b.offsetWidth / 2; pin.hE = a.offsetHeight;
        a.classList.toggle('edge', was);
    }
}
measurePins(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(measurePins);
let pinsLive = false;        // the first measure can run before readability.css (padding on the labels) and the fonts have arrived: measure again whenever the pins come on screen
const rects = (a, b) => !(a.r <= b.x0 || a.l >= b.x1 || a.b <= b.y0 || a.t >= b.y1);
function placePins(L, W, H, panel) {
    readSafe();
    const compact = W < 768, gap = 8;
    const xmin = Math.max(8, sa.l + 8), xmax = W - Math.max(8, sa.r + 8), ymin = compact ? 100 : 98, ymax = H - Math.max(8, sa.b + 8);   // ymin: under the zone block, the bird counter and the HUD buttons
    const obst = [];                                                       // what a label may never cover (the card panel is only avoided when there is room, below)
    if (railEl && getComputedStyle(railEl).display !== 'none') {           // from 768 up: the tick column, and the label of the stage you are on
        const rb = railEl.getBoundingClientRect(), on = railEl.querySelector('a.on'), lab = on && on.querySelector('span');
        obst.push({ x0: rb.right - 44, x1: rb.right + 8, y0: rb.top - 6, y1: rb.bottom + 6, esc: 'left' });
        if (on && lab && lab.getBoundingClientRect().width) { const ob = on.getBoundingClientRect(); obst.push({ x0: lab.getBoundingClientRect().left - 6, x1: rb.right + 8, y0: ob.top - 2, y1: ob.bottom + 2, esc: 'left', vy: true }); }
    }
    for (const q of L) { const pin = q.pin; q.hw = q.off ? pin.hwE : pin.hw; q.up = q.off ? 18 : 3; q.dn = q.off ? pin.hE : pin.hN; q.hide = false; }
    const box = q => ({ l: q.x - q.hw, r: q.x + q.hw, t: q.y - q.up, b: q.y + q.dn });
    const clash = (a, b) => Math.abs(a.x - b.x) < a.hw + b.hw + gap && a.y - a.up < b.y + b.dn + gap && b.y - b.up < a.y + a.dn + gap;
    function fitX(q) {                                                      // inside the screen, then out of the obstacles (sideways, or for the rail label row a short step up or down)
        for (let n = 0; n < 4; n++) {
            q.x = Math.min(Math.max(q.x, xmin + q.hw), xmax - q.hw);
            let moved = false;
            for (const o of obst) { const bx = box(q); if (!rects(bx, o)) continue;
                const right = o.x1 + q.hw, left = o.x0 - q.hw, nx = o.esc === 'left' ? left : q.x >= (o.mid != null ? o.mid : (o.x0 + o.x1) / 2) ? right : left;
                let ny = null; if (o.vy) for (const y of [o.y1 + q.up + 1, o.y0 - q.dn - 1]) if (y >= ymin + q.up && y <= ymax - q.dn && (ny === null || Math.abs(y - q.y) < Math.abs(ny - q.y)) &&
                    !L.some(w => w !== q && !w.hide && clash({ x: q.x, y, hw: q.hw, up: q.up, dn: q.dn }, w))) ny = y;
                if (ny !== null && Math.abs(ny - q.y) < Math.abs(nx - q.x)) q.y = ny; else q.x = nx;
                moved = true; }
            if (!moved) break;
        }
        const bx = box(q);
        return bx.l >= xmin - 0.5 && bx.r <= xmax + 0.5 && !obst.some(o => rects(bx, o));
    }
    function stack() {                                                      // pins that share a column keep apart, top to bottom, inside the frame
        const A = L.filter(q => !q.hide && !q.mk).sort((a, b) => a.y - b.y || a.i - b.i), sh = (a, b) => Math.abs(a.x - b.x) < a.hw + b.hw + gap;
        for (let j = 0; j < A.length; j++) for (let i = 0; i < j; i++) if (sh(A[i], A[j])) A[j].y = Math.max(A[j].y, A[i].y + A[i].dn + gap + A[j].up);
        for (let j = A.length - 1; j >= 0; j--) { A[j].y = Math.min(A[j].y, ymax - A[j].dn);
            for (let i = j - 1; i >= 0; i--) if (sh(A[i], A[j])) A[i].y = Math.min(A[i].y, A[j].y - A[j].up - gap - A[i].dn); }
        for (const q of A) q.y = Math.max(q.y, ymin + q.up);
        for (const m of L.filter(q => !q.hide && q.mk).sort((a, b) => a.ry - b.ry || a.i - b.i)) {
            const lo = ymin + m.up, hi = ymax - m.dn, cand = [Math.min(Math.max(m.ry, lo), hi)];
            for (const o of A) if (sh(o, m)) cand.push(o.y + o.dn + gap + m.up, o.y - o.up - gap - m.dn);
            const ok = cand.filter(y => y >= lo - 0.5 && y <= hi + 0.5 && !A.some(o => sh(o, m) && y - m.up < o.y + o.dn + gap - 0.5 && o.y - o.up < y + m.dn + gap - 0.5)).sort((a, b) => Math.abs(a - m.ry) - Math.abs(b - m.ry));
            if (ok.length) { m.y = ok[0]; A.push(m); } else m.hide = true;
        }
    }
    for (let n = 0; n < 3; n++) { for (const q of L) if (!q.hide && !fitX(q)) q.hide = true; stack(); }
    if (panel) for (const q of L) {                                         // off the card panel's edge, but only where that costs no other pin its place
        const o = { x0: panel.left - 12, x1: panel.right + 16, y0: panel.top - 12, y1: panel.bottom + 12 };
        if (q.hide || !rects(box(q), o)) continue;
        const keep = q.x; q.x = q.x >= (panel.left + panel.right) / 2 ? o.x1 + q.hw : o.x0 - q.hw;
        if (!fitX(q) || L.some(w => w !== q && !w.hide && clash(q, w))) q.x = keep;
    }
    for (let n = 0; n < L.length; n++) {                                    // anything still on something gives way, last pin first: its card is the way in
        const first = (o, q) => !o.mk && q.mk || o.mk === q.mk && o.i < q.i;     // G12: a marker gives way before any pin on its island
        const bad = L.filter(q => !q.hide && (!fitX(q) || L.some(o => o !== q && !o.hide && first(o, q) && clash(q, o)) || q.y + q.dn > ymax + 0.5 || q.y - q.up < ymin - 0.5));
        if (!bad.length) break; bad.sort((a, b) => (a.mk ? 1 : 0) - (b.mk ? 1 : 0) || a.i - b.i); bad[bad.length - 1].hide = true; stack();
    }
}
function hidePin(pin) { pin.a.style.visibility = 'hidden'; pin.a.tabIndex = -1; pin.on = false; }
function pinFrame(dt, p) {
    const k = presence(p, 2, 0.03, 0.03), W = innerWidth, H = innerHeight;
    const upright = W < 768 && H >= W;                                         // P3: pins on some upright phones and not others read as a ranking (0 of 4 at 360 and 390, 2 of 4 at 412 and 430): none, the cards carry the choice
    if ((upright && W$.ph) || W$.fr) { if (pinsLive) { pinsLive = false; pins.forEach(hidePin); } return; }   // and no layout read for pins that never show. Five rests has its chips, on its side as well
    const CH = W$.view().H;                                                    // the canvas's height: with native scroll it sits on the large viewport, taller than the page while the address bar shows
    const r = k > 0.01 && copy2 ? copy2.getBoundingClientRect() : null;
    const overCopy = (x, y) => r && x > r.left - 24 && x < r.right + 30 && y > r.top - 30 && y < r.bottom + 30;   // a pin never sits on the text
    if ((k >= 0.01) !== pinsLive) { pinsLive = k >= 0.01; if (pinsLive) measurePins(); }
    const L = [];
    pins.forEach((pin, i) => {
        if (k < 0.01 || upright) { hidePin(pin); pin.sunk = false; return; }
        _v.copy(pin.w).project(camera);
        const behind = _v.z > 1, ix = (_v.x * 0.5 + 0.5) * W, iy = (-_v.y * 0.5 + 0.5) * CH;
        let x = ix, y = iy;
        const m = phone() ? 28 : 44, mt = phone() ? 120 : 90, mr = phone() ? 28 : 170;   // mr: clear of the stage rail (where an edge arrow stops)
        const off = behind || x < 0 || x > W || y < 0 || y > CH;
        if (off) {   // edge arrow: walk from the screen centre toward the island until the margin box
            let dx = x - W / 2, dy = y - H / 2; if (behind) { dx = -dx; dy = -dy; }
            const s = Math.min(Math.abs((W / 2 - (dx > 0 ? mr : m)) / (dx || 1e-6)), Math.abs((H / 2 - mt) / (dy || 1e-6)));
            x = W / 2 + dx * s; y = H / 2 + dy * s;
        }
        let edge = off;
        let mk = false, rx = x;
        if (overCopy(x, y)) {
            if (off || pin.sunk || (p > holds[2][1] && pin.on && !pin.mk)) { pin.sunk = !off; hidePin(pin); return; }
            edge = mk = true; x = r.right + 34 + pin.hwE;   // rx stays on the island, so the move to the marker's place is eased
        } else pin.sunk = false;
        L.push({ pin, i, off: edge, mk, x, y, rx, ry: y, tx: behind ? W - ix : ix, ty: behind ? H - iy : iy });
    });
    if (L.length) placePins(L, W, H, r);
    for (const q of L) {
        const { pin } = q;
        if (q.hide) { hidePin(pin); continue; }
        const ex = q.x - q.rx, ey = q.y - q.ry;                              // how far the placement moved the pin, eased
        if (!pin.on || reduced) { pin.ox = ex; pin.oy = ey; } else { const f = 1 - Math.exp(-dt * 14); pin.ox += (ex - pin.ox) * f; pin.oy += (ey - pin.oy) * f; }
        pin.on = true; pin.mk = q.mk;
        const x = q.rx + pin.ox, y = q.ry + pin.oy;
        if (q.off) pin.a.children[0].style.transform = `rotate(${Math.atan2(q.ty - y, q.tx - x) + Math.PI / 2}rad)`;   // the arrow keeps pointing at its island
        pin.a.classList.toggle('edge', q.off);
        pin.a.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        pin.a.style.opacity = (k * (q.off ? 0.7 : 1)).toFixed(3); pin.a.style.visibility = 'visible'; pin.a.tabIndex = 0;
    }
}

const ed = el('div', 'g3-ed', `<div class="g3-ed-box"><div class="g3-ed-bar"><span>VIEWPORT <b>PERSPECTIVE</b></span></div></div>
    <div class="g3-ed-cut"></div><div class="g3-ed-cut"></div><div class="g3-ed-lbl">WIREFRAME</div><div class="g3-ed-lbl">LIGHTING ONLY</div><div class="g3-ed-lbl">LIT</div>`);
ed.setAttribute('aria-hidden', 'true');
const edBox = ed.querySelector('.g3-ed-box'), edCut = ed.querySelectorAll('.g3-ed-cut'), edLbl = ed.querySelectorAll('.g3-ed-lbl');
const copy3 = document.querySelector('.st[data-stage="3"] .copy');
const edBarL = ed.querySelector('.g3-ed-bar > span:first-child'), edLw = [0, 0, 0];   // J3: widths of the three labels, measured, never guessed
function measureEd() { edLbl.forEach((l, i) => { const d = l.style.display; l.style.display = 'block'; edLw[i] = l.offsetWidth; l.style.display = d; }); }
measureEd(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(measureEd);
let edLive = false, edBoxPh = null, edW = 0, edH = 0;
const clay = new THREE.MeshStandardMaterial({ color: 0xb4ada2, roughness: 0.92, metalness: 0 });
const wireBase = new THREE.MeshStandardMaterial({ color: 0x2b313a, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
const wire = new THREE.MeshBasicMaterial({ color: 0x8c97a6, wireframe: true, transparent: true, opacity: 0.24, depthWrite: false, toneMapped: false });   // softer edges shimmer less as the camera drifts
const gridScene = new THREE.Scene();
const grid = new THREE.GridHelper(160, 64, 0x6d7a8a, 0x3a424d); grid.position.y = -0.4; gridScene.add(grid);
let hide = [], noTint = [], classifiedAt = -1e9; const _bc = new THREE.Vector3();
function classify(now) {      // what the editor passes leave out: sky, clouds, glows, cards, glass, water, shadow only copies
    hide = []; noTint = [];
    scene.traverse(o => {
        if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
        const m = Array.isArray(o.material) ? o.material[0] : o.material; if (!m) return;
        const g = o.geometry; if (g && !g.boundingSphere) g.computeBoundingSphere();
        const big = g && g.boundingSphere && g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() > 400;
        const far = g && g.boundingSphere && !o.isInstancedMesh && _bc.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld).length() - g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() > 30;
        if (m.transparent || m.depthWrite === false || m.colorWrite === false || m.alphaTest > 0 || m.alphaToCoverage || m.side === THREE.BackSide ||
            (o.frustumCulled === false && !o.isInstancedMesh) || big || far || !o.isMesh || (W$.ph && W$.ph.cls !== 'A' && /^(prop_tree_(neem|gulmohar)|roots_rocks)$/.test(o.name))) hide.push(o);   // M4: classes B and C leave the broad trees and the roots out of the bands, which frame the palace
        else if (o.isInstancedMesh && o.instanceColor) noTint.push(o);
    });
    classifiedAt = now;
}
function band(x0, x1, y0, y1, mode) {
    const w = x1 - x0; if (w < 1) return;
    const H = W$.view().H, dark = !light() || !!W$.fr;   // Five rests: the dark backing in both looks, the clay reads against it
    renderer.setScissor(x0, H - y1, w, y1 - y0);
    renderer.setClearColor(mode === 'wire' ? (dark ? 0x0d1015 : 0xe3e7ec) : (dark ? 0x1b1f26 : 0xd5dbe2), 1);
    if (mode === 'wire') {
        wireBase.color.set(dark ? 0x232932 : 0xc3c9d1); wire.color.set(dark ? 0x9fb0c4 : 0x3d4654);
        scene.overrideMaterial = wireBase; renderer.render(scene, camera);
        renderer.autoClear = false;
        scene.overrideMaterial = wire; renderer.render(scene, camera);
        renderer.render(gridScene, camera);
        renderer.autoClear = true;
    } else { scene.overrideMaterial = clay; renderer.render(scene, camera); }
}
let palTop = null, palBox = null; const _pc = new THREE.Vector3();
function palaceBox() {
    if (palTop === null) {
        let best = null, nb = 0;
        scene.traverse(o => { if (!o.isMesh || o.isInstancedMesh || !o.geometry || !o.geometry.attributes.position) return;
            const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
            const b = g.boundingBox.clone().applyMatrix4(o.matrixWorld), n = g.attributes.position.count;
            if (b.getCenter(_pc).length() < 12 && b.max.y > 6 && n > nb) { nb = n; best = o; palBox = b; } });
        palTop = [];
        if (best) {
            const P = best.geometry.attributes.position, cells = new Map(), b = palBox, N = 12;
            best.updateMatrixWorld();
            for (let i = 0; i < P.count; i++) {
                _pc.fromBufferAttribute(P, i).applyMatrix4(best.matrixWorld);
                const k = Math.min(N - 1, Math.floor((_pc.x - b.min.x) / (b.max.x - b.min.x + 1e-6) * N)) * N + Math.min(N - 1, Math.floor((_pc.z - b.min.z) / (b.max.z - b.min.z + 1e-6) * N));
                const c = cells.get(k); if (!c || _pc.y > c.y) cells.set(k, _pc.clone());
            }
            palTop = [...cells.values()];
        }
    }
    if (!palTop.length) return null;
    const H = W$.view().H; let t = 1e9, f = -1e9;
    for (const v of palTop) { _pc.copy(v).project(camera); const y = (-_pc.y * 0.5 + 0.5) * H; if (y < t) t = y; }
    for (let k = 0; k < 4; k++) { _pc.set(k & 1 ? palBox.max.x : palBox.min.x, palBox.min.y, k & 2 ? palBox.max.z : palBox.min.z).project(camera); const y = (-_pc.y * 0.5 + 0.5) * H; if (y > f) f = y; }
    return [t, f];
}
function editor(dt, time, p) {
    const e = presence(p, 3, 0.06, 0.06);
    if (W$.fr) { edBands = e > 0.01 && W$.fr.band ? W$.fr.band(e) : null; return; }   // Five rests: its own handle and buttons, the same passes
    ed.style.opacity = sstep(0.05, 0.6, e).toFixed(3); ed.style.visibility = e > 0.01 ? 'visible' : 'hidden';
    if (e < 0.01) { edLive = false; edBoxPh = null; return; }
    if (!edLive) { edLive = true; measureEd(); }      // the first measure can run before readability.css (11 px labels) has arrived
    const W = innerWidth, H = innerHeight;
    let x0, x1, y0, y1;
    const fresh = !W$.ph || !edBoxPh || edW !== W || edH !== H; edW = W; edH = H;
    const r = fresh ? (edBoxPh = copy3 ? copy3.getBoundingClientRect() : null) : edBoxPh;
    if (fresh) readSafe();
    if (phone()) { x0 = Math.max(16, sa.l + 8); x1 = W - Math.max(16, sa.r + 8); y0 = Math.max(H * 0.42, r ? r.bottom + 40 : 0); y1 = H - 96; }
    else {
        const zb = tl ? tl.getBoundingClientRect().bottom : 0, barH = edBarL.offsetHeight + 8;
        x0 = Math.max(32, W * 0.045, sa.l + 8); x1 = (r && r.width ? r.left : W * 0.55) - 56; y0 = Math.max(H * 0.17, zb + barH + 8); y1 = H * 0.8;
        if (H > W) { const pb = palaceBox(); if (pb) { y0 = Math.max(y0, pb[0] - 16); y1 = Math.min(y1, pb[1]); } }
    }
    if (x1 - x0 < 160 || y1 - y0 < 120) { ed.style.visibility = 'hidden'; return; }
    Object.assign(edBox.style, { left: x0 + 'px', top: y0 + 'px', width: (x1 - x0) + 'px', height: (y1 - y0) + 'px' });
    const n = full && !phone() ? 3 : 2, bw = (x1 - x0) / n, ek = sstep(0.1, 1, e);   // phones and the reduced tier: LIGHTING ONLY | LIT
    if (n !== edN) { edN = n; objShown = -1; }                                 // G12 (A5-05): the objective names only the bands on screen (hud rewrites it next frame)
    const cuts = n === 3 ? [x0 + bw * ek, x0 + 2 * bw * ek] : [x0 + bw * ek];
    edCut.forEach((c, i) => { const on = i < cuts.length; c.style.display = on ? 'block' : 'none'; if (on) Object.assign(c.style, { left: cuts[i] + 'px', top: y0 + 'px', height: (y1 - y0) + 'px' }); });
    const mids = n === 3 ? [(x0 + cuts[0]) / 2, (cuts[0] + cuts[1]) / 2, (cuts[1] + x1) / 2] : [-1, (x0 + cuts[0]) / 2, (cuts[0] + x1) / 2];
    const widths = n === 3 ? [cuts[0] - x0, cuts[1] - cuts[0], x1 - cuts[1]] : [0, cuts[0] - x0, x1 - cuts[0]];
    edLbl.forEach((l, i) => { const on = mids[i] > 0 && widths[i] > 110;      // a label is centred in its band but never leaves the frame (J3: LIGHTING ONLY started 12 px left of it)
        l.style.display = on ? 'block' : 'none';
        if (on) { const w = edLw[i] || 150, c = Math.min(Math.max(mids[i], x0 + w / 2), x1 - w / 2); Object.assign(l.style, { left: c + 'px', top: (y1 - 34) + 'px' }); } });
    edBands = { x0, y0, y1, n, cuts };
}
let edBands = null;
function editorPass() {
    const B = edBands; edBands = null; if (!B) return;
    const { x0, y0, y1, n, cuts, wireOnly } = B;
    const now = performance.now();
    if (now - classifiedAt > 2000) classify(now);
    const L = W$.lights, save = { kc: L.key.color.clone(), ki: L.key.intensity, hc: L.hemi.color.clone(), hg: L.hemi.groundColor.clone(), hi: L.hemi.intensity, ri: L.rim.intensity, gi: L.gate.intensity };
    const vis = hide.filter(o => o.visible); vis.forEach(o => o.visible = false);
    const tint = noTint.map(o => { const c = o.instanceColor; o.instanceColor = null; return [o, c]; });
    const clear = renderer.getClearColor(new THREE.Color()), clearA = renderer.getClearAlpha();
    renderer.setScissorTest(true);
    if (n === 3 || wireOnly) band(x0, cuts[0], y0, y1, 'wire');
    L.key.color.set(0xffffff); L.key.intensity = W$.fr ? 1.15 : 1.7; L.hemi.color.set(0xd6dde8); L.hemi.groundColor.set(0x5f5a52); L.hemi.intensity = W$.fr ? 0.5 : 0.62; L.rim.intensity = 0.2; L.gate.intensity = 0;
    if (!wireOnly) band(n === 3 ? cuts[0] : x0, n === 3 ? cuts[1] : cuts[0], y0, y1, 'clay');
    renderer.setScissorTest(false);
    scene.overrideMaterial = null;
    renderer.setClearColor(clear, clearA);
    Object.assign(L.key, { intensity: save.ki }); L.key.color.copy(save.kc); L.hemi.color.copy(save.hc); L.hemi.groundColor.copy(save.hg);
    L.hemi.intensity = save.hi; L.rim.intensity = save.ri; L.gate.intensity = save.gi;
    tint.forEach(([o, c]) => o.instanceColor = c); vis.forEach(o => o.visible = true);
}

const V3 = THREE.Vector3, LIN = h => new THREE.Color(h).convertSRGBToLinear();
const CAM0 = { p: new V3(-4, 5.5, 84), t: new V3(1, -2.5, 0) };            // = CAM[0] in the world script
function perchGeo() {                                                         // grass top, soil lip, rock underside to a tip
    const g = new THREE.IcosahedronGeometry(1, 4), P = g.attributes.position, col = [], c = new THREE.Color();
    const grassA = LIN('#74AA4E'), grassB = LIN('#4E8A3E'), soil = LIN('#5E4130'), rocks = ['#B39477', '#94755A', '#A06E58'].map(LIN);
    const n = (x, y, z) => 0.5 * Math.sin(x * 3.1 + 1.7) * Math.sin(z * 2.7 + 0.3) + 0.3 * Math.sin(x * 7.3 + y * 5.1 + z * 2.2) + 0.2 * Math.sin(z * 9.7 - x * 4.4);
    for (let i = 0; i < P.count; i++) {
        let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
        const k = n(x, y, z), r = 1 + 0.12 * k;
        if (y > 0.12) { y = 0.12 + 0.025 * k; x *= r * 1.08; z *= r * 1.08; c.copy(grassA).lerp(grassB, 0.5 + 0.5 * Math.sin(x * 5 + z * 4)); }
        else if (y > -0.08) { x *= r * 1.04; z *= r * 1.04; c.copy(soil); }
        else { const d = -y; x *= r * (1 - 0.55 * d * d); z *= r * (1 - 0.55 * d * d); y = -0.08 - d * (1.7 + 0.35 * k);
            c.copy(rocks[Math.abs(Math.floor(k * 7 + y * 3)) % 3]).multiplyScalar(0.62 + 0.38 * (1 - d)); }
        P.setXYZ(i, x, y, z); col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    return g;
}
const hero = new THREE.Group(); hero.name = 'g3_title'; scene.add(hero);
const PERCH_S = 0.4, perchTop = (x, z) => 0.22 * Math.sin(x * 0.55 + 1.2) * Math.cos(z * 0.5 + 0.4) - 0.0012 * (x * x + z * z);
const perch = W$.makeIsland ? new THREE.Mesh(W$.makeIsland({ seed: 63.3, a: 3.7, b: 3.1, depth: 6.2, rings: 10, segs: 56, levels: 12, ribs: 6, tipX: 0.6, tipZ: -0.3, top: perchTop }).geo, W$.islandMat)
    : new THREE.Mesh(perchGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
const PERCH_AT = [1.9, 0.5];
if (W$.makeIsland) {   // the foreground framing element reads darker than the midground (game_look.md rule 7)
    const c = perch.geometry.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * 0.3, c.getY(i) * 0.33, c.getZ(i) * 0.32);
    perch.scale.setScalar(PERCH_S); perch.position.set(-PERCH_AT[0] * PERCH_S, -perchTop(...PERCH_AT) * PERCH_S, -PERCH_AT[1] * PERCH_S); }
perch.castShadow = perch.receiveShadow = true; hero.add(perch);
const lantern = new THREE.Group(); lantern.position.set(-0.17, 0, 0.1); hero.add(lantern);
const postMat = new THREE.MeshStandardMaterial({ color: LIN('#2B2723'), roughness: 0.6, metalness: 0.4 });
const post = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.016, 0.5, 6).translate(0, 0.25, 0), postMat);
const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.011, 0.011).translate(0.04, 0.485, 0), postMat);
const bulbMat = new THREE.MeshBasicMaterial({ color: LIN('#FFC27A') });
const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.06, 0.046).translate(0.085, 0.445, 0), bulbMat);
const cap = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.032, 4).rotateY(Math.PI / 4).translate(0.085, 0.49, 0), postMat);
const haloMat = new THREE.SpriteMaterial({ color: 0xffb46e, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    map: (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
        g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
        return new THREE.CanvasTexture(c); })() });
const halo = new THREE.Sprite(haloMat); halo.scale.setScalar(0.26); halo.position.set(0.085, 0.445, 0);
const lamp = new THREE.PointLight(0xffa45c, 0, 1.1, 2);    // a pool around the post, not a floodlight on the whole rock
lamp.position.set(0.085, 0.43, 0.02);
[post, arm, bulb, cap].forEach(m => { m.castShadow = false; lantern.add(m); }); lantern.add(lamp, halo);
let rig = null, rigHead = null, rigHeadQ = null, rigA = 0, heroAt = null;
function placeHero() {    // from the live stage 00 camera (portrait pulls it back and widens it): the player's feet go
    const portrait = innerWidth / innerHeight < 0.9;
    camera.updateMatrixWorld();
    const ray = new V3(portrait ? 0.24 : W$.fr ? 0.72 : 0.58, portrait ? (W$.fr ? -0.59 : -0.74) : (W$.fr ? -0.42 : -0.7), 0.5).unproject(camera).sub(camera.position).normalize();
    hero.position.copy(camera.position).addScaledVector(ray, portrait ? 4.2 : 7.4);
    hero.rotation.y = Math.atan2(0 - hero.position.x, -2 - hero.position.z);  // local +Z toward the palace: the player faces it
    heroAt = portrait;
    if (W$.camRig) { heroBase.copy(W$.camRig.pos); heroPos0.copy(hero.position); }
}
const heroBase = new V3(), heroPos0 = new V3();
function adoptPlayer() {  // clone Player 1 from the city asset once it is in, relit with a plain lit material
    const src = scene.getObjectByName('player'), head = scene.getObjectByName('player_head');
    if (!src) return;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 });
    const take = o => { const c = o.clone(true); c.traverse(m => { if (m.isMesh) { m.material = mat; m.castShadow = m.receiveShadow = false; } }); return c; };
    rig = new THREE.Group(); rig.scale.setScalar(0.26 * 1.08);              // the city's scale, a touch heroic
    const body = take(src); rig.add(body);
    if (head) { rigHead = take(head); rig.add(rigHead); rigHeadQ = rigHead.quaternion.clone(); }
    const box = new THREE.Box3().setFromObject(body);                        // feet onto the rock: undo the city placement
    const off = new V3((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2);
    rig.children.forEach(ch => ch.position.sub(off));
    rig.position.set(0, W$.makeIsland ? 0 : 0.12, 0); rig.rotation.y = Math.PI;   // back to the camera
    hero.add(rig);
}
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _up = new V3(0, 1, 0), _fw = new V3(0, 0, 1);
let lookX = 0, lookY = 0;
addEventListener('pointermove', e => { lookX = e.clientX / innerWidth * 2 - 1; lookY = e.clientY / innerHeight * 2 - 1; }, { passive: true });
function title(dt, time, p) {
    const a = 1 - sstep(0.06, 0.13, p);                                     // leaves with the camera, after the hold
    if ((innerWidth / innerHeight < 0.9) !== heroAt && p <= holds[0][1]) placeHero();
    hero.visible = a > 0.001 && heroAt !== null;
    if (!hero.visible) return;
    if (W$.camRig && p <= holds[0][1]) hero.position.copy(heroPos0).add(W$.camRig.pos).sub(heroBase);
    if (!rig && W$.city && W$.city().state === 'ready') adoptPlayer();
    const lit = W$.G ? Math.min(1, W$.G.uLit.value / 1.55) : 0;               // 0 by day, 1 at night
    haloMat.opacity = lit * 0.8;
    lamp.intensity = lit * 12 * (0.94 + 0.06 * Math.sin(time * 7.3) * Math.sin(time * 3.1));
    bulbMat.color.copy(LIN('#3A332B')).lerp(LIN('#FFC27A'), lit).multiplyScalar(1 + lit * 1.4);
    if (rig) {
        rigA = Math.min(1, rigA + dt * 2.5);
        rig.visible = rigA > 0.01;
        if (rigHead) {                                                       // Player 1 glances where you point
            _q1.setFromAxisAngle(_up, -lookX * 0.5); _q2.setFromAxisAngle(new V3(1, 0, 0), lookY * 0.18);
            rigHead.quaternion.copy(rigHeadQ).premultiply(_q2).premultiply(_q1);
        }
    }
}
const ZNAME = ['THE OVERLOOK', 'THE CITY', 'THE CAMPUS', 'THE STUDIO', 'PRESS START'];
const tl = document.querySelector('.hud.tl'), tr = document.querySelector('.hud.tr'), hudStage = document.getElementById('hud-stage');
const css2 = document.createElement('style');
css2.textContent = `.hud { font-size: 11px; }
.g3-where { display: block; color: var(--muted); letter-spacing: 0.24em; }
.g3-prog { display: flex; gap: 4px; margin-top: 8px; }
.g3-prog u { display: block; width: 22px; height: 3px; background: var(--line); transform-origin: left; }
.g3-prog u.done { background: var(--accent); }
.g3-prog u.now { background: linear-gradient(90deg, var(--accent) var(--k), var(--line) var(--k)); }
.hud.tr .g3-set { display: flex; gap: 8px; justify-content: flex-end; }
.hud.tr button { margin-top: 0; }
body.light .hud { color: #2a3fb8; }`;
document.head.appendChild(css2);
if (tl && hudStage) {
    tl.innerHTML = ''; const where = el('span', 'g3-where', 'iIDEA · INDORE', tl); tl.appendChild(hudStage);
    const prog = el('i', 'g3-prog', '<u></u><u></u><u></u><u></u><u></u>', tl); where.setAttribute('aria-hidden', 'true');
    tl.userData = prog.children;
}
const themeBtn = document.getElementById('theme');
if (tr && themeBtn) {
    [...tr.childNodes].forEach(n => { if (n !== themeBtn) tr.removeChild(n); });
    const set = el('div', 'g3-set', '', tr);
    const q = document.createElement('button'); q.type = 'button';
    const tierNow = W$.tier === 'full' ? 'HIGH' : 'LOW';
    q.textContent = 'GRAPHICS ' + tierNow; q.title = 'Switch graphics quality (reloads)';
    q.addEventListener('click', () => { const u = new URL(location.href); u.searchParams.set('world', W$.tier === 'full' ? 'reduced' : 'full'); location.href = u.toString(); });
    set.appendChild(q); set.appendChild(themeBtn);
}
let zoneShown = -1, dayShown = null;
function hudState(p, stage) {
    if (hudStage && zoneShown !== stage) { zoneShown = stage; hudStage.textContent = `ZONE ${String(stage).padStart(2, '0')} · ${ZNAME[stage]}`; }
    const dayNow = document.body.classList.contains('light'); if (themeBtn && dayShown !== dayNow) { dayShown = dayNow; themeBtn.textContent = dayNow ? 'DAY' : 'NIGHT'; }
    const segs = tl && tl.userData; if (!segs) return;
    for (let i = 0; i < 5; i++) {   // a segment per zone: full once passed, filling while you travel toward it
        const [a] = holds[i], prev = i ? holds[i - 1][1] : 0, k = i === 0 ? 1 : clamp01((p - prev) / Math.max(1e-3, a - prev));
        const c = k >= 1 ? 'done' : k > 0 ? 'now' : ''; if (segs[i].className !== c) segs[i].className = c; if (k > 0 && k < 1) segs[i].style.setProperty('--k', (k * 100).toFixed(0) + '%');
    }
}

if (W$.mainTop && W$.mainEdgeR && W$.G) {
    const T = W$.mainTop, E = W$.mainEdgeR, pos = [], seed = [];
    const sst = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
    const put = (x, z, f = 0) => { pos.push(x, T(x, z) * (1 - sst(0.86, 1, f)) - 0.3 * sst(0.9, 1, f) + 0.05, z); seed.push(Math.random()); };
    for (let x = -8.8; x <= 8.81; x += 0.85) put(x, 10.0);                                  // the plaza's front edge
    for (const sx of [-1, 1]) for (let z = -7.5; z <= 9.61; z += 0.95) put(sx * 9.0, z);      // its two sides
    for (let x = -2.4; x <= 2.41; x += 0.6) { put(x, 4.5); put(x, 8.1); }                   // round the stepwell
    for (let z = 5.0; z <= 7.61; z += 0.65) { put(-2.7, z); put(2.7, z); }
    if (full || W$.ph) for (let a = 0; a < Math.PI * 2; a += 0.075) {                                 // the rim, front half and sides
        if (Math.sin(a) < -0.35) continue; const f = 0.93, r = E(a) * f; put(Math.cos(a) * r, Math.sin(a) * r, f);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uTime: W$.G.uTime, uLit: W$.G.uLit, uPx: W$.G.uPx },
        vertexShader: `attribute float aSeed; uniform float uTime, uLit, uPx; varying float vA;
void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float fl = 0.88 + 0.12 * sin(uTime * (5.0 + aSeed * 4.0) + aSeed * 40.0) * sin(uTime * 1.7 + aSeed * 13.0);
  vA = smoothstep(0.55, 1.2, uLit) * fl;
  gl_PointSize = max(2.0, 0.17 * uPx / -mv.z); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `varying float vA; void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; float r2 = dot(q, q); if (r2 > 1.0 || vA < 0.01) discard;
  float core = smoothstep(0.14, 0.0, r2), halo = exp(-r2 * 4.0) * 0.32 * (1.0 - r2);
  gl_FragColor = vec4(vec3(1.0, 0.64, 0.3) * (core * 1.25 + halo) * vA, 1.0); }` });
    const diyas = new THREE.Points(g, m); diyas.frustumCulled = false; diyas.renderOrder = 8; diyas.name = 'g3_diyas'; scene.add(diyas);
}

let grassSet = null;
function farDetail() {
    if (!grassSet) { grassSet = []; scene.traverse(o => { if (o.isInstancedMesh && o.count >= 1000) grassSet.push(o); }); }
    const far = camera.position.length() > 95;          // the campus sits at the origin; title (84) and finale (81) keep it
    for (const g of grassSet) g.visible = !far;
}

const FOOT = { prop_tree_neem: 1.5, prop_tree_gulmohar: 1.7, prop_tree_ashoka: 0.9, prop_bush_a: 0.85, prop_bush_b: 1.0, prop_shrub_flower: 0.8 };
let contact = null;
function contactShadows() {
    if (contact) return;
    const sets = []; scene.traverse(o => { if (o.isInstancedMesh && FOOT[o.name]) sets.push(o); });
    if (!sets.length) return;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false });
    const n = sets.reduce((a, s) => a + s.count, 0), geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    contact = new THREE.InstancedMesh(geo, mat, n); contact.name = 'g3_contact'; contact.renderOrder = 2; contact.frustumCulled = false;
    const m = new THREE.Matrix4(), pos = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), up = new THREE.Quaternion();
    let k = 0;
    for (const s of sets) for (let i = 0; i < s.count; i++) {
        s.getMatrixAt(i, m); m.decompose(pos, q, sc);
        const r = FOOT[s.name] * 2 * sc.x;                       // prop units are metres: the footprint scales with the tree
        contact.setMatrixAt(k++, new THREE.Matrix4().compose(pos.setY(pos.y + 0.03 * sc.x), up, new THREE.Vector3(r, 1, r)));
    }
    scene.add(contact);
}

W$.after.push((dt, time, p, stage) => { hud(dt, p, stage); pinFrame(dt, p); editor(dt, time, p); title(dt, time, p); hudState(p, stage); farDetail(); contactShadows(); });
if (W$.passes) W$.passes.push(editorPass); else W$.after.push(editorPass);   // older worlds without scene passes: draw after
W$.gameLayer = { presence, classify: () => classify(performance.now()), hidden: () => hide.length, clay };
})();
