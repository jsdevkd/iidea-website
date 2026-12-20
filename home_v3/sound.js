(function () {
'use strict';
const W$ = window.__homeWorld;
if (!W$) return;
const AC = window.AudioContext || window.webkitAudioContext;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mod = (a, n) => ((a % n) + n) % n;
const rr = (a, b) => a + Math.random() * (b - a);

const KEY = 'iidea_sound_v1';
const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } },
    set(o) { try { localStorage.setItem(KEY, JSON.stringify(Object.assign(store.get(), o))); } catch (e) {} }
};
let vol = clamp(+store.get().vol >= 0 && store.get().vol != null ? +store.get().vol : 0.8, 0, 1);
const consent = () => { const a = store.get().ans; return a === 'yes' || a === 'no' ? a : null; };

let ctx = null, master = null, comp = null, ana = null, white = null, brown = null, crick = null, on = false, voices = 0;
let eng = null, engWant = null, engSpeed = 0, curDest = null, tyr = null, tyrTimer = 0;
const MAX_VOICES = 64;
const masterGain = () => 0.9 * vol * vol;              // a perceptual curve: the slider's middle is a comfortable level

function build() {
    if (ctx || !AC) return !!ctx;
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { try { ctx = new AC(); } catch (e2) { ctx = null; return false; } }
    comp = ctx.createDynamicsCompressor();             // a gentle ceiling so stacked sounds never clip or jump out
    comp.threshold.value = -18; comp.knee.value = 16; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.22;
    master = ctx.createGain(); master.gain.value = 0;  // faded up on switch on, down on switch off: no clicks
    master.connect(comp); comp.connect(ctx.destination);
    ana = ctx.createAnalyser(); ana.fftSize = 32768; ana.smoothingTimeConstant = 0; comp.connect(ana);   // for probe(): the real output level (0.7 s of it: room for a whole bell and for a putt at 9 beats a second)
    const sr = ctx.sampleRate, n = Math.floor(sr * 4);
    white = ctx.createBuffer(2, n, sr); brown = ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) {                      // independent channels: noise with natural width
        const w = white.getChannelData(c), b = brown.getChannelData(c); let last = 0;
        for (let i = 0; i < n; i++) { const x = Math.random() * 2 - 1; w[i] = x; last = (last + 0.02 * x) / 1.02; b[i] = last * 3.4; }
        for (let i = 0; i < 2000; i++) { const f = i / 2000; b[i] *= f; b[n - 1 - i] *= f; w[i] *= f; w[n - 1 - i] *= f; }   // loop joins fade through zero
    }
    return true;
}
const dest = () => curDest || master;

function done(nodes, stopAt) {
    voices++;
    const end = () => { voices = Math.max(0, voices - 1); for (const n of nodes) { try { n.disconnect(); } catch (e) {} } };
    const first = nodes[0];
    if (first && 'onended' in first) first.onended = end; else setTimeout(end, Math.max(50, (stopAt - ctx.currentTime) * 1000 + 80));
}
function tone(o) {
    const t0 = ctx.currentTime + (o.t || 0), dur = o.dur, a = Math.min(o.a != null ? o.a : 0.006, dur * 0.4);
    const r = Math.min(o.r != null ? o.r : dur * 0.6, dur - a), vol = Math.max(0.0002, o.vol);
    const osc = ctx.createOscillator(), g = ctx.createGain(); const chain = [osc, g];
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f0, t0);
    if (o.f1 && o.f1 !== o.f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t0 + dur);
    if (o.detune) osc.detune.value = o.detune;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + a);
    g.gain.setValueAtTime(vol, t0 + Math.max(a, dur - r));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let tail = g;
    if (o.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; f.Q.value = 0.7; g.connect(f); tail = f; chain.push(f); }
    osc.connect(g); tail.connect(dest());
    if (o.vib) {                                       // vibrato: an LFO into the pitch
        const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = o.vib; lg.gain.value = o.vibD || 20;
        l.connect(lg); lg.connect(osc.frequency); l.start(t0); l.stop(t0 + dur + 0.05); chain.push(l, lg);
    }
    osc.start(t0); osc.stop(t0 + dur + 0.05); done(chain, t0 + dur + 0.1);
    return osc;
}
function noise(o) {
    const t0 = ctx.currentTime + (o.t || 0), dur = o.dur;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); const chain = [src, f, g];
    src.buffer = white; src.loop = true; src.playbackRate.value = 0.85 + Math.random() * 0.3;
    f.type = o.type || 'lowpass'; f.Q.value = o.q || 0.7; f.frequency.setValueAtTime(o.f0, t0);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.f1), t0 + dur);
    const a = Math.min(o.a != null ? o.a : 0.004, dur * 0.3);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.vol), t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); let tail = f;
    if (o.hp) { const h = ctx.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = o.hp; f.connect(h); tail = h; chain.push(h); }
    tail.connect(g); g.connect(dest());
    src.start(t0, Math.random() * 1.5); src.stop(t0 + dur + 0.05); done(chain, t0 + dur + 0.1);
}
function bell(f, t, vol, dur) {
    for (const [m, v, d] of [[1, 1, 1], [2.76, 0.5, 0.62], [5.4, 0.25, 0.4]]) tone({ type: 'sine', f0: f * m, t, dur: dur * d, vol: vol * v, a: 0.002, r: dur * d * 0.9 });
}

