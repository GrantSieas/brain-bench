{
const { M, C, F, all, fill, defaults } = Mis, { strip, legs, solve, place, pinName } = Eng, L = Les;
const TRACKS = [['learn', 'Learn', L], ['fun', 'Fun builds', F], ['brain', 'Brain tasks', M], ['fault', 'Fault clinic', C]];
const $ = i => document.getElementById(i), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
const INK = '#06323a';
const TICK = '<svg viewBox="0 0 20 20" aria-label="Done"><circle cx="10" cy="10" r="9" fill="currentColor"/><path d="M5.5 10.5l3 3 6-7" fill="none" stroke="var(--k,#ffc61a)" stroke-width="2.2"/></svg>';
const OPEN = '<svg viewBox="0 0 20 20" aria-label="Not yet"><circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="2"/></svg>';

// ---------- state ----------
const KEY = 'brain-bench-1';
let S = { cur: '', m: {} };                 // m[id] = {parts, done, ran, ticks, sim, desk, params, clue, at}
let mis, st, tool = 'hand', first = null, sel = null, ghost = [], hist = {}, probes = [null, null], knob = .5, light = .5, sound = true, showFlow = true, view = null, leave = null;
const pressed = new Set(); let run = null, sol = null, results = [], outs = {}, seqN = 0;
const uid = () => 'p' + Date.now().toString(36) + (seqN++).toString(36);
const fresh = m => ({ parts: m.start.map(p => ({ ...p, id: uid() })), done: false, ticks: {}, sim: [], desk: '', params: defaults(m), clue: 0, at: 0 });
const get = m => S.m[m.id] || (S.m[m.id] = fresh(m));
const les = () => S.m.lessons || (S.m.lessons = { parts: [], done: {}, at: 0 });   // lessons finished
try { const j = JSON.parse(localStorage.getItem(KEY)); if (j && j.m) S = j; } catch (e) {}

const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
let cloud = null, timers = {};
function save(id = mis.id) {
  S.m[id].at = Date.now();
  keep();
  if (cloud) { clearTimeout(timers[id]); timers[id] = setTimeout(() => cloud(id), 900); }
}
// Private copy in the account, so a phone beside the breadboard shows the same bench
(async () => {
  if (!window.claude || !claude.use) return;
  try {
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
    if (!db || !user) return;
    const me = await user.id(); if (!me) return;
    const col = db.collection('data/users/' + me), known = {};
    const push = async id => { const v = S.m[id]; try { await db.doc('data/users/' + me + '/' + id).set({ json: JSON.stringify(v), at: v.at }); known[id] = v.at; } catch (e) {} };
    col.onSnapshot(snap => {
      for (const d of snap.docs) {
        const v = d.data(), m = d.id === 'lessons' || all.find(x => x.id === d.id); if (!m || !v || typeof v.json !== 'string') continue;
        known[d.id] = v.at; const mine = S.m[d.id];
        if (mine && mine.at >= v.at) continue;
        try { const j = JSON.parse(v.json); if (!Array.isArray(j.parts)) continue; S.m[d.id] = j; } catch (e) { continue; }
        if (d.id === mis.id && !run && !view) { st = S.m[d.id]; if (document.activeElement !== $('paste')) $('paste').value = st.desk; changed(false, false); }
      }
      if (!snap.metadata || !snap.metadata.fromCache) if (!cloud) {
        cloud = push; for (const id in S.m) if (S.m[id].at > (known[id] || 0)) push(id);
      }
      nav();
    }, () => {});
  } catch (e) {}
})();

// ---------- geometry ----------
const X0 = 426, colX = c => X0 + (c - 1) * 21.2, ROW = { j: 98, i: 118, h: 138, g: 158, f: 178, e: 238, d: 258, c: 278, b: 298, a: 318 };
const RAIL = { 'T+': 36, 'T-': 56, 'B+': 360, 'B-': 380 }, UX = 18, UY = 14, mil = m => UY + m * .163;
const PINS = {};
for (let n = 0; n < 14; n++) PINS['D' + n] = [UX + 330, mil(n < 8 ? 2500 - 100 * n : 1640 - 100 * (n - 8))];
PINS.GND3 = [UX + 330, mil(1040)];
[['3V3', 1400], ['5V', 1500], ['GND1', 1600], ['GND2', 1700], ['VIN', 1800]].forEach(([k, y]) => PINS[k] = [UX + 13, mil(y)]);
for (let n = 0; n < 6; n++) PINS['A' + n] = [UX + 13, mil(2000 + 100 * n)];
const HOLES = [];
for (let c = 1; c <= 30; c++) { for (const r in ROW) HOLES.push(r + c); for (const r in RAIL) HOLES.push(r + c); }
const pos = h => { if (PINS[h]) return PINS[h]; const m = /^([TB][+-]|[a-j])(\d+)$/.exec(h); return [colX(+m[2]), m[1].length > 1 ? RAIL[m[1]] : ROW[m[1]]]; };
const BASE = [...HOLES, ...Object.keys(PINS)].map(h => [h, ...pos(h)]); let EVERY = BASE;
const BANDS = { 220: ['#c62518', '#c62518', '#6b3a16'], 1000: ['#6b3a16', '#111', '#c62518'], 10000: ['#6b3a16', '#111', '#e8790c'] };
const BNAME = { 220: 'red, red, brown, gold', 1000: 'brown, black, red, gold', 10000: 'brown, black, orange, gold' };
const LEDC = { red: '#ee2b22', yellow: '#ffd21c', green: '#1fbf4a', blue: '#2f7cf6' };
const WIRES = ['#f07c1b', '#2a6fe0', '#1a9a4b', '#8b43c9', '#f4f4f4', '#e25aa0'];

function wireColor(p, i) { const s = [strip(p.a), strip(p.b)]; if (s.includes('5V') || s.some(x => /^([TB]\+|BT-POS|DR-12V|VIN)/.test(x))) return '#d9281e'; if (s.includes('GND') || s.some(x => /^([TB]-|BT-NEG)/.test(x))) return '#1b1b1f'; return WIRES[i % WIRES.length]; }

const boardArt = (() => {
  let s = '<defs><radialGradient id="cap"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>';
  for (const k in LEDC) s += `<radialGradient id="g-${k}"><stop offset="0" stop-color="#fff"/><stop offset=".22" stop-color="${LEDC[k]}" stop-opacity=".95"/><stop offset="1" stop-color="${LEDC[k]}" stop-opacity="0"/></radialGradient>`;
  s += '<linearGradient id="usb" x1="0" x2="1"><stop offset="0" stop-color="#eef1f2"/><stop offset="1" stop-color="#a9b2b5"/></linearGradient></defs>';
  // Uno, turned so the digital pins face the breadboard
  s += `<rect x="${UX + 6}" y="${UY + 8}" width="343" height="440" rx="14" fill="#a87900" opacity=".35"/>
  <path d="M${UX + 12} ${UY}H${UX + 331}a12 12 0 0 1 12 12V${UY + 398}l-16 14V${UY + 428}a12 12 0 0 1-12 12H${UX + 30}a12 12 0 0 1-12-12l-18-18V${UY + 12}a12 12 0 0 1 12-12z" fill="#00797f"/>
  <path d="M${UX + 60} ${UY + 150}V${UY + 330}M${UX + 72} ${UY + 150}V${UY + 300}M${UX + 270} ${UY + 180}V${UY + 420}M${UX + 258} ${UY + 200}V${UY + 420}" stroke="#0b9299" stroke-width="3" fill="none"/>
  <rect x="${UX + 206}" y="0" width="82" height="96" rx="3" fill="url(#usb)" stroke="#7f898c"/><rect x="${UX + 218}" y="12" width="58" height="10" fill="#8e989b"/>
  <rect x="${UX + 28}" y="2" width="62" height="104" rx="5" fill="#17191b"/><rect x="${UX + 36}" y="8" width="46" height="16" rx="8" fill="#000"/>
  <g id="rst"><rect x="${UX + 292}" y="${UY + 10}" width="40" height="40" fill="transparent"/><circle cx="${UX + 312}" cy="${UY + 30}" r="9" fill="#c9302a"/><rect x="${UX + 298}" y="${UY + 16}" width="28" height="28" rx="3" fill="none" stroke="#d5dbdc" stroke-width="2"/></g>
  <rect x="${UX + 76}" y="${UY + 222}" width="54" height="196" rx="4" fill="#17191b"/><path d="M${UX + 94} ${UY + 222}a9 9 0 0 0 18 0z" fill="#3a3f42"/>
  ${Array.from({ length: 14 }, (_, i) => `<path d="M${UX + 67} ${UY + 230 + i * 13.8}h9M${UX + 130} ${UY + 230 + i * 13.8}h9" stroke="#cfd6d8" stroke-width="5"/>`).join('')}
  <text transform="translate(${UX + 108} ${UY + 300}) rotate(90)" fill="#9aa3a6" font-size="12">ATMEGA328P</text>
  <rect x="${UX + 150}" y="${UY + 190}" width="20" height="46" rx="10" fill="url(#usb)"/>
  <text transform="translate(${UX + 178} ${UY + 262}) rotate(90)" fill="#fff" font-size="50" font-weight="650">UNO</text>`;
  const head = (x, y1, y2) => `<rect x="${x - 10}" y="${y1 - 9}" width="20" height="${y2 - y1 + 18}" rx="2" fill="#17191b"/>`;
  s += head(UX + 330, mil(740), PINS.D8[1]) + head(UX + 330, PINS.D7[1], PINS.D0[1]) + head(UX + 13, mil(1100), mil(1800)) + head(UX + 13, PINS.A0[1], PINS.A5[1]);
  for (const k in PINS) {
    const [x, y] = PINS[k], right = x > 200, n = (/^D(3|5|6|9|10|11)$/.test(k) ? '~' : '') + k.replace(/^D/, '').replace(/^GND.$/, 'GND');
    s += `<rect x="${x - 4}" y="${y - 4}" width="8" height="8" fill="#4b5356"/><text x="${right ? x - 15 : x + 15}" y="${y + 4.5}" text-anchor="${right ? 'end' : 'start'}" fill="#fff" font-size="13" font-weight="500">${n}</text>`;
  }
  // breadboard
  const L = X0 - 26, W = colX(30) - X0 + 52;
  s += `<rect x="${L + 5}" y="20" width="${W}" height="396" rx="8" fill="#a87900" opacity=".35"/><rect x="${L}" y="12" width="${W}" height="396" rx="8" fill="#fbfbf8"/>
  <rect x="${L}" y="200" width="${W}" height="16" fill="#e3e3dc"/><path d="M${L} 76H${L + W}M${L} 340H${L + W}" stroke="#dcdcd4" stroke-width="2"/>`;
  for (const [y, c, m] of [[24, '#d9281e', '+'], [68, '#2a5bd0', '−'], [348, '#d9281e', '+'], [392, '#2a5bd0', '−']]) {
    s += `<path d="M${X0 - 6} ${y}H${colX(30) + 6}" stroke="${c}" stroke-width="2"/>`;
    const ty = { 24: 42, 68: 62, 348: 366, 392: 386 }[y];
    s += [X0 - 16, colX(30) + 16].map(x => `<text x="${x}" y="${ty}" text-anchor="middle" fill="${c}" font-size="18" font-weight="650">${m}</text>`).join('');
  }
  for (const r in ROW) s += [X0 - 16, colX(30) + 16].map(x => `<text x="${x}" y="${ROW[r] + 4}" text-anchor="middle" fill="#5d6a6c" font-size="13">${r}</text>`).join('');
  for (let c = 1; c <= 30; c++) if (c === 1 || c % 5 === 0) s += `<text x="${colX(c)}" y="89" text-anchor="middle" fill="#5d6a6c" font-size="12">${c}</text><text x="${colX(c)}" y="335" text-anchor="middle" fill="#5d6a6c" font-size="12">${c}</text>`;
  s += `<path fill="#4d5557" d="${HOLES.map(h => { const [x, y] = pos(h); return `M${x - 3.5} ${y - 3.5}h7v7h-7z`; }).join('')}"/>`;
  return s + '<g id="hl"></g><g id="dyn"></g><g id="over"></g>';
})();
$('board').innerHTML = boardArt;
// extra modules, shown under the breadboard in the builds that use them
const MX = 520, MY = 440, SCR = { t: 'scr', id: 'scr', a: 'S-VCC', b: 'S-GND' };
const PLUG = {   // module: [its pins with their places, its parts for the current trace, how to type its pins]
  scr: [['VCC', 'GND', 'DIN', 'CS', 'CLK'].map((n, i) => ['S-' + n, MX + 18, MY + 66 + i * 30]), [SCR], 'The screen’s pins are S-VCC, S-GND, S-DIN, S-CS and S-CLK.'],
  rgb: [['VCC', 'GND', 'DIN'].map((n, i) => ['R-' + n, MX + 18, MY + 96 + i * 30]), [{ t: 'scr', id: 'rgb', a: 'R-VCC', b: 'R-GND' }], 'The colour screen’s pins are R-VCC, R-GND and R-DIN.'],
  mic: [['VCC', 'GND', 'OUT'].map((n, i) => ['M-' + n, 312, 548 + i * 30]), [{ t: 'mic', id: 'mic', a: 'M-VCC', b: 'M-GND' }], 'The microphone’s pins are M-VCC, M-GND and M-OUT.'],
  bot: [[['BT-POS', 318, 520], ['BT-NEG', 318, 560], ...['12V', 'GND', '5V'].map((n, i) => ['DR-' + n, 424 + i * 38, 468]), ...['ENA', 'IN1', 'IN2', 'IN3', 'IN4', 'ENB'].map((n, i) => ['DR-' + n, 552 + i * 34, 468]), ['DR-OUT1', 414, 640], ['DR-OUT2', 414, 680], ['DR-OUT3', 738, 640], ['DR-OUT4', 738, 680],
    ['ML-1', 318, 650], ['ML-2', 318, 690], ['MR-1', 822, 650], ['MR-2', 822, 690], ...['VCC', 'TRIG', 'ECHO', 'GND'].map((n, i) => ['US-' + n, 866 + i * 44, 474])], [{ t: 'drv', id: 'drv', a: 'DR-12V', b: 'DR-GND' }, { t: 'us', id: 'us', a: 'US-VCC', b: 'US-GND' }], 'The battery is BT-POS and BT-NEG, the motors are ML-1, ML-2, MR-1 and MR-2, and the driver’s pins can be typed as they are printed, such as IN1 or OUT3. The sensor is US-VCC, US-TRIG, US-ECHO and US-GND.'],
  pack: [[['P-5V', 312, 548], ['P-GND', 312, 584]], [], 'The servo supply is P-5V and P-GND.'],
  duo: [[1, 2].flatMap(n => ['S', 'P', 'G'].map((k, i) => [`V${n}-${k}`, colX(n * 13 - 7 + i), 462])), [1, 2].map(n => ({ t: 'srv', id: 'srv-v' + n, a: `V${n}-P`, b: `V${n}-G` })), 'The servos are V1 and V2, each with -S (signal), -P (+) and -G (−).'],
  arm: [[0, 1, 2, 3].flatMap(j => ['S', 'P', 'G'].map((k, i) => ['J' + (j + 1) + '-' + k, colX(5 + 6 * j + i), 462])), [1, 2, 3, 4].map(j => ({ t: 'srv', id: 'srv' + j, a: `J${j}-P`, b: `J${j}-G` })), 'The servos are J1 to J4, each with -S (signal), -P (+) and -G (−).']
};
for (const k in PLUG) for (const [n, x, y] of PLUG[k][0]) PINS[n] = [x, y];
const isMod = h => /^(S|R|M|P|[JV]\d|BT|DR|ML|MR|US)-/.test(h), modsOf = m => m.mods || (m.screen ? ['scr'] : []);
const pinBox = (x, y) => `<rect x="${x - 5}" y="${y - 5}" width="10" height="10" fill="#c99a1d"/>`, lab = (x, y, s, o = '') => `<text x="${x}" y="${y}" font-size="14" font-weight="500" ${o}>${s}</text>`;
$('board').insertAdjacentHTML('afterbegin', `<g id="mod-scr"><rect x="${MX + 5}" y="${MY + 8}" width="380" height="252" rx="8" fill="#a87900" opacity=".35"/><rect x="${MX}" y="${MY}" width="380" height="252" rx="8" fill="#1c4f9c"/>
  ${[[12, 12], [368, 12], [12, 240], [368, 240]].map(([x, y]) => `<circle cx="${MX + x}" cy="${MY + y}" r="6" fill="#ffc61a" stroke="#c9d0d2" stroke-width="3"/>`).join('')}
  <rect x="${MX + 8}" y="${MY + 50}" width="20" height="152" rx="2" fill="#17191b"/>${PLUG.scr[0].map(([n, x, y]) => pinBox(x, y) + lab(MX + 34, y + 5, n.slice(2), 'fill="#fff"')).join('')}
  <rect x="${MX + 82}" y="${MY + 40}" width="34" height="172" rx="3" fill="#17191b"/><text transform="translate(${MX + 94} ${MY + 92}) rotate(90)" fill="#9aa3a6" font-size="12">MAX7219</text>
  <rect x="${MX + 128}" y="${MY + 6}" width="240" height="240" rx="4" fill="#17191b"/><g id="scr"></g></g>
<g id="mod-rgb"><rect x="${MX + 5}" y="${MY + 8}" width="380" height="252" rx="8" fill="#a87900" opacity=".35"/><rect x="${MX}" y="${MY}" width="380" height="252" rx="8" fill="#17191b"/>
  <rect x="${MX + 8}" y="${MY + 80}" width="20" height="92" rx="2" fill="#2b3033"/>${PLUG.rgb[0].map(([n, x, y]) => pinBox(x, y) + lab(MX + 34, y + 5, n.slice(2), 'fill="#fff"')).join('')}<text transform="translate(${MX + 104} ${MY + 88}) rotate(90)" fill="#9aa3a6" font-size="13">WS2812B</text><g id="rgb"></g></g>
<g id="mod-mic"><rect x="135" y="518" width="200" height="126" rx="8" fill="#a87900" opacity=".35"/><rect x="130" y="510" width="200" height="126" rx="8" fill="#7b2a8c"/>
  <circle cx="186" cy="573" r="33" fill="#c9d0d2" stroke="#8b9497" stroke-width="3"/><circle cx="186" cy="573" r="24" fill="#2b3033"/><path d="M172 565h28M172 573h28M172 581h28" stroke="#5d6a6c" stroke-width="3"/><g id="micWaves"></g>
  ${PLUG.mic[0].map(([n, x, y]) => pinBox(x, y) + lab(x - 12, y + 5, n.slice(2), 'fill="#fff" text-anchor="end"')).join('')}${lab(230, 529, 'Microphone', 'fill="#fff" text-anchor="middle"')}</g>
<g id="mod-bot"><rect x="45" y="478" width="290" height="124" rx="10" fill="#a87900" opacity=".35"/><rect x="40" y="470" width="290" height="124" rx="10" fill="#2b3033"/>${[0, 1, 2].map(i => `<rect x="56" y="${506 + i * 27}" width="150" height="21" rx="6" fill="#3f8f5b"/><rect x="202" y="${511 + i * 27}" width="8" height="11" fill="#c9d0d2"/>`).join('')}${lab(56, 494, 'Battery, 6 AA cells', 'fill="#fff"')}<g id="battSw"><rect x="222" y="512" width="54" height="54" fill="transparent"/><rect x="226" y="516" width="46" height="24" rx="12" fill="#17191b" stroke="#c9d0d2" stroke-width="2"/><circle id="battDot" cx="260" cy="528" r="9" fill="#35dc55"/><text id="battTx" x="249" y="558" text-anchor="middle" font-size="13" fill="#fff">On</text></g>${pinBox(318, 520)}${pinBox(318, 560)}${lab(302, 525, '+', 'fill="#ff8a7d" text-anchor="middle" style="font-size:18px"')}${lab(302, 565, '−', 'fill="#9ec1ff" text-anchor="middle" style="font-size:18px"')}
  <rect x="405" y="458" width="352" height="290" rx="8" fill="#a87900" opacity=".35"/><rect x="400" y="450" width="352" height="290" rx="8" fill="#b3261e"/><rect x="406" y="456" width="112" height="24" rx="3" fill="#2a63b8"/><rect x="538" y="456" width="198" height="24" rx="3" fill="#17191b"/><rect x="402" y="624" width="24" height="72" rx="3" fill="#2a63b8"/><rect x="726" y="624" width="24" height="72" rx="3" fill="#2a63b8"/>
  <rect x="496" y="540" width="160" height="150" rx="4" fill="#17191b"/>${[0, 1, 2, 3, 4, 5, 6].map(i => `<path d="M${510 + i * 22} 544v142" stroke="#4d5557" stroke-width="8"/>`).join('')}${lab(576, 718, 'L298N motor driver', 'fill="#fff" text-anchor="middle" style="font-size:16px"')}
  ${PLUG.bot[0].filter(p => /^DR/.test(p[0])).map(([n, x, y]) => pinBox(x, y) + (/OUT/.test(n) ? lab(x < 500 ? x + 18 : x - 18, y + 5, n.slice(3), `fill="#fff" text-anchor="${x < 500 ? 'start' : 'end'}"`) : lab(x, 498, n.slice(3), 'fill="#fff" text-anchor="middle" style="font-size:13px"'))).join('')}
  ${[['Left motor', 60, 1, 'ML'], ['Right motor', 1050, -1, 'MR']].map(([t, x, s, k]) => `<rect x="${s > 0 ? x + 44 : x - 194}" y="630" width="150" height="80" rx="10" fill="#ffd21c" stroke="#06323a" stroke-width="2.5"/><rect x="${s > 0 ? x - 24 : x - 60}" y="612" width="84" height="116" rx="16" fill="#17191b"/><circle cx="${x + s * 18}" cy="670" r="22" fill="#ffc61a"/><path id="spin-${k}" d="M${x + s * 18} 652v36M${x + s * 18 - 18} 670h36" stroke="#06323a" stroke-width="4"/>${lab(s > 0 ? x + 72 : x - 72, 675, t, `fill="#06323a" text-anchor="${s > 0 ? 'start' : 'end'}"`)}<path d="M${s > 0 ? 254 : 856} 650H${s > 0 ? 312 : 828}" stroke="#d9281e" stroke-width="5"/><path d="M${s > 0 ? 254 : 856} 690H${s > 0 ? 312 : 828}" stroke="#1b1b1f" stroke-width="5"/>`).join('')}${['ML-1', 'ML-2', 'MR-1', 'MR-2'].map(n => pinBox(...PINS[n])).join('')}
  <rect x="805" y="464" width="250" height="124" rx="8" fill="#a87900" opacity=".35"/><rect x="800" y="456" width="250" height="124" rx="8" fill="#2a63b8"/>${PLUG.bot[0].filter(p => /^US/.test(p[0])).map(([n, x, y]) => pinBox(x, y) + lab(x, y + 24, n.slice(3), 'fill="#fff" text-anchor="middle" style="font-size:13px"')).join('')}${[862, 988].map(x => `<circle cx="${x}" cy="542" r="30" fill="#d5dbdc" stroke="#06323a" stroke-width="3"/><circle cx="${x}" cy="542" r="20" fill="#4d5557"/>`).join('')}${lab(925, 547, 'HC-SR04', 'fill="#fff" text-anchor="middle"')}</g>
<g id="mod-pack"><rect x="105" y="518" width="230" height="106" rx="10" fill="#a87900" opacity=".35"/><rect x="100" y="510" width="230" height="106" rx="10" fill="#2b3033"/>${lab(120, 552, 'Servo supply', 'fill="#fff" style="font-size:18px"')}${lab(120, 577, '5 V, 3 A', 'fill="#c9d0d2"')}
  ${pinBox(312, 548)}${pinBox(312, 584)}${lab(290, 554, '+', 'fill="#ff8a7d" text-anchor="middle" style="font-size:20px"')}${lab(290, 590, '−', 'fill="#9ec1ff" text-anchor="middle" style="font-size:20px"')}</g>
<g id="mod-duo">${[1, 2].map(n => { const x = colX(n * 13 - 6); return `<rect x="${x - 95}" y="457" width="200" height="222" rx="10" fill="#a87900" opacity=".35"/><rect x="${x - 100}" y="449" width="200" height="222" rx="10" fill="#fbfbf8"/><rect x="${x - 33}" y="450" width="66" height="24" rx="4" fill="#17191b"/>${pinBox(x - 21.2, 462)}${pinBox(x, 462)}${pinBox(x + 21.2, 462)}${['S', '+', '−'].map((t, i) => lab(x + (i - 1) * 21.2, 491, t, 'fill="#06323a" text-anchor="middle"')).join('')}
  <path d="M${x - 72} 600a72 72 0 0 1 144 0" fill="none" stroke="#b5d0d0" stroke-width="5" stroke-dasharray="3 7"/><rect x="${x - 44}" y="574" width="88" height="52" rx="6" fill="#2a63b8"/><g id="horn-${n}"><path d="M${x - 14} 600H${x + 56}" stroke="#06323a" stroke-width="19" stroke-linecap="round"/><path d="M${x - 14} 600H${x + 56}" stroke="#fff" stroke-width="13" stroke-linecap="round"/><circle cx="${x + 56}" cy="600" r="4" fill="#d9281e"/></g><circle cx="${x}" cy="600" r="6" fill="#06323a"/><text id="deg-${n}" x="${x}" y="655" font-size="15" font-weight="500" text-anchor="middle" fill="#06323a"></text>`; }).join('')}</g>
<g id="mod-arm"><rect x="445" y="450" width="590" height="370" rx="10" fill="#a87900" opacity=".35"/><rect x="440" y="442" width="590" height="370" rx="10" fill="#fbfbf8"/>
  ${[0, 1, 2, 3].map(j => { const x = colX(5 + 6 * j); return `<rect x="${x - 12}" y="450" width="${colX(3) - X0 + 24}" height="24" rx="4" fill="#17191b"/>` + [0, 1, 2].map(i => pinBox(colX(5 + 6 * j + i), 462)).join('') + lab(colX(6 + 6 * j), 492, Mk.JOINT[j], 'fill="#06323a" text-anchor="middle"'); }).join('')}<g id="arm"></g></g>`);
function drawMic(level) { $('micWaves').innerHTML = [0, 1, 2].filter(i => level > .04 + i * .18).map(i => `<path d="M${140 - i * 13} ${557 - i * 6}q-${10 + i * 4} ${16 + i * 6} 0 ${32 + i * 12}" stroke="#06323a" stroke-width="4" fill="none" stroke-linecap="round"/>`).join(''); }

// ---------- the arm: where its joints are, and the block it can carry ----------
const AX = 735, AY = 700, flat = ([x, y, z]) => [AX + x * 1.25, AY + y * .5 - z];   // simple view from the front and slightly above
const RING = [-72, 58], HOME = [72, 58]; let arm = null;
const newArm = () => ({ a: [90, 90, 90, 80], want: null, block: [...HOME, 10], held: false, moved: false, t: 0 });
function moveArm(now) {   // real servos take time, so the drawing chases the angles the sketch asks for
  const dt = Math.min(.05, (now - arm.t) / 1000 || 0); arm.t = now; if (!arm.want) return;
  const on = [0, 1, 2, 3].map(j => ok('srv' + j)), was = arm.a.slice();
  arm.a = arm.a.map((v, j) => on[j] && arm.want[j] != null ? v + Math.max(-400 * dt, Math.min(400 * dt, arm.want[j] - v)) : v);
  if (Mk.reachOf(arm.a).tip[2] < 6 && Mk.reachOf(arm.a).tip[2] < Mk.reachOf(was).tip[2]) { arm.a[1] = was[1]; arm.a[2] = was[2]; }   // the table is in the way
  const tip = Mk.reachOf(arm.a).tip, b = arm.block, shut = arm.a[3] < 58;
  if (!arm.held && shut && was[3] >= 58 && Math.hypot(tip[0] - b[0], tip[1] - b[1], tip[2] - b[2]) < 26) arm.held = true;
  if (arm.held) { arm.block = tip.slice(); if (!shut) { arm.held = false; arm.block[2] = 10; if (Math.hypot(tip[0], tip[1]) < 45) arm.block = [...HOME, 10]; arm.moved = Math.hypot(arm.block[0] - RING[0], arm.block[1] - RING[1]) < 26; } }
  drawArm();
}
function drawArm() {
  const { elbow, tip } = Mk.reachOf(arm.a), O = flat([0, 0, 0]), S = flat([0, 0, Mk.STAND]), E = flat(elbow), T = flat(tip), sh = flat([tip[0], tip[1], 0]), R = flat([...RING, 0]), B = flat(arm.block), yaw = arm.a[0] * Math.PI / 180;
  const limb = (P, Q, c, w) => `<path d="M${P[0]} ${P[1]}L${Q[0]} ${Q[1]}" stroke="#06323a" stroke-width="${w + 5}" stroke-linecap="round"/><path d="M${P[0]} ${P[1]}L${Q[0]} ${Q[1]}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
  const hub = P => `<circle cx="${P[0]}" cy="${P[1]}" r="13" fill="#2a63b8" stroke="#06323a" stroke-width="2.5"/><circle cx="${P[0]}" cy="${P[1]}" r="4" fill="#fff"/>`;
  const gap = 5 + (arm.a[3] - 30) / 80 * 13, block = `<rect x="${B[0] - 10}" y="${B[1] - 10}" width="20" height="20" rx="3" fill="#d9281e" stroke="#06323a" stroke-width="2"/>`;
  const claw = [-1, 1].map(k => `<path d="M${T[0]} ${T[1] - 22}L${T[0] + k * (gap + 6)} ${T[1] - 12}L${T[0] + k * gap} ${T[1] + 7}" fill="none" stroke="#06323a" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
  const body = limb(S, E, '#ffc61a', 16) + limb(E, [T[0], T[1] - 22], '#ff8a3c', 13) + hub(S) + hub(E) + claw;
  $('arm').innerHTML = `<ellipse cx="${AX}" cy="${AY}" rx="232" ry="92" fill="#e0efee"/><ellipse cx="${R[0]}" cy="${R[1]}" rx="30" ry="13" fill="none" stroke="#1a7a3d" stroke-width="5" ${arm.moved ? '' : 'stroke-dasharray="8 6"'}/>
    <ellipse cx="${sh[0]}" cy="${sh[1]}" rx="15" ry="6" fill="#06323a" opacity=".28"/>
    ${arm.held || arm.block[1] > tip[1] ? '' : block}<ellipse cx="${O[0]}" cy="${O[1]}" rx="44" ry="18" fill="#17191b"/><path d="M${O[0]} ${O[1]}L${O[0] + Math.cos(yaw) * 40} ${O[1] + Math.sin(yaw) * 16}" stroke="#ffc61a" stroke-width="4" stroke-linecap="round"/><path d="M${O[0]} ${O[1]}V${S[1]}" stroke="#06323a" stroke-width="26"/>
    ${arm.held ? body.replace(claw, block + claw) : arm.block[1] > tip[1] ? body + block : body}${lab(AX, 802, arm.moved ? 'Delivered. Now record yourself doing it.' : arm.held ? 'Got it. Carry it to the green ring and open the grip.' : 'Lower the open grip onto the block, then close it.', 'fill="#06323a" text-anchor="middle" style="font-size:15px"')}`;
}

// ---------- sound in the room ----------
const SONGS = [['tune', 'Tune'], ['drum', 'Drum'], ['sweep', 'Rising note'], ['quiet', 'Silence']], bank = {}; let songN = 'tune', vol = .7, track = null, node = null, own = '';
const clip = n => bank[n] || (bank[n] = Mk.SOUNDS[n]());
function songBar() { $('songs').innerHTML = SONGS.map(([k, n]) => `<button data-s="${k}" aria-pressed="${k === songN}">${n}</button>`).join('') + `<button data-s="own" aria-pressed="${songN === 'own'}">${own ? esc(own) : 'Your own song'}</button>`; }
const warm = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 3.2) / Math.tanh(3.2));   // adds overtones, because small speakers cannot play the low notes themselves
function playSong() {   // starts the chosen sound, with or without the sketch; the pretend microphone reads the same recording
  silence(); if (!mis || !mis.room) return; const c = songN === 'own' ? bank.own : clip(songN); track = { c, t0: performance.now() };
  if (ac) try {
    if (!c.buf) { c.buf = ac.createBuffer(1, c.data.length, c.rate); c.buf.copyToChannel(c.data, 0); }
    const g = ac.createGain(), s = ac.createBufferSource(); s.buffer = c.buf; s.loop = true; let out = s;
    if (songN !== 'own') { const w = ac.createWaveShaper(); w.curve = warm; s.connect(w); out = w; } out.connect(g).connect(ac.destination); node = { s, g }; loud(); s.start();
  } catch (e) { node = null; }
  heardNote();
}
function heardNote() {   // says plainly whether sound is coming out, and why not
  if (!track) return; const n = songN === 'own' ? own : SONGS.find(x => x[0] === songN)[1];
  $('songMsg').textContent = songN === 'quiet' ? 'Silence is chosen, so there is nothing to hear.' : !ac || !node ? 'This browser would not play the sound. The screen still reacts to it.' : !sound ? 'Sound is off. Press the Sound off button to turn it on.' : !vol ? 'The volume slider is at zero.'
    : ac.state !== 'running' ? 'Your browser is holding the sound back. Click anywhere on the page to let it play.' : `Playing: ${n}.${songN === 'own' ? ' Your song stays on this device.' : run ? '' : ' Click it again to stop.'} Can’t hear it? Turn up your device’s volume.`;
}
function loud() { if (node) node.g.gain.value = sound ? vol * (songN === 'own' ? 1 : .6) : 0; heardNote(); }
function silence() { if (node) try { node.s.stop(); } catch (e) {} node = null; track = null; $('songMsg').textContent = ''; }
function hear(n) {   // n readings at 8000 a second, ending now
  if (!ok('mic')) return Array.from({ length: n }, () => 0); if (!track) return Array.from({ length: n }, () => Mk.heard(0));
  const { data, rate } = track.c, len = data.length, end = (performance.now() - track.t0) / 1000 * rate, step = rate / Mk.RATE, a = []; let top = 0;
  for (let i = n - 1; i >= 0; i--) { const v = data[((Math.floor(end - i * step) % len) + len) % len] * vol; top = Math.max(top, Math.abs(v)); a.push(Mk.heard(v)); } drawMic(top); return a;
}
$('songs').onclick = e => { const k = e.target.dataset.s; if (!k) return; if (k === 'own' && (!bank.own || songN === 'own')) { wake(); return $('song').click(); } wake(); if (!run && track && k === songN) return silence(); songN = k; songBar(); playSong(); };
$('vol').oninput = e => { vol = e.target.value / 100; loud(); };
$('song').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return; wake(); $('songMsg').textContent = 'Opening ' + f.name + '…';
  try {
    if (!ac) throw 0; const b = await ac.decodeAudioData(await f.arrayBuffer()), d = b.getChannelData(0).slice(); let top = 0; for (const x of d) if (Math.abs(x) > top) top = Math.abs(x);
    if (top) for (let i = 0; i < d.length; i++) d[i] *= .95 / top; bank.own = { rate: b.sampleRate, data: d }; own = f.name.replace(/\.\w+$/, '').slice(0, 24); songN = 'own'; songBar(); playSong();
  } catch (x) { $('songMsg').textContent = 'That file would not open as audio. Try an MP3, M4A or WAV.'; }
};
// a one-colour screen can be bought in several colours; this remembers the one you like
const LEDKEY = 'brain-bench-led'; let ledc = 'red'; try { const k = localStorage.getItem(LEDKEY); if (Object.hasOwn(Col.LEDS, k)) ledc = k; } catch (e) {}
function ledBar() {
  const [, on, off, hot] = Col.LEDS[ledc], s = document.documentElement.style; s.setProperty('--led', on); s.setProperty('--led-off', off); s.setProperty('--led-hot', hot);
  $('leds').innerHTML = Object.entries(Col.LEDS).map(([k, [n, c]]) => `<button data-led="${k}" aria-pressed="${k === ledc}"><i style="background:${c}"></i>${n}</button>`).join('');
}
$('leds').onclick = e => { const b = e.target.closest('button'); if (!b) return; ledc = b.dataset.led; try { localStorage.setItem(LEDKEY, ledc); } catch (x) {} ledBar(); $('leds').querySelector(`[data-led=${ledc}]`).focus({ preventScroll: true }); drawScreen(); };
let rgbKey = '';
function drawColours() {
  const on = run && results[0] && results[0].ok && outs.cells, cells = on || Array(64).fill(''), k = cells.join() + '/' + outs.bright; if (k === rgbKey) return; rgbKey = k;
  const g = .82 + Math.min(1, (outs.bright || 0) / 60) * .18; let glow = '', s = '';
  cells.forEach((c, i) => { const x = MX + 133 + i % 8 * 29.7, y = MY + 11 + (i >> 3) * 29.7; if (c) glow += `<rect x="${x - 5}" y="${y - 5}" width="32" height="32" rx="9" fill="${c}" opacity="${(g * .35).toFixed(2)}"/>`; s += `<rect x="${x}" y="${y}" width="22" height="22" rx="3" fill="${c ? '#fff' : '#d5dbdc'}" opacity="${c ? 1 : .28}"/>` + (c ? `<rect x="${x}" y="${y}" width="22" height="22" rx="3" fill="${c}" opacity="${g.toFixed(2)}"/><circle cx="${x + 11}" cy="${y + 11}" r="4" fill="#fff" opacity=".55"/>` : `<circle cx="${x + 11}" cy="${y + 11}" r="7" fill="#4d5557"/>`); });
  $('rgb').innerHTML = glow + s;
}
// ---------- the two servos in free build ----------
let duo = { a: [90, 90], want: {}, t: 0 };
function moveDuo(now) { const dt = Math.min(.05, (now - duo.t) / 1000 || 0); duo.t = now; let moved = false; mis.servos.forEach((s, j) => { const w = s.ok ? duo.want[s.pin] : null; if (w == null || w === duo.a[j]) return; duo.a[j] += Math.max(-400 * dt, Math.min(400 * dt, w - duo.a[j])); moved = true; }); if (moved) drawDuo(); }
function drawDuo() { for (const n of [1, 2]) { const a = duo.a[n - 1]; $('horn-' + n).setAttribute('transform', `rotate(${(-a).toFixed(1)} ${colX(n * 13 - 6)} 600)`); $('deg-' + n).textContent = `Servo ${n}: ${Math.round(a)}°`; } }
// ---------- the robot's floor ----------
let car = Bot.newCar(), batt = true, handCm = 60; const floor = { pins: {}, boxes: Bot.BOXES.slice(), stand: true, wire: Eng.carWire([]), t: 0, drift: null, spin: '' };
const floorBoxes = () => mis.sketches && mis.sketches[skOf()].name === 'Drive straight' ? [] : floor.boxes;
function moveCar(now) {
  let dt = Math.min(.25, (now - floor.t) / 1000 || 0); floor.t = now; const [l, r] = Bot.push(floor.wire, floor.pins, batt);
  while (dt > 0) { Bot.roll(car, l, r, Math.min(.02, dt), floorBoxes(), floor.stand); dt -= .02; }
  const t = car.trail, q = t[t.length - 1]; if (!floor.stand && (!q || Math.hypot(q[0] - car.x, q[1] - car.y) > 2)) { t.push([car.x, car.y]); if (t.length > 500) t.shift(); } drawFloor();
}
function drawFloor() {
  const [ul, ur] = Bot.push(floor.wire, floor.pins, batt), asked = Object.values(floor.pins).some(Boolean), say = v => Math.abs(v) < 1 ? 'still' : v > 0 ? 'rolling forwards' : 'rolling backwards', tx = (x, y, s, o = '') => `<text x="${x}" y="${y}" font-size="8" fill="#06323a" ${o}>${s}</text>`; let s = '';
  if (floor.stand) {
    s = `<rect width="300" height="180" rx="4" fill="#dff0ef"/><ellipse cx="150" cy="96" rx="34" ry="24" fill="#b98a55"/><g transform="translate(150 94) scale(5)">${Bot.carArt(car.dl, car.dr)}</g>${tx(12, 34, 'Left wheel', 'font-weight="650"')}${tx(12, 45, say(car.vl))}${tx(12, 152, 'Right wheel', 'font-weight="650"')}${tx(12, 163, say(car.vr))}`;
    for (const [v, y] of [[car.vl, 40], [car.vr, 150]]) if (Math.abs(v) >= 1) { const d = Math.sign(v); s += `<path d="M${142 - d * 24} ${y}h${d * 48}m${-d * 9}-6l${d * 9} 6l${-d * 9} 6" fill="none" stroke="#1a7a3d" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`; }
    if (floor.wire.eyes && mis.sketches[skOf()].hand) { const x = Math.min(284, 206 + handCm * .65); s += `<path d="M206 94H${x}" stroke="#2a63b8" stroke-width="1.5" stroke-dasharray="4 3"/><rect x="${x}" y="72" width="9" height="44" rx="2" fill="#d9281e"/>`; }
  } else {
    s = `<rect width="300" height="180" rx="4" fill="#e8dcc4"/>${[1, 2, 3, 4, 5].map(i => `<path d="M0 ${i * 30}H300" stroke="#d3c4a5" stroke-width=".8"/>`).join('')}`;
    if (!floorBoxes().length) s += `<path d="M${Bot.START.x} 90H290" stroke="#2a63b8" stroke-width="1.6" stroke-dasharray="6 4"/>`;
    s += floorBoxes().map(b => { const [c, r] = b.split(',').map(Number); return `<rect x="${c * 30 + 1}" y="${r * 30 + 1}" width="28" height="28" rx="2" fill="#b98a55" stroke="#06323a" stroke-width="1.2"/><path d="M${c * 30 + 1} ${r * 30 + 15}h28" stroke="#e9c46a" stroke-width="4"/>`; }).join('');
    if (car.trail.length > 1) s += `<polyline points="${car.trail.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" fill="none" stroke="#d9281e" stroke-width="1.6" stroke-linejoin="round" opacity=".7"/>`;
    s += `<g transform="translate(${car.x.toFixed(1)} ${car.y.toFixed(1)}) rotate(${(car.a * 180 / Math.PI).toFixed(1)})">${Bot.carArt(car.dl, car.dr)}</g>`;
  }
  $('flArt').innerHTML = s; $('flArt').style.cursor = !floor.stand && floorBoxes().length + 1 && floorBoxes() === floor.boxes ? 'pointer' : '';
  const D = floor.drift, bad = results.find((r, i) => !r.ok && /^car-(power|control|left|right)$/.test(mis.checks[i].id || ''));
  const msg = run && asked && !batt ? 'The battery switch is off, so the wheels have no power. The Arduino is still running from USB.' : run && asked && !ul && !ur && bad ? 'The wheels are not moving. ' + (hunting() ? 'Something between the battery, the driver and the motors is wrong.' : bad.msg) : run && asked && Math.max(Math.abs(ul), Math.abs(ur)) * 255 < 70 ? 'The motors hum but do not turn. SPEED is too low.'
    : car.bump ? 'It is pushing against something. Put it back at the start, or move the box.' : D && !floor.stand ? (Math.hypot(...D) < 5 ? 'It hardly moved.' : Math.abs(D[0]) < 8 ? `Straight enough: ${Math.abs(D[0]).toFixed(0)} cm off over ${D[1].toFixed(0)} cm.` : `It drifted ${Math.abs(D[0]).toFixed(0)} cm to the ${D[0] > 0 ? 'right. Raise' : 'left. Lower'} TRIM and try again.`)
      : floor.stand ? 'The robot is propped up, so its wheels turn freely.' : floorBoxes() === floor.boxes ? 'Click the floor to add or take away a box.' : 'Follow the dashed line. Real motors never match, so expect some drift.';
  if ($('flMsg').textContent !== msg) $('flMsg').textContent = msg;
  for (const [k, d, x] of [['ML', car.dl, 78], ['MR', car.dr, 1032]]) $('spin-' + k).setAttribute('transform', `rotate(${(d * 18 % 360).toFixed(0)} ${x} 670)`);
  const tag = [!!run, floor.stand, batt, skOf(), handCm].join(); if (tag === floor.tag) return; floor.tag = tag;
  $('flStand').textContent = floor.stand ? 'Put it on the floor' : 'Prop its wheels up'; $('flBatt').textContent = batt ? 'Battery is on' : 'Battery is off'; $('flBatt').setAttribute('aria-pressed', batt); $('flHome').hidden = floor.stand; $('flMix').hidden = floor.stand || floorBoxes() !== floor.boxes; $('flHand').parentNode.hidden = !floor.stand || !mis.sketches[skOf()].hand; $('flRun').textContent = run ? 'Stop sketch' : 'Run sketch'; $('flPress').hidden = !run || !mis.sketches[skOf()].press; $('flCm').textContent = handCm + ' cm';
  $('battDot').setAttribute('cx', batt ? 260 : 238); $('battDot').setAttribute('fill', batt ? '#35dc55' : '#8b9497'); $('battTx').textContent = batt ? 'On' : 'Off';
}
$('flRun').onclick = () => $('run').click();
$('flPress').onclick = () => { const b = st.parts.find(p => p.t === 'btn'); if (!b || !run) return; push(b.id, true); setTimeout(() => push(b.id, false), 160); };
const flip = () => { batt = !batt; resolve(); drawFloor(); }; $('flBatt').onclick = flip; $('battSw').addEventListener('click', flip);
$('flStand').onclick = () => { floor.stand = !floor.stand; car = Bot.newCar(); floor.drift = null; drawFloor(); }; $('flHome').onclick = () => { car = Bot.newCar(); floor.drift = null; drawFloor(); };
$('flHand').oninput = e => { handCm = +e.target.value; drawFloor(); };
const clear = (c, r) => !Bot.hits(car.x, car.y, [c + ',' + r]) && !(c < 3 && (r === 2 || r === 3));   // never drop a box on the robot or its starting place
$('flMix').onclick = () => { const n = []; for (let i = 0; n.length < 5 && i < 200; i++) { const c = Math.floor(Math.random() * 10), r = Math.floor(Math.random() * 6), k = c + ',' + r; if (!n.includes(k) && clear(c, r)) n.push(k); } floor.boxes = n; drawFloor(); };
$('flArt').onclick = e => { if (floor.stand || floorBoxes() !== floor.boxes) return; const b = $('flArt').getBoundingClientRect(), c = Math.floor((e.clientX - b.left) / b.width * 10), r = Math.floor((e.clientY - b.top) / b.height * 6), k = c + ',' + r; if (floor.boxes.includes(k)) floor.boxes = floor.boxes.filter(x => x !== k); else if (clear(c, r) && c >= 0 && c < 10 && r >= 0 && r < 6) floor.boxes = [...floor.boxes, k]; drawFloor(); };
let scrKey = '';
function drawScreen() {   // lights show only when the wiring check has passed and the sketch is running
  const on = run && results[0] && results[0].ok && outs.screen, rows = on || Array(8).fill(0), [, cOn, cOff, cHot] = Col.LEDS[ledc], k = rows.join() + '/' + outs.bright + ledc; if (k === scrKey) return; scrKey = k;
  const g = .8 + (outs.bright || 0) / 15 * .2; let off = '', lit = '';
  rows.forEach((b, r) => { for (let c = 0; c < 8; c++) { const x = MX + 144 + c * 29.7, y = MY + 22 + r * 29.7; if (b & 128 >> c) lit += `<circle cx="${x}" cy="${y}" r="17" fill="${cOn}" opacity="${(g * .3).toFixed(2)}"/><circle cx="${x}" cy="${y}" r="12" fill="${cOn}" opacity="${g.toFixed(2)}"/><circle cx="${x}" cy="${y}" r="5" fill="${cHot}" opacity="${g.toFixed(2)}"/>`; else off += `<circle cx="${x}" cy="${y}" r="12" fill="${cOff}"/>`; } });
  $('scr').innerHTML = off + lit;
}

