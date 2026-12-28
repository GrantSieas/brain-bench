// The little robot: its wiring build, its test sketches, how it moves, the workshop stages for it and for the arm, and the motors lesson.
// Loads after colour.js and before app.js.
(function (root) {
  const node = typeof module !== 'undefined';
  const got = node ? require('./colour.js') : null, Mis = node ? got.Mis : root.Mis, L = node ? got.L : root.Les, Mk = node ? got.Mk : root.Mk;
  const { w, btn, chk } = Mis.kit;

  // ---------- how it moves (centimetres and seconds) ----------
  const FLOOR = { W: 300, H: 180, BOX: 30 }, BASE = 14, REACH = 11, RIGHT_GAIN = .9;   // real motor pairs never match, and here the right one is 10% weaker
  const START = { x: 40, y: 90, a: 0 }, BOXES = ['5,0', '6,3', '3,5', '8,1', '8,5'];
  const newCar = () => ({ ...START, vl: 0, vr: 0, dl: 0, dr: 0, trail: [], bump: false });
  const pace = (u, gain) => { const d = Math.abs(u) * 255; return d < 70 ? 0 : Math.sign(u) * gain * (d - 45) / 3; };   // too little power only makes a motor hum
  function hits(x, y, boxes) {
    if (x < REACH || y < REACH || x > FLOOR.W - REACH || y > FLOOR.H - REACH) return true;
    return boxes.some(b => { const [c, r] = b.split(',').map(Number), nx = Math.max(c * 30, Math.min(x, c * 30 + 30)), ny = Math.max(r * 30, Math.min(y, r * 30 + 30)); return Math.hypot(x - nx, y - ny) < REACH; });
  }
  function roll(car, ul, ur, dt, boxes, stand) {   // one small step in time. ul and ur are the push on each wheel, -1 to 1, forwards positive
    const k = Math.min(1, dt / .1); car.vl += (pace(ul, 1) - car.vl) * k; car.vr += (pace(ur, RIGHT_GAIN) - car.vr) * k; car.dl += car.vl * dt; car.dr += car.vr * dt; if (stand) return;
    car.a += (car.vl - car.vr) / BASE * dt; const v = (car.vl + car.vr) / 2, x = car.x + Math.cos(car.a) * v * dt, y = car.y + Math.sin(car.a) * v * dt;
    car.bump = hits(x, y, boxes);
    if (!car.bump) { car.x = x; car.y = y; } else if (!hits(x, car.y, boxes)) car.x = x; else if (!hits(car.x, y, boxes)) car.y = y;   // brushing past something: slide along it
  }
  function look(car, boxes) {   // what the distance sensor sees: the nearest thing in a narrow cone, up to 4 m
    let best = 400;
    for (const off of [-.26, -.13, 0, .13, .26]) {
      const a = car.a + off, c = Math.cos(a), s = Math.sin(a), ox = car.x + Math.cos(car.a) * REACH, oy = car.y + Math.sin(car.a) * REACH;
      const wall = Math.min(c > 0 ? (FLOOR.W - ox) / c : c < 0 ? -ox / c : 1e9, s > 0 ? (FLOOR.H - oy) / s : s < 0 ? -oy / s : 1e9); best = Math.min(best, wall);
      for (const b of boxes) { const [i, r] = b.split(',').map(Number); let lo = 0, hi = 1e9; for (const [o, d, m] of [[ox, c, i * 30], [oy, s, r * 30]]) { if (Math.abs(d) < 1e-9) { if (o < m || o > m + 30) lo = 1e9; continue; } const t1 = (m - o) / d, t2 = (m + 30 - o) / d; lo = Math.max(lo, Math.min(t1, t2)); hi = Math.min(hi, Math.max(t1, t2)); } if (lo <= hi) best = Math.min(best, lo); }
    }
    return Math.max(2, best);
  }
  // The push on each wheel, worked out from the real wiring and the pins the sketch is driving (0 to 1)
  function push(wire, pins, on) {
    if (!on || !wire.power || !wire.common) return [0, 0];
    const lv = p => p ? pins[p] || 0 : 0, val = { 'DR-OUT1': lv(wire.pin.IN1) * lv(wire.pin.ENA), 'DR-OUT2': lv(wire.pin.IN2) * lv(wire.pin.ENA), 'DR-OUT3': lv(wire.pin.IN3) * lv(wire.pin.ENB), 'DR-OUT4': lv(wire.pin.IN4) * lv(wire.pin.ENB) };
    const turn = m => m[0] && m[1] ? val[m[0]] - val[m[1]] : 0;
    return [turn(wire.left), -turn(wire.right)];   // the right motor is a mirror image, so the same current rolls it the other way
  }

  // ---------- sketches ----------
  const PINS = `const int ENA = 5;                     // left motor: speed
const int IN1 = 7;                     // left motor: direction
const int IN2 = 8;
const int IN3 = 9;                     // right motor: direction
const int IN4 = 10;
const int ENB = 6;                     // right motor: speed
`;
  const WHEEL = `// speed is -255 to 255. Minus means backwards, 0 means stop
void wheel(int enable, int inA, int inB, int speed) {
  digitalWrite(inA, speed > 0);
  digitalWrite(inB, speed < 0);
  analogWrite(enable, abs(speed));
}
`;
  const TRIMMED = `
int trimmed(int speed, int extra) {    // a touch more or less power
  if (speed > 0) return constrain(speed + extra, 0, 255);
  if (speed < 0) return constrain(speed - extra, -255, 0);
  return 0;
}

void drive(int left, int right) {
  wheel(ENA, IN1, IN2, trimmed(left, -TRIM));
  wheel(ENB, IN3, IN4, trimmed(right, TRIM));
}
`;
  const MODES = `  pinMode(ENA, OUTPUT);
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT);
  pinMode(IN4, OUTPUT);
  pinMode(ENB, OUTPUT);
`;
  const PING = `
int distance() {                       // in centimetres
  digitalWrite(TRIG, LOW);
  delayMicroseconds(3);
  digitalWrite(TRIG, HIGH);            // a chirp too high to hear
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  long echo = pulseIn(ECHO, HIGH, 25000);
  if (echo == 0) return 400;           // no echo: nothing nearby
  return echo / 58;                    // 58 us there and back per cm
}
`;
  const wheels = (l, r) => ({ D7: +(l > 0), D8: +(l < 0), D5: Math.abs(l) / 255, D9: +(r > 0), D10: +(r < 0), D6: Math.abs(r) / 255 });
  const trimmed = (s, x) => s > 0 ? Math.max(0, Math.min(255, s + x)) : s < 0 ? Math.min(0, Math.max(-255, s - x)) : 0;
  function* rest(io, ms, quit) { const t = io.now + ms; while (io.now < t) { if (quit && quit()) return true; yield; } return false; }
  function* letGo(io) { while (io.low('D2')) yield; }

  const WHEELTEST = {
    name: 'Wheel test', stand: true, serialNote: 'Each line says what should be happening. Compare it with the wheels. If the robot disagrees, trust the robot: a wire is the wrong way round.',
    code: `// Test 1: does each wheel turn the way it should?
${PINS}const int SPEED = {{SPEED}};

${WHEEL}
void test(const char *name, int left, int right) {
  Serial.println(name);
  wheel(ENA, IN1, IN2, left);
  wheel(ENB, IN3, IN4, right);
  delay(1500);
  wheel(ENA, IN1, IN2, 0);
  wheel(ENB, IN3, IN4, 0);
  delay(700);
}

void setup() {
${MODES}  Serial.begin(115200);
}

void loop() {
  test("Left wheel forward", SPEED, 0);
  test("Left wheel backward", -SPEED, 0);
  test("Right wheel forward", 0, SPEED);
  test("Right wheel backward", 0, -SPEED);
}
`,
    explain: [
      ['const int ENA', 'const int SPEED', 'Six wires go to the motor driver: two for direction and one for speed, for each wheel.'],
      ['void wheel', 'analogWrite(enable', 'Runs one motor. One direction pin HIGH and the other LOW picks the way it turns. analogWrite switches the power on and off very quickly, and a bigger number means more on-time, so more speed.'],
      ['void test', 'delay(700)', 'Says what should happen, does it for a second and a half, then stops.'],
      ['test("Left wheel forward"', 'test("Right wheel backward"', 'One wheel at a time, so there is never any doubt about which one you are looking at.']],
    *sim(io) { const S = io.p.SPEED; while (true) for (const [n, l, r] of [['Left wheel forward', S, 0], ['Left wheel backward', -S, 0], ['Right wheel forward', 0, S], ['Right wheel backward', 0, -S]]) { io.say(n); io.status('The sketch is asking for: ' + n.toLowerCase() + '.'); io.drive(wheels(l, r)); yield* rest(io, 1500); io.drive(wheels(0, 0)); yield* rest(io, 700); } }
  };
  const RANGETEST = {
    name: 'Distance test', stand: true, hand: true, serialNote: 'Hold a book 10, 20 and 30 cm away, measured with a ruler, and compare. Within a centimetre or two is good. If it always says 400, no echo is coming back.',
    code: `// Test 2: can the robot see?
const int TRIG = 12;                   // send a chirp
const int ECHO = 11;                   // hear it come back
${PING}
void setup() {
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  Serial.begin(115200);
}

void loop() {
  Serial.print(distance());
  Serial.println(" cm");
  delay(250);
}
`,
    explain: [
      ['digitalWrite(TRIG, LOW)', 'delayMicroseconds(10)', 'A 10 microsecond pulse on TRIG tells the sensor to send its chirp, at 40,000 hertz. People hear up to about 20,000.'],
      ['long echo', 'return 400', 'ECHO stays HIGH until the sound returns, and pulseIn times it. After 25 ms it gives up.'],
      ['return echo / 58', 'return echo / 58', 'Sound covers a centimetre in about 29 microseconds. It has to go there and come back, so 58.']],
    *sim(io) { while (true) { const d = io.ping(); io.say(d + ' cm'); io.status(d >= 400 ? 'No echo: the sensor sees nothing.' : 'The sensor sees something ' + d + ' cm away. Move the slider below the robot.'); yield* rest(io, 250); } }
  };
  const STRAIGHT = {
    name: 'Drive straight', press: true, serialNote: 'This sketch prints very little, because the answer is on the floor. Lay down a strip of tape and see how far the robot drifts from it.',
    code: `// Test 3: does it drive in a straight line?
${PINS}const int BUTTON = 2;
const int SPEED = {{SPEED}};
const int TRIM = {{TRIM}};             // plus gives the right wheel more power

${WHEEL}${TRIMMED}
void setup() {
${MODES}  pinMode(BUTTON, INPUT_PULLUP);
  Serial.begin(115200);
  Serial.println("Press the button to drive");
}

void loop() {
  if (digitalRead(BUTTON) == HIGH) return;   // not pressed yet
  while (digitalRead(BUTTON) == LOW) {}      // wait for you to let go
  delay(1000);                               // time to move your hand
  Serial.println("Driving");
  drive(SPEED, SPEED);
  delay(4000);
  drive(0, 0);
  Serial.println("Stopped");
}
`,
    explain: [
      ['const int SPEED', 'const int TRIM', 'The two numbers to tune. No two motors are the same, so equal power hardly ever means equal speed.'],
      ['int trimmed', 'return 0', 'Adds the trim to the size of the speed, whichever way the wheel is turning, and keeps it within range.'],
      ['void drive', 'trimmed(right', 'Takes a little from one wheel and gives it to the other.'],
      ['if (digitalRead(BUTTON) == HIGH)', 'delay(1000)', 'Waits for a press and then a second longer, so your hand is clear before it moves.']],
    *sim(io) { const p = io.p; io.say('Press the button to drive'); while (true) { io.status('Press the button, or the space bar. The robot waits a second, then drives for 4 seconds.'); while (!io.low('D2')) yield; yield* letGo(io); io.home(); yield* rest(io, 1000); io.say('Driving'); io.status('Driving. Watch how far it drifts from the dashed line.'); io.drive(wheels(trimmed(p.SPEED, -p.TRIM), trimmed(p.SPEED, p.TRIM))); yield* rest(io, 4000); io.drive(wheels(0, 0)); io.say('Stopped'); yield* rest(io, 400); io.measure(); io.status('Stopped. Read the drift below the floor, change TRIM in the sketch, and try again.'); while (!io.low('D2')) yield; } }
  };
  const EXPLORE = {
    name: 'Explore', hand: true, press: true, serialNote: 'Each line is one obstacle and how close the robot was when it noticed. If it keeps turning at nothing, STOP_CM may be too big, or the sensor may be seeing the floor.',
    code: `// The finished robot: drive, look, turn away, repeat
${PINS}const int TRIG = 12;
const int ECHO = 11;
const int BUTTON = 2;
const int SPEED = {{SPEED}};
const int TRIM = {{TRIM}};             // from the straight-line test
const int STOP_CM = {{STOP_CM}};          // turn away from anything closer
const int TURN_MS = {{TURN_MS}};         // how long to spin

bool going = false;

${WHEEL}${TRIMMED}${PING}
void stopNow() {
  drive(0, 0);
  going = false;
  Serial.println("Stopped");
  while (digitalRead(BUTTON) == LOW) {}
  delay(50);
}

void go(int left, int right, unsigned long ms) {   // move, but obey the button
  if (!going) return;
  drive(left, right);
  unsigned long start = millis();
  while (going && millis() - start < ms) {
    if (digitalRead(BUTTON) == LOW) stopNow();
  }
}

void setup() {
${MODES}  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  pinMode(BUTTON, INPUT_PULLUP);
  Serial.begin(115200);
  Serial.println("Press the button to start");
}

void loop() {
  if (!going) {
    if (digitalRead(BUTTON) == HIGH) return;
    while (digitalRead(BUTTON) == LOW) {}
    delay(1000);
    going = true;
    Serial.println("Exploring");
  }

  int cm = distance();
  if (cm < STOP_CM) {
    Serial.print("Turning at ");
    Serial.println(cm);
    go(0, 0, 200);                     // stop
    go(-SPEED, -SPEED, 400);           // back up
    go(SPEED, -SPEED, TURN_MS);        // spin to the right
  } else {
    go(SPEED, SPEED, 50);              // all clear
  }
}
`,
    explain: [
      ['const int SPEED', 'const int TURN_MS', 'The numbers you tune on the floor. Carry TRIM over from the straight-line test.'],
      ['int distance', 'return echo / 58', 'The same code you already tested. Big programs are built from small pieces that you know work.'],
      ['void stopNow', 'delay(50)', 'The off switch. A robot that moves by itself always needs a quick way to stop.'],
      ['void go', 'stopNow()', 'Moves for a while, checking the button the whole time. A plain delay() would ignore you until it finished.'],
      ['int cm = distance()', 'go(SPEED, SPEED, 50)', 'The whole behaviour in a few lines: look, decide, act, and do it again about 15 times a second.']],
    *sim(io) {
      const p = io.p, S = p.SPEED; let going = false; const drive = (l, r) => io.drive(wheels(trimmed(l, -p.TRIM), trimmed(r, p.TRIM)));
      function* go(l, r, ms) { if (!going) return; drive(l, r); if (yield* rest(io, ms, () => io.low('D2'))) { drive(0, 0); going = false; io.say('Stopped'); yield* letGo(io); yield* rest(io, 50); } }
      io.say('Press the button to start');
      while (true) {
        if (!going) { io.status('Press the button, or the space bar, to set it off. Press again to stop it.'); while (!io.low('D2')) yield; yield* letGo(io); yield* rest(io, 1000); going = true; io.say('Exploring'); }
        const cm = io.ping(); if (cm < p.STOP_CM) { io.say('Turning at ' + cm); io.status('Something ' + cm + ' cm ahead. Backing up and turning.'); yield* go(0, 0, 200); yield* go(-S, -S, 400); yield* go(S, -S, p.TURN_MS); }
        else { io.status('Exploring. The way ahead is clear' + (cm < 400 ? ' for ' + cm + ' cm.' : '.')); yield* go(S, S, 50); }
      }
    }
  };

  const R1 = [w('5V', 'B+1'), w('GND2', 'B-2')], R2 = [w('BT-POS', 'a3'), w('BT-NEG', 'B-1'), w('b3', 'DR-12V'), w('B-5', 'DR-GND'), w('c3', 'VIN')];
  const R3 = [w('DR-OUT1', 'ML-1'), w('DR-OUT2', 'ML-2')], R4 = [w('DR-OUT3', 'MR-2'), w('DR-OUT4', 'MR-1')], R5 = [w('D5', 'DR-ENA'), w('D7', 'DR-IN1'), w('D8', 'DR-IN2'), w('D9', 'DR-IN3'), w('D10', 'DR-IN4'), w('D6', 'DR-ENB')];
  const R6 = [w('B+22', 'US-VCC'), w('B-24', 'US-GND'), w('D12', 'US-TRIG'), w('D11', 'US-ECHO')], R7 = [btn('e14'), w('D2', 'a14'), w('a16', 'B-16')];
  const bot = {
    id: 'little-robot', name: 'Little robot', track: 'fun', bot: true, mods: ['bot'], outs: [], pull: ['D2'], start: [], needs: ['learn-motors', 'learn-buttons', 'learn-code'], sk0: 0, sketches: [WHEELTEST, RANGETEST, STRAIGHT, EXPLORE],
    kit: 'You need a two-wheel robot chassis kit (plate, two yellow gear motors, wheels, a caster), an L298N motor driver, an HC-SR04 distance sensor, a holder for six AA cells with a switch, a button, a small breadboard and jumper wires.',
    warn: 'Keep the battery switch off while you wire or upload. Never join the battery’s + to the 5V rail: 9 volts there can destroy the Arduino and the sensor.',
    brief: 'A two-wheeled robot that explores by itself and turns away from whatever is in front of it. Wire it here, test each part, then watch it drive around the floor below the board.',
    steps: [
      { text: 'Make a clean 5V supply: 5V to the bottom red rail, and GND to the bottom blue rail.', parts: R1, why: 'The Arduino’s 5V feeds only the sensor. The motors get their power from the battery, on a separate path.' },
      { text: 'Bring in the battery. Its + goes to column 3, and from there to the driver’s 12V terminal and the Arduino’s VIN. Its − goes to the blue rail, and so does the driver’s GND.', parts: R2, c: 0, why: 'Column 3 is just a meeting point for three wires. VIN has a regulator behind it that turns 9 volts into 5, so the robot can leave the USB cable behind. The terminal is marked 12V, but anything from about 7 to 12 is fine.' },
      { text: 'Left motor: OUT1 to its red wire and OUT2 to its black wire.', parts: R3, c: 2, why: 'A motor has no plus or minus. Swap its two wires and it simply turns the other way.' },
      { text: 'Right motor, the other way round: OUT3 to its black wire and OUT4 to its red wire.', parts: R4, c: 3, why: 'The two motors are mirror images. Wired the same way, one would roll forwards and the other backwards, and the robot would spin on the spot.' },
      { text: 'Connect the six control wires: ENA to 5, IN1 to 7, IN2 to 8, IN3 to 9, IN4 to 10 and ENB to 6.', parts: R5, c: 1, why: 'An Arduino pin is far too weak to run a motor, so it only gives orders. ENA and ENB set the speed, so they need pins marked ~. Now run the wheel test before you add anything else.' },
      { text: 'Add the distance sensor: VCC to the red rail, GND to the blue rail, TRIG to pin 12 and ECHO to pin 11.', parts: R6, c: 5, why: 'It chirps and times the echo, as a bat does. Then run the distance test.' },
      { text: 'Add the button at columns 14 and 16, with pin 2 on one side and the blue rail on the other.', parts: R7, c: 6, why: 'It starts and stops the robot, so it never drives off the table while you are still holding the cable.' }],
    ref: [...R1, ...R2, ...R3, ...R4, ...R5, ...R6, ...R7],
    checks: [...['power', 'control', 'left', 'right', 'forward', 'sensor'].map(k => chk.car(k)), chk.btn('D2')],
    params: { SPEED: [150, 60, 200], TRIM: [0, -30, 30], STOP_CM: [25, 10, 60], TURN_MS: [400, 100, 1200] },
    idea: ['Weak signals, strong muscles', 'The driver chip holds four electronic switches for each motor, arranged so that current can be sent through the motor in either direction. The layout is called an H-bridge. The Arduino sets the switches and the battery does the work.'],
    clinic: ['Behaviour from very little', 'In 1984 the neuroscientist Valentino Braitenberg described imaginary vehicles whose sensors were wired almost straight to their wheels. Watching them, people readily see fear, curiosity or aggression. Your robot has one sensor and one rule, and it still looks as if it is making up its mind.'],
    more: 'Make it turn left or right at random with random(2). Or mount the sensor on a servo, so it looks both ways before it chooses.',
    shop: {
      intro: 'A real robot is built in stages, and each stage is tested before the next. Tick things off as you go, and the drawing fills in with you.',
      pic: 'bot', stages: [
        ['Gather and check', [
          ['g1', 'Lay out the chassis plate, two motors, two wheels, the caster and the bag of screws. Peel the paper film off the plate.'],
          ['g2', 'Find a small screwdriver, six AA cells and some tape. If your motors came without wires, you also need a soldering iron, or someone who has one.'],
          ['g3', 'Look at the driver board. Pull the small caps off ENA and ENB, because the Arduino will control the speed. Leave the cap behind the power terminals in place.', 'With the caps on, both motors always run at full speed.']]],
        ['Build the body', [
          ['plate', 'Hold the plate with the wheel slots towards the front.'],
          ['motors', 'Fix a red and a black wire to each motor, the same way on both, then bolt the motors under the plate with their shafts pointing outwards.', 'Do the wires first, because the tabs are hard to reach afterwards. They are thin and snap easily, so tape the wires to the motor body.'],
          ['wheels', 'Push the wheels onto the shafts. The flat sides have to line up.'],
          ['caster', 'Screw the caster under the back. Check that the plate sits level.'],
          ['battery', 'Fix the battery holder over the back, near the wheels, with its switch off. Leave the cells out for now.', 'Weight over the wheels gives them grip.'],
          ['boards', 'Mount the driver and the Arduino on plastic spacers, with the USB socket facing the edge. Stick the small breadboard beside them.', 'The undersides are bare metal joints. A screw head touching two of them is a short circuit.'],
          ['eyes', 'Fix the distance sensor at the front, level and facing forwards.', 'If it tips down, it sees the floor and stops for nothing.']]],
        ['Wire it', [
          ['w1', 'Do each wiring step on the board above, then copy it onto the robot. The full list is under “Build it on your desk”.'],
          ['w2', 'Tighten each screw terminal, then tug the wire gently. It should not move.', 'Loose terminals are the most common fault in a robot that works only sometimes.'],
          ['w3', 'Follow the battery’s + wire with your finger. It must reach only 12V and VIN, never the 5V rail.'],
          ['w4', 'Tie the wires back from the wheels, then put the cells in.']]],
        ['Test one part at a time', [
          ['t1', 'Rest the robot on a mug or a box, so that its wheels are off the ground.', 'It will move the moment something works, and it will pull the USB cable with it.'],
          ['t2', 'Upload the wheel test with the battery off. Then switch the battery on. Each wheel should do what the serial monitor says.', '', 0],
          ['t3', 'If a wheel turns the wrong way, switch off and swap that motor’s two wires at the driver. Don’t change the code.'],
          ['t4', 'Upload the distance test and hold a book 10, 20 and 30 cm away.', '', 1]]],
        ['Tune it on the floor', [
          ['f1', 'Put a 2 metre strip of tape on a hard floor. Upload the straight-line test and unplug the cable.', '', 2],
          ['f2', 'Set the robot on the tape and press the button. If it drifts to the right, raise TRIM. If it drifts to the left, lower it. Expect three or four tries.', 'Your number will differ from the one here, because your motors are different.']]],
        ['Let it explore', [
          ['x1', 'Copy your TRIM into the finished sketch and upload it. Put some boxes on the floor and press the button.', '', 3],
          ['x2', 'Watch what goes wrong and change one number at a time. If it clips corners, raise STOP_CM. If it turns too far, lower TURN_MS.'],
          ['x3', 'Switch the battery off when you finish. If it turns slow or resets itself, the cells are flat.']]]]
    }
  };

  // ---------- the arm, built the way a real one is ----------
  const arm = Mis.F.find(m => m.id === 'robot-arm');
  const HEAD = `#include <Servo.h>                     // comes with the Arduino IDE

const int SERVO_PINS[4] = {4, 5, 6, 7};    // base, shoulder, elbow, grip
`;
  const CENTRE = {
    name: 'Centre the servos', serialNote: 'One line is all it prints. The servos are the real answer: each should turn once, then sit still.',
    code: `// Step 1: send every servo to the middle, before you fit the arm to it
${HEAD}
Servo servos[4];

void setup() {
  Serial.begin(115200);
  for (int j = 0; j < 4; j++) {
    servos[j].write(90);               // 90 degrees is the middle
    servos[j].attach(SERVO_PINS[j]);
    delay(300);                        // one at a time is gentler on the supply
  }
  Serial.println("All at 90. Fit the arm parts now");
}

void loop() {
}
`,
    explain: [
      ['servos[j].write(90)', 'servos[j].attach', 'Gives the angle first and then starts the servo, so it never jumps somewhere else on the way.'],
      ['delay(300)', 'delay(300)', 'A servo draws the most current just as it starts to move. Starting them in turn keeps the supply steady.'],
      ['void loop', '}', 'Nothing to do here. The servos hold their position until the power goes off.']],
    *sim(io) { const a = [null, null, null, null]; for (let j = 0; j < 4; j++) { a[j] = 90; io.servos(a); io.status('Sending joint ' + (j + 1) + ' of 4 to its middle.'); yield* rest(io, 300); } io.say('All at 90. Fit the arm parts now'); io.status('Every wired servo is at 90 degrees. This is the moment to fit the arm parts.'); while (true) yield; }
  };
  const ONE = {
    name: 'One joint', serialNote: 'It prints a line each time the angle changes. Write down the last angle that moves freely in each direction. Those are your limits.',
    code: `// Step 2: try one joint and find how far it can safely go
${HEAD}const int KNOBS[4] = {A0, A1, A2, A3};
const int JOINT = {{JOINT}};             // 1 base, 2 shoulder, 3 elbow, 4 grip

Servo servo;
int shown = -10;

int readAngle() {
  return map(analogRead(KNOBS[JOINT - 1]), 0, 1023, 0, 180);
}

void setup() {
  Serial.begin(115200);
  servo.write(readAngle());
  servo.attach(SERVO_PINS[JOINT - 1]);
}

void loop() {
  int angle = readAngle();
  if (abs(angle - shown) >= 2) {       // ignore tiny wobbles
    servo.write(angle);
    Serial.print("Angle ");
    Serial.println(angle);
    shown = angle;
  }
  delay(30);
}
`,
    explain: [
      ['const int JOINT', 'const int JOINT', 'Which joint to test. Only this servo is switched on, so nothing else can move.'],
      ['return map', 'return map', 'The full range, 0 to 180. This test is for finding out where your arm has to stop.'],
      ['if (abs(angle', 'shown = angle', 'Moves the servo and prints the angle, but only when the knob has really moved.']],
    *sim(io) { const j = io.p.JOINT - 1, name = Mk.JOINT[j].toLowerCase(); let shown = -10; while (true) { const g = Math.trunc(io.analog('A' + j) * 180 / 1023); if (Math.abs(g - shown) >= 2) { const a = [null, null, null, null]; a[j] = g; io.servos(a); io.say('Angle ' + g); shown = g; } io.status('Testing the ' + name + ' only, at ' + shown + ' degrees. ' + (g < Mk.LOW[j] || g > Mk.HIGH[j] ? 'A real arm would be pushing against its frame here.' : 'Turn its knob slowly towards each end.')); yield* rest(io, 30); } }
  };
  arm.sketches = [CENTRE, ONE, { name: 'Full arm', code: arm.code, explain: arm.explain, sim: arm.sim, serialNote: arm.serialNote }]; arm.sk0 = 2; arm.params = { ...arm.params, JOINT: [1, 1, 4] };
  arm.shop = {
    intro: 'Most first arms go wrong in the same place: a servo gets screwed on at the wrong angle. This order avoids that. Tick things off as you go, and the drawing fills in with you.',
    pic: 'arm', stages: [
      ['Gather and check', [
        ['g1', 'Lay out the arm parts, four servos with their bags of small plastic horns, and the screws. Keep each servo’s screws with it.'],
        ['g2', 'Check that the supply says 5 V and at least 3 A. A phone charger is often too weak.'],
        ['g3', 'Label the servo cables base, shoulder, elbow and grip with bits of tape. They look identical once the arm is built.']]],
      ['Centre the servos first', [
        ['c1', 'On the bench, before any assembly, do wiring steps 1 to 3 above for one servo at a time.'],
        ['c2', 'Upload “Centre the servos”. Each servo turns to 90 degrees and stays there.', 'A servo can turn only half a circle. If it is fitted at one end of its travel, the joint can move one way and not the other.', 0],
        ['c3', 'Switch off. From now on, don’t turn the shafts by hand.', 'Forcing the gears round can strip their teeth.']]],
      ['Put the arm together', [
        ['base', 'Fix the base servo to a heavy board or clamp it down. A light base tips over when the arm reaches out.'],
        ['shoulder', 'Mount the shoulder servo on the turntable and screw the turntable to the base servo’s horn, facing forwards.'],
        ['upper', 'Fit the upper arm to the shoulder horn so that it points straight up.', 'Straight up is 90 degrees in the sketch, so the screen and the real arm agree.'],
        ['elbow', 'Fix the elbow servo at the top of the upper arm.'],
        ['fore', 'Fit the forearm to the elbow horn at a right angle, pointing forwards.'],
        ['grip', 'Add the grip and its servo, with the fingers half open.'],
        ['tidy', 'Tighten the small centre screw in every horn. Leave slack in the cables at each joint, then swing the arm gently to check that nothing pulls.']]],
      ['Wire it', [
        ['w1', 'Finish the wiring steps on the board above and copy them. The full list is under “Build it on your desk”.'],
        ['w2', 'Check the two red rails with a meter or by eye. They must not be joined. The two blue rails must be.'],
        ['w3', 'Set every knob to the middle before you switch anything on.']]],
      ['Test one joint at a time', [
        ['t1', 'Upload “One joint” with JOINT set to 1. Turn the knob slowly. Repeat for 2, 3 and 4.', '', 1],
        ['t2', 'For each joint, note the last angle before it touches the frame. Put those numbers into LOWEST and HIGHEST in the full sketch.'],
        ['t3', 'If a servo buzzes and gets hot, turn the knob back at once. It is pushing against something.']]],
      ['Run it', [
        ['x1', 'Upload “Full arm” with SPEED at 2. Raise it once you trust the arm.', '', 2],
        ['x2', 'Record a slow move with nothing in the grip. Then try something light, like a foam block. These servos lift only a few grams at full stretch.']]]]
  };

  const at = Mis.F.indexOf(arm); Mis.F.splice(at + 1, 0, bot); Mis.all = [...Mis.F, ...Mis.M, ...Mis.C];
  const use = (m, i) => { const k = m.sketches[i] ? i : m.sk0, s = m.sketches[k]; m.code = s.code; m.sim = s.sim; m.explain = s.explain; m.serialNote = s.serialNote; return k; };
  use(bot, 0);

  // ---------- drawings ----------
  const INK = '#06323a';
  // the robot from above, facing right, one unit to a centimetre. dl and dr turn the tyre marks
  function carArt(dl, dr) {
    const tyre = (y, d) => `<rect x="1" y="${y}" width="7" height="3" rx="1" fill="#17191b"/>` + [0, 1, 2].map(i => { const x = 1 + (((-d + i * 2.33) % 7) + 7) % 7; return x < 7.4 ? `<rect x="${x.toFixed(2)}" y="${y}" width=".6" height="3" fill="#8b9497"/>` : ''; }).join('');
    return `${tyre(-8.2, dl)}${tyre(5.2, dr)}<rect x="-10" y="-5" width="20" height="10" rx="2.5" fill="#ffc61a" stroke="${INK}" stroke-width=".7"/><rect x="-8.5" y="-3.2" width="5" height="6.4" rx=".6" fill="#2b3033"/><rect x="-2.4" y="-3.2" width="5.6" height="6.4" rx=".6" fill="#00797f"/><rect x="8.4" y="-3.6" width="2.4" height="7.2" rx=".5" fill="#2a63b8"/><circle cx="10.8" cy="-1.9" r="1.2" fill="#d5dbdc" stroke="${INK}" stroke-width=".4"/><circle cx="10.8" cy="1.9" r="1.2" fill="#d5dbdc" stroke="${INK}" stroke-width=".4"/>`;
  }
  const T = (x, y, s, o = '') => `<text x="${x}" y="${y}" font-size="15" fill="${INK}" ${o}>${s}</text>`;
  const ASSEMBLY = {
    bot: [
      ['plate', `<path d="M110 60h140q20 0 20 20v260q0 20-20 20H110q-20 0-20-20V80q0-20 20-20z" fill="#e9c46a" stroke="${INK}" stroke-width="3"/><path d="M100 120v60M260 120v60" stroke="${INK}" stroke-width="3" stroke-dasharray="4 4"/>`, 'Plate'],
      ['motors', [[92, 1], [218, -1]].map(([x, s]) => `<rect x="${x}" y="118" width="50" height="84" rx="6" fill="#ffd21c" stroke="${INK}" stroke-width="2.5"/><circle cx="${s > 0 ? x + 12 : x + 38}" cy="150" r="6" fill="#fff" stroke="${INK}" stroke-width="2"/><path d="M${x + 20} 202v26" stroke="#d9281e" stroke-width="4"/><path d="M${x + 30} 202v26" stroke="#1b1b1f" stroke-width="4"/>`).join(''), 'Motors'],
      ['wheels', [44, 278].map(x => `<rect x="${x}" y="100" width="38" height="100" rx="10" fill="#17191b"/>${[0, 1, 2, 3, 4].map(i => `<path d="M${x} ${114 + i * 18}h38" stroke="#5d6a6c" stroke-width="3"/>`).join('')}`).join(''), 'Wheels'],
      ['caster', `<circle cx="180" cy="338" r="16" fill="#8b9497" stroke="${INK}" stroke-width="3"/><circle cx="180" cy="338" r="7" fill="#d5dbdc"/>`, 'Caster'],
      ['battery', `<rect x="116" y="248" width="128" height="68" rx="6" fill="#2b3033" stroke="${INK}" stroke-width="2"/>${[0, 1, 2].map(i => `<rect x="124" y="${255 + i * 19}" width="112" height="15" rx="4" fill="#3f8f5b"/><rect x="232" y="${259 + i * 19}" width="5" height="7" fill="#d5dbdc"/>`).join('')}`, 'Battery'],
      ['boards', `<rect x="112" y="92" width="62" height="86" rx="5" fill="#00797f" stroke="${INK}" stroke-width="2"/><rect x="130" y="84" width="20" height="20" fill="#c9d0d2"/><rect x="186" y="92" width="62" height="62" rx="4" fill="#c9302a" stroke="${INK}" stroke-width="2"/><rect x="200" y="100" width="34" height="26" fill="#17191b"/><rect x="126" y="196" width="108" height="40" rx="3" fill="#fbfbf8" stroke="${INK}" stroke-width="2"/><path d="M130 216h100" stroke="#c9d0d2" stroke-width="4"/>`, 'Driver, Arduino, breadboard'],
      ['eyes', `<rect x="128" y="40" width="104" height="32" rx="4" fill="#2a63b8" stroke="${INK}" stroke-width="2"/><circle cx="154" cy="52" r="15" fill="#d5dbdc" stroke="${INK}" stroke-width="3"/><circle cx="206" cy="52" r="15" fill="#d5dbdc" stroke="${INK}" stroke-width="3"/>`, 'Distance sensor']],
    arm: [
      ['base', `<rect x="40" y="350" width="220" height="24" rx="4" fill="#b98a55" stroke="${INK}" stroke-width="3"/><rect x="105" y="296" width="90" height="54" rx="5" fill="#2a63b8" stroke="${INK}" stroke-width="3"/>`, 'Base servo'],
      ['shoulder', `<ellipse cx="150" cy="290" rx="62" ry="10" fill="#17191b"/><rect x="118" y="232" width="64" height="50" rx="5" fill="#2a63b8" stroke="${INK}" stroke-width="3"/>`, 'Shoulder servo'],
      ['upper', `<path d="M150 252V122" stroke="${INK}" stroke-width="32" stroke-linecap="round"/><path d="M150 252V122" stroke="#ffc61a" stroke-width="25" stroke-linecap="round"/><circle cx="150" cy="252" r="8" fill="#fff" stroke="${INK}" stroke-width="3"/>`, 'Upper arm'],
      ['elbow', `<rect x="122" y="92" width="56" height="44" rx="5" fill="#2a63b8" stroke="${INK}" stroke-width="3"/>`, 'Elbow servo'],
      ['fore', `<path d="M150 114H268" stroke="${INK}" stroke-width="27" stroke-linecap="round"/><path d="M150 114H268" stroke="#ff8a3c" stroke-width="20" stroke-linecap="round"/><circle cx="150" cy="114" r="8" fill="#fff" stroke="${INK}" stroke-width="3"/>`, 'Forearm'],
      ['grip', `<rect x="252" y="96" width="36" height="36" rx="4" fill="#2a63b8" stroke="${INK}" stroke-width="3"/><path d="M288 104l22-12 20 8M288 124l22 12 20-8" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`, 'Grip'],
      ['tidy', `<path d="M262 130C240 176 188 150 178 128M128 128C96 168 96 210 122 244M122 270C84 290 84 318 104 326" fill="none" stroke="#d9281e" stroke-width="4"/>`, 'Cables with slack']]
  };
  function assembly(kind, done) {   // fitted parts solid, the next one faint
    const list = ASSEMBLY[kind], next = list.find(p => !done(p[0]));
    const s = list.map(p => done(p[0]) ? p[1] : p === next ? `<g opacity=".32">${p[1]}</g>` : '').join('');
    return `<svg viewBox="0 0 360 400" role="img" aria-label="Drawing of the ${kind === 'bot' ? 'robot from above' : 'arm from the side'}, with ${list.filter(p => done(p[0])).length} of ${list.length} parts fitted">${s}</svg><p>${next ? 'Next to fit: ' + next[2].toLowerCase() + '.' : kind === 'bot' ? 'The body is built.' : 'The arm is built.'}</p>`;
  }

  // ---------- lesson ----------
  const btnOf = (id, t) => `<button id="${id}" aria-pressed="false">${t}</button>`;
  L.push({
    id: 'learn-motors', name: 'Motors', title: 'Four switches can turn a motor both ways',
    text: ['A small motor has two wires and no plus or minus. Push current through one way and it spins. Push it the other way and it spins backwards. The trick is to reverse the current without touching the wires.', 'Four switches around the motor can do it. The Arduino controls them with two pins, IN1 and IN2. Try all four combinations, then change the speed.'],
    why: 'This layout is called an H-bridge, because the switches and the motor make the shape of an H. The motor driver on a robot has one for each wheel. It also keeps the motor’s heavy current well away from the Arduino, whose pins can give only about 20 thousandths of an amp.',
    demo(el) {
      el.innerHTML = `<div class="pic"></div><div class="big" aria-live="polite"></div><div class="ctl">${btnOf('d1', 'IN1 is LOW')}${btnOf('d2', 'IN2 is LOW')}<label for="dS">Speed<input type="range" id="dS" min="0" max="255" value="160"></label></div>`;
      let a = 0, b = 0, ang = 0, t0 = 0, raf = 0;
      const speed = () => +el.querySelector('#dS').value, push = () => (a - b) * (speed() < 70 ? 0 : speed() / 255);
      const sw = (x, y, on, n) => `<circle cx="${x}" cy="${y - 28}" r="5" fill="${INK}"/><circle cx="${x}" cy="${y + 28}" r="5" fill="${INK}"/><path d="M${x} ${y + 28}L${on ? x : x + 26} ${on ? y - 28 : y - 18}" stroke="${on ? '#1a7a3d' : INK}" stroke-width="7" stroke-linecap="round"/>${T(x + (x < 320 ? -16 : 40), y + 6, n, `text-anchor="${x < 320 ? 'end' : 'start'}"`)}`;
      const go = () => {
        const p = a !== b, line = d => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="4"/>`, path = a ? 'M320 24H190V190H450V356H320' : 'M320 24H450V190H190V356H320';
        el.querySelector('.pic').innerHTML = `<svg viewBox="0 0 640 380" role="img" aria-label="An H-bridge: four switches around a motor">${line('M190 72V24H450V72M190 128V252M450 128V252M190 308V356H450V308M190 190H270M370 190H450')}
          ${p ? `<g class="flow" style="--d:${(1.8 - speed() / 255).toFixed(2)}s"><path d="${path}" stroke="${INK}" stroke-width="10"/><path d="${path}" stroke="#ffd21c" stroke-width="6"/></g>` : ''}
          ${sw(190, 100, a, '')}${sw(450, 100, b, '')}${sw(190, 280, !a, '')}${sw(450, 280, !b, '')}${T(320, 16, 'Battery +', 'text-anchor="middle"')}${T(320, 376, 'Ground', 'text-anchor="middle"')}${T(150, 196, 'IN1 ' + (a ? 'HIGH' : 'LOW'), 'text-anchor="end" font-weight="650"')}${T(490, 196, 'IN2 ' + (b ? 'HIGH' : 'LOW'), 'font-weight="650"')}
          <circle cx="320" cy="190" r="50" fill="#ffd21c" stroke="${INK}" stroke-width="5"/><g id="dW"><path d="M320 152v76M282 190h76" stroke="${INK}" stroke-width="7" stroke-linecap="round"/><circle cx="320" cy="158" r="8" fill="#d9281e"/></g></svg>`;
        el.querySelector('.big').innerHTML = !p ? '<b>Stopped.</b> Both sides of the motor are joined to the same place, so no current is pushed through it.' : speed() < 70 ? '<b>Too weak.</b> A real motor only hums at this power. It needs a stronger push to start turning.' : `<b>${a ? 'Clockwise' : 'Anticlockwise'}</b> at ${Math.round(speed() / 2.55)}% power. Current goes through the motor from ${a ? 'left to right' : 'right to left'}.`;
      };
      const spin = t => { ang += push() * Math.min(50, t - t0) * .5; t0 = t; const g = el.querySelector('#dW'); if (g) g.setAttribute('transform', `rotate(${(ang % 360).toFixed(1)} 320 190)`); raf = requestAnimationFrame(spin); };
      el.oninput = go; el.onclick = e => { const i = e.target.id; if (i !== 'd1' && i !== 'd2') return; if (i === 'd1') a ^= 1; else b ^= 1; e.target.setAttribute('aria-pressed', !!(i === 'd1' ? a : b)); e.target.textContent = `IN${i[1]} is ${(i === 'd1' ? a : b) ? 'HIGH' : 'LOW'}`; go(); };
      go(); raf = requestAnimationFrame(t => { t0 = t; spin(t); }); return () => cancelAnimationFrame(raf);
    },
    quiz: [
      ['One wheel of your robot rolls backwards when it should go forwards. What is the simplest fix?', ['Buy a new motor', 'Swap that motor’s two wires', 'Turn the battery round'], 1, 'Swapping them reverses the current through that motor only. Turning the battery round could destroy the driver.'],
      ['Why not connect the motor straight to an Arduino pin?', ['The pin cannot supply enough current', 'Motors only work with batteries', 'The motor would turn too fast'], 0, 'A small gear motor can need ten times what a pin can give, and more when it starts. The pin would be damaged.']],
    use: 'little-robot'
  });

  const Bot = { FLOOR, BOXES, START, newCar, roll, look, push, carArt, assembly, use, hits, wheels };
  root.Bot = Bot; if (node) module.exports = { Mis, L, Mk, Bot };
})(this);
