(function () {
'use strict';
const W$ = window.__homeWorld;
if (!W$ || !W$.after || !W$.THREE || !W$.camera) return;
const { THREE, scene, camera } = W$;
const V3 = THREE.Vector3;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mod = (a, n) => ((a % n) + n) % n;
const rr = (a, b) => a + Math.random() * (b - a);
const coarse = matchMedia('(pointer: coarse)').matches;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const light = () => document.body.classList.contains('light');
const phone = () => innerWidth < 768;
const holds = W$.holds;
const el = (tag, cls, html, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; (parent || document.body).appendChild(e); return e; };
const sound = (n, o) => { const s = W$.sound; if (s && s.on) { try { s.play(n, o); } catch (e) {} } };
const idle = () => !W$.mode;                                      // no play mode (drive, run, noclip) owns the pointer and the camera
const DBG = { afkMs: 60000, holdApplyMs: 3000, holdFallMs: 650, hour: null, speedLimitMs: 30000 };   // QA can tune these

{ const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'home_v3/eggs.css?v=20261220quiet';
  l.onload = () => document.documentElement.classList.add('eg-ready'); l.onerror = () => console.warn('eggs.css did not load');
  document.head.appendChild(l); }

const ICON = {
    old_school: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
    hello_p1: '<circle cx="12" cy="8" r="3.4"/><path d="M5 20c0-3.8 3.1-6 7-6s7 2.2 7 6"/>',
    light_way: '<path d="M10 3h4M9 5h6l1.4 3v8L15 19H9l-1.4-3V8L9 5zM12 8v8"/>',
    extra_life: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.4A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    chai_break: '<path d="M5 11h11v4a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4v-4zM16 12h2a2 2 0 0 1 0 4h-2M8 3c-1 1.3 1 2.3 0 4M12 3c-1 1.3 1 2.3 0 4"/>',
    rooftop_cat: '<path d="M5 20V8l3.5 3h7L19 8v12H5z"/><path d="M9.5 14.5h.01M14.5 14.5h.01M11 17h2"/>',
    insert_coin: '<circle cx="12" cy="12" r="9"/><path d="M11 8h2v8h-2z"/>',
    traffic_cop: '<rect x="8" y="3" width="8" height="18"/><circle cx="12" cy="7.5" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="12" cy="16.5" r="1.3"/>',
    explorer: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    rainbow: '<path d="M3 18a9 9 0 0 1 18 0M6 18a6 6 0 0 1 12 0M9 18a3 3 0 0 1 6 0"/>',
    dev_mode: '<rect x="3" y="5" width="18" height="14"/><path d="M7 10l3 2-3 2M12 15h5"/>',
    ortho: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zM4 7.5l8 4.5 8-4.5M12 12v9"/>',
    press_start: '<circle cx="12" cy="12" r="9"/><path d="M10 8l6 4-6 4z"/>',
    night_owl: '<path d="M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z"/>',
    afk: '<path d="M5 6h6l-6 6h6M13 13h5l-5 5h5"/>',
    speedrunner: '<circle cx="12" cy="13.5" r="7"/><path d="M12 13.5V9.5M10 3h4M18 6l1.5-1.5"/>',
    hawk_eye: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/>',
    boss_fight: '<path d="M4 17L3 8l5 4 4-7 4 7 5-4-1 9H4zM5 20h14"/>',
    long_haul: '<path d="M8 21L11 3M16 21L13 3M12 4v3M12 10v4M12 17v4"/>',
    marathon: '<path d="M6 21V4M6 5h11l-2 3.5 2 3.5H6"/>',
    not_a_scratch: '<path d="M12 3l7.5 3v5.5c0 4.6-3.2 7.6-7.5 9.5-4.3-1.9-7.5-4.9-7.5-9.5V6L12 3z"/><path d="M8.6 12.2l2.4 2.4 4.6-5"/>',
    every_way_out: '<path d="M14 3h6v18h-6M3 12h11M10 8l4 4-4 4"/>',
    campus_bound: '<path d="M3 20h18M5 20v-9h14v9M12 4a4 4 0 0 1 4 4H8a4 4 0 0 1 4-4zM9 20v-5h6v5"/>',
    fast_lane: '<path d="M13 2L5 14h6l-1 8 8-12h-6z"/>',
    lock: '<path d="M7 11V8a5 5 0 0 1 10 0v3"/><rect x="5" y="11" width="14" height="10"/>',
    trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5a3.5 3.5 0 0 1-3.5 3.5M12 14v4M8 21h8M10 18h4"/>',
    close: '<path d="M5 5l14 14M19 5L5 19"/>',
    up: '<path d="M6 15l6-6 6 6"/>', down: '<path d="M6 9l6 6 6-6"/>', left: '<path d="M15 6l-6 6 6 6"/>', right: '<path d="M9 6l6 6-6 6"/>'
};
const svg = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true" focusable="false">${ICON[n] || ''}</svg>`;

const TABLE = [
    ['old_school', 'Old School', 'Some codes are older than the web. Try one on the title screen.', 'Typed a cheat code from the arcade days.'],
    ['hello_p1', 'Hello, Player 1', 'Say hello to the person on the overlook.', 'Got a wave from Player 1.'],
    ['light_way', 'Light the Way', 'The lamp on the overlook wants to go somewhere.', 'Sent the overlook lantern up with the others.'],
    ['extra_life', 'Extra Life', 'A billboard in the city has a spare.', 'Banked a 1UP for your next run.'],
    ['chai_break', 'Chai Break', 'Every street has a chai sign. Give one a tap.', 'Put the kettle on.'],
    ['rooftop_cat', 'Rooftop Cat', 'Someone naps on an air conditioner above the street.', 'Woke the cat on the rooftop.'],
    ['insert_coin', 'Insert Coin', 'An arcade sign in the city is asking for a coin.', 'Dropped a coin in the arcade.'],
    ['traffic_cop', 'Traffic Cop', 'Take charge of the signal at the junction.', 'Stopped the street, then let it go.'],
    ['explorer', 'Explorer', 'Tap each of the four programme islands three times.', 'Visited all four programme islands.'],
    ['rainbow', 'Rainbow', 'Press and hold the waterfall in daylight.', 'Found the rainbow in the spray.'],
    ['dev_mode', 'Dev Mode', 'Press the key under Esc.', 'Opened the developer console.'],
    ['ortho', 'Ortho', 'The viewport label in the studio does more than label.', 'Switched the studio viewport to a flat view.'],
    ['press_start', 'Press Start', 'Hold APPLY NOW and keep holding.', 'Held APPLY NOW until the gate swung wide.'],
    ['night_owl', 'Night Owl', 'Still here after ten at night?', 'Visited after ten at night.'],
    ['afk', 'AFK', 'Leave the page alone for a minute.', 'Stepped away for a full minute.'],
    ['speedrunner', 'Speedrunner', 'Scroll the whole journey, end to end, three times, quickly.', 'Raced the journey end to end three times.'],
    ['hawk_eye', 'Hawk Eye', 'Bring down 100 birds.', 'Brought down 100 birds.'],
    ['boss_fight', 'Boss Fight', 'Every 15th bird brings a boss.', 'Took down the boss.'],
    ['long_haul', 'Long Haul', 'Drive 1 km in a single run.', 'Drove 1 km in a single run.'],
    ['marathon', 'Marathon', 'Drive 5 km in a single run.', 'Drove 5 km in a single run.'],
    ['not_a_scratch', 'Not a Scratch', 'Finish a period without a dent.', 'Finished a period without a dent.'],
    ['every_way_out', 'Every Way Out', 'See all five ways a run can end.', 'Saw all five ways a run can end.'],
    ['campus_bound', 'Campus Bound', 'Drive all the way to the campus.', 'Drove all the way to the campus.'],
    ['fast_lane', 'Fast Lane', 'Reach the campus with half the bell left.', 'Reached the campus with half the bell left.']
].map(([id, name, hint, done]) => ({ id, name, hint, done }));
const BY_ID = {}; TABLE.forEach(a => BY_ID[a.id] = a);
const LIVERIES = [
    { id: 'classic', name: 'Classic', by: null, body: '#2E9E4F', roof: '#F2C230', trim: '#1B1B1F' },
    { id: 'campus', name: 'Campus', by: 'campus_bound', body: '#F4F1E8', roofDay: '#4361EE', roofNight: '#00FFCC', trim: '#1B1B1F' },
    { id: 'night_neon', name: 'Night Neon', by: 'night_owl', body: '#0B0B14', roof: '#00FFCC', trim: '#FF00FF' },
    { id: 'retro', name: 'Retro', by: 'old_school', body: '#D3392B', roof: '#F2E6CF', trim: '#1B1B1F' },
    { id: 'gold', name: 'Gold', by: 'all', body: '#D4AF37', roof: '#F6E27A', trim: '#FFFFFF' }
];

const SK = 'iidea_eggs_v1';
let S = { u: {}, livery: 'classic', oneUp: 0, birds: 0, kinds: [] };
try { const o = JSON.parse(localStorage.getItem(SK)); if (o && typeof o === 'object') S = Object.assign(S, o); } catch (e) {}
if (!S.u || typeof S.u !== 'object') S.u = {};
if (!Array.isArray(S.kinds)) S.kinds = []; delete S.enders;          // (v4 kept the twelve ender ids here; v5 keeps the five kinds of ending)
const save = () => { try { localStorage.setItem(SK, JSON.stringify(S)); } catch (e) {} };

const trophyBtns = [];
const hudSet = document.querySelector('.hud.tr .g3-set') || document.querySelector('.hud.tr');
function mkTrophy(parent, cls, before) {
    const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.setAttribute('aria-haspopup', 'dialog');
    b.innerHTML = svg('trophy') + '<span class="eg-count">0/24</span>'; b.addEventListener('click', () => openPanel());
    if (before) parent.insertBefore(b, before); else parent.appendChild(b); trophyBtns.push(b); return b;
}
if (hudSet) mkTrophy(hudSet, 'eg-btn eg-trophy', hudSet.firstChild);
const dock = el('div', 'eg-dock eg-ui'); mkTrophy(dock, 'eg-trophy');
const toastEl = el('div', 'eg-toast eg-ui', '<div class="eg-ic"></div><div><span class="eg-h"></span><b></b><em></em></div>'); toastEl.setAttribute('aria-hidden', 'true');
const liveEl = el('div', 'eg-live'); liveEl.setAttribute('aria-live', 'polite'); liveEl.setAttribute('role', 'status');
const layer = el('div', 'eg-layer'); layer.setAttribute('aria-hidden', 'true');
const holdBar = el('div', 'eg-holdbar'); holdBar.setAttribute('aria-hidden', 'true');

const sndWraps = [];
function mkSoundUI(parent, before, panelStyle) {
    if (!W$.sound || !W$.sound.supported) return null;
    const w = document.createElement('div'); w.className = 'eg-snd eg-snd-ui';
    w.innerHTML = `<label class="eg-vol"><input type="range" min="0" max="100" step="1" aria-label="Volume"></label><button type="button" class="eg-btn eg-sndbtn" aria-pressed="false"><span>SOUND OFF</span></button>`;   // the slider sits to the left, so the toggle never moves when it appears
    const btn = w.querySelector('button'), vol = w.querySelector('input'); vol.value = Math.round(W$.sound.volume * 100);
    btn.addEventListener('click', () => { W$.sound.toggle(); syncSound(); });
    vol.addEventListener('input', () => { W$.sound.volume = vol.value / 100; });
    if (before) parent.insertBefore(w, before); else parent.appendChild(w);
    sndWraps.push({ w, btn, vol, panelStyle }); return w;
}
function syncSound() {
    const on = !!(W$.sound && W$.sound.on);
    for (const s of sndWraps) { s.w.classList.toggle('on', on); s.btn.setAttribute('aria-pressed', on ? 'true' : 'false'); s.btn.firstChild.textContent = on ? 'SOUND ON' : 'SOUND OFF'; s.vol.value = Math.round(W$.sound.volume * 100); }
}
if (hudSet) mkSoundUI(hudSet, hudSet.children[1] || null, false);
window.addEventListener('iidea:sound', syncSound);

const listeners = [];
const has = id => id === 'extra_life_banked' ? (S.oneUp || 0) > 0 : !!S.u[id];       // 'extra_life_banked' is the bank the runner asks about at the start of a run (taken when its 'start' event fires)
const count = () => TABLE.reduce((n, a) => n + (S.u[a.id] ? 1 : 0), 0);
function updateCount() { const t = count() + '/' + TABLE.length; trophyBtns.forEach(b => { b.querySelector('.eg-count').textContent = t; b.setAttribute('aria-label', `Achievements, ${count()} of ${TABLE.length} unlocked`); }); }
const toastQ = []; let toastBusy = false, toastTimer = 0, toastOff = 0, toastHeld = false, panelHold = false, toastCur = null, toastPump = 0, afterRun = false, footSeen = false, stillAt = 0, last = null;
const sideways = matchMedia('(orientation: landscape) and (max-height: 500px)');
const fullStop = () => document.documentElement.classList.contains('five') && (W$.stage === 3 || (W$.stage === 4 && sideways.matches));   // a phone's stop 03, and stop 04 held sideways: the palace reaches the slot
const slotFree = () => { for (const e of document.querySelectorAll('.eg-snd-ask, #fr-note')) if (e.getClientRects().length && (e.classList.contains('on') || +getComputedStyle(e).opacity > 0.01)) return false; return true; };
function pump() {
    const now = performance.now(), s = { y: scrollY, p: +W$.p || 0 };
    if (!last || Math.abs(s.y - last.y) > 1 || Math.abs(s.p - last.p) > 0.0004) stillAt = now;
    last = s;
    if (!toastQ.length) { afterRun = false; clearInterval(toastPump); toastPump = 0; return; }
    if (toastBusy || toastHeld || panelHold || footSeen || !slotFree()) return;
    if (fullStop() && !document.body.classList.contains('runner')) return;   // the palace fills the slot's corner there: the toast waits for the next stop
    if (afterRun) { const b = document.body.classList, R = W$.runner, inGame = W$.mode || b.contains('runner') || b.contains('drive') || (R && R.state && R.state() !== 'idle');
        if (inGame) { stillAt = now; return; } if (now - stillAt < 1500) return; afterRun = false; }   // the count starts once the game has fully let go: 1.5 s, so a 150 ms tick never lands it under 1.2
    showToast(toastQ.shift());
}
const pumpSoon = () => { pump(); if (!toastPump && toastQ.length) toastPump = setInterval(pump, 150); };
function cutToast() { clearTimeout(toastTimer); clearTimeout(toastOff); toastEl.classList.remove('on'); toastOff = setTimeout(() => { toastBusy = false; pumpSoon(); }, 520); }
W$.after.push(() => { if (toastBusy && toastEl.classList.contains('on') && fullStop() && !document.body.classList.contains('runner')) cutToast(); });
{ const foot = () => document.querySelector('my-footer');     // the site's footer arrives with site_chrome.js, maybe after this file
  const watch = f => new IntersectionObserver(es => { footSeen = es.some(x => x.isIntersecting); if (footSeen && toastBusy) cutToast(); else if (!footSeen) pumpSoon(); }, { rootMargin: '0px 0px -2px 0px' }).observe(f);   // touching the bottom edge is not in view: on a phone stop 04 ends exactly where the footer starts
  if (foot()) watch(foot()); else { const mo = new MutationObserver(() => { if (foot()) { mo.disconnect(); watch(foot()); } }); mo.observe(document.body, { childList: true, subtree: true }); setTimeout(() => mo.disconnect(), 20000); } }
function showToast(t) {
    toastBusy = true; toastCur = t; clearTimeout(toastOff);
    toastEl.querySelector('.eg-ic').innerHTML = t.icon ? svg(t.icon) : '';
    toastEl.querySelector('.eg-h').textContent = t.head; toastEl.querySelector('b').textContent = t.name; toastEl.querySelector('em').textContent = t.extra || '';
    liveEl.textContent = ''; setTimeout(() => { liveEl.textContent = `${t.head}. ${t.name}.${t.extra ? ' ' + t.extra + '.' : ''}`; }, 30);
    toastEl.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(cutToast, t.ms || 3600);
}
function toast(head, name, extra, icon, ms) { toastQ.push({ head, name, extra, icon, ms }); pumpSoon(); }
function holdToasts(on, cut) { const was = toastHeld; toastHeld = !!on; if (cut && toastBusy) { clearTimeout(toastTimer); clearTimeout(toastOff); toastEl.classList.remove('on'); toastBusy = false; } if (was && !toastHeld && toastQ.length) afterRun = true; pumpSoon(); }      // the driving game: nothing lands while you drive, on the card or on the results, nor on the way out
function oneToast(ms) { if (toastBusy || panelHold || !toastQ.length) return toastBusy; const t = toastQ.shift(); if (ms) t.ms = ms; showToast(t); return true; }      // its stop: one trophy now, the rest at the next stop
function liveryUnlocked(id) { const L = LIVERIES.find(l => l.id === id); if (!L) return false; if (!L.by) return true; if (L.by === 'all') return count() >= TABLE.length; return has(L.by); }
function unlock(id, opts) {
    const a = BY_ID[id]; if (!a || S.u[id]) return false;
    S.u[id] = Date.now(); save(); updateCount(); renderPanel();
    const before = LIVERIES.filter(l => l.by === id || (l.by === 'all' && count() >= TABLE.length)).map(l => l.name);
    const extra = before.length ? `${before[0]} livery unlocked` : '';
    toast((opts && opts.head) || 'ACHIEVEMENT UNLOCKED', a.name, extra, id);
    sound('chime');
    for (const f of listeners.slice()) { try { f(id, a); } catch (e) {} }
    try { window.dispatchEvent(new CustomEvent('iidea:achievement', { detail: { id, name: a.name, count: count(), total: TABLE.length } })); } catch (e) {}
    if (count() >= TABLE.length) toast('EVERY ACHIEVEMENT', 'All 24 unlocked', 'Gold livery unlocked', 'trophy', 4200);
    return true;
}
function setLivery(id) { if (!liveryUnlocked(id)) return false; S.livery = id; save(); renderPanel(); try { window.dispatchEvent(new CustomEvent('iidea:livery', { detail: { id } })); } catch (e) {} return true; }
const livery = () => { const id = liveryUnlocked(S.livery) ? S.livery : 'classic'; return id; };
function paint(id) { const L = LIVERIES.find(l => l.id === (id || livery())) || LIVERIES[0]; return { id: L.id, body: L.body, roof: L.roof || (light() ? L.roofDay : L.roofNight), trim: L.trim }; }
function bankOneUp() { if (S.oneUp >= 1) return false; S.oneUp = 1; save(); return true; }
function useOneUp() { if (S.oneUp < 1) return false; S.oneUp = 0; save(); return true; }

let panel = null, panelFocus = null, resetArm = 0;
function buildPanel() {
    const back = el('div', 'eg-back eg-ui'); back.setAttribute('aria-hidden', 'true');
    back.innerHTML = `<div class="eg-panel" role="dialog" aria-modal="true" aria-labelledby="eg-ttl"><div class="eg-ph"><div class="eg-ttl" id="eg-ttl">ACHIEVEMENTS</div><div class="eg-cnt"></div>
        <button type="button" class="eg-x" aria-label="Close">${svg('close')}</button></div><div class="eg-bar"><i></i></div><div class="eg-body"><div class="eg-grid"></div>
        <div class="eg-lv"><div class="eg-sub">LIVERIES FOR YOUR AUTO</div><div class="eg-chips"></div></div></div>
        <div class="eg-pf"><span class="eg-note">KEPT ON THIS DEVICE</span><button type="button" class="eg-btn eg-reset">RESET</button></div></div>`;
    back.addEventListener('pointerdown', e => e.stopPropagation()); back.addEventListener('pointerup', e => e.stopPropagation());
    back.addEventListener('click', e => { if (e.target === back) closePanel(); });
    let ty = 0;
    const listMoves = (e, dy) => { const b = e.target.closest && e.target.closest('.eg-body'); if (!b || b.scrollHeight <= b.clientHeight + 1) return false; return dy < 0 ? b.scrollTop > 0 : b.scrollTop + b.clientHeight < b.scrollHeight - 1; };
    back.addEventListener('wheel', e => { if (e.cancelable && !listMoves(e, e.deltaY)) e.preventDefault(); }, { passive: false });
    back.addEventListener('touchstart', e => { if (e.touches[0]) ty = e.touches[0].clientY; }, { passive: true });
    back.addEventListener('touchmove', e => { const t = e.touches[0]; if (!t) return; const dy = ty - t.clientY; ty = t.clientY;
        if (e.target.closest && e.target.closest('input[type="range"]')) return; if (e.cancelable && !listMoves(e, dy)) e.preventDefault(); }, { passive: false });
    back.querySelector('.eg-x').addEventListener('click', closePanel);
    back.querySelector('.eg-reset').addEventListener('click', e => {
        const b = e.currentTarget; if (performance.now() - resetArm < 3500) { resetAll(); resetArm = 0; b.textContent = 'RESET'; }
        else { resetArm = performance.now(); b.textContent = 'TAP AGAIN TO CONFIRM'; setTimeout(() => { if (performance.now() - resetArm >= 3400) { resetArm = 0; b.textContent = 'RESET'; } }, 3600); }
    });
    back.addEventListener('keydown', e => {
        if (e.key !== 'Tab') return; const f = [...back.querySelectorAll('button:not(:disabled), input')].filter(x => x.offsetParent !== null); if (!f.length) return;
        const i = f.indexOf(document.activeElement); if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    });
    const pf = back.querySelector('.eg-pf'); const s = mkSoundUI(pf, pf.querySelector('.eg-reset'), true); if (s) s.classList.add('eg-panel-snd');
    panel = back; renderPanel(); syncSound();
}
function renderPanel() {
    if (!panel) return;
    const n = count(); panel.querySelector('.eg-cnt').textContent = `${n} OF ${TABLE.length}`; panel.querySelector('.eg-bar i').style.transform = `scaleX(${(n / TABLE.length).toFixed(3)})`;
    panel.querySelector('.eg-grid').innerHTML = TABLE.map((a, i) => { const got = !!S.u[a.id];
        return `<div class="eg-slot${got ? ' got' : ''}">${svg(got ? a.id : 'lock')}<div><b>${got ? a.name : 'LOCKED'}</b><span class="d">${got ? a.done : a.hint}</span></div><span class="n">${String(i + 1).padStart(2, '0')}</span></div>`; }).join('');
    const cur = livery();
    panel.querySelector('.eg-chips').innerHTML = LIVERIES.map(l => { const ok = liveryUnlocked(l.id), by = l.by === 'all' ? 'Unlocked by all 24' : l.by ? 'Unlocked by ' + BY_ID[l.by].name : 'Always yours', p = paint(l.id);
        return `<button type="button" class="eg-chip" data-l="${l.id}" aria-pressed="${l.id === cur}" ${ok ? '' : 'disabled'} title="${by}"><i style="background:${ok ? p.body : 'transparent'}"></i>${l.name.toUpperCase()}${ok ? '' : `<small>${by}</small>`}</button>`; }).join('');
    panel.querySelectorAll('.eg-chip').forEach(b => b.addEventListener('click', () => setLivery(b.dataset.l)));
}
function openPanel(from) {
    if (!panel) buildPanel(); renderPanel(); syncSound();
    panelFocus = from && from.focus ? from : document.activeElement; panel.classList.add('on'); panel.setAttribute('aria-hidden', 'false');
    panelHold = true; if (toastBusy && toastEl.classList.contains('on') && toastCur) { toastQ.unshift(toastCur); clearTimeout(toastTimer); clearTimeout(toastOff); toastEl.classList.remove('on'); toastBusy = false; }   // a toast that was up waits for the close, in full
    setTimeout(() => { const x = panel.querySelector('.eg-x'); if (x) x.focus({ preventScroll: true }); }, 30);
}
function closePanel() { if (!panel || !panel.classList.contains('on')) return; panel.classList.remove('on'); panel.setAttribute('aria-hidden', 'true');
    let f = panelFocus; const gone = n => !n || !n.focus || !n.isConnected || !n.getClientRects().length || !!(n.closest && n.closest('.fr-sheet:not(.on)'));
    if (gone(f)) f = [document.getElementById('fr-menu')].concat(trophyBtns).find(n => !gone(n));
    if (f) try { f.focus({ preventScroll: true }); } catch (e) {}
    panelHold = false; pumpSoon(); }
const panelOpen = () => !!(panel && panel.classList.contains('on'));
function resetAll() { S = { u: {}, livery: 'classic', oneUp: 0, birds: 0, kinds: [] }; save(); updateCount(); renderPanel(); toastQ.length = 0; toastBusy = false; clearTimeout(toastTimer); toastEl.classList.remove('on'); }

const pops = [];
const _p = new V3();
function project(v, o) { _p.copy(v).project(camera); const vw = W$.view(); o.ok = _p.z < 1 && _p.z > -1 && Math.abs(_p.x) < 1.05 && Math.abs(_p.y) < 1.05; o.x = (_p.x * 0.5 + 0.5) * vw.W; o.y = (-_p.y * 0.5 + 0.5) * vw.H; o.z = _p.z; return o; }
function popAt(world, text, life) {
    const e = el('div', 'eg-pop', '<span></span>', layer); e.firstChild.textContent = text; const p = { e, world: world.clone(), age: 0, life: life || 2.1, pos: { ok: false, x: 0, y: 0 } };
    p.w = e.firstChild.offsetWidth; pops.push(p); updatePop(p); setTimeout(() => { e.remove(); const i = pops.indexOf(p); if (i >= 0) pops.splice(i, 1); }, (p.life + 0.4) * 1000); return p;
}
const keepIn = (x, w) => { const vw = Math.min(W$.view().W, innerWidth), h = w / 2 + 8; return h * 2 >= vw ? vw / 2 : clamp(x, h, vw - h); };
function popScreen(x, y, text) { const e = el('div', 'eg-pop', '<span></span>', layer); e.firstChild.textContent = text; x = keepIn(x, e.firstChild.offsetWidth); e.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`; setTimeout(() => e.remove(), 2400); }
function updatePop(p) { project(p.world, p.pos); p.e.style.visibility = p.pos.ok ? 'visible' : 'hidden'; if (p.pos.ok) p.e.style.transform = `translate3d(${keepIn(p.pos.x, p.w || 0).toFixed(1)}px, ${p.pos.y.toFixed(1)}px, 0)`; }

function pxPerUnit(world) { const d = camera.position.distanceTo(world); return W$.view().H / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.max(0.01, d)); }
function segHit(a, b, x, y, rpx) {                                 // the tap against the segment ab on screen
    const A = project(a, {}), B = project(b, {}); if (A.z > 1 || B.z > 1) return false;
    const dx = B.x - A.x, dy = B.y - A.y, l2 = dx * dx + dy * dy, t = l2 ? clamp(((x - A.x) * dx + (y - A.y) * dy) / l2, 0, 1) : 0;
    const d = Math.hypot(A.x + dx * t - x, A.y + dy * t - y); return d <= rpx ? d / rpx : false;
}
function circleHit(w, rWorld, minPx, x, y) { const s = project(w, {}); if (s.z > 1) return false; const r = Math.max(minPx, rWorld * pxPerUnit(w)), d = Math.hypot(s.x - x, s.y - y); return d <= r ? d / r : false; }
const _q = [new V3(), new V3(), new V3(), new V3()];
function boxOf(cornersWorld, pad) {                                // screen box of a board, grown to a 44 px minimum so a small sign is a fair target
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const o = {};
    for (const c of cornersWorld) { project(c, o); if (o.z > 1) return null; x0 = Math.min(x0, o.x); y0 = Math.min(y0, o.y); x1 = Math.max(x1, o.x); y1 = Math.max(y1, o.y); }
    const px = Math.max(pad, (44 - (x1 - x0)) / 2), py = Math.max(pad, (44 - (y1 - y0)) / 2);
    return { x0: x0 - px, y0: y0 - py, x1: x1 + px, y1: y1 + py, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
}
function worldQuad(root, local) { return local.map((c, i) => root.localToWorld(_q[i].set(c[0], c[1], c[2])).clone()); }
function quadHit(root, local, x, y, pad) {
    const b = boxOf(worldQuad(root, local), pad); if (!b || x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) return false;
    return Math.max(Math.abs(x - b.cx) / (b.w / 2 + 1), Math.abs(y - b.cy) / (b.h / 2 + 1));
}
function quadCenter(root, local) {                                  // where to click: the board's centre, or the nearest spot of it that no panel or button covers
    const b = boxOf(worldQuad(root, local), 0); if (!b) return null; const vw = W$.view();
    const free = (x, y) => x > 4 && y > 4 && x < vw.W - 4 && y < vw.H - 4 && !isUI(document.elementFromPoint(x, y));
    if (free(b.cx, b.cy)) return [b.cx, b.cy];
    let best = null, bd = 1e9; for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) { const x = b.x0 + 12 + (b.x1 - b.x0 - 24) * i / 6, y = b.y0 + 12 + (b.y1 - b.y0 - 24) * j / 6, d = Math.hypot(x - b.cx, y - b.cy); if (d < bd && free(x, y)) { bd = d; best = [x, y]; } }
    return best;
}
const centreOf = local => new V3(local.reduce((s, c) => s + c[0], 0) / 4, local.reduce((s, c) => s + c[1], 0) / 4, local.reduce((s, c) => s + c[2], 0) / 4);
const inWin = (i, pre, post) => W$.p >= holds[i][0] - pre && W$.p <= holds[i][1] + post;

let city = null, cityTried = false;
function buildCity() {
    const info = W$.cityInfo && W$.cityInfo(); if (!info || !info.lay || city || cityTried) return !!city; cityTried = true;
    const lay = info.lay, S_ = lay.signs, Lt = lay.lights; city = { info, bills: [], arcade: [], chai: [], signals: [], murals: [] };
    const bills = S_.filter(s => s.kind === 'bill'), billL = Lt.filter(l => l.kind === 'bill');
    bills.forEach((s, i) => { const l = billL[i]; if (!l) return; const cx = l.p[0] + 0.9, cy = l.p[1] - 2.4, cz = l.p[2], w = s.w, h = s.h;     // the board faces west, toward the street's start
        city.bills.push({ text: s.text, quad: [[cx, cy - h / 2, cz - w / 2], [cx, cy - h / 2, cz + w / 2], [cx, cy + h / 2, cz + w / 2], [cx, cy + h / 2, cz - w / 2]] }); });
    const shops = S_.filter(s => s.kind === 'shop'), sl = Lt.filter(l => l.kind === 'sign');
    shops.forEach((s, i) => { const l = sl[i]; if (!l) return; const side = l.p[2] < 0 ? -1 : 1, z = side * (lay.walk - 0.12), x = l.p[0], w = s.w;
        const q = { text: s.text, hi: s.hi, neon: s.neon, gamer: s.gamer, x, side, w, quad: [[x - w / 2, 3.7, z], [x + w / 2, 3.7, z], [x + w / 2, 4.75, z], [x - w / 2, 4.75, z]] };
        if (s.gamer) city.arcade.push(q); if (s.text === 'CHAI CORNER') city.chai.push(Object.assign({ kind: 'shop' }, q)); });
    const blades = S_.filter(s => s.kind === 'blade'), neon = Lt.filter(l => l.kind === 'neon');
    blades.forEach((s, i) => { const l = neon[i]; if (!l || Math.abs(Math.abs(l.p[2]) - 9.6) > 0.5) return; const side = l.p[2] < 0 ? -1 : 1, x = l.p[0], y0 = 4.8, h = s.h, z0 = side * 9.45, z1 = side * 10.35;
        if (s.text === 'चाय' || s.text === 'CAFE') city.chai.push({ kind: 'blade', text: s.text, x, side, quad: [[x, y0, z0], [x, y0, z1], [x, y0 + h, z1], [x, y0 + h, z0]] }); });       // the Hindi chai blades and the big CAFE neon
    for (const [sx, s] of [[lay.cross[0] - 0.8, 1], [lay.cross[1] + 0.8, -1]]) city.signals.push({ x: sx, side: s, z: s * (lay.road + 0.7), face: s > 0 ? -1 : 1 });   // heads face the approaching traffic
    try {
        const BLD = lay.buildings, k = []; for (const [x0, x1, s, H, d] of BLD) {
            const west = BLD.filter(b => b[2] === s && Math.abs(b[1] - x0) < 0.05), hn = west.length ? west[0][3] : 0;
            if (H - hn > 7 && x0 > -40) { const y0 = Math.max(hn + 0.8, 4.2 + 0.6), hh = Math.min(H - y0 - 0.6, 9), ww = Math.min(d - 2, 9); if (hh < 4) continue;
                const zc0 = s * (lay.walk + 1 + (d - 2 - ww) / 2), zl = s < 0 ? zc0 - ww : zc0; k.push({ x: x0 - 0.01, y0, hh, zl, ww, s }); } }
        const nm = S_.filter(s => s.kind === 'mural').length;
        if (k.length === nm && k[2]) { const m = k[2]; city.murals.push({ kind: 'mural', x: m.x, side: m.s, quad: [[m.x, m.y0, m.zl], [m.x, m.y0, m.zl + m.ww], [m.x, m.y0 + m.hh, m.zl + m.ww], [m.x, m.y0 + m.hh, m.zl]],
            cup: [m.x, m.y0 + m.hh * 0.5, m.zl + m.ww * 0.45] }); }
    } catch (e) {}
    return true;
}
const cityOn = () => !!city && inWin(1, 0.03, 0.03) && idle();

const UI_SEL = 'a, button, input, textarea, select, label, .card, .rail, .hud, .eg-ui, .eg-back, .eg-con, .copy, .dr, .dr-end, .g3-pin, my-header, my-footer, #apply-popup';
const isUI = t => !!(t && t.closest && t.closest(UI_SEL));
const TAPS = [], HOLDS_T = [];
let dn = null, swallow = false, adjTap = false, adjClick = 0, holdTimer = 0, holdFired = false, calling = false, hoverDirty = false, lastX = -1, lastY = -1, lastTarget = null;
function pickTap(x, y) {
    let best = null, bs = Infinity;
    for (const t of TAPS) { if (!t.on()) continue; let h; try { h = t.hit(x, y); } catch (e) { h = false; } if (h === false || h == null) continue; const sc = h === true ? 1 : h; if (sc < bs) { bs = sc; best = t; } }
    return best;
}
function handleTap(x, y) { const t = pickTap(x, y); if (!t) return false; try { t.act(x, y); } catch (e) { console.warn('egg', t.id, e); } return true; }
window.addEventListener('pointerdown', e => {
    swallow = false; holdFired = false; clearTimeout(holdTimer); dn = null;
    if (e.button > 0 || e.isPrimary === false) return;
    const ap = e.target.closest && e.target.closest('[data-apply]');
    if (ap && idle()) { startApplyHold(ap, e); return; }
    let tgt = e.target; adjTap = false;
    if (e.pointerType === 'touch' && idle() && isUI(tgt)) { const u = document.elementFromPoint(e.clientX, e.clientY); if (u && !isUI(u) && !tgt.contains(u) && pickTap(e.clientX, e.clientY)) { tgt = u; adjTap = true; } }
    if (!idle() || isUI(tgt)) return;
    dn = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    for (const h of HOLDS_T) if (h.on() && h.hit(e.clientX, e.clientY)) { holdTimer = setTimeout(() => { if (dn && !dn.moved) { holdFired = true; h.fire(dn.x, dn.y); } }, h.ms()); break; }
}, true);
window.addEventListener('pointermove', e => {
    lastX = e.clientX; lastY = e.clientY; lastTarget = e.target; if (e.pointerType === 'mouse') hoverDirty = true;
    if (dn && e.pointerId === dn.id && Math.hypot(e.clientX - dn.x, e.clientY - dn.y) > 10) { dn.moved = true; clearTimeout(holdTimer); }
    if (applyHold && e.pointerId === applyHold.id && (Math.hypot(e.clientX - applyHold.x, e.clientY - applyHold.y) > 16 || (e.pointerType === 'mouse' && !applyHold.el.contains(e.target)))) cancelApplyHold();
}, { capture: true, passive: true });
window.addEventListener('pointerup', e => {
    const d = dn; dn = null; clearTimeout(holdTimer);
    if (applyHold && e.pointerId === applyHold.id) { const fired = applyHold.fired; cancelApplyHold(); if (fired) swallow = true; return; }
    if (!d || e.pointerId !== d.id || d.moved || !idle()) return;
    if (holdFired) { holdFired = false; swallow = true; return; }
    if (handleTap(e.clientX, e.clientY)) { swallow = true; if (adjTap) adjClick = performance.now(); }
    adjTap = false;
}, true);
window.addEventListener('pointercancel', () => { dn = null; clearTimeout(holdTimer); cancelApplyHold(); }, true);
document.addEventListener('click', e => { if (adjClick) { const fresh = performance.now() - adjClick < 800; adjClick = 0; if (fresh) { e.preventDefault(); e.stopPropagation(); return; } }
    if (applySwallowClick) { const a = e.target.closest && e.target.closest('[data-apply]'); if (a) { e.preventDefault(); e.stopPropagation(); } applySwallowClick = false; } }, true);
{   // the world's own tap: an egg that took the tap keeps the world from releasing a lantern for it
    const prev = W$.tapHook;
    W$.tapHook = (x, y) => { if (calling) return false; if (swallow) { swallow = false; return true; } return prev ? prev(x, y) : false; };
}
function skyLantern(sx, sy) { calling = true; try { W$.lantern(sx, sy); } catch (e) {} calling = false; }

const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'KeyB', 'KeyA'];
let kPos = 0;
const typing = e => { const t = e.target; return !!(t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))); };
let heroG = null, rigG = null, lampG = null, bulbM = null, haloS = null;
function findHero() {
    if (!heroG) heroG = scene.getObjectByName('g3_title'); if (!heroG) return false;
    if (!lampG) { lampG = heroG.children.find(c => c.isGroup && c.children.some(k => k.isPointLight)) || null; if (lampG) { bulbM = lampG.children.find(k => k.isMesh && k.material && k.material.isMeshBasicMaterial) || null; haloS = lampG.children.find(k => k.isSprite) || null; } }
    if (!rigG) rigG = heroG.children.find(c => c.isGroup && c !== lampG && !c.children.some(k => k.isPointLight)) || null;
    return true;
}
const heroVisible = () => { if (!findHero()) return false; return heroG.visible && W$.p <= holds[0][1] + 0.07; };
let jump = null;
function cheat() {
    const first = unlock('old_school', { head: 'CHEAT CODE ACCEPTED' });
    if (!first) toast('CHEAT CODE ACCEPTED', 'Old School', 'Still the best code ever written', 'old_school');
    sound('jingle');
    if (heroVisible() && rigG && !jump) jump = { t: 0, y0: rigG.position.y, h: 0.24 };
}
window.addEventListener('keydown', e => {
    if (typing(e) || e.repeat) return;
    if (e.code === 'Backquote' || e.key === '`' || e.key === '~') { if (e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); toggleConsole(); return; }
    if (e.key === 'Escape') { if (ncOn()) { e.preventDefault(); noclipOff(); } else if (panelOpen()) { e.preventDefault(); closePanel(); } else if (conOpen()) toggleConsole(false); return; }
    if (!idle()) { kPos = 0; return; }
    if (e.code === KONAMI[kPos]) { kPos++; if (kPos === KONAMI.length) { kPos = 0; cheat(); } } else kPos = e.code === KONAMI[0] ? 1 : 0;
}, true);

const lanternPts = (() => {
    const N = 3, pos = new Float32Array(N * 3), birth = new Float32Array(N).fill(-1e6);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aBirth', new THREE.BufferAttribute(birth, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ZeroFactor,
        uniforms: { uTime: W$.G.uTime, uPx: W$.G.uPx, uNight: W$.G.uNightV, uLife: { value: 11 }, uRise: { value: 0.4 } },
        vertexShader: `attribute float aBirth; uniform float uTime, uPx, uLife, uRise; varying float vA;
void main(){ float age = uTime - aBirth; vec3 p = position; p.y += age * uRise + sin(age * 1.1) * 0.03; p.x += sin(age * 0.45 + aBirth) * age * 0.02; p.z += cos(age * 0.37 + aBirth) * age * 0.015;
  vA = step(0.0, age) * smoothstep(0.0, 0.5, age) * (1.0 - smoothstep(uLife * 0.7, uLife, age));
  vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = (0.35 + 0.95 * smoothstep(0.0, 3.5, age)) * uPx / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform float uNight; varying float vA;
void main(){ if (vA < 0.01) discard; vec2 q = gl_PointCoord * 2.0 - 1.0; float r2 = dot(q, q); if (r2 > 1.0) discard;
  float body = smoothstep(0.1, 0.06, abs(q.x) * 0.9 + dot(q * vec2(1.3, 0.9), q * vec2(1.3, 0.9)) * 0.9 - 0.02);      // the world's own lantern, shape and colour
  float halo = exp(-r2 * 4.0) * (0.25 + 0.5 * uNight);
  vec3 c = vec3(1.0, 0.62, 0.3) * (1.2 + 0.6 * uNight); gl_FragColor = vec4(c, (body + halo) * vA); }` });
    const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 9; p.visible = false; scene.add(p); return { pts: p, pos, birth, g, n: N, next: 0, mat: m };
})();
let lanternEgg = null;
function bulbWorld(out) { lampG.updateWorldMatrix(true, false); return lampG.localToWorld(out.set(0.085, 0.445, 0)); }       // the bulb's geometry is offset inside its group, so its centre is not the mesh position
TAPS.push({ id: 'light_way', on: () => idle() && heroVisible() && !!lampG && !lanternEgg, hit(x, y) {
    const a = new V3(), b = new V3(); bulbWorld(b); lampG.localToWorld(a.set(0, 0.2, 0));                         // from the post's middle to the bulb
    const r = Math.max(coarse ? 34 : 26, 0.06 * pxPerUnit(b)); return segHit(a, b, x, y, r); },
    act() { lightWay(); }, center() { const b = new V3(); bulbWorld(b); const s = project(b, {}); return [s.x, s.y]; } });