function bend(p, A, B) {   // the curve a wire hangs in, the same from either end
  const dx = B[0] - A[0], dy = B[1] - A[1], d = Math.hypot(dx, dy), sag = Math.min(46, 8 + d * .1), left = PINS[p.a] && pos(p.a)[0] < 200 || PINS[p.b] && pos(p.b)[0] < 200;
  const mx = (A[0] + B[0]) / 2 + (Math.abs(dx) < 40 ? 14 : 0), my = left ? Math.max(A[1], B[1]) + 60 : (A[1] + B[1]) / 2 + (Math.abs(dx) < 40 ? 0 : sag);
  return `Q${mx} ${my} ${B[0]} ${B[1]}`;
}
const PART = { wire: 'wire', res: 'resistor', led: 'LED', btn: 'button', pot: 'knob', buz: 'buzzer', ldr: 'light sensor', scr: 'screen', mic: 'microphone', srv: 'servo', drv: 'motor driver', us: 'distance sensor' };
let traceText = '';
function currents() {   // moving dots along every route that carries current, and the same route in words
  let s = '', words = [], x0 = '';
  if (showFlow && sol && !sol.short && !mis.isCase && !hunting()) {
    const rs = Eng.trace([...st.parts, ...modsOf(mis).flatMap(k => PLUG[k][1])], env(), sol).filter(r => r.part.t !== 'led' || outs.glow[r.part.id] !== 0);
    for (const r of rs) {
      let d = '', at = null; const say = [];
      for (const h of r.hops) {
        const A = pos(h.from), B = pos(h.to); d += (at ? 'L' : 'M') + A[0] + ' ' + A[1]; d += h.p.t === 'wire' ? bend(h.p, A, B) : `L${B[0]} ${B[1]}`; at = B;
        if (!at0(say, h)) say.push(PART[h.p.t]); const n = strip(h.to); if (n !== 'GND' && h !== r.hops[r.hops.length - 1]) say.push(short(n));
      }
      const mA = r.part.t === 'led' ? sol.led[r.part.id] : 0;
      s += `<g class="flow" style="--d:${mA ? Math.max(.28, 1.6 / Math.sqrt(mA + .5)).toFixed(2) : 1.6}s"><path d="${d}" stroke="#06323a" stroke-width="${r.weak ? 7 : 9}"/><path d="${d}" stroke="#ffd21c" stroke-width="${r.weak ? 4 : 6}"/></g>`;
      const from = strip(r.hops[0].from), end = strip(r.hops[r.hops.length - 1].to); words.push([r, `${endOf(from)} → ${say.join(' → ')} → ${endOf(end)}`]);
    }
    const w = words.find(x => x[0].part.id === sel) || words.find(x => x[0].part.t === 'btn') || words[0];
    if (w) x0 = `<b>Follow the current:</b> ${esc(w[1])}.${words.length > 1 ? ' Select another part to trace its path.' : ''}`;
  }
  if (x0 !== traceText) $('trace').innerHTML = traceText = x0;
  return s;
}
const endOf = n => n === '5V' || n === 'GND' ? n : isMod(n) ? pinName(n).replace('the ', '') : 'pin ' + n.replace(/^D/, '');
const at0 = (say, h) => h.p.t === 'btn' && say[say.length - 1] === 'button';
const short = n => { const m = /^c(\d+)/.exec(n); return m ? 'column ' + m[1] : place(n).replace('the ', ''); };
function partSvg(p, i, o = {}) {
  const A = pos(p.a), B = p.b && pos(p.b), mA = sol && sol.led[p.id] || 0; let s = '';
  if (p.t === 'wire') {
    const c = wireColor(p, i), path = `M${A[0]} ${A[1]}` + bend(p, A, B);
    s = `<path d="${path}" stroke="#00000055" stroke-width="7.5" fill="none" stroke-linecap="round"/><path d="${path}" stroke="${c}" stroke-width="5" fill="none" stroke-linecap="round"/>` + [A, B].map(q => `<circle cx="${q[0]}" cy="${q[1]}" r="5.5" fill="${c}" stroke="#00000066"/>`).join('');
  } else if (p.t === 'res') {
    const a = Math.atan2(B[1] - A[1], B[0] - A[0]) * 180 / Math.PI, d = Math.hypot(B[0] - A[0], B[1] - A[1]), l = Math.min(44, Math.max(24, d - 16)), b = BANDS[p.v];
    s = `<g transform="translate(${A[0]} ${A[1]}) rotate(${a})"><path d="M0 0H${d}" stroke="#8b9497" stroke-width="3"/><rect x="${d / 2 - l / 2}" y="-7" width="${l}" height="14" rx="5" fill="#e2c08d" stroke="#a5814c"/><path d="M${d / 2 - l / 2 + 3} -4H${d / 2 + l / 2 - 3}" stroke="#fff" stroke-opacity=".5" stroke-width="2"/>${[...b, '#c99a1d'].map((c, k) => `<rect x="${d / 2 - l / 2 + l * (.16 + k * .19)}" y="-6.5" width="${l * .1}" height="13" fill="${c}"/>`).join('')}</g>`;
  } else if (p.t === 'led') {
    const x = (A[0] + B[0]) / 2, y = (A[1] + B[1]) / 2, g = mA <= .05 ? 0 : Math.min(1, .25 + Math.sqrt(mA / 14) * .75) * (p.id in outs.glow ? Math.pow(outs.glow[p.id], .6) : 1), ux = A[0] - x, uy = A[1] - y, u = Math.hypot(ux, uy) || 1;
    s = `<path d="M${A[0]} ${A[1]}L${B[0]} ${B[1]}" stroke="#8b9497" stroke-width="3"/><circle cx="${x}" cy="${y}" r="12" fill="${LEDC[p.color]}" stroke="#0005" stroke-width="1.5"/><circle cx="${x}" cy="${y}" r="12" fill="#1a0f00" opacity="${.42 * (1 - g)}"/><circle cx="${x - 4}" cy="${y - 4}" r="4" fill="#fff" opacity=".65"/>${g ? `<circle cx="${x}" cy="${y}" r="${22 + 26 * g}" fill="url(#g-${p.color})" opacity="${g}" pointer-events="none"/>` : ''}
    <g pointer-events="none"><circle cx="${x + ux / u * 19 + 13}" cy="${y + uy / u * 14}" r="7" fill="#fff"/><path d="M${x + ux / u * 19 + 9} ${y + uy / u * 14}h8m-4-4v8" stroke="#06323a" stroke-width="2"/></g>${mA > 20 ? `<circle cx="${x}" cy="${y}" r="19" fill="none" stroke="#b3160e" stroke-width="4" stroke-dasharray="5 4"/>` : ''}`;
  } else if (p.t === 'btn') {
    const n = +p.a.slice(1), x = colX(n + 1), y = 208, dn = pressed.has(p.id);
    s = legs(p).map(h => { const q = pos(h); return `<path d="M${q[0]} ${q[1]}L${q[0]} ${y}" stroke="#a5aeb1" stroke-width="5"/>`; }).join('') + `<rect x="${x - 27}" y="${y - 25}" width="54" height="50" rx="5" fill="#2b3033" stroke="#0007"/><rect x="${x - 27}" y="${y - 25}" width="54" height="8" rx="4" fill="#474e52"/><circle cx="${x}" cy="${y + 1}" r="18" fill="#111"/><circle cx="${x}" cy="${y + (dn ? 1 : -2)}" r="${dn ? 15 : 17}" fill="${mis.caps ? mis.caps[p.a] || '#8b9497' : dn ? '#b9241b' : '#e23a2f'}"/><circle cx="${x - 5}" cy="${y - 8}" r="6" fill="#fff" opacity="${dn ? .12 : .35}"/><circle cx="${x}" cy="${y}" r="30" fill="transparent"/>`;
  } else if (p.t === 'pot') {
    const n = +p.a.slice(1), x = colX(n + 2), y = 196, a = -135 + turn(p) * 270;
    s = legs(p).map(h => { const q = pos(h); return `<path d="M${q[0]} ${q[1]}V${y}" stroke="#a5aeb1" stroke-width="5"/>`; }).join('') + `<rect x="${x - 46}" y="${y - 30}" width="92" height="60" rx="8" fill="#2a63b8" stroke="#0006"/><circle cx="${x}" cy="${y}" r="27" fill="#17191b"/><circle cx="${x}" cy="${y}" r="21" fill="#3b4245"/><path d="M${x} ${y - 6}V${y - 25}" stroke="#fff" stroke-width="4" stroke-linecap="round" transform="rotate(${a} ${x} ${y})"/>`;
  } else if (p.t === 'buz') {
    const x = (A[0] + B[0]) / 2, y = (A[1] + B[1]) / 2, on = outs.freq && sol && outs.buz;
    s = `<path d="M${A[0]} ${A[1]}L${B[0]} ${B[1]}" stroke="#a5aeb1" stroke-width="4"/><circle cx="${x}" cy="${y}" r="19" fill="#17191b" stroke="#4b5356" stroke-width="3"/><circle cx="${x}" cy="${y}" r="5" fill="#6e787b"/>${on ? `<path d="M${x + 24} ${y - 10}q8 10 0 20M${x + 32} ${y - 15}q12 15 0 30M${x - 24} ${y - 10}q-8 10 0 20M${x - 32} ${y - 15}q-12 15 0 30" stroke="#06323a" stroke-width="3" fill="none"/>` : ''}`;
  }
  else if (p.t === 'ldr') {
    const x = (A[0] + B[0]) / 2, y = (A[1] + B[1]) / 2;
    s = `<path d="M${A[0]} ${A[1]}L${B[0]} ${B[1]}" stroke="#a5aeb1" stroke-width="4"/><circle cx="${x}" cy="${y}" r="15" fill="#f0c98a" stroke="#a5814c" stroke-width="2.5"/><path d="M${x - 9} ${y - 6}h18v6h-18v6h18" fill="none" stroke="#a3431c" stroke-width="2.5"/><circle cx="${x}" cy="${y}" r="15" fill="#06323a" opacity="${(.6 * (1 - light)).toFixed(2)}"/>`;
  }
  const mark = p.id === sel ? `<g opacity=".9">${legs(p).map(h => { const q = pos(h); return `<circle cx="${q[0]}" cy="${q[1]}" r="9" fill="none" stroke="#e0007a" stroke-width="3"/>`; }).join('')}</g>` : '';
  return `<g ${o.ghost ? 'opacity=".5" pointer-events="none"' : `data-id="${esc(p.id)}"`}>${s}${o.ghost ? legs(p).map(h => { const q = pos(h); return `<circle cx="${q[0]}" cy="${q[1]}" r="9" fill="none" stroke="#e0007a" stroke-width="3"/>`; }).join('') : mark}</g>`;
}
const ORDER = { ldr: 0, btn: 0, pot: 0, buz: 0, res: 1, led: 2, wire: 3 };
function draw() {
  const ps = st.parts.map((p, i) => [p, i]).sort((a, b) => ORDER[a[0].t] - ORDER[b[0].t]);
  $('dyn').innerHTML = ps.map(([p, i]) => partSvg(p, i)).join('') + ghost.map(p => partSvg({ ...p, id: '' }, 0, { ghost: 1 })).join('');
  let o = '';
  if (first) { const q = pos(first); o += `<circle cx="${q[0]}" cy="${q[1]}" r="10" fill="none" stroke="#e0007a" stroke-width="4"/>`; }
  probes.forEach((h, k) => { if (h && tool === 'meter') { const [x, y] = pos(h), c = k ? '#111' : '#d9281e', d = k ? 1 : -1; o += `<path d="M${x} ${y}l${14 * d} 26" stroke="#c9d0d2" stroke-width="4"/><path d="M${x + 13 * d} ${y + 24}l${22 * d} 42" stroke="${c}" stroke-width="13" stroke-linecap="round"/><circle cx="${x}" cy="${y}" r="5" fill="${c}" stroke="#fff" stroke-width="2"/>`; } });
  $('over').innerHTML = `<g pointer-events="none">${currents()}${o}</g>`;
}

