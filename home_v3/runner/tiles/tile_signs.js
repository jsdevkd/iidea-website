/* Street tiles: the sign kinds the city's atlas does not draw. DEV (home v5 prototype).
 *
 * Every sign record in runner_tiles.json has a `rect` [x, y, w, h] in one 2048 atlas shared by all tiles (canvas
 * pixels, y down), like the city's. Draw the atlas once, after the fonts are ready:
 *
 *   for (const sg of allSigns) if (sg.rect)
 *     (window.__runnerTileSigns.handles(sg) ? window.__runnerTileSigns.draw : kit.drawSign)(g, gg, sg, ...sg.rect);
 *
 * g: the 2048 print canvas, gg: the 1024 glow canvas (cityKit.GLOW_N / cityKit.ATLAS_N scale), exactly as
 * cityKit.drawSign takes them. Handles every board since plan v6: the city's kinds too, because its fitText puts the weight after the size, an invalid canvas font, so its lettering falls back to 10px. Also kind 'road' (sym: rail, works, nails, school, water, zebra, limit, camera,
 * underpass, keepright, gauge, cng, bus), 'banner' (a programme's name) and 'goods' (art: sweets, kirana, chai, cloth, tailor, tools, clinic, phones, tv, books, print, photo, optical, bakery, juice, paan, food, games: a shop bay's walls). Original pictograms only; no text with dashes. */
