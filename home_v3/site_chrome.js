/* The site's real header, full screen menu, footer and Apply popup on the 3D home (plan: HOME_HEADER_FOOTER_PLAN.md).
   components.js builds them, as on every other page. This file does for the home what initHeader() in assets/js/main.js does
   for the others, on a page with no Barba and no ScrollTrigger, and joins the site's theme to the world's.
   Keep the menu in step with initHeader() in main.js, lines 1016 to 1244 on 2026-11-07: the burger timeline, the 100vh resize
   before the particles start, the item stagger, the hover targets and the first tap submenu rule (CLAUDE.md 5.5). */
(function () {
'use strict';
const UP = '';                          // the preview sits one folder down; the build turns this into '' for the server
const SITE_V = '20261221seminar2';          // the other pages' asset version, so popup.js and nav-canvas.js share their cache; the build writes its own
const V = '20261107chrome';                      // this file's own sheets; the build writes the home's version
const GSAP = 'https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js';   // the same file the other pages load
const D = document, B = D.body, H = D.documentElement;
const $ = s => D.querySelector(s), $$ = s => [...D.querySelectorAll(s)];
const header = $('.site-header'); if (!header) return;
const trigger = $('.menu-trigger'), overlay = $('.menu-overlay'), FIVE = H.classList.contains('five');
const world = () => window.__homeWorld || null;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const plainClick = e => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

const FIX_CSS = `
/* G02 (A10-01): the closed menu is not on screen, so it is not in the Tab order or the accessibility tree either. menu-open goes once the close has run (closeMenu) */
body:not(.menu-open) .menu-overlay { visibility: hidden; }
/* G02 (A2-01, A2-07): where the menu can be taller than the screen, its column scrolls on its own and holds the flick (the page under it never moves).
   An upright phone: the centred list itself scrolls, inside the space under the header, so it never runs up behind the header (Home did, with a submenu open)
   and the particles behind it stay put. Where it fits it is exactly as tall as before and sits exactly where it did */
@media (max-width: 768px) {
  .menu-nav { max-height: 100%; overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; justify-content: flex-start !important; }
}
/* a short screen, a phone on its side: no NAVIGATION bar inside the header (A2-09); rows sized by the height, every row and sub row 44 px to the touch */
@media (max-height: 500px) {
  .menu-header-bar { display: none !important; }
  .menu-content-grid { padding-bottom: 4px !important; }
  .menu-nav { gap: 0 !important; }
  .menu-item { min-height: 44px !important; padding-top: 0 !important; padding-bottom: 0 !important; display: flex !important; align-items: center !important; }
  .submenu-item { min-height: 44px !important; padding-top: 0 !important; padding-bottom: 0 !important; }
}
/* the desktop layout on a short screen: the whole two column grid scrolls, starting under the header so nothing scrolls behind its switch and Apply.
   100dvh: it ends above a phone's own bar, not under it. The list is centred by its outer rows' margins, which stop at the top when it overflows */
@media (max-height: 500px) and (min-width: 769px) {
  .menu-content-grid { margin-top: var(--chrome-h, 80px); height: calc(100% - var(--chrome-h, 80px)); max-height: calc(100dvh - var(--chrome-h, 80px)); padding-top: 4px !important; overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; }
  .menu-item { font-size: clamp(16px, 6.5vh, 26px) !important; }
}
/* G02: a programme's sheet stays open under the Apply popup it opened (Back closes the popup, then the sheet), so the popup stands above it */
html.fr-open body .apu-root { z-index: 2103; }
/* G04 (A2-03, A2-05, A2-06, A12-02, A12-05): the Apply popup on a phone, upright or on its side. Its card is taller than the screen there, so the
   header with the cross stays at the top of the card while the form scrolls under it. It takes the card's ground only once the form has moved
   (chrome-stuck, watchPopup), so the popup looks as before until then. The extra 12 px under it is taken back by its margin: nothing moves */
@media (max-width: 768px), (max-height: 500px) {
  html:root body .apu-header { position: sticky; top: 0; z-index: 3; padding-bottom: 12px; margin-bottom: -12px; }
  html:root body .apu-card.chrome-stuck .apu-header { background: rgb(8, 10, 24); box-shadow: 0 1px 0 rgba(0, 255, 204, 0.18); }
  html:root body:not(.game-mode) .apu-card.chrome-stuck .apu-header { background: #fff; box-shadow: 0 1px 0 rgba(67, 97, 238, 0.18); }
  html:root body #apu-close { width: 44px; height: 44px; min-height: 44px; margin-left: -8px; }   /* the 8 px it grew come out of the gap, not the title's column */
  /* 44 px to the touch round the step dots and the PDF link, an area nothing draws. popup.js binds no tap to the dots, so one there still does
     nothing; the progress row stands above the form so the area under a dot is the dot's */
  html:root body .apu-progress { z-index: 2; }
  html:root body .apu-dot { position: relative; pointer-events: auto; }
  html:root body .apu-dot::after { content: ''; position: absolute; left: 50%; top: 50%; width: max(100%, 44px); height: max(100%, 44px); transform: translate(-50%, -50%); }
  html:root body .apu-aside a { position: relative; }
  html:root body .apu-aside a::after { content: ''; position: absolute; left: -4px; right: -4px; top: 50%; height: 44px; transform: translateY(-50%); }
}
/* every screen: the badge at 10 px (it was 9) and at full strength by day (3.21 to 1 at 0.75); the hint on the muted token, like the subtitle
   (on the faint one it was 2.56 to 1 by day and 3.31 at night) */
html:root body .apu-badge { font-size: 10px; }
html:root body:not(.game-mode) .apu-badge { opacity: 1; }
html:root body .apu-hint { color: var(--token-text-muted, #8892b0); }
html:root body:not(.game-mode) .apu-hint { color: var(--token-text-muted, #64748b); }
/* 540 and under: the dots' numbers alone (their words are hidden), 20 px apart, so the areas round them meet and never overlap. The buttons at
   10 px (they were 9) with a little less padding and tracking, so Back and Submit Application still share one row at 360 (at 10 px with the old
   padding Submit ran 13 px past the card's edge); a narrower phone puts Submit on its own row rather than cut it */
@media (max-width: 540px) {
  html:root body .apu-step-dots { gap: 20px; }
  html:root body .apu-btn { font-size: 10px; padding: 11px 14px; letter-spacing: 0.14em; }
  html:root body .apu-nav { flex-wrap: wrap; row-gap: 12px; }
}
/* a touch screen: the title takes the focus as the popup opens (watchPopup), and a heading needs no ring */
@media (hover: none) { html:root body #apu-title:focus { outline: none; } }
/* G05 (A4-04, A8-07, A10-05, A12-03, A12-04): the footer's last line at 10 px (it was 9, the switch's word 8) and at full strength. At night the muted
   token reaches 6.5 to 1; by day it reaches only 4.39 on the footer's ground, so by day the line takes the next slate down (7.0 to 1). The column
   titles at full strength: 4.76 by day on white, 6.3 at night. iIDEA keeps its own case inside the upper case line (.ft-case, set below) */
.footer-copy, .footer-credit { font-size: 10px; opacity: 1; }
.footer-theme-btn { font-size: 10px; opacity: 1; }
body:not(.game-mode) .footer-copy, body:not(.game-mode) .footer-credit, body:not(.game-mode) .footer-theme-btn:not(:hover):not(.active) { color: #475569; }
.footer-copy .ft-case { text-transform: none; }
.footer-col-title { opacity: 1; }
/* G05 (A10-05, A2-04, A12-06): the menu's small words at 10 px (count 9, tags 8, the // marker 7). The tags at full strength, on the muted token at
   night (6.5 to 1) and the next slate down by day (6.7 to 1 on the menu's ground, where the token gives 4.2). !important: the hover rules that
   raised them to 0.55 and 0.6 outrank a plain .sub-tag */
.menu-header-count { font-size: 10px; }
.submenu-item::before { font-size: 10px; }
.sub-tag { font-size: 10px; opacity: 1 !important; }
body:not(.game-mode) .sub-tag { color: #475569; }
/* G05 (A2-06, A4-07, A10-08): the header's switch answers a tap 44 px tall, through an area nothing draws; the pill itself is as it was. The pill
   clipped its own children, which would clip the area too, so its track clips them instead, to the same rounded shape */
.game-mode-toggle { position: relative; overflow: visible; }
.game-mode-toggle .gmt-track { overflow: hidden; border-radius: inherit; }
.game-mode-toggle::after { content: ''; position: absolute; left: 0; right: 0; top: 50%; height: max(100%, 44px); transform: translateY(-50%); }
/* and the footer's switch the same way, without growing the bar it sits in (A5-03) */
.footer-theme-btn { position: relative; }
.footer-theme-btn::after { content: ''; position: absolute; left: 0; right: 0; top: 50%; height: max(100%, 44px); transform: translateY(-50%); }
/* G05 (A4-08, A5-03): footer links 44 px wide (Home was 37, Media 38); on a touch screen 44 px tall too (34 over 768 wide), and the header's Apply
   (153x42 on a phone on its side). Only for touch, so a desktop footer keeps its height, and only over 768, where the site's 48 px does not reach */
.footer-link { min-width: 44px; }
@media (pointer: coarse) and (min-width: 769px) {
  .footer-link { min-height: 44px; }
  .site-header .btn-apply { min-height: 44px; }
}
/* G05 (A5-02): a phone on its side over 768 px wide takes the phones' footer (site_chrome.css, max-width 768), where the logo stands in the flow
   above the bottom bar. Centred behind the bar, its tagline ran 25 px through the copyright line at 844x390 */
@media (orientation: landscape) and (max-height: 500px) and (min-width: 769px) {
  .footer-logo-section { position: relative !important; bottom: auto !important; height: auto !important; min-height: 0 !important; display: flex; flex-direction: column; align-items: center; gap: 26px; padding: 36px 0 22px; }
  .footer-mega-logo { position: relative !important; top: auto !important; left: auto !important; transform: none !important; width: 68vw !important; max-width: 360px; }
  .footer-bottom-bar { width: 100%; }
}
/* G05 (A5-12): between 769 and 1023 px the call to apply stands under the links, so the link columns take the full width ("Programs & Academics",
   "Our Instructors" and "Privacy Policy" broke over two lines at 820 and 844); the number never breaks, its note may */
@media (min-width: 769px) and (max-width: 1023.98px) {
  .footer-inner { grid-template-columns: 1fr; }
  .footer-cta-col { width: 100%; }
}
.footer-cta-phone { white-space: nowrap; }
.footer-cta-phone .fcp-note { white-space: normal; }
/* G05 (A10-09): reduced motion, so the line under the header stands still, as it already does on a phone */
@media (prefers-reduced-motion: reduce) { .site-header::after { animation: none; } }
`;
{ const st = D.createElement('style'); st.id = 'site-chrome-fix'; st.textContent = FIX_CSS; D.head.appendChild(st); }

const fix = root => { if (!UP || !root) return; root.querySelectorAll('a[href], img[src]').forEach(e => { const k = e.tagName === 'IMG' ? 'src' : 'href', v = e.getAttribute(k); if (v && !/^([a-z]+:|#|\/|\.\.\/)/i.test(v)) e.setAttribute(k, UP + v); }); };
fix($('my-header')); fix($('my-footer'));
{ const c = $('.footer-copy'); if (c && !c.querySelector('.ft-case')) [...c.childNodes].forEach(n => { if (n.nodeType !== 3 || !/iIDEA/.test(n.data)) return;
    const f = D.createDocumentFragment(); n.data.split(/(iIDEA)/).forEach(s => { if (!s) return; if (s === 'iIDEA') { const b = D.createElement('span'); b.className = 'ft-case'; b.textContent = s; f.appendChild(b); } else f.appendChild(D.createTextNode(s)); }); n.replaceWith(f); }); }

header.classList.add('header--scrolled');
$$('.menu-item').forEach(i => i.classList.toggle('active', /(^|\/)index\.html$/.test(i.getAttribute('href') || '')));

const gmToggle = $('#globalThemeToggle'), ftToggle = $('#footerThemeBtn');
function showTheme() {
    const W = world(); if (W && W.mode) return;
    const gm = !B.classList.contains('light');
    if (B.classList.contains('game-mode') !== gm) B.classList.toggle('game-mode', gm);
    if (gmToggle) { gmToggle.classList.toggle('active', gm); gmToggle.setAttribute('aria-checked', gm); }
    if (ftToggle) ftToggle.classList.toggle('active', gm);
}
if (gmToggle) gmToggle.addEventListener('keydown', e => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault(); e.stopPropagation(); if (!e.repeat) gmToggle.click();
});
new MutationObserver(showTheme).observe(B, { attributes: true, attributeFilter: ['class'] });
requestAnimationFrame(showTheme);          // after components.js has read gameMode in its own first frame
window.addEventListener('themeChanged', e => {
    const dark = !!(e.detail && e.detail.isGameMode);
    if (!(world() && world().setTheme)) B.classList.toggle('light', !dark);      // no world (still loading, or none): the page's own colours follow at once
    if (window.__FRC && window.__FRC.still) window.__FRC.still(window.__FRC.at);   // a phone's still, before or without five_rests.js
});

const holds = new Set(), covers = new Set();
function hold(why, on) {
    if (on) holds.add(why); else holds.delete(why);
    const W = world(); if (W && W.lenis) { if (holds.size) W.lenis.stop(); else if (!W.mode) W.lenis.start(); }
}
function cover(why, on) {
    if (on) covers.add(why); else covers.delete(why);
    const W = world(); if (W) W.covered = covers.size > 0;
}

const layers = [];                  // what is open, in order: 'menu', 'popup' (the popup also opens over the menu, from its Admissions Apply Now)
let ownBack = 0, afterBack = [], popByBack = false, heldY = 0, backFocus = null, baseUrl = '';
const ours = k => !!(history.state && history.state.chrome === k);
function opened(k) { if (layers.includes(k)) return;
    if (!layers.length) { heldY = window.scrollY; baseUrl = location.href; try { history.replaceState(history.state, '', location.pathname + location.search); } catch (e) {} }
    layers.push(k); try { history.pushState({ chrome: k }, '', baseUrl); } catch (e) {} }
function stepBack() { backFocus = D.activeElement; ownBack++; history.back(); setTimeout(() => { if (ownBack) { ownBack = 0; afterBack.splice(0).forEach(f => f()); } }, 800); }   // a popstate that never came must not swallow a real Back later
function closed(k, byBack) { const i = layers.indexOf(k); if (i < 0) return; layers.splice(i, 1); if (!byBack && ours(k)) stepBack(); }
const thenBack = f => { if (ownBack) afterBack.push(f); else f(); };      // after our own step back has landed (menu Home, the logo: their flight)
const settle = () => { if (Math.abs(window.scrollY - heldY) > 1) window.scrollTo({ top: heldY, behavior: 'instant' }); };
window.addEventListener('popstate', e => {
    if (!(history.state && history.state.chrome) && baseUrl) { try { history.replaceState(history.state, '', baseUrl); } catch (x) {} baseUrl = ''; }
    if (ownBack) { ownBack--; e.stopImmediatePropagation(); settle();
        if (backFocus && backFocus.isConnected && (!D.activeElement || D.activeElement === B)) backFocus.focus({ preventScroll: true });
        if (!ownBack) { backFocus = null; const q = afterBack.splice(0); if (q.length) setTimeout(() => q.forEach(f => f()), 0); } return; }   // after the browser's own scroll restore, which follows popstate and would cut a flight short
    const top = layers[layers.length - 1]; if (!top) return;           // a sheet's entry, or nothing of ours: five_rests.js answers it
    e.stopImmediatePropagation(); settle();                            // ours: whatever is under it stays open, and the page where it was
    if (top === 'popup') { popByBack = true; if (window.closeApplyPopup) window.closeApplyPopup(); } else closeMenu(true);
}, true);

const loaded = {};
function script(src) { return loaded[src] || (loaded[src] = new Promise((ok, no) => { const s = D.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error(src)); D.head.appendChild(s); })); }
function sheet(href) { return loaded[href] || (loaded[href] = new Promise(ok => { const l = D.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.onload = l.onerror = () => ok(); D.head.appendChild(l); })); }
let menuP = null, popupP = null;
const needMenu = () => menuP || (menuP = Promise.all([script(GSAP).catch(() => null), script(UP + 'assets/js/nav-canvas.js?v=' + SITE_V).catch(() => null)]).then(setupMenu));
const needPopup = () => popupP || (popupP = Promise.all([sheet('home_v3/site_popup.css?v=' + V), script(UP + 'assets/js/popup.js?v=' + SITE_V)]).then(() => true, () => false));
const popupReady = () => !!window.closeApplyPopup;          // popup.js sets both openApplyPopup and closeApplyPopup
const stub = () => { needPopup().then(ok => { if (ok && window.openApplyPopup && window.openApplyPopup !== stub) window.openApplyPopup(); else location.href = UP + 'admissions.html'; }); };
if (!window.openApplyPopup) window.openApplyPopup = stub;
const whenIdle = f => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 4000 }) : setTimeout(f, 1500));
if (D.readyState === 'complete') whenIdle(() => { needMenu(); needPopup(); });
else window.addEventListener('load', () => whenIdle(() => { needMenu(); needPopup(); }));

const menu = { open: false, ready: false, waiting: false, tl: null, nav: null };
const items = $$('.menu-item'), groups = $$('.menu-item-group'), grid = $('.menu-content-grid'), navBox = $('.menu-nav');
function closeSubs() { groups.forEach(g => { g.classList.remove('submenu-open'); const t = g.querySelector('.has-submenu'); if (t) t.setAttribute('aria-expanded', 'false'); }); }
function setupMenu() {
    if (menu.ready) return; menu.ready = true;
    const g = window.gsap;
    if (g) {
        g.defaults({ ease: 'expo.out', duration: 0.6 });          // the other pages' house defaults (main.js EASE.expo): the grid's fade inherits them
        if (reduced) g.globalTimeline.timeScale(100);           // and their reduced motion: every tween lands at its end at once (CLAUDE.md 4.3); GSAP runs nothing else here
        if (items.length) g.set(items, { y: 12, opacity: 0 });
        menu.tl = g.timeline({ paused: true, onReverseComplete: () => g.set(['.bar-1', '.bar-2'], { clearProps: 'all' }) });
        menu.tl.to('.bar-1', { rotation: 45, y: 5, duration: 0.3, backgroundColor: '#ffffff' }, 0).to('.bar-2', { rotation: -45, y: -5, duration: 0.3, backgroundColor: '#ffffff' }, 0);
    }
    if (D.getElementById('nav-canvas') && window.NavCanvas) menu.nav = new window.NavCanvas('nav-canvas');   // built now, started only when the menu opens
    items.forEach(i => i.addEventListener('mouseenter', () => { if (menu.nav && i.dataset.navTarget) menu.nav.setTarget(i.dataset.navTarget); }));
    const box = $('.menu-nav'); if (box) box.addEventListener('mouseleave', () => { if (menu.nav) menu.nav.setTarget('idle'); });
}
function openMenu() {
    menu.open = true;
    overlay.inert = false; opened('menu'); [navBox, grid].forEach(x => { if (x) x.scrollTop = 0; });     // a list scrolled down last time starts again at Home
    trigger.classList.add('active'); trigger.setAttribute('aria-expanded', 'true'); B.classList.add('menu-open');
    hold('menu', true);
    const g = window.gsap;
    if (!g) { overlay.style.height = '100vh'; cover('menu', true); if (menu.nav) { menu.nav.resize(); menu.nav.start(); } return; }   // no GSAP: the menu still opens, without the animation
    menu.tl.play();
    if (menu.nav) { const h0 = overlay.style.height; overlay.style.height = '100vh'; void overlay.offsetHeight; menu.nav.resize(); overlay.style.height = h0; }
    g.to(overlay, { height: '100vh', duration: 0.7, ease: 'power4.inOut', onStart: () => { if (menu.nav) menu.nav.start(); }, onComplete: () => { if (menu.open) cover('menu', true); } });
    if (grid) g.fromTo(grid, { opacity: 0 }, { opacity: 1, duration: 0.45, ease: 'cubic-bezier(0.2, 0.8, 0.2, 1)', delay: 0.25 });
    if (items.length) g.to(items, { y: 0, opacity: 1, duration: 0.4, stagger: 0.08, ease: 'power3.out', delay: 0.35, overwrite: true, onComplete: () => g.set(items, { clearProps: 'opacity' }) });
}
function closeMenu(byBack) {
    menu.open = false;
    if (overlay.contains(D.activeElement)) trigger.focus({ preventScroll: true });   // focus never stays inside a closed menu (A10-01)
    overlay.inert = true; closed('menu', byBack === true);
    trigger.classList.remove('active'); trigger.setAttribute('aria-expanded', 'false'); closeSubs();
    cover('menu', false); hold('menu', false);
    if (menu.nav) menu.nav.stop();
    const g = window.gsap;
    if (!g) { overlay.style.height = '0'; B.classList.remove('menu-open'); return; }
    menu.tl.reverse();
    if (items.length) g.to(items, { opacity: 0, y: 12, duration: 0.18, overwrite: true, onComplete: () => g.set(items, { y: 12, opacity: 0 }) });
    g.to(overlay, { height: 0, duration: 0.55, ease: 'power4.in', delay: 0.1, onComplete: () => { if (!menu.open) B.classList.remove('menu-open'); } });
}
function forceClose() {        // Back from another page must not land on an open menu
    if (!menu.open) return;
    menu.open = false; overlay.inert = true; closed('menu', true);
    trigger.classList.remove('active'); trigger.setAttribute('aria-expanded', 'false'); B.classList.remove('menu-open'); closeSubs();
    const g = window.gsap;
    if (g) { if (menu.tl) menu.tl.pause(0); g.set(['.bar-1', '.bar-2'], { clearProps: 'all' }); if (items.length) g.set(items, { y: 12, opacity: 0 }); g.killTweensOf(overlay); g.set(overlay, { height: 0 }); }
    else overlay.style.height = '0';
    if (menu.nav) menu.nav.stop();
    cover('menu', false); hold('menu', false);
}
const scroller = () => [navBox, grid].find(x => x && x.scrollHeight > x.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(x).overflowY)) || null;
function reveal(gr) {
    const sub = gr.querySelector('.submenu'); if (!sub || !matchMedia('(max-height: 500px)').matches) return;   // a taller phone keeps Home in sight instead; a flick shows the rest
    const t0 = performance.now(), step = () => {
        if (!menu.open || !gr.classList.contains('submenu-open')) return;
        const sc = scroller(); if (sc) { const cb = sc.getBoundingClientRect(), sb = sub.getBoundingClientRect(), top = Math.max(cb.top, header.getBoundingClientRect().bottom), bot = Math.min(cb.bottom, innerHeight);
            const d = Math.min(sb.bottom - bot + 4, sb.top - top - 4);   // down until its last row shows, never past its first
            if (d > 0.5) sc.scrollTop += d; }
        if (performance.now() - t0 < 700) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
}
if (trigger && overlay) {
    overlay.inert = true;                                               // closed: out of the Tab order and the accessibility tree (A10-01)
    if (grid) grid.setAttribute('data-lenis-prevent', '');             // a short window: the wheel scrolls the list, not the stopped page
    trigger.addEventListener('click', () => {
        if (!menu.ready) { if (!menu.waiting) { menu.waiting = true; needMenu().then(() => { menu.waiting = false; if (!menu.open) openMenu(); }); } return; }
        if (menu.open) closeMenu(); else openMenu();
    });
    groups.forEach(gr => { const t = gr.querySelector('.has-submenu'); if (!t) return; t.addEventListener('click', e => {
        if (window.innerWidth <= 1024 || matchMedia('(hover: none)').matches) {
            if (gr.classList.contains('submenu-open')) return;
            e.preventDefault(); e.stopPropagation();
            groups.forEach(o => { if (o !== gr) { o.classList.remove('submenu-open'); const x = o.querySelector('.has-submenu'); if (x) x.setAttribute('aria-expanded', 'false'); } });
            gr.classList.add('submenu-open'); t.setAttribute('aria-expanded', 'true'); reveal(gr);
        }
    }); });
    window.addEventListener('pageshow', e => { if (!e.persisted) return; forceClose(); if (ours('menu')) stepBack(); });   // and its entry goes, so one Back leaves
}

D.addEventListener('click', e => {
    if (e.defaultPrevented || !plainClick(e) || !layers.length || !history.state || !history.state.chrome) return;
    const a = e.target.closest && e.target.closest('.menu-overlay a[href], #apply-popup a[href]');
    if (!a || a.hasAttribute('download') || (a.target && a.target !== '_self') || a.origin !== location.origin || a.href.split('#')[0] === location.href.split('#')[0]) return;
    e.preventDefault(); stepBack(); thenBack(() => { location.href = a.href; });
});

window.addEventListener('pageshow', e => {
    if (!e.persisted || /[?&]theme=/.test(location.search)) return;
    let gm = null; try { gm = localStorage.getItem('gameMode'); } catch (x) {}
    if (gm === null || (gm === 'true') !== B.classList.contains('light')) return;     // already the same
    const dark = gm === 'true', W = world();
    if (W && W.setTheme) W.setTheme(dark, true); else { B.classList.toggle('light', !dark); if (window.__FRC && window.__FRC.still) window.__FRC.still(window.__FRC.at); }
});

function goHome() {
    const W = world();
    if (W && W.fr) { W.fr.go(0, true); return; }
    const r = $('.rail a[data-go="0"]'); if (W && r) { r.click(); return; }
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
}
$$('.logo-container, .menu-item[href$="index.html"], .footer-link[href$="index.html"]').forEach(a => a.addEventListener('click', e => {
    if (!plainClick(e)) return;
    e.preventDefault(); if (menu.open) { closeMenu(); thenBack(goHome); } else goHome();
}));

let popupSeen = false, popOn = false, opener = null, press = null, pressT = 0;
D.addEventListener('click', e => { const t = e.target.closest && e.target.closest('a[href], button, [role="button"], [tabindex]'); if (t) { press = t; pressT = performance.now(); } }, true);
const touchOnly = matchMedia('(hover: none)');
let noKbT = 0;
function noKeyboard(p) {
    const n = D.getElementById('apu-name'), t = D.getElementById('apu-title'); if (!n || !t) return;
    t.tabIndex = -1;
    n.focus = () => { if (p.classList.contains('apu-root--open')) t.focus({ preventScroll: true }); };
    clearTimeout(noKbT); noKbT = setTimeout(() => { delete n.focus; }, 1000);   // from this open, also a quick reopen; later calls (an error shown) focus the field as always
}
function watchPopup(p) {
    fix(p);
    const card = p.querySelector('.apu-card');
    if (card) card.addEventListener('scroll', () => card.classList.toggle('chrome-stuck', card.scrollTop > 0), { passive: true });   // the header's ground (#site-chrome-fix)
    const hd = p.querySelector('.apu-header');
    const padTop = () => { if (card && hd) card.style.scrollPaddingTop = getComputedStyle(hd).position === 'sticky' ? (hd.offsetHeight + 8) + 'px' : ''; };
    if (hd && window.ResizeObserver) new ResizeObserver(padTop).observe(hd, { box: 'border-box' });
    const mq = matchMedia('(max-width: 768px), (max-height: 500px)');      // Safari before 14 has only addListener: without the guard this line threw and the popup lost its sync
    if (mq.addEventListener) mq.addEventListener('change', padTop); else if (mq.addListener) mq.addListener(padTop);
    const sync = () => { const on = p.classList.contains('apu-root--open'); hold('popup', on); cover('popup', on);
        if (on === popOn) return; popOn = on;                           // the class also changes while it closes: only the opening and the closing count
        if (on) { const a = D.activeElement; opener = press && press.isConnected && !p.contains(press) && performance.now() - pressT < 10000 ? press : (a && a !== B && !p.contains(a) ? a : null);
            if (card) { card.scrollTop = 0; card.classList.remove('chrome-stuck'); padTop(); }
            if (touchOnly.matches) noKeyboard(p);
            opened('popup'); }
        else { const a = D.activeElement; if (opener && opener.isConnected && (!a || a === B || p.contains(a))) opener.focus({ preventScroll: true }); opener = null; closed('popup', popByBack); popByBack = false; } };
    new MutationObserver(sync).observe(p, { attributes: true, attributeFilter: ['class'] }); sync();
}
new MutationObserver(() => { if (popupSeen) return; const p = D.getElementById('apply-popup'); if (p) { popupSeen = true; watchPopup(p); } }).observe(B, { childList: true });
D.addEventListener('keydown', e => { const p = D.getElementById('apply-popup'); if (menu.open || (p && p.classList.contains('apu-root--open'))) e.stopPropagation(); });
const popOpen = () => { const p = D.getElementById('apply-popup'); return !!(p && p.classList.contains('apu-root--open')); };
const shown = el => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
const stops = root => [...root.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]')].filter(el => el.tabIndex >= 0 && shown(el));
const menuStops = () => [trigger, ...stops(overlay).filter(el => { const gr = el.closest('.submenu') && el.closest('.menu-item-group'); return !gr || gr.classList.contains('submenu-open') || gr.matches(':hover'); })];   // a closed submenu's rows are only clipped, not gone
window.addEventListener('keydown', e => {
    const pOn = popOpen(); if (!pOn && !menu.open) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (pOn) window.closeApplyPopup(); else { closeMenu(); trigger.focus({ preventScroll: true }); } return; }
    if (e.key !== 'Tab' || e.altKey || e.ctrlKey || e.metaKey) return;
    const list = pOn ? stops(D.getElementById('apply-popup')) : menuStops(), n = list.length; if (!n) return;
    e.preventDefault();
    const i = list.indexOf(D.activeElement);
    list[i < 0 ? (e.shiftKey ? n - 1 : 0) : (i + (e.shiftKey ? n - 1 : 1)) % n].focus();
}, true);
D.addEventListener('click', e => {
    if (e.defaultPrevented || !plainClick(e) || !popupReady()) return;
    const a = e.target.closest && e.target.closest('a[data-apply], a[data-apply-card]'); if (!a) return;
    if (a.hasAttribute('data-apply-trigger') || /apply\s*now|start\s*(your\s*)?application/i.test(a.textContent || '')) return;     // popup.js opens these itself
    e.preventDefault(); window.openApplyPopup();
});

if (FIVE) { const f = $('my-footer'); if (f) { let top = 0;
    const measure = () => { top = f.getBoundingClientRect().top + window.scrollY - (parseFloat(getComputedStyle(f).scrollMarginTop) || 0); };
    const check = () => H.classList.toggle('fr-foot', window.scrollY >= top - 1);
    measure(); check(); window.addEventListener('resize', () => { measure(); check(); }); window.addEventListener('scroll', check, { passive: true }); } }
})();