// ---------- solving and readouts ----------
const ok = id => { const i = mis.checks.findIndex(c => c.id === id); return i >= 0 && !!results[i] && results[i].ok; };
let knobs = {}; const turn = p => p.id in knobs ? knobs[p.id] : knob;
const env = () => ({ out: outs.v, pull: mis.pull, pressed, knob, knobs, light, mic: ok('mic'), pack: modsOf(mis).includes('pack'), batt: !!mis.bot && batt });
const soft = () => Object.keys(outs.duty).filter(p => outs.v[p] && outs.duty[p] < 1);
function resolve() {
  sol = solve(st.parts, env()); outs.glow = {};
  for (const p of soft()) { const s = solve(st.parts, { ...env(), out: { ...Object.fromEntries(Object.keys(outs.v).map(k => [k, 0])), [p]: 1 } }); for (const id in s.led) if (s.led[id] > .05) outs.glow[id] = outs.duty[p]; }
  outs.buz = outs.freq && Eng.buzzing(st.parts, solve(st.parts, { ...env(), out: { ...outs.v, [mis.buz || 'D8']: 1 } }));
  audio(outs.buz ? outs.freq : 0); draw(); readouts(); if (mis.screen) drawScreen(); if (mis.rgb) drawColours();
}
function idle() { outs = { v: Object.fromEntries(mis.outs.map(p => [p, 1])), freq: 0, duty: {}, glow: {} }; }
let readKey = '';
function readouts() {
  const dials = st.parts.filter(p => p.t === 'pot').sort((a, b) => a.a.slice(1) - b.a.slice(1)), pots = dials.length, ana = mis.analog || ['A0'], eyes = st.parts.some(p => p.t === 'ldr'), key = mis.id + pots + eyes + tool + st.parts.map(p => p.id + p.t).join() + sol.short + (mis.free ? mis.pull + '|' + ana : ''), leds = st.parts.filter(p => p.t === 'led');
  const over = leds.some(l => sol.led[l.id] > 20);
  const val = {}; leds.forEach((l, i) => val['l' + i] = (sol.led[l.id] * (outs.glow[l.id] == null ? 1 : outs.glow[l.id])).toFixed(1) + ' mA');
  mis.pull.forEach(p => val[p] = sol.v(p) > 2.5 ? 'HIGH' : 'LOW');
  if (pots || eyes || mis.free) for (const a of ana) val[a] = String(Eng.adc(sol.v(a)));
  if (tool === 'meter') val.meter = probes[0] && probes[1] ? (sol.v(probes[0]) - sol.v(probes[1])).toFixed(2).replace(/^-(0\.00)$/, '$1') + ' V' : '- - -';
  if (key !== readKey) {
    readKey = key; let h = '';
    if (sol.short) h += `<span class="bad">${sol.short === 'batt' ? 'The battery’s + and − are joined together.' : '5V is joined straight to GND.'} Take out the last wire you added.</span>`;
    if (tool === 'meter') h += '<span class="lcd" id="r-meter"></span>';
    leds.forEach((l, i) => h += `<span>${l.color[0].toUpperCase() + l.color.slice(1)} LED <strong id="r-l${i}"></strong></span>`);
    mis.pull.forEach(p => h += `<span>Pin ${p.slice(1)} reads <strong id="r-${p}"></strong></span>`);
    if (mis.free) ana.forEach(a => h += `<span>${a} reads <strong id="r-${a}"></strong></span>`); else if (pots && !mis.arm || eyes) h += '<span>A0 reads <strong id="r-A0"></strong></span>';
    if (eyes) h += `<label for="light">Light <input type="range" id="light" min="0" max="100" value="${light * 100}"></label>`;
    const seen = new Set();
    dials.forEach((p, i) => { const id = i ? 'knob' + i : 'knob', R = mis.arm && Eng.reach(st.parts, legs(p)[1]), a = R && ana.find(x => R.has(x) && !seen.has(x)); if (a) seen.add(a); h += `<label for="${id}">${!mis.arm ? mis.free && pots > 1 ? 'Knob ' + (i + 1) : 'Knob' : a ? Mk.JOINT[ana.indexOf(a)] : 'Knob ' + (i + 1)} <input type="range" id="${id}" min="0" max="100" value="${turn(p) * 100}">${a ? `<strong id="r-${a}"></strong>` : ''}</label>`; });
    $('read').innerHTML = h; if (eyes) $('light').oninput = e => { light = e.target.value / 100; resolve(); };
    dials.forEach((p, i) => $(i ? 'knob' + i : 'knob').oninput = e => { if (mis.arm || mis.free) knobs[p.id] = e.target.value / 100; else knob = e.target.value / 100; resolve(); });
  }
  for (const k in val) { const e = $('r-' + k); if (e && e.textContent !== val[k]) e.textContent = val[k]; }
}