function lightWay() {
    const w = new V3(); bulbWorld(w); const s = project(w, {});
    const L = lanternPts, i = L.next++ % L.n; L.pos.set([w.x, w.y, w.z], i * 3); L.birth[i] = W$.G.uTime.value; L.g.attributes.position.needsUpdate = L.g.attributes.aBirth.needsUpdate = true; L.pts.visible = true;
    L.mat.uniforms.uRise.value = reduced ? 0.12 : 0.4;
    if (bulbM) bulbM.visible = false; if (haloS) haloS.visible = false;
    lanternEgg = { t: 0, ms: 3200 };
    skyLantern(s.x, s.y - 30);                                                 // and one more joins the world's own, from the same place
    sound('chime', { gain: 0.5, rate: 1.2 });
    popAt(w.clone().add(new V3(0, 0.25, 0)), 'LIGHT', 1.9);
    unlock('light_way');
}

const blinks = [];
function blinkQuad(local, hex, gain, pulses, ms) {
    const info = city.info, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap(i => local[i]), 3));      // the board's own corners; polygon offset lifts it off the face
    const m = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
        blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ZeroFactor, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 7; info.root.add(mesh);
    blinks.push({ mesh, m, g, t: 0, ms: ms || 650, gain, pulses, base: new THREE.Color(hex).convertSRGBToLinear() });
}
function stepBlinks(dt) {
    for (let i = blinks.length - 1; i >= 0; i--) { const b = blinks[i]; b.t += dt * 1000; const k = b.t / b.ms;
        if (k >= 1) { b.mesh.parent && b.mesh.parent.remove(b.mesh); b.g.dispose(); b.m.dispose(); blinks.splice(i, 1); continue; }
        b.m.color.copy(b.base).multiplyScalar(b.gain * Math.pow(Math.max(0, Math.sin(k * Math.PI * b.pulses)), 2) * (1 - k * 0.3)); }
}
function tapPoint(x, y, local) {            // the world point under the tap, at the depth of the board (so a board cut by the screen edge still answers where it was touched)
    const vw = W$.view(), c = city.info.root.localToWorld(centreOf(local)), d = camera.position.distanceTo(c);
    const dir = new V3((x / vw.W) * 2 - 1, -(y / vw.H) * 2 + 1, 0.5).unproject(camera).sub(camera.position).normalize();
    return camera.position.clone().addScaledVector(dir, d);
}
function bannerIn(local, text, life, x, y) { popAt(x != null ? tapPoint(x, y, local) : city.info.root.localToWorld(centreOf(local)), text, life); }
const oneUpQuad = () => { const b = city.bills.find(x => x.text === '1UP'); return b && b.quad; };
TAPS.push({ id: 'extra_life', on: () => cityOn() && !!oneUpQuad(), hit: (x, y) => quadHit(city.info.root, oneUpQuad(), x, y, 10), center: () => quadCenter(city.info.root, oneUpQuad()),
    act(x, y) { const q = oneUpQuad(), got = bankOneUp(); blinkQuad(q, '#FF2D54', 0.8, 2, 900); bannerIn(q, got ? '+1UP' : '1UP READY', 2.2, x, y); sound(got ? 'pickup' : 'tick');
        if (got) toast('1UP BANKED', 'Your next run has a spare', 'It is yours until you use it', 'extra_life'); else toast('1UP READY', 'One spare is already banked', '', 'extra_life', 2400);
        unlock('extra_life'); } });
