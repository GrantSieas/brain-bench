// Colour clash: a letter version of the Stroop task, on the colour screen with four buttons.
// Loads after robot.js and before free.js.
(function (root) {
  const node = typeof module !== 'undefined';
  const Mis = node ? require('./robot.js').Mis : root.Mis, Col = node ? require('./colour.js').Col : root.Col, { w, chk, rnd, SPAN_B } = Mis.kit;
  const KEYS = ['R', 'Y', 'G', 'B'], NAMES = ['red', 'yellow', 'green', 'blue'], TYPES = ['same_ms', 'plain_ms', 'clash_ms'];
  const SHAPES = [
    ['##### ', '##  ##', '##  ##', '##### ', '####  ', '## ## ', '##  ##'], ['##  ##', '##  ##', ' #### ', '  ##  ', '  ##  ', '  ##  ', '  ##  '],
    [' #### ', '##  ##', '##    ', '## ###', '##  ##', '##  ##', ' #### '], ['##### ', '##  ##', '##  ##', '##### ', '##  ##', '##  ##', '##### '],
    ['      ', ' #### ', ' #### ', ' #### ', ' #### ', ' #### ', ' #### '], ['      ', '      ', '      ', '  ##  ', '  ##  ', '      ', '      ']
  ].map(s => [...s, '      '].map(r => ('.' + r.replace(/ /g, '.') + '.')));
  const SAY = ['letter R', 'letter Y', 'letter G', 'letter B', 'plain block', 'dot to look at'];
  const S1 = [w('5V', 'R-VCC'), w('GND1', 'R-GND')], S2 = [w('D6', 'R-DIN')], S3 = [w('GND2', 'B-1')];
  const each = i => SPAN_B.slice(i * 3, i * 3 + 3);
  const median = a => { const s = a.slice().sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : Math.trunc((s[n / 2 - 1] + s[n / 2]) / 2); };

  const m = {
    id: 'colour-clash', name: 'Stroop task', track: 'brain', rgb: true, mods: ['rgb'], extra: {}, outs: [], pull: ['D2', 'D3', 'D4', 'D5'], start: [], needs: ['learn-screens', 'learn-buttons', 'learn-code'],
    caps: { e2: '#ff3b30', e9: '#ffe02b', e16: '#2fe04f', e23: '#3d6bff' },
    kit: 'You need an 8×8 RGB LED matrix with WS2812B lights (often sold as a NeoPixel matrix), four buttons and jumper wires. Coloured tape or stickers on the buttons help a lot.',
    warn: 'You need to tell red, yellow, green and blue apart for this one.',
    brief: 'A coloured letter appears. Press the button for its colour and ignore what the letter stands for. It’s easy when a red R appears, and harder when the R is blue.',
    steps: [
      { text: 'Power the screen: 5V to VCC and a GND pin to its GND.', parts: S1, why: 'Only a few lights are on at once, so the Arduino can power the screen by itself. The sketch also caps the current.' },
      { text: 'Wire the signal: pin 6 to the screen’s DIN.', parts: S2, c: 0, why: 'One wire carries the colour of all 64 lights.' },
      { text: 'Run a GND pin to the bottom blue rail.', parts: S3, why: 'All four buttons need a way to ground, and the rail shares one.' },
      { text: 'Add the red and yellow buttons, on pins 2 and 3.', parts: [...each(0), ...each(1)], c: [1, 2], why: 'Each button pulls its own pin LOW when pressed, so the sketch can tell them apart.' },
      { text: 'Add the green and blue buttons, on pins 4 and 5.', parts: [...each(2), ...each(3)], c: [3, 4], why: 'The order is red, yellow, green, blue, the same as in the sketch. Swap two wires and every answer for those colours would count as wrong.' }],
    ref: [...S1, ...S2, ...S3, ...SPAN_B], checks: [chk.rgb(), ...[2, 3, 4, 5].map(n => chk.btn('D' + n))],
    params: { TRIALS_EACH: [8, 2, 20], PRACTICE: [4, 0, 12], TOO_LATE: [3000, 1000, 9999], BRIGHTNESS: [20, 1, 60], ZIGZAG: [0, 0, 1] },
    code: `#include <FastLED.h>                   // add "FastLED" in the Library Manager

const int DIN = 6;
const int BUTTONS[4] = {2, 3, 4, 5};   // red, yellow, green, blue
const int TRIALS_EACH = {{TRIALS_EACH}};           // trials of each kind
const int PRACTICE = {{PRACTICE}};              // first few, not counted
const int TOO_LATE = {{TOO_LATE}};           // give up after this many ms
const int BRIGHTNESS = {{BRIGHTNESS}};           // out of 255
const int ZIGZAG = {{ZIGZAG}};                // 1 if every other row comes out backwards

const byte SHAPES[6][8] = {            // 1 is on, 0 is off
${SHAPES.map((s, i) => '  {' + s.map((r, k) => (k === 4 ? '\n   ' : '') + '0b' + r.replace(/#/g, '1').replace(/\./g, '0')).join(', ') + '}' + (i < 5 ? ',' : ' ') + ' // ' + SAY[i]).join('\n')}
};
const int BLOCK = 4;
const int DOT = 5;

const int SAME = 0;                    // a red R
const int PLAIN = 1;                   // a red block: no letter to get in the way
const int CLASH = 2;                   // a blue R

CRGB lights[64];
int times[3][20];                      // correct answers only, in ms
int counts[3];
int lastColour = -1;

CRGB colourOf(int c) {
  if (c == 0) return CRGB(255, 0, 0);      // red
  if (c == 1) return CRGB(255, 180, 0);    // yellow
  if (c == 2) return CRGB(0, 255, 0);      // green
  return CRGB(0, 0, 255);                  // blue
}

void show(int shape, CRGB colour) {
  FastLED.clear();
  for (int y = 0; y < 8; y++) {
    for (int x = 0; x < 8; x++) {
      int place = x;
      if (ZIGZAG == 1 && y % 2 == 1) place = 7 - x;
      if (bitRead(SHAPES[shape][y], 7 - x) == 1) lights[y * 8 + place] = colour;
    }
  }
  FastLED.show();
}

void blank() {
  FastLED.clear();
  FastLED.show();
}

int whichButton() {                    // 0 to 3, or -1 for none
  for (int i = 0; i < 4; i++) {
    if (digitalRead(BUTTONS[i]) == LOW) return i;
  }
  return -1;
}

void waitForRelease() {
  while (whichButton() >= 0) {}
  delay(30);                           // let the contacts settle
}

void trial(int kind, bool counted) {
  int colour = random(4);
  while (colour == lastColour) colour = random(4);   // never the same answer twice running
  lastColour = colour;

  int shape = colour;                  // SAME: the letter agrees
  if (kind == PLAIN) shape = BLOCK;
  while (kind == CLASH && shape == colour) shape = random(4);

  show(DOT, CRGB(120, 120, 120));      // look here
  delay(500);
  blank();
  delay(random(300, 700));             // so you cannot get into a rhythm
  waitForRelease();

  show(shape, colourOf(colour));
  unsigned long start = millis();
  int answer = -1;
  while (answer < 0 && millis() - start < (unsigned long)TOO_LATE) answer = whichButton();
  int rt = millis() - start;
  blank();

  if (!counted) {
    Serial.println(answer == colour ? "Practice: right" : "Practice: wrong");
  } else if (answer < 0) {
    Serial.println("late,1");
  } else if (answer != colour) {
    Serial.println("wrong,1");
  } else {
    if (kind == SAME)  Serial.print("same_ms,");
    if (kind == PLAIN) Serial.print("plain_ms,");
    if (kind == CLASH) Serial.print("clash_ms,");
    Serial.println(rt);
    times[kind][counts[kind]] = rt;
    counts[kind]++;
  }
  waitForRelease();
  delay(400);
}

int median(int kind) {                 // sort the times, then take the middle one
  int n = counts[kind];
  int *t = times[kind];
  for (int i = 1; i < n; i++) {
    for (int k = i; k > 0 && t[k - 1] > t[k]; k--) {
      int swap = t[k];
      t[k] = t[k - 1];
      t[k - 1] = swap;
    }
  }
  if (n % 2 == 1) return t[n / 2];
  return (t[n / 2 - 1] + t[n / 2]) / 2;
}

void setup() {
  for (int i = 0; i < 4; i++) pinMode(BUTTONS[i], INPUT_PULLUP);
  Serial.begin(115200);
  randomSeed(analogRead(A5));          // an empty pin gives a random start
  FastLED.addLeds<WS2812B, DIN, GRB>(lights, 64);
  FastLED.setBrightness(BRIGHTNESS);
  FastLED.setMaxPowerInVoltsAndMilliamps(5, 300);   // never draw too much
  blank();
}

void loop() {
  Serial.println("Press any button to start");
  while (whichButton() < 0) {}
  waitForRelease();

  for (int i = 0; i < PRACTICE; i++) trial(random(3), false);

  int left[3];
  for (int k = 0; k < 3; k++) {
    left[k] = TRIALS_EACH;
    counts[k] = 0;
  }
  for (int n = 0; n < 3 * TRIALS_EACH; n++) {        // an equal number of each, shuffled
    int pick = random(left[0] + left[1] + left[2]);
    int kind = SAME;
    if (pick >= left[0]) kind = PLAIN;
    if (pick >= left[0] + left[1]) kind = CLASH;
    left[kind]--;
    trial(kind, true);
  }

  if (counts[CLASH] > 0 && counts[PLAIN] > 0) {
    Serial.print("cost_ms,");          // the price of the clash
    Serial.println(median(CLASH) - median(PLAIN));
  }
  Serial.println("Done");
}
`,
    explain: [
      ['const int TRIALS_EACH', 'const int TOO_LATE', 'Settings. Eight of each kind makes 24 trials, which takes about a minute. More trials give a steadier answer.'],
      ['const byte SHAPES', '};', 'Four letters, a plain block and a dot, drawn in ones and zeros. Each row of eight is one row of lights.'],
      ['const int SAME', 'const int CLASH', 'The three kinds of trial. The plain block is the baseline: it has a colour, but no letter to agree or argue with it.'],
      ['while (colour == lastColour)', 'lastColour = colour', 'Picks a colour, but never the same one twice in a row. Repeating an answer is faster, which would muddle the comparison.'],
      ['int shape = colour', 'while (kind == CLASH', 'Chooses the letter. It matches on SAME trials, and on CLASH trials it picks again until it doesn’t.'],
      ['show(shape', 'int rt', 'Starts the clock once the letter is showing, then checks all four buttons until one is pressed.'],
      ['int median', 'return (t[n / 2 - 1]', 'Sorts the times and takes the middle one. One slow answer barely moves a median, but it would drag an average up.'],
      ['int pick', 'left[kind]--', 'Shuffles by drawing from what is left, like cards from a deck, so every run has the same number of each kind.']],
    *sim(io) {
      const p = io.p, pins = m.pull, which = () => pins.findIndex(q => io.low(q)); let last = -1;
      const show = (s, c) => io.colours([...SHAPES[s].join('')].map(k => k === '#' ? c : ''), p.BRIGHTNESS), blank = () => io.colours(Array(64).fill(''), p.BRIGHTNESS);
      function* wait(ms) { const t = io.now + ms; while (io.now < t) yield; }
      function* release() { while (which() >= 0) yield; yield* wait(30); }
      function* trial(kind, times) {
        let c = rnd(0, 4); while (c === last) c = rnd(0, 4); last = c; let s = kind === 1 ? 4 : c; while (kind === 2 && s === c) s = rnd(0, 4);
        show(5, '#9aa3a6'); yield* wait(500); blank(); yield* wait(rnd(300, 700)); yield* release();
        show(s, Col.INKS[KEYS[c]][1]); const t = io.now; let a = -1; while (a < 0 && io.now - t < p.TOO_LATE) { a = which(); if (a < 0) yield; } const rt = Math.round(io.now - t); blank();
        if (!times) io.say(a === c ? 'Practice: right' : 'Practice: wrong'); else if (a < 0) io.say('late,1'); else if (a !== c) io.say('wrong,1'); else { io.say(TYPES[kind] + ',' + rt); times[kind].push(rt); }
        yield* release(); yield* wait(400);
      }
      const how = ' Press the colour you see: 1 red, 2 yellow, 3 green, 4 blue.'; blank();
      while (true) {
        io.say('Press any button to start'); io.status('Press any button on the board, or keys 1 to 4, to start.' + how); while (which() < 0) yield; yield* release();
        for (let i = 0; i < p.PRACTICE; i++) { io.status('Practice ' + (i + 1) + ' of ' + p.PRACTICE + '.' + how); yield* trial(rnd(0, 3), null); }
        const left = [0, 1, 2].map(() => p.TRIALS_EACH), times = [[], [], []], N = 3 * p.TRIALS_EACH;
        for (let n = 0; n < N; n++) { const pick = rnd(0, left[0] + left[1] + left[2]), k = pick >= left[0] + left[1] ? 2 : pick >= left[0] ? 1 : 0; left[k]--; io.status('Trial ' + (n + 1) + ' of ' + N + '.' + how); yield* trial(k, times); }
        if (times[2].length && times[1].length) io.say('cost_ms,' + (median(times[2]) - median(times[1]))); io.say('Done');
      }
    },
    metric: { key: 'clash_ms', label: 'Time to answer', unit: 'ms', lanes: [['same_ms', 'Letter agrees'], ['plain_ms', 'Plain block'], ['clash_ms', 'Letter clashes']], count: { wrong: 'Wrong button', late: 'Too late' }, last: { cost_ms: 'Clash minus plain block, last run' } },
    idea: ['Four inputs, one question', 'Four buttons on four pins let the sketch know which one you pressed as well as when. It checks them in turn, thousands of times a second, so the first press wins. The clock starts only after the screen has been sent its picture.'],
    clinic: ['What it measures', 'John Ridley Stroop published the original in 1935. Reading is so practised that it happens whether you want it or not, so the word gets in the way of naming the colour. The slower answers on clash trials are called interference, and they’re often used as a sign of selective attention and response inhibition. This version uses single letters and button presses, and both tend to give a smaller effect than whole words said aloud. Yours may be tiny, or even reversed in a short run.'],
    more: 'Turn the rule round: answer with the letter and ignore the colour. Change answer != colour to answer != shape, and skip the plain blocks. With whole words, reading usually suffers far less than colour naming does. See whether that holds for you. Or change the mix so that clashes are rare, and see whether they get harder.'
  };
  Mis.M.push(m); Mis.all = [...Mis.F, ...Mis.M, ...Mis.C];
  const Stroop = { m, SHAPES, KEYS, NAMES, median }; root.Stroop = Stroop; if (node) module.exports = { ...Stroop, Mis };
})(this);