// ---------- sound ----------
let ac, osc, amp, lastF = 0;
function audio(f) {
  f = sound && f ? f : 0; if (f === lastF) return; lastF = f;
  if (!ac) return; amp.gain.setTargetAtTime(f ? .05 : 0, ac.currentTime, .004); if (f) osc.frequency.setValueAtTime(f, ac.currentTime);
}
function wake() {   // browsers start sound paused, and pause it again after a tab switch or a call, so ask every time
  if (ac) { if (ac.state !== 'running') ac.resume().catch(() => {}); return; }
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}   // on newer iPhones, play even with the silent switch on
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); ac.onstatechange = heardNote; if (ac.state !== 'running') ac.resume().catch(() => {}); osc = ac.createOscillator(); osc.type = 'square'; amp = ac.createGain(); amp.gain.value = 0; osc.connect(amp).connect(ac.destination); osc.start(); } catch (e) { ac = null; }
}
for (const t of ['pointerup', 'click', 'keydown']) addEventListener(t, () => { if (ac && ac.state !== 'running') wake(); }, true);

// ---------- running the sketch ----------
function start() {
  wake(); const p = { ...st.params }; outs = { v: Object.fromEntries(mis.outs.map(x => [x, 0])), freq: 0, duty: {}, glow: {} };
  let toneEnd = Infinity, dirty = true, lines = [], logged = false;
  const io = {
    p, now: performance.now(),
    out(pin, v, dim = 1) { if (outs.v[pin] !== v || (outs.duty[pin] == null ? 1 : outs.duty[pin]) !== dim) { outs.v[pin] = v; outs.duty[pin] = dim; dirty = true; sol = null; } },
    low(pin) { if (!sol) sol = solve(st.parts, env()); return sol.v(pin) < 2.5; },
    analog(pin) { if (!sol) sol = solve(st.parts, env()); return Eng.adc(sol.v(pin)); },
    screen(rows, bright) { const k = rows.join() + bright; if (k !== io.last) { io.last = k; outs.screen = rows.slice(); outs.bright = bright; drawScreen(); } },
    colours(c, bright) { const k = c.join() + bright; if (k !== io.last) { io.last = k; outs.cells = c; outs.bright = bright; drawColours(); } },
    drive(d) { floor.pins = d; }, home() { car = Bot.newCar(); }, measure() { floor.drift = [car.y - Bot.START.y, car.x - Bot.START.x]; },
    ping() { return !floor.wire.eyes ? 400 : floor.stand ? handCm : Math.round(Bot.look(car, floorBoxes())); },
    turn(p, d) { duo.want[p] = d; }, hear, servos(a) { arm.want = a.slice(); },
    tone(f, ms = Infinity) { outs.freq = f; toneEnd = io.now + ms; dirty = true; }, noTone() { outs.freq = 0; dirty = true; },
    status(s) { if ($('status').textContent !== s) $('status').textContent = s; },
    say(l) { lines.push(l); if (lines.length > 300) lines.splice(0, 100); if (mis.plot && /^\d+$/.test(l)) live(+l); const m = /^([a-z_]+),(-?[\d.]+)$/.exec(l); if (m && mis.metric && !mis.isCase) { st.sim.push([m[1], +m[2]]); if (st.sim.length > 400) st.sim.splice(0, st.sim.length - 400); logged = true; } $('serial').textContent = lines.slice(-200).join('\n'); $('serial').scrollTop = 1e6; }
  };
  if (mis.bot) { car = Bot.newCar(); floor.pins = {}; floor.drift = null; floor.wire = Eng.carWire(st.parts); floor.t = io.now; }
  if (mis.free) { duo.want = {}; duo.t = io.now; }
  const gen = mis.sim(io);
  run = {
    step() {
      io.now = Math.max(io.now, performance.now()); if (io.now > toneEnd) { toneEnd = Infinity; io.noTone(); }
      gen.next(); if (mis.arm) moveArm(io.now); if (mis.free && mis.mods.length) moveDuo(io.now); if (mis.bot) moveCar(io.now); if (dirty) { dirty = false; resolve(); } if (logged) { logged = false; charts(); save(); }
    }
  };
  if (mis.plot) { trail = []; live(null); }
  if (mis.arm) { arm = newArm(); arm.t = io.now; if (skOf() === 0) arm.a = [38, 128, 62, 48]; }   // uncentred servos sit at any old angle
  if (modsOf(mis).length && !mis.free) { const w = $('boardWrap'); w.scrollLeft = $('board').getBoundingClientRect().width * .69 - w.clientWidth / 2; }   // on a phone, bring the moving part into view
  if (mis.room) playSong();
  $('serial').textContent = ''; $('run').textContent = 'Stop sketch'; sel = null; selBar(); setTool('hand');
  if (results.every(r => r.ok) && !st.done && !mis.isCase && (!mis.sketches || skOf() === mis.sketches.length - 1)) { st.done = true; save(); nav(); } doneBox();
  $('board').focus({ preventScroll: true }); const me = run; (function loop() { if (run !== me) return; me.step(); requestAnimationFrame(loop); })();
}
function stop() { run = null; label('Reset'); silence(); drawMic(0); pressed.clear(); $('run').textContent = 'Run sketch'; idle(); if (st) { resolve(); idleStatus(); if (mis.bot) { floor.pins = {}; drawFloor(); } } }
function idleStatus() { $('status').textContent = hunting() ? 'One thing on this board is broken. Run the sketch, see what still works, then find it.' : mis.free ? !st.parts.length ? 'Pick a part from the tray, then click the holes to place it.' : !st.rules.length ? 'Add a rule to say what your board should do.' : 'Pins in your rules are held on while you build. Run the sketch to follow the rules.' : mis.sketches && skOf() < mis.sketches.length - 1 ? 'Ready to test: ' + mis.sketches[skOf()].name.toLowerCase() + '. Press Run sketch.' : results.every(r => r.ok) ? 'Circuit works. Run the sketch.' : mis.arm && ok('srv0') ? 'Run the sketch any time. Joints that are wired up will move.' : modsOf(mis).length ? 'Follow the steps to wire it up, then run the sketch.' : 'Output pins are held HIGH while you build, so lights come on as soon as the wiring is right.'; }
$('run').onclick = () => { if (run) return stop(); start(); if (mis.bot && document.activeElement !== $('flRun')) $('floor').scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); };
// Reset, as on a real board: everything goes dark for a moment, then the sketch begins again with its variables forgotten. The wiring and saved results stay.
let resetT; const label = t => { clearTimeout(resetT); $('again').textContent = t; $('again').classList.toggle('busy', t !== 'Reset'); };
function reset() {
  wake(); silence(); audio(0); pressed.clear(); drawMic(0); const hold = run = { step() {} };   // anything that stops the sketch replaces run, which cancels the restart
  outs = { v: Object.fromEntries(mis.outs.map(p => [p, 0])), freq: 0, duty: {}, glow: {} }; resolve(); if (mis.bot) { floor.pins = {}; drawFloor(); }
  $('serial').textContent = ''; $('run').textContent = 'Stop sketch'; $('status').textContent = 'Resetting. Everything switches off, then the sketch starts from the top.'; label('Resetting');
  resetT = setTimeout(() => { if (run !== hold) return label('Reset'); start(); label('Restarted'); resetT = setTimeout(() => label('Reset'), 1500); }, 900);
}
$('again').onclick = reset; $('rst').addEventListener('click', reset);
const push = (id, down) => { if (down === pressed.has(id)) return; wake(); down ? pressed.add(id) : pressed.delete(id); sol = null; if (run) { run.step(); } resolve(); };
const btns = () => st.parts.filter(p => p.t === 'btn').sort((a, b) => a.a.slice(1) - b.a.slice(1));
const keyBtn = e => { if (view || /^(INPUT|SELECT|TEXTAREA|BUTTON|A|SUMMARY)$/.test(e.target.tagName) && !(run && e.key === ' ' && e.target.type === 'range') || e.ctrlKey || e.metaKey) return null; const b = btns(); return e.key === ' ' ? b[0] : /^[1-9]$/.test(e.key) ? b[e.key - 1] : null; };
addEventListener('keydown', e => {
  const b = keyBtn(e); if (b) { e.preventDefault(); if (!e.repeat) push(b.id, true); return; }
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
  if (run && !view && !mis.arm && !mis.free && $('knob') && /^Arrow(Left|Right)$/.test(e.key) && !e.target.closest('.pad')) { e.preventDefault(); knob = Math.max(0, Math.min(1, knob + (e.key === 'ArrowRight' ? .07 : -.07))); $('knob').value = knob * 100; resolve(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); step(e.shiftKey ? 1 : -1); }
  if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); removeSel(); }
  if (e.key === 'Escape') { first = null; sel = null; ghost = []; setTool('hand'); selBar(); draw(); }
});
addEventListener('keyup', e => { const b = keyBtn(e); if (b) push(b.id, false); });
addEventListener('blur', () => [...pressed].forEach(id => push(id, false)));