const SOUNDS = {
    hop(v, r) { tone({ type: 'sine', f0: 240 * r, f1: 90 * r, dur: 0.15, vol: 0.5 * v }); noise({ dur: 0.05, vol: 0.09 * v, f0: 900, f1: 300 }); },
    pickup(v, r) { tone({ type: 'triangle', f0: 659 * r, dur: 0.1, vol: 0.2 * v, r: 0.06 }); tone({ type: 'triangle', f0: 988 * r, t: 0.075, dur: 0.18, vol: 0.2 * v, r: 0.12 });
        tone({ type: 'sine', f0: 1976 * r, t: 0.075, dur: 0.14, vol: 0.05 * v, r: 0.1 }); },
    crash(v, r) { tone({ type: 'sine', f0: 120 * r, f1: 42 * r, dur: 0.34, vol: 0.6 * v, r: 0.26 }); noise({ dur: 0.3, vol: 0.34 * v, f0: 1500, f1: 160, q: 0.9 }); },   // a soft thud, never a screech
    whistle(v, r) { tone({ type: 'sine', f0: 2650 * r, f1: 2800 * r, dur: 0.5, vol: 0.17 * v, a: 0.02, r: 0.12, vib: 34, vibD: 130 }); tone({ type: 'sine', f0: 5300 * r, dur: 0.5, vol: 0.03 * v, a: 0.02, r: 0.12, vib: 34, vibD: 200 }); },
    bell(v, r) { for (let i = 0; i < 4; i++) bell((i % 2 ? 1175 : 988) * r, i * 0.3, 0.14 * v, 0.7); },        // the level crossing: ding, ding, ding, ding
    chime(v, r) { bell(784 * r, 0, 0.2 * v, 1.0); tone({ type: 'sine', f0: 1568 * r, t: 0.02, dur: 0.7, vol: 0.05 * v, r: 0.5 }); },
    bird(v, r) { for (let i = 0; i < 2; i++) { const t = i * 0.11; tone({ type: 'sine', f0: 3000 * r, f1: 3900 * r, t, dur: 0.05, vol: 0.075 * v, r: 0.03 }); tone({ type: 'sine', f0: 3900 * r, f1: 3200 * r, t: t + 0.05, dur: 0.05, vol: 0.06 * v, r: 0.03 }); } },
    boss(v, r) { tone({ type: 'sawtooth', f0: 98 * r, f1: 82 * r, dur: 0.75, vol: 0.2 * v, a: 0.18, r: 0.35, lp: 640 }); tone({ type: 'sawtooth', f0: 103 * r, f1: 86 * r, dur: 0.75, vol: 0.16 * v, a: 0.18, r: 0.35, lp: 640 });
        tone({ type: 'sine', f0: 49 * r, dur: 0.75, vol: 0.3 * v, a: 0.12, r: 0.4 }); },
    key(v, r) { tone({ type: 'square', f0: 1700 * r, f1: 1100 * r, dur: 0.018, vol: 0.04 * v, a: 0.001, r: 0.012 }); },
    horn(v, r) { for (let i = 0; i < 2; i++) for (const f of [410, 515]) tone({ type: 'square', f0: f * r, t: i * 0.22, dur: 0.15, vol: 0.085 * v, a: 0.012, r: 0.05, lp: 1700 }); },   // peep peep
    jingle(v, r) { [[523, 0, 0.09], [659, 0.09, 0.09], [784, 0.18, 0.3]].forEach(([f, t, d]) => { tone({ type: 'square', f0: f * r, t, dur: d, vol: 0.075 * v, a: 0.004, r: d * 0.5, lp: 3200 });
        tone({ type: 'triangle', f0: f * 2 * r, t, dur: d, vol: 0.05 * v, a: 0.004, r: d * 0.5 }); }); },                                                     // an arcade coin: three notes up
    gate(v, r) { noise({ dur: 0.42, vol: 0.07 * v, type: 'bandpass', f0: 380 * r, f1: 1700 * r, q: 0.8, a: 0.12 }); bell(523 * r, 0.12, 0.1 * v, 0.7); bell(784 * r, 0.3, 0.1 * v, 0.9); },   // under the gantry: air, then ding dong
    letter(v, r) { tone({ type: 'sine', f0: 1319 * r, dur: 0.12, vol: 0.14 * v, r: 0.09 }); tone({ type: 'sine', f0: 1760 * r, t: 0.09, dur: 0.22, vol: 0.14 * v, r: 0.18 });
        tone({ type: 'sine', f0: 1760 * r, t: 0.27, dur: 0.18, vol: 0.05 * v, r: 0.14 }); tone({ type: 'sine', f0: 3520 * r, t: 0.09, dur: 0.12, vol: 0.03 * v, r: 0.1 }); },
    fuel(v, r) { for (let i = 0; i < 3; i++) tone({ type: 'sine', f0: (440 - i * 36) * r, f1: (210 - i * 14) * r, t: i * 0.075, dur: 0.07, vol: 0.2 * v, r: 0.05 });
        noise({ dur: 0.3, vol: 0.05 * v, f0: 700, f1: 350, a: 0.05 }); },                                                                                 // a glug glug glug of gas
    tyre(v, r) { tone({ type: 'sine', f0: 320 * r, f1: 120 * r, dur: 0.07, vol: 0.28 * v, r: 0.05 }); noise({ dur: 0.5, vol: 0.09 * v, type: 'highpass', f0: 2600 * r, f1: 1500 * r, q: 0.6, a: 0.01 }); },   // a pop, then a hiss
    splash(v, r) { noise({ dur: 0.42, vol: 0.2 * v, type: 'bandpass', f0: 1500 * r, f1: 520 * r, q: 0.7, a: 0.02 }); tone({ type: 'sine', f0: 170 * r, f1: 80 * r, dur: 0.18, vol: 0.3 * v, r: 0.14 });
        noise({ t: 0.08, dur: 0.35, vol: 0.05 * v, type: 'highpass', f0: 2200, q: 0.5, a: 0.06 }); },
    tick(v, r) { tone({ type: 'triangle', f0: 880 * r, dur: 0.05, vol: 0.13 * v, a: 0.002, r: 0.04 }); tone({ type: 'sine', f0: 1760 * r, dur: 0.03, vol: 0.04 * v, a: 0.001, r: 0.025 }); },
    logo(v, r) {
        [[440, 0, 0.55, 0.15], [659.25, 0.2, 0.55, 0.15], [987.77, 0.4, 1.7, 0.16]].forEach(([f, t, d, vv]) => {
            tone({ type: 'sine', f0: f * r, t, dur: d, vol: vv * v, a: 0.004, r: d * 0.92 }); tone({ type: 'triangle', f0: f * 2 * r, t, dur: d * 0.6, vol: vv * 0.28 * v, a: 0.004, r: d * 0.5 });
            tone({ type: 'sine', f0: f * 4.01 * r, t, dur: d * 0.25, vol: vv * 0.08 * v, a: 0.002, r: d * 0.22 }); });
        tone({ type: 'triangle', f0: 220 * r, t: 0, dur: 2.2, vol: 0.05 * v, a: 0.3, r: 1.5, lp: 900 }); tone({ type: 'triangle', f0: 329.6 * r, t: 0.12, dur: 2.1, vol: 0.04 * v, a: 0.3, r: 1.5, lp: 900 });
    },
    nudge(v, r) {                                       // the lightest touch: the body bumps, softly
        tone({ type: 'sine', f0: 150 * r, f1: 95 * r, dur: 0.12, vol: 0.095 * v, a: 0.003, r: 0.09 });
        noise({ dur: 0.04, vol: 0.02 * v, type: 'lowpass', f0: 1100, f1: 420, q: 0.7, a: 0.002 });
    },
    dent(v, r) {                                        // a panel gives way: thud, a muffled crunch, a small ring that stops, trim shifting
        tone({ type: 'sine', f0: 100 * r, f1: 50 * r, dur: 0.26, vol: 0.2 * v, a: 0.003, r: 0.2 });
        noise({ dur: 0.16, vol: 0.075 * v, type: 'bandpass', f0: 1300 * r, f1: 380, q: 0.9, a: 0.002 });
        for (const [f, w, d] of [[312, 1, 0.22], [487, 0.64, 0.16], [761, 0.4, 0.11]]) tone({ type: 'sine', f0: f * r, t: 0.004, dur: d, vol: 0.032 * w * v, a: 0.002, r: d * 0.9 });
        noise({ t: 0.09, dur: 0.03, vol: 0.03 * v, type: 'bandpass', f0: 2100, q: 1.2, a: 0.001 }); noise({ t: 0.15, dur: 0.025, vol: 0.02 * v, type: 'bandpass', f0: 1700, q: 1.2, a: 0.001 });
    },
    wreck(v, r) {                                       // the heaviest: a deep thud, the crunch falling away, a low rumble, bits settling. A thud, never a screech
        tone({ type: 'sine', f0: 78 * r, f1: 30 * r, dur: 0.7, vol: 0.34 * v, a: 0.004, r: 0.55 });
        tone({ type: 'triangle', f0: 52 * r, f1: 26 * r, dur: 0.9, vol: 0.13 * v, a: 0.01, r: 0.7, lp: 160 });
        noise({ dur: 0.55, vol: 0.17 * v, type: 'lowpass', f0: 2600 * r, f1: 140, q: 0.9, a: 0.003 });
        noise({ dur: 0.9, vol: 0.07 * v, type: 'lowpass', f0: 220, f1: 60, q: 0.6, a: 0.02 });
        for (const [f, w, d] of [[184, 1, 0.5], [291, 0.7, 0.42], [433, 0.5, 0.34], [690, 0.34, 0.26], [1130, 0.2, 0.18]]) tone({ type: 'sine', f0: f * r, t: 0.004, dur: d, vol: 0.05 * w * v, a: 0.002, r: d * 0.9 });
        for (let i = 0; i < 6; i++) noise({ t: 0.2 + i * 0.07 + Math.random() * 0.04, dur: 0.03, vol: (0.04 - i * 0.005) * v, type: 'bandpass', f0: rr(900, 2400), q: 1.1, a: 0.001 });
    },
    cone(v, r) {                                        // light plastic: a hollow knock, then two smaller as it rocks
        for (const [t, f, w] of [[0, 610, 1], [0.085, 540, 0.5], [0.15, 500, 0.28]]) {
            tone({ type: 'sine', f0: f * r, f1: f * r * 0.74, t, dur: 0.06, vol: 0.13 * w * v, a: 0.002, r: 0.045 });
            noise({ t, dur: 0.025, vol: 0.05 * w * v, type: 'bandpass', f0: 1800 * r, q: 1.4, a: 0.001 }); }
    },
    barrier(v, r) {                                     // wood and metal: a dry clack, the bar ringing a little, the swing back
        tone({ type: 'triangle', f0: 260 * r, f1: 190 * r, dur: 0.08, vol: 0.1 * v, a: 0.002, r: 0.06 });
        noise({ dur: 0.03, vol: 0.17 * v, type: 'bandpass', f0: 2300 * r, q: 1.2, a: 0.001 });
        for (const [f, w, d] of [[1130, 1, 0.3], [2610, 0.55, 0.18], [3400, 0.28, 0.1]]) tone({ type: 'sine', f0: f * r, t: 0.004, dur: d, vol: 0.075 * w * v, a: 0.001, r: d * 0.9 });
        tone({ type: 'triangle', f0: 240 * r, f1: 180 * r, t: 0.13, dur: 0.06, vol: 0.055 * v, a: 0.002, r: 0.045 });
        noise({ t: 0.13, dur: 0.025, vol: 0.1 * v, type: 'bandpass', f0: 2000 * r, q: 1.2, a: 0.001 });
    },
    honk(v, r) {                                        // another vehicle's horn: one blast of a reed horn. rate under 1 is a bus (lower, longer), over 1 a scooter (higher, shorter)
        const f = 420 * r * (1 + (Math.random() - 0.5) * 0.04), d = clamp(0.3 / Math.sqrt(r), 0.17, 0.52), lp = 1300 + 700 * Math.min(r, 1.5);
        for (const m of [1, 1.26]) tone({ type: 'square', f0: f * m, dur: d, vol: 0.062 * v, a: 0.012, r: 0.06, lp });
        tone({ type: 'sawtooth', f0: f * 0.5, dur: d, vol: 0.02 * v, a: 0.02, r: 0.07, lp: 700 });
    },
    arrival(v, r) {
        const t0 = ctx.currentTime + 0.01, f0 = 880 * r, N = 14, dt = 1 / 16, tail = 0.11, end = t0 + (N - 1) * dt + tail * 7;
        const mix = ctx.createGain(), env = ctx.createGain(), warm = ctx.createBiquadFilter(); warm.type = 'lowpass'; warm.frequency.value = 3400; warm.Q.value = 0.5;
        mix.gain.value = 0.062 * v; env.gain.value = 0.0001; mix.connect(env); env.connect(warm); warm.connect(dest());
        const oscs = [], nodes = [mix, env, warm];
        for (const [m, w, c] of [[0.5, 0.34, 0], [1, 1, -3], [1, 0.7, 4], [1.5, 0.52, 2], [2, 0.33, -2], [2.76, 0.17, 3]]) {
            const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f0 * m; o.detune.value = c; g.gain.value = w; o.connect(g); g.connect(mix); oscs.push(o); nodes.push(g); }
        const ns = ctx.createBufferSource(), nb = ctx.createBiquadFilter(), ng = ctx.createGain(); ns.buffer = white; ns.loop = true; nb.type = 'bandpass'; nb.frequency.value = 2800 * Math.min(1.25, r); nb.Q.value = 1.4;
        ng.gain.value = 0.0001; ns.connect(nb); nb.connect(ng); ng.connect(dest()); nodes.push(nb, ng);
        for (let k = 0; k < N; k++) {                   // each strike lifts the level and it falls back toward the next; the last has nothing after it
            const ts = t0 + k * dt + (k ? (Math.random() - 0.5) * 0.004 : 0), amp = (0.86 + 0.14 * Math.random()) * (1 - 0.15 * k / N), last = k === N - 1;
            env.gain.setValueAtTime(amp, ts); env.gain.setTargetAtTime(last ? 0.0001 : amp * 0.4, ts + 0.001, last ? tail : 0.036);
            ng.gain.setValueAtTime(0.05 * v * amp, ts); ng.gain.setTargetAtTime(0.0001, ts + 0.001, 0.006); }
        ns.start(t0, Math.random()); ns.stop(end); oscs.forEach(o => { o.start(t0); o.stop(end); });
        done([oscs[0], ns, ...oscs.slice(1), ...nodes], end);
    }
};
const NAMES = Object.keys(SOUNDS);

