// Fun builds: beginner projects that are not brain tasks. Same shape as missions.js.
(function (root) {
  const Mis = typeof module !== 'undefined' ? require('./missions.js') : root.Mis, Eng = typeof module !== 'undefined' ? require('./engine.js') : root.Eng;
  const { w, r, led, btn, wait, press, release, rnd, WAIT_FNS, LIGHT, BUTTON, GREEN, KNOB, SPAN_G, SPAN_B, SPAN_Z, chk } = Mis.kit;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), map = (v, a, b, c, d) => Math.trunc((v - a) * (d - c) / (b - a)) + c;

  const lamp = (pin, c, color) => [w(pin, 'j' + c), r('h' + c, 'h' + (c + 3)), led('j' + (c + 3), 'T-' + (c + 3), color)];
  const button = (pin, c) => [btn('e' + c), w(pin, 'a' + c), w('a' + (c + 2), 'B-' + (c + 2))];
  const GND = [w('GND3', 'T-1')], LINK = [w('T-30', 'B-30')], LINK2 = [w('T-2', 'B-2')];
  const EYE = [{ t: 'ldr', a: 'c16', b: 'c19' }, w('5V', 'a16')], EYE2 = [r('b19', 'b23', 10000), w('a23', 'B-23')], EYE3 = [w('A0', 'a19')];
  const NIGHT = [r('h5', 'h9'), led('j9', 'T-9', 'yellow'), w('D9', 'i5')];
  const BUZ = [{ t: 'buz', a: 'c28', b: 'c30' }, w('D8', 'a28'), w('a30', 'B-30')];

  const F = [
    {
      id: 'night-light', name: 'Night light', outs: ['D9'], pull: [], start: [],
      brief: 'A lamp that comes on by itself as the room gets dark. A light sensor does the watching.',
      steps: [
        { text: 'Wire GND to the top blue rail, then link the two blue rails at column 2.', parts: [...GND, ...LINK2], why: 'Current has to get back to the Arduino. Turning both blue rails into ground gives every part a return path close by.' },
        { text: 'Build the lamp: a resistor from h5 to h9, a yellow LED from j9 to the blue rail, and a wire from pin 9.', parts: NIGHT, c: 0, why: 'The resistor keeps the LED under its 20 mA limit. Pin 9 has a ~ mark, which means it can fade a light as well as switch it.' },
        { text: 'Put the light sensor in c16 and c19, and wire 5V to column 16.', parts: EYE, c: 1, why: 'The sensor is a resistor that drops from about 100 k in the dark to under 1 k in bright light. 5V gives it something to work on.' },
        { text: 'Run a 10 k resistor from b19 to b23, then wire column 23 to the bottom blue rail.', parts: EYE2, c: 1, why: 'An Arduino pin measures voltage and cannot measure resistance. Two resistors in a row share out the 5 volts, so the point between them rises and falls with the light.' },
        { text: 'Wire A0 to column 19, where the sensor and resistor meet.', parts: EYE3, c: 1, why: 'This is the point that moves. A0 is an analog pin, so it can report how high it is, from 0 to 1023.' }],
      ref: [...GND, ...LINK2, ...NIGHT, ...EYE, ...EYE2, ...EYE3], checks: [chk.led('D9', ['D9']), chk.ldr('A0')],
      params: { DARK: [250, 50, 450], BRIGHT: [650, 500, 950] },
      code: `const int LAMP = 9;
const int SENSOR = A0;
const int DARK = {{DARK}};      // at or below this, lamp fully on
const int BRIGHT = {{BRIGHT}};    // at or above this, lamp off

void setup() {
  pinMode(LAMP, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  int light = analogRead(SENSOR);               // 0 to 1023
  int level = map(light, DARK, BRIGHT, 255, 0); // darker room, brighter lamp
  level = constrain(level, 0, 255);
  analogWrite(LAMP, level);

  Serial.println(light);
  delay(100);
}
`,
      explain: [
        ['const int LAMP', 'const int BRIGHT', 'Names for pins and settings. Naming them once at the top means you change one line, not ten, when you move a wire.'],
        ['void setup', 'Serial.begin', 'Runs once at power-up. It makes pin 9 an output and opens the text link to your computer.'],
        ['int light', 'int light', 'Measures the voltage on A0 and turns it into a number. 0 is 0 volts and 1023 is 5 volts.'],
        ['int level', 'level = constrain', 'map() slides the reading from one scale to another. The scale is flipped, so a low reading gives a high lamp level. constrain() stops the result going past 0 or 255.'],
        ['analogWrite', 'analogWrite', 'Sets the brightness. The pin switches on and off very fast, and level sets how much of the time it is on.'],
        ['Serial.println(light)', 'delay', 'Prints the reading so you can pick good settings, then waits a tenth of a second before measuring again.']],
      *sim(io) {
        const p = io.p;
        while (true) {
          const L = io.analog('A0'), v = clamp(map(L, p.DARK, p.BRIGHT, 255, 0), 0, 255);
          io.out('D9', v ? 1 : 0, v / 255); io.say(String(L)); io.status('Slide the light under the board. Reading ' + L + ', lamp at ' + Math.round(v / 2.55) + '%.'); yield* wait(io, 100);
        }
      },
      plot: 'Light reading', serialNote: 'Each line is one light reading. In the Arduino IDE, Tools then Serial Plotter draws the same moving graph from your real sensor.',
      idea: ['Turning light into a voltage', 'The sensor and the 10 k resistor split 5 volts between them. In bright light the sensor’s resistance is small, so most of the voltage appears across the 10 k resistor, and A0 reads high. This pairing is a voltage divider, and it is how most simple sensors talk to an Arduino.'],
      clinic: ['Where you have met it', 'Street lamps, phone screens that dim at night and garden lights all use this loop: sense, compare, act. Two settings, DARK and BRIGHT, let the lamp fade gently. With one setting it would snap on and off at dusk.'],
      more: 'Your room is not mine. Read the numbers with the sensor open and covered, then set DARK and BRIGHT to suit. Point the lamp at the sensor and see what goes wrong.'
    },
    {
      id: 'traffic-light', name: 'Traffic light', outs: ['D11', 'D10', 'D9'], pull: ['D2'], start: [],
      brief: 'Red, yellow and green, with a crossing button. Press it and the lights change in the right order.',
      steps: [
        { text: 'Wire GND to the top blue rail, then link the blue rails at column 30.', parts: [...GND, ...LINK], why: 'Three lights and a button all need a way back to ground. The rails let them share one wire to the Arduino.' },
        { text: 'Build the red light on pin 11: wire to j5, resistor h5 to h8, LED from j8 to the blue rail.', parts: lamp('D11', 5, 'red'), c: 0, why: 'Current leaves pin 11, passes the resistor and the LED, and returns through the rail. Every light on this board repeats that route.' },
        { text: 'Build the yellow light the same way on pin 10, columns 12 to 15.', parts: lamp('D10', 12, 'yellow'), c: 1, why: 'A light needs its own pin if the program is to switch it alone. It needs its own resistor so the lights do not compete for current.' },
        { text: 'Build the green light on pin 9, columns 19 to 22.', parts: lamp('D9', 19, 'green'), c: 2, why: 'This is the same circuit a third time. Repeating a pattern you trust is how bigger projects get built.' },
        { text: 'Add the crossing button at columns 25 and 27, with pin 2 on one side and ground on the other.', parts: button('D2', 25), c: 3, why: 'Pressing it joins pin 2 to ground. The pin rests at 5 volts through a resistor inside the chip, so the program sees it drop from HIGH to LOW.' }],
      ref: [...GND, ...LINK, ...lamp('D11', 5, 'red'), ...lamp('D10', 12, 'yellow'), ...lamp('D9', 19, 'green'), ...button('D2', 25)],
      checks: [...['D11', 'D10', 'D9'].map(p => chk.led(p, ['D11', 'D10', 'D9'])), chk.btn('D2')],
      params: { MIN_GREEN: [3000, 500, 20000], YELLOW_MS: [2000, 500, 10000], RED_MS: [5000, 1000, 30000] },
      code: `const int RED = 11;
const int YELLOW = 10;
const int GREEN = 9;
const int BUTTON = 2;
const int MIN_GREEN = {{MIN_GREEN}};     // cars get at least this long, ms
const int YELLOW_MS = {{YELLOW_MS}};
const int RED_MS = {{RED_MS}};

void show(int light) {           // one light on, the others off
  digitalWrite(RED, light == RED);
  digitalWrite(YELLOW, light == YELLOW);
  digitalWrite(GREEN, light == GREEN);
}

void setup() {
  pinMode(RED, OUTPUT);
  pinMode(YELLOW, OUTPUT);
  pinMode(GREEN, OUTPUT);
  pinMode(BUTTON, INPUT_PULLUP);
  Serial.begin(115200);
}

void loop() {
  show(GREEN);
  Serial.println("Green: cars go");
  bool asked = false;
  unsigned long start = millis();
  while (!asked || millis() - start < (unsigned long)MIN_GREEN) {
    if (digitalRead(BUTTON) == LOW && !asked) {
      asked = true;
      Serial.println("Button pressed: please wait");
    }
  }

  show(YELLOW);
  Serial.println("Yellow: slow down");
  delay(YELLOW_MS);

  show(RED);
  Serial.println("Red: people cross");
  delay(RED_MS);
}
`,
      explain: [
        ['const int RED', 'const int RED_MS', 'Which pin is which, and how long each stage lasts in milliseconds. 1000 is one second.'],
        ['void show', 'digitalWrite(GREEN', 'A function you name yourself. show(RED) lights red and turns the other two off, so two lights can never be on together by accident.'],
        ['void setup', 'Serial.begin', 'Sets three pins to push voltage out and one to listen. INPUT_PULLUP keeps the button pin at 5 volts until someone presses.'],
        ['show(GREEN)', 'unsigned long start', 'Green comes on, and the program notes the time. asked starts as false because nobody has pressed yet.'],
        ['while (!asked', 'Button pressed', 'Stays here until two things are true: someone has pressed, and green has lasted long enough. It checks the button thousands of times a second.'],
        ['show(YELLOW)', 'delay(RED_MS)', 'Yellow, then red, each for a set time. Then loop() starts again from the top, which brings green back.']],
      *sim(io) {
        const p = io.p, show = on => ['D11', 'D10', 'D9'].forEach(x => io.out(x, x === on ? 1 : 0));
        while (true) {
          show('D9'); io.say('Green: cars go'); let asked = false; const t = io.now;
          while (!asked || io.now - t < p.MIN_GREEN) { if (!asked && io.low('D2')) { asked = true; io.say('Button pressed: please wait'); } io.status(asked ? 'You are in the queue.' : 'Green. Press the button on the board, or the space bar, to cross.'); yield; }
          show('D10'); io.say('Yellow: slow down'); io.status('Yellow. Cars are slowing down.'); yield* wait(io, p.YELLOW_MS);
          show('D11'); io.say('Red: people cross'); io.status('Red for cars. Cross now.'); yield* wait(io, p.RED_MS);
        }
      },
      serialNote: 'The sketch says what it is doing at each stage. When a build misbehaves, messages like these show you how far the program got.',
      idea: ['A program can remember where it is', 'The lights always go green, yellow, red. Each stage has one way in and one way out, which engineers call a state machine. The variable called asked is its memory: it holds the press until the lights are ready to act on it.'],
      clinic: ['Where you have met it', 'Washing machines, lifts and microwave ovens work the same way. They step through stages and wait for a button, a timer or a sensor before moving on.'],
      more: 'Press the button while the light is red and nothing happens, because delay() stops the program listening. Swap the red delay for a loop like the green one so an early press counts.'
    },
    {
      id: 'pocket-piano', name: 'Pocket piano', outs: ['D8'], pull: ['D2', 'D3', 'D4', 'D5'], start: [],
      brief: 'Four buttons, four notes and a buzzer. It is enough to play a real tune.',
      steps: [
        { text: 'Wire GND to the top blue rail, then link the blue rails at column 30.', parts: SPAN_G, why: 'Every key works by connecting a pin to ground, so ground has to run the length of the board.' },
        { text: 'Add four buttons, with pins 2 to 5 on their left sides and ground on their right.', parts: SPAN_B, c: [0, 1, 2, 3], why: 'Each key gets its own pin so the program can tell them apart. All four share one ground.' },
        { text: 'Add the buzzer at c27 and c29, between pin 8 and ground.', parts: SPAN_Z, c: 4, why: 'Inside the buzzer is a thin disc that bends when voltage is applied. Switch the voltage on and off 262 times a second and you hear middle C.' }],
      ref: [...SPAN_G, ...SPAN_B, ...SPAN_Z], checks: [...[2, 3, 4, 5].map(n => chk.btn('D' + n)), chk.buz('D8')],
      params: { NOTE_1: [262, 100, 2000], NOTE_2: [294, 100, 2000], NOTE_3: [330, 100, 2000], NOTE_4: [392, 100, 2000] },
      code: `const int KEYS[4] = {2, 3, 4, 5};
const int BUZZER = 8;
const int NOTES[4] = {
  {{NOTE_1}},    // C, in hertz
  {{NOTE_2}},    // D
  {{NOTE_3}},    // E
  {{NOTE_4}}     // G
};
int playing = -1;                  // -1 means silence

void setup() {
  for (int i = 0; i < 4; i++) {
    pinMode(KEYS[i], INPUT_PULLUP);
  }
  pinMode(BUZZER, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  int pressed = -1;
  for (int i = 0; i < 4; i++) {    // look at each key in turn
    if (digitalRead(KEYS[i]) == LOW) pressed = i;
  }

  if (pressed != playing) {        // only act when something changes
    playing = pressed;
    if (playing >= 0) {
      tone(BUZZER, NOTES[playing]);
      Serial.println(NOTES[playing]);
    } else {
      noTone(BUZZER);
    }
  }
  delay(10);
}
`,
      explain: [
        ['const int KEYS', '};', 'Two lists. Key 0 goes with note 0, key 1 with note 1, and so on. Lists count from 0.'],
        ['int playing', 'int playing', 'Remembers which note is sounding, so the program can tell when that changes.'],
        ['void setup', 'Serial.begin', 'The for loop repeats one line four times, with i going 0, 1, 2, 3. It saves writing pinMode four times.'],
        ['int pressed', 'pressed = i', 'Looks at all four keys. A pressed key reads LOW because it joins its pin to ground.'],
        ['if (pressed != playing)', 'noTone', 'Starts a note when a key goes down and stops it when the key comes up. Without this test the note would restart a hundred times a second.'],
        ['delay(10)', 'delay(10)', 'A short pause that hides contact bounce, the tiny chatter as a switch closes.']],
      *sim(io) {
        const N = [io.p.NOTE_1, io.p.NOTE_2, io.p.NOTE_3, io.p.NOTE_4], K = ['D2', 'D3', 'D4', 'D5']; let was = -1;
        while (true) {
          let k = -1; K.forEach((x, i) => { if (io.low(x)) k = i; });
          io.status('Play with the buttons or keys 1 to 4. Try 3 2 1 2 3 3 3.');
          if (k !== was) { was = k; if (k >= 0) { io.tone(N[k]); io.say(String(N[k])); } else io.noTone(); }
          yield;
        }
      },
      serialNote: 'Each line is the frequency of the note you played, in hertz. Hertz means times per second.',
      idea: ['Pitch is speed', 'tone() flips the pin between 5 volts and 0. Each flip bends the disc in the buzzer and pushes the air. More flips a second sound higher, and doubling the number moves you up exactly one octave.'],
      clinic: ['Where you have met it', 'Doorbells, microwave beeps and early video games made sound this way, with one square wave at a time. That is why holding two keys here gives you one note, not a chord.'],
      more: 'Those keys play 3 2 1 2 3 3 3, 2 2 2, 3 4 4. Do you know the tune? Then set the notes to 262, 330, 392 and 523 and play them as a rising chord.'
    },
    {
      id: 'light-theremin', name: 'Light theremin', outs: ['D8'], pull: [], start: [],
      brief: 'An instrument you play without touching. Wave your hand over the sensor and the pitch follows.',
      steps: [
        { text: 'Wire GND to the top blue rail, then link the two blue rails at column 2.', parts: [...GND, ...LINK2], why: 'Both the sensor and the buzzer finish at ground, so set that up first.' },
        { text: 'Put the light sensor in c16 and c19, and wire 5V to column 16.', parts: EYE, c: 0, why: 'Your hand will shade this part. Less light raises its resistance.' },
        { text: 'Run a 10 k resistor from b19 to b23, then wire column 23 to the bottom blue rail.', parts: EYE2, c: 0, why: 'The resistor and sensor share out the 5 volts. Without the resistor, A0 would sit near 5 volts whatever your hand did.' },
        { text: 'Wire A0 to column 19.', parts: EYE3, c: 0, why: 'A0 listens to the point between the two, which is where the voltage moves.' },
        { text: 'Add the buzzer at c28 and c30, between pin 8 and ground.', parts: BUZ, c: 1, why: 'Sensor in, sound out. The program in the middle decides how one turns into the other.' }],
      ref: [...GND, ...LINK2, ...EYE, ...EYE2, ...EYE3, ...BUZ], checks: [chk.ldr('A0'), chk.buz('D8')],
      params: { LOW_NOTE: [120, 60, 500], HIGH_NOTE: [1200, 600, 3000], LEARN_S: [5, 2, 15] },
      code: `const int SENSOR = A0;
const int BUZZER = 8;
const int LOW_NOTE = {{LOW_NOTE}};       // pitch in the dark, hertz
const int HIGH_NOTE = {{HIGH_NOTE}};     // pitch in full light
const int LEARN_S = {{LEARN_S}};          // seconds spent learning the room

int darkest = 1023;
int brightest = 0;

void setup() {
  pinMode(BUZZER, OUTPUT);
  Serial.begin(115200);
  Serial.println("Cover and uncover the sensor");

  unsigned long start = millis();
  while (millis() - start < LEARN_S * 1000UL) {
    int light = analogRead(SENSOR);
    if (light < darkest) darkest = light;
    if (light > brightest) brightest = light;
  }
  if (brightest - darkest < 50) {   // nothing moved, so use the full scale
    darkest = 0;
    brightest = 1023;
  }
  Serial.println("Play");
}

void loop() {
  int light = constrain(analogRead(SENSOR), darkest, brightest);
  int pitch = map(light, darkest, brightest, LOW_NOTE, HIGH_NOTE);
  tone(BUZZER, pitch);
  Serial.println(light);
  delay(30);
}
`,
      explain: [
        ['const int SENSOR', 'const int LEARN_S', 'Pins, the lowest and highest pitch, and how long to spend learning the room.'],
        ['int darkest', 'int brightest', 'These start the wrong way round on purpose. Any real reading will be below 1023 and above 0, so the first one replaces both.'],
        ['unsigned long start', 'brightest = light', 'For a few seconds the program only watches, and keeps the lowest and highest readings it sees. This is calibration.'],
        ['if (brightest - darkest', 'brightest = 1023', 'A safety net. If the light never changed, the scale would be useless, so it falls back to the full range.'],
        ['int light = constrain', 'int pitch', 'Holds the reading inside the learned range, then stretches that range across the notes you chose.'],
        ['tone(BUZZER', 'delay(30)', 'Plays the pitch and measures again 33 times a second, which is fast enough to sound like a smooth slide.']],
      *sim(io) {
        const p = io.p; let lo = 1023, hi = 0; io.say('Cover and uncover the sensor'); const end = io.now + p.LEARN_S * 1000;
        while (io.now < end) { const v = io.analog('A0'); lo = Math.min(lo, v); hi = Math.max(hi, v); io.status('Learning the room for ' + Math.ceil((end - io.now) / 1000) + ' s. Sweep the light slider from end to end.'); yield; }
        if (hi - lo < 50) { lo = 0; hi = 1023; } io.say('Play');
        while (true) { const v = clamp(io.analog('A0'), lo, hi), f = map(v, lo, hi, p.LOW_NOTE, p.HIGH_NOTE); io.tone(f); io.say(String(v)); io.status('Slide the light to play. ' + f + ' Hz.'); yield* wait(io, 30); }
      },
      plot: 'Light reading', serialNote: 'The graph is your hand moving. On the real board, open Tools then Serial Plotter to watch it.',
      idea: ['Teach it the room first', 'Raw readings depend on the lamp, the window and the sensor you happened to pick. So the sketch spends its first seconds finding the darkest and brightest values here and now, and scales everything between them. That is calibration, and nearly every sensor project needs it.'],
      clinic: ['Where you have met it', 'The original theremin of the 1920s sensed hands with radio antennas, not light. Phones that ask you to wave them in a figure of eight to fix the compass are calibrating too.'],
      more: 'Make it play real notes. Put the piano’s frequencies in a list and choose from it with map(light, darkest, brightest, 0, 3).'
    },
    {
      id: 'safe-cracker', name: 'Safe cracker', outs: ['D9', 'D10', 'D8'], pull: ['D2'], start: [...LIGHT, ...BUTTON],
      brief: 'A hidden combination, a dial and a lamp that glows as you get warmer. Find three numbers to open the safe.',
      steps: [
        { text: 'Add the green “open” light on pin 10: resistor h20 to h24, LED from j24, wire to i20.', parts: GREEN, c: 1, why: 'The red light is already on pin 9 as your hint lamp. A second pin lets the program announce a win separately.' },
        { text: 'Put the knob in row e at columns 22, 24 and 26. Wire 5V to 26 and column 22 to ground.', parts: [KNOB[0], KNOB[1], KNOB[3]], c: 2, why: 'With 5 volts at one end of its track and ground at the other, every position in between has its own voltage.' },
        { text: 'Wire A0 to the middle leg, column 24.', parts: [KNOB[2]], c: 2, why: 'The middle leg touches the track wherever you have turned it to. A0 reads that spot as a number, and the number is your dial.' },
        { text: 'Add the buzzer at c28 and c30, between pin 8 and ground.', parts: BUZ, c: 4, why: 'Sound tells you whether a guess was right while your eyes stay on the lamp.' }],
      ref: [...LIGHT, ...BUTTON, ...GREEN, ...KNOB, ...BUZ], checks: [chk.led('D9', ['D9', 'D10', 'D8']), chk.led('D10', ['D9', 'D10', 'D8']), chk.pot('A0'), chk.btn('D2'), chk.buz('D8')],
      params: { NUMBERS: [3, 1, 8], TOLERANCE: [3, 0, 10], HINT_RANGE: [20, 5, 60] },
      code: `const int HINT = 9;                 // glows as you get close
const int OPEN = 10;
const int BUTTON = 2;
const int KNOB = A0;
const int BUZZER = 8;
const int NUMBERS = {{NUMBERS}};          // how many to find
const int TOLERANCE = {{TOLERANCE}};        // how close counts as right
const int HINT_RANGE = {{HINT_RANGE}};      // how far away the glow begins

${WAIT_FNS}
int readDial() {
  return map(analogRead(KNOB), 0, 1023, 0, 99);
}

void setup() {
  pinMode(HINT, OUTPUT);
  pinMode(OPEN, OUTPUT);
  pinMode(BUZZER, OUTPUT);
  pinMode(BUTTON, INPUT_PULLUP);
  Serial.begin(115200);
  randomSeed(analogRead(A5));
}

void loop() {
  Serial.println("Press the button to start");
  waitForPress();
  waitForRelease();
  unsigned long start = millis();

  for (int n = 1; n <= NUMBERS; n++) {
    int secret = random(5, 95);
    bool found = false;
    while (!found) {
      int gap = abs(readDial() - secret);
      int glow = constrain(map(gap, 0, HINT_RANGE, 255, 0), 0, 255);
      analogWrite(HINT, glow);
      if (digitalRead(BUTTON) == LOW) {
        found = gap <= TOLERANCE;
        if (found) tone(BUZZER, 600 + n * 200, 120);
        else tone(BUZZER, 150, 250);
        waitForRelease();
      }
    }
    Serial.print("found,");
    Serial.println(n);
  }

  analogWrite(HINT, 0);
  digitalWrite(OPEN, HIGH);
  Serial.print("seconds,");
  Serial.println((millis() - start) / 1000.0, 1);
  delay(3000);
  digitalWrite(OPEN, LOW);
}
`,
      explain: [
        ['const int HINT ', 'const int HINT_RANGE', 'Pins, then the rules of the game. Raise TOLERANCE to make it easier.'],
        ['void waitForPress', 'delay(30)', 'Two helpers. One waits for the button to go down and the other for it to come up, so one press counts once.'],
        ['int readDial', 'return map', 'Shrinks the 0 to 1023 reading into a dial marked 0 to 99.'],
        ['randomSeed', 'randomSeed', 'Computers cannot pick at random by themselves. Electrical noise on an empty pin gives a different starting point each time.'],
        ['int secret', 'analogWrite(HINT, glow)', 'Picks a number you cannot see, measures how far your dial is from it, and turns that distance into brightness. abs() drops the minus sign.'],
        ['if (digitalRead(BUTTON) == LOW) {', 'waitForRelease', 'When you press, it checks the distance. Close enough moves you on with a high beep. Too far gives a low buzz.'],
        ['analogWrite(HINT, 0)', 'digitalWrite(OPEN, LOW)', 'The safe opens. It prints your time, holds the green light for three seconds, and starts again.']],
      *sim(io) {
        const p = io.p, dial = () => map(io.analog('A0'), 0, 1023, 0, 99);
        while (true) {
          io.say('Press the button to start'); io.status('Press the button, or the space bar, to start.'); yield* press(io, 'D2'); yield* release(io, 'D2'); const t = io.now;
          for (let n = 1; n <= p.NUMBERS; n++) {
            const secret = rnd(5, 95); let found = false;
            while (!found) {
              const gap = Math.abs(dial() - secret), g = clamp(map(gap, 0, p.HINT_RANGE, 255, 0), 0, 255);
              io.out('D9', g ? 1 : 0, g / 255); io.status('Number ' + n + ' of ' + p.NUMBERS + '. Dial at ' + dial() + '. Turn the knob until the red lamp is brightest, then press.');
              if (io.low('D2')) { found = gap <= p.TOLERANCE; io.tone(found ? 600 + n * 200 : 150, found ? 120 : 250); yield* release(io, 'D2'); }
              yield;
            }
            io.say('found,' + n);
          }
          io.out('D9', 0); io.out('D10', 1); io.say('seconds,' + ((io.now - t) / 1000).toFixed(1)); io.status('Open! That took ' + ((io.now - t) / 1000).toFixed(1) + ' s.'); yield* wait(io, 3000); io.out('D10', 0);
        }
      },
      metric: { key: 'seconds', label: 'Time to crack', unit: 's' },
      idea: ['Feedback makes it playable', 'The knob gives the program a number and the lamp gives you one back. Each small turn changes the glow, so you can home in on the answer. Without that loop each guess would have about a 1 in 13 chance.'],
      clinic: ['Where you have met it', 'Parking sensors beep faster as you near a wall, and metal detectors rise in pitch over a coin. Both turn a distance into something you can follow without reading a number.'],
      more: 'Set HINT_RANGE to 8 for a much harder safe. Or swap the lamp for sound: make the buzzer’s pitch rise as you get closer.'
    },
    {
      id: 'quick-draw', name: 'Quick draw', outs: ['D9', 'D10', 'D11', 'D8'], pull: ['D2', 'D3'], start: [],
      brief: 'A duel for two. Wait for the yellow light, then hit your button first. Jump early and the point goes to your rival.',
      steps: [
        { text: 'Wire GND to the top blue rail, then link the blue rails at column 30.', parts: [...GND, ...LINK], why: 'One shared ground for everything on the board.' },
        { text: 'Build three lights: red on pin 9, yellow on pin 10 and blue on pin 11.', parts: [...lamp('D9', 5, 'red'), ...lamp('D10', 12, 'yellow'), ...lamp('D11', 19, 'blue')], c: [0, 1, 2], why: 'Red and blue show who won the round. Yellow is the signal to draw. Each has its own pin and its own resistor.' },
        { text: 'Add a button at each end: pin 2 for the red player, pin 3 for the blue player.', parts: [...button('D2', 2), ...button('D3', 23)], c: [3, 4], why: 'The two pins are read one after the other, a few millionths of a second apart. That is fair enough for human hands.' },
        { text: 'Add the buzzer at c27 and c29, between pin 8 and ground.', parts: SPAN_Z, c: 5, why: 'A beep with the yellow light means neither player has to stare at the board.' }],
      ref: [...GND, ...LINK, ...lamp('D9', 5, 'red'), ...lamp('D10', 12, 'yellow'), ...lamp('D11', 19, 'blue'), ...button('D2', 2), ...button('D3', 23), ...SPAN_Z],
      checks: [...['D9', 'D10', 'D11'].map(p => chk.led(p, ['D9', 'D10', 'D11'])), chk.btn('D2'), chk.btn('D3'), chk.buz('D8')],
      params: { WINS: [3, 1, 10], MIN_WAIT: [1500, 500, 5000], MAX_WAIT: [5000, 1500, 15000] },
      code: `const int BUTTONS[2] = {2, 3};
const int WIN_LIGHTS[2] = {9, 11};   // red player, blue player
const int DRAW = 10;
const int BUZZER = 8;
const int WINS = {{WINS}};              // points needed to win
const int MIN_WAIT = {{MIN_WAIT}};
const int MAX_WAIT = {{MAX_WAIT}};

int whoPressed() {                   // 0, 1, or -1 for nobody
  for (int i = 0; i < 2; i++) {
    if (digitalRead(BUTTONS[i]) == LOW) return i;
  }
  return -1;
}

void setup() {
  for (int i = 0; i < 2; i++) {
    pinMode(BUTTONS[i], INPUT_PULLUP);
    pinMode(WIN_LIGHTS[i], OUTPUT);
  }
  pinMode(DRAW, OUTPUT);
  pinMode(BUZZER, OUTPUT);
  Serial.begin(115200);
  randomSeed(analogRead(A5));
}

void loop() {
  int score[2] = {0, 0};
  Serial.println("New duel. Wait for yellow.");

  while (score[0] < WINS && score[1] < WINS) {
    while (whoPressed() >= 0) {}     // both hands off
    int winner = -1;
    unsigned long pause = random(MIN_WAIT, MAX_WAIT + 1);
    unsigned long start = millis();
    while (millis() - start < pause && winner < 0) {
      int early = whoPressed();
      if (early >= 0) {
        winner = 1 - early;          // the other player gets the point
        Serial.println("Too early");
      }
    }
    if (winner < 0) {
      digitalWrite(DRAW, HIGH);
      tone(BUZZER, 1000, 80);
      while (winner < 0) winner = whoPressed();
    }
    digitalWrite(DRAW, LOW);
    score[winner]++;
    Serial.print("point,");
    Serial.println(winner + 1);
    digitalWrite(WIN_LIGHTS[winner], HIGH);
    delay(1200);
    digitalWrite(WIN_LIGHTS[winner], LOW);
  }

  Serial.print("winner,");
  Serial.println(score[0] == WINS ? 1 : 2);
  tone(BUZZER, 784, 500);
  delay(3000);
}
`,
      explain: [
        ['const int BUTTONS', 'const int MAX_WAIT', 'Lists pair each player’s button with their light. Player 0 is red and player 1 is blue.'],
        ['int whoPressed', 'return -1', 'A question the rest of the program can ask. It answers with a player number, or -1 if nobody is pressing.'],
        ['void setup', 'randomSeed', 'Sets the pins, then uses noise on an empty pin so the waits differ every time you switch on.'],
        ['int score', 'while (whoPressed', 'Both scores start at zero. Each round waits until both hands are off the buttons.'],
        ['int winner', 'Too early', 'A random wait. Pressing during it hands the point to the other player: 1 - early turns 0 into 1 and 1 into 0.'],
        ['if (winner < 0) {', 'while (winner < 0) winner', 'Yellow and a beep. Then it asks who pressed, over and over, until someone has.'],
        ['score[winner]++', 'digitalWrite(WIN_LIGHTS[winner], LOW)', '++ adds one. The winner’s light shows for just over a second.']],
      *sim(io) {
        const p = io.p, W = ['D9', 'D11'], who = () => io.low('D2') ? 0 : io.low('D3') ? 1 : -1, nm = ['Red', 'Blue'];
        while (true) {
          const s = [0, 0]; io.say('New duel. Wait for yellow.');
          while (s[0] < p.WINS && s[1] < p.WINS) {
            io.status('Red ' + s[0] + ', blue ' + s[1] + '. Red presses key 1, blue presses key 2. Wait for yellow.');
            while (who() >= 0) yield; let win = -1; const end = io.now + rnd(p.MIN_WAIT, Math.max(p.MIN_WAIT, p.MAX_WAIT) + 1);
            while (io.now < end && win < 0) { const e = who(); if (e >= 0) { win = 1 - e; io.say('Too early'); } yield; }
            if (win < 0) { io.out('D10', 1); io.tone(1000, 80); io.status('Draw!'); while ((win = who()) < 0) yield; }
            io.out('D10', 0); s[win]++; io.say('point,' + (win + 1)); io.status(nm[win] + ' takes the point.'); io.out(W[win], 1); yield* wait(io, 1200); io.out(W[win], 0);
          }
          const c = s[0] >= p.WINS ? 0 : 1; io.say('winner,' + (c + 1)); io.tone(784, 500); io.status(nm[c] + ' wins the duel, ' + s[c] + ' to ' + s[1 - c] + '.'); yield* wait(io, 3000);
        }
      },
      serialNote: '“point,1” means red took the round and “point,2” means blue did.',
      idea: ['Why the wait is random', 'If yellow always came after three seconds, players would learn the rhythm and press on a guess. A random wait means you have to see the light first. The early-press rule then makes guessing costly.'],
      clinic: ['Where you have met it', 'Quiz-show buzzers lock out everyone after the first press, just as this does. Sprint races also randomise the gap before the gun and penalise false starts.'],
      more: 'Print the winner’s reaction time too: save millis() when yellow comes on and subtract it when someone presses.'
    }
  ];
  Mis.F = F; F.forEach(m => m.track = 'fun');
  if (typeof module !== 'undefined') module.exports = Mis;
})(this);