// ---------- editing ----------
const TOOLS = [
  ['hand', 'Select, press', '<path d="M8 3l12 9-6 1 3 6-3 1-3-6-3 4z" fill="currentColor"/>'],
  ['wire', 'Wire', '<path d="M3 18C4 2 22 22 23 4" stroke="#f07c1b" stroke-width="3.5" fill="none" stroke-linecap="round"/>', { t: 'wire' }],
  ...[[220, '220 Ω'], [1000, '1 kΩ'], [10000, '10 kΩ']].map(([v, n]) => ['r' + v, n, `<path d="M0 11h26" stroke="#8b9497" stroke-width="2"/><rect x="4" y="6" width="18" height="10" rx="3" fill="#e2c08d"/>${BANDS[v].map((c, i) => `<rect x="${7 + i * 4}" y="6" width="2.4" height="10" fill="${c}"/>`).join('')}`, { t: 'res', v }]),
  ...['red', 'yellow', 'green', 'blue'].map(c => ['l' + c, c[0].toUpperCase() + c.slice(1) + ' LED', `<path d="M9 14v8M16 14v5" stroke="#8b9497" stroke-width="2"/><path d="M6 14V9a6.5 6.5 0 0 1 13 0v5z" fill="${LEDC[c]}"/>`, { t: 'led', color: c }]),
  ['btn', 'Button', '<rect x="4" y="2" width="18" height="18" rx="2" fill="#2b3033"/><circle cx="13" cy="11" r="6" fill="#e23a2f"/>', { t: 'btn' }],
  ['pot', 'Knob', '<rect x="3" y="2" width="20" height="18" rx="3" fill="#2a63b8"/><circle cx="13" cy="11" r="7" fill="#17191b"/><path d="M13 9V5" stroke="#fff" stroke-width="2"/>', { t: 'pot' }],
  ['buz', 'Buzzer', '<circle cx="13" cy="11" r="9" fill="#17191b" stroke="#6e787b"/><circle cx="13" cy="11" r="2.5" fill="#9aa3a6"/>', { t: 'buz' }],
  ['ldr', 'Light sensor', '<path d="M10 14v8M16 14v8" stroke="#8b9497" stroke-width="2"/><circle cx="13" cy="10" r="8" fill="#f0c98a" stroke="#a5814c"/><path d="M8 7h10v3H8v3h10" fill="none" stroke="#a3431c" stroke-width="1.8"/>', { t: 'ldr' }],
  ['meter', 'Meter', '<rect x="5" y="1" width="16" height="20" rx="3" fill="#d8433b"/><rect x="8" y="4" width="10" height="5" fill="#c9d6b4"/><circle cx="13" cy="14.5" r="3" fill="#17191b"/>']];
$('tools').innerHTML = TOOLS.map(([k, n, i]) => `<button data-tool="${k}" aria-pressed="false"><svg viewBox="0 0 26 22" aria-hidden="true">${i}</svg>${n}</button>`).join('');
$('tools').onclick = e => { const b = e.target.closest('button'); if (b) { if (run && b.dataset.tool !== 'meter' && b.dataset.tool !== 'hand') stop(); setTool(b.dataset.tool); selBar(); draw(); } };
const HELP = { hand: 'Click a part to select it. Hold a button to press it.', wire: 'Click the two holes to join.', res: 'Click the two holes for its legs. Either way round works.', led: 'Click the hole for the long leg (+), then the short leg.', btn: 'Click where its left side goes. It sits across the middle gap.', pot: 'Click where its first leg goes. Legs are two columns apart in row e, or in row f if you click the top half.', buz: 'Click the two holes for its legs.', ldr: 'Click the two holes for its legs. Either way round works.', meter: 'Click for the red probe, then for the black probe. Hold a button to test it pressed.' };
function setTool(t) { tool = t; first = null; if (t !== 'hand') sel = null; for (const b of $('tools').children) b.setAttribute('aria-pressed', b.dataset.tool === t); $('board').setAttribute('class', t === 'meter' ? 'meter' : t === 'hand' ? '' : 'place'); if (sol) readouts(); }
const spec = () => { const t = TOOLS.find(t => t[0] === tool); return t && t[3]; };
const nm = h => /^[TB][+-]/.test(h) ? place(strip(h)) + ', column ' + h.slice(2) : h[0] === 'G' ? 'GND' : PINS[h] ? pinName(h) : h;
function describe(p) {
  return p.t === 'wire' ? `Wire from ${nm(p.a)} to ${nm(p.b)}` : p.t === 'res' ? `Resistor banded ${BNAME[p.v]}: ${nm(p.a)} to ${nm(p.b)}` : p.t === 'led' ? `${p.color[0].toUpperCase() + p.color.slice(1)} LED: long leg in ${nm(p.a)}, short leg in ${nm(p.b)}`
    : p.t === 'btn' ? `Push button across the gap: ${legs(p).join(', ')}` : p.t === 'pot' ? `Knob: legs in ${legs(p).join(', ')}` : `${p.t === 'ldr' ? 'Light sensor' : 'Buzzer'}: ${nm(p.a)} to ${nm(p.b)}`;
}
function selBar(msg) {
  const p = st.parts.find(p => p.id === sel);
  if (p && !msg) { $('sel').innerHTML = `<span>${esc(describe(p))}</span><button id="rm">Remove</button>${/led|res|wire|buz|ldr/.test(p.t) ? '<button id="fl">Turn round</button>' : ''}`; $('rm').onclick = removeSel; if ($('fl')) $('fl').onclick = () => { const k = st.parts.indexOf(p); edit(ps => ps.map((q, i) => i === k ? { ...q, a: q.b, b: q.a } : q)); }; }
  else $('sel').textContent = msg || (first ? 'First end in ' + nm(first) + '. Now the other end.' : HELP[(spec() || {}).t || tool]);
}
const H = () => hist[mis.id] || (hist[mis.id] = { back: [], fwd: [] });
function edit(fn) { if (run) stop(); H().back.push(st.parts); H().fwd = []; st.parts = fn(st.parts); changed(); }
function step(d) { const h = H(), from = d < 0 ? h.back : h.fwd, to = d < 0 ? h.fwd : h.back; if (!from.length) return; if (run) stop(); to.push(st.parts); st.parts = from.pop(); sel = null; changed(); }
$('undo').onclick = () => step(-1); $('redo').onclick = () => step(1);
$('reset').onclick = () => { edit(() => hunting() ? st.fault.parts.map(p => ({ ...p })) : fresh(mis).parts); ghost = []; draw(); };
$('flow').onclick = () => { showFlow = !showFlow; $('flow').setAttribute('aria-pressed', showFlow); $('flow').textContent = showFlow ? 'Hide current' : 'Show current'; draw(); };
$('sound').onclick = () => { sound = !sound; $('sound').setAttribute('aria-pressed', sound); $('sound').textContent = sound ? 'Sound on' : 'Sound off'; audio(outs.buz ? outs.freq : 0); loud(); };
function removeSel() { const id = sel; sel = null; edit(ps => ps.filter(p => p.id !== id)); }
function blocked(p) {
  for (const h of legs(p)) if (!h || !EVERY.some(e => e[0] === h)) return 'That part runs off the edge of the board. Move it left.';
  if (new Set(legs(p)).size < legs(p).length) return 'Both ends are in the same hole.';
  const taken = new Set(st.parts.flatMap(legs)), t = legs(p).find(h => taken.has(h)); if (!t) return '';
  return 'There is already something in ' + nm(t) + '. ' + (PINS[t] ? 'Take it out first.' : 'Use another hole in the same strip: it is the same connection.');
}
function add(p) { const why = blocked(p); if (why) { first = null; draw(); selBar(why); return; } p.id = uid(); first = null; ghost = ghost.filter(g => legs(g).join() !== legs(p).join()); edit(ps => [...ps, p]); }
function hole(h) {
  if (tool === 'meter') { const k = !probes[0] || probes[1] ? 0 : 1; if (!k) probes = [h, null]; else probes[1] = h; draw(); readouts(); selBar(k ? 'Red on ' + nm(probes[0]) + ', black on ' + nm(h) + '.' : 'Red on ' + nm(h) + '. Now place black.'); return; }
  const s = spec(); if (!s) return;
  if (s.t === 'btn' || s.t === 'pot') { const m = /^[a-j](\d+)$/.exec(h); if (!m) return selBar('That part sits in the middle of the breadboard. Click a column there.'); return add({ ...s, a: (s.t === 'pot' && h[0] >= 'f' && h[0] <= 'j' ? 'f' : 'e') + m[1] }); }
  if (!first) { if (s.t !== 'wire' && PINS[h]) return selBar(isMod(h) ? 'Use a wire to reach this module’s pins.' : 'Use a wire to reach the Arduino’s pins.'); first = h; draw(); selBar(); }
  else if (first !== h) add({ ...s, a: first, b: h }); else { first = null; draw(); selBar(); }
}
function near(e) { const b = $('board').getBoundingClientRect(), k = 1080 / b.width, x = (e.clientX - b.left) * k, y = (e.clientY - b.top) * k; let best = null, d = 16; for (const [h, hx, hy] of EVERY) { const q = Math.hypot(hx - x, hy - y); if (q < d) { d = q; best = h; } } return best; }
let downAt = null, held = null;
$('board').addEventListener('pointerdown', e => {
  if (e.button) return;
  if (tool === 'hand') {
    const g = e.target.closest('[data-id]'), h = !g && near(e), p = g ? st.parts.find(p => p.id === g.dataset.id) : h && st.parts.find(p => p.t !== 'btn' && legs(p).includes(h));   // a hole counts as the part plugged into it
    if (!run) { sel = p ? p.id : null; ghost = []; selBar(); draw(); }
    if (p && p.t === 'btn') { e.preventDefault(); held = p.id; push(p.id, true); $('board').focus({ preventScroll: true }); }
    return;
  }
  downAt = near(e);
  if (!downAt && tool === 'meter') { const g = e.target.closest('[data-id]'), p = g && st.parts.find(p => p.id === g.dataset.id); if (p && p.t === 'btn') { e.preventDefault(); held = p.id; push(p.id, true); return; } }
  if (e.pointerType === 'mouse' && downAt) hole(downAt);
});
$('board').addEventListener('touchstart', e => { if (e.target.closest && (tool === 'hand' || tool === 'meter')) { const g = e.target.closest('[data-id]'), p = g && st.parts.find(p => p.id === g.dataset.id); if (p && p.t === 'btn') e.preventDefault(); } }, { passive: false });
addEventListener('pointerup', e => {
  if (held) { const h = held; held = null; push(h, false); return; }
  if (!downAt) return; const from = downAt, to = near(e); downAt = null;
  if (e.pointerType !== 'mouse') { if (to) hole(to); } else if (to && to !== from && first === from) hole(to);
});
addEventListener('pointercancel', () => { downAt = null; if (held) { const h = held; held = null; push(h, false); } });
$('board').addEventListener('pointermove', e => { if (e.pointerType === 'mouse') glow(e.target.closest('#rst') ? 'reset' : near(e)); });
$('board').addEventListener('pointerleave', () => glow(null));
let glowAt; const POINT = 'Point at a hole to see what it connects to.';
function glow(h) {   // outline the joined holes and name them in the line above the board, so nothing is covered
  if (h === glowAt) return; glowAt = h; if (!h) { $('hl').innerHTML = ''; $('where').textContent = POINT; return; }
  if (h === 'reset') { $('hl').innerHTML = ''; $('where').innerHTML = '<b>Reset button</b> Starts the sketch again from the beginning.'; return; }
  const s = strip(h), mates = EVERY.filter(e => strip(e[0]) === s), xs = mates.map(m => m[1]), ys = mates.map(m => m[2]), [x, y] = pos(h);
  const ring = (x, y, w, t) => `<rect x="${x}" y="${y}" width="${w}" height="${t}" rx="6" fill="#ff9ecb" fill-opacity=".22" stroke="#e0007a" stroke-width="2"/>`;
  $('hl').innerHTML = (s === 'GND' ? mates.map(m => ring(m[1] - 9, m[2] - 8, 18, 16)).join('') : ring(Math.min(...xs) - 9, Math.min(...ys) - 9, Math.max(...xs) - Math.min(...xs) + 18, Math.max(...ys) - Math.min(...ys) + 18)) + `<rect x="${x - 6}" y="${y - 6}" width="12" height="12" rx="2" fill="none" stroke="#e0007a" stroke-width="2.5"/>`;
  const m = /^([a-j])(\d+)$/.exec(h), cap = t => t[0].toUpperCase() + t.slice(1);
  $('where').innerHTML = m ? `<b>${h}</b> Joined to every hole in column ${m[2]}, rows ${m[1] > 'e' ? 'f to j' : 'a to e'}.` : PINS[h] ? s === 'GND' ? '<b>GND</b> All three GND pins are joined.' : `<b>${esc(cap(isMod(h) ? pinName(h).replace('the ', '') : pinName(h)))}</b> ${isMod(h) ? '' : 'On the Arduino.'}` : `<b>${esc(cap(place(s).replace('the ', '')))}, column ${h.slice(2)}</b> The whole rail is joined.`;
}
function parseHole(v) {
  v = v.trim().replace(/−/g, '-').replace(/^pin\s*/i, ''); let m;
  if (/^gnd$/i.test(v)) { const t = new Set(st.parts.flatMap(legs)); return ['GND3', 'GND1', 'GND2'].find(g => !t.has(g)) || 'GND1'; }
  if (/^\d+$/.test(v)) v = 'D' + +v; if (/^3\.3v$/i.test(v)) v = '3V3';
  if ((m = /^([a-j])(\d+)$/i.exec(v)) && EVERY.some(e => e[0] === m[1].toLowerCase() + m[2]) && !(m[1] === 'A' && +m[2] < 6 || m[1] === 'D' && +m[2] < 14)) return m[1].toLowerCase() + m[2];
  v = v.toUpperCase(); if (mis.rgb && /^(VCC|DIN)$/.test(v)) v = 'R-' + v; if (mis.bot && /^(12V|EN[AB]|IN[1-4]|OUT[1-4])$/.test(v)) v = 'DR-' + v; if (mis.screen && /^(VCC|DIN|CS|CLK)$/.test(v)) v = 'S-' + v; return EVERY.some(e => e[0] === v) ? v : null;
}
$('typed').onsubmit = e => {
  e.preventDefault(); const s = spec() || (tool === 'meter' ? { t: 'meter' } : null); if (!s) return selBar('Choose a part from the tray first.');
  const a = parseHole($('tFrom').value), two = s.t !== 'btn' && s.t !== 'pot', b = two && parseHole($('tTo').value);
  if (!a || two && !b) return selBar('“' + (a ? $('tTo') : $('tFrom')).value + '” is not a hole on this board.');
  first = null; if (s.t === 'meter') probes = [null, null]; hole(a); if (two && (first || s.t === 'meter')) hole(b); $('tFrom').value = $('tTo').value = ''; $('tFrom').focus();
};