function run(name, v, r, pan) {                         // one play: its own bus, panned if asked, tidied away afterwards
    const bus = ctx.createGain(); let pn = null;
    if (pan && ctx.createStereoPanner) { pn = ctx.createStereoPanner(); pn.pan.value = pan; bus.connect(pn); pn.connect(master); } else bus.connect(master);
    curDest = bus;
    try { SOUNDS[name](v, r); } finally { curDest = null; }
    setTimeout(() => { try { bus.disconnect(); if (pn) pn.disconnect(); } catch (e) {} }, 5000);
}
function play(name, opts) {
    if (!on || !ctx || ctx.state === 'closed' || !SOUNDS[name]) return false;
    if (voices > MAX_VOICES) return false;               // a runaway caller must not pile up graphs
    const o = opts || {}, v = clamp(o.gain != null ? o.gain : o.volume != null ? o.volume : 1, 0, 2), r = clamp(o.rate != null ? o.rate : 1, 0.25, 4), pan = clamp(+o.pan || 0, -1, 1);
    try {
        if (o.delay > 0) { setTimeout(() => { if (on && ctx) try { run(name, v, r, pan); } catch (e) {} }, o.delay * 1000); return true; }
        run(name, v, r, pan); return true;
    } catch (e) { return false; }
}
let lastLogo = -1e9;
function logo(opts) { const now = performance.now(); if (!on || now - lastLogo < 1500) return false; lastLogo = now; return play('logo', opts); }