const neonHex = { cyan: '#00FFCC', pink: '#FF2D9A', amber: '#FFB020', blue: '#4FA3FF', violet: '#B04DFF', green: '#3CFF7A', red: '#FF4A3C', white: '#FFF4E0' };
function arcadeAt(i) { return city.arcade[i]; }
for (let i = 0; i < 30; i++) TAPS.push({ id: 'insert_coin' + i, label: () => arcadeAt(i) && arcadeAt(i).text, on: () => cityOn() && !!arcadeAt(i), hit: (x, y) => quadHit(city.info.root, arcadeAt(i).quad, x, y, 12), center: () => quadCenter(city.info.root, arcadeAt(i).quad),
    act(x, y) { const a = arcadeAt(i); blinkQuad(a.quad, neonHex[a.neon] || '#4FA3FF', light() ? 0.9 : 1.1, 1, 500); bannerIn(a.quad, 'INSERT COIN', 1.8, x, y); sound('jingle');
        setTimeout(() => { if (city) bannerIn(a.quad, 'CREDIT 01', 1.8, x, y); }, 950); unlock('insert_coin'); } });
const chaiList = () => city.chai.concat(city.murals);
for (let i = 0; i < 9; i++) TAPS.push({ id: 'chai' + i, label: () => chaiList()[i] && (chaiList()[i].text || chaiList()[i].kind), on: () => cityOn() && !!chaiList()[i], hit: (x, y) => quadHit(city.info.root, chaiList()[i].quad, x, y, 10), center: () => quadCenter(city.info.root, chaiList()[i].quad),
    act(x, y) { const c = chaiList()[i], src = tapPoint(x, y, c.quad); steam(src);       // steam rises from where the sign was touched (the painted cup's own spot can sit under a panel)
        bannerIn(c.quad, 'CHAI', 1.9, x, y); sound('chime', { gain: 0.4, rate: 0.9 }); unlock('chai_break'); } });