// ---------- panels ----------
function changed(store = true, focus = true) {
  if (mis.free) freeSync();
  results = mis.checks.map(c => c.run(st.parts));
  if (mis.bot) { floor.wire = Eng.carWire(st.parts); drawFloor(); }
  if (mis.isCase && !st.done && results.every(r => r.ok)) st.done = true;
  if (hunting() && results.every(r => r.ok)) { st.fault.fixed = true; if (!st.fault.shown) st.found = (st.found || 0) + 1; if (mis.free) { freeKey = ''; freeSync(); } }
  if (store) save(); if (!run) idle(); resolve(); side(); list(); selBar(); nav(); doneBox(); faultBox(); if (!run) idleStatus();
  $('undo').disabled = !H().back.length; $('redo').disabled = !H().fwd.length;
}
const same = (p, q) => p.t === q.t && (p.v || 0) === (q.v || 0) && strip(p.a) === strip(q.a) && (!p.b || strip(p.b) === strip(q.b));
const stepDone = s => s.parts.every(q => st.parts.some(p => same(p, q) || (q.b && p.b && p.t !== 'led' && same({ ...p, a: p.b, b: p.a }, q)))) || (s.c != null && [].concat(s.c).every(i => results[i] && results[i].ok));
function side() {
  $('mNeeds').innerHTML = mis.needs ? 'Ideas in this build: ' + mis.needs.map(id => `<a href="#${id}">${esc(L.find(l => l.id === id).name)}</a>`).join(', ') : ''; $('mNeeds').hidden = !mis.needs;
  $('mKit').textContent = mis.kit || ''; $('mKit').hidden = !mis.kit;
  $('mName').textContent = mis.name; $('mBrief').textContent = mis.brief; $('mWarn').hidden = !mis.warn; $('mWarn').textContent = mis.warn || '';
  if (hunting()) $('mSteps').innerHTML = ''; else if (mis.steps) {
    const d = mis.steps.map(stepDone), next = d.indexOf(false);
    $('mSteps').innerHTML = '<ol>' + mis.steps.map((s, i) => `<li class="${d[i] ? 'done' : ''}">${d[i] ? TICK : OPEN}<span>${esc(s.text)}</span>${i === next ? `<p class="why">${esc(s.why)}</p>` : `<details><summary>Why?</summary>${esc(s.why)}</details>`}${i === next ? '<div class="acts"><button id="show">Show me where</button><button id="doit">Place it for me</button></div>' : ''}</li>`).join('') + '</ol>';
    if (next >= 0) { const s = mis.steps[next]; $('show').onclick = () => { ghost = s.parts.filter(q => !st.parts.some(p => same(p, q))); draw(); selBar('The pink rings mark the holes.'); }; $('doit').onclick = () => { ghost = []; const need = new Set(s.parts.flatMap(legs)); edit(ps => [...ps.filter(p => !legs(p).some(h => need.has(h))), ...s.parts.map(p => ({ ...p, id: uid() }))]); }; }
  } else $('mSteps').innerHTML = '';
  if (hunting()) { const bad = mis.checks.filter((c, i) => c.need && !results[i].ok), good = mis.checks.filter((c, i) => c.need && results[i].ok); $('mChecks').innerHTML = [...bad.map(c => `<li>${OPEN}<span>${esc(c.need)}: not working</span></li>`), ...good.map(c => `<li>${TICK}<span>${esc(c.need)}</span></li>`)].join('') || `<li>${OPEN}<span>Something on this board has stopped working.</span></li>`; return; }
  $('mChecks').innerHTML = mis.checks.map((c, i) => `<li>${results[i].ok ? TICK : OPEN}<span>${esc(results[i].ok ? results[i].msg : mis.isCase ? c.need + ': not working' : results[i].msg)}</span></li>`).join('');
}
function doneBox() {
  if (mis.free || hunting()) { $('mDone').innerHTML = ''; return; }
  const ok = results.every(r => r.ok), tr = TRACKS.find(t => t[0] === mis.track)[2], nx = tr[tr.indexOf(mis) + 1];
  const link = nx ? ` <a href="#${nx.id}">Next: ${esc(nx.name)}</a>` : '';
  $('mDone').innerHTML = mis.isCase ? (ok ? `<p>Fixed. ${esc(mis.dx)}${link}</p>` : '') : st.done && ok ? `<p>Built and running.${link}</p>` : '';
}
const doneOf = x => x.demo ? !!les().done[x.id] : !!(S.m[x.id] && S.m[x.id].done);
let navKey = '', navAt = '';
const WELCOME = { id: 'home' };
function home() {
  const cur = [...L, ...all].find(x => x.id === S.cur);
  Home.show($('home'), TRACKS.map(([id, name, xs]) => ({ id, name, done: xs.filter(doneOf).length, total: xs.length, to: (xs.find(x => !doneOf(x)) || xs[0]).id })), cur ? { to: cur.id, text: 'Continue: ' + cur.name } : { to: L[0].id, text: 'Start with lesson 1' });
}
function nav() {   // the contents list: one group per track, one line per lesson or build
  if (view === WELCOME) return home(); const here = view || mis, k = here.id + TRACKS.map(t => t[2].map(x => +doneOf(x)).join('')).join(); if (k === navKey) return; navKey = k;
  const el = $('nav'), moved = navAt !== here.id, was = [...el.querySelectorAll('details')].map(d => d.open), focus = el.contains(document.activeElement); navAt = here.id;
  el.innerHTML = `<a class="solo" href="#free-build" ${here.free ? 'aria-current="page"' : ''}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v14M3 10h14" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>Free build</a>` + TRACKS.map(([id, name, xs], i) => `<details name="contents" data-track="${id}" ${(moved ? xs.includes(here) : was[i]) ? 'open' : ''}><summary>${name}<small>${xs.filter(doneOf).length} of ${xs.length}</small></summary><ul>${xs.map(m => `<li><a href="#${m.id}" ${m === here ? 'aria-current="page"' : ''}>${doneOf(m) ? TICK.replace('var(--k,#ffc61a)', m === here ? 'var(--ink)' : 'var(--bg)') : OPEN}<span>${esc(m.name)}</span></a></li>`).join('')}</ul></details>`).join('');
  const a = el.querySelector('[aria-current]'), box = $('side'); if (!moved || !a) return;
  if (focus) a.focus({ preventScroll: true }); const r = a.getBoundingClientRect(), b = box.getBoundingClientRect(); if (r.bottom > b.bottom - 16) box.scrollTop += r.bottom - b.bottom + 60; else if (r.top < b.top) box.scrollTop += r.top - b.top - 60;
}
const menu = on => { $('side').classList.toggle('open', on); $('menu').setAttribute('aria-expanded', on); $('menu').lastElementChild.textContent = on ? 'Close the list' : 'All lessons and builds'; };
$('menu').onclick = () => menu(!$('side').classList.contains('open'));
const FOLD = 'brain-bench-list';   // on wide screens the list can fold down to a slim strip
const fold = shut => { $('app').classList.toggle('slim', shut); $('fold').setAttribute('aria-expanded', !shut); $('fold').setAttribute('aria-label', shut ? 'Show the list' : 'Hide the list'); $('fold').title = shut ? 'Show the list of lessons and builds' : ''; };
$('fold').onclick = () => { const shut = !$('app').classList.contains('slim'); fold(shut); try { localStorage.setItem(FOLD, shut ? 'hidden' : 'shown'); } catch (e) {} };
try { fold(localStorage.getItem(FOLD) === 'hidden'); } catch (e) { fold(false); }
$('nav').onclick = e => { if (e.target.closest('a')) menu(false); };
// ---------- lessons ----------
function lesson(l) {
  $('lT').textContent = l.title; $('lP').innerHTML = l.text.map(t => `<p>${esc(t)}</p>`).join(''); $('lW').textContent = l.why;
  const u = all.find(m => m.id === l.use), nx = L[L.indexOf(l) + 1];
  $('lNext').innerHTML = `Put it to use: <a href="#${u.id}">${esc(u.name)}</a>.` + (nx ? ` Next lesson: <a href="#${nx.id}">${esc(nx.name)}</a>.` : '');
  const right = new Set(); $('quiz').innerHTML = l.quiz.map(([q, o], i) => `<fieldset><legend>${esc(q)}</legend>${o.map((t, k) => `<button data-q="${i}" data-k="${k}"><span>${esc(t)}</span></button>`).join('')}<p id="qa${i}" aria-live="polite"></p></fieldset>`).join('');
  $('quiz').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const i = +b.dataset.q, [, , a, why] = l.quiz[i]; if (right.has(i)) return;
    if (+b.dataset.k === a) { right.add(i); b.classList.add('right'); b.insertAdjacentHTML('afterbegin', TICK); $('qa' + i).textContent = why; if (right.size === l.quiz.length && !les().done[l.id]) { les().done[l.id] = true; save('lessons'); nav(); } }
    else { b.classList.add('wrong'); $('qa' + i).textContent = 'Not that one. Have another go.'; }
  };
  const d = $('demo'); d.oninput = d.onclick = null; leave = l.demo(d) || null;
}
function list() {
  if (mis.isCase) return; const o = { res: 0, led: 1, btn: 2, pot: 3, ldr: 3, buz: 4, wire: 5 }, ps = st.parts.map((p, i) => [p, i]).sort((a, b) => o[a[0].t] - o[b[0].t]);
  $('listNote').hidden = results.every(r => r.ok);
  $('list').innerHTML = ps.map(([p, i]) => { const k = p.t + legs(p).join(); return `<li><label><input type="checkbox" id="t-${esc(k)}" data-k="${esc(k)}" ${st.ticks[k] ? 'checked' : ''}><i style="background:${p.t === 'wire' ? wireColor(p, i) : p.t === 'led' ? LEDC[p.color] : p.t === 'res' || p.t === 'ldr' ? '#e2c08d' : '#2b3033'}"></i><span>${esc(describe(p))}</span></label></li>`; }).join('') || '<li>The board is empty. Build the circuit above first.</li>';
}
$('list').onchange = e => { st.ticks[e.target.dataset.k] = e.target.checked; save(); };
function code() {
  const h = esc(mis.code).replace(/(\/\/.*)$/gm, '<span class="c">$1</span>').replace(/\{\{(\w+)\}\}/g, (_, k) => { if (!mis.params[k]) return mis.paint ? Col.tidy(st.params[k]) : '0b' + Scr.bits(st.params[k]); const [, lo, hi] = mis.params[k]; return `<input type="number" id="v-${k}" min="${lo}" max="${hi}" value="${+st.params[k]}" aria-label="${k}, ${lo} to ${hi}" title="${lo} to ${hi}">`; });
  $('src').innerHTML = h.replace(/\n$/, '').split('\n').map(l => `<span class="l">${l || ' '}</span>`).join('');
  for (const k in mis.params) if ($('v-' + k)) $('v-' + k).onchange = e => { const [d, lo, hi] = mis.params[k], v = Math.round(+e.target.value); st.params[k] = e.target.value === '' || isNaN(v) ? d : Math.min(hi, Math.max(lo, v)); e.target.value = st.params[k]; save(); if (run) { stop(); $('status').textContent = 'Sketch changed. Run it again.'; } };
}
$('copy').onclick = async e => { const t = fill(mis, st.params), b = e.target; try { await navigator.clipboard.writeText(t); b.textContent = 'Copied'; } catch (x) { const r = document.createRange(); r.selectNodeContents($('src')); getSelection().removeAllRanges(); getSelection().addRange(r); b.textContent = 'Press Ctrl or Cmd + C'; } setTimeout(() => b.textContent = 'Copy sketch', 2200); };
const parse = t => t.split('\n').map(l => /(?:^|\s|>)([a-z_]+),\s*(-?\d+(?:\.\d+)?)\s*$/.exec(l.trim())).filter(Boolean).map(m => [m[1], +m[2]]);
$('paste').oninput = () => { st.desk = $('paste').value.slice(0, 20000); save(); charts(); };
const stats = v => { const n = v.length, s = [...v].sort((a, b) => a - b), mean = v.reduce((a, b) => a + b, 0) / n; return { n, med: n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2, sd: n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : null, lo: s[0], hi: s[n - 1] }; };
function charts() {
  const m = mis.metric, el = $('results'); $('outp').hidden = mis.isCase || mis.id === 'stimulus-light';
  if (!m || mis.isCase) { el.innerHTML = mis.serialNote ? `<h2>Reading it</h2>${mis.plot ? `<h3>${mis.plot}, last 100</h3><svg id="plot" role="img" aria-label="${mis.plot} over time"></svg>` : ''}<p>${esc(mis.serialNote)}</p>` : ''; if (mis.plot) live(null); return; }
  if (m.lanes) return byKind(m, el); const src = [['On screen', st.sim, 'var(--s1)'], ['On your desk', parse(st.desk || ''), 'var(--s2)']], vals = src.map(s => s[1].filter(x => x[0] === m.key).map(x => x[1]).slice(-120));
  $('pasteMsg').textContent = st.desk ? vals[1].length ? vals[1].length + ' readings found.' : 'No lines like “' + m.key + ',123” found yet.' : '';
  if (!vals[0].length && !vals[1].length) { el.innerHTML = '<h3>Results</h3><p>Run the sketch and your trials will plot here.</p>'; return; }
  const f = x => x == null ? '' : m.unit === 'lights' ? String(Math.round(x * 10) / 10) : m.unit === 'Hz' || m.unit === 's' ? x.toFixed(1) : Math.round(x).toString();
  const top = Math.max(...vals.flat(), m.unit === 'lights' ? 4 : 1), st1 = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find(q => top / q <= 5) || 10000, max = Math.ceil(top * 1.02 / st1) * st1, pc = v => Math.max(0, v / max * 100);
  const T = vals.map(v => v.length ? stats(v) : null), cnt = (s, k) => s[1].filter(x => x[0] === k).reduce((a, x) => a + (m.count ? 1 : 0), 0);
  let h = `<div class="row head"><h3>${esc(m.label)}, ${m.unit}</h3><button id="clr">Clear on-screen results</button></div><div class="plot">` + src.map((s, i) => `<div class="lane"><span>${s[0]}</span>${T[i] ? `<div class="med" style="left:${pc(T[i].med)}%"></div>` : ''}${vals[i].map((v, k) => `<div class="dot" data-t="${s[0]}, ${k + 1} of ${vals[i].length}: ${f(v)} ${m.unit}" style="left:${pc(v)}%;--c:${s[2]}"></div>`).join('')}</div>`).join('') + `<div class="axis">${Array.from({ length: Math.round(max / st1) + 1 }, (_, i) => `<span style="left:${i * st1 / max * 100}%">${i * st1}</span>`).join('')}</div></div><p class="small">Each dot is one reading. The upright bar is the median.</p>`;
  const rows = [['Readings', t => t.n], ['Median', t => f(t.med)], ['SD', t => t.sd == null ? '' : m.unit === 'ms' ? Math.round(t.sd) : t.sd.toFixed(1)], ['Fastest to slowest', t => f(t.lo) + ' to ' + f(t.hi)]]; if (m.unit !== 'ms') rows[3][0] = 'Range'; else if (m.key === 'tap_ms') rows[3][0] = 'Shortest to longest';
  h += '<table><thead><tr><th>Summary</th>' + src.map(s => `<th>${s[0]}</th>`).join('') + '</tr></thead><tbody>' + rows.map(([n, g]) => `<tr><th>${n}</th>${T.map(t => `<td>${t ? g(t) : ''}</td>`).join('')}</tr>`).join('')
    + Object.entries(m.count || {}).map(([k, n]) => `<tr><th>${n}</th>${src.map(s => `<td>${s[1].length ? cnt(s, k) : ''}</td>`).join('')}</tr>`).join('')
    + Object.entries(m.last || {}).map(([k, n]) => `<tr><th>${n}</th>${src.map(s => { const x = s[1].filter(x => x[0] === k).pop(); return `<td>${x ? x[1] : ''}</td>`; }).join('')}</tr>`).join('') + '</tbody></table>';
  el.innerHTML = h; $('clr').onclick = () => { st.sim = []; save(); charts(); };
}
function byKind(m, el) {   // a task that compares kinds of trial: one lane each, for the screen and for your desk
  const N = m.lanes, desk = parse(st.desk || ''), src = [['On screen', st.sim, 'var(--s1)'], ['On your desk', desk, 'var(--s2)']].map(([n, xs, c]) => ({ n, xs, c, v: N.map(([k]) => xs.filter(x => x[0] === k).map(x => x[1]).slice(-120)) })), has = src.filter(s => s.v.some(v => v.length));
  $('pasteMsg').textContent = st.desk ? src[1].v.flat().length ? src[1].v.flat().length + ' readings found.' : 'No lines like “' + m.key + ',123” found yet.' : '';
  if (!has.length) { el.innerHTML = '<h3>Results</h3><p>Run the sketch and your answers will plot here, one row for each kind of trial.</p>'; return; }
  const top = Math.max(...has.flatMap(s => s.v.flat())), gap = [50, 100, 200, 500, 1000, 2000].find(q => top / q <= 5) || 2000, max = Math.ceil(top * 1.02 / gap) * gap, pc = v => Math.max(0, v / max * 100);
  el.innerHTML = `<div class="row head"><h3>${esc(m.label)}, ${m.unit}</h3><button id="clr">Clear on-screen results</button></div>` + has.map(s => {
    const T = s.v.map(v => v.length ? stats(v) : null), cells = g => T.map(t => `<td>${t ? g(t) : ''}</td>`).join(''), say = Object.entries(m.count).map(([k, n]) => `${n}: ${s.xs.filter(x => x[0] === k).length}`), end = Object.entries(m.last).flatMap(([k, n]) => { const x = s.xs.filter(x => x[0] === k).pop(); return x ? [`${n}: ${x[1]} ${m.unit}`] : []; });
    return `${has.length > 1 ? `<h4>${s.n}</h4>` : ''}<div class="plot">` + N.map(([, name], i) => `<div class="lane"><span>${esc(name)}</span>${T[i] ? `<div class="med" style="left:${pc(T[i].med)}%"></div>` : ''}${s.v[i].map((v, k) => `<div class="dot" data-t="${esc(name)}, ${k + 1} of ${s.v[i].length}: ${Math.round(v)} ${m.unit}" style="left:${pc(v)}%;--c:${s.c}"></div>`).join('')}</div>`).join('')
      + `<div class="axis">${Array.from({ length: Math.round(max / gap) + 1 }, (_, i) => `<span style="left:${i * gap / max * 100}%">${i * gap}</span>`).join('')}</div></div><table><thead><tr><th>${s.n}</th>${N.map(l => `<th>${esc(l[1])}</th>`).join('')}</tr></thead><tbody><tr><th>Readings</th>${cells(t => t.n)}</tr><tr><th>Median</th>${cells(t => Math.round(t.med))}</tr><tr><th>SD</th>${cells(t => t.sd == null ? '' : Math.round(t.sd))}</tr></tbody></table><p class="tot">${[...say, ...end].map(esc).join('. ')}.</p>`;
  }).join('') + '<p class="small">Each dot is one correct answer. The upright bar is the median.</p>';
  $('clr').onclick = () => { st.sim = []; save(); charts(); };
}
$('results').onpointerover = e => { const t = e.target.dataset && e.target.dataset.t; if (!t) return void ($('tip').hidden = true); const b = e.target.getBoundingClientRect(), q = $('tip'); q.textContent = t; q.hidden = false; q.style.left = Math.max(8, Math.min(innerWidth - q.offsetWidth - 8, b.left - q.offsetWidth / 2 + 13)) + 'px'; q.style.top = b.top - 32 + 'px'; };
$('results').onpointerleave = () => $('tip').hidden = true;
let trail = [];
function live(v) {   // the last 100 sensor readings as a line
  const el = $('plot'); if (!el) return; if (v !== null) { trail.push(v); if (trail.length > 100) trail.shift(); }
  const W = el.clientWidth || 500, y = n => 10 + (1 - n / 1023) * 155, x = i => 44 + i / 99 * (W - 54);
  el.innerHTML = [0, 512, 1023].map(n => `<path d="M44 ${y(n)}H${W - 10}" stroke="var(--line)"/><text x="36" y="${y(n) + 5}" text-anchor="end" font-size="13" fill="var(--ink)">${n}</text>`).join('') + (trail.length > 1 ? `<polyline fill="none" stroke="var(--s1)" stroke-width="2.5" stroke-linejoin="round" points="${trail.map((n, i) => x(i).toFixed(1) + ',' + y(n).toFixed(1)).join(' ')}"/>` : `<text x="${W / 2}" y="${y(512) - 10}" text-anchor="middle" font-size="15" fill="var(--ink)">Run the sketch to draw the graph</text>`);
}
function explain() {
  if (mis.isCase) return; const lines = mis.code.split('\n'), X = mis.explain.map(([a, b]) => { const i = lines.findIndex(l => l.includes(a)); return [i, lines.findIndex((l, k) => k >= i && l.includes(b))]; });
  $('explain').innerHTML = mis.explain.map((e, i) => `<button data-i="${i}" aria-pressed="false">${esc(e[2])}</button>`).join('');
  $('explain').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const on = b.getAttribute('aria-pressed') !== 'true', [i, j] = X[b.dataset.i], ls = [...$('src').children];
    for (const c of $('explain').children) c.setAttribute('aria-pressed', on && c === b); ls.forEach((l, k) => l.classList.toggle('hi', on && k >= i && k <= j));
    if (on) { const s = $('src'); s.scrollTop = ls[i].offsetTop - s.offsetTop - 40; if (innerWidth <= 760) s.scrollIntoView({ block: 'nearest' }); }
  };
}
let picN = 0;
function sketchpad() {
  $('draw').hidden = !mis.pics; if (!mis.pics) return;
  const key = r => 'P' + picN + '_' + r, rows = [0, 1, 2, 3, 4, 5, 6, 7].map(r => st.params[key(r)]);
  const store = () => { rows.forEach((b, r) => st.params[key(r)] = b); save(); code(); for (const c of $('explain').children) c.setAttribute('aria-pressed', false); if (run) { stop(); $('status').textContent = 'Picture changed. Run the sketch again to see it.'; } };
  $('picTabs').innerHTML = mis.pics.map((n, i) => `<button data-p="${i}" aria-pressed="${i === picN}">${esc(n)}</button>`).join('');
  $('picTabs').onclick = e => { if (e.target.dataset.p) { picN = +e.target.dataset.p; sketchpad(); } };
  const all8 = f => { rows.forEach((b, r) => rows[r] = f(b, r)); store(); sketchpad(); };
  $('picInv').onclick = () => all8(b => 255 - b); $('picClr').onclick = () => all8(() => 0); $('picBack').onclick = () => all8((b, r) => mis.extra[key(r)]);
  Scr.pad($('padBox'), rows, store);
}
function painter() {
  $('paint').hidden = !mis.paint; if (!mis.paint) return; const rows = Col.HEART.map((_, r) => Col.tidy(st.params['C' + r]));
  const store = () => { rows.forEach((s, r) => st.params['C' + r] = s); save(); code(); for (const c of $('explain').children) c.setAttribute('aria-pressed', false); if (run) { stop(); $('status').textContent = 'Picture changed. Run the sketch again to see it.'; } };
  const set = f => { rows.forEach((_, r) => rows[r] = f(r)); store(); painter(); };
  $('inkClr').onclick = () => set(() => '........'); $('inkBack').onclick = () => set(r => mis.extra['C' + r]);
  Col.palette($('inks')); Col.pad($('inkBox'), rows, store);
}
// ---------- several sketches for one build, as on a real bench: test the parts first, then run the whole thing ----------
const skOf = () => mis.sketches ? mis.sketches[st.sk] ? st.sk : mis.sk0 : 0;
function sketches() {
  $('which').hidden = !mis.sketches; if (!mis.sketches) return; Bot.use(mis, skOf()); floor.stand = !!mis.sketches[skOf()].stand;
  $('sks').innerHTML = mis.sketches.map((s, i) => `<button data-sk="${i}" aria-pressed="${i === skOf()}">${esc(s.name)}</button>`).join('');
}
function load(i) { if (run) stop(); st.sk = i; save(); sketches(); code(); explain(); charts(); idleStatus(); $('serial').textContent = 'Output appears here when the sketch runs.'; if (mis.bot) { car = Bot.newCar(); floor.drift = null; drawFloor(); } }
$('sks').onclick = e => { const b = e.target.closest('button'); if (!b) return; load(+b.dataset.sk); $('sks').children[skOf()].focus({ preventScroll: true }); };