let engThrottle = 0.35, engThrottleSet = false, engDamage = 0;
const firingHz = (speed, th) => (1100 + 215 * speed + 300 * th) / 120;
function lfoG(freq, depth, target, type) { const o = ctx.createOscillator(), g = ctx.createGain(); if (type) o.type = type; o.frequency.value = freq; g.gain.value = depth; o.connect(g); g.connect(target); o.start(); return [o, g]; }
function engineStart() {
    if (eng || !ctx) return;
    const all = [], keep = n => (all.push(n), n);
    const N = 40, re = new Float32Array(N), im = new Float32Array(N); for (let n = 1; n < N; n++) re[n] = 1 / Math.pow(n, 0.6);        // an impulse train with its edges softened: one putt a cycle
    const fire = keep(ctx.createOscillator()); fire.setPeriodicWave(ctx.createPeriodicWave(re, im)); fire.frequency.value = firingHz(0, 0.3);
    const hp = keep(biq('highpass', 26, 0.5)), lp = keep(biq('lowpass', 560, 0.9)), body = keep(biq('peaking', 150, 0.9)), putt = keep(gainNode(0.9)), out = keep(gainNode(0.0001));
    body.gain.value = 5; fire.connect(hp); hp.connect(lp); lp.connect(body); body.connect(putt); putt.connect(out); out.connect(master);
    const l1 = lfoG(1.3, 22, fire.detune), l2 = lfoG(0.31, 17, fire.detune), l3 = lfoG(0.53, 0.05, putt.gain);           // the pitch and the level never sit quite still
    all.push(l1[0], l1[1], l2[0], l2[1], l3[0], l3[1]);
    const nz = keep(loop(white)), nb = keep(biq('bandpass', 700, 0.8)), chuff = keep(gainNode(0)), rect = keep(ctx.createWaveShaper()), sm = keep(biq('lowpass', 70, 0.5)), ek = keep(gainNode(0.9));
    rect.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.abs(i / 512 - 1));
    nz.connect(nb); nb.connect(chuff); chuff.connect(out); fire.connect(rect); rect.connect(sm); sm.connect(ek); ek.connect(chuff.gain);
    const rn = keep(loop(white)), rb = keep(biq('bandpass', 1500, 0.9)), rg = keep(gainNode(0.5)), rattle = keep(gainNode(0)), chop = lfoG(26, 0.5, rg.gain, 'square');
    rn.connect(rb); rb.connect(rg); rg.connect(rattle); rattle.connect(out); all.push(chop[0], chop[1]);
    const tn = keep(loop(white)), tb = keep(biq('bandpass', 540, 9)), tin = keep(gainNode(0)); tn.connect(tb); tb.connect(tin); tin.connect(out);
    const sput = lfoG(4.6, 0, putt.gain, 'triangle'); all.push(sput[0], sput[1]);
    fire.start();
    eng = { fire, lp, body, putt, out, chuff, rattle, tin, sput: sput[1], all, tgt: {} };
}
function engineStop() {
    tyresStop();
    if (!eng) return;
    const e = eng; eng = null;
    try { e.out.gain.cancelScheduledValues(ctx.currentTime); e.out.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08); } catch (x) {}
    setTimeout(() => { for (const n of e.all) { try { if (n.stop) n.stop(); } catch (x) {} try { n.disconnect(); } catch (x) {} } }, 500);
}
function engine(o) {
    o = o || {};
    if (o.speed != null) engSpeed = Math.max(0, +o.speed || 0);
    if (o.throttle != null) { engThrottle = clamp01(+o.throttle || 0); engThrottleSet = true; }
    if (o.damage != null) engDamage = clamp01(+o.damage || 0);
    const want = o.on != null ? !!o.on : (o.speed != null || o.throttle != null || o.damage != null);
    if (o.on === false) { engThrottleSet = false; engDamage = 0; }                  // a run that ends takes its throttle and its damage with it; the next one starts clean
    engWant = want;
    if (!on || !ctx || !want) { if (!want) engineStop(); return !!eng; }
    engineStart();
    const t = ctx.currentTime, s = engSpeed, d = engDamage, th = engThrottleSet ? engThrottle : clamp(0.25 + 0.5 * s / 22, 0, 1);
    const g = eng.tgt = { fire: firingHz(s, th), lp: 430 + 520 * th + 18 * s, gain: 0.1 + 0.075 * th + 0.0025 * s, chuff: 0.28 + 0.2 * th, rattle: 1.5 * Math.pow(d, 1.15), tin: 1.2 * Math.pow(d, 1.4), sput: 0.28 * d, speed: s, throttle: th, damage: d };
    eng.fire.frequency.setTargetAtTime(g.fire, t, 0.14);
    eng.lp.frequency.setTargetAtTime(g.lp, t, 0.15);
    eng.out.gain.setTargetAtTime(g.gain, t, 0.12);
    eng.rattle.gain.setTargetAtTime(g.rattle, t, 0.2); eng.tin.gain.setTargetAtTime(g.tin, t, 0.2); eng.sput.gain.setTargetAtTime(g.sput, t, 0.25);
    return true;
}

function tyresStart() {
    if (tyr || !ctx) return;
    const all = [], keep = n => (all.push(n), n);
    const out = keep(gainNode(0)), nz = keep(loop(white)), b1 = keep(biq('bandpass', 1450, 8)), b2 = keep(biq('bandpass', 2250, 10)), mix = keep(gainNode(5.5));
    out.connect(master); nz.connect(b1); nz.connect(b2); b1.connect(mix); b2.connect(mix); mix.connect(out);
    const saw = keep(ctx.createOscillator()), sb = keep(biq('bandpass', 1320, 6)), sg = keep(gainNode(0.5)); saw.type = 'sawtooth'; saw.frequency.value = 1180; saw.connect(sb); sb.connect(sg); sg.connect(out); saw.start();
    for (const l of [lfoG(0.9, 150, b1.frequency), lfoG(1.6, 230, b2.frequency), lfoG(0.8, 40, saw.frequency), lfoG(6.5, 0.18, mix.gain)]) all.push(l[0], l[1]);    // stick and slip: the resonances wander
    tyr = { out, b1, b2, sb, saw, all };
}
function tyresStop() {
    clearTimeout(tyrTimer); tyrTimer = 0; if (!tyr) return;
    const y = tyr; tyr = null;
    try { y.out.gain.cancelScheduledValues(ctx.currentTime); y.out.gain.setTargetAtTime(0, ctx.currentTime, 0.05); } catch (x) {}
    setTimeout(() => { for (const n of y.all) { try { if (n.stop) n.stop(); } catch (x) {} try { n.disconnect(); } catch (x) {} } }, 400);
}
function tyres(amount) {
    const a = clamp01(+amount || 0);
    if (!on || !ctx) return false;
    if (a < 0.01) { if (tyr) { tyr.out.gain.setTargetAtTime(0, ctx.currentTime, 0.05); if (!tyrTimer) tyrTimer = setTimeout(tyresStop, 1500); } return false; }
    clearTimeout(tyrTimer); tyrTimer = 0; tyresStart();
    const t = ctx.currentTime;
    tyr.out.gain.setTargetAtTime(0.1 * Math.pow(a, 1.4), t, 0.06);           // a scrub first, a squeal at the end
    tyr.b1.frequency.setTargetAtTime(1300 + 400 * a, t, 0.1); tyr.b2.frequency.setTargetAtTime(2050 + 450 * a, t, 0.1); tyr.sb.frequency.setTargetAtTime(1200 + 300 * a, t, 0.1); tyr.saw.frequency.setTargetAtTime(1050 + 330 * a, t, 0.1);
    tyr.tgt = { amount: a, gain: 0.1 * Math.pow(a, 1.4) };
    return true;
}