const steamFx = (() => {
    const N = 14, pos = new Float32Array(N * 3), seed = new Float32Array(N), delay = new Float32Array(N);
    for (let i = 0; i < N; i++) { seed[i] = Math.random(); delay[i] = i / N; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1)); g.setAttribute('aDelay', new THREE.BufferAttribute(delay, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ZeroFactor,
        uniforms: { uT: { value: -10 }, uOrigin: { value: new V3() }, uPx: W$.G.uPx, uSize: { value: 0.4 }, uRise: { value: 1 }, uCol: { value: new THREE.Color() }, uA: { value: 0.5 } },
        vertexShader: `attribute float aSeed, aDelay; uniform float uT, uPx, uSize, uRise; uniform vec3 uOrigin; varying float vA, vS;
void main(){ float age = uT - aDelay * 1.7; float k = clamp(age / 3.4, 0.0, 1.0); vS = aSeed;
  vec3 p = uOrigin; p.y += k * uRise; p.x += sin(k * 5.5 + aSeed * 9.0) * uSize * 0.5 * k; p.z += cos(k * 4.5 + aSeed * 7.0) * uSize * 0.3 * k;
  vA = step(0.0, age) * smoothstep(0.0, 0.14, k) * (1.0 - smoothstep(0.42, 1.0, k));
  vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = uPx * uSize * (0.45 + 1.1 * k) / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform vec3 uCol; uniform float uA; varying float vA, vS;
void main(){ if (vA < 0.01) discard; vec2 q = gl_PointCoord * 2.0 - 1.0; float r2 = dot(q, q); if (r2 > 1.0) discard;
  float a = pow(1.0 - r2, 1.6) * (0.75 + 0.25 * sin(q.x * 5.0 + vS * 40.0) * sin(q.y * 4.0 + vS * 20.0)); gl_FragColor = vec4(uCol, a * vA * uA); }` });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 8; pts.visible = false; scene.add(pts); return { pts, m, t: -1 };
})();
function steam(origin) {
    const ppu = pxPerUnit(origin), sc = W$.view().H / 900, U = steamFx.m.uniforms;       // a puff about 46 px wide, a plume about 150 px tall, wherever the sign is
    U.uOrigin.value.copy(origin); U.uSize.value = clamp(46 * sc / ppu, 0.15, 3); U.uRise.value = clamp((reduced ? 70 : 150) * sc / ppu, 0.4, 8); U.uA.value = light() ? 0.62 : 0.56; steamFx.t = 0; steamFx.pts.visible = true;
}
function stepSteam(dt) {
    if (steamFx.t < 0) return; steamFx.t += dt; const U = steamFx.m.uniforms; U.uT.value = steamFx.t;
    U.uCol.value.set(light() ? '#dcd7cd' : '#d9cfc2');
    if (steamFx.t > 7) { steamFx.t = -1; steamFx.pts.visible = false; }
}