// ---------- the workshop: how the real thing gets made ----------
function shop() {
  $('shop').hidden = !mis.shop; if (!mis.shop) return; const T = st.shop || {}, was = [...$('stages').children].findIndex(d => d.open), S = mis.shop.stages, key = (i, k) => i + '-' + k;
  const full = S.map(([, xs], i) => xs.every(x => T[key(i, x[0])])), at = shop.id === mis.id && was >= 0 ? was : Math.max(0, full.indexOf(false)); shop.id = mis.id;
  $('shopP').textContent = mis.shop.intro;
  $('stages').innerHTML = S.map(([n, xs], i) => `<details name="stage" ${i === at ? 'open' : ''}><summary><b>${i + 1}</b><span>${esc(n)}</span><small>${full[i] ? 'Done' : xs.filter(x => T[key(i, x[0])]).length + ' of ' + xs.length}</small></summary><ul>${xs.map(([k, t, why, sk]) => `<li><label><input type="checkbox" id="s-${i}-${k}" data-k="${i}-${k}" ${T[key(i, k)] ? 'checked' : ''}><span>${esc(t)}</span></label>${why ? `<p>${esc(why)}</p>` : ''}${sk != null ? `<button data-sk="${sk}">Try it on screen</button>` : ''}</li>`).join('')}</ul></details>`).join('');
  $('shopPic').innerHTML = Bot.assembly(mis.shop.pic, k => S.some(([, xs], i) => xs.some(x => x[0] === k) && T[key(i, k)]));
}
$('stages').onchange = e => { const k = e.target.dataset.k; if (!k) return; st.shop = { ...st.shop, [k]: e.target.checked }; save(); shop(); $('s-' + k).focus({ preventScroll: true }); };
$('stages').onclick = e => { const b = e.target.closest('button'); if (!b) return; load(+b.dataset.sk); $('bench').scrollIntoView({ block: 'start' }); $('run').focus({ preventScroll: true }); };
// ---------- free build: your own boards, and rules that write the sketch ----------
let freeKey = '', codeKey = '', sure = 0;
function freeInit() {   // several boards share this build: the open one lives in st, the rest wait in st.boards
  if (!Array.isArray(st.boards) || !st.boards.length) { st.boards = [{ name: 'Board 1' }]; st.b = 0; } if (!st.boards[st.b]) st.b = 0; if (!Array.isArray(st.rules)) st.rules = [];
}
function freeMods() {   // the servos come out when asked for, and stay while any wire still touches them
  if (Free.need(st.parts)) st.servos = true; const has = !!st.servos, was = !!(mis.mods && mis.mods.length); mis.mods = has ? ['duo', 'pack'] : []; $('fbServo').textContent = has ? 'Put the servos away' : 'Bring out two servos';
  if (has !== was) dress(); drawDuo();
}
$('fbServo').onclick = () => { if (run) stop(); if (!st.servos) { st.servos = true; changed(); selBar('Each servo has three wires: S for the signal, + and −. The supply powers them.'); return; } st.servos = false; if (Free.need(st.parts)) edit(ps => ps.filter(p => !Free.need([p]))); else changed(); };
const boardName = () => st.boards[st.b].name;
function freeSync() {
  freeInit(); freeMods(); Free.sync(st.rules, st.parts, boardName()); const W = Free.wired(hunting() ? st.fault.whole : st.parts), key = JSON.stringify([hunting(), st.b, st.boards.map(b => b.name), st.rules, !st.parts.length, Object.entries(W).map(([p, q]) => p + q.map(Free.label))]);
  if (codeKey !== mis.code) { codeKey = mis.code; code(); explain(); }
  if (key === freeKey) return; freeKey = key; sure = 0;
  $('fbTabs').innerHTML = st.boards.map((b, i) => `<button data-b="${i}" aria-pressed="${i === st.b}">${esc(b.name)}</button>`).join('') + (st.boards.length < 20 ? '<button data-b="new">New board</button>' : '');
  if (document.activeElement !== $('fbName')) $('fbName').value = boardName(); $('fbDel').hidden = st.boards.length < 2; $('fbDel').textContent = 'Delete this board'; $('fbEx').hidden = !!(st.parts.length || st.rules.length);
  $('fbEx').lastElementChild.innerHTML = Free.EXAMPLES.map((x, i) => `<button data-x="${i}">${esc(x.name)}</button>`).join('');
  const pin = (p, ps) => `<option value="${p}">${p.replace(/^D/, 'Pin ')}${Free.PWM.includes(p) ? ' ~' : ''}${W[p] && W[p].length ? ', ' + esc(Free.label(W[p][0])) : ''}</option>`, had = document.activeElement && document.activeElement.id;
  $('rules').innerHTML = st.rules.map((raw, i) => {
    const x = Free.tidy(raw), sel = (k, name, os) => `<label for="q-${i}-${k}">${name}<select id="q-${i}-${k}" data-i="${i}" data-k="${k}">${os.replace(`value="${x[k]}"`, `value="${x[k]}" selected`)}</select></label>`, pick = L => L.map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
    const nbr = (k, [t, , lo, hi]) => `<label for="q-${i}-${k}">${t}<input type="number" inputmode="numeric" id="q-${i}-${k}" data-i="${i}" data-k="${k}" min="${lo}" max="${hi}" value="${x[k]}"></label>`;
    return `<li><div class="top"><b>Rule ${i + 1}</b><div>${i ? `<button data-up="${i}" aria-label="Move rule ${i + 1} up">Up</button>` : ''}<button data-rm="${i}" aria-label="Remove rule ${i + 1}">Remove</button></div></div>${sel('when', 'When', pick(Free.WHEN))}`
      + (Free.isBtn(x) ? sel('btn', 'Button on', Free.DIG.map(p => pin(p)).join('')) : '') + (Free.isAna(x) ? sel('ana', 'Reading from', Free.ANA.map(p => pin(p)).join('')) + nbr('limit', Free.LIMIT) : '')
      + sel('do', 'Do this', pick(Free.DO)) + sel('pin', 'On', Free.DIG.map(p => pin(p)).join('')) + (Free.isSrc(x) ? sel('src', 'Reading from', Free.ANA.map(p => pin(p)).join('')) : '') + (Free.VALUE[x.do] ? nbr('val', Free.VALUE[x.do]) : '') + '</li>';
  }).join('') || '<li class="none">No rules yet. A light wired between 5V and GND needs none. Anything on a numbered pin does.</li>';
  if (/^q-/.test(had) && $(had)) $(had).focus({ preventScroll: true });
}
function ruled(fn, msg = 'Rules changed. Run the sketch to try them.') { const was = run; if (run) stop(); st.rules = fn(st.rules.map(Free.tidy)); changed(); if (was) $('status').textContent = msg; }
$('rules').onchange = e => {
  const { i, k } = e.target.dataset; if (!k) return; const v = e.target.value;
  ruled(R => R.map((x, j) => { if (j !== +i) return Free.isNote(x) && k === 'pin' && Free.isNote(R[i]) ? { ...x, pin: v } : x; const y = { ...x, [k]: v }; if (k === 'do') { delete y.val; const n = R.find((q, m) => m !== j && Free.isNote(q)); if (Free.isNote(y) && n) y.pin = n.pin; if (Free.isServo(y) && !mis.servos.some(s => s.pin === y.pin)) y.pin = (mis.servos.find(s => s.pin) || y).pin; } return Free.tidy(y); }));   // the Uno plays one note at a time, so every note shares a pin
};
$('rules').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; if (b.dataset.rm) { const i = +b.dataset.rm; ruled(R => R.filter((_, j) => j !== i)); ($('rules').children[Math.min(i, st.rules.length - 1)] || $('ruleBox')).querySelector('[data-rm],#fbAdd').focus({ preventScroll: true }); }
  if (b.dataset.up) { const i = +b.dataset.up; ruled(R => { [R[i - 1], R[i]] = [R[i], R[i - 1]]; return R; }); $('rules').children[i - 1].querySelector('button').focus({ preventScroll: true }); }
};
$('fbAdd').onclick = () => { ruled(R => { const x = Free.suggest(st.parts, R), n = R.find(Free.isNote); if (n && Free.isNote(x)) x.pin = n.pin; return [...R, x]; }); $('q-' + (st.rules.length - 1) + '-when').focus({ preventScroll: true }); $('fbAdd').scrollIntoView({ block: 'nearest' }); };
function turnTo(i) {   // put the open board away and bring out another
  if (run) stop(); if (st.boards[st.b]) Object.assign(st.boards[st.b], { parts: st.parts, rules: st.rules, ticks: st.ticks, servos: st.servos, fault: st.fault }); const n = st.boards[i]; st.b = i; st.parts = n.parts || []; st.rules = n.rules || []; st.ticks = n.ticks || {}; st.servos = !!n.servos; st.fault = n.fault || null; n.fault = null; duo.a = [90, 90]; n.parts = n.rules = n.ticks = null;
  hist[mis.id] = null; sel = first = null; ghost = []; knobs = {}; probes = [null, null]; $('serial').textContent = 'Output appears here when the sketch runs.'; $('fbName').value = n.name; changed();
}
$('fbTabs').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; let i = b.dataset.b;
  if (i === 'new') { let k = st.boards.length + 1; while (st.boards.some(x => x.name === 'Board ' + k)) k++; st.boards.push({ name: 'Board ' + k }); i = st.boards.length - 1; } if (+i !== st.b) turnTo(+i); $('fbTabs').children[st.b].focus({ preventScroll: true });
};
$('fbName').onchange = e => { st.boards[st.b].name = e.target.value.trim() || 'Board ' + (st.b + 1); e.target.value = boardName(); changed(); };
$('fbDel').onclick = () => {
  if (!sure) { sure = 1; $('fbDel').textContent = `Delete “${boardName()}” for good?`; setTimeout(() => { sure = 0; $('fbDel').textContent = 'Delete this board'; }, 4000); return; }
  const i = st.b; st.boards.splice(i, 1); st.b = -1; turnTo(Math.min(i, st.boards.length - 1)); $('fbTabs').children[st.b].focus({ preventScroll: true });
};
$('fbEx').onclick = e => { const b = e.target.closest('button'); if (!b) return; const x = Free.EXAMPLES[b.dataset.x]; st.rules = x.rules.map(Free.tidy); if (/^Board \d+$/.test(boardName())) st.boards[st.b].name = $('fbName').value = x.name; edit(() => x.parts.map(p => ({ ...p, id: uid() }))); $('run').focus({ preventScroll: true }); };
// ---------- surprise faults: the page breaks one thing in a circuit that works, and you find it ----------
const hunting = () => !!(st && st.fault && !st.fault.fixed);
const testAll = ps => mis.free ? Free.checks(ps, st.rules.map(Free.tidy)) : mis.checks.map(c => c.run(ps));
const inWords = p => describe(p).replace(/^\w/, c => c.toLowerCase());
function tell(f) {   // what was wrong, in words
  const w = inWords(f.was); return f.kind === 'moved' ? `A wire was in the wrong place. It should be the ${w}, but it ran from ${nm(f.now.a)} to ${nm(f.now.b)}.` : f.kind === 'dead' ? `The ${w} was broken inside. Nothing showed on the outside, which is why the meter matters.`
    : f.kind === 'missing' ? `A wire had come out: the ${w}.` : f.kind === 'flipped' ? `The ${f.was.color} LED was in backwards. Its long leg belongs in ${nm(f.was.a)}.` : `The resistor from ${nm(f.was.a)} to ${nm(f.was.b)} was 10 kΩ instead of ${f.was.v === 220 ? '220 Ω' : '1 kΩ'}, so far too little current got through.`;
}
function faultBox() {
  const el = $('fx'), f = st.fault, total = Object.values(S.m).reduce((a, m) => a + (m.found || 0), 0), tally = total ? ` You have found ${total} so far.` : ''; $('desk').hidden = !!(view || mis.isCase || hunting()); $('flow').hidden = hunting();
  const key = JSON.stringify([mis.id, hunting(), f && f.fixed, f && f.clue, f && f.shown, total, results.every(r => r.ok), st.b]); if (key === faultBox.key) return; faultBox.key = key;
  if (mis.isCase || view || !hunting() && !results.every(r => r.ok)) { el.hidden = true; return; } el.hidden = false;
  if (hunting()) {
    const n = f.clue || 0, C = [Fault.CLUE[f.kind], `Look closely around ${nm(Fault.spot(f))}.`];
    el.innerHTML = `<h3>Find the fault</h3><p>One thing has gone wrong. Run the sketch and see what still works, because that tells you which parts to rule out. Then pick Meter from the tray: black probe on GND, red probe along the path.</p>${C.slice(0, n).map(c => `<p><b>${esc(c)}</b></p>`).join('')}<div class="row"><button id="fxClue">${n >= C.length ? 'Show me and put it right' : n ? 'Another clue' : 'Give me a clue'}</button></div>`;
    $('fxClue').onclick = () => { if (n < C.length) { f.clue = n + 1; save(); faultBox(); $('fxClue').focus({ preventScroll: true }); return; } f.shown = true; edit(() => f.whole.map(p => ({ ...p }))); hist[mis.id] = null; changed(); $('fxGo').focus({ preventScroll: true }); };
  } else {
    el.innerHTML = (f ? `<h3>${f.shown ? 'Here is what it was' : 'Fixed'}</h3><p>${esc(tell(f))}${f.shown ? '' : esc(tally)}</p>` : `<h3>It works. Want a challenge?</h3><p>The page can secretly break one thing, for you to find and mend.${esc(tally)}</p>`) + `<div class="row"><button id="fxGo" class="main">${f ? 'Break something else' : 'Surprise me'}</button></div>`;
    $('fxGo').onclick = () => {
      if (run) stop(); const whole = st.parts.map(p => ({ ...p })), g = Fault.make(whole, testAll, h => EVERY.some(e => e[0] === h), f && f.kind); if (!g) { el.querySelector('p').textContent = 'This circuit is too small to break in an interesting way. Add a part on a numbered pin first.'; return; }
      st.fault = { ...g, whole, clue: 0 }; st.parts = g.parts.map(p => ({ ...p })); hist[mis.id] = null; sel = first = null; ghost = []; probes = [null, null]; changed(); $('fx').scrollIntoView({ block: 'nearest' }); $('fxClue').focus({ preventScroll: true });
    };
  }
}
function clues() {
  if (!mis.isCase) return; const n = Math.min(st.clue || 0, mis.clues.length);
  $('clues').innerHTML = mis.clues.slice(0, n).map(c => `<p>${esc(c)}</p>`).join('') + (n < mis.clues.length ? `<button id="clue">${n ? 'Another clue' : 'Give me a clue'}</button>` : '');
  if ($('clue')) $('clue').onclick = () => { st.clue = n + 1; save(); clues(); };
}
function ohm() {
  if (mis.id !== 'stimulus-light') { $('ohm').innerHTML = ''; return; }
  const I = v => { const ps = mis.ref.map((p, i) => i ? { ...p, id: 'x' + i } : v ? { ...p, v, id: 'x0' } : { t: 'wire', a: p.a, b: p.b, id: 'x0' }); return solve(ps, { out: { D9: 1 } }).led.x1; };
  const r = [['No resistor', 0], ['220 Ω', 220], ['1 kΩ', 1000], ['10 kΩ', 10000]].map(([n, v]) => [n, I(v)]), mx = r[0][1];
  $('ohm').innerHTML = r.map(([n, i]) => `<div class="${i > 20 ? 'over' : ''}"><span>${n}</span><i style="width:${i / mx * 100}%"></i><b>${i > 50 ? i.toFixed(0) : i.toFixed(1)} mA</b></div>`).join('') + '<p class="small">An ordinary LED is rated for 20 mA. The top bar is an estimate, and it is past the limit of the Uno’s pin too.</p>';
}
function dress() {   // bring out the modules this build needs, and make room for them
  const mods = modsOf(mis); EVERY = [...BASE, ...mods.flatMap(k => PLUG[k][0])]; for (const k in PLUG) $('mod-' + k).style.display = mods.includes(k) ? '' : 'none'; $('sHelp').textContent = mods.map(k => ' ' + PLUG[k][2]).join('');
  $('bench').classList.toggle('tall', !!mods.length); $('board').setAttribute('viewBox', '0 0 1080 ' + (mis.arm ? 826 : mis.bot ? 760 : mods.includes('duo') ? 700 : mods.length ? 706 : 468));
}
function open(id) {
  label('Reset'); if (leave) leave(); leave = null; $('tip').hidden = true;
  const atHome = !id || id === 'home'; $('home').hidden = !atHome; $('app').hidden = atHome;
  if (atHome) { if (run) { run = null; pressed.clear(); $('run').textContent = 'Run sketch'; } silence(); audio(0); menu(false); navAt = navKey = ''; mis = mis || M[0]; view = WELCOME; home(); return; }
  view = L.find(l => l.id === id) || null; mis = all.find(m => m.id === id) || all.find(m => m.id === S.cur) || M[0]; if (run) { run = null; pressed.clear(); $('run').textContent = 'Run sketch'; }
  st = get(mis); freeKey = codeKey = ''; $('free').hidden = $('ruleBox').hidden = $('extras').hidden = !mis.free; $('codeP').textContent = mis.free ? 'This is real Arduino code, written from your rules. Change a rule and it changes here too.' : 'This is the real Arduino code. Change the boxed numbers and both versions change.'; if (mis.free) { freeInit(); freeMods(); Free.sync(st.rules, st.parts, boardName()); $('fbName').value = boardName(); } st.params = { ...defaults(mis), ...st.params }; sol = null; dress(); $('deskNote').hidden = $('ledc').hidden = !mis.screen; $('rgbNote').hidden = !mis.rgb; if (mis.screen) ledBar(); $('micNote').hidden = $('room').hidden = !mis.room; $('armNote').hidden = !mis.arm; $('botNote').hidden = !mis.bot; knobs = {}; silence(); drawMic(0); if (mis.arm) { arm = newArm(); drawArm(); } if (mis.room) songBar(); if (!view) S.cur = mis.id; first = sel = null; ghost = []; probes = [null, null]; knob = .5; pressed.clear(); $('serial').textContent = mis.id === 'stimulus-light' ? 'This sketch prints nothing. The next one does.' : 'Output appears here when the sketch runs.';
  if (mis.id === 'stimulus-light' && !st.done && st.parts.length === 2) ghost = mis.steps[0].parts;
  for (const i of ['learn', 'code', 'desk', 'outp']) $(i).hidden = !!(view || mis.isCase); $('meterHelp').hidden = !!view || !mis.isCase; $('bench').hidden = !!view; $('lesson').hidden = $('lwhy').hidden = !view; $('noNorms').hidden = mis.track !== 'brain';
  trail = []; light = .5; picN = 0; $('draw').hidden = $('paint').hidden = $('shop').hidden = true;
  if (view) { S.cur = view.id; sel = null; idle(); audio(0); lesson(view); nav(); keep(); return; }
  if (!mis.isCase) { $('iT').textContent = mis.idea[0]; $('iP').textContent = mis.idea[1]; $('cT').textContent = mis.clinic[0]; $('cP').textContent = mis.clinic[1]; $('cM').textContent = mis.more; $('pasteBox').hidden = !mis.metric; $('deskPaste').hidden = !mis.metric; $('loadT').textContent = mis.metric ? 'Load it and compare' : 'Load it'; $('paste').value = st.desk || ''; $('paste').placeholder = mis.metric ? mis.metric.key + ',' + { ms: '231', Hz: '37.5', lights: '5', s: '24.6', stars: '12' }[mis.metric.unit] : ''; ohm(); }
  setTool(mis.isCase ? 'meter' : ghost.length ? 'wire' : 'hand'); sketches(); idle(); changed(false); $('floor').hidden = !mis.bot; if (mis.bot) { car = Bot.newCar(); floor.pins = {}; floor.drift = null; floor.tag = ''; drawFloor(); } code(); explain(); shop(); sketchpad(); painter(); charts(); clues(); keep();
}
addEventListener('hashchange', () => { open(location.hash.slice(1)); if (scrollY > 200) scrollTo(0, 0); });
const hot = window.claude && claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => ({ S }));
const boot = d => { if (d && d.S && d.S.m) S = d.S; open(location.hash.slice(1)); };
boot(hot && hot.data);
if (hot && hot.ready) hot.ready(d => { if (d && d.S) boot(d); });
}