const LEV = [   // per stage: wind city water room birds crickets horns scooters bell
    [1.0, 0.0, 0.12, 0.0, 1.0, 1.0, 0.0, 0.0, 1.0],       // 00 the overlook
    [0.2, 1.0, 0.0, 0.0, 0.12, 0.3, 1.0, 1.0, 0.0],       // 01 the city
    [0.5, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 0.0, 1.0],        // 02 the campus
    [0.1, 0.0, 0.08, 1.0, 0.1, 0.15, 0.0, 0.0, 0.0],      // 03 the studio
    [0.65, 0.0, 0.4, 0.0, 0.5, 1.0, 0.0, 0.0, 0.6]        // 04 press start
];
const BASE = { wind: 0.4, city: 0.1, water: 0.2, room: 0.14, crick: 0.045 };
let amb = null, ambOn = true, ambAcc = 0, ambW = [1, 0, 0, 0, 0], ambLast = {}, tBird = 1.5, tHorn = 4, tScoot = 3, tBell = 12, tPan = 0, stingArmed = false, trafficPanNow = 0;
const onScreen = [];       // normalised screen x of each vehicle in view, refreshed a few times a second (for panning events)

function loop(buf, offset) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, offset != null ? offset : Math.random() * 3); return s; }
function biq(type, f, q) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; return b; }
function gainNode(v) { const g = ctx.createGain(); g.gain.value = v; return g; }
function lfo(freq, depth, target) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = freq; g.gain.value = depth; o.connect(g); g.connect(target); o.start(); return o; }
function makeCrickets() {                              // four crickets, each a train of short chirps in bursts, rendered once into a 9 s loop
    const sr = ctx.sampleRate, len = Math.floor(sr * 9), b = ctx.createBuffer(2, len, sr), L = b.getChannelData(0), R = b.getChannelData(1);
    for (const c of [{ f: 4350, rate: 14.5, per: 1.13, n: 4, ch: 0, a: 1 }, { f: 4780, rate: 16, per: 1.41, n: 5, ch: 1, a: 0.8 }, { f: 5180, rate: 13, per: 1.71, n: 3, ch: 0, a: 0.7 }, { f: 4560, rate: 15, per: 1.93, n: 4, ch: 1, a: 0.8 }]) {
        const cl = Math.floor(sr * 0.042);
        for (let s0 = Math.random() * c.per; s0 < 9; s0 += c.per) for (let k = 0; k < c.n; k++) {
            const i0 = Math.floor((s0 + k / c.rate) * sr);
            for (let i = 0; i < cl; i++) {
                const e = Math.sin(Math.PI * i / cl), x = Math.sin(2 * Math.PI * c.f * i / sr) * e * e * c.a * 0.5, j = (i0 + i) % len;
                if (c.ch) { R[j] += x; L[j] += x * 0.3; } else { L[j] += x; R[j] += x * 0.3; }
            }
        }
    }
    return b;
}
function ambBuild() {
    if (amb || !ctx) return !!amb;
    const out = ctx.createGain(); out.gain.value = 0; out.connect(master);
    const beds = {};
    const bed = (k, nodes, last) => { const g = gainNode(0); last.connect(g); g.connect(k === 'city' ? cityPan : out); beds[k] = g; };
    const cityPan = ctx.createStereoPanner ? ctx.createStereoPanner() : gainNode(1); cityPan.connect(out);
    { const n = loop(white), hp = biq('highpass', 130), lp = biq('lowpass', 700, 0.5), gm = gainNode(0.75), howl = biq('bandpass', 380, 5), hg = gainNode(0.12);
      n.connect(hp); hp.connect(lp); lp.connect(gm); lfo(0.07, 360, lp.frequency); lfo(0.13, 0.25, gm.gain);
      lp.connect(howl); howl.connect(hg); lfo(0.05, 90, howl.frequency); lfo(0.09, 0.08, hg.gain); hg.connect(gm); bed('wind', null, gm); }
    { const n = loop(brown), lp = biq('lowpass', 240, 0.6), m = gainNode(1), h = loop(white), bp = biq('bandpass', 1900, 0.4), hg = gainNode(0.07);
      n.connect(lp); lp.connect(m); h.connect(bp); bp.connect(hg); hg.connect(m);
      for (const f of [58, 87]) { const o = ctx.createOscillator(), g = gainNode(0.22); o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(m); o.start(); lfo(0.11 + f / 900, 0.06, g.gain); }
      lfo(0.09, 0.2, m.gain); bed('city', null, m); }
    { const n = loop(white), hp = biq('highpass', 380), bp = biq('bandpass', 1150, 0.45), m = gainNode(1), n2 = loop(brown), lp = biq('lowpass', 520), g2 = gainNode(0.5);
      n.connect(hp); hp.connect(bp); bp.connect(m); n2.connect(lp); lp.connect(g2); g2.connect(m); lfo(0.17, 0.06, m.gain); bed('water', null, m); }
    { const n = loop(brown), lp = biq('lowpass', 150), m = gainNode(1), h = loop(white), l2 = biq('lowpass', 650), hg = gainNode(0.05), o = ctx.createOscillator(), og = gainNode(0.03);
      n.connect(lp); lp.connect(m); h.connect(l2); l2.connect(hg); hg.connect(m); o.type = 'sine'; o.frequency.value = 118; o.connect(og); og.connect(m); o.start(); bed('room', null, m); }
    { crick = makeCrickets(); const c = loop(crick, 0), hp = biq('highpass', 3200), m = gainNode(1); c.connect(hp); hp.connect(m); bed('crick', null, m); }
    amb = { out, beds, cityPan };
    return true;
}
function stageWeights(p) {                              // 1 inside a hold; across each flight an equal power crossfade
    const H = W$.holds, w = [0, 0, 0, 0, 0];
    for (let i = 0; i < 5; i++) if (p >= H[i][0] && p <= H[i][1]) { w[i] = 1; return w; }
    for (let i = 0; i < 4; i++) { const b = H[i][1], a = H[i + 1][0]; if (p > b && p < a) { const t = (p - b) / (a - b); w[i] = Math.cos(t * Math.PI / 2); w[i + 1] = Math.sin(t * Math.PI / 2); return w; } }
    if (p < H[0][0]) w[0] = 1; else w[4] = 1;
    return w;
}
function setBed(k, v, tc) { const g = amb.beds[k]; if (!g) return; const t = ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(v, t, tc || 0.45); ambLast[k] = v; }
const _v = W$.THREE ? new W$.THREE.Vector3() : null;
function trafficPan(time) {
    const info = W$.cityInfo && W$.cityInfo(), K = W$.cityKit; onScreen.length = 0;
    if (!info || !info.traffic || !info.loops || !K || !K.trafficAt || !_v) return null;
    let sx = 0, sw = 0; const cam = W$.camera.position;
    for (const t of info.traffic) {                    // the vehicles drive two U turn loops: iMove is (cruise speed, phase, loop length) and the schedule distance is mod(time * speed + phase, length)
        const lp = info.loops[t.loop]; if (!lp) continue;
        const a = t.im.geometry.attributes.iMove.array, j = t.i * 3; if (Math.abs(a[j + 2] - lp.L) > 0.5) continue;          // a play layer has this one on a lane of its own
        const P = K.trafficAt(mod(time * a[j] + a[j + 1], lp.L), t.loop); _v.set(P.x, 0.6, P.z); info.root.localToWorld(_v);
        const d = _v.distanceTo(cam); _v.project(W$.camera);
        if (_v.z > 1 || Math.abs(_v.x) > 1.2) continue;
        const w = 1 / (4 + d); sx += _v.x * w; sw += w; onScreen.push(_v.x);
    }
    return sw ? clamp(sx / sw * 0.9, -0.9, 0.9) : null;
}
function ambBus(pan, level) {                          // a one shot's own bus into the ambience (so ambient off silences it, and it can be panned)
    const g = gainNode(level == null ? 1 : level); let pn = null;
    if (pan && ctx.createStereoPanner) { pn = ctx.createStereoPanner(); pn.pan.value = clamp(pan, -1, 1); g.connect(pn); pn.connect(amb.out); } else g.connect(amb.out);
    setTimeout(() => { try { g.disconnect(); if (pn) pn.disconnect(); } catch (e) {} }, 6000);
    return g;
}
function withBus(bus, fn) { curDest = bus; try { fn(); } finally { curDest = null; } }
const pick = () => onScreen.length ? onScreen[Math.floor(Math.random() * onScreen.length)] * 0.9 : rr(-0.8, 0.8);
function birdCall() {
    const pan = rr(-0.85, 0.85), bus = ambBus(pan, 1), k = Math.random(), f = rr(2300, 3700);
    withBus(bus, () => {
        if (k < 0.45) { const n = 2 + Math.floor(Math.random() * 2); for (let i = 0; i < n; i++) tone({ type: 'sine', f0: f * (1 + i * 0.07), f1: f * (0.86 + i * 0.05), t: i * 0.095, dur: 0.06, vol: 0.05, r: 0.04 }); }      // a tweet
        else if (k < 0.8) { for (let i = 0; i < 6; i++) tone({ type: 'sine', f0: f * (i % 2 ? 1.1 : 0.96), t: i * 0.045, dur: 0.03, vol: 0.035, a: 0.003, r: 0.02 }); }                                        // a trill
        else { tone({ type: 'triangle', f0: 540, f1: 500, dur: 0.22, vol: 0.05, a: 0.04, r: 0.12, lp: 900 }); tone({ type: 'triangle', f0: 505, f1: 470, t: 0.3, dur: 0.26, vol: 0.045, a: 0.04, r: 0.14, lp: 900 }); }   // a dove
    });
}
function farHorn() {
    const bus = ambBus(pick(), 1), f = rr(380, 480);
    withBus(bus, () => { const n = Math.random() < 0.5 ? 1 : 2; for (let i = 0; i < n; i++) for (const m of [1, 1.26]) tone({ type: 'square', f0: f * m, t: i * 0.24, dur: 0.17, vol: 0.014, a: 0.02, r: 0.07, lp: 700 }); });
}
function scooterPass() {                               // a buzz that crosses from one side to the other, rising then falling in pitch
    const from = Math.random() < 0.5 ? -1 : 1, bus = ctx.createGain(), pn = ctx.createStereoPanner ? ctx.createStereoPanner() : null, t0 = ctx.currentTime, dur = rr(1.8, 2.6), f = rr(130, 175);
    bus.gain.value = 1; if (pn) { bus.connect(pn); pn.connect(amb.out); pn.pan.setValueAtTime(from * 0.85, t0); pn.pan.linearRampToValueAtTime(-from * 0.85, t0 + dur); } else bus.connect(amb.out);
    bus.gain.setValueAtTime(0.0001, t0); bus.gain.exponentialRampToValueAtTime(1, t0 + dur * 0.45); bus.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    withBus(bus, () => { tone({ type: 'sawtooth', f0: f * 0.9, f1: f * 1.12, dur, vol: 0.018, a: dur * 0.4, r: dur * 0.5, lp: 780, vib: 21, vibD: 5 }); tone({ type: 'square', f0: f * 1.5, f1: f * 1.7, dur, vol: 0.005, a: dur * 0.4, r: dur * 0.5, lp: 900, vib: 26, vibD: 7 }); });
    setTimeout(() => { try { bus.disconnect(); if (pn) pn.disconnect(); } catch (e) {} }, (dur + 1) * 1000);
}
function farBell() { const bus = ambBus(rr(-0.4, 0.4), 1); withBus(bus, () => bell(196, 0, 0.03, 4.2)); }   // a distant temple bell: low, one strike, a long tail

