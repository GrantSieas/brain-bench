// Teaching notes for the brain tasks: why each wiring step matters, and what each part of the code does.
(function (root) {
  const Mis = typeof module !== 'undefined' ? require('./fun.js') : root.Mis;
  const HELPERS = ['void waitForPress', 'delay(30)', 'Two helpers. One waits for the button to go down and the other for it to come up, so one press counts once.'];
  const N = {
    'stimulus-light': {
      why: ['GND is where current returns to. The rail is one long strip of metal, so a single wire turns all of it into ground.',
        'Pin 9 is the source. Current leaves it, crosses the resistor and the LED, and returns through the rail. With both ends connected the loop is complete, and the light comes on.'],
      explain: [['const int LED', 'const int OFF_MS', 'Names for the pin and the timings. 500 milliseconds is half a second.'],
        ['void setup', 'pinMode', 'Runs once at power-up. Pins can listen or push, and this one is told to push.'],
        ['void loop', 'delay(ON_MS)', 'Puts pin 9 at 5 volts, then waits. The pin stays as you left it while the program waits.'],
        ['digitalWrite(LED, LOW)', 'delay(OFF_MS)', 'Drops the pin to 0 volts and waits again. Then loop() starts over, which is what makes it blink.']] },
    'reaction-time': {
      why: ['The button’s left and right sides are separate until you press. Sitting across the gap keeps its legs in columns you can wire to.',
        'Pin 2 will listen here. Inside the chip a weak resistor holds it at 5 volts, so at rest it reads HIGH.',
        'Pressing the button joins pin 2 to this side, and this side goes to ground. The pin drops to 0 volts and reads LOW.',
        'The bottom rail is separate from the top one. Until you link them, the button’s ground wire goes nowhere.'],
      explain: [['const int LED', 'const int MAX_WAIT', 'Pins, number of trials, and the limits for the random pause before each light.'], HELPERS,
        ['void setup', 'randomSeed', 'INPUT_PULLUP switches on the resistor inside the chip. randomSeed uses noise on an empty pin so the pauses differ each time.'],
        ['bool quietPause', 'return true', 'Waits a random time while watching the button. Pressing early ends the wait and reports false, so the trial is repeated.'],
        ['digitalWrite(LED, HIGH)', 'pressed = true', 'Light on, and the clock time is saved in the same instant. micros() counts millionths of a second. Then it watches the button until you press or two seconds pass.'],
        ['unsigned long rt', 'lapse,1', 'Reaction time is the time now minus the time the light came on. It prints the result in milliseconds, or a lapse if you never pressed.']] },
    'finger-tapping': {
      why: ['The buzzer’s two legs go in different columns. In the same column they would be joined, and no voltage could build up across it.',
        'Pin 8 will switch between 5 volts and 0 hundreds of times a second. The buzzer’s disc bends with each switch, and you hear a tone.',
        'Like the LED, the buzzer needs a way back to ground to complete its loop.'],
      explain: [['const int LED', 'const int DEBOUNCE', 'Pins, the length of a run and the debounce time, which is explained above.'],
        ['void setup', 'Serial.begin', 'Two outputs, one input, and the text link to your computer.'],
        ['Tap to start', 'digitalWrite(LED, HIGH)', 'Waits for the first tap, notes the time, and lights the LED to show the window is open.'],
        ['bool down', 'wasDown = down', 'Compares the button now with the button a moment ago. It only believes a change if enough time has passed since the last one.'],
        ['if (down) {', 'lastTap = now', 'Counts presses and ignores releases. It also prints the gap since your last tap.'],
        ['digitalWrite(LED, LOW)', 'delay(1500)', 'Time is up: light off, beep, print the total, and rest before the next run.']] },
    'go-no-go': {
      why: ['This light needs its own resistor. If two LEDs shared one, they would compete for current and change brightness together.',
        'The long leg faces the resistor because current only passes an LED in that direction. The short leg goes to ground.',
        'Pin 10 controls this light alone. The program can only treat two things separately if they are on separate pins.'],
      explain: [['const int NOGO_LED', 'const int WINDOW', 'Pins and the rules: how many trials, how often green appears, and how long you have to respond.'], HELPERS,
        ['bool go =', 'int light', 'random(100) gives a number from 0 to 99. If it is under 75, this is a go trial. The ? : is a short way to write if and else.'],
        ['digitalWrite(light, HIGH)', 'rt = millis()', 'Shows the light for the whole window. It records only the first press and keeps the light on either way, so the display does not give anything away.'],
        ['if (go && pressed)', 'correct_stop', 'Four possible outcomes, one line each. && means “and”, and ! means “not”.']] },
    'flicker-fusion': {
      why: ['Inside the knob is a curved track of resistance. The two outer legs connect to its ends and the middle leg slides along it.',
        'One end of the track gets 5 volts. Putting it on the right means the voltage rises as you turn clockwise.',
        'The middle leg picks up whatever voltage is at its position. A0 is an analog pin, so it can read the in-between values.',
        'The other end needs 0 volts. With 5 at one end and 0 at the other, the middle leg can be anywhere between.'],
      explain: [['const int LED', 'const int MAX_HZ', 'Pins, and the flicker rates at the two ends of the knob. Hz means times per second.'],
        ['bool lit', 'unsigned long lastChange', 'Things the program must remember between passes of loop(): is the light on, was the button down, and when did each last change.'],
        ['int reading', 'unsigned long half', 'Turns the knob position into a rate, then into the length of half a cycle. The rate is held in tenths of a hertz, since long stores whole numbers only.'],
        ['if (micros() - lastFlip', 'digitalWrite(LED', 'If half a cycle has passed, flip the light. There is no delay(), so the program is free to check the button in between.'],
        ['bool down', 'fusion_hz', 'Spots a new press and prints the rate at that moment.']] },
    'sequence-span': {
      why: ['Four lights, four buttons and a buzzer all share one ground. Set it up first and the rest is short wires.',
        'You have built this light before. Here it is four times, each on its own pin, so the program can light any one of them.',
        'You have built this button before too. Each has its own pin, so the program knows which one you chose.',
        'A different note for each light gives you a second way to remember the sequence.'],
      explain: [['const int LEDS', 'const int TONES', 'Three lists that line up. Light 0, button 0 and tone 0 belong together.'],
        ['int sequence', 'int sequence', 'An empty list with room for 20 steps. The program fills it as it plays.'],
        ['int waitForButton', 'return i;', 'Checks the four buttons round and round, and answers with the number of the first one pressed.'],
        ['int readPress', 'delay(30)', 'Lights and sounds your choice for as long as you hold it, then reports which it was.'],
        ['void show', 'delay(GAP_MS)', 'Plays one step of the sequence: light and tone on, wait, off, short gap.'],
        ['sequence[n] = random(4)', 'show(sequence[n])', 'Picks each step at random, stores it, and shows it. Storing matters, because the program has to check your answer later.'],
        ['bool right = true', 'right = false', 'Compares each press with the stored step. One wrong press ends the attempt.'],
        ['if (right) {', 'delay(500)', 'Right makes the next one longer. Wrong adds a miss, and two in a row at one length end the game.']] }
  };
  for (const m of Mis.M) { const n = N[m.id]; m.track = 'brain'; m.steps.forEach((s, i) => s.why = n.why[i]); m.explain = n.explain; }
  const needs = {
    'night-light': ['led', 'analog', 'fading'], 'traffic-light': ['loop', 'led', 'code'], 'pocket-piano': ['breadboard', 'buttons'], 'light-theremin': ['analog', 'code'], 'safe-cracker': ['analog', 'fading', 'buttons'], 'quick-draw': ['led', 'buttons', 'code'],
    'stimulus-light': ['current', 'loop', 'led'], 'reaction-time': ['breadboard', 'buttons'], 'finger-tapping': ['buttons', 'code'], 'go-no-go': ['led', 'buttons'], 'flicker-fusion': ['analog'], 'sequence-span': ['breadboard', 'code']
  };
  for (const m of [...Mis.F, ...Mis.M]) m.needs = needs[m.id].map(x => 'learn-' + x);
  Mis.C.forEach(c => c.track = 'fault');
  Mis.all = [...Mis.F, ...Mis.M, ...Mis.C];
  if (typeof module !== 'undefined') module.exports = Mis;
})(this);