const GP = { tau: 0.1, b: 3.0, s0: 1.6, dec: 7.0 };                       // comfortable braking 3 m/s2, hard 7; stand 1.6 m behind a vehicle ahead
const ACC = { veh_bus: 1.4, veh_auto: 2.2, veh_hatch: 2.8, veh_sedan: 2.8, veh_scooter: 3.2 };        // how briskly each kind pulls away, m/s2
const COP = { stopGap: 0.6, line: 3.3, tauC: 1.5, maxStop: 18, maxGo: 60, tol: 0.6, aMax: 6.5, spare: 2.2 };
const safeSpeed = (gap, s0, vl) => -GP.b * GP.tau + Math.sqrt(GP.b * GP.b * GP.tau * GP.tau + vl * vl + 2 * GP.b * Math.max(0, gap - s0));
const ringDelta = (x, Lr) => { x = mod(x, Lr); return x > Lr / 2 ? x - Lr : x; };         // a distance round a ring folded into (-Lr/2, Lr/2]
const needGap = (a, b, lp) => ((a.len + b.len) / 2 + COP.spare) / lp.kt;                  // the world's own spacing law: schedule metres between two centres
const cop = { state: 'off', t: 0, discs: null, fresh: false, v: [], byLoop: [], lines: [] };     // off | stop | go
function copDiscs() {
    if (cop.discs) return cop.discs; const root = city.info.root, d = [];
    const geo = new THREE.CircleGeometry(0.1, 16);
    for (const sg of city.signals) for (let k = 0; k < 3; k++) {
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x1a1b1f, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
        m.rotation.y = sg.face * Math.PI / 2; m.position.set(sg.x + sg.face * 0.205, 4.2 - k * 0.33, sg.z); m.visible = false; m.renderOrder = 7; root.add(m); d.push({ m, k }); }
    return cop.discs = d;
}
function copLamps(state) {
    const D = copDiscs(), lit = { stop: [0xff3b30, 0, 0], go: [0, 0, 0x30d158] }[state];
    D.forEach(({ m, k }) => { m.visible = !!state; if (!state) return; const c = lit[k]; m.material.color.set(c || 0x16171b); if (c) m.material.color.convertSRGBToLinear(); });
}
function copLines() {
    const K = W$.cityKit, lay = city.info.lay, { xW, xE, Rr } = K.loopX;
    return K.loops.map((lp, li) => { const half = Rr + 0.5 * lp.Uc, xa = lay.cross[0] - COP.line, xb = lay.cross[1] + COP.line;
        return [K.trafficAt(xa - xW - half, li).d, K.trafficAt((xE - xb) - half + lp.H, li).d]; });
}
function copInit(time) {
    const info = city.info, K = W$.cityKit; cop.v = []; cop.lines = copLines();
    for (const t of info.traffic) {
        const lp = K.loops[t.loop], a = t.im.geometry.attributes.iMove.array, j = t.i * 3; if (!lp || Math.abs(a[j + 2] - lp.L) > 0.5) continue;      // a play layer runs this one on a lane of its own
        t.egV0 = a[j]; t.egU = mod(time * a[j] + a[j + 1], lp.L); t.egR = t.egV0; t.egHx = t.len / 2; t.egRun = [false, false]; cop.v.push(t);
    }
    cop.byLoop = K.loops.map((lp, li) => cop.v.filter(t => t.loop === li));
}
function copLook(t) { const P = W$.cityKit.trafficAt(t.egU, t.loop); t.egP = P; t.egS = P.d; t.egK = Math.max(P.k, 0.05); t.egW = t.egR * P.k; }
function copCommit() {
    cop.byLoop.forEach((list, li) => { const lp = W$.cityKit.loops[li];
        for (const t of list) { copLook(t); t.egRun = cop.lines[li].map(sl => { const g = ringDelta(sl - (t.egS + t.egHx), lp.Lr); return g > -0.3 && g < 90 && t.egW * t.egW / (2 * Math.max(g - COP.stopGap, 0.05)) > COP.aMax; }); } });
}
function copStopRate(t, lp, li) {
    let r = Infinity;
    for (let l = 0; l < 2; l++) { if (t.egRun[l]) continue; const g = ringDelta(cop.lines[li][l] - (t.egS + t.egHx), lp.Lr); if (g < -0.3 || g > 90) continue; r = Math.min(r, safeSpeed(Math.max(g, 0), COP.stopGap, 0) / t.egK); }
    return r;
}
function copSub(h) {
    const K = W$.cityKit, red = cop.state === 'stop', green = cop.state === 'go';
    cop.byLoop.forEach((list, li) => {
        const lp = K.loops[li], n = list.length; if (!n) return;
        for (const t of list) copLook(t);
        list.sort((a, b) => a.egS - b.egS);
        for (let j = 0; j < n; j++) {                                               // every target from the state at the start of the step, then every vehicle moves
            const t = list[j], lead = n > 1 ? list[(j + 1) % n] : null; let r = t.egV0;
            if (lead) {
                const over = mod(lead.egU - t.egU, lp.L) - needGap(t, lead, lp);          // schedule metres beyond the world's spacing (negative: closed up)
                if (over < -COP.tol || lead.egR < lead.egV0 - 0.05 || t.egR < t.egV0 - 0.05) r = Math.min(r, safeSpeed(mod(lead.egS - t.egS, lp.Lr) - lead.egHx - t.egHx, GP.s0, lead.egW) / t.egK);
                if (green) r = Math.min(r, lead.egR + over / COP.tauC);
            }
            if (red) r = Math.min(r, copStopRate(t, lp, li));
            t.egT = Math.max(0, r);
        }
        for (const t of list) t.egR = Math.max(0, t.egR + clamp(t.egT - t.egR, -GP.dec / t.egK * h, ACC[t.k] / t.egK * h));     // real acceleration is k * dr/dt: bounded in real metres
        for (const t of list) t.egU = mod(t.egU + t.egR * h, lp.L);
    });
}
function copStep(dt, time) {
    const info = city.info, n = Math.max(1, Math.ceil(dt / 0.04)); for (let s = 0; s < n; s++) copSub(dt / n);
    const la = info.lamps.array, dirty = new Set(), K = W$.cityKit;
    for (const t of cop.v) {                                                     // the phases for the next frame (its clock is one dt ahead of the frame just drawn)
        const ph = mod(t.egU - (time + dt) * t.egV0, K.loops[t.loop].L), A = t.im.geometry.attributes.iMove; A.array[t.i * 3 + 1] = ph; dirty.add(A);
        for (let k = 0; k < t.ln; k++) la[(t.l0 + k) * 3 + 1] = ph;
    }
    dirty.forEach(A => A.needsUpdate = true); info.lamps.needsUpdate = true;
}
function copSettled() {          // every vehicle at its schedule rate, every pair back to the world's spacing (within a little)
    const K = W$.cityKit;
    for (let li = 0; li < cop.byLoop.length; li++) { const list = cop.byLoop[li], lp = K.loops[li], n = list.length;
        for (const t of list) if (Math.abs(t.egR - t.egV0) > 0.03) return false;
        if (n > 1) { const s = list.slice().sort((a, b) => a.egU - b.egU); for (let j = 0; j < n; j++) { const a = s[j], b = s[(j + 1) % n]; if (mod(b.egU - a.egU, lp.L) < needGap(a, b, lp) - COP.tol) return false; } } }
    return true;
}
function copRelease() {          // the phases already hold the continuing positions: stop writing and the shader carries on
    cop.state = 'off'; cop.fresh = false; copLamps(null);
}
function copGo(byVisitor) {
    cop.state = 'go'; cop.t = 0; copLamps('go'); unlock('traffic_cop');
    if (byVisitor) { toast('JUNCTION', 'Traffic moving', '', 'traffic_cop', 1800); sound('tick'); copHonk(); }
}
function copStop() {
    cop.state = 'stop'; cop.t = 0; if (!cop.fresh) copCommit(); copLamps('stop');         // (the first tap commits on the next frame, once the vehicles are read)
    toast('JUNCTION', 'Traffic stopped', 'Tap the signal again to let it go', 'traffic_cop', 2600); sound('whistle', { gain: 0.6 });
}
function copHonk() {             // one stopped vehicle answers the green, a moment later, from where it stands on screen (a bus low, a scooter high)
    if (!W$.sound || !W$.sound.on) return;
    const list = cop.v.filter(t => t.egW < 0.3 && t.egP); if (!list.length) return;
    const t = list[Math.floor(Math.random() * list.length)], w = city.info.root.localToWorld(new V3(t.egP.x, 0.9, t.egP.z)), s = project(w, {});
    sound('honk', { pan: s.ok ? clamp(s.x / W$.view().W * 2 - 1, -1, 1) * 0.9 : 0, rate: t.k === 'veh_bus' ? 0.72 : t.k === 'veh_scooter' ? 1.4 : t.k === 'veh_auto' ? 1.12 : 1, delay: 0.9 + Math.random() * 0.5, gain: 0.8 });
}
function copToggle() {
    const K = W$.cityKit; if (!idle() || !K || !K.trafficAt || !K.loops || !city.info.loops) return;          // a world without the U turn loops has nothing for this to drive
    if (cop.state === 'off') { cop.fresh = true; copStop(); }
    else if (cop.state === 'stop') copGo(true);
    else copStop();               // a tap while it drains stops the street again
}
for (let i = 0; i < 2; i++) TAPS.push({ id: 'signal' + i, on: () => cityOn() && !!city.signals[i], hit: (x, y) => { const s = city.signals[i]; return circleHit(city.info.root.localToWorld(new V3(s.x, 3.95, s.z)), 0.9 * 0.26, coarse ? 30 : 24, x, y); },
    center: () => { const s = city.signals[i], p = project(city.info.root.localToWorld(new V3(s.x, 3.95, s.z)), {}); return [p.x, p.y]; }, act: copToggle });
function stepCop(dt, time) {
    if (cop.state === 'off') return;
    if (W$.mode && W$.mode !== 'noclip') { copRelease(); return; }                   // a game took over: it reads the phases written so far and runs the traffic itself
    try {
        if (cop.fresh) { copInit(time); copCommit(); cop.fresh = false; }
        cop.t += dt;
        if (cop.state === 'stop' && cop.t > COP.maxStop) copGo(false);                  // never leave the street jammed for ever
        copStep(dt, time);
        if (cop.state === 'go' && ((cop.t > 1 && copSettled()) || cop.t > COP.maxGo)) copRelease();
    } catch (e) { console.warn('eggs: the traffic cop stopped after an error', e); copRelease(); }          // its own fault never takes the other eggs with it
}

