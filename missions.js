// Missions, fault cases, and the sketches: each has real Arduino code and an on-screen twin.
(function (root) {
  const E = typeof module !== 'undefined' ? require('./engine.js') : root.Eng;
  const w = (a, b) => ({ t: 'wire', a, b }), r = (a, b, v = 220) => ({ t: 'res', a, b, v });
  const led = (a, b, color = 'red') => ({ t: 'led', a, b, color }), btn = a => ({ t: 'btn', a });

  // ---- shared pieces of the on-screen sketches (each `yield` waits for the next moment) ----
  function* wait(io, ms) { const t = io.now + ms; while (io.now < t) yield; }
  function* press(io, pin, limit = Infinity) { const t = io.now; while (!io.low(pin)) { if (io.now - t > limit) return null; yield; } return io.now; }
  function* release(io, pin) { while (io.low(pin)) yield; yield* wait(io, 30); }
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a));

  const WAIT_FNS = `void waitForPress() {
  while (digitalRead(BUTTON) == HIGH) {}
}

void waitForRelease() {
  while (digitalRead(BUTTON) == LOW) {}
  delay(30);                        // let the contacts settle
}
`;

  // ---- reference wiring, built up mission by mission ----
  const LIGHT = [r('h5', 'h9'), led('j9', 'T-9'), w('GND3', 'T-1'), w('D9', 'i5')];
  const BUTTON = [btn('e14'), w('D2', 'a14'), w('a16', 'B-16'), w('T-2', 'B-2')];
  const BUZZ = [{ t: 'buz', a: 'c22', b: 'c25' }, w('D8', 'a22'), w('a25', 'B-25')];
  const GREEN = [r('h20', 'h24'), led('j24', 'T-24', 'green'), w('D10', 'i20')];
  const KNOB = [{ t: 'pot', a: 'e22' }, w('5V', 'a26'), w('A0', 'a24'), w('a22', 'B-22')];
  const bcols = [2, 9, 16, 23];
  const SPAN_G = [w('GND3', 'T-1'), w('T-30', 'B-30')];
  const SPAN_L = bcols.flatMap((c, i) => [w('D' + (9 + i), 'j' + (c + 3)), r('h' + (c + 3), 'h' + (c + 6)), led('j' + (c + 6), 'T-' + (c + 6), ['red', 'yellow', 'green', 'blue'][i])]);
  const SPAN_B = bcols.flatMap((c, i) => [btn('e' + c), w('D' + (2 + i), 'a' + c), w('a' + (c + 2), 'B-' + (c + 2))]);
  const SPAN_Z = [{ t: 'buz', a: 'c27', b: 'c29' }, w('D8', 'a27'), w('a29', 'B-29')];

  const chk = {
    led: (pin, outs) => ({ need: 'LED on ' + E.pinName(pin) + ' lights safely', run: p => E.ledCheck(p, pin, outs) }),
    btn: pin => ({ need: 'Button changes ' + E.pinName(pin), run: p => E.btnCheck(p, pin) }),
    buz: pin => ({ need: 'Buzzer sounds from ' + E.pinName(pin), run: p => E.buzCheck(p, pin) }),
    mic: pin => ({ id: 'mic', need: 'Microphone is wired up', run: p => E.micCheck(p, pin) }),
    srv: j => ({ id: 'srv' + j, need: 'Servo ' + (j + 1) + ' is wired up', run: p => E.srvCheck(p, j) }),
    car: k => ({ id: 'car-' + k, need: { power: 'Battery is wired up', control: 'Control wires are in place', left: 'Left motor is connected', right: 'Right motor is connected', forward: 'Both wheels roll forwards', sensor: 'Distance sensor is wired up' }[k], run: p => E.carCheck(p, k) }),
    rgb: () => ({ need: 'Colour screen is wired up', run: p => E.rgbCheck(p) }),
    scr: () => ({ need: 'Screen is wired up', run: p => E.scrCheck(p) }),
    ldr: pin => ({ need: 'Light sensor moves ' + E.pinName(pin), run: p => E.ldrCheck(p, pin) }),
    pot: pin => ({ need: 'Knob sweeps ' + E.pinName(pin), run: p => E.potCheck(p, pin) })
  };

  const M = [
    {
      id: 'stimulus-light', name: 'Stimulus light', outs: ['D9'], pull: [],
      brief: 'Every task needs a stimulus. Yours is an LED that a program can switch. The LED and its resistor are already in, so two jumper wires finish the circuit.',
      start: LIGHT.slice(0, 2),
      steps: [
        { text: 'Run a wire from GND to the top blue rail. The whole rail becomes ground.', parts: [LIGHT[2]], c: 0 },
        { text: 'Run a wire from pin 9 to column 5, next to the resistor.', parts: [LIGHT[3]], c: 0 }],
      ref: LIGHT, checks: [chk.led('D9', ['D9'])],
      params: { ON_MS: [500, 200, 5000], OFF_MS: [500, 200, 5000] },
      code: `const int LED = 9;
const int ON_MS  = {{ON_MS}};      // how long the light stays on
const int OFF_MS = {{OFF_MS}};      // how long it stays off

void setup() {
  pinMode(LED, OUTPUT);     // pin 9 will push voltage out
}

void loop() {               // repeats for ever
  digitalWrite(LED, HIGH);  // 5 volts: light on
  delay(ON_MS);
  digitalWrite(LED, LOW);   // 0 volts: light off
  delay(OFF_MS);
}
`,
      *sim(io) { const p = io.p; io.status('Blinking. Change the timings in the sketch, then run it again.'); while (true) { io.out('D9', 1); yield* wait(io, p.ON_MS); io.out('D9', 0); yield* wait(io, p.OFF_MS); } },
      idea: ['The resistor sets the current', 'An LED lets current through in one direction and drops about 2 volts doing it. It does little to limit the current itself. The resistor does that: current = (5 V − LED drop) ÷ resistance. The bars show what your red LED would draw with each choice.'],
      clinic: ['Why start with a light', 'Tachistoscopes and light boxes did this job in early psychology labs. An LED still suits the work, because it switches on in under a millisecond while a monitor has to wait for its next refresh.'],
      more: 'Swap the 220 ohm resistor for 1 k and then 10 k. Predict the current before you read it under the board.'
    },
    {
      id: 'reaction-time', name: 'Reaction time', outs: ['D9'], pull: ['D2'],
      brief: 'Add a button, and the light becomes a simple reaction time task. The board times the gap between light and press.',
      start: LIGHT,
      steps: [
        { text: 'Press a button into the board across the middle gap, at columns 14 and 16.', parts: [BUTTON[0]], c: 0 },
        { text: 'Wire pin 2 to one side of the button, column 14.', parts: [BUTTON[1]], c: 0 },
        { text: 'Wire the other side, column 16, to the bottom blue rail.', parts: [BUTTON[2]], c: 0 },
        { text: 'Link the top and bottom blue rails so both are ground.', parts: [BUTTON[3]], c: 0 }],
      ref: [...LIGHT, ...BUTTON], checks: [chk.btn('D2'), chk.led('D9', ['D9'])],
      params: { TRIALS: [10, 3, 60], MIN_WAIT: [1000, 500, 5000], MAX_WAIT: [4000, 1000, 10000] },
      code: `const int LED = 9;
const int BUTTON = 2;
const int TRIALS = {{TRIALS}};
const int MIN_WAIT = {{MIN_WAIT}};      // shortest pause before the light, ms
const int MAX_WAIT = {{MAX_WAIT}};      // longest pause, ms

${WAIT_FNS}
void setup() {
  pinMode(LED, OUTPUT);
  pinMode(BUTTON, INPUT_PULLUP);    // HIGH at rest, LOW when pressed
  Serial.begin(115200);
  randomSeed(analogRead(A5));       // noise on an empty pin
}

// Waits a random time. Returns false if the person pressed too soon.
bool quietPause() {
  unsigned long pause = random(MIN_WAIT, MAX_WAIT + 1);
  unsigned long start = millis();
  while (millis() - start < pause) {
    if (digitalRead(BUTTON) == LOW) return false;
  }
  return true;
}

void loop() {
  Serial.println("Press the button to start");
  waitForPress();
  waitForRelease();

  for (int trial = 0; trial < TRIALS; trial++) {
    while (!quietPause()) {
      Serial.println("early,1");
      waitForRelease();
    }
    digitalWrite(LED, HIGH);
    unsigned long lightOn = micros();
    bool pressed = false;
    while (micros() - lightOn < 2000000UL) {   // give up after 2 s
      if (digitalRead(BUTTON) == LOW) { pressed = true; break; }
    }
    unsigned long rt = micros() - lightOn;
    digitalWrite(LED, LOW);

    if (pressed) {
      Serial.print("rt_ms,");
      Serial.println(rt / 1000.0, 1);
    } else {
      Serial.println("lapse,1");
    }
    waitForRelease();
  }
  Serial.println("Done");
}
`,
      *sim(io) {
        const p = io.p, hi = Math.max(p.MAX_WAIT, p.MIN_WAIT);
        while (true) {
          io.say('Press the button to start'); io.status('Press the button on the board, or the space bar, to start.');
          yield* press(io, 'D2'); yield* release(io, 'D2');
          for (let n = 1; n <= p.TRIALS; n++) {
            io.status('Trial ' + n + ' of ' + p.TRIALS + '. Press as soon as the light comes on.');
            for (let ok = false; !ok;) {
              ok = true; const end = io.now + rnd(p.MIN_WAIT, hi + 1);
              while (io.now < end) { if (io.low('D2')) { io.say('early,1'); io.status('Too early. Wait for the light.'); yield* release(io, 'D2'); ok = false; break; } yield; }
            }
            io.out('D9', 1); const t = io.now, got = yield* press(io, 'D2', 2000); io.out('D9', 0);
            io.say(got === null ? 'lapse,1' : 'rt_ms,' + (got - t).toFixed(1)); yield* release(io, 'D2');
          }
          io.say('Done');
        }
      },
      metric: { key: 'rt_ms', label: 'Reaction time', unit: 'ms', count: { early: 'Early presses', lapse: 'Lapses over 2 s' } },
      idea: ['A button needs a resting state', 'A pin wired to nothing picks up stray noise and reads at random. INPUT_PULLUP connects a weak internal resistor from the pin to 5 V, so it rests HIGH. Pressing the button joins the pin to GND, which wins easily, and the pin reads LOW.'],
      clinic: ['What it measures', 'Simple reaction time takes in detection, motor speed and alertness. The spread across trials, and the occasional very slow one, often tells you more than the average. That is why the results show the SD beside the median.'],
      more: 'Run it here, then on the real board. Screens, touch and USB add delay and jitter, so the desk version is often faster. Compare the two medians.'
    },
    {
      id: 'finger-tapping', name: 'Finger tapping', outs: ['D9', 'D8'], pull: ['D2'],
      brief: 'Count taps in a ten-second window. The light shows the window is open, and a buzzer marks the end.',
      start: [...LIGHT, ...BUTTON],
      steps: [
        { text: 'Put the buzzer in columns 22 and 25, row c.', parts: [BUZZ[0]], c: 0 },
        { text: 'Wire pin 8 to column 22.', parts: [BUZZ[1]], c: 0 },
        { text: 'Wire column 25 to the bottom blue rail.', parts: [BUZZ[2]], c: 0 }],
      ref: [...LIGHT, ...BUTTON, ...BUZZ], checks: [chk.buz('D8'), chk.btn('D2'), chk.led('D9', ['D9', 'D8'])],
      params: { WINDOW_S: [10, 3, 60], DEBOUNCE: [20, 0, 100] },
      code: `const int LED = 9;
const int BUTTON = 2;
const int BUZZER = 8;
const int WINDOW_S = {{WINDOW_S}};     // length of one run, seconds
const int DEBOUNCE = {{DEBOUNCE}};     // ignore changes closer than this, ms

void setup() {
  pinMode(LED, OUTPUT);
  pinMode(BUZZER, OUTPUT);
  pinMode(BUTTON, INPUT_PULLUP);
  Serial.begin(115200);
}

void loop() {
  Serial.println("Tap to start");
  while (digitalRead(BUTTON) == HIGH) {}

  unsigned long start = millis();   // the first tap opens the window
  unsigned long lastTap = start;
  unsigned long lastChange = start;
  bool wasDown = true;
  int taps = 1;
  digitalWrite(LED, HIGH);

  while (millis() - start < WINDOW_S * 1000UL) {
    bool down = digitalRead(BUTTON) == LOW;
    unsigned long now = millis();
    if (down != wasDown && now - lastChange >= (unsigned long)DEBOUNCE) {
      lastChange = now;
      wasDown = down;
      if (down) {                   // count presses, not releases
        taps++;
        Serial.print("tap_ms,");
        Serial.println(now - lastTap);
        lastTap = now;
      }
    }
  }
  digitalWrite(LED, LOW);
  tone(BUZZER, 880, 300);
  Serial.print("taps,");
  Serial.println(taps);
  delay(1500);                      // let the last taps die away
  while (digitalRead(BUTTON) == LOW) {}
}
`,
      *sim(io) {
        const p = io.p;
        while (true) {
          io.say('Tap to start'); io.status('Tap the button, or the space bar. The first tap starts the clock.');
          yield* press(io, 'D2');
          const start = io.now; let last = start, change = start, was = true, taps = 1; io.out('D9', 1);
          while (io.now - start < p.WINDOW_S * 1000) {
            io.status(Math.ceil(p.WINDOW_S - (io.now - start) / 1000) + ' s left. ' + taps + ' taps.');
            const down = io.low('D2');
            if (down !== was && io.now - change >= p.DEBOUNCE) {
              change = io.now; was = down;
              if (down) {
                taps++; io.say('tap_ms,' + Math.round(io.now - last)); last = io.now;
                if (p.DEBOUNCE < 5 && Math.random() < .4) { taps++; io.say('tap_ms,' + rnd(1, 4)); }  // imitation contact bounce
              }
            }
            yield;
          }
          io.out('D9', 0); io.tone(880, 300); io.say('taps,' + taps); io.status(taps + ' taps in ' + p.WINDOW_S + ' s.'); yield* wait(io, 1500);
          while (io.low('D2')) yield;
        }
      },
      metric: { key: 'tap_ms', label: 'Time between taps', unit: 'ms', last: { taps: 'Taps in the last run' } },
      idea: ['Contacts bounce', 'When metal contacts close they chatter for a few milliseconds. The board is fast enough to see each bounce as a separate tap. Debouncing ignores any change that follows too soon after the last one. Set DEBOUNCE to 0 and the count goes wrong; the simulator imitates the effect.'],
      clinic: ['What it measures', 'Finger tapping tests look at motor speed and compare the two hands. Published norms belong to a particular tapping key and procedure, so compare your score only with your own runs.'],
      more: 'Do three runs with each hand. Watch whether the gaps between taps drift longer towards the end of a run.'
    },
    {
      id: 'go-no-go', name: 'Go / no-go', outs: ['D9', 'D10'], pull: ['D2'],
      brief: 'Green means press. Red means hold back. A second LED turns the timer into a test of response inhibition.',
      start: [...LIGHT, ...BUTTON],
      steps: [
        { text: 'Put a 220 ohm resistor in row h, columns 20 to 24.', parts: [GREEN[0]], c: 0 },
        { text: 'Put a green LED in with its long leg at j24 and its short leg in the top blue rail.', parts: [GREEN[1]], c: 0 },
        { text: 'Wire pin 10 to column 20.', parts: [GREEN[2]], c: 0 }],
      ref: [...LIGHT, ...BUTTON, ...GREEN], checks: [chk.led('D10', ['D9', 'D10']), chk.led('D9', ['D9', 'D10']), chk.btn('D2')],
      params: { TRIALS: [20, 5, 100], GO_PERCENT: [75, 10, 90], WINDOW: [900, 400, 2000] },
      code: `const int NOGO_LED = 9;            // red: hold back
const int GO_LED = 10;             // green: press
const int BUTTON = 2;
const int TRIALS = {{TRIALS}};
const int GO_PERCENT = {{GO_PERCENT}};     // how often green appears
const int WINDOW = {{WINDOW}};        // time allowed to respond, ms

${WAIT_FNS}
void setup() {
  pinMode(NOGO_LED, OUTPUT);
  pinMode(GO_LED, OUTPUT);
  pinMode(BUTTON, INPUT_PULLUP);
  Serial.begin(115200);
  randomSeed(analogRead(A5));
}

void loop() {
  Serial.println("Press the button to start");
  waitForPress();
  waitForRelease();

  for (int trial = 0; trial < TRIALS; trial++) {
    delay(random(800, 1600));
    waitForRelease();
    bool go = random(100) < GO_PERCENT;
    int light = go ? GO_LED : NOGO_LED;

    digitalWrite(light, HIGH);
    unsigned long lightOn = millis();
    unsigned long rt = 0;
    bool pressed = false;
    while (millis() - lightOn < (unsigned long)WINDOW) {
      if (!pressed && digitalRead(BUTTON) == LOW) {
        pressed = true;
        rt = millis() - lightOn;
      }
    }
    digitalWrite(light, LOW);

    if (go && pressed)  { Serial.print("hit_ms,"); Serial.println(rt); }
    if (go && !pressed)  Serial.println("miss,1");
    if (!go && pressed)  Serial.println("false_alarm,1");
    if (!go && !pressed) Serial.println("correct_stop,1");
  }
  Serial.println("Done");
}
`,
      *sim(io) {
        const p = io.p;
        while (true) {
          io.say('Press the button to start'); io.status('Press the button, or the space bar, to start.');
          yield* press(io, 'D2'); yield* release(io, 'D2');
          for (let n = 1; n <= p.TRIALS; n++) {
            io.status('Trial ' + n + ' of ' + p.TRIALS + '. Press for pin 10’s light, hold back for pin 9’s.');
            yield* wait(io, rnd(800, 1600)); yield* release(io, 'D2');
            const go = Math.random() * 100 < p.GO_PERCENT, pin = go ? 'D10' : 'D9';
            io.out(pin, 1); const t = io.now; let rt = null;
            while (io.now - t < p.WINDOW) { if (rt === null && io.low('D2')) rt = io.now - t; yield; }
            io.out(pin, 0);
            io.say(go ? rt === null ? 'miss,1' : 'hit_ms,' + Math.round(rt) : rt === null ? 'correct_stop,1' : 'false_alarm,1');
          }
          io.say('Done');
        }
      },
      metric: { key: 'hit_ms', label: 'Go reaction time', unit: 'ms', count: { miss: 'Missed go (omission)', false_alarm: 'Pressed on no-go (commission)', correct_stop: 'Held back correctly' } },
      idea: ['One pin per light', 'Each LED has its own pin and its own resistor, but they share one ground rail. A program can only separate things that sit on separate pins. Two LEDs behind a single resistor would compete for current and change brightness together.'],
      clinic: ['What it measures', 'Pressing on red is a commission error, usually read as a failure to inhibit. Missing green is an omission error, closer to inattention. The more often green comes up, the harder it is to stop.'],
      more: 'Move GO_PERCENT from 50 to 90 and compare your commission errors. Red and green are hard to tell apart for about 1 in 12 men, so try a blue LED for go.'
    },
    {
      id: 'flicker-fusion', name: 'Flicker fusion', outs: ['D9'], pull: ['D2'],
      brief: 'Turn a knob until a flickering light looks steady. Press the button to record the rate where that happens.',
      warn: 'On the real board this light flickers rapidly, at 15 times a second and up. Skip it if you, or anyone near you, has epilepsy, photosensitivity or migraine triggered by flicker. The screen version never flickers.',
      start: [...LIGHT, ...BUTTON],
      steps: [
        { text: 'Put the knob in row e, with its legs at columns 22, 24 and 26.', parts: [KNOB[0]], c: 0 },
        { text: 'Wire 5V to the right-hand leg, column 26. Turning clockwise will then raise the voltage.', parts: [KNOB[1]], c: 0 },
        { text: 'Wire A0 to the middle leg, column 24.', parts: [KNOB[2]], c: 0 },
        { text: 'Wire the left-hand leg, column 22, to the bottom blue rail.', parts: [KNOB[3]], c: 0 }],
      ref: [...LIGHT, ...BUTTON, ...KNOB], checks: [chk.pot('A0'), chk.led('D9', ['D9']), chk.btn('D2')],
      params: { MIN_HZ: [15, 15, 40], MAX_HZ: [60, 45, 90] },
      code: `const int LED = 9;
const int BUTTON = 2;
const int KNOB = A0;
const int MIN_HZ = {{MIN_HZ}};        // flicker rate with the knob at one end
const int MAX_HZ = {{MAX_HZ}};        // and at the other

bool lit = false;
bool wasDown = false;
unsigned long lastFlip = 0;
unsigned long lastChange = 0;

void setup() {
  pinMode(LED, OUTPUT);
  pinMode(BUTTON, INPUT_PULLUP);
  Serial.begin(115200);
  Serial.println("Turn until steady, then press");
}

void loop() {
  int reading = analogRead(KNOB);   // 0 to 1023
  long hz10 = map(reading, 0, 1023, MIN_HZ * 10L, MAX_HZ * 10L);
  unsigned long half = 5000000UL / hz10;   // half a cycle, in microseconds

  if (micros() - lastFlip >= half) {       // no delay(), so the button
    lastFlip = micros();                   // still works while it flickers
    lit = !lit;
    digitalWrite(LED, lit ? HIGH : LOW);
  }

  bool down = digitalRead(BUTTON) == LOW;
  if (down != wasDown && millis() - lastChange > 30) {
    lastChange = millis();
    wasDown = down;
    if (down) {
      Serial.print("fusion_hz,");
      Serial.println(hz10 / 10.0, 1);
    }
  }
}
`,
      *sim(io) {
        const p = io.p; let was = false; io.say('Turn until steady, then press');
        while (true) {
          const hz = Math.floor((p.MIN_HZ + io.analog('A0') / 1023 * (p.MAX_HZ - p.MIN_HZ)) * 10) / 10;
          io.out('D9', 1, .5); io.status('Pin 9 is set to ' + hz.toFixed(1) + ' Hz. Drawn steady here, because a screen cannot show this fairly.');
          const down = io.low('D2'); if (down && !was) io.say('fusion_hz,' + hz.toFixed(1)); was = down; yield;
        }
      },
      metric: { key: 'fusion_hz', label: 'Recorded rate', unit: 'Hz' },
      idea: ['A knob is a voltage divider', 'Inside the knob, a track of about 10 k runs between the outer legs. The middle leg taps it somewhere along the way, so its voltage slides between 5 V and 0 V. analogRead turns that voltage into a number from 0 to 1023.'],
      clinic: ['What it measures', 'The critical flicker fusion threshold is the rate at which flicker blends into steady light. It has been used as an index of arousal and fatigue. It also shifts with brightness, size and where you look, so keep those the same between runs.'],
      more: 'On the real board, approach the threshold from below and then from above, five times each. The gap between the two sets shows why the method of limits uses both directions.'
    },
    {
      id: 'sequence-span', name: 'Sequence span', outs: ['D9', 'D10', 'D11', 'D12', 'D8'], pull: ['D2', 'D3', 'D4', 'D5'],
      brief: 'Watch four lights play a sequence, then repeat it on four buttons. The capstone uses everything so far, four times over.',
      start: [],
      steps: [
        { text: 'Wire GND to the top blue rail, and link it to the bottom one at column 30.', parts: SPAN_G },
        { text: 'Build four lights on pins 9 to 12. Each gets a wire, a resistor and an LED.', parts: SPAN_L, c: [0, 1, 2, 3] },
        { text: 'Add four buttons on pins 2 to 5. The far side of each goes to ground.', parts: SPAN_B, c: [4, 5, 6, 7] },
        { text: 'Add the buzzer on pin 8.', parts: SPAN_Z, c: 8 }],
      ref: [...SPAN_G, ...SPAN_L, ...SPAN_B, ...SPAN_Z],
      checks: [...[9, 10, 11, 12].map(n => chk.led('D' + n, ['D9', 'D10', 'D11', 'D12'])), ...[2, 3, 4, 5].map(n => chk.btn('D' + n)), chk.buz('D8')],
      params: { START_LENGTH: [2, 1, 8], SHOW_MS: [500, 300, 1500], GAP_MS: [250, 200, 1000] },
      code: `const int LEDS[4]    = {9, 10, 11, 12};
const int BUTTONS[4] = {2, 3, 4, 5};
const int TONES[4]   = {262, 330, 392, 523};
const int BUZZER = 8;
const int START_LENGTH = {{START_LENGTH}};
const int SHOW_MS = {{SHOW_MS}};       // how long each light shows
const int GAP_MS = {{GAP_MS}};        // pause between lights
const int MAX_LENGTH = 20;

int sequence[MAX_LENGTH];

void setup() {
  for (int i = 0; i < 4; i++) {     // one loop sets up all four pairs
    pinMode(LEDS[i], OUTPUT);
    pinMode(BUTTONS[i], INPUT_PULLUP);
  }
  pinMode(BUZZER, OUTPUT);
  Serial.begin(115200);
  randomSeed(analogRead(A5));
}

int waitForButton() {               // returns 0, 1, 2 or 3
  while (true) {
    for (int i = 0; i < 4; i++) {
      if (digitalRead(BUTTONS[i]) == LOW) return i;
    }
  }
}

int readPress() {                   // lights up while the button is held
  int i = waitForButton();
  digitalWrite(LEDS[i], HIGH);
  tone(BUZZER, TONES[i]);
  while (digitalRead(BUTTONS[i]) == LOW) {}
  noTone(BUZZER);
  digitalWrite(LEDS[i], LOW);
  delay(30);
  return i;
}

void show(int i) {
  digitalWrite(LEDS[i], HIGH);
  tone(BUZZER, TONES[i]);
  delay(SHOW_MS);
  noTone(BUZZER);
  digitalWrite(LEDS[i], LOW);
  delay(GAP_MS);
}

void loop() {
  Serial.println("Press any button to start");
  readPress();

  int length = START_LENGTH;
  int best = 0;
  int fails = 0;

  while (fails < 2 && length <= MAX_LENGTH) {   // two misses at one length ends it
    delay(1000);
    for (int n = 0; n < length; n++) {
      sequence[n] = random(4);
      show(sequence[n]);
    }
    bool right = true;
    for (int n = 0; n < length && right; n++) {
      if (readPress() != sequence[n]) right = false;
    }
    Serial.print(right ? "right," : "wrong,");
    Serial.println(length);
    if (right) {
      best = length;
      length++;
      fails = 0;
    } else {
      fails++;
      tone(BUZZER, 150, 400);
      delay(500);
    }
  }
  Serial.print("span,");
  Serial.println(best);
}
`,
      *sim(io) {
        const p = io.p, L = ['D9', 'D10', 'D11', 'D12'], B = ['D2', 'D3', 'D4', 'D5'], T = [262, 330, 392, 523];
        function* read() {
          let i; while ((i = B.findIndex(b => io.low(b))) < 0) yield;
          io.out(L[i], 1); io.tone(T[i]); while (io.low(B[i])) yield; io.noTone(); io.out(L[i], 0); yield* wait(io, 30); return i;
        }
        while (true) {
          io.say('Press any button to start'); io.status('Press any button, or keys 1 to 4, to start.'); yield* read();
          let len = p.START_LENGTH, best = 0, fails = 0;
          while (fails < 2 && len <= 20) {
            io.status('Watch: ' + len + (len === 1 ? ' light.' : ' lights.')); yield* wait(io, 1000);
            const seq = [];
            for (let n = 0; n < len; n++) { const s = rnd(0, 4); seq.push(s); io.out(L[s], 1); io.tone(T[s]); yield* wait(io, p.SHOW_MS); io.noTone(); io.out(L[s], 0); yield* wait(io, p.GAP_MS); }
            let right = true;
            for (let n = 0; n < len && right; n++) { io.status('Your turn: ' + (n + 1) + ' of ' + len + '. Use the buttons or keys 1 to 4.'); if ((yield* read()) !== seq[n]) right = false; }
            io.say((right ? 'right,' : 'wrong,') + len);
            if (right) { best = len++; fails = 0; } else { fails++; io.tone(150, 400); io.status('Not that one.'); yield* wait(io, 500); }
          }
          io.say('span,' + best);
        }
      },
      metric: { key: 'span', label: 'Longest sequence', unit: 'lights', count: { right: 'Sequences right', wrong: 'Sequences wrong' } },
      idea: ['Arrays keep big builds small', 'Four lights and four buttons are one circuit repeated. The sketch stores the pin numbers in lists and loops over them, so the wiring pattern and the code pattern match. If one copy fails, compare it with the copy beside it.'],
      clinic: ['What it measures', 'This is a relative of the Corsi block task, which uses nine blocks at fixed positions. With four lights, sequences repeat positions and are easier to put into words, so a span here is not a Corsi span.'],
      more: 'Make a backward version: compare each press with sequence[length - 1 - n]. Then run it with the buzzer unplugged and see whether the tones were helping.'
    }
  ];

  const by = id => M.find(m => m.id === id), swap = (parts, i, p) => parts.map((q, k) => k === i ? p : q);
  const C = [
    { id: 'dark-light', name: 'Dark light', base: 'stimulus-light', start: swap(LIGHT, 1, led('T-9', 'j9')),
      brief: 'The stimulus light never comes on. The wiring looks complete and pin 9 is at 5 volts.',
      clues: ['Measure across the LED with the red probe in column 9 and the black probe in the blue rail. Nearly the full 5 volts sits there, so nothing is flowing.', 'An LED conducts in one direction only. Look at which leg faces the resistor. The long leg is marked + on the board.'],
      dx: 'The LED was reversed. Almost all 5 volts sat across it and no current flowed. A few seconds backwards at 5 volts rarely harms an LED, so flipping it is a fair first test.' },
    { id: 'faint-light', name: 'Faint light', base: 'stimulus-light', start: swap(LIGHT, 0, r('h5', 'h9', 10000)),
      brief: 'The light works, but people in a bright room say they cannot see it.',
      clues: ['Read the LED current under the board. A healthy value is about 12 mA.', 'Select the resistor and read its colour bands. Compare the third band with the one in Stimulus light.'],
      dx: 'A 10 k resistor was in place of a 220 ohm one. They differ by the coloured bands: brown, black, orange for 10 k; red, red, brown for 220. The current was about a fortieth of what it should be.' },
    { id: 'always-early', name: 'Always early', base: 'reaction-time', start: swap([...LIGHT, ...BUTTON], 6, w('b14', 'B-16')),
      brief: 'The reaction timer hangs as soon as it starts, as if the button were held down. Nobody is touching it.',
      clues: ['Measure pin 2 against GND without pressing. It should rest near 5 volts.', 'Each side of the button is already joined across the gap. Find where the GND wire lands, and hover over that column to see what it is joined to.'],
      dx: 'The ground wire shared a column with the pin 2 wire, so pin 2 was grounded all the time. The two wires have to be on opposite sides of the switch.' },
    { id: 'never-responds', name: 'Never responds', base: 'reaction-time', start: swap([...LIGHT, ...BUTTON], 6, w('a16', 'B+16')),
      brief: 'The light comes on every trial, and every trial is recorded as a lapse. The person swears they are pressing.',
      clues: ['Hold the button down and measure pin 2 against GND. It never drops.', 'Follow the wire from the far side of the button. Which rail is it in, and does anything else use that rail?'],
      dx: 'The button’s ground wire was in the red rail, and nothing connected that rail to anything. A rail has no voltage of its own until a wire gives it one.' },
    { id: 'stuck-knob', name: 'Stuck knob', base: 'flicker-fusion', start: swap([...LIGHT, ...BUTTON, ...KNOB], 10, w('A0', 'b26')),
      brief: 'The flicker rate is stuck at maximum. Turning the knob from end to end changes nothing.',
      clues: ['Turn the knob and watch the A0 reading. Then measure all three legs of the knob.', 'Only one leg changes voltage as you turn. That is the one A0 needs.'],
      dx: 'A0 was on the outer leg with the 5V wire, so it always read 1023. Only the middle leg slides along the track.' },
    { id: 'hidden-lesion', name: 'Hidden lesion', base: 'go-no-go', start: swap([...LIGHT, ...BUTTON, ...GREEN], 3, { ...LIGHT[3], dead: true }),
      brief: 'One of the two lights is dead. Every part is the right part, in the right hole, the right way round.',
      clues: ['Looking will not find this one. Follow the voltage: put the black probe on GND and walk the red probe along the dead light’s path from pin 9.', 'A good wire has the same voltage at both ends. Test both ends of each one.'],
      dx: 'The jumper from pin 9 was broken inside its insulation, with 5 volts at one end and nothing at the other. It happens with cheap jumpers. Halving the path with a meter finds it faster than rebuilding.' }
  ].map(c => { const b = by(c.base); return { ...c, isCase: true, outs: b.outs, pull: b.pull, checks: b.checks, ref: b.ref, sim: b.sim, code: b.code, params: b.params, metric: b.metric, baseName: b.name }; });

  const fill = (m, vals) => m.code.replace(/\{\{(\w+)\}\}/g, (_, k) => vals[k]);
  const Mis = { kit: { w, r, led, btn, wait, press, release, rnd, WAIT_FNS, LIGHT, BUTTON, GREEN, KNOB, SPAN_G, SPAN_L, SPAN_B, SPAN_Z, chk }, M, C, fill, defaults: m => Object.fromEntries(Object.entries(m.params).map(([k, v]) => [k, v[0]])) };
  if (typeof module !== 'undefined') module.exports = Mis; else root.Mis = Mis;
})(this);