function ambFrame(dt, time, p, stage) {
    if (!on || !ctx || !ambOn || document.hidden) return;
    if (!ambBuild()) return;
    ambAcc += dt; if (ambAcc < 0.066) return; const step = ambAcc; ambAcc = 0;
    const w = ambW = stageWeights(p), n = clamp01(W$.night ? W$.night() : 1), day = 1 - sstep(0.35, 0.65, n), nite = sstep(0.55, 0.9, n);
    const gust = W$.G && W$.G.uWind ? clamp01((W$.G.uWind.value - 1) / 2.2) : 0;     // the page's own gust value: scrolling fast makes the wind rise
    const L = k => w[0] * LEV[0][k] + w[1] * LEV[1][k] + w[2] * LEV[2][k] + w[3] * LEV[3][k] + w[4] * LEV[4][k];
    setBed('wind', BASE.wind * L(0) * (0.8 + 0.6 * gust), 0.35);
    setBed('city', BASE.city * L(1) * (W$.mode === 'runner' || W$.mode === 'drive' ? 0.7 : 1), 0.5);
    setBed('water', BASE.water * L(2), 0.5);
    setBed('room', BASE.room * L(3), 0.6);
    setBed('crick', BASE.crick * L(5) * nite, 0.8);
    if (w[1] > 0.05 && (tPan -= step) <= 0) {                                         // the traffic's place on screen, a few times a second
        tPan = 0.25; const pn = trafficPan(time);
        if (pn != null) { trafficPanNow = pn; if (amb.cityPan.pan) amb.cityPan.pan.setTargetAtTime(pn, ctx.currentTime, 0.25); }
    }
    const game = W$.mode === 'runner' || W$.mode === 'drive';                         // in a run: the hum stays, the random peeps and buzzes go (the game has its own)
    const rb = game ? 0 : L(4) * day, rh = game ? 0 : L(6) * (1 - 0.7 * nite), rs = game ? 0 : L(7) * (1 - 0.4 * nite), rl = game ? 0 : L(8) * nite;
    if (rb > 0.08 && (tBird -= step) <= 0) { birdCall(); tBird = rr(2.2, 5.5) / rb; }
    if (rh > 0.08 && (tHorn -= step) <= 0) { farHorn(); tHorn = rr(4.5, 9) / rh; }
    if (rs > 0.08 && (tScoot -= step) <= 0) { scooterPass(); tScoot = rr(3.5, 8) / rs; }
    if (rl > 0.08 && (tBell -= step) <= 0) { farBell(); tBell = rr(32, 62) / rl; }
    const H4 = W$.holds[4][0];
    if (p < H4 - 0.08) stingArmed = true;
    else if (stingArmed && p >= H4 - 0.004 && stage === 4) { stingArmed = false; logo(); }
}
if (W$.after) W$.after.push((dt, time, p, stage) => { try { ambFrame(dt, time, p, stage); } catch (e) { if (!ambFrame.warned) { ambFrame.warned = true; console.warn('sound: ambience stopped', e); } ambOn = false; } });