let fallMesh = null, fallRows = null;
function findFall() {
    if (fallMesh !== null) return fallMesh; fallMesh = false;
    scene.traverse(o => { if (!fallMesh && o.isMesh && o.material && o.material.uniforms && o.material.uniforms.uMode && o.material.uniforms.uMode.value === 2 && o.geometry.attributes.position.count === 31 * 9) fallMesh = o; });
    if (fallMesh) { const P = fallMesh.geometry.attributes.position; fallRows = []; for (let i = 0; i <= 30; i++) fallRows.push([new V3().fromBufferAttribute(P, i * 9), new V3().fromBufferAttribute(P, i * 9 + 4), new V3().fromBufferAttribute(P, i * 9 + 8)]); }
    return fallMesh;
}
function fallHit(x, y, pad) {
    if (!findFall()) return false; const rows = fallRows.map(r => r.map(v => project(v, {}))); const pp = pad || (coarse ? 26 : 20);
    for (let i = 0; i < rows.length - 1; i++) { const a = rows[i], b = rows[i + 1]; if (a[0].z > 1 || b[0].z > 1) continue;
        const xs = [a[0].x, a[2].x, b[0].x, b[2].x], ys = [a[0].y, a[2].y, b[0].y, b[2].y];
        if (x >= Math.min(...xs) - pp && x <= Math.max(...xs) + pp && y >= Math.min(...ys) - pp && y <= Math.max(...ys) + pp) {      // inside the strip's box, then close to its centre line
            const A = a[1], B = b[1], dx = B.x - A.x, dy = B.y - A.y, l2 = dx * dx + dy * dy, t = l2 ? clamp(((x - A.x) * dx + (y - A.y) * dy) / l2, 0, 1) : 0;
            const hw = Math.max(Math.abs(a[2].x - a[0].x), Math.abs(b[2].x - b[0].x)) / 2; if (Math.hypot(A.x + dx * t - x, A.y + dy * t - y) <= hw + pp) return true; } }
    return false;
}
const fallVisible = () => idle() && (W$.p <= holds[0][1] + 0.1 || (W$.p >= holds[2][0] - 0.08 && W$.p <= holds[2][1] + 0.08) || W$.p >= holds[4][0] - 0.08);
function fallCenter() {
    if (!findFall()) return null; let best = null, bd = 1e9; const vw = W$.view();
    for (let i = 4; i < 28; i++) { const s = project(fallRows[i][1], {}); if (s.z > 1 || s.x < 20 || s.x > vw.W - 20 || s.y < 20 || s.y > vw.H - 20) continue;
        const t = document.elementFromPoint(s.x, s.y); if (isUI(t)) continue; const d = Math.hypot(s.x - vw.W / 2, s.y - vw.H / 2); if (d < bd) { bd = d; best = [s.x, s.y]; } }
    return best;
}
HOLDS_T.push({ id: 'rainbow', ms: () => DBG.holdFallMs, on: () => fallVisible() && findFall(), hit: (x, y) => fallHit(x, y), fire() { rainbowEgg(); }, center: fallCenter });
const rainbow = (() => {
    const g = new THREE.RingGeometry(0.80, 1, 72, 1, 0, Math.PI);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ZeroFactor, uniforms: { uA: { value: 0 } },
        vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform float uA; varying vec2 vP;
vec3 spec(float t){ // t 0 inner (violet) to 1 outer (red), seven soft bands
  vec3 c0 = vec3(0.69, 0.53, 1.0), c1 = vec3(0.42, 0.53, 1.0), c2 = vec3(0.36, 0.78, 0.96), c3 = vec3(0.48, 0.88, 0.54), c4 = vec3(1.0, 0.88, 0.40), c5 = vec3(1.0, 0.66, 0.29), c6 = vec3(1.0, 0.42, 0.42);
  float x = clamp(t, 0.0, 1.0) * 6.0; vec3 c = mix(c0, c1, smoothstep(0.0, 1.0, x)); c = mix(c, c2, smoothstep(1.0, 2.0, x)); c = mix(c, c3, smoothstep(2.0, 3.0, x)); c = mix(c, c4, smoothstep(3.0, 4.0, x)); c = mix(c, c5, smoothstep(4.0, 5.0, x)); return mix(c, c6, smoothstep(5.0, 6.0, x)); }
void main(){ float r = length(vP), t = (r - 0.80) / 0.20, ang = atan(vP.y, vP.x);
  float edge = smoothstep(0.0, 0.18, t) * smoothstep(1.0, 0.82, t), ends = smoothstep(0.0, 0.5, ang) * smoothstep(3.14159, 2.64, ang);
  gl_FragColor = vec4(pow(spec(t), vec3(2.2)), edge * ends * uA * 0.5);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 8; mesh.visible = false; scene.add(mesh); return { mesh, m, t: -1, anchor: new V3(), r: 2.4 };
})();
function rainbowEgg() {
    if (!findFall()) return; const night = W$.night ? W$.night() : 1;
    if (night > 0.45) { toast('THE WATERFALL', 'The spray needs daylight', 'Switch to DAY and hold it again', 'rainbow', 3400); sound('tick'); return; }
    const row = fallRows[11][1], vw = W$.view();
    rainbow.anchor.copy(row); rainbow.r = 2.3 * (vw.portrait ? 0.8 : 1); rainbow.t = 0; rainbow.mesh.visible = true; sound('chime', { gain: 0.5, rate: 1.5 });
    unlock('rainbow');
}
function stepRainbow(dt) {
    if (rainbow.t < 0) return; rainbow.t += dt; const life = 8.5, k = rainbow.t / life, night = W$.night ? W$.night() : 1;
    rainbow.m.uniforms.uA.value = sstep(0, 0.14, k) * (1 - sstep(0.78, 1, k)) * (1 - sstep(0.3, 0.55, night));
    const m = rainbow.mesh; m.position.copy(rainbow.anchor); m.scale.setScalar(rainbow.r); m.up.set(0, 1, 0); m.lookAt(camera.position);       // a billboard that keeps its feet down
    if (rainbow.t > life) { rainbow.t = -1; m.visible = false; }
}

let applyHold = null, applySwallowClick = false;
function startApplyHold(a, e) {
    cancelApplyHold(); const r = a.getBoundingClientRect();
    applyHold = { el: a, id: e.pointerId, x: e.clientX, y: e.clientY, fired: false, timers: [] };
    applyHold.timers.push(setTimeout(() => { if (!applyHold) return; Object.assign(holdBar.style, { left: r.left + 'px', top: (r.bottom + 6) + 'px', width: r.width + 'px' }); holdBar.classList.add('on'); }, 500));
    applyHold.timers.push(setTimeout(() => { if (!applyHold) return; applyHold.fired = true; applySwallowClick = true; holdBar.classList.remove('on'); pressStart(); }, DBG.holdApplyMs));
}
function cancelApplyHold() { if (!applyHold) return; applyHold.timers.forEach(clearTimeout); applyHold = null; holdBar.classList.remove('on'); }
function pressStart() {
    const was = 0; W$.gate(1.5); setTimeout(() => { const h = document.querySelector('[data-apply]:hover, [data-apply]:focus'); W$.gate(h ? 1 : 0); }, 3000);
    const vw = W$.view(); for (let i = 0; i < 7; i++) setTimeout(() => skyLantern(vw.W * rr(0.28, 0.84), vw.H * rr(0.58, 0.86)), 250 + i * 260);
    sound('logo', { gain: 0.9 }); unlock('press_start');
}

const VIEWS = ['PERSPECTIVE', 'TOP', 'FRONT', 'SIDE'];
const ortho = { i: 0, w: 0, to: 0, from: null };
const ORB = { c: new V3(0, 5.2, -2), d: 150, half: [0, 11, 9, 9] };
function orthoPose(i, out) {          // target camera for view i: far and narrow, so the lines stay parallel
    const box = document.querySelector('.g3-ed-box'), vw = W$.view(), five = W$.fr && W$.fr.frameRect && W$.fr.frameRect(), r = five ? five : box ? box.getBoundingClientRect() : { left: vw.W * 0.1, top: vw.H * 0.2, width: vw.W * 0.5, height: vw.H * 0.6 };
    const eye = ORB.c.clone(), up = new V3(0, 1, 0);
    if (i === 1) { eye.y += ORB.d; up.set(0, 0, -1); } else if (i === 2) eye.z += ORB.d; else eye.x += ORB.d;
    const halfH = (vw.H / 2) / (r.height / 2) * ORB.half[i];      // world half height so the model fills the frame
    out.eye = eye; out.up = up; out.fov = THREE.MathUtils.radToDeg(2 * Math.atan(halfH / ORB.d)); out.ox = vw.W / 2 - (r.left + r.width / 2); out.oy = vw.H / 2 - (r.top + r.height / 2);
    return out;
}
const _ol = new THREE.Matrix4(), _oq = new THREE.Quaternion();
function orthoHook(cam, dt) {
    const stage = presence3();
    if (ortho.i && stage < 0.2) { ortho.i = 0; ortho.to = 0; setLabel(); }
    ortho.w += (ortho.to - ortho.w) * (1 - Math.exp(-5.5 * dt)); if (Math.abs(ortho.to - ortho.w) < 0.002) ortho.w = ortho.to;
    if (ortho.w <= 0.0005 && ortho.to === 0) { ortho.w = 0; if (W$.camHook === orthoHook) { W$.camHook = null; cam.fov = W$.view().fov; cam.updateProjectionMatrix(); } return; }
    const k = ortho.w * ortho.w * (3 - 2 * ortho.w), view = ortho.i || ortho.last || 1, P = orthoPose(view, {});
    _ol.lookAt(P.eye, ORB.c, P.up); _oq.setFromRotationMatrix(_ol);
    const path = cam.position.clone(), pq = cam.quaternion.clone(), base = W$.view().fov;       // the world sets the path pose every frame; the lens it never touches, so the blend starts from the lens itself (blending from last frame's lens would hold the narrow one all the way out and snap)
    cam.position.copy(path).lerp(P.eye, k); cam.quaternion.copy(pq).slerp(_oq, k);
    const fov = base + (P.fov - base) * k; if (Math.abs(cam.fov - fov) > 1e-4) { cam.fov = fov; cam.updateProjectionMatrix(); }
    const vw = W$.view(), v = cam.view, ox = (v && v.enabled ? v.offsetX : 0) * (1 - k) + P.ox * k, oy = (v && v.enabled ? v.offsetY : 0) * (1 - k) + P.oy * k;
    cam.setViewOffset(vw.W, vw.H, ox, oy, vw.W, vw.H);
}
const presence3 = () => W$.gameLayer ? W$.gameLayer.presence(W$.p, 3, 0.06, 0.06) : (inWin(3, 0.02, 0.02) ? 1 : 0);
function setLabel() { const b = document.querySelector('.g3-ed-bar b'); if (b) { b.textContent = VIEWS[ortho.i]; b.setAttribute('role', 'button'); } const v = document.getElementById('fr-view'); if (v) v.textContent = VIEWS[ortho.i]; }
function cycleOrtho() {
    if (!idle() && W$.camHook !== orthoHook) return;
    if (W$.camHook && W$.camHook !== orthoHook) return;                                    // another view owns the camera
    ortho.i = (ortho.i + 1) % VIEWS.length; if (ortho.i) ortho.last = ortho.i; ortho.to = ortho.i ? 1 : 0; W$.camHook = orthoHook; setLabel(); sound('tick', { rate: 1 + ortho.i * 0.12 });
    if (ortho.i) unlock('ortho');
}
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('.g3-ed-bar b, #fr-view'); if (b) { e.preventDefault(); cycleOrtho(); } }, true);   // #fr-view: the same label in Five rests
for (const t of ['pointerdown', 'pointerup']) document.addEventListener(t, e => { if (e.target.closest && e.target.closest('.g3-ed-bar b, #fr-view')) e.stopPropagation(); }, true);