(function () {
    const DEVA = '"Kohinoor Devanagari", "Noto Sans Devanagari", "Devanagari Sangam MN", sans-serif';
    const RED = '#C8231B', INK = '#16161C', PAPER = '#F4F1E8', BLUE = '#1E4FA0', GREEN = '#1B6E3A';
    function setFont(g, size, font) { const m = font.match(/^(\d{3})\s+(.*)$/); g.font = m ? `${m[1]} ${size}px ${m[2]}` : `${size}px ${font}`; }
    function fit(g, txt, maxW, size, font) { setFont(g, size, font); const w = g.measureText(txt).width; if (w > maxW) { size *= maxW / w; setFont(g, size, font); } return size; }
    const pict = {
        rail(g, s) {                       // a locomotive front on two rails
            g.fillRect(-s * 0.28, -s * 0.34, s * 0.56, s * 0.5);
            g.clearRect(-s * 0.2, -s * 0.26, s * 0.4, s * 0.16);
            g.fillRect(-s * 0.2, -s * 0.26, s * 0.4, s * 0.16); g.fillStyle = PAPER; g.fillRect(-s * 0.18, -s * 0.24, s * 0.36, s * 0.12); g.fillStyle = INK;
            g.beginPath(); g.arc(-s * 0.15, s * 0.06, s * 0.045, 0, 7); g.arc(s * 0.15, s * 0.06, s * 0.045, 0, 7); g.fillStyle = PAPER; g.fill(); g.fillStyle = INK;
            g.fillRect(-s * 0.42, s * 0.24, s * 0.84, s * 0.04); g.fillRect(-s * 0.3, s * 0.32, s * 0.6, s * 0.04);
            g.fillRect(-s * 0.2, s * 0.16, s * 0.06, s * 0.08); g.fillRect(s * 0.14, s * 0.16, s * 0.06, s * 0.08);
        },
        works(g, s) {                      // a digger with a shovel by a mound
            g.beginPath(); g.arc(-s * 0.08, -s * 0.3, s * 0.07, 0, 7); g.fill();
            g.lineWidth = s * 0.08; g.lineCap = 'round'; g.strokeStyle = INK;
            g.beginPath(); g.moveTo(-s * 0.1, -s * 0.2); g.lineTo(-s * 0.02, s * 0.02); g.lineTo(-s * 0.16, s * 0.24); g.moveTo(-s * 0.02, s * 0.02); g.lineTo(s * 0.08, s * 0.24);
            g.moveTo(-s * 0.07, -s * 0.12); g.lineTo(s * 0.12, -s * 0.02); g.stroke();
            g.lineWidth = s * 0.04; g.beginPath(); g.moveTo(s * 0.06, -s * 0.16); g.lineTo(s * 0.22, s * 0.16); g.stroke();
            g.beginPath(); g.moveTo(s * 0.16, s * 0.28); g.quadraticCurveTo(s * 0.32, s * 0.06, s * 0.44, s * 0.28); g.fill();
        },
        nails(g, s) {                      // a tyre over a row of spikes
            g.lineWidth = s * 0.09; g.strokeStyle = INK; g.beginPath(); g.arc(0, -s * 0.06, s * 0.22, 0, 7); g.stroke();
            g.beginPath(); g.arc(0, -s * 0.06, s * 0.07, 0, 7); g.fill();
            for (let i = 0; i < 5; i++) { const x = -s * 0.32 + i * s * 0.16; g.beginPath(); g.moveTo(x - s * 0.05, s * 0.32); g.lineTo(x, s * 0.2); g.lineTo(x + s * 0.05, s * 0.32); g.closePath(); g.fill(); }
        },
        school(g, s) {                     // two children walking, one with a bag
            for (const [ox, k] of [[-0.14, 1.0], [0.14, 0.82]]) {
                const x = ox * s, hs = s * k;
                g.beginPath(); g.arc(x, -hs * 0.32, hs * 0.07, 0, 7); g.fill();
                g.lineWidth = hs * 0.08; g.lineCap = 'round'; g.strokeStyle = INK;
                g.beginPath(); g.moveTo(x, -hs * 0.22); g.lineTo(x, hs * 0.04); g.lineTo(x - hs * 0.1, hs * 0.26); g.moveTo(x, hs * 0.04); g.lineTo(x + hs * 0.1, hs * 0.26);
                g.moveTo(x, -hs * 0.16); g.lineTo(x - hs * 0.12, hs * 0.0); g.moveTo(x, -hs * 0.16); g.lineTo(x + hs * 0.12, hs * 0.0); g.stroke();
            }
            g.fillRect(-s * 0.26, -s * 0.18, s * 0.08, s * 0.14);
        },
        zebra(g, s) {                      // a figure walking over stripes
            g.beginPath(); g.arc(0, -s * 0.36, s * 0.07, 0, 7); g.fill();
            g.lineWidth = s * 0.08; g.lineCap = 'round'; g.strokeStyle = INK;
            g.beginPath(); g.moveTo(0, -s * 0.26); g.lineTo(0, -s * 0.04); g.lineTo(-s * 0.12, s * 0.14); g.moveTo(0, -s * 0.04); g.lineTo(s * 0.12, s * 0.14);
            g.moveTo(0, -s * 0.22); g.lineTo(-s * 0.13, -s * 0.08); g.moveTo(0, -s * 0.22); g.lineTo(s * 0.13, -s * 0.1); g.stroke();
            for (let i = -2; i <= 2; i++) g.fillRect(i * s * 0.17 - s * 0.06, s * 0.2, s * 0.12, s * 0.1);
        },
        water(g, s) {                      // a car up to its wheels in waves
            g.fillRect(-s * 0.26, -s * 0.16, s * 0.52, s * 0.16); g.fillRect(-s * 0.16, -s * 0.3, s * 0.3, s * 0.15);
            g.lineWidth = s * 0.06; g.strokeStyle = INK;
            for (const y of [s * 0.08, s * 0.22]) { g.beginPath(); for (let i = 0; i <= 8; i++) { const x = -s * 0.4 + i * s * 0.1; g[i ? 'lineTo' : 'moveTo'](x, y + (i % 2 ? -s * 0.04 : s * 0.02)); } g.stroke(); }
        },
    };
    function warning(g, w, h, sym) {       // red bordered triangle on white (the plate itself is a triangle)
        g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
        const b = Math.min(w, h) * 0.09;
        g.beginPath(); g.moveTo(w / 2, b * 0.6); g.lineTo(w - b * 0.7, h - b * 0.5); g.lineTo(b * 0.7, h - b * 0.5); g.closePath();
        g.lineWidth = b; g.lineJoin = 'round'; g.strokeStyle = RED; g.stroke();
        g.save(); g.translate(w / 2, h * 0.64); g.fillStyle = INK; (pict[sym] || (() => {}))(g, Math.min(w, h) * 0.5); g.restore();
    }
    function goods(g, w, h, art) {
        let a = 0; for (const c of art) a = (a * 31 + c.charCodeAt(0)) | 0;
        const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
        const pick = l => l[Math.floor(rnd() * l.length) % l.length], R = (p, q) => p + (q - p) * rnd(), m = Math.min(w, h);
        const box = (c, x, y, bw, bh) => { g.fillStyle = c; g.fillRect(x * w, y * h, bw * w, bh * h); };
        const dot = (c, x, y, r, ky = 1) => { g.fillStyle = c; g.beginPath(); g.ellipse(x * w, y * h, r * m, r * m * ky, 0, 0, 7); g.fill(); };
        const shelf = (y, c = '#6A5A44') => box(c, 0, y, 1, 0.014);
        const rows = (n, y0, y1, fn, c) => { for (let r = 0; r < n; r++) { const y = y0 + (y1 - y0) * (r + 1) / n; shelf(y, c); fn(y, (y1 - y0) / n, r); } };
        const runX = (fn, x0 = 0.015, x1 = 0.985, gap = 0.006) => { let x = x0; while (x < x1) x += fn(x) + gap; };
        const P = {
            sweets() {                                                    // cream, glass tiers, wide trays of pink, pistachio, saffron and white, a marigold string
                box('#EFE3C6', 0, 0, 1, 1); box('#E1CFA4', 0, 0.56, 1, 0.44);
                runX(x => { dot(pick(['#F08A16', '#F8A81E']), x + 0.02, 0.05 + 0.03 * Math.sin(x * 9), 0.024); return 0.04; }, 0.01, 0.99, 0);
                rows(3, 0.1, 0.92, (y, rh) => { runX(x => { const bw = R(0.13, 0.2); box('#B8BCC0', x, y - 0.024, bw, 0.02); const c = pick(['#F2B6C6', '#9CC76E', '#F4A63A', '#FBF5E4', '#E2783A', '#E6D28A', '#C96FA0']); const nn = Math.max(2, Math.floor(bw / 0.042));
                    for (let i = 0; i < nn; i++) dot(c, x + (i + 0.5) * bw / nn, y - 0.046, 0.024, 0.9); for (let i = 0; i < nn - 1; i++) dot(c, x + (i + 1) * bw / nn, y - 0.074, 0.023, 0.9); return bw; }, 0.02, 0.96, 0.02); }, '#A8957A');
            },
            kirana() {                                                    // hanging sachet strips over tins and sacks: bright, dense, vertical at the top, round and low at the foot
                box('#9C8866', 0, 0, 1, 1);
                runX(x => { const bw = R(0.03, 0.05), l = R(0.28, 0.46), c = pick(['#D9352A', '#F2C12E', '#2B7BD5', '#23A36B', '#F28C28', '#8E3FAD', '#E84A8A', '#F4F1E8']); box(c, x, 0.02, bw, l); box('rgba(255,255,255,0.35)', x, 0.02, bw * 0.3, l); for (let y = 0.05; y < l; y += 0.05) box('rgba(0,0,0,0.25)', x, y, bw, 0.006); return bw; }, 0.01, 0.99, 0.004);
                shelf(0.54); runX(x => { const bw = R(0.06, 0.09), bh = R(0.08, 0.12); box(pick(['#C9A23C', '#B5523F', '#E7D9B0', '#7E8F4F', '#3F7FA0']), x, 0.54 - bh, bw, bh); return bw; }, 0.015, 0.98, 0.006);
                runX(x => { const r = R(0.075, 0.1); dot(pick(['#BFA476', '#C9B184', '#AD9468']), x + r * 1.1, 0.92 - r * 0.6, r, 1.3); dot(pick(['#E8C74A', '#F4EFE0', '#C8552A', '#8FA84E']), x + r * 1.1, 0.84 - r * 1.05, r * 0.72, 0.42); return r * 2.2; }, 0.01, 0.97, 0.01);
                box('#57483A', 0, 0.94, 1, 0.06);
            },
            chai() {                                                      // a smoke darkened wall, a green menu board, a row of glasses, a kettle: the only dark warm one
                box('#3B2A20', 0, 0, 1, 1); box('#4C382A', 0, 0.62, 1, 0.38);
                box('#1E4634', 0.08, 0.1, 0.42, 0.32); box('#8A6A3F', 0.08, 0.1, 0.42, 0.012); for (let i = 0; i < 6; i++) box('#E8E4D0', 0.12, 0.15 + i * 0.042, R(0.2, 0.32), 0.012);
                box('#C9A23C', 0.6, 0.1, 0.3, 0.2); dot('#B5452E', 0.75, 0.2, 0.06); shelf(0.56, '#6E5238');
                runX(x => { box('#D9B98A', x, 0.49, 0.042, 0.068); box('#7A4A26', x, 0.515, 0.042, 0.042); return 0.042; }, 0.05, 0.62, 0.014);
                dot('#B8BCC0', 0.8, 0.49, 0.082, 0.95); box('#B8BCC0', 0.74, 0.39, 0.12, 0.03); box('#9A9EA4', 0.87, 0.46, 0.08, 0.018);
                rows(1, 0.62, 0.94, y => { runX(x => { dot(pick(['#C98B5A', '#E8C07A', '#D9772A']), x + 0.05, y - 0.08, 0.075, 0.95); box('rgba(230,240,245,0.32)', x, y - 0.17, 0.1, 0.16); return 0.1; }, 0.04, 0.95, 0.02); }, '#6E5238');
            },
            cloth() {                                                     // folded stacks and long drapes: wide saturated bands, a border at the foot of each. No small things at all
                box('#7A6A54', 0, 0, 1, 1);
                runX(x => { const bw = R(0.13, 0.2), c = pick(['#C1121F', '#E8792A', '#D4A017', '#1E7A4C', '#1864AB', '#A61E7D', '#6A1B9A', '#D9480F', '#0F6B5C']), l = R(0.5, 0.62); box(c, x, 0.03, bw, l); box('#E8C65A', x, 0.03 + l - 0.05, bw, 0.03); box('rgba(255,255,255,0.13)', x + bw * 0.6, 0.03, bw * 0.14, l); box('rgba(0,0,0,0.16)', x + bw * 0.25, 0.03, bw * 0.1, l); return bw; }, 0.012, 0.985, 0.012);
                shelf(0.7, '#4A3C2C'); for (let c = 0; c < 4; c++) { const x = 0.02 + c * 0.245; for (let i = 0; i < 6; i++) box(pick(['#B5452E', '#F2C230', '#2F7D6A', '#3F6C8A', '#C9607A', '#F4EDDC']), x, 0.72 + i * 0.043, 0.225, 0.039); }
            },
            tailor() {                                                    // pale wall, a rail of pale shirts, a mirror, a paper pattern, bolts at the foot
                box('#CBD8DC', 0, 0, 1, 1); box('#6E675A', 0, 0.075, 1, 0.012);
                runX(x => { const bw = R(0.07, 0.1), c = pick(['#F7F5EE', '#BFD3E6', '#E8C0C8', '#D6D2A2', '#C9C3DD', '#F0D9B5']); g.fillStyle = c; g.beginPath(); g.moveTo(x * w, 0.09 * h); g.lineTo((x + bw) * w, 0.09 * h); g.lineTo((x + bw * 0.92) * w, 0.46 * h); g.lineTo((x + bw * 0.08) * w, 0.46 * h); g.closePath(); g.fill(); box('rgba(0,0,0,0.12)', x + bw * 0.47, 0.1, bw * 0.06, 0.35); return bw; }, 0.02, 0.62, 0.012);
                box('#8A6A3F', 0.68, 0.08, 0.27, 0.44); box('#DDE8EC', 0.7, 0.1, 0.23, 0.4); box('rgba(255,255,255,0.5)', 0.74, 0.12, 0.05, 0.36);
                box('#EFE6CF', 0.04, 0.56, 0.3, 0.3); for (let i = 0; i < 5; i++) box('#8A9AA8', 0.07, 0.6 + i * 0.045, R(0.1, 0.24), 0.008);
                runX(x => { box(pick(['#3F4A5A', '#8A6A4A', '#C9B79A', '#5C6F5C']), x, 0.6, 0.075, 0.36); box('rgba(255,255,255,0.14)', x + 0.012, 0.6, 0.014, 0.36); return 0.075; }, 0.38, 0.97, 0.012);
            },
            tools() {                                                     // grey pegboard, spanners and coils, long pipes across, paint tins stacked
                box('#5B5D58', 0, 0, 1, 1); for (let i = 0; i < 26; i++) for (let j = 0; j < 12; j++) box('rgba(0,0,0,0.2)', 0.02 + i * 0.038, 0.03 + j * 0.03, 0.006, 0.006);
                for (let i = 0; i < 7; i++) { const x = 0.05 + i * 0.135, l = R(0.14, 0.26); box('#A9AEB4', x, 0.06, 0.018, l); dot(pick(['#A9AEB4', '#C8231B', '#E9B21E']), x + 0.009, 0.06 + l, 0.03); }
                for (let i = 0; i < 2; i++) { g.lineWidth = m * 0.022; g.strokeStyle = pick(['#C8231B', '#E8792A', '#2F7D58']); for (let k = 0; k < 4; k++) { g.beginPath(); g.arc((0.74 + i * 0.16) * w, 0.2 * h, m * (0.055 + k * 0.012), 0, 7); g.stroke(); } }
                for (let i = 0; i < 6; i++) box(pick(['#A9AEB4', '#E8792A', '#8E9196', '#3F6C8A']), 0, 0.42 + i * 0.026, 1, 0.017);
                for (let i = 0; i < 3; i++) runX(x => { const c = pick(['#C8231B', '#1E5AA8', '#E9B21E', '#EDEDEA', '#2F7D58']); box(c, x, 0.9 - (i + 1) * 0.105, 0.09, 0.098); box('#C9CCD0', x, 0.9 - (i + 1) * 0.105, 0.09, 0.016); box('#EDEDEA', x + 0.018, 0.9 - (i + 1) * 0.105 + 0.03, 0.054, 0.04); return 0.09; }, 0.02 + i * 0.05, 0.98 - i * 0.05, 0.008);
                box('#3A3B38', 0, 0.9, 1, 0.1);
            },
            clinic() {                                                    // white shelves, small pale boxes, a big green cross: the lightest wall on the street
                box('#EEF3F0', 0, 0, 1, 1); dot('#FFFFFF', 0.5, 0.17, 0.13); box('#2FA35A', 0.46, 0.06, 0.08, 0.22); box('#2FA35A', 0.39, 0.13, 0.22, 0.08);
                rows(4, 0.3, 0.95, (y, rh) => { runX(x => { const bw = R(0.035, 0.07), bh = rh * R(0.45, 0.72); box(pick(['#FFFFFF', '#D3E0D8', '#B4CCD8', '#F4E6C8', '#CBE3D0', '#F2D0D4']), x, y - bh, bw, bh); return bw; }, 0.015, 0.98, 0.006); }, '#AEBBB4');
            },
            phones() {                                                    // a white wall, a grid of phones with lit screens, a big blue panel
                box('#F2F5F8', 0, 0, 1, 1); const gr = g.createLinearGradient(0, 0, 0, h * 0.42); gr.addColorStop(0, '#123E9C'); gr.addColorStop(1, '#3FA8F0'); g.fillStyle = gr; g.fillRect(0, 0, w, h * 0.34);
                box('#14161C', 0.68, 0.05, 0.15, 0.25); box('#7CC4FF', 0.695, 0.07, 0.12, 0.21); box('#F4F8FF', 0.08, 0.1, 0.46, 0.05); box('#F4F8FF', 0.08, 0.19, 0.3, 0.035);
                for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) { const x = 0.035 + c * 0.118, y = 0.385 + r * 0.14; box('#14161C', x, y, 0.08, 0.115); box(pick(['#7CC4FF', '#F7B267', '#9BE3C8', '#C9B6FF', '#FFFFFF']), x + 0.008, y + 0.01, 0.064, 0.09); }
                box('#DDE3EA', 0, 0.95, 1, 0.05);
            },
            tv() {                                                        // screens: large dark frames with bright pictures, fans above
                box('#494E55', 0, 0, 1, 1);
                for (let i = 0; i < 3; i++) { const x = 0.05 + i * 0.32; dot('#C9CFD4', x + 0.11, 0.13, 0.09); dot('#494E55', x + 0.11, 0.13, 0.02); box('#8E939B', x + 0.105, 0.2, 0.012, 0.05); }
                for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) { const x = 0.035 + c * 0.32, y = 0.28 + r * 0.33; box('#111216', x, y, 0.29, 0.28); const cc = pick(['#4FA3FF', '#FF7A59', '#3CC8A0', '#B48CFF', '#FFD166']); box(cc, x + 0.012, y + 0.016, 0.266, 0.23); box('rgba(255,255,255,0.3)', x + 0.03, y + 0.1, 0.13, 0.05); box('rgba(0,0,0,0.25)', x + 0.14, y + 0.03, 0.11, 0.1); }
                box('#2A2C31', 0, 0.95, 1, 0.05);
            },
            books() {                                                     // the one bookshop: spines, as before, on warm shelves
                box('#6A5A44', 0, 0, 1, 1); rows(6, 0.02, 0.98, (y, rh) => { runX(x => { const bw = R(0.012, 0.03), bh = rh * R(0.62, 0.88); box(pick(['#2C5F8A', '#8A2C2C', '#2F7D58', '#C79A2E', '#5B3B7A', '#E8E1CF', '#303642']), x, y - bh - 0.012, bw, bh); return bw; }, 0.012, 0.975, 0.004); }, 'rgba(30,26,22,0.9)');
            },
            print() {                                                     // posters and wedding cards pinned edge to edge, reams at the foot
                box('#D8D4C8', 0, 0, 1, 1);
                for (let r = 0; r < 3; r++) runX(x => { const bw = R(0.09, 0.15); box(pick(['#F4F1E8', '#FFE28A', '#F4C6C6', '#BFD3E6', '#E8792A', '#C1121F', '#2F7D58']), x, 0.03 + r * 0.22, bw, 0.2); box('rgba(0,0,0,0.3)', x + bw * 0.15, 0.06 + r * 0.22, bw * 0.7, 0.012); box('rgba(0,0,0,0.18)', x + bw * 0.15, 0.1 + r * 0.22, bw * 0.45, 0.01); return bw; }, 0.02, 0.97, 0.012);
                runX(x => { const bh = R(0.14, 0.26); box('#F7F5EE', x, 0.96 - bh, 0.15, bh); for (let y = 0.96 - bh; y < 0.96; y += 0.03) box('rgba(0,0,0,0.1)', x, y, 0.15, 0.006); return 0.15; }, 0.02, 0.96, 0.02);
            },
            photo() {                                                     // a blue wall of framed portraits
                box('#2C4F73', 0, 0, 1, 1);
                for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) { const x = 0.04 + c * 0.24 + R(-0.01, 0.01), y = 0.05 + r * 0.31 + R(-0.01, 0.01); box('#E8DFC8', x, y, 0.2, 0.27); box(pick(['#8A6A4A', '#6E4A34', '#A98A68', '#556B7A']), x + 0.02, y + 0.022, 0.16, 0.226); dot('#E2C49E', x + 0.1, y + 0.1, 0.03, 1.1); box('rgba(30,30,40,0.5)', x + 0.05, y + 0.15, 0.1, 0.098); }
            },
            optical() {                                                   // white pegs of spectacles, a big eye chart
                box('#EDF1F4', 0, 0, 1, 1); box('#F9F9F6', 0.68, 0.06, 0.27, 0.42); for (let i = 0; i < 6; i++) box('#1E2228', 0.815 - (6 - i) * 0.018, 0.09 + i * 0.062, (6 - i) * 0.036, 0.03);
                for (let r = 0; r < 6; r++) for (let c = 0; c < 4; c++) { const x = 0.08 + c * 0.145, y = 0.08 + r * 0.14, cc = pick(['#1E2228', '#7A3F2A', '#2B5FA8', '#8E3FAD', '#B8912A']); g.lineWidth = m * 0.012; g.strokeStyle = cc; for (const d of [-0.028, 0.028]) { g.beginPath(); g.ellipse((x + d) * w, y * h, 0.024 * w, 0.021 * h, 0, 0, 7); g.stroke(); } }
            },
            bakery() {                                                    // warm tiles, loaves and cake tiers, jars of biscuits
                box('#E7C89C', 0, 0, 1, 1); for (let i = 0; i < 9; i++) box('rgba(255,255,255,0.14)', i * 0.112, 0, 0.006, 1);
                rows(3, 0.04, 0.92, (y, rh, r) => { runX(x => { if (r === 0) { const q = 0.12; box('rgba(235,240,245,0.5)', x, y - 0.2, q, 0.19); dot(pick(['#C98B5A', '#E8C07A', '#8A5A34']), x + q / 2, y - 0.06, 0.05, 0.7); return q; } const q = R(0.13, 0.2); dot(r === 1 ? pick(['#B8743C', '#D9A066', '#9C5F30']) : pick(['#F4D3D9', '#FFF4E6', '#F2B6C6', '#D9A066']), x + q / 2, y - 0.05, q * 0.42, 0.42); if (r === 2) box(pick(['#F4D3D9', '#FFF4E6']), x + q * 0.12, y - 0.11, q * 0.76, 0.05); return q; }, 0.02, 0.95, 0.014); }, '#9C7A52');
            },
            juice() {                                                     // a lime green wall, heaps of oranges, mosambi and melon, posters of a glass
                box('#C7DDA0', 0, 0, 1, 1); box('#F28C28', 0.08, 0.06, 0.2, 0.3); box('#FFF2CC', 0.14, 0.12, 0.08, 0.17); box('#23A36B', 0.36, 0.06, 0.2, 0.3); box('#FFF2CC', 0.42, 0.12, 0.08, 0.17); box('#D9352A', 0.64, 0.06, 0.2, 0.3); box('#FFF2CC', 0.7, 0.12, 0.08, 0.17);
                for (let r = 0; r < 4; r++) runX(x => { dot(pick(['#F28C28', '#F2B134', '#7CB342', '#E8611A', '#9CBF3A']), x + 0.04, 0.9 - r * 0.115, 0.058); return 0.08; }, 0.02 + (r % 2) * 0.04 + r * 0.02, 0.97 - r * 0.02, 0.004);
                box('#6E5238', 0, 0.94, 1, 0.06);
            },
            paan() {                                                      // a small red and green wall, sheets of foil sachets, a heap of leaves
                box('#7A1E2B', 0, 0, 1, 1); runX(x => { const l = R(0.3, 0.52), bw = R(0.026, 0.04); box(pick(['#D8D2C4', '#E9C23A', '#D9352A', '#23A36B', '#F4F1E8']), x, 0.02, bw, l); return bw; }, 0.01, 0.99, 0.008);
                for (let i = 0; i < 26; i++) dot(pick(['#3F7F3A', '#5CA04A', '#2F6B3A']), R(0.08, 0.92), R(0.66, 0.92), R(0.05, 0.09), 0.55); box('#3F2A1E', 0, 0.94, 1, 0.06);
            },
            food() {                                                      // steel and heat: a tiled wall, big pans, a heap of jalebi orange, a menu
                box('#D2C4A6', 0, 0, 1, 1); for (let r = 0; r < 7; r++) box('rgba(90,70,40,0.14)', 0, r * 0.14, 1, 0.006); for (let c = 0; c < 8; c++) box('rgba(90,70,40,0.14)', c * 0.125, 0, 0.006, 1);
                box('#7A1E2B', 0.06, 0.06, 0.4, 0.28); for (let i = 0; i < 5; i++) box('#F4E9D2', 0.09, 0.09 + i * 0.05, R(0.2, 0.34), 0.016);
                dot('#B8BCC0', 0.72, 0.2, 0.15); dot('#E8E4DC', 0.72, 0.2, 0.11);
                shelf(0.52, '#8E9196'); runX(x => { dot(pick(['#8E9196', '#B8BCC0', '#6E7177']), x + 0.08, 0.52 - 0.075, 0.09, 0.82); return 0.16; }, 0.03, 0.9, 0.02);
                box('#A9AEB4', 0, 0.62, 1, 0.34); for (let i = 0; i < 3; i++) { const x = 0.17 + i * 0.32; dot('#26262A', x, 0.76, 0.12, 0.42); dot(['#E8901E', '#E8B23A', '#D9772A'][i], x, 0.74, 0.1, 0.33); } box('#6E7177', 0, 0.94, 1, 0.06);
            },
            games() {                                                     // dark, posters and light strips, a shelf of pads
                box('#171A2C', 0, 0, 1, 1); for (let i = 0; i < 4; i++) { const x = 0.04 + i * 0.24, c = pick(['#2C3060', '#7A3F9A', '#2F7FA0', '#B03A6A', '#2A8F78']); box(c, x, 0.06, 0.2, 0.36); box('rgba(255,255,255,0.75)', x + 0.03, 0.34, 0.14, 0.022); dot('rgba(255,255,255,0.3)', x + 0.1, 0.19, 0.055); }
                box('#00C9A7', 0, 0.47, 1, 0.012); box('#B04DFF', 0, 0.495, 1, 0.012);
                rows(2, 0.5, 0.96, (y, rh) => { runX(x => { const bw = R(0.05, 0.09), bh = rh * R(0.48, 0.74); box(pick(['#2C3060', '#7A3F9A', '#2F7FA0', '#B03A6A', '#2A8F78', '#C9CFE0', '#3A3F66']), x, y - bh, bw, bh); return bw; }, 0.015, 0.975, 0.008); }, '#30344E');
            },
        };
        (P[art] || P.kirana)();
    }
    const NEONC = { cyan: '#00FFCC', pink: '#FF2D9A', amber: '#FFB020', blue: '#4FA3FF', violet: '#B04DFF', red: '#FF4A3C', green: '#3CFF7A', white: '#FFF4E0' };
    const lum = hex => { const v = parseInt(hex.replace('#', ''), 16); return 0.3 * (v >> 16 & 255) / 255 + 0.59 * (v >> 8 & 255) / 255 + 0.11 * (v & 255) / 255; };
    function icon(g, kind, x, y, s, col) {
        g.save(); g.translate(x, y); g.fillStyle = col; g.strokeStyle = col; g.lineWidth = s * 0.09; g.lineCap = 'round'; g.lineJoin = 'round';
        if (kind === 'pad') {                       // a generic gamepad, no console's own shape
            g.beginPath(); g.moveTo(-s * 0.5, -s * 0.18); g.lineTo(s * 0.5, -s * 0.18); g.quadraticCurveTo(s * 0.72, -s * 0.18, s * 0.66, s * 0.22);
            g.quadraticCurveTo(s * 0.6, s * 0.42, s * 0.36, s * 0.2); g.lineTo(-s * 0.36, s * 0.2); g.quadraticCurveTo(-s * 0.6, s * 0.42, -s * 0.66, s * 0.22);
            g.quadraticCurveTo(-s * 0.72, -s * 0.18, -s * 0.5, -s * 0.18); g.closePath(); g.stroke();
            g.fillRect(-s * 0.42, -s * 0.04, s * 0.2, s * 0.06); g.fillRect(-s * 0.35, -s * 0.11, s * 0.06, s * 0.2);
            for (const [a, b] of [[0.3, -0.06], [0.42, 0.04], [0.3, 0.12], [0.18, 0.04]]) { g.beginPath(); g.arc(s * a, s * b, s * 0.035, 0, 7); g.fill(); }
        } else if (kind === 'cup') {                // a chai glass with steam
            g.beginPath(); g.moveTo(-s * 0.25, -s * 0.2); g.lineTo(s * 0.25, -s * 0.2); g.lineTo(s * 0.18, s * 0.3); g.lineTo(-s * 0.18, s * 0.3); g.closePath(); g.stroke();
            for (const dx of [-0.1, 0.05]) { g.beginPath(); g.moveTo(s * dx, -s * 0.3); g.quadraticCurveTo(s * (dx + 0.08), -s * 0.4, s * dx, -s * 0.5); g.stroke(); }
        } else if (kind === 'cross') { g.fillRect(-s * 0.12, -s * 0.38, s * 0.24, s * 0.76); g.fillRect(-s * 0.38, -s * 0.12, s * 0.76, s * 0.24);
        } else if (kind === 'phone') { g.beginPath(); g.roundRect ? g.roundRect(-s * 0.2, -s * 0.42, s * 0.4, s * 0.84, s * 0.06) : g.rect(-s * 0.2, -s * 0.42, s * 0.4, s * 0.84); g.stroke(); g.beginPath(); g.arc(0, s * 0.3, s * 0.035, 0, 7); g.fill();
        } else if (kind === 'scissors') { for (const a of [-1, 1]) { g.beginPath(); g.moveTo(a * s * 0.28, -s * 0.42); g.lineTo(-a * s * 0.08, s * 0.14); g.stroke(); g.beginPath(); g.arc(-a * s * 0.16, s * 0.28, s * 0.13, 0, 7); g.stroke(); }
        } else if (kind === 'spanner') { g.save(); g.rotate(0.7); g.fillRect(-s * 0.07, -s * 0.24, s * 0.14, s * 0.62); g.beginPath(); g.arc(0, -s * 0.3, s * 0.2, 0.9, 5.4 + 0.0); g.lineWidth = s * 0.12; g.stroke(); g.restore();
        } else if (kind === 'sweet') { for (const [a, b] of [[0, -0.2], [-0.2, 0.14], [0.2, 0.14]]) { g.beginPath(); g.arc(s * a, s * b, s * 0.17, 0, 7); g.fill(); }
        } else if (kind === 'hanger') { g.beginPath(); g.moveTo(-s * 0.42, s * 0.24); g.lineTo(0, -s * 0.1); g.lineTo(s * 0.42, s * 0.24); g.closePath(); g.stroke(); g.beginPath(); g.arc(s * 0.05, -s * 0.24, s * 0.09, 3.2, 8.2); g.stroke();
        } else if (kind === 'glasses') { for (const a of [-1, 1]) { g.beginPath(); g.arc(a * s * 0.24, 0, s * 0.17, 0, 7); g.stroke(); } g.beginPath(); g.moveTo(-s * 0.07, 0); g.lineTo(s * 0.07, 0); g.stroke();
        } else if (kind === 'camera') { g.strokeRect(-s * 0.38, -s * 0.22, s * 0.76, s * 0.5); g.fillRect(-s * 0.14, -s * 0.32, s * 0.28, s * 0.1); g.beginPath(); g.arc(0, s * 0.03, s * 0.15, 0, 7); g.stroke();
        } else if (kind === 'book') { g.beginPath(); g.moveTo(0, -s * 0.24); g.quadraticCurveTo(-s * 0.2, -s * 0.34, -s * 0.42, -s * 0.26); g.lineTo(-s * 0.42, s * 0.28); g.quadraticCurveTo(-s * 0.2, s * 0.2, 0, s * 0.3); g.quadraticCurveTo(s * 0.2, s * 0.2, s * 0.42, s * 0.28); g.lineTo(s * 0.42, -s * 0.26); g.quadraticCurveTo(s * 0.2, -s * 0.34, 0, -s * 0.24); g.lineTo(0, s * 0.3); g.stroke();
        } else if (kind === 'bulb') { g.beginPath(); g.arc(0, -s * 0.1, s * 0.24, 0, 7); g.stroke(); g.fillRect(-s * 0.1, s * 0.16, s * 0.2, s * 0.12);
        }
        g.restore();
    }
    function pixelArt(g, rows, x, y, cell, pal) { rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const ch = r[i]; if (ch === '.') continue; g.fillStyle = pal[ch]; g.fillRect(x + i * cell, y + j * cell, cell + 0.5, cell + 0.5); } }); }
    const HERO = ['....aaaa....', '...aaaaaa...', '..aaaaaaaa..', '...ssssss...', '...sesses...', '...ssssss...', '....ssss....', '..hhhhhhhb..', '.shhhhhhhbb.', '.shhhhhhhbb.', '.shhhhhhhb..', '...hhhhhh...', '...pp..pp...', '...pp..pp...', '...pp..pp...', '..kkk..kkk..'];
    const HEART = ['.rr...rr.', 'rrrr.rrrr', 'rrrrrrrrr', 'rrrrrrrrr', '.rrrrrrr.', '..rrrrr..', '...rrr...', '....r....'];
    function boards(g, gg, sg, x, y, w, h) {
        const neon = NEONC[sg.neon] || '#FFFFFF', bg = sg.bg || '#222222', dark = lum(bg) < 0.45, ink = sg.ink || (dark ? '#F4F1E8' : '#16161C');
        g.fillStyle = bg; g.fillRect(0, 0, w, h);
        if (sg.kind === 'shop' || sg.kind === 'arch') {
            const pad = h * 0.12, hasHi = !!sg.hi, ic = sg.icon || (sg.text === 'MEDICAL' ? 'cross' : sg.text.includes('CHAI') ? 'cup' : sg.gamer ? 'pad' : null);
            const tx = ic ? h * 1.0 : pad, tw = w - tx - pad;
            if (sg.gamer || sg.kind === 'arch') {           // neon tube lettering: pale tubes by day, glowing at night
                g.fillStyle = '#0D0F18'; g.fillRect(0, 0, w, h);
                const sz = fit(g, sg.text, tw, h * 0.56, '700 Orbitron, sans-serif');
                g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineWidth = Math.max(1.5, sz * 0.05); g.strokeStyle = 'rgba(235,240,245,0.85)';
                g.strokeText(sg.text, tx, h * 0.53); if (ic) icon(g, ic, h * 0.5, h * 0.52, h * 0.7, 'rgba(235,240,245,0.75)');
                gg.font = g.font; gg.textAlign = 'left'; gg.textBaseline = 'middle'; gg.shadowColor = neon; gg.shadowBlur = sz * 0.28; gg.lineWidth = Math.max(1.5, sz * 0.06);
                gg.strokeStyle = neon; gg.strokeText(sg.text, tx, h * 0.53); if (ic) icon(gg, ic, h * 0.5, h * 0.52, h * 0.7, neon);
            } else {
                const style = sg.style || 0;                // painted boards: a darker hem, a band at the top and foot, or an edge line
                if (style === 1) { g.fillStyle = sg.band || (dark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.12)'); g.fillRect(0, 0, w, h * 0.1); g.fillRect(0, h * 0.9, w, h * 0.1); }
                else if (style === 2) { g.strokeStyle = sg.band || ink; g.lineWidth = Math.max(1.5, h * 0.035); g.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h - h * 0.1); }
                else { g.fillStyle = dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'; g.fillRect(0, h * 0.84, w, h * 0.16); }
                g.textBaseline = 'middle'; g.fillStyle = ink;
                if (ic) icon(g, ic, h * 0.5, h * 0.5, h * 0.66, ic === 'cross' ? '#2FBF5A' : (sg.band || ink));
                if (hasHi && w / h < 3.1) {                 // a narrow board: two lines
                    g.textAlign = 'center'; const cx = tx + tw / 2;
                    fit(g, sg.hi, tw, h * 0.5, `700 ${DEVA}`); g.fillText(sg.hi, cx, h * 0.34);
                    fit(g, sg.text, tw, h * 0.3, '700 Rajdhani, sans-serif'); g.fillText(sg.text, cx, h * 0.76);
                } else if (hasHi) {                         // a wide board: Hindi then the name, the pair centred
                    g.textAlign = 'left';
                    const hiSize = fit(g, sg.hi, tw * 0.46, h * 0.66, `700 ${DEVA}`), hiW = g.measureText(sg.hi).width, gap = h * 0.28;
                    fit(g, sg.text, Math.max(tw - hiW - gap, tw * 0.3), h * 0.5, '700 Rajdhani, sans-serif'); const enW = g.measureText(sg.text).width, enFont = g.font;
                    const x0 = tx + Math.max(0, (tw - hiW - gap - enW) / 2);
                    setFont(g, hiSize, `700 ${DEVA}`); g.fillText(sg.hi, x0, h * 0.5);
                    g.font = enFont; g.fillText(sg.text, x0 + hiW + gap, h * 0.53);
                } else { g.textAlign = 'center'; fit(g, sg.text, tw, h * 0.66, '700 Rajdhani, sans-serif'); g.fillText(sg.text, tx + tw / 2, h * 0.53); }
                if (sg.lit === 'back') { gg.globalAlpha = 0.55; gg.drawImage(g.canvas, x, y, w, h, 0, 0, w, h); gg.globalAlpha = 1; }
            }
        } else if (sg.kind === 'blade') {
            g.fillStyle = '#121218'; g.fillRect(0, 0, w, h);
            const chars = [...sg.text], deva = /[ऀ-ॿ]/.test(sg.text);
            g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = Math.max(2, w * 0.05); g.strokeStyle = 'rgba(235,240,245,0.7)';
            gg.textAlign = 'center'; gg.textBaseline = 'middle'; gg.shadowColor = neon; gg.shadowBlur = w * 0.25; gg.lineWidth = Math.max(2, w * 0.08); gg.strokeStyle = neon;
            if (deva) { g.save(); g.translate(w / 2, h / 2); g.rotate(Math.PI / 2); fit(g, sg.text, h * 0.8, w * 0.7, `700 ${DEVA}`); g.strokeText(sg.text, 0, 0); const f = g.font; g.restore();
                gg.save(); gg.translate(w / 2, h / 2); gg.rotate(Math.PI / 2); gg.font = f; gg.strokeText(sg.text, 0, 0); gg.restore(); }
            else { const cs = Math.min(w * 0.72, h / (chars.length + 0.6)); g.font = `700 ${cs}px Orbitron, sans-serif`; gg.font = g.font;
                chars.forEach((c, i) => { const cy = h / 2 + (i - (chars.length - 1) / 2) * cs * 1.05; g.strokeText(c, w / 2, cy); gg.strokeText(c, w / 2, cy); }); }
        } else if (sg.kind === 'bill' || sg.kind === 'fob') {
            const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#0B0D18'); gr.addColorStop(1, '#1A1440'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
            const art = sg.art || '';
            if (art.startsWith('start')) {
                g.fillStyle = '#00FFCC'; g.fillRect(w * 0.06, h * 0.76, w * 0.18, h * 0.04);
                g.fillStyle = '#FFFFFF'; g.textAlign = 'left'; g.textBaseline = 'middle';
                fit(g, 'PRESS START', w * (art === 'start_long' ? 0.62 : 0.86), h * (art === 'start_long' ? 0.62 : 0.36), '700 Orbitron, sans-serif'); g.fillText('PRESS START', w * 0.06, h * 0.43);
                if (art === 'start_long') icon(g, 'pad', w * 0.84, h * 0.5, h * 0.9, '#00FFCC');
                else { g.font = `500 ${h * 0.09}px Orbitron, sans-serif`; g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillText('PLAYER 1', w * 0.06, h * 0.86); }
            } else if (art === 'heart') {
                const cell = h * 0.075; pixelArt(g, HEART, w * 0.1, h * 0.2, cell, { r: '#FF3B5C' });
                g.fillStyle = '#3CFF7A'; g.textBaseline = 'middle'; g.textAlign = 'left'; fit(g, '1UP', w * 0.4, h * 0.42, '700 Orbitron, sans-serif'); g.fillText('1UP', w * 0.52, h * 0.5);
            } else if (art.startsWith('bars')) {
                g.fillStyle = '#FFFFFF'; g.textAlign = 'left'; g.textBaseline = 'middle';
                fit(g, 'LEVEL UP', w * 0.5, h * 0.42, '700 Orbitron, sans-serif'); g.fillText('LEVEL UP', w * 0.06, h * 0.36);
                for (let i = 0; i < 20; i++) { g.fillStyle = i < 14 ? '#00FFCC' : 'rgba(255,255,255,0.18)'; g.fillRect(w * 0.06 + i * w * 0.044, h * 0.66, w * 0.034, h * 0.14); }
            }
            if (sg.lit === 'back') { gg.globalAlpha = 0.6; gg.drawImage(g.canvas, x, y, w, h, 0, 0, w, h); gg.globalAlpha = 1; }
        } else if (sg.kind === 'mural') {                  // painted wall art: flat colours over the plaster
            const pal = { controller: ['#E9C46A', '#264653', '#E76F51'], pixelhero: ['#9AD1D4', '#1B3A4B', '#F4A261'], chai: ['#F2CC8F', '#81B29A', '#3D405B'],
                dpad: ['#F28482', '#84A59D', '#F6BD60'], pixelhero2: ['#CDB4DB', '#3A0CA3', '#FFC8DD'] }[sg.art] || ['#ddd', '#333', '#999'];
            g.fillStyle = pal[0]; g.fillRect(0, 0, w, h);
            g.fillStyle = pal[1]; g.beginPath(); g.arc(w * 0.78, h * 0.22, Math.min(w, h) * 0.32, 0, 7); g.fill();
            if (sg.art === 'controller' || sg.art === 'dpad') icon(g, 'pad', w * 0.5, h * 0.55, Math.min(w, h) * 0.75, pal[2]);
            else if (sg.art.startsWith('pixelhero')) { const cell = Math.min(w / 16, h / 20);
                pixelArt(g, HERO, (w - 12 * cell) / 2, (h - 16 * cell) / 2, cell, { a: pal[2], s: '#C99268', e: '#1B1B1B', h: pal[1], b: '#00B894', p: '#2D3047', k: '#F4F1E8' }); }
            else if (sg.art === 'chai') { icon(g, 'cup', w * 0.45, h * 0.58, Math.min(w, h) * 0.6, pal[2]); g.fillStyle = pal[2]; g.textAlign = 'center'; g.textBaseline = 'middle';
                fit(g, 'चाय', w * 0.7, h * 0.18, `700 ${DEVA}`); g.fillText('चाय', w * 0.45, h * 0.18); }
            let a = 0; for (const c of sg.art) a = (a * 31 + c.charCodeAt(0)) | 0;       // weathering, the same every load
            const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
            g.globalAlpha = 0.12; for (let i = 0; i < 40; i++) { g.fillStyle = i % 2 ? '#000' : '#fff'; g.fillRect(rnd() * w, rnd() * h, w * 0.02, h * 0.3 * rnd()); } g.globalAlpha = 1;
        }
    }
    function draw(g, gg, sg, x, y, w, h) {
        const gk = 1024 / 2048;
        g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y);
        gg.save(); gg.beginPath(); gg.rect(x * gk, y * gk, w * gk, h * gk); gg.clip(); gg.translate(x * gk, y * gk); gg.scale(gk, gk);
        const sym = sg.sym || '';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        if (sg.kind === 'shop' || sg.kind === 'arch' || sg.kind === 'blade' || sg.kind === 'bill' || sg.kind === 'fob' || sg.kind === 'mural') boards(g, gg, sg, x, y, w, h);
        else if (sg.kind === 'goods') goods(g, w, h, sg.art || 'food');
        else if (sg.kind === 'banner') {                                // a programme's name on woven cloth: the tour's brass and cream on deep red, no mint and no glow
            g.fillStyle = sg.bg || '#6E1F1A'; g.fillRect(0, 0, w, h);
            g.fillStyle = '#C9A24A'; g.fillRect(0, 0, w, h * 0.022); g.fillRect(0, h * 0.978, w, h * 0.022);
            g.strokeStyle = '#C9A24A'; g.lineWidth = Math.max(1.5, w * 0.016); g.strokeRect(w * 0.06, h * 0.045, w * 0.88, h * 0.91);
            const motif = yc => { g.save(); g.translate(w / 2, yc); g.rotate(Math.PI / 4); const m = w * 0.075; g.fillStyle = '#C9A24A'; g.fillRect(-m, -m, m * 2, m * 2); g.fillStyle = sg.bg || '#6E1F1A'; g.fillRect(-m * 0.45, -m * 0.45, m * 0.9, m * 0.9); g.restore(); };
            motif(h * 0.2); motif(h * 0.8);
            g.fillStyle = '#F6EBD3'; fit(g, sg.text || '', w * 0.8, w * 0.44, '700 Rajdhani, sans-serif'); g.fillText(sg.text || '', w / 2, h * 0.5);
        }
        else if (sym === 'bus') {                                       // a bus in profile, the stop's name under it
            g.fillStyle = BLUE; g.fillRect(0, 0, w, h);
            const m = Math.min(w, h); g.strokeStyle = PAPER; g.lineWidth = m * 0.04; g.strokeRect(m * 0.06, m * 0.06, w - m * 0.12, h - m * 0.12);
            const bw = w * 0.66, bh = bw * 0.56, bx = (w - bw) / 2, by = h * 0.14;
            g.fillStyle = PAPER; g.fillRect(bx, by, bw, bh);
            g.fillStyle = BLUE; for (let i = 0; i < 3; i++) g.fillRect(bx + bw * (0.07 + i * 0.3), by + bh * 0.14, bw * 0.24, bh * 0.34);
            g.fillStyle = PAPER; for (const e of [0.24, 0.76]) { g.beginPath(); g.arc(bx + bw * e, by + bh, bw * 0.1, 0, 7); g.fill(); }
            g.fillStyle = BLUE; for (const e of [0.24, 0.76]) { g.beginPath(); g.arc(bx + bw * e, by + bh, bw * 0.045, 0, 7); g.fill(); }
            g.fillStyle = PAPER; const ty = by + bh + (h - by - bh) * (sg.hi ? 0.36 : 0.5);
            fit(g, sg.text || '', w * 0.82, Math.min(w * 0.2, h * 0.14), '700 Rajdhani, sans-serif'); g.fillText(sg.text || '', w / 2, ty);
            if (sg.hi) { fit(g, sg.hi, w * 0.82, Math.min(w * 0.2, h * 0.13), `700 ${DEVA}`); g.fillText(sg.hi, w / 2, by + bh + (h - by - bh) * 0.68); }
            if (sg.lit === 'back') { gg.globalAlpha = 0.55; gg.drawImage(g.canvas, x, y, w, h, 0, 0, w, h); gg.globalAlpha = 1; }
        }
        else if (pict[sym]) warning(g, w, h, sym);
        else if (sym === 'limit') {
            g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
            const r = Math.min(w, h) / 2; g.beginPath(); g.arc(w / 2, h / 2, r * 0.86, 0, 7); g.lineWidth = r * 0.2; g.strokeStyle = RED; g.stroke();
            g.fillStyle = INK; fit(g, sg.text || '', r * 1.1, r * 0.95, '700 Rajdhani, sans-serif'); g.fillText(sg.text || '', w / 2, h * 0.53);
        } else if (sym === 'camera' || sym === 'underpass') {
            g.fillStyle = BLUE; g.fillRect(0, 0, w, h); g.strokeStyle = PAPER; g.lineWidth = Math.min(w, h) * 0.05; g.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h - h * 0.12);
            g.fillStyle = PAPER;
            if (sym === 'camera') {
                const s = h * 0.5, cx = h * 0.55, cy = h * 0.5;
                g.fillRect(cx - s * 0.45, cy - s * 0.25, s * 0.75, s * 0.5); g.beginPath(); g.moveTo(cx + s * 0.3, cy - s * 0.1); g.lineTo(cx + s * 0.55, cy - s * 0.25); g.lineTo(cx + s * 0.55, cy + s * 0.25); g.lineTo(cx + s * 0.3, cy + s * 0.1); g.fill();
                g.textAlign = 'left'; fit(g, sg.text, w - h * 1.3, h * 0.3, '700 Rajdhani, sans-serif'); g.fillText(sg.text, h * 1.15, h * 0.52);
            } else {
                fit(g, sg.text, w * 0.5, h * 0.42, '700 Rajdhani, sans-serif'); g.textAlign = 'left'; g.fillText(sg.text, h * 0.3, h * 0.52);
                if (sg.hi) { fit(g, sg.hi, w * 0.36, h * 0.42, `700 ${DEVA}`); g.textAlign = 'right'; g.fillText(sg.hi, w - h * 0.3, h * 0.52); }
            }
        } else if (sym === 'keepright') {
            g.fillStyle = '#141414'; g.fillRect(0, 0, w, h); g.fillStyle = '#F2C230';
            for (let i = 0; i < 3; i++) { const cx = w * (0.28 + i * 0.22), s = h * 0.36; g.beginPath(); g.moveTo(cx - s * 0.5, h / 2 - s); g.lineTo(cx + s * 0.4, h / 2); g.lineTo(cx - s * 0.5, h / 2 + s); g.lineTo(cx - s * 0.15, h / 2 + s); g.lineTo(cx + s * 0.75, h / 2); g.lineTo(cx - s * 0.15, h / 2 - s); g.closePath(); g.fill(); }
        } else if (sym === 'gauge') {      // a depth gauge: numbered every half metre of water over the road
            g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
            const yAt = d => h - (d - 0.24) / 2.2 * h;   // the board spans 0.24 to 2.44 m over the road
            for (let d = 0.3; d < 2.44; d += 0.1) { const yy = yAt(d), major = Math.abs(d * 2 - Math.round(d * 2)) < 1e-3; g.fillStyle = d < 0.55 ? RED : INK; g.fillRect(0, yy - h * 0.004, w * (major ? 0.55 : 0.3), h * 0.008); }
            g.fillStyle = INK; for (const d of [0.5, 1.0, 1.5, 2.0]) { fit(g, d.toFixed(1), w * 0.4, w * 0.36, '700 Rajdhani, sans-serif'); g.textAlign = 'right'; g.fillText(d.toFixed(1), w * 0.96, yAt(d)); }
        } else if (sym === 'cng') {
            g.fillStyle = GREEN; g.fillRect(0, 0, w, h); g.fillStyle = PAPER;
            fit(g, 'CNG', w * 0.82, h * 0.36, '700 Orbitron, sans-serif'); g.fillText('CNG', w / 2, h * 0.36);
            if (sg.hi) { fit(g, sg.hi, w * 0.8, h * 0.2, `700 ${DEVA}`); g.fillText(sg.hi, w / 2, h * 0.68); }
            g.fillRect(w * 0.12, h * 0.86, w * 0.76, h * 0.03);
            if (sg.lit === 'back') { gg.globalAlpha = 0.6; gg.drawImage(g.canvas, x, y, w, h, 0, 0, w, h); gg.globalAlpha = 1; }
        } else { g.fillStyle = sg.bg || '#222'; g.fillRect(0, 0, w, h); }
        g.restore(); gg.restore();
    }
    window.__runnerTileSigns = { handles: sg => sg.art !== 'logo', draw };          // every kind but the logo art, which no tile uses
})();
