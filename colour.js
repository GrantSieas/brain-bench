// Colour screen: one build, the colour drawing pad it uses, and the colours a one-colour screen can be bought in.
// Loads after makers.js and before app.js.
(function (root) {
  const node = typeof module !== 'undefined';
  const got = node ? require('./makers.js') : null, Mis = node ? got.Mis : root.Mis, L = node ? got.L : root.Les, Mk = node ? got.Mk : root.Mk;
  const { w, btn, chk } = Mis.kit;

  // letter: [name, how it looks here, red green blue in the sketch]
  const INKS = { R: ['Red', '#ff3b30', [255, 0, 0]], O: ['Orange', '#ff8a1f', [255, 80, 0]], Y: ['Yellow', '#ffe02b', [255, 180, 0]], G: ['Green', '#2fe04f', [0, 255, 0]], A: ['Aqua', '#25dcd0', [0, 200, 130]], B: ['Blue', '#3d6bff', [0, 0, 255]], P: ['Purple', '#a65cff', [130, 0, 255]], K: ['Pink', '#ff62b8', [255, 40, 100]], W: ['White', '#ffffff', [255, 255, 255]] };
  const HEART = ['.RR..RR.', 'OOOOOOOO', 'YYYYYYYY', 'GGGGGGGG', '.AAAAAA.', '..BBBB..', '...PP...', '........'];
  const tidy = s => String(s == null ? '' : s).replace(/[^ROYGABPKW]/g, '.').slice(0, 8).padEnd(8, '.');
  // the colour wheel the library uses, in eight stops, as it looks here
  const WHEEL = ['R', 'O', 'Y', 'G', 'A', 'B', 'P', 'K'].map(k => INKS[k][1]), rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const wheel = h => { h &= 255; const a = rgb(WHEEL[h >> 5]), b = rgb(WHEEL[(h >> 5) + 1 & 7]), t = (h & 31) / 32; return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const LEDS = { red: ['Red', '#ff4133', '#4a1a17', '#ffb3a8'], green: ['Green', '#35dc55', '#163a1e', '#c4ffcf'], blue: ['Blue', '#4a84ff', '#182850', '#c6d9ff'], yellow: ['Yellow', '#ffd21c', '#463a10', '#fff4bd'], white: ['White', '#eef3ff', '#3b4046', '#ffffff'] };

  const A1 = [w('5V', 'B+1')], A2 = [w('B+10', 'R-VCC'), w('GND1', 'R-GND')], A3 = [w('D6', 'R-DIN')], A4 = [w('B+3', 'M-VCC'), w('GND2', 'M-GND'), w('A0', 'M-OUT')], A5 = [btn('e14'), w('D2', 'a14'), w('GND3', 'a16')];
  const VIEWS = ['Showing picture', 'Showing rainbow', 'Showing music'];

  const m = {
    id: 'colour-screen', name: 'Colour screen', track: 'fun', rgb: true, room: true, paint: true, mods: ['rgb', 'mic'], extra: Object.fromEntries(HEART.map((r, i) => ['C' + i, r])),
    kit: 'You need an 8×8 RGB LED matrix with WS2812B lights (often sold as a NeoPixel matrix), a MAX9814 microphone module, a button and female-to-male jumper wires. Starter kits rarely include the matrix. No microphone? Leave it out: the picture and the rainbow work without it.',
    warn: 'All 64 lights at full white can draw over 3 amps, far more than the Arduino can give. This sketch caps them at 300 mA, so keep that line in.',
    outs: [], pull: ['D2'], start: [], needs: ['learn-screens', 'learn-sound', 'learn-code'],
    brief: 'Every one of these 64 lights can be its own colour. Paint a picture below the board, then use the button to swap to a moving rainbow and to music bars that climb from green to red.',
    steps: [
      { text: 'Run 5V to the bottom red rail.', parts: A1, why: 'The screen and the microphone both need 5V, and the Uno has only one 5V pin. The rail shares it out.' },
      { text: 'Power the screen: the red rail to VCC, and a GND pin to its GND.', parts: A2, why: 'On a real module, VCC may be printed 5V or +5V. The screen has two ends, so use the one marked DIN or IN.' },
      { text: 'Wire the one signal pin: DIN to pin 6.', parts: A3, c: 0, why: 'One wire is enough for 64 colours. Each light has a tiny chip inside. It keeps the first message it hears and passes the rest down the line to its neighbour.' },
      { text: 'Wire the microphone: the red rail to VCC, a GND pin to GND, and OUT to A0.', parts: A4, c: 1, why: 'OUT carries the sound as a changing voltage, so it needs an analog pin. Only the music view uses it.' },
      { text: 'Add the button at columns 14 and 16, with pin 2 on one side and GND on the other.', parts: A5, c: 2, why: 'Each press moves to the next view: picture, rainbow, music, and round again.' }],
    ref: [...A1, ...A2, ...A3, ...A4, ...A5], checks: [chk.rgb(), chk.mic('A0'), chk.btn('D2')],
    params: { BRIGHTNESS: [20, 1, 60], QUIET: [4, 2, 40], ZIGZAG: [0, 0, 1] },
    code: `#include <FastLED.h>                   // add "FastLED" in the Library Manager

const int DIN = 6;
const int BUTTON = 2;
const int MIC = A0;
const int BRIGHTNESS = {{BRIGHTNESS}};          // out of 255, and 20 is plenty indoors
const int QUIET = {{QUIET}};                // sounds smaller than this stay dark
const int ZIGZAG = {{ZIGZAG}};               // 1 if every other row comes out backwards

const char PICTURE[8][9] = {           // one letter is one light
${HEART.map((_, i) => `  "{{C${i}}}"${i < 7 ? ',' : ''}`).join('\n')}
};

CRGB lights[64];                       // the colour of every light
byte heights[8];                       // the last 8 sounds, 0 to 8 lights tall
byte hue = 0;                          // where the rainbow starts
int view = 0;                          // 0 picture, 1 rainbow, 2 music
bool wasDown = false;

CRGB colourOf(char letter) {           // red, green and blue, 0 to 255 each
  switch (letter) {
${Object.entries(INKS).map(([k, [n, , c]]) => `    case '${k}': return CRGB(${c.join(', ')});`.padEnd(39) + '// ' + n.toLowerCase()).join('\n')}
  }
  return CRGB(0, 0, 0);                // anything else is off
}

void plot(int x, int y, CRGB colour) { // x from the left, y from the top
  if (ZIGZAG == 1 && y % 2 == 1) x = 7 - x;
  lights[y * 8 + x] = colour;
}

void showPicture() {
  for (int y = 0; y < 8; y++) {
    for (int x = 0; x < 8; x++) plot(x, y, colourOf(PICTURE[y][x]));
  }
  delay(20);
}

void showRainbow() {
  for (int y = 0; y < 8; y++) {
    for (int x = 0; x < 8; x++) plot(x, y, CHSV(hue + (x + y) * 16, 255, 255));
  }
  hue += 2;                            // slide the colours along a little
  delay(20);
}

float loudness() {                     // listen for 50 ms
  int low = 1023;
  int high = 0;
  unsigned long start = millis();
  while (millis() - start < 50) {
    int now = analogRead(MIC);
    low = min(low, now);
    high = max(high, now);
  }
  return (high - low) / 2.0;
}

int lightsFor(float size) {            // each light needs a sound 1.6 times bigger
  int count = 0;
  float needed = QUIET;
  while (count < 8 && size >= needed) {
    count++;
    needed *= 1.6;
  }
  return count;
}

void showMusic() {                     // a moving history, newest on the right
  for (int x = 0; x < 7; x++) heights[x] = heights[x + 1];
  heights[7] = lightsFor(loudness());
  FastLED.clear();
  for (int x = 0; x < 8; x++) {
    for (int i = 0; i < heights[x]; i++) {
      char letter = 'G';               // the bottom four are green
      if (i >= 4) letter = 'Y';        // then two yellow
      if (i >= 6) letter = 'R';        // and two red
      plot(x, 7 - i, colourOf(letter));
    }
  }
}

void sayView() {
  if (view == 0) Serial.println("Showing picture");
  if (view == 1) Serial.println("Showing rainbow");
  if (view == 2) Serial.println("Showing music");
}

void setup() {
  pinMode(BUTTON, INPUT_PULLUP);
  Serial.begin(115200);
  FastLED.addLeds<WS2812B, DIN, GRB>(lights, 64);
  FastLED.setBrightness(BRIGHTNESS);
  FastLED.setMaxPowerInVoltsAndMilliamps(5, 300);   // never draw too much
  sayView();
}

void loop() {
  bool down = digitalRead(BUTTON) == LOW;
  if (down && !wasDown) {              // a new press moves to the next view
    view = (view + 1) % 3;
    for (int x = 0; x < 8; x++) heights[x] = 0;
    sayView();
  }
  wasDown = down;

  if (view == 0) showPicture();
  if (view == 1) showRainbow();
  if (view == 2) showMusic();
  FastLED.show();                      // send all 64 colours down the wire
}
`,
    explain: [
      ['#include <FastLED.h>', '#include <FastLED.h>', 'Borrows code that others have written. These lights need signals timed to less than a millionth of a second, and FastLED takes care of that. In the Arduino IDE, open the Library Manager and install FastLED first.'],
      ['const int BRIGHTNESS', 'const int ZIGZAG', 'Settings. On some modules the lights are chained back and forth like a snake. If every other row of your picture is backwards, set ZIGZAG to 1.'],
      ['const char PICTURE', '};', 'Your painting. Each letter is one light: R is red, G is green, K is pink, and a dot is off.'],
      ['CRGB colourOf', 'return CRGB(0, 0, 0)', 'Turns a letter into three numbers: how much red, green and blue. Yellow is red and green together. Change the numbers to mix your own.'],
      ['void plot', 'lights[y * 8', 'Finds a light by its column and row. The 64 lights are really one long line, so row 2 starts at number 8.'],
      ['void showRainbow', 'delay(20)', 'CHSV picks a colour by its place on a colour wheel, from 0 to 255. Neighbours sit 16 steps apart, and the whole wheel slides along by 2 each time.'],
      ['float loudness', 'return (high', 'Listens for 50 ms. A loud sound swings a long way, so the gap between the highest and lowest reading is its size.'],
      ['void showMusic', 'plot(x, 7 - i', 'Slides the old bars left, adds the newest at the right, and colours each light by its height.'],
      ['FastLED.setMaxPower', 'FastLED.setMaxPower', 'A safety limit. The library estimates how much current the picture needs and dims everything if it would pass 300 mA.'],
      ['FastLED.show()', 'FastLED.show()', 'Nothing changes on the screen until this line. It sends all 64 colours in one go, which takes about 2 ms.']],
    *sim(io) {
      const p = io.p, pic = HEART.map((_, i) => tidy(p['C' + i])); let view = 0, hue = 0, was = false, hit = false, H = Array(8).fill(0);
      io.say(VIEWS[0]);
      while (true) {
        const down = hit || io.low('D2');
        if (down && !was) { view = (view + 1) % 3; H = Array(8).fill(0); io.say(VIEWS[view]); }
        was = down; let c = Array(64).fill('');
        if (view === 0) { c = [...pic.join('')].map(k => INKS[k] ? INKS[k][1] : ''); io.status('Your picture. Press the button, or the space bar, for the rainbow.'); }
        if (view === 1) { c = c.map((_, i) => wheel(hue + (i % 8 + (i >> 3)) * 16)); hue = hue + 2 & 255; io.status('Rainbow. Press the button, or the space bar, for the music bars.'); }
        if (view === 2) {
          H = [...H.slice(1), Mk.lights(Mk.swing(io.hear(384)), p.QUIET)]; io.status('Music bars, newest on the right. Press the button, or the space bar, for your picture.');
          H.forEach((h, x) => { for (let i = 0; i < h; i++) c[(7 - i) * 8 + x] = INKS[i >= 6 ? 'R' : i >= 4 ? 'Y' : 'G'][1]; });
        }
        io.colours(c, p.BRIGHTNESS); hit = yield* Mk.watch(io, view === 2 ? 50 : 22);
      }
    },
    serialNote: 'The serial monitor says which view is on. If it changes but the screen stays dark, check the wire to DIN and that it goes to the input end of the module.',
    idea: ['Three lights make every colour', 'Under each dot sit three tiny lights: red, green and blue. They are too close together to see separately, so your eye blends them. Red and green together look yellow, and all three look white. The screen you are reading this on works the same way.'],
    clinic: ['Your eye does the mixing', 'The retina has three kinds of cone, each most sensitive to a different range of wavelengths. The brain works out colour by comparing them, so a mix of red and green light can look the same as pure yellow light. Such pairs are called metamers, and every colour screen depends on them.'],
    more: 'Add a fourth view of your own. For example, fill the screen with one colour and let hue change it slowly, for a mood lamp.'
  };
  const at = Mis.F.findIndex(x => x.id === 'robot-arm'); Mis.F.splice(at < 0 ? Mis.F.length : at, 0, m); Mis.all = [...Mis.F, ...Mis.M, ...Mis.C];

  // ---- colour drawing pad: 8 rows of 8 letters ----
  let ink = 'R';
  function palette(el) {
    el.innerHTML = Object.entries({ ...INKS, '.': ['Off', '#2b3033'] }).map(([k, [n, c]]) => `<button type="button" data-ink="${k}" aria-pressed="${k === ink}"><i style="background:${c}"></i>${n}</button>`).join('');
    el.onclick = e => { const b = e.target.closest('button'); if (!b) return; ink = b.dataset.ink; for (const x of el.children) x.setAttribute('aria-pressed', x === b); };
  }
  function pad(el, rows, change) {
    const name = k => INKS[k] ? INKS[k][0].toLowerCase() : 'off', face = k => INKS[k] ? INKS[k][1] : '#2b3033';
    el.innerHTML = '<div class="pad rgbpad" role="group" aria-label="Painting, 8 by 8 lights">' + rows.map((s, r) => `<div class="prow">${[...s].map((k, c) => `<button type="button" data-r="${r}" data-c="${c}" style="background:${face(k)}" aria-label="Row ${r + 1}, light ${c + 1}, ${name(k)}"></button>`).join('')}<code>${s}</code></div>`).join('') + '</div>';
    const box = el.firstChild;
    const put = b => {
      const r = +b.dataset.r, c = +b.dataset.c; if (rows[r][c] === ink) return; rows[r] = rows[r].slice(0, c) + ink + rows[r].slice(c + 1);
      b.style.background = face(ink); b.setAttribute('aria-label', `Row ${r + 1}, light ${c + 1}, ${name(ink)}`); b.parentNode.querySelector('code').textContent = rows[r]; change();
    };
    const over = e => { const b = document.elementFromPoint(e.clientX, e.clientY); return b && b.dataset && b.dataset.r && box.contains(b) ? b : null; };
    box.onpointerdown = e => { const b = over(e); if (b) { e.preventDefault(); b.focus({ preventScroll: true }); put(b); try { box.setPointerCapture(e.pointerId); } catch (x) {} box.onpointermove = v => { const n = over(v); if (n) put(n); }; } };
    box.onpointerup = box.onpointercancel = () => { box.onpointermove = null; };
    box.onkeydown = e => {
      const b = e.target; if (!b.dataset.r) return; const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); put(b); }
      if (d) { e.preventDefault(); const n = box.querySelector(`[data-r="${+b.dataset.r + d[0]}"][data-c="${+b.dataset.c + d[1]}"]`); if (n) n.focus(); }
    };
  }

  const Col = { INKS, LEDS, HEART, tidy, wheel, palette, pad };
  root.Col = Col; if (node) module.exports = { Mis, L, Mk, Col };
})(this);
