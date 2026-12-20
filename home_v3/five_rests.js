(function () {
'use strict';
const W$ = window.__homeWorld;
if (!W$ || !W$.fr) return;
const F = W$.fr, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

const back = $('#fr-back'); let open = null, opener = null, onClose = null;
function closeNow(ev) { if (!open) return; open.classList.remove('on'); back.classList.remove('on'); document.documentElement.classList.remove('fr-open'); open = null; if (onClose) { onClose(); onClose = null; }
    const o = opener; opener = null; if (!o || !o.focus) return;
    if (ev && ev.type === 'popstate') setTimeout(() => { if (!open && o.isConnected) o.focus({ preventScroll: true }); }, 0); else o.focus({ preventScroll: true }); }
function show(el, from, then) { if (open) closeNow(); open = el; opener = from || null; onClose = then || null; el.classList.add('on'); back.classList.add('on'); document.documentElement.classList.add('fr-open'); el.scrollTop = 0; try { history.pushState({ frSheet: 1 }, ''); } catch (e) {} const x = el.querySelector('[data-close]'); if (x) x.focus({ preventScroll: true }); }
function close() { if (!open) return; if (history.state && history.state.frSheet) history.back(); else closeNow(); }
window.addEventListener('popstate', closeNow);
back.addEventListener('click', close);
$$('[data-close]').forEach(b => b.addEventListener('click', close));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && open) close(); });
const tabbable = el => [...el.querySelectorAll('a[href], button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])')].filter(x => x.getClientRects().length && getComputedStyle(x).visibility !== 'hidden');
document.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || !open) return; const a = document.activeElement; if (a && a.closest && a.closest('#apply-popup, .eg-back, .eg-con')) return;
    const f = tabbable(open); if (!f.length) return; const i = f.indexOf(a);
    if (e.shiftKey ? i <= 0 : (i < 0 || i === f.length - 1)) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus({ preventScroll: true }); }
});
F.closeSheet = () => { opener = null; close(); };

