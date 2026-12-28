// LED screen: two builds, one lesson, and the pixel editor they share.
// Loads after lessons.js and before app.js.
(function (root) {
  const node = typeof module !== 'undefined';
  const Mis = node ? require('./notes.js') : root.Mis, L = node ? require('./lessons.js') : root.Les;
  const { w, btn, press, release, wait, rnd, WAIT_FNS, BUTTON, KNOB, chk } = Mis.kit;
  const bits = n => (+n).toString(2).padStart(8, '0');

  const PICS = [
    ['Smile', [0b00111100, 0b01000010, 0b10100101, 0b10000001, 0b10100101, 0b10011001, 0b01000010, 0b00111100]],
    ['Heart', [0b00000000, 0b01100110, 0b11111111, 0b11111111, 0b11111111, 0b01111110, 0b00111100, 0b00011000]],
    ['Yours', [0b00011000, 0b00111100, 0b01111110, 0b11011011, 0b11111111, 0b00100100, 0b01011010, 0b10100101]]];
  const picVals = {}; PICS.forEach(([, p], i) => p.forEach((b, r) => picVals['P' + i + '_' + r] = b));

  const DRIVER = `void send(byte address, byte data) {   // one message to the screen's chip
  digitalWrite(CS, LOW);               // "listen, this is for you"
  shiftOut(DIN, CLK, MSBFIRST, address);
  shiftOut(DIN, CLK, MSBFIRST, data);
  digitalWrite(CS, HIGH);              // "that's all"
}
`;
  const WAKE = `  digitalWrite(CS, HIGH);
  send(0x0F, 0);                       // test mode off
  send(0x0B, 7);                       // use all 8 rows
  send(0x09, 0);                       // plain dots, not digits
  send(0x0A, BRIGHTNESS);
  send(0x0C, 1);                       // wake up`;
  const KIT = 'You need an 8×8 LED matrix module with a MAX7219 chip (five pins: VCC, GND, DIN, CS and CLK) and female-to-male jumper wires. Many bigger kits include one. The official Arduino Starter Kit has a text screen instead.';

  const SIGNAL = [w('D11', 'S-DIN'), w('D10', 'S-CS'), w('D13', 'S-CLK')];
  const SIG_WHY = 'DIN carries the picture, one bit at a time. CLK ticks to say “read the next bit now”. CS marks where each message starts and ends. Three wires control 64 lights.';
  const P1 = [w('5V', 'S-VCC'), w('GND1', 'S-GND')], P3 = [btn('e14'), w('D2', 'a14'), w('GND3', 'a16')];
  const G1 = [w('5V', 'B+1'), w('GND3', 'T-1'), w('T-2', 'B-2')], G2 = [w('B+10', 'S-VCC'), w('GND1', 'S-GND')];
  const G4 = BUTTON.slice(0, 3), G5 = [KNOB[0], w('a26', 'B+26'), w('A0', 'a24'), w('a22', 'B-22')];
  const G6 = [{ t: 'buz', a: 'c28', b: 'c30' }, w('D8', 'a28'), w('a30', 'B-30')];

  const F = [
    {
      id: 'pixel-pictures', name: 'Pixel pictures', track: 'fun', screen: true, pics: PICS.map(p => p[0]), extra: picVals, kit: KIT,
      outs: [], pull: ['D2'], start: [], needs: ['learn-screens', 'learn-buttons', 'learn-code'],
      brief: 'Draw pictures on a screen of 64 lights, and flick through them with a button. The drawing pad is just below the board.',
      steps: [
        { text: 'Give the screen power: 5V to its VCC pin, and GND to its GND pin.', parts: P1, why: 'The screen has its own chip, and the chip needs power just as the Arduino does. VCC is another name for the plus side.' },
        { text: 'Wire the three signal pins: DIN to pin 11, CS to pin 10 and CLK to pin 13.', parts: SIGNAL, c: 0, why: SIG_WHY },
        { text: 'Add a button at columns 14 and 16, with pin 2 on one side and GND on the other.', parts: P3, c: 1, why: 'Each press moves to the next picture. The Uno has three GND pins and they are all the same, so the button can have its own.' }],
      ref: [...P1, ...SIGNAL, ...P3], checks: [chk.scr(), chk.btn('D2')],
      params: { BRIGHTNESS: [3, 0, 15] },
      code: `const int DIN = 11;                    // data
const int CS = 10;                     // chip select
const int CLK = 13;                    // clock
const int BUTTON = 2;
const int BRIGHTNESS = {{BRIGHTNESS}};

const byte PICTURES[3][8] = {          // 1 is a light on, 0 is off
${PICS.map((p, i) => '  {\n' + p[1].map((_, r) => `    {{P${i}_${r}}}${r < 7 ? ',' : ''}`).join('\n') + '\n  }' + (i < 2 ? ',' : '')).join('\n')}
};
int current = 0;

${WAIT_FNS}
${DRIVER}
void show(const byte picture[8]) {
  for (int row = 0; row < 8; row++) {
    send(row + 1, picture[row]);       // rows are numbered 1 to 8
  }
}

void setup() {
  pinMode(DIN, OUTPUT);
  pinMode(CS, OUTPUT);
  pinMode(CLK, OUTPUT);
  pinMode(BUTTON, INPUT_PULLUP);
  Serial.begin(115200);
${WAKE}
}

void loop() {
  show(PICTURES[current]);
  Serial.print("Picture ");
  Serial.println(current + 1);

  waitForPress();
  waitForRelease();
  current = (current + 1) % 3;         // 0, 1, 2, then back to 0
}
`,
      explain: [
        ['const int DIN', 'const int BRIGHTNESS', 'The three signal pins, the button, and how bright the screen is, from 0 to 15. Low is plenty indoors and easy on USB power.'],
        ['const byte PICTURES', '};', 'Your three pictures. Each line is one row of the screen, and each digit is one light. Squint and you can see the picture in the ones.'],
        ['void send', 'that\'s all', 'Sends one message to the chip: which row, then what to put in it. shiftOut pushes the eight bits out of a single pin, one after another.'],
        ['void show', 'send(row + 1', 'Sends a whole picture by sending its eight rows. The chip remembers them, so once is enough.'],
        ['send(0x0F, 0)', 'wake up', 'The chip starts asleep. These messages set it up: show all rows, treat the data as plain dots, set the brightness, wake.'],
        ['show(PICTURES[current])', 'Serial.println(current', 'Draws the current picture and reports its number.'],
        ['waitForPress();', 'current = (current', 'Waits for a full press, then moves on. % 3 gives the remainder after dividing by 3, which is what sends 3 back to 0.']],
      *sim(io) {
        const pic = PICS.map((_, i) => PICS[i][1].map((_, r) => io.p['P' + i + '_' + r])); let c = 0;
        while (true) { io.screen(pic[c], io.p.BRIGHTNESS); io.say('Picture ' + (c + 1)); io.status('Picture ' + (c + 1) + ' of 3. Press the button, or the space bar, for the next one.'); yield* press(io, 'D2'); yield* release(io, 'D2'); c = (c + 1) % 3; }
      },
      serialNote: 'The screen shows the picture and the serial monitor shows its number. If one is right and the other is blank, you know which half to check.',
      idea: ['A picture is a list of numbers', 'Each row of eight lights fits in one byte, which is eight ones and zeros. Eight bytes make a whole picture. Phone and laptop screens work on the same idea, with millions more dots and extra numbers for colour.'],
      clinic: ['Where you have met it', 'Train departure boards, shop signs and lift floor numbers are often grids of LEDs just like this, with several modules joined edge to edge.'],
      more: 'Draw two versions of one face, eyes open and eyes shut. Swap the button wait for delay(400) and you have made an animation.'
    },
    {
      id: 'falling-stars', name: 'Falling stars', track: 'fun', screen: true, kit: KIT,
      outs: ['D8'], pull: ['D2'], start: [], needs: ['learn-screens', 'learn-analog', 'learn-code'],
      brief: 'A real video game on 64 lights. Stars fall, you slide a paddle with the knob, and every catch makes the next star faster.',
      steps: [
        { text: 'Set up the rails: 5V to the bottom red rail, GND to the top blue rail, and link the blue rails at column 2.', parts: G1, why: 'The Uno has only one 5V pin, and this build needs it twice. Putting it on a rail lets both parts share.' },
        { text: 'Power the screen: the red rail to VCC, and a GND pin to its GND.', parts: G2, why: 'The screen’s chip needs power of its own before it can listen to anything.' },
        { text: 'Wire the signal pins: DIN to pin 11, CS to pin 10 and CLK to pin 13.', parts: SIGNAL, c: 0, why: SIG_WHY },
        { text: 'Add the start button at columns 14 and 16, with pin 2 on one side and ground on the other.', parts: G4, c: 1, why: 'It starts each game, so you can put your hand on the knob first.' },
        { text: 'Add the knob at columns 22, 24 and 26: ground to 22, A0 to 24, and the red rail to 26.', parts: G5, c: 2, why: 'The middle leg’s voltage follows the knob. The program turns that voltage into a paddle position.' },
        { text: 'Add the buzzer at c28 and c30, between pin 8 and ground.', parts: G6, c: 3, why: 'A high beep for a catch and a low one for a miss, so you can keep watching the stars.' }],
      ref: [...G1, ...G2, ...SIGNAL, ...G4, ...G5, ...G6], checks: [chk.scr(), chk.btn('D2'), chk.pot('A0'), chk.buz('D8')],
      params: { START_MS: [220, 100, 600], LIVES: [3, 1, 9], BRIGHTNESS: [3, 0, 15] },
      code: `const int DIN = 11;
const int CS = 10;
const int CLK = 13;
const int BUTTON = 2;
const int KNOB = A0;
const int BUZZER = 8;
const int START_MS = {{START_MS}};     // time a star spends on each row
const int LIVES = {{LIVES}};
const int BRIGHTNESS = {{BRIGHTNESS}};

byte frame[8];                         // the picture being drawn

${WAIT_FNS}
${DRIVER}
void clearFrame() {
  for (int row = 0; row < 8; row++) frame[row] = 0;
}

void plot(int x, int y) {              // switch on one dot
  frame[y] |= 0b10000000 >> x;
}

void showFrame() {
  for (int row = 0; row < 8; row++) send(row + 1, frame[row]);
}

int readPaddle() {                     // left edge of the paddle, 0 to 6
  return map(analogRead(KNOB), 0, 1024, 0, 7);
}

void setup() {
  pinMode(DIN, OUTPUT);
  pinMode(CS, OUTPUT);
  pinMode(CLK, OUTPUT);
  pinMode(BUZZER, OUTPUT);
  pinMode(BUTTON, INPUT_PULLUP);
  Serial.begin(115200);
  randomSeed(analogRead(A5));
${WAKE}
  clearFrame();
  showFrame();
}

void loop() {
  Serial.println("Press the button to start");
  waitForPress();
  waitForRelease();

  int score = 0;
  int lives = LIVES;
  int rowTime = START_MS;

  while (lives > 0) {
    int star = random(8);              // which column it falls down
    int paddle = 0;

    for (int y = 0; y < 7; y++) {
      unsigned long start = millis();
      while (millis() - start < (unsigned long)rowTime) {
        paddle = readPaddle();
        clearFrame();
        plot(star, y);
        plot(paddle, 7);
        plot(paddle + 1, 7);
        showFrame();
        delay(10);
      }
    }

    if (star == paddle || star == paddle + 1) {
      score++;
      rowTime = max(rowTime - 10, 60);  // a little faster each time
      tone(BUZZER, 1000, 60);
    } else {
      lives--;
      tone(BUZZER, 150, 250);
    }
  }

  clearFrame();                        // one light for each star caught
  for (int i = 0; i < min(score, 64); i++) plot(i % 8, i / 8);
  showFrame();
  Serial.print("score,");
  Serial.println(score);
}
`,
      explain: [
        ['const int DIN', 'const int BRIGHTNESS', 'Pins and the rules. A smaller START_MS makes a faster game.'],
        ['byte frame', 'byte frame', 'A picture held in memory. The program draws here first, then sends the finished picture to the screen in one go.'],
        ['void clearFrame', 'frame[y] |=', 'clearFrame wipes the picture. plot switches on one dot: it slides a single 1 along to column x and adds it to row y, leaving the other dots alone.'],
        ['int readPaddle', 'return map', 'Turns the knob’s 0 to 1023 into a position from 0 to 6. It stops at 6 because the paddle is two dots wide.'],
        ['int star', 'delay(10)', 'Picks a column, then lets the star spend a moment on each row. During that moment it keeps reading the knob and redrawing, so the paddle feels instant.'],
        ['if (star == paddle', 'tone(BUZZER, 150', '|| means “or”. The star is caught if it lands on either half of the paddle. A catch speeds things up, and a miss costs a life.'],
        ['clearFrame();                        //', 'Serial.println(score)', 'Shows your score as a count of lights. % gives the column and / gives the row, so the dots fill up like lines of text.']],
      *sim(io) {
        const p = io.p, bit = x => 128 >> x; io.screen(Array(8).fill(0), p.BRIGHTNESS);
        while (true) {
          io.say('Press the button to start'); io.status('Press the button, or the space bar, to start. Steer with the knob slider or the left and right arrow keys.'); yield* press(io, 'D2'); yield* release(io, 'D2');
          let score = 0, lives = p.LIVES, ms = p.START_MS;
          while (lives > 0) {
            const star = rnd(0, 8); let pad = 0;
            for (let y = 0; y < 7; y++) {
              const t = io.now;
              while (io.now - t < ms) { pad = Math.floor(io.analog('A0') * 7 / 1024); const f = Array(8).fill(0); f[y] |= bit(star); f[7] |= bit(pad) | bit(pad + 1); io.screen(f, p.BRIGHTNESS); io.status('Caught ' + score + '. Lives left: ' + lives + '.'); yield; }
            }
            if (star === pad || star === pad + 1) { score++; ms = Math.max(ms - 10, 60); io.tone(1000, 60); } else { lives--; io.tone(150, 250); }
          }
          const f = Array(8).fill(0); for (let i = 0; i < Math.min(score, 64); i++) f[i >> 3] |= bit(i % 8);
          io.screen(f, p.BRIGHTNESS); io.say('score,' + score);
        }
      },
      metric: { key: 'score', label: 'Stars caught', unit: 'stars' },
      idea: ['Games redraw everything', 'Nothing on the screen really moves. The program wipes the picture, draws the star one row lower, and sends it again, many times a second. Your eye joins the pictures into motion. Every video game works this way: read the controls, update, draw, repeat.'],
      clinic: ['Where you have met it', 'This is the skeleton of the arcade games of the 1970s, with one paddle, one falling dot and a rising speed. Everything since has added more dots and more rules to the same loop.'],
      more: 'Make the paddle one dot wide by deleting plot(paddle + 1, 7) and the second half of the catch test. Or let two stars fall at once.'
    }
  ];
  Mis.F.push(...F);
  Mis.all = [...Mis.F, ...Mis.M, ...Mis.C];
  const fill = Mis.fill, defaults = Mis.defaults;
  const asCode = v => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, /^P\d_\d$/.test(k) ? '0b' + bits(x) : x]));
  Mis.fill = (m, v) => fill(m, asCode(v));
  Mis.defaults = m => ({ ...defaults(m), ...(m.extra || {}) });

  // ---- drawing pad: 8 rows of 8 dots, each row shown as the byte it becomes ----
  function pad(el, rows, change, scan = -1) {
    el.innerHTML = '<div class="pad" role="group" aria-label="Drawing pad, 8 by 8 lights">' + rows.map((b, r) => `<div class="prow${scan >= 0 && scan !== r ? ' off' : ''}">${[...bits(b)].map((x, c) => `<button type="button" data-r="${r}" data-c="${c}" aria-pressed="${x === '1'}" aria-label="Row ${r + 1}, light ${c + 1}"></button>`).join('')}<code>0b${bits(b)}</code></div>`).join('') + '</div>';
    const box = el.firstChild; let paint = null;
    const put = b => {
      const r = +b.dataset.r, c = +b.dataset.c, m = 128 >> c, on = !!(rows[r] & m); if (paint === null) paint = !on; if (on === paint) return;
      rows[r] ^= m; b.setAttribute('aria-pressed', paint); b.parentNode.querySelector('code').textContent = '0b' + bits(rows[r]); change(rows);
    };
    const over = e => { const b = document.elementFromPoint(e.clientX, e.clientY); return b && b.dataset && b.dataset.r && box.contains(b) ? b : null; };
    box.onpointerdown = e => { const b = over(e); if (b) { e.preventDefault(); b.focus({ preventScroll: true }); paint = null; put(b); try { box.setPointerCapture(e.pointerId); } catch (x) {} box.onpointermove = v => { const n = over(v); if (n) put(n); }; } };
    box.onpointerup = box.onpointercancel = () => { box.onpointermove = null; paint = null; };
    box.onkeydown = e => {
      const b = e.target; if (!b.dataset.r) return; const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); paint = null; put(b); paint = null; }
      if (d) { e.preventDefault(); const n = box.querySelector(`[data-r="${+b.dataset.r + d[0]}"][data-c="${+b.dataset.c + d[1]}"]`); if (n) n.focus(); }
    };
  }

  L.push({
    id: 'learn-screens', name: 'Screens', title: 'A screen is a grid of lights',
    text: ['Giving 64 LEDs a pin each would take 64 pins. So a small screen wires them in a grid: one LED at every crossing of 8 rows and 8 columns. That needs only 16 connections.', 'The catch is that a grid can only show one row properly at a time. A chip on the back lights row 1, then row 2, and so on, hundreds of times a second, and your eye sees one steady picture. Draw something, then slow the chip down to see it happen.'],
    why: 'You never have to run that race yourself. You send the chip eight numbers, one for each row, and it does the rest. In each number, a 1 is a light on and a 0 is a light off, which is why a picture can live inside a sketch.',
    demo(el) {
      const rows = PICS[1][1].slice(); let scan = -1, t = null;
      el.innerHTML = '<div class="pic"></div><div class="big" aria-live="off"></div><div class="ctl"><button id="dK" class="main"></button><button id="dH">Heart</button><button id="dM">Smile</button><button id="dC">Clear</button></div>';
      const words = () => {
        el.querySelector('.big').innerHTML = scan < 0 ? `<b>${rows.reduce((n, b) => n + [...bits(b)].filter(x => x === '1').length, 0)} of 64 lights on</b>, stored in just 8 numbers.` : `<b>Row ${scan + 1}:</b> 0b${bits(rows[scan])}. The other rows are dark until their turn.`;
        el.querySelector('#dK').textContent = scan < 0 ? 'Slow the chip down' : 'Back to full speed';
      };
      const go = () => { pad(el.querySelector('.pic'), rows, words, scan); words(); };
      const tick = () => { scan = (scan + 1) % 8; el.querySelectorAll('.prow').forEach((r, i) => r.classList.toggle('off', i !== scan)); words(); };
      const halt = () => { clearInterval(t); t = null; scan = -1; };
      el.oninput = null; el.onclick = e => {
        const id = e.target.id, set = a => a.forEach((b, i) => rows[i] = b);
        if (id === 'dK') { if (t) halt(); else { scan = 0; t = setInterval(tick, 600); } go(); }
        if (id === 'dH') { set(PICS[1][1]); go(); } if (id === 'dM') { set(PICS[0][1]); go(); } if (id === 'dC') { set(Array(8).fill(0)); go(); }
      };
      go(); return halt;
    },
    quiz: [
      ['A row is sent as 0b10000001. Which lights come on?', ['The two in the middle', 'The first and the last', 'All eight'], 1, 'Each digit is one light, read from left to right. Only the two ends are 1.'],
      ['Why does a grid of 64 LEDs need only 16 connections?', ['Each LED is found by its row and its column', 'The LEDs share one resistor', 'Most of the LEDs are never used'], 0, '8 rows plus 8 columns makes 16, and every LED sits at a crossing of its own.']],
    use: 'pixel-pictures'
  });
  const Scr = { pad, bits, PICS };
  root.Scr = Scr; if (node) module.exports = { Mis, L, Scr };
})(this);