function ambient(v) {
    if (v == null) return ambOn;
    ambOn = !!v;
    if (ctx && amb) { const t = ctx.currentTime; amb.out.gain.cancelScheduledValues(t); amb.out.gain.setTargetAtTime(ambOn && on ? 1 : 0, t, ambOn ? 0.9 : 0.35); }
    return ambOn;
}

function emit() { try { window.dispatchEvent(new CustomEvent('iidea:sound', { detail: { on, volume: vol, consent: consent() } })); } catch (e) {} }
function toggle(force) {
    const want = force == null ? !on : !!force;
    asked = true; closeAsk();
    if (want === on) return on;
    if (want) {
        if (!build()) return false;                      // no WebAudio here: it stays off
        on = true;
        try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
        master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(masterGain(), ctx.currentTime, 0.05);
        ambBuild(); if (amb) { amb.out.gain.cancelScheduledValues(ctx.currentTime); amb.out.gain.setTargetAtTime(ambOn ? 1 : 0, ctx.currentTime, 1.2); }   // the ambience swells in, never starts
        if (engWant) engine({ on: true, speed: engSpeed, throttle: engThrottleSet ? engThrottle : undefined, damage: engDamage });
        if (ctx.state === 'suspended') {                  // a gesture that did not count (or a locked context): try again on the next one
            const again = () => { if (on && ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); else document.removeEventListener('pointerdown', again, true); };
            document.addEventListener('pointerdown', again, true);
        }
        play('chime', { gain: 0.7 });
    } else {
        on = false;
        engineStop();
        if (ctx) { master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05); setTimeout(() => { if (!on && ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); }, 500); }
    }
    store.set({ ans: on ? 'yes' : 'no' });
    emit();
    return on;
}
function setVolume(v) {
    vol = clamp(+v || 0, 0, 1); store.set({ vol });
    if (ctx && master && on) { master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(masterGain(), ctx.currentTime, 0.04); }
    emit();
}
document.addEventListener('visibilitychange', () => {   // nothing plays in a background tab
    if (!ctx) return;
    if (document.hidden) { if (ctx.state === 'running') ctx.suspend().catch(() => {}); }
    else if (on && ctx.state === 'suspended') ctx.resume().catch(() => {});
});

const ASKED_KEY = 'iidea_sound_asked';
let asked = false, askEl = null, askTimer = 0, gestureDone = false, askWanted = false, askWatch = 0, tapAt = 0, stillAt = 0, birdAt = -1e9, last = null;
const seen = () => { try { return sessionStorage.getItem(ASKED_KEY) === '1'; } catch (e) { return false; } };
const markSeen = () => { try { sessionStorage.setItem(ASKED_KEY, '1'); } catch (e) {} };
const css = document.createElement('style');
css.textContent = `.eg-snd-ask { position: fixed; left: 50%; top: max(18px, env(safe-area-inset-top)); translate: -50% 0; z-index: 8; box-sizing: border-box; display: flex; align-items: center; height: 46px; padding: 0 0 0 10px;
    font-family: 'Orbitron', sans-serif; font-size: 11px; letter-spacing: 0.2em; color: var(--rd-acc, var(--accent)); background: var(--rd-plate, rgba(var(--scrim), 0.88)); border: 1px solid var(--line);
    opacity: 0; transition: opacity 0.25s; pointer-events: none; }
.eg-snd-ask.on { opacity: 1; pointer-events: auto; }
.eg-snd-ask span { margin-right: 8px; }
.eg-snd-ask button { box-sizing: border-box; font: inherit; letter-spacing: 0.12em; color: var(--ink); background: transparent; border: 0; border-left: 1px solid var(--line); height: 44px; min-width: 44px; padding: 0 6px; cursor: pointer; touch-action: manipulation; }
.eg-snd-ask button:hover, .eg-snd-ask button:focus-visible { color: var(--rd-acc, var(--accent)); outline: 1px solid var(--accent); outline-offset: -1px; }
@media (prefers-reduced-motion: reduce) { .eg-snd-ask { transition: none; } }`;
document.head.appendChild(css);
const FIVE = () => document.documentElement.classList.contains('five');
const gameOn = () => { const b = document.body.classList; return !!(W$.mode || b.contains('runner') || b.contains('drive') || b.contains('eg-fly')
    || document.querySelector('[data-do="play"][aria-busy="true"], .dr-go[aria-busy="true"], .rn-go[aria-busy="true"]')); };