$$('.fr-rail a').forEach(a => a.addEventListener('click', e => { e.preventDefault(); F.go(+a.dataset.go, true); }));
$$('[data-do="next"]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); F.go(F.at() + 1, true); }));
$$('[data-sheet="faculty"]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); show($('#fr-sheet-faculty'), b); }));

const PROG = {
    bsc: { name: 'B.Sc. Game Design', line: '3 years. After Class 12. 20 seats.', apply: 'Apply for B.Sc.', see: 'course-bsc.html' },
    bdes: { name: 'B.Des. Game Design', line: '4 years. After Class 12. 20 seats.', apply: 'Apply for B.Des.', see: 'course-bdes.html' },
    mdes: { name: 'M.Des. Game Design', line: '8 semesters, 2 years. After a degree in design, arts or technology. 20 seats.', apply: 'Apply for M.Des.', see: 'course-mdes.html' },
    pgdp: { name: 'PGDP Game Design', line: "5 semesters, 15 months. After any bachelor's degree. 20 seats.", apply: 'Apply for PGDP', see: 'course-pgdp.html' }
};
const islands = {}; (W$.prog || []).forEach(P => { islands[P.name] = new W$.THREE.Vector3(P.x, P.y + P.a * 0.1, P.z); });
$$('[data-prog]').forEach(b => b.addEventListener('click', e => {
    const P = PROG[b.dataset.prog]; if (!P) return; e.preventDefault();
    $('#fr-t-prog').textContent = P.name; $('#fr-prog-line').textContent = P.line; $('#fr-prog-apply').textContent = P.apply; $('#fr-prog-see').href = P.see;
    F.turnTo(islands[b.dataset.prog] || null);
    show($('#fr-sheet-prog'), b, () => F.turnTo(null));
}));

const playLabel = () => { try { const c = JSON.parse(sessionStorage.getItem('iidea_road_cp')); if (c && c.period >= 2) return `Carry on, Period ${c.period}`; } catch (e) {} return 'Play Road to iIDEA'; };
const plays = $$('[data-do="play"]'), syncPlay = () => plays.forEach(b => { if (b.getAttribute('aria-busy') !== 'true') b.textContent = playLabel(); });
window.addEventListener('iidea:cp', syncPlay); syncPlay();
plays.forEach(b => { b.addEventListener('click', async () => {
    if (b.getAttribute('aria-busy') === 'true') return;
    b.setAttribute('aria-busy', 'true'); b.textContent = 'Loading'; F.loadAll();
    const left0 = Math.max(1, F.assetsLeft()); let last = -1, lastT = performance.now();
    const line = setInterval(() => { const R = W$.runner, w = !R || W$.city().state === 'loading' ? 1 - F.assetsLeft() / left0 : 1, pct = Math.round(Math.max(0, w) * 40 + (R && R.loadPct ? R.loadPct() : 0) * 60), now = performance.now();
        if (pct !== last) { last = pct; lastT = now; } b.textContent = now - lastT > 20000 ? 'Still loading' : `Loading ${pct}%`; }, 300);
    for (let i = 0; i < 240 && (!W$.runner || W$.city().state === 'loading'); i++) await new Promise(r => setTimeout(r, 250));   // on a phone the street and the game's code come on this tap
    const R = W$.runner; if (!R) { clearInterval(line); b.removeAttribute('aria-busy'); b.textContent = 'Try again'; return; }
    F.goLive(); try { await R.start(); } catch (e) { console.error('play', e); }
    clearInterval(line);
    b.removeAttribute('aria-busy'); b.textContent = R.state() === 'idle' ? 'Try again' : playLabel();
    if (R.state() !== 'idle') setTimeout(() => { b.textContent = playLabel(); }, 600);
}); });

const handle = $('#fr-handle'), cut = $('#fr-cut'), view = $('#fr-view'), sec3 = $('#how-we-teach'), splitB = $$('[data-split]');
const viewAt = () => { const d = $('.fr-dock').getBoundingClientRect(); return `translate3d(${S.x0 + 8}px, ${Math.round(d.top - 50)}px, 0)`; };
const S = { on: false, mode: 'clay', last: 'clay', x: 0, want: 0, x0: 0, y0: 0, y1: 0, W: 0, moved: false };
function measure() {
    const land = innerWidth > innerHeight, words = sec3.querySelector('.fr-sup').getBoundingClientRect(), row = $('.fr-act[data-i="3"]').getBoundingClientRect(), cta = $('.fr-cta').getBoundingClientRect();
    S.W = innerWidth; S.x0 = land ? Math.round(words.right > 0 ? sec3.querySelector('.fr-w').getBoundingClientRect().right - 56 : 340) : 0;
    S.y0 = land ? 0 : Math.round(words.bottom + 18); S.y1 = W$.view().H;
    if (!S.moved) S.want = S.x0 + (S.W - S.x0) * 0.44; S.want = clamp(S.want, S.x0, S.W);
}
function place() { handle.style.transform = `translate3d(${S.x.toFixed(1)}px, 0, 0)`; cut.style.transform = `translate3d(${S.x.toFixed(1)}px, 0, 0)`; }
const showSplit = () => { handle.classList.toggle('on', S.on && S.mode !== 'lit'); if (S.on) cut.style.opacity = S.mode === 'lit' ? 0 : 1; };
function mode(m) { S.mode = m; if (m !== 'lit') S.last = m; splitB.forEach(b => b.classList.toggle('on', b.dataset.split === m)); if (m === 'lit') S.want = S.x0; else if (S.want < S.x0 + 40) S.want = S.x0 + (S.W - S.x0) * 0.44; showSplit(); }
splitB.forEach(b => b.addEventListener('click', () => mode(b.dataset.split)));
handle.addEventListener('pointerdown', e => { handle.setPointerCapture(e.pointerId); S.drag = e.pointerId; S.moved = true; if (S.mode === 'lit') mode(S.last); });
handle.addEventListener('pointermove', e => { if (S.drag !== e.pointerId) return; S.want = S.x = clamp(e.clientX, S.x0, S.W); place(); });
const end = e => { if (S.drag === e.pointerId) S.drag = null; }; handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end);
handle.addEventListener('keydown', e => { const d = e.key === 'ArrowLeft' ? -24 : e.key === 'ArrowRight' ? 24 : 0; if (!d) return; e.preventDefault(); S.moved = true; if (S.mode === 'lit') mode(S.last); S.want = clamp(S.want + d, S.x0, S.W); });
W$.after.push(dt => { if (!S.on) return; if (S.drag == null && Math.abs(S.want - S.x) > 0.2) { S.x += (S.want - S.x) * (1 - Math.exp(-dt * 12)); place(); } });
F.frameRect = () => S.y1 > S.y0 ? { left: S.x0, top: S.y0, width: S.W - S.x0, height: S.y1 - S.y0 } : null;   // where a flat view of the palace should sit (the Ortho secret)
F.band = e => { const w = (S.x - S.x0) * Math.min(1, e * 1.2); if (S.mode === 'lit' || w < 2 || !S.y1) return null; return { x0: S.x0, y0: S.y0, y1: S.y1, n: 2, cuts: [S.x0 + w], wireOnly: S.mode === 'wire' }; };

let moved = false;
const lay = () => { place(); cut.style.top = S.y0 + 'px'; cut.style.height = (S.y1 - S.y0) + 'px'; view.style.transform = viewAt(); }, refit = () => { measure(); lay(); };
const onWords = i => {
    if (i > 0 && !moved) { moved = true; $$('[data-do="next"]').forEach(b => b.remove()); }
    const on = i === 3; S.on = on; view.classList.toggle('on', on);
    if (on) { measure(); if (S.x < S.x0) S.x = S.x0; S.x = S.moved || !F.isLive() ? S.want : S.x0; lay(); splitB.forEach(b => b.classList.toggle('on', b.dataset.split === S.mode)); }
    else cut.style.opacity = 0;
    showSplit();
    if (open && i >= 0 && i !== 2 && open.id === 'fr-sheet-prog') close();
};
F.onWords = onWords;
window.addEventListener('resize', () => { if (S.on) refit(); });
if (F.at() === 3) onWords(3);
{ let wasLive = F.isLive(); W$.after.push(() => { if (wasLive || !F.isLive()) return; wasLive = true; if (S.on) refit(); }); }

function syncDay() { if (window.__FRC) window.__FRC.still(F.at()); }
syncDay(); new MutationObserver(syncDay).observe(document.body, { attributes: true, attributeFilter: ['class'] });
const row = id => $(id + ' b');
function fillMenu() {
    const z = document.getElementById('hud-stage'); $('#fr-zone').textContent = z ? z.textContent : '';
    const birds = $('.bh-count b'); $('#fr-birds').textContent = birds ? birds.textContent : '000';
    const n = $('.eg-count'); row('#fr-trophies').textContent = n ? n.textContent : '';
    const sr = $('#fr-sound-row'), snd = W$.sound; if (!snd || !snd.supported) sr.style.display = 'none'; else row('#fr-sound').textContent = snd.on ? 'On' : 'Off';
}
$('#fr-menu').addEventListener('click', e => { fillMenu(); show($('#fr-sheet-menu'), e.currentTarget); });
$('#fr-sound').addEventListener('click', () => { if (W$.sound) W$.sound.toggle(); fillMenu(); });
$('#fr-trophies').addEventListener('click', () => { F.closeSheet(); const t = $('.eg-dock .eg-trophy'); if (W$.eggs && W$.eggs.open) W$.eggs.open($('#fr-menu')); else if (t) t.click(); });

const note = $('#fr-note'); let noteT = 0;
const countEl = $('.bh-count b');
{ window.__frUp = true; const E = window.__FRC && window.__FRC.early; if (E) { E.removeAttribute('aria-busy'); E.click(); } }   // a tap that came before this file
const slotFree = () => { for (const e of document.querySelectorAll('.eg-snd-ask, .eg-toast')) if (e.getClientRects().length && (e.classList.contains('on') || +getComputedStyle(e).opacity > 0.01)) return false; return true; };
let noteWait = 0, noteSince = 0; const sideways = matchMedia('(orientation: landscape) and (max-height: 500px)');
function noteTry() {
    if (!note.classList.contains('on') && (!slotFree() || W$.stage === 3 || (W$.stage === 4 && sideways.matches))) { if (performance.now() - noteSince > 6000) { clearInterval(noteWait); noteWait = 0; } return; }
    clearInterval(noteWait); noteWait = 0; note.classList.add('on'); clearTimeout(noteT); noteT = setTimeout(() => note.classList.remove('on'), 3000);
}
W$.after.push(() => { if (note.classList.contains('on') && (W$.stage === 3 || (W$.stage === 4 && sideways.matches))) { clearTimeout(noteT); note.classList.remove('on'); } });
if (countEl) new MutationObserver(() => { const v = countEl.textContent; if (v === '000') return; note.textContent = 'BIRDS ' + v; noteSince = performance.now(); noteTry(); if (!note.classList.contains('on') && !noteWait) noteWait = setInterval(noteTry, 150); }).observe(countEl, { childList: true, characterData: true, subtree: true });
})();
