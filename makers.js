// Music screen and robotic arm: two builds, two lessons, the test sounds and the arm's geometry.
// Loads after screen.js and before app.js.
(function (root) {
  const node = typeof module !== 'undefined';
  const got = node ? require('./screen.js') : null, Mis = node ? got.Mis : root.Mis, L = node ? got.L : root.Les;
  const { w, btn, chk } = Mis.kit;
  // wait, but remember a quick tap on the button: returns true if it went down
  function* watch(io, ms) { const t = io.now + ms; let hit = false; while (io.now < t) { if (io.low('D2')) hit = true; yield; } return hit; }

  // ---------- sound: the same sums as the sketch ----------
  const RATE = 8000, PITCHES = [125, 250, 375, 500, 750, 1000, 1500, 2000], WIDTHS = [64, 64, 64, 32, 32, 32, 16, 16];
  const swing = a => { let lo = 1023, hi = 0; for (const x of a) { if (x < lo) lo = x; if (x > hi) hi = x; } return (hi - lo) / 2; };
  function strength(a, i) {   // bar i: one pitch, listened for in groups of WIDTHS[i] readings
    const k = 2 * Math.cos(2 * Math.PI * PITCHES[i] / RATE), W = WIDTHS[i]; let total = 0;
    for (let at = 0; at < 64; at += W) {
      let m = 0, s1 = 0, s2 = 0; for (let q = at; q < at + W; q++) m += a[q] / W;
      for (let q = at; q < at + W; q++) { const s = a[q] - m + k * s1 - s2; s2 = s1; s1 = s; }
      total += Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - k * s1 * s2));
    }
    return total * 2 / 64;
  }
  const lights = (size, quiet) => { let n = 0, need = quiet; while (n < 8 && size >= need) { n++; need *= 1.6; } return n; };
  const bar = (f, x, h) => { for (let r = 8 - h; r < 8; r++) f[r] |= 128 >> x; };

  // Test sounds, made here so nothing has to be downloaded. Each returns {rate, data} and loops.
  const SR = 16000;
  const SOUNDS = {
    tune() {
      const beat = SR * .3 | 0, N = beat * 32, d = new Float32Array(N), chords = [[131, 165, 196], [110, 131, 165], [87, 131, 175], [98, 123, 147]];
      const note = (at, f, len, amp, soft) => { for (let i = 0; i < len && at + i < N; i++) { const t = i / SR, e = Math.min(1, i / 80) * Math.exp(-t * soft); d[at + i] += amp * e * (Math.sin(2 * Math.PI * f * t) + .35 * Math.sin(4 * Math.PI * f * t) + .15 * Math.sin(6 * Math.PI * f * t)); } };
      let seed = 7; const noise = () => (seed = seed * 16807 % 2147483647) / 1073741823.5 - 1;
      for (let b = 0; b < 32; b++) {
        const c = chords[b >> 3], at = b * beat; note(at, c[0], beat * .9 | 0, .26, 3);
        note(at, c[[0, 1, 2, 1, 2, 0, 2, 1][b % 8]] * (b % 8 > 3 ? 8 : 4), beat, .2, 7);
        if (b % 4 === 0) for (let i = 0; i < SR * .16; i++) d[at + i] += .5 * Math.exp(-i / SR * 22) * Math.sin(2 * Math.PI * (60 * i / SR + 6 * (1 - Math.exp(-i / SR * 30))));
        if (b % 2) for (let i = 0; i < SR * .05; i++) d[at + i] += .16 * Math.exp(-i / SR * 70) * noise();
      }
      return { rate: SR, data: d };
    },
    sweep() { const N = SR * 6, d = new Float32Array(N); let p = 0; for (let i = 0; i < N; i++) { p += 100 * Math.pow(21, i / N) / SR; d[i] = .5 * Math.sin(2 * Math.PI * p) * Math.min(1, (N - i) / 800, i / 800); } return { rate: SR, data: d }; },
    drum() { const N = SR * 2, d = new Float32Array(N); for (const [at, f, a] of [[0, 90, .85], [.5, 200, .5], [1, 90, .85], [1.25, 90, .6], [1.5, 200, .5]]) for (let i = 0; i < SR * .24; i++) d[at * SR + i | 0] += a * Math.exp(-i / SR * 16) * Math.sin(2 * Math.PI * f * i / SR); return { rate: SR, data: d }; },
    quiet() { return { rate: SR, data: new Float32Array(SR) }; }
  };
  // What analogRead would give: the module rests at 1.25 V and swings at most 1 V either way
  const heard = v => Math.max(0, Math.min(1023, Math.round(256 + Math.max(-1, Math.min(1, v)) * 205 + (Math.random() - .5) * 1.6)));

  const SIGNAL = [w('D11', 'S-DIN'), w('D10', 'S-CS'), w('D13', 'S-CLK')];
  const A1 = [w('5V', 'B+1')], A2 = [w('B+10', 'S-VCC'), w('GND1', 'S-GND')], A4 = [w('B+3', 'M-VCC'), w('GND2', 'M-GND'), w('A0', 'M-OUT')], A5 = [btn('e14'), w('D2', 'a14'), w('GND3', 'a16')];

  // ---------- the arm ----------
  const JOINT = ['Base', 'Shoulder', 'Elbow', 'Grip'], LOW = [0, 20, 20, 30], HIGH = [180, 160, 160, 110], UPPER = 90, FORE = 80, STAND = 40;
  // Where the elbow and the grip end up, as [sideways, towards you, up]
  function reachOf([b, s, e]) {
    const R = Math.PI / 180, y = b * R, at = (r, z) => [r * Math.cos(y), r * Math.sin(y), z], r1 = UPPER * Math.cos(s * R), z1 = STAND + UPPER * Math.sin(s * R), f = (s + e - 180) * R;
    return { elbow: at(r1, z1), tip: at(r1 + FORE * Math.cos(f), z1 + FORE * Math.sin(f)) };
  }
  const pot = c => ({ t: 'pot', a: 'f' + c }), pc = [2, 9, 16, 23];
  const servo = j => [w('B+' + (6 + 6 * j), 'J' + (j + 1) + '-P'), w('B-' + (7 + 6 * j), 'J' + (j + 1) + '-G'), w('D' + (4 + j), 'J' + (j + 1) + '-S')];
  const dial = j => [pot(pc[j]), w('T-' + pc[j], 'j' + pc[j]), w('T+' + (pc[j] + 4), 'j' + (pc[j] + 4)), w('A' + j, 'g' + (pc[j] + 2))];
  const B1 = [w('5V', 'T+1'), w('GND3', 'T-1')], B2 = [w('P-5V', 'B+1'), w('P-GND', 'B-1'), w('T-8', 'B-8')], B8 = [btn('e28'), w('D2', 'a28'), w('a30', 'B-30')];

  const DRIVER = `void send(byte address, byte data) {   // one message to the screen's chip
  digitalWrite(CS, LOW);
  shiftOut(DIN, CLK, MSBFIRST, address);
  shiftOut(DIN, CLK, MSBFIRST, data);
  digitalWrite(CS, HIGH);
}
`;

  const F = [
    {
      id: 'music-screen', name: 'Music screen', track: 'fun', screen: true, room: true, mods: ['scr', 'mic'],
      kit: 'You need an 8×8 LED matrix with a MAX7219 chip, a MAX9814 microphone module and female-to-male jumper wires. Few starter kits include this microphone, so expect to buy it separately. Its power pin may be printed VDD instead of VCC.',
      outs: [], pull: ['D2'], start: [], needs: ['learn-sound', 'learn-screens', 'learn-code'],
      brief: 'The screen listens to the room and dances to it. One view draws loudness, the other splits the music into low and high notes. A button swaps them.',
      steps: [
        { text: 'Run 5V to the bottom red rail.', parts: A1, why: 'The Uno has one 5V pin, and both the screen and the microphone need it. The rail turns one hole into thirty.' },
        { text: 'Power the screen: the red rail to VCC, and a GND pin to its GND.', parts: A2, why: 'The screen’s chip needs power before it can listen to messages.' },
        { text: 'Wire the screen’s signal pins: DIN to pin 11, CS to pin 10 and CLK to pin 13.', parts: SIGNAL, c: 0, why: 'DIN carries the picture one bit at a time, CLK ticks to say “read it now”, and CS marks the start and end of each message.' },
        { text: 'Wire the microphone: the red rail to VCC, a GND pin to GND, and OUT to A0.', parts: A4, c: 1, why: 'A microphone alone gives a signal of a few thousandths of a volt, too small for the Arduino to see. The module amplifies it. OUT has to go to an analog pin, because sound is all the values in between.' },
        { text: 'Add the button at columns 14 and 16, with pin 2 on one side and GND on the other.', parts: A5, c: 2, why: 'Each press swaps the view.' }],
      ref: [...A1, ...A2, ...SIGNAL, ...A4, ...A5], checks: [chk.scr(), chk.mic('A0'), chk.btn('D2')],
      params: { QUIET: [4, 2, 40], BRIGHTNESS: [3, 0, 15] },
      code: `const int DIN = 11;
const int CS = 10;
const int CLK = 13;
const int BUTTON = 2;
const int MIC = A0;
const int QUIET = {{QUIET}};           // sounds smaller than this stay dark
const int BRIGHTNESS = {{BRIGHTNESS}};

const int SAMPLES = 64;                // readings in one short listen
const int SAMPLE_US = 125;             // one every 125 us is 8000 a second
const int PITCHES[8] = {125, 250, 375, 500, 750, 1000, 1500, 2000};
const int WIDTHS[8]  = {64, 64, 64, 32, 32, 32, 16, 16};

int wave[SAMPLES];                     // the sound we just heard
byte frame[8];                         // the picture being drawn
byte bars[8];                          // height of each bar, 0 to 8
bool pitchView = false;
bool wasDown = false;

${DRIVER}
void showFrame() {
  for (int row = 0; row < 8; row++) send(row + 1, frame[row]);
}

void drawBar(int x, int height) {      // fill a column from the bottom up
  for (int row = 8 - height; row < 8; row++) frame[row] |= 0b10000000 >> x;
}

void listen() {                        // 64 evenly spaced readings
  unsigned long next = micros();
  for (int i = 0; i < SAMPLES; i++) {
    while ((long)(micros() - next) < 0) {}
    wave[i] = analogRead(MIC);
    next += SAMPLE_US;
  }
}

float loudness() {                     // half the gap from lowest to highest
  int low = 1023;
  int high = 0;
  for (int i = 0; i < SAMPLES; i++) {
    low = min(low, wave[i]);
    high = max(high, wave[i]);
  }
  return (high - low) / 2.0;
}

float strengthOf(int bar) {            // how much of one bar's pitch we heard
  int width = WIDTHS[bar];
  float k = 2 * cos(2 * PI * PITCHES[bar] * SAMPLE_US / 1000000.0);
  float total = 0;
  for (int from = 0; from < SAMPLES; from += width) {
    float middle = 0;
    for (int i = from; i < from + width; i++) middle += wave[i];
    middle /= width;

    float last = 0;
    float before = 0;
    for (int i = from; i < from + width; i++) {   // like pushing a swing in time
      float now = wave[i] - middle + k * last - before;
      before = last;
      last = now;
    }
    float power = last * last + before * before - k * last * before;
    total += sqrt(max(power, 0.0f));
  }
  return total * 2 / SAMPLES;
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

void showLoudness() {                  // a moving history, newest on the right
  float loudest = 0;
  for (int i = 0; i < 6; i++) {
    listen();
    float size = loudness();
    loudest = max(loudest, size);
  }
  for (int row = 0; row < 8; row++) frame[row] <<= 1;
  drawBar(7, lightsFor(loudest));
}

void showPitches() {                   // low notes on the left, high on the right
  listen();
  for (int row = 0; row < 8; row++) frame[row] = 0;
  for (int i = 0; i < 8; i++) {
    int height = lightsFor(strengthOf(i));
    if (height >= bars[i]) bars[i] = height;   // jump up at once
    else bars[i]--;                            // sink back slowly
    drawBar(i, bars[i]);
  }
}

void setup() {
  pinMode(DIN, OUTPUT);
  pinMode(CS, OUTPUT);
  pinMode(CLK, OUTPUT);
  pinMode(BUTTON, INPUT_PULLUP);
  Serial.begin(115200);
  digitalWrite(CS, HIGH);
  send(0x0F, 0);                       // test mode off
  send(0x0B, 7);                       // use all 8 rows
  send(0x09, 0);                       // plain dots, not digits
  send(0x0A, BRIGHTNESS);
  send(0x0C, 1);                       // wake up
  Serial.println("Showing loudness");
}

void loop() {
  bool down = digitalRead(BUTTON) == LOW;
  if (down && !wasDown) {              // a new press swaps the view
    pitchView = !pitchView;
    Serial.println(pitchView ? "Showing pitch" : "Showing loudness");
    for (int row = 0; row < 8; row++) frame[row] = 0;
  }
  wasDown = down;

  if (pitchView) showPitches();
  else showLoudness();
  showFrame();
}
`,
      explain: [
        ['const int DIN', 'const int BRIGHTNESS', 'Pins and settings. Raise QUIET if the screen flickers in a silent room, and lower it if it ignores your music.'],
        ['const int SAMPLES', 'const int WIDTHS', 'How to listen: 64 readings, 8000 a second. PITCHES holds the note at the centre of each bar, in hertz. WIDTHS says how many readings to use at a time. Shorter groups are less fussy about the exact note, so the high bars can cover the wide gaps between them.'],
        ['void listen', 'next += SAMPLE_US', 'Takes the readings on an exact beat. If the gaps were uneven, every pitch would come out wrong.'],
        ['float loudness', 'return (high', 'A loud sound swings a long way up and down, so the gap between the highest and lowest reading is its size.'],
        ['float strengthOf', 'return total', 'Finds one pitch in the mix. It works like pushing a swing: pushes that arrive in time build up, and the rest cancel out. You can use it without following the maths.'],
        ['int lightsFor', 'return count', 'Turns size into a number of lights. Each light needs a sound 1.6 times bigger than the last, because ears judge loudness in ratios too.'],
        ['void showLoudness', 'drawBar(7', 'Listens for about 50 ms, slides the picture one step left with <<, and draws the newest bar at the right.'],
        ['void showPitches', 'drawBar(i', 'Measures eight pitches and draws a bar for each. Bars jump up at once and sink one light at a time, which looks far smoother.'],
        ['bool down = ', 'wasDown = down', 'Spots the moment the button goes down, so holding it swaps the view only once.']],
      *sim(io) {
        const q = io.p.QUIET, bright = io.p.BRIGHTNESS; let pitch = false, was = false, hit = false, f = Array(8).fill(0), bars = Array(8).fill(0);
        io.say('Showing loudness');
        while (true) {
          const down = hit || io.low('D2');
          if (down && !was) { pitch = !pitch; f = Array(8).fill(0); io.say(pitch ? 'Showing pitch' : 'Showing loudness'); }
          was = down; io.status(pitch ? 'Pitch view: low notes on the left, high on the right. Press the button to swap.' : 'Loudness view: the newest moment is on the right. Press the button to swap.');
          if (pitch) { const a = io.hear(64); f = Array(8).fill(0); PITCHES.forEach((_, i) => { const h = lights(strength(a, i), q); bars[i] = h >= bars[i] ? h : bars[i] - 1; bar(f, i, bars[i]); }); }
          else { f = f.map(b => b << 1 & 255); bar(f, 7, lights(swing(io.hear(384)), q)); }
          io.screen(f, bright); hit = yield* watch(io, pitch ? 38 : 50);
        }
      },
      serialNote: 'The serial monitor says which view is on. Try “Rising note” in the pitch view and watch one bar hand over to the next.',
      idea: ['Music is a mix of waves', 'A sound is air pushing and pulling. Slow pushes are low notes and fast ones are high notes. A song is many of these added together, and the pitch view pulls them apart again, eight at a time.'],
      clinic: ['Your ear does this too', 'The cochlea sorts sound by pitch along its length: one end responds to high notes, the other to low ones. That layout carries through to the auditory cortex as a tonotopic map. Your eight bars are a very small version.'],
      more: 'Change the numbers in PITCHES to move the bars to other notes, keeping them below 4000. At 8000 readings a second, anything higher cannot be measured properly.'
    },
    {
      id: 'robot-arm', name: 'Robotic arm', track: 'fun', arm: true, mods: ['arm', 'pack'], analog: ['A0', 'A1', 'A2', 'A3'],
      kit: 'You need a small arm kit with four SG90 or MG90S servos, four 10 k knobs, a 5 V supply rated about 3 A, a button and plenty of jumper wires. This is the biggest build here, and you can stop and run it after step 4.',
      outs: [], pull: ['D2'], start: [], needs: ['learn-servos', 'learn-analog', 'learn-code'],
      brief: 'Four knobs, four joints. Drive the arm by hand, then record a movement and let it repeat by itself. Try carrying the red block to the ring.',
      warn: 'On a real arm, never power the servos from the Arduino’s 5V pin. Use the separate supply, and keep fingers clear of the joints when it starts.',
      steps: [
        { text: 'Knob power: 5V to the top red rail and GND to the top blue rail.', parts: B1, why: 'The knobs only need a trickle of current, so the Arduino can feed them.' },
        { text: 'Servo power: the supply’s + to the bottom red rail and its − to the bottom blue rail. Then link the two blue rails at column 8.', parts: B2, why: 'Motors are hungry, so they get their own supply. The link matters just as much: a signal is a voltage compared with ground, so both sides must share the same ground. Never link the two red rails.' },
        { text: 'Plug in the base servo: + and − to the bottom rails, and its signal to pin 4.', parts: servo(0), c: 0, why: 'A servo has three wires. Red is power, brown is ground, and orange carries the message saying which angle to go to.' },
        { text: 'Add the first knob at columns 2, 4 and 6, with its middle leg to A0. Now run the sketch and turn the base.', parts: dial(0), c: 4, why: 'The knob gives a voltage, the program turns it into an angle, and the servo goes there. Test one joint before adding the rest, so there is less to search if something is wrong.' },
        { text: 'Add the shoulder: its servo to pin 5 and a knob at columns 9 to 13, going to A1.', parts: [...servo(1), ...dial(1)], c: [1, 5], why: 'The same circuit again on new pins. Big projects are mostly small ones repeated.' },
        { text: 'Add the elbow: its servo to pin 6 and a knob at columns 16 to 20, going to A2.', parts: [...servo(2), ...dial(2)], c: [2, 6], why: 'Shoulder and elbow together let the grip reach out, up and down.' },
        { text: 'Add the grip: its servo to pin 7 and a knob at columns 23 to 27, going to A3.', parts: [...servo(3), ...dial(3)], c: [3, 7], why: 'The grip is an ordinary servo that opens and closes a pair of fingers.' },
        { text: 'Add the record button at columns 28 and 30, with pin 2 on one side and ground on the other.', parts: B8, c: 8, why: 'Press once to record, again to play, and once more to go back to the knobs.' }],
      ref: [...B1, ...B2, ...[0, 1, 2, 3].flatMap(j => [...servo(j), ...dial(j)]), ...B8],
      checks: [...[0, 1, 2, 3].map(j => chk.srv(j)), ...[0, 1, 2, 3].map(j => chk.pot('A' + j)), chk.btn('D2')],
      params: { SPEED: [4, 1, 15] },
      code: `#include <Servo.h>                     // comes with the Arduino IDE

const int JOINTS = 4;                  // base, shoulder, elbow, grip
const int SERVO_PINS[JOINTS] = {4, 5, 6, 7};
const int KNOBS[JOINTS] = {A0, A1, A2, A3};
const int BUTTON = 2;

// How far each joint may turn. Narrow these if a joint hits the frame.
const int LOWEST[JOINTS]  = {0, 20, 20, 30};
const int HIGHEST[JOINTS] = {180, 160, 160, 110};

const int SPEED = {{SPEED}};           // most degrees a joint turns in one step
const int STEP_MS = 30;
const int MAX_STEPS = 300;             // room for 9 seconds

Servo servos[JOINTS];
int angle[JOINTS];                     // where each joint is now
byte moves[MAX_STEPS][JOINTS];         // the recording
int recorded = 0;
int playing = 0;

enum Mode { BY_HAND, RECORD, PLAY };
Mode mode = BY_HAND;
bool wasDown = false;

int readKnob(int j) {                  // knob position as an angle
  return map(analogRead(KNOBS[j]), 0, 1023, LOWEST[j], HIGHEST[j]);
}

bool moveToward(int j, int target) {   // one small step. True once it arrives
  int gap = target - angle[j];
  if (abs(gap) < 2) return true;       // ignore tiny wobbles
  angle[j] += constrain(gap, -SPEED, SPEED);
  servos[j].write(angle[j]);
  return false;
}

void nextMode() {
  if (mode == BY_HAND) {
    mode = RECORD;
    recorded = 0;
    Serial.println("Recording");
  } else if (mode == RECORD) {
    mode = PLAY;
    playing = 0;
    Serial.println("Playing");
  } else {
    mode = BY_HAND;
    Serial.println("Knobs in control");
  }
}

void setup() {
  pinMode(BUTTON, INPUT_PULLUP);
  Serial.begin(115200);
  for (int j = 0; j < JOINTS; j++) {
    angle[j] = readKnob(j);
    servos[j].write(angle[j]);         // set the angle first
    servos[j].attach(SERVO_PINS[j]);   // then start the servo
  }
  Serial.println("Knobs in control");
}

void loop() {
  bool down = digitalRead(BUTTON) == LOW;
  if (down && !wasDown) nextMode();
  wasDown = down;

  bool arrived = true;
  for (int j = 0; j < JOINTS; j++) {
    int target = (mode == PLAY) ? moves[playing][j] : readKnob(j);
    if (!moveToward(j, target)) arrived = false;
  }

  if (mode == RECORD) {
    for (int j = 0; j < JOINTS; j++) moves[recorded][j] = angle[j];
    recorded++;
    if (recorded == MAX_STEPS) nextMode();   // memory is full
  }
  if (mode == PLAY && arrived) playing = (playing + 1) % recorded;

  delay(STEP_MS);
}
`,
      explain: [
        ['#include', '#include', 'Borrows code that already knows how to talk to servos. It sends each one a pulse 50 times a second in the background.'],
        ['const int JOINTS', 'const int BUTTON', 'Lists that line up: joint 0 uses pin 4 and knob A0, joint 1 uses pin 5 and A1, and so on.'],
        ['const int LOWEST', 'const int HIGHEST', 'Safe limits. A servo that is told to go somewhere it cannot reach keeps pushing, gets hot and can burn out.'],
        ['const int SPEED', 'const int MAX_STEPS', 'SPEED 4 means at most 4 degrees every 30 ms. Slower is smoother and gentler on a small arm.'],
        ['int readKnob', 'return map', 'Turns 0 to 1023 into that joint’s own range of angles.'],
        ['bool moveToward', 'return false', 'Goes a little way towards the target and reports whether it is there yet. Many small steps look like one smooth movement.'],
        ['void nextMode', 'Knobs in control', 'The button moves through three modes in a circle: by hand, record, play.'],
        ['int target = ', 'arrived = false', 'The heart of it. The target comes from the recording when playing and from the knob otherwise. After that, the joint moves the same way.'],
        ['moves[recorded][j] =', 'if (mode == PLAY && arrived)', 'Recording saves four angles each step. Playing moves on only once every joint has arrived, so the arm glides back to the start before it repeats.']],
      *sim(io) {
        const V = io.p.SPEED, MAX = 300, knob = j => Math.trunc(io.analog('A' + j) * (HIGH[j] - LOW[j]) / 1023) + LOW[j], a = [0, 1, 2, 3].map(knob);
        let mode = 0, was = false, hit = false, rec = [], play = 0; const names = ['Knobs in control', 'Recording', 'Playing'];
        const next = () => { mode = (mode + 1) % 3; if (mode === 1) rec = []; if (mode === 2) play = 0; io.say(names[mode]); }; io.say(names[0]);
        while (true) {
          const down = hit || io.low('D2'); if (down && !was) next(); was = down; let there = true;
          for (let j = 0; j < 4; j++) { const gap = (mode === 2 ? rec[play][j] : knob(j)) - a[j]; if (Math.abs(gap) >= 2) { a[j] += Math.max(-V, Math.min(V, gap)); there = false; } }
          io.servos(a);
          if (mode === 1) { rec.push(a.slice()); if (rec.length === MAX) next(); }
          if (mode === 2 && there) play = (play + 1) % rec.length;
          io.status(mode === 0 ? 'Knobs in control. Press the button to start recording.' : mode === 1 ? 'Recording, ' + Math.ceil((MAX - rec.length) * .03) + ' s left. Move the knobs, then press the button to play it back.' : 'Playing your recording on repeat. Press the button to take over again.');
          hit = yield* watch(io, 30);
        }
      },
      serialNote: 'The serial monitor says which mode the arm is in: knobs in control, recording or playing.',
      idea: ['A servo corrects itself', 'Inside each servo are a motor, some gears, a small knob and a chip. The knob tells the chip where the arm really is. The chip compares that with the angle you asked for and runs the motor until they match. This is called a feedback loop.'],
      clinic: ['Movement needs a sense of position', 'You do the same thing. Proprioception reports where your limbs are, and the cerebellum helps correct the movement on the way. When that feedback is lost, reaching turns clumsy even though the muscles are strong.'],
      more: 'Record a wave, a nod or a pick-and-place. If a real arm jitters, put a 470 µF capacitor across the bottom rails, long leg to +. To keep a favourite move after the power goes off, look up the EEPROM library.'
    }
  ];
  Mis.F.push(...F); Mis.all = [...Mis.F, ...Mis.M, ...Mis.C];

  // ---------- lessons ----------
  const INK = '#06323a', svg = (W, H, s, label) => `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">${s}</svg>`;
  const txt = (x, y, s, o = '') => `<text x="${x}" y="${y}" font-size="17" fill="${INK}" text-anchor="middle" ${o}>${s}</text>`;
  const slider = (id, label, min, max, val, step = 1) => `<label for="${id}">${label}<input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"></label>`;
  const frame = (el, controls) => { el.innerHTML = `<div class="pic"></div><div class="big" aria-live="polite"></div><div class="ctl">${controls}</div>`; };

  L.push({
    id: 'learn-sound', name: 'Sound', title: 'Sound is a wave you can measure',
    text: ['Sound is air pushing and pulling. A microphone turns that into a voltage that wobbles the same way. The size of the wobble is loudness, and its speed is pitch, counted in hertz (Hz), or wobbles per second.', 'An Arduino cannot see a smooth wave. It takes quick readings, one after another, shown here as dots. From 64 of them it can work out how loud the sound is and which pitches are in it. Move the sliders and watch the bars.'],
    why: 'Sound changes thousands of times a second, so when you measure matters as much as what you measure. Take too few readings and a high note disguises itself as a low one. The rule is to take more than two readings for every wobble.',
    demo(el) {
      frame(el, slider('dF', 'Pitch', 100, 2100, 500, 25) + slider('dL', 'Loudness', 0, 100, 60) + '<button id="dM" aria-pressed="false">Add a second note</button>');
      let mix = false;
      const go = () => {
        const p = +el.querySelector('#dF').value, l = +el.querySelector('#dL').value / 100, f = t => l * (mix ? .55 * Math.sin(2 * Math.PI * p * t) + .45 * Math.sin(2 * Math.PI * 1500 * t) : Math.sin(2 * Math.PI * p * t));
        const a = Array.from({ length: 64 }, (_, i) => 256 + 205 * f(i / RATE)), X = t => 30 + t * RATE / 63 * 580, Y = v => 80 - v * 62; let d = '';
        for (let i = 0; i <= 1260; i++) { const t = i / 20 / RATE; d += (i ? 'L' : 'M') + X(t).toFixed(1) + ' ' + Y(f(t)).toFixed(1); }
        const bars = PITCHES.map((_, i) => lights(strength(a, i), 4)), top = Math.max(...bars), n = bars.indexOf(top);
        const cells = bars.map((h, i) => Array.from({ length: 8 }, (_, r) => `<circle cx="${190 + i * 38}" cy="${316 - r * 18}" r="7.5" fill="${r < h ? '#ff4133' : '#4a1a17'}"/>`).join('') + txt(190 + i * 38, 352, PITCHES[i], 'style="font-size:13px"')).join('');
        el.querySelector('.pic').innerHTML = svg(640, 384, `<path d="M30 80H610" stroke="#a9b2b5" stroke-width="1.5"/><path d="${d}" fill="none" stroke="#1f7f86" stroke-width="2.5"/>${a.map((v, i) => `<circle cx="${X(i / RATE).toFixed(1)}" cy="${Y((v - 256) / 205).toFixed(1)}" r="4" fill="${INK}"/>`).join('')}<rect x="168" y="172" width="312" height="162" rx="8" fill="#17191b"/>${cells}${txt(324, 376, 'Pitch each bar looks for, Hz', 'style="font-size:14px"')}`, 'A sound wave with 64 readings on it, and eight bars showing which pitches it contains');
        el.querySelector('.big').innerHTML = !top ? '<b>Silence.</b> The readings barely move.' : mix ? `<b>${p} Hz and 1500 Hz together.</b> The wave looks messy, and the bars still tell them apart.` : `<b>${p} Hz:</b> ${(RATE / p).toFixed(p > 1000 ? 1 : 0)} readings per wobble. The ${PITCHES[n]} Hz bar is ${bars.filter(b => b === top).length > 1 ? 'among the tallest' : 'tallest'}.`;
      };
      el.oninput = go; el.onclick = e => { if (e.target.id === 'dM') { mix = !mix; e.target.setAttribute('aria-pressed', mix); e.target.textContent = mix ? 'Remove the second note' : 'Add a second note'; go(); } }; go();
    },
    quiz: [
      ['You turn the music up but the tune stays the same. What changes in the wave?', ['It swings further up and down', 'It wobbles faster', 'It gets longer'], 0, 'Loudness is the size of the swing. Pitch is its speed, and that has not changed.'],
      ['Why must the Arduino take its readings so quickly?', ['To save memory', 'To keep up with how fast sound changes', 'To make the lights brighter'], 1, 'A 1000 Hz note wobbles a thousand times a second. Slow readings would miss most of it.']],
    use: 'music-screen'
  }, {
    id: 'learn-servos', name: 'Servos', title: 'A servo goes where you tell it',
    text: ['An ordinary motor just spins. A servo turns to an angle and holds it, which is what a robot joint needs. You tell it the angle with a short pulse, repeated 50 times a second. A longer pulse means a bigger angle.', 'Motors also need far more current than lights do. Move the angle, then add more servos and see what happens to the power.'],
    why: 'An Arduino pin can send a message, but it cannot supply the strength to move something. So the pin carries the signal and a separate supply carries the power. The two must share a ground, or the servo cannot make sense of the signal. Nearly every robot is built this way.',
    demo(el) {
      frame(el, slider('dA', 'Angle', 0, 180, 90) + slider('dN', 'Servos moving', 1, 4, 1) + '<button id="dU" aria-pressed="false">Use a separate supply</button>');
      let own = false;
      const go = () => {
        const a = +el.querySelector('#dA').value, n = +el.querySelector('#dN').value, us = 544 + a / 180 * 1856, need = n * 250, cap = own ? 3000 : 400, over = need > cap, W = us / 2400 * 150;
        const pulse = [0, 1].map(k => `V206h${(W).toFixed(0)}V256H${k ? 610 : 480}`).join(''), px = v => 40 + Math.min(1, v / 1200) * 560;
        el.querySelector('.pic').innerHTML = svg(640, 372, `<rect x="245" y="70" width="150" height="86" rx="8" fill="#2a63b8"/><rect x="222" y="86" width="196" height="16" rx="3" fill="#2a63b8"/><circle cx="350" cy="86" r="26" fill="#1c4f9c"/>
          <g transform="rotate(${-a} 350 86)" style="transition:none"><rect x="340" y="77" width="92" height="18" rx="9" fill="#fff" stroke="${INK}" stroke-width="2.5"/><circle cx="350" cy="86" r="6" fill="${INK}"/></g>${txt(180, 60, a + '°', 'style="font-size:30px;font-weight:650"')}
          <path d="M30 256H200${pulse}" fill="none" stroke="#1f7f86" stroke-width="4" stroke-linejoin="round"/>${txt(110, 214, (us / 1000).toFixed(2) + ' ms pulse', 'style="font-weight:650"')}${txt(320, 282, 'The same pulse again every 20 ms (gap not to scale)', 'style="font-size:14px"')}
          <rect x="40" y="304" width="560" height="24" rx="4" fill="#dfeeed"/><rect x="40" y="304" width="${(px(need) - 40).toFixed(0)}" height="24" rx="4" fill="${over ? '#c9302a' : '#1f7f86'}"/>${own ? '' : `<path d="M${px(cap)} 298v36" stroke="${INK}" stroke-width="4"/>`}${txt(320, 356, `About ${need} mA needed, ${own ? '3000 mA available' : 'roughly 400 mA to spare on USB (the black line)'}`, 'style="font-size:15px"')}`, `A servo arm at ${a} degrees, its control pulse, and the current needed`);
        el.querySelector('.big').innerHTML = over ? '<b>Too much for the Arduino.</b> It may reset, and the servos will twitch.' : own ? `<b>Plenty of power</b> for ${n === 1 ? 'one servo' : n + ' servos'}.` : '<b>One small servo is just about fine</b> for a quick test on USB.';
      };
      el.oninput = go; el.onclick = e => { if (e.target.id === 'dU') { own = !own; e.target.setAttribute('aria-pressed', own); e.target.textContent = own ? 'Go back to the Arduino’s 5V' : 'Use a separate supply'; go(); } }; go();
    },
    quiz: [
      ['How does the Arduino tell a servo which angle to go to?', ['By the voltage on the red wire', 'By the length of a short pulse', 'By turning it on and off until it gets there'], 1, 'About half a millisecond means 0 degrees and about 2.4 means 180. The servo handles the rest.'],
      ['Servos on their own supply twitch at random. What is the most likely mistake?', ['The two grounds are not joined', 'The supply is 5 volts', 'The knobs are too small'], 0, 'Without a shared ground, the servo has nothing to compare the signal with.']],
    use: 'robot-arm'
  });

  const Mk = { SOUNDS, PITCHES, WIDTHS, RATE, heard, strength, swing, lights, bar, JOINT, LOW, HIGH, STAND, reachOf, watch };
  root.Mk = Mk; if (node) module.exports = { Mis, L, Mk };
})(this);