const gameStop = () => FIVE() ? (W$.stage === 1 || W$.stage === 4) : W$.stage === 1;
const fullStop = () => FIVE() && W$.stage === 3;            // a phone's stop 03: the palace fills the screen, so the slot waits for the next stop
const covered = () => !!(W$.covered || document.documentElement.classList.contains('fr-open') || document.body.classList.contains('eg-mode'));
const slotFree = () => { for (const e of document.querySelectorAll('.eg-toast, #fr-note')) if (e.getClientRects().length && (e.classList.contains('on') || +getComputedStyle(e).opacity > 0.01)) return false; return true; };
window.addEventListener('iidea:event', e => { if (e.detail && e.detail.type === 'bird') birdAt = performance.now(); });
function showAsk() {
    if (askEl || on || !AC) return; markSeen();
    askEl = document.createElement('div'); askEl.className = 'eg-snd-ask eg-ui'; askEl.setAttribute('role', 'status'); askEl.setAttribute('aria-label', 'Sound');
    askEl.innerHTML = '<span>SOUND</span><button type="button" data-a="yes" aria-label="Sound on">ON</button><button type="button" data-a="no" aria-label="Sound off">OFF</button>';
    askEl.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.a === 'yes') toggle(true); else { store.set({ ans: 'no' }); asked = true; closeAsk(); emit(); } });
    document.body.appendChild(askEl); void askEl.offsetWidth; askEl.classList.add('on');          // on at once, so the slot is taken in the same moment; the reflow lets it fade in
    askTimer = setTimeout(closeAsk, 6000);
}
function hideAsk() { clearTimeout(askTimer); if (!askEl) return; const e = askEl; askEl = null; e.remove(); }   // a game took the moment: gone at once, no fade over its HUD
function closeAsk() { askWanted = false; clearTimeout(askTimer); if (!askEl) return; const e = askEl; askEl = null; e.classList.remove('on'); setTimeout(() => e.remove(), 300); }
function dropAsk() { askWanted = false; markSeen(); hideAsk(); }
function askTick() {
    if (on || asked || consent() != null || (!askWanted && !askEl && seen())) { clearInterval(askWatch); askWatch = 0; return; }
    if (gameOn()) { dropAsk(); return; }                                               // watched from load, armed or not: a game first means no question this visit
    const now = performance.now(), s = { y: scrollY, p: +W$.p || 0, st: W$.stage };
    if (!last || Math.abs(s.y - last.y) > 1 || Math.abs(s.p - last.p) > 0.0004 || s.st !== last.st) stillAt = now;
    last = s;
    if (askEl) { if (gameStop() || fullStop()) closeAsk(); return; }                                  // up, and the visitor went on to a game's stop: it goes, and does not come back
    if (!askWanted || gameStop() || fullStop() || covered() || document.hidden) return;
    if (now - stillAt < 1200 || now - tapAt < 400 || now - birdAt < 3000 || !slotFree()) return;     // the page still for 1.2 s, and a beat after the tap so its own effect lands first
    showAsk();
}
function openAsk() { if (on || !AC) return; askWanted = true; tapAt = performance.now(); if (!askWatch) askWatch = setInterval(askTick, 150); }
document.addEventListener('keydown', e => { if (askEl && e.key === 'Escape') closeAsk(); }, true);
function firstGesture(e) {
    if (gestureDone) return;
    if (e.target && e.target.closest && e.target.closest('.eg-snd-ask, .eg-snd-ui')) return;     // the prompt and the toggle handle themselves
    if (e.type === 'keydown' && (e.key === 'Escape' || e.key === 'Tab' || e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta')) return;
    const a = consent();
    if (a == null && !asked && !seen() && e.type !== 'click') return;                   // a flick, a key: keep waiting for a tap
    gestureDone = true;
    for (const t of ['pointerup', 'click', 'touchend', 'keydown']) window.removeEventListener(t, firstGesture, true);
    if (a === 'yes') { if (!on) toggle(true); }
    else if (a == null && !asked && !seen()) {
        if (e.target && e.target.closest && e.target.closest('.dr-go, .rn-go, [data-do="play"]')) dropAsk();   // the first tap was a game's entry button: the game has the moment
        else openAsk();
    }
}
for (const t of ['pointerup', 'click', 'touchend', 'keydown']) window.addEventListener(t, firstGesture, { capture: true, passive: true });   // it never cancels anything: a non passive touch listener makes the browser wait for script
if (consent() == null && !seen()) askWatch = setInterval(askTick, 150);                 // from load: a game that starts before the first tap drops the question

W$.sound = {
    get on() { return on; },
    get volume() { return vol; },
    set volume(v) { setVolume(v); },
    toggle, play, engine, tyres, ambient, logo,
    horn() { return play('horn'); },
    names: NAMES.slice(),
    get supported() { return !!AC; },
    get consent() { return consent(); },
    ask(now) { gestureDone = true; asked = false; try { sessionStorage.removeItem(ASKED_KEY); } catch (e) {} if (now) { hideAsk(); showAsk(); } else { openAsk(); if (!askWatch) askWatch = setInterval(askTick, 150); } },   // QA and the console: show the prompt (ask(true) shows it now, wherever the page is, to measure its place)
    probe(deep) {
        const o = { on, built: !!ctx, state: ctx ? ctx.state : null, voices, engine: !!eng, tyres: !!tyr, volume: vol, master: master ? +master.gain.value.toFixed(3) : null, ambient: ambOn, consent: consent(),
            weights: ambW.map(x => +x.toFixed(2)), beds: Object.assign({}, ambLast), pan: +trafficPanNow.toFixed(2), onScreen: onScreen.length, ask: !!askEl,
            eng: eng ? Object.assign({}, eng.tgt) : null, tyr: tyr && tyr.tgt ? Object.assign({}, tyr.tgt) : null };
        if (ana) { const d = new Float32Array(ana.fftSize); ana.getFloatTimeDomainData(d); let s = 0, pk = 0; const from = d.length - 8192;
            for (let i = from; i < d.length; i++) { s += d[i] * d[i]; pk = Math.max(pk, Math.abs(d[i])); }              // the level is what the last 0.17 s did, as it always was
            o.rmsDb = +(20 * Math.log10(Math.sqrt(s / 8192) + 1e-9)).toFixed(1); o.peakDb = +(20 * Math.log10(pk + 1e-9)).toFixed(1);
            if (deep) {                                      // what the output is really doing over the last 0.7 s: where its energy sits and how fast it pulses
                const sr = ctx.sampleRate, F = new Float32Array(ana.frequencyBinCount); ana.getFloatFrequencyData(F);
                const edges = [0, 200, 800, 2000, 4000, 8000, 1e9], bands = [0, 0, 0, 0, 0, 0]; let num = 0, den = 0;
                for (let i = 1; i < F.length; i++) { const hz = i * sr / ana.fftSize, pw = Math.pow(10, F[i] / 10); num += hz * pw; den += pw; for (let b = 0; b < 6; b++) if (hz >= edges[b] && hz < edges[b + 1]) { bands[b] += pw; break; } }
                o.centroid = den > 1e-12 ? Math.round(num / den) : 0; o.bandsDb = bands.map(v => +(10 * Math.log10(v + 1e-12)).toFixed(1));
                const al = 1 - Math.exp(-2 * Math.PI * 90 / sr), blk = Math.max(1, Math.round(sr / 1000)), E = []; let y1 = 0, y2 = 0, mx = 0;
                for (let i = 0; i < d.length; i++) { y1 += al * (Math.abs(d[i]) - y1); y2 += al * (y1 - y2); if (i % blk === blk - 1 && i > 2000) { E.push(y2); mx = Math.max(mx, y2); } }
                let st = 0; while (st < E.length && E[st] < 0.2 * mx) st++; st = Math.max(0, Math.min(st + 60, E.length - 220)); const X = E.slice(st), n = X.length, mu = X.reduce((x, y) => x + y, 0) / n;
                const A = []; let top = 0, sum = 0;
                for (let f = 6; f <= 70; f += 0.25) { let re = 0, im = 0; for (let i = 0; i < n; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1)), v = (X[i] - mu) * w, ph = 2 * Math.PI * f * i / 1000; re += v * Math.cos(ph); im += v * Math.sin(ph); } const m = Math.hypot(re, im); A.push([f, m]); top = Math.max(top, m); sum += m; }
                let beat = 0; for (let k = 1; k < A.length - 1; k++) if (A[k][1] >= 0.5 * top && A[k][1] >= A[k - 1][1] && A[k][1] >= A[k + 1][1]) { beat = A[k][0]; break; }
                o.pulseHz = beat && top > 1e-5 ? +beat.toFixed(2) : 0; o.pulseStrength = +(top / (sum / A.length || 1)).toFixed(1);
            } }
        return o;
    }
};
})();