const t0 = performance.now(); let lastInput = performance.now();
for (const t of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll']) window.addEventListener(t, () => { lastInput = performance.now(); }, { passive: true, capture: true });
setInterval(() => {
    if (document.hidden) return; const now = performance.now(), h = DBG.hour != null ? DBG.hour : new Date().getHours();
    if (!has('night_owl') && (h >= 22 || h < 5) && now - t0 > 8000) { unlock('night_owl'); }
    if (!has('afk') && idle() && now - lastInput >= DBG.afkMs) unlock('afk');
}, 1000);
const run = { last: null, passes: 0 };
function stepSpeed(p) {
    const end = p <= 0.03 ? 'top' : p >= 0.97 ? 'bottom' : null, now = performance.now();
    if (end) { if (run.last && run.last.end !== end && run.last.left != null && now - run.last.left <= DBG.speedLimitMs) { run.passes++; if (run.passes >= 3) unlock('speedrunner'); } run.last = { end, left: null }; }
    else if (run.last && run.last.left == null) run.last.left = now;
}

const KINDS = ['vehicle', 'barrier', 'rule', 'late', 'wrecked'];        // the five kinds of ending (plan v5 section 3)
function onRunEvent(d) {
    const dist = +d.distance || 0; if (dist >= 1000) unlock('long_haul'); if (dist >= 5000) unlock('marathon');
    if (d.state === 'start') useOneUp();                                          // the banked 1UP rides in this run (the runner read has('extra_life_banked') a moment ago)
    else if (d.state === 'period') { unlock('campus_bound'); if (d.clean === true) unlock('not_a_scratch'); if (+d.bellFull > 0 && +d.bell >= d.bellFull / 2) unlock('fast_lane'); }
    else if (d.state === 'end') {
        const seen = new Set(Array.isArray(d.kinds) ? d.kinds : []); if (d.kind != null) seen.add(d.kind); let added = false;
        for (const k of seen) { const kk = String(k); if (KINDS.includes(kk) && !S.kinds.includes(kk)) { S.kinds.push(kk); added = true; } }
        if (added) save();
        if (KINDS.every(k => S.kinds.includes(k))) unlock('every_way_out');
    }
}
function onGameEvent(d) {
    if (!d || !d.type) return;
    if (d.type === 'bird') {
        if (d.boss) unlock('boss_fight'); else { S.birds = (S.birds || 0) + 1; save(); if (S.birds >= 100) unlock('hawk_eye'); }
    } else if (d.type === 'run') onRunEvent(d);
}
window.addEventListener('iidea:event', e => { try { onGameEvent(e.detail); } catch (x) {} });

let con = null, conHist = [], conHi = 0, conLive = 0;
function buildConsole() {
    con = el('div', 'eg-con eg-ui'); con.setAttribute('role', 'region'); con.setAttribute('aria-label', 'Developer console');
    con.innerHTML = `<div class="eg-con-h"><span>DEV CONSOLE</span><span>TYPE help</span><button type="button" class="eg-x" aria-label="Close console">${svg('close')}</button></div><div class="eg-con-out" aria-live="polite"></div>
        <label class="eg-con-in"><i aria-hidden="true">&gt;</i><input type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="send" aria-label="Command"></label>`;
    const input = con.querySelector('input'), out = con.querySelector('.eg-con-out');
    con.addEventListener('pointerdown', e => e.stopPropagation()); con.addEventListener('pointerup', e => e.stopPropagation());
    con.querySelector('.eg-x').addEventListener('click', () => toggleConsole(false));
    input.addEventListener('keydown', e => {
        e.stopPropagation(); if (e.key !== 'Tab') sound('key');
        if (e.key === 'Enter') { const v = input.value.trim(); input.value = ''; if (v) { conHist.push(v); conHi = conHist.length; conRun(v); } }
        else if (e.key === 'Escape') { e.preventDefault(); toggleConsole(false); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); if (conHi > 0) input.value = conHist[--conHi]; }
        else if (e.key === 'ArrowDown') { e.preventDefault(); input.value = conHi < conHist.length - 1 ? conHist[++conHi] : (conHi = conHist.length, ''); }
        else if (e.key === 'Tab') { e.preventDefault(); const v = input.value.trim().toLowerCase(), m = Object.keys(CMD).filter(k => k.startsWith(v)); if (m.length === 1) input.value = m[0] + ' '; else if (m.length > 1) conPrint(m.join('   '), 'm'); }
        else if (e.key === '`' || e.key === '~') { e.preventDefault(); toggleConsole(false); }
    });
    con.addEventListener('keydown', e => e.stopPropagation());
    conPrint(`iIDEA developer console. Type help for the commands. ${coarse ? 'Type exit to close it.' : 'Backtick closes it.'}`, 'm');
}
function conPrint(text, cls) { if (!con) return; const out = con.querySelector('.eg-con-out'); String(text).split('\n').forEach(line => { const d = document.createElement('div'); if (cls) d.className = cls; d.textContent = line; out.appendChild(d); });
    while (out.children.length > 240) out.removeChild(out.firstChild); out.scrollTop = out.scrollHeight; }
const conOpen = () => !!(con && con.classList.contains('on'));
function toggleConsole(force) {
    if (!con) buildConsole(); const want = force == null ? !conOpen() : force; if (want === conOpen()) return;
    if (want) { if (ncOn()) noclipOff(); if (W$.fr && W$.fr.closeSheet) W$.fr.closeSheet();   // opened from the phone's extras sheet: the sheet goes, or it covers EXIT once noclip starts (review A7-06)
        con.classList.add('on'); con.querySelector('input').focus({ preventScroll: true }); sound('key'); unlock('dev_mode'); }
    else { con.classList.remove('on'); con.querySelector('input').blur(); stopLive(); }
}
function conRun(line) {
    conPrint('> ' + line, 'c'); const a = line.split(/\s+/), name = a[0].toLowerCase(), args = a.slice(1), f = CMD[name];
    if (!f) { conPrint(`unknown command: ${name}. Type help.`); return; }
    try { const r = f(args); if (r != null && r !== '') conPrint(r); } catch (e) { conPrint('that command failed: ' + (e && e.message || e)); }
}
const STAGE_NAMES = ['THE OVERLOOK', 'THE CITY', 'THE CAMPUS', 'THE STUDIO', 'PRESS START'];
function fpsLine() {
    const s = W$.stats(); if (!s.n) return 'no frames sampled yet (the render loop is paused or the tab is in the background)';
    const f = v => v.toFixed(1);
    return `frame p50 ${f(s.p50)} ms (${Math.round(1000 / Math.max(0.1, s.p50))} fps), p95 ${f(s.p95)} ms | cpu p50 ${f(s.cpu50)} ms, p95 ${f(s.cpu95)} ms | ${s.n} frames | ${s.info.calls} draw calls, ${(s.info.triangles / 1000).toFixed(1)}k triangles | tier ${W$.tier}`;
}
function stopLive() { if (conLive) { clearInterval(conLive); conLive = 0; } }
const CMD = {
    help() { return ['help           this list', 'fps            frame time, cpu time, draw calls (fps live keeps updating, fps off stops)', 'time <0 to 1>   time of day, 0 day, 0.5 dusk, 1 night',
        'theme day|night  switch the theme', 'noclip         a free camera: WASD move, shift fast, space and C up and down, drag to look, Esc to leave', 'stage <0 to 4>  go to a stage',
        'birds          the bird hunt count', 'fog <value>     fog density (the current value if you leave it off)', 'credits        the faculty credits on this page', 'sound [on|off]  the sound layer',
        'volume <0 to 100>  master volume', 'eggs [reset]     the achievements you have', 'livery <name>   paint your auto', 'clear          clear this screen', 'exit           close the console'].join('\n'); },
    fps(a) {
        if (a[0] === 'off') { stopLive(); return 'live frame stats off'; }
        if (a[0] === 'live') { stopLive(); const out = con.querySelector('.eg-con-out'), d = document.createElement('div'); d.className = 'm'; out.appendChild(d); const tick = () => { d.textContent = fpsLine(); }; tick(); conLive = setInterval(tick, 500); return 'live frame stats on (fps off to stop)'; }
        return fpsLine();
    },
    time(a) { const t0 = W$.night(); if (a[0] == null) return `time ${t0.toFixed(2)} (${t0 < 0.25 ? 'day' : t0 < 0.6 ? 'dusk' : 'night'})`; const v = parseFloat(a[0]); if (!(v >= 0 && v <= 1)) return 'give a number from 0 to 1'; W$.setNight(v); return `time ${v.toFixed(2)} (${v < 0.25 ? 'day' : v < 0.6 ? 'dusk' : 'night'})`; },
    theme(a) { const v = (a[0] || '').toLowerCase(); if (v !== 'day' && v !== 'night') return `theme is ${light() ? 'day' : 'night'}. Use: theme day or theme night`; if ((v === 'day') !== light()) { const t = document.getElementById('globalThemeToggle'); if (t) t.click(); else W$.setTheme(v === 'night', false); } return `theme ${v}`; },   // the site's switch: saved for every page, and the header and footer follow
    noclip() { if (ncOn()) { noclipOff(); return 'noclip off'; } const r = noclipOn(); return r === true ? 'noclip on: WASD move, shift fast, space and C up and down, drag to look, Esc to leave' : r; },
    stage(a) { if (!idle()) return 'a game is running: leave it first'; if (a[0] == null) return `stage ${W$.stage}: ${STAGE_NAMES[W$.stage]}`; const n = parseInt(a[0], 10); if (!(n >= 0 && n <= 4)) return 'give a stage from 0 to 4'; const h = holds[n]; W$.goTo((h[0] + h[1]) / 2, false); return `going to stage ${n}: ${STAGE_NAMES[n]}`; },       // the page jumps and the world's own spring flies the camera there: a smooth page scroll on top would smooth it twice
    birds() { const h = W$.hunt; const flock = W$.birds ? W$.birds.n : 0; if (!h) return `the bird hunt is not loaded (the flock has ${flock} birds)`; return `hunt count ${h.kills}, ${S.birds || 0} birds brought down on this device, flock of ${flock}`; },
    fog(a) { const G = W$.G; if (!G || !G.uFogDen) return 'no fog uniform in this world'; if (a[0] == null) return `fog density ${G.uFogDen.value.toFixed(4)}, haze ${G.uHaze ? G.uHaze.value.toFixed(2) : 'none'}`;
        if (a[0] === 'reset') { W$.setNight(W$.night()); return `fog reset to ${G.uFogDen.value.toFixed(4)}`; } const v = parseFloat(a[0]); if (!(v >= 0 && v <= 0.05)) return 'give a density from 0 to 0.05, or reset'; G.uFogDen.value = v; return `fog density ${v} (a theme change resets it, or type fog reset)`; },
    credits() { const li = [...document.querySelectorAll('.credits li')]; if (!li.length) return 'no credits found on this page'; const h = document.querySelector('.credits .cr-h'), n = document.querySelector('.credits .cr-note');
        return [h ? h.textContent : 'CREDITS'].concat(li.map(x => `${x.querySelector('b').textContent}: ${x.querySelector('span').textContent}`), n ? [n.textContent] : []).join('\n'); },
    clear() { con.querySelector('.eg-con-out').textContent = ''; stopLive(); return ''; },
    exit() { toggleConsole(false); return ''; },
    sound(a) { const s = W$.sound; if (!s || !s.supported) return 'sound is not available here'; const v = (a[0] || '').toLowerCase();
        if (v === 'on' || v === 'off') s.toggle(v === 'on'); else if (v) return 'use sound on or sound off'; else s.toggle(); syncSound(); return s.on ? `sound on, volume ${Math.round(s.volume * 100)}` : 'sound off'; },
    volume(a) { const s = W$.sound; if (!s) return 'sound is not available here'; if (a[0] == null) return `volume ${Math.round(s.volume * 100)}`; const v = parseFloat(a[0]); if (!(v >= 0 && v <= 100)) return 'give a number from 0 to 100'; s.volume = v / 100; syncSound(); return `volume ${Math.round(v)}`; },
    eggs(a) { if (a[0] === 'reset') { resetAll(); return 'achievements cleared on this device'; } const g = TABLE.filter(x => has(x.id)).map(x => x.name); return `${g.length} of ${TABLE.length} unlocked${g.length ? ': ' + g.join(', ') : ''}. 1UP banked: ${S.oneUp ? 'yes' : 'no'}. Livery: ${livery()}`; },
    livery(a) { const n = (a[0] || '').toLowerCase().replace(/\s+/g, '_'); if (!n) return 'liveries: ' + LIVERIES.map(l => `${l.name}${liveryUnlocked(l.id) ? '' : ' (locked)'}`).join(', ') + `. Current: ${livery()}`;
        const L = LIVERIES.find(l => l.id === n || l.name.toLowerCase() === n); if (!L) return 'no such livery'; return setLivery(L.id) ? `livery ${L.name}` : `${L.name} is locked`; }
};

const nc = { on: false, pos: new V3(), yaw: 0, pitch: 0, keys: new Set(), drag: null, hud: null, pad: null, x: null };
const ncOn = () => nc.on;
const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _f = new V3(), _r = new V3();
function noclipOn() {
    if (W$.mode) return 'noclip is not available while a game is running';
    if (W$.camHook) return 'the camera is in use by another view. Leave the studio viewport first';
    toggleConsole(false);
    camera.updateMatrixWorld(); _e.setFromQuaternion(camera.quaternion, 'YXZ'); nc.yaw = _e.y; nc.pitch = _e.x; nc.pos.copy(camera.position);
    nc.on = true; nc.keys.clear(); W$.mode = 'noclip'; W$.camHook = ncHook; document.body.classList.add('eg-fly', 'eg-mode'); document.body.classList.toggle('eg-touch', coarse);
    if (!nc.hud) { nc.hud = el('div', 'eg-nctag eg-ui', '<b>NOCLIP</b> &nbsp; WASD MOVE &nbsp; SHIFT FAST &nbsp; SPACE AND C UP DOWN &nbsp; DRAG LOOK &nbsp; ESC EXIT');
        nc.pad = el('div', 'eg-ncpad eg-ui', ['f:up', 'l:left', 'r:right', 'b:down'].map(s => { const [k, i] = s.split(':'); return `<button type="button" data-k="${k}" aria-label="Move ${i === 'up' ? 'forward' : i === 'down' ? 'back' : i}">${svg(i)}</button>`; }).join(''));
        if (coarse) nc.hud.innerHTML = '<b>NOCLIP</b> &nbsp; DRAG TO LOOK, EXIT TO LEAVE';     // a phone has no keys: the tag says what a thumb does, and it fits a 360 px screen
        nc.x = el('button', 'eg-ncx eg-ui', 'EXIT'); nc.x.type = 'button'; nc.x.addEventListener('click', noclipOff);
        nc.pad.querySelectorAll('button').forEach(b => { const k = b.dataset.k; b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); try { b.setPointerCapture(e.pointerId); } catch (x) {} nc.keys.add('pad' + k); b.classList.add('on'); });
            const off = () => { nc.keys.delete('pad' + k); b.classList.remove('on'); }; b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off); }); }
    return true;
}
function noclipOff() {
    if (!nc.on) return; nc.on = false; nc.keys.clear(); nc.drag = null;
    if (W$.camHook === ncHook) W$.camHook = null; if (W$.mode === 'noclip') W$.mode = null; document.body.classList.remove('eg-fly', 'eg-touch');
    camera.fov = W$.view().fov; camera.updateProjectionMatrix();
}
function ncHook(cam, dt) {
    dt = Math.min(dt, 0.05); const k = nc.keys, fast = k.has('shift') ? 3 : 1, sp = 14 * fast * dt;
    _e.set(nc.pitch, nc.yaw, 0); cam.quaternion.setFromEuler(_e); _f.set(0, 0, -1).applyQuaternion(cam.quaternion); _r.set(1, 0, 0).applyQuaternion(cam.quaternion);
    if (k.has('w') || k.has('padf')) nc.pos.addScaledVector(_f, sp); if (k.has('s') || k.has('padb')) nc.pos.addScaledVector(_f, -sp);
    if (k.has('d') || k.has('padr')) nc.pos.addScaledVector(_r, sp); if (k.has('a') || k.has('padl')) nc.pos.addScaledVector(_r, -sp);
    if (k.has(' ') || k.has('e')) nc.pos.y += sp; if (k.has('c') || k.has('q')) nc.pos.y -= sp;
    cam.position.copy(nc.pos); cam.clearViewOffset();
}
const NCKEYS = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', Space: ' ', KeyE: 'e', KeyC: 'c', KeyQ: 'q', ShiftLeft: 'shift', ShiftRight: 'shift', ArrowUp: 'w', ArrowDown: 's', ArrowLeft: 'a', ArrowRight: 'd' };
window.addEventListener('keydown', e => { if (!nc.on || typing(e)) return; const k = NCKEYS[e.code]; if (k) { e.preventDefault(); nc.keys.add(k); } }, true);
window.addEventListener('keyup', e => { const k = NCKEYS[e.code]; if (k) nc.keys.delete(k); }, true);
window.addEventListener('blur', () => nc.keys.clear());
window.addEventListener('pointerdown', e => { if (!nc.on || isUI(e.target)) return; nc.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; }, true);
window.addEventListener('pointermove', e => { if (!nc.on || !nc.drag || e.pointerId !== nc.drag.id) return; nc.yaw -= (e.clientX - nc.drag.x) * 0.0032; nc.pitch = clamp(nc.pitch - (e.clientY - nc.drag.y) * 0.0032, -1.5, 1.5); nc.drag.x = e.clientX; nc.drag.y = e.clientY; }, { capture: true, passive: true });
window.addEventListener('pointerup', e => { if (nc.drag && e.pointerId === nc.drag.id) nc.drag = null; }, true);
let zoneTaps = [];
{ const fz = document.querySelector('html.five #fr-zone'), z = (fz && fz.closest('li')) || document.querySelector('.hud.tl');
  if (z) { z.style.webkitUserSelect = 'none'; z.style.userSelect = 'none'; }     // five quick taps would otherwise select a word of "You are at"
  if (z) z.addEventListener('pointerup', e => { if (e.target.closest('button')) return; const n = performance.now(); zoneTaps = zoneTaps.filter(t => n - t < 2800); zoneTaps.push(n); if (zoneTaps.length >= 5) { zoneTaps = []; toggleConsole(true); } }); }

let faulted = false;
function frame(dt, time, p, stage) {
    document.body.classList.toggle('eg-mode', !!W$.mode);
    if (!city) buildCity();
    for (const q of pops) updatePop(q);
    stepSpeed(p);
    if (jump && rigG) { jump.t += dt; const k = jump.t / 0.72; if (k >= 1) { rigG.position.y = jump.y0; jump = null; } else rigG.position.y = jump.y0 + jump.h * 4 * k * (1 - k); }
    if (lanternEgg) { lanternEgg.t += dt * 1000; if (lanternEgg.t > lanternEgg.ms) { lanternEgg = null; if (bulbM) bulbM.visible = true; if (haloS) haloS.visible = true; } }
    if (lanternPts.pts.visible) { let live = false; const now = W$.G.uTime.value; for (let i = 0; i < lanternPts.n; i++) if (now - lanternPts.birth[i] < 11.5) live = true; if (!live) lanternPts.pts.visible = false; }
    stepBlinks(dt); stepSteam(dt); stepCop(dt, time); stepRainbow(dt);
    if (hoverDirty) {          // the cursor says what is clickable
        hoverDirty = false; let hot = false;
        if (idle() && lastTarget && !isUI(lastTarget)) { hot = !!pickTap(lastX, lastY) || HOLDS_T.some(h => { try { return h.on() && h.hit(lastX, lastY); } catch (e) { return false; } }); }
        document.documentElement.classList.toggle('eg-hot', hot);
    }
}
W$.after.push((dt, time, p, stage) => { if (faulted) return; try { frame(dt, time, p, stage); } catch (e) { faulted = true; console.warn('eggs: stopped after an error', e); } });

updateCount(); syncSound();
W$.eggs = {
    holdToasts, oneToast, unlock, has, list() { return TABLE.map(a => ({ id: a.id, name: a.name, hint: a.hint, done: a.done, unlocked: !!S.u[a.id], at: S.u[a.id] || null })); },
    onUnlock(fn) { if (typeof fn === 'function') listeners.push(fn); return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; },
    livery, setLivery, paint, liveries() { return LIVERIES.map(l => Object.assign({ unlocked: liveryUnlocked(l.id), current: l.id === livery() }, paint(l.id), { name: l.name, by: l.by })); },
    get oneUps() { return S.oneUp || 0; }, useOneUp, count, total: TABLE.length, open: openPanel, close: closePanel, toast,
    console: { open: () => toggleConsole(true), close: () => toggleConsole(false), toggle: () => toggleConsole(), run: conRun },
    reset: resetAll,
    debug: {
        set(o) { Object.assign(DBG, o); return Object.assign({}, DBG); },
        targets() {          // what can be clicked right now, with where to click, for the harness
            const r = [];
            for (const t of TAPS) { try { if (t.on() && t.center) { const c = t.center(); if (c) r.push({ id: t.id, x: Math.round(c[0]), y: Math.round(c[1]), label: t.label ? t.label() : undefined }); } } catch (e) {} }
            for (const h of HOLDS_T) { try { if (h.on() && h.center) { const c = h.center(); if (c) r.push({ id: h.id, x: Math.round(c[0]), y: Math.round(c[1]), hold: true }); } } catch (e) {} }
            return r;
        },
        state() { return { cop: cop.state, copT: +cop.t.toFixed(2), vmin: cop.v.length && cop.state !== 'off' ? Math.min(...cop.v.map(t => t.egW)) : null, vmax: cop.v.length && cop.state !== 'off' ? Math.max(...cop.v.map(t => t.egW)) : null,
            stopped: cop.state !== 'off' ? cop.v.filter(t => t.egW < 0.05).length : 0, copV: cop.v.length, rainbow: rainbow.t >= 0 ? +rainbow.t.toFixed(2) : null, rainbowA: +rainbow.m.uniforms.uA.value.toFixed(2), steam: steamFx.t >= 0 ? +steamFx.t.toFixed(2) : null,
            lantern: !!lanternEgg, lanternPts: lanternPts.pts.visible, jump: !!jump, ortho: VIEWS[ortho.i], orthoW: +ortho.w.toFixed(2), hook: W$.camHook === orthoHook ? 'ortho' : W$.camHook === ncHook ? 'noclip' : W$.camHook ? 'other' : null,
            noclip: nc.on, console: conOpen(), panel: panelOpen(), passes: run.passes, blinks: blinks.length, pops: pops.length, city: !!city, murals: city ? city.murals.length : 0, chai: city ? city.chai.length : 0, arcade: city ? city.arcade.length : 0,
            hero: !!heroG, rig: !!rigG, lamp: !!lampG, fall: !!fallMesh, kinds: S.kinds.slice(), birds: S.birds, oneUp: S.oneUp, faulted, toastQ: toastQ.length, toastOn: toastEl.classList.contains('on'), zoneTaps: zoneTaps.length }; },
        event(d) { onGameEvent(d); },
        bank() { return bankOneUp(); },
        press(code) { const e = new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true }); window.dispatchEvent(e); },
        pose() { return { pos: camera.position.toArray().map(v => +v.toFixed(3)), fov: +camera.fov.toFixed(4) }; },
        pick(x, y) { const t = pickTap(x, y); return t ? t.id : null; },
        copDump() {          // the cop's own view of each vehicle it drives (the harness measures the drawn positions; this says why)
            const K = W$.cityKit; return cop.byLoop.map((list, li) => { const lp = K.loops[li], s = list.slice().sort((a, b) => a.egU - b.egU);
                return s.map((t, j) => { const b = s[(j + 1) % s.length]; return { k: t.k.replace('veh_', ''), u: +t.egU.toFixed(1), r: +t.egR.toFixed(2), v0: t.egV0, w: +t.egW.toFixed(2), seg: t.egP && t.egP.seg, over: +(mod(b.egU - t.egU, lp.L) - needGap(t, b, lp)).toFixed(2), run: t.egRun && t.egRun.map(x => x ? 1 : 0).join('') }; }); }); },
        copLines() { return cop.lines.map(l => l.slice()); },
        steamAt(x, y, z) { if (!city) return false; steam(city.info.root.localToWorld(new V3(x, y, z))); return true; },
        boards() { return city ? { arcade: city.arcade.map(a => ({ text: a.text, side: a.side, quad: a.quad })), chai: city.chai.map(a => ({ kind: a.kind, text: a.text, side: a.side, quad: a.quad })), bills: city.bills.map(a => ({ text: a.text, quad: a.quad })), murals: city.murals.map(a => ({ side: a.side, quad: a.quad, cup: a.cup })) } : null; },
        passes: () => run.passes, resetSpeed() { run.last = null; run.passes = 0; }
    }
};
})();
