// Free build: an empty board and a list of "when this, do that" rules. The rules become a real Arduino sketch and its on-screen twin.
// Loads after robot.js and before app.js.
(function (root) {
  const node = typeof module !== 'undefined';
  const Mis = node ? require('./stroop.js').Mis : root.Mis, E = node ? require('./engine.js') : root.Eng;
  const { w, r, led, btn } = Mis.kit, { strip, legs, solve, reach, place, pinName } = E;
  const PWM = ['D3', 'D5', 'D6', 'D9', 'D10', 'D11'], DIG = Array.from({ length: 12 }, (_, i) => 'D' + (i + 2)), ANA = ['A0', 'A1', 'A2', 'A3', 'A4', 'A5'], num = p => p.replace(/^D/, '');

  // ---------- what a rule can say ----------
  const WHEN = [['always', 'all the time'], ['press', 'a button is held'], ['toggle', 'a button switches it'], ['above', 'a reading is above'], ['below', 'a reading is below']];
  const DO = [['on', 'switch on'], ['off', 'switch off'], ['blink', 'blink'], ['swap', 'blink the other way'], ['glow', 'glow at a level'], ['follow', 'follow a reading'], ['note', 'play a note'], ['slide', 'play a reading as a note'], ['angle', 'turn a servo to an angle'], ['sweep', 'sweep a servo back and forth'], ['steer', 'steer a servo with a reading']];
  const VALUE = { blink: ['Time on, ms', 500, 50, 5000], swap: ['Time off, ms', 500, 50, 5000], glow: ['Level, 1 to 255', 60, 1, 255], note: ['Hertz', 440, 100, 2000], angle: ['Angle, 0 to 180', 90, 0, 180], sweep: ['One way, ms', 1000, 200, 5000] }, LIMIT = ['Reading, 0 to 1023', 500, 0, 1023];
  const isBtn = x => x.when === 'press' || x.when === 'toggle', isAna = x => x.when === 'above' || x.when === 'below', isSrc = x => x.do === 'follow' || x.do === 'slide' || x.do === 'steer', isServo = x => /^(angle|sweep|steer)$/.test(x.do), isNote = x => x.do === 'note' || x.do === 'slide', isDim = x => x.do === 'glow' || x.do === 'follow';
  const clampTo = ([, d, lo, hi], v) => { v = Math.round(+v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
  // Saved rules can come from an older visit, so fill in anything missing or out of range
  function tidy(x) {
    const has = (list, v) => list.some(q => q[0] === v), y = { ...x }; if (!has(WHEN, y.when)) y.when = 'always'; if (!has(DO, y.do)) y.do = 'on';
    if (!DIG.includes(y.btn)) y.btn = 'D2'; if (!ANA.includes(y.ana)) y.ana = 'A0'; if (!ANA.includes(y.src)) y.src = 'A0'; if (!DIG.includes(y.pin)) y.pin = 'D9';
    y.limit = clampTo(LIMIT, y.limit == null ? 500 : y.limit); if (VALUE[y.do]) y.val = clampTo(VALUE[y.do], y.val == null ? VALUE[y.do][1] : y.val); return y;
  }
  const uniq = a => [...new Set(a)].sort((a, b) => a[0] === b[0] ? a.slice(1) - b.slice(1) : a < b ? 1 : -1);
  function uses(rules) {
    const notes = rules.filter(isNote);
    return { btns: uniq(rules.filter(isBtn).map(x => x.btn)), flips: uniq(rules.filter(x => x.when === 'toggle').map(x => x.btn)), anas: uniq([...rules.filter(isAna).map(x => x.ana), ...rules.filter(isSrc).map(x => x.src)]), outs: uniq(rules.filter(x => !isNote(x) && !isServo(x)).map(x => x.pin)), servos: uniq(rules.filter(isServo).map(x => x.pin)), buz: notes.length ? notes[0].pin : null };
  }

  // ---------- rules to Arduino code ----------
  function write(rules, name) {
    const U = uses(rules), o = [], pad = (s, c) => s.padEnd(38) + ' // ' + c, tick = rules.some(x => x.do === 'blink' || x.do === 'swap');
    o.push('// ' + (name || 'My board').replace(/[\r\n\\]/g, ' ') + ', made in free build');
    if (U.servos.length) o.push(pad('#include <Servo.h>', 'comes with the Arduino IDE'), '');
    for (const p of U.servos) o.push(`Servo servo${num(p)};`, pad(`int angle${num(p)} = 90;`, 'stays put until a rule moves it'));
    for (const b of U.btns) o.push(`bool was${num(b)} = false;`); for (const b of U.flips) o.push(pad(`bool switched${num(b)} = false;`, 'each press flips this'));
    if (U.buz) o.push('int lastNote = 0;'); if (U.anas.length) o.push('unsigned long shown = 0;');
    if (tick) o.push('', 'bool ticking(unsigned long ms) {', pad('  return (millis() / ms) % 2 == 0;', 'true, then false, then true'), '}');
    if (rules.some(x => x.do === 'sweep')) o.push('', 'int sweeping(unsigned long ms) {', '  unsigned long t = millis() % (2 * ms);', pad('  if (t > ms) t = 2 * ms - t;', 'the way back'), '  return t * 180 / ms;', '}');
    o.push('', 'void setup() {'); for (const b of U.btns) o.push(pad(`  pinMode(${num(b)}, INPUT_PULLUP);`, 'reads LOW when pressed')); for (const p of uniq([...U.outs, ...U.buz ? [U.buz] : []])) o.push(`  pinMode(${num(p)}, OUTPUT);`); for (const p of U.servos) o.push(`  servo${num(p)}.write(90);`, `  servo${num(p)}.attach(${num(p)});`); o.push('  Serial.begin(115200);', '  Serial.println("Ready");', '}');
    o.push('', 'void loop() {');
    if (U.btns.length || U.anas.length) o.push('  // Look at the inputs');
    for (const b of U.btns) { const n = num(b); o.push(`  bool pressed${n} = digitalRead(${n}) == LOW;`, `  if (pressed${n} && !was${n}) {`, `    Serial.println("Button on pin ${n}");`, ...U.flips.includes(b) ? [`    switched${n} = !switched${n};`] : [], '  }', `  was${n} = pressed${n};`); }
    for (const a of U.anas) o.push(pad(`  int read${a} = analogRead(${a});`, '0 to 1023'));
    if (U.btns.length || U.anas.length) o.push('');
    if (rules.length) o.push(U.outs.length || U.buz ? '  // Start with everything off' : '  // Servos keep their last angle'); for (const p of U.outs) o.push(pad(`  int pin${num(p)} = 0;`, '0 is off, 255 is fully on')); if (U.buz) o.push(pad('  int note = 0;', '0 is silence')); if (rules.length) o.push('');
    rules.forEach((x, i) => {
      const c = { press: 'pressed' + num(x.btn), toggle: 'switched' + num(x.btn), above: `read${x.ana} > ${x.limit}`, below: `read${x.ana} < ${x.limit}` }[x.when], t = isNote(x) ? 'note' : isServo(x) ? 'angle' + num(x.pin) : 'pin' + num(x.pin);
      const v = { on: '255', off: '0', blink: `ticking(${x.val}) ? 255 : 0`, swap: `ticking(${x.val}) ? 0 : 255`, glow: x.val, follow: `read${x.src} / 4`, note: x.val, slide: `map(read${x.src}, 0, 1023, 100, 1200)`, angle: x.val, sweep: `sweeping(${x.val})`, steer: `map(read${x.src}, 0, 1023, 0, 180)` }[x.do];
      o.push(`  // Rule ${i + 1}`, c ? `  if (${c}) ${t} = ${v};` : `  ${t} = ${v};`);
    });
    if (rules.length) o.push('', '  // Now do it');
    for (const p of U.outs) o.push(PWM.includes(p) ? `  analogWrite(${num(p)}, pin${num(p)});` : `  digitalWrite(${num(p)}, pin${num(p)} > 127);`);
    for (const p of U.servos) o.push(`  servo${num(p)}.write(angle${num(p)});`);
    if (U.buz) { const n = num(U.buz); o.push('  if (note != lastNote) {', `    if (note > 0) tone(${n}, note);`, `    else noTone(${n});`, '    lastNote = note;', '  }'); }
    if (U.anas.length) o.push('', '  if (millis() - shown >= 250) {', '    shown = millis();', ...U.anas.flatMap(a => [`    Serial.print("${a} ");`, `    Serial.println(read${a});`]), '  }');
    o.push(rules.length ? pad('  delay(10);', 'long enough to ignore button bounce') : pad('  delay(10);', 'no rules yet, so nothing to do'), '}', ''); return o.join('\n');
  }
  function explain(rules) {
    const U = uses(rules), X = [['void setup()', 'Serial.println("Ready")', 'Runs once. It says which pins listen and which pins act.']];
    if (U.btns.length || U.anas.length) { const n = U.btns.length && num(U.btns[0]); X.push(['// Look at the inputs', U.anas.length ? 'int read' + U.anas[U.anas.length - 1] : `was${num(U.btns[U.btns.length - 1])} = pressed`, 'Checks every button and reading once, so all your rules work from the same moment.']); }
    if (rules.length) { if (U.outs.length || U.buz) X.push(['// Start with everything off', U.buz ? 'int note' : 'int pin' + num(U.outs[U.outs.length - 1]), 'Every light and sound starts each lap at off. It comes on only if a rule asks for it.']); if (U.servos.length) X.push([`Servo servo${num(U.servos[0])}`, `int angle${num(U.servos[U.servos.length - 1])}`, 'A servo is different: it keeps its last angle until a rule moves it. To bring it back, put a rule for its resting angle first.']); X.push(['// Rule 1', `// Rule ${rules.length}`, 'Your rules, from top to bottom. If two of them want the same pin, the later one wins.'], ['// Now do it', '// Now do it', 'Only now do the pins change. Look, decide, then act: the same order as the robot.']); }
    return X;
  }
  // The on-screen twin
  function sim(rules) {
    const U = uses(rules);
    return function* (io) {
      const t0 = io.now, was = {}, flip = {}, turn = Object.fromEntries(U.servos.map(p => [p, 90])); let shown = 0, last = 0; io.say('Ready');
      io.status(rules.length ? 'Running your rules.' + (U.btns.length ? ' Hold a button on the board, or press the space bar.' : '') : 'There are no rules yet, so the sketch does nothing. Add one and run it again.');
      while (true) {
        const ms = io.now - t0, down = {}, read = {}, pin = Object.fromEntries(U.outs.map(p => [p, 0])); let note = 0;
        for (const b of U.btns) { down[b] = io.low(b); if (down[b] && !was[b]) { io.say('Button on pin ' + num(b)); flip[b] = !flip[b]; } was[b] = down[b]; } for (const a of U.anas) read[a] = io.analog(a);
        for (const x of rules) {
          if (!{ always: true, press: down[x.btn], toggle: flip[x.btn], above: read[x.ana] > x.limit, below: read[x.ana] < x.limit }[x.when]) continue; const on = Math.floor(ms / x.val) % 2 === 0;
          const v = { on: 255, off: 0, blink: on ? 255 : 0, swap: on ? 0 : 255, glow: x.val, follow: Math.floor(read[x.src] / 4), note: x.val, slide: 100 + Math.floor(read[x.src] * 1100 / 1023), angle: x.val, steer: Math.floor(read[x.src] * 180 / 1023), sweep: isServo(x) ? Math.floor(Math.min(ms % (2 * x.val), 2 * x.val - ms % (2 * x.val)) * 180 / x.val) : 0 }[x.do]; if (isServo(x)) { turn[x.pin] = v; continue; } if (isNote(x)) note = v; else pin[x.pin] = v;
        }
        for (const p of U.outs) { const v = PWM.includes(p) ? pin[p] : pin[p] > 127 ? 255 : 0; io.out(p, v ? 1 : 0, v ? v / 255 : 1); }
        for (const p of U.servos) io.turn(p, turn[p]);
        if (note !== last) { note ? io.tone(note) : io.noTone(); last = note; }
        if (U.anas.length && ms - shown >= 250) { shown = ms; for (const a of U.anas) io.say(a + ' ' + read[a]); }
        yield;
      }
    };
  }

  // ---------- what the board has to say about any circuit ----------
  const cap = s => s[0].toUpperCase() + s.slice(1);
  function wired(parts) {   // for every pin in use: the kinds of part it can reach
    const o = {}; for (const pin of [...DIG, ...ANA]) { if (!parts.some(p => legs(p).includes(pin))) continue; const R = reach(parts, pin); o[pin] = parts.filter(p => p.t !== 'wire' && p.t !== 'res' && legs(p).some(h => { const s = strip(h); return R.has(s) && !/^([TB][+-]|GND|5V|3V3|P-\w+)$/.test(s); })); for (const n of [1, 2]) if (R.has(`V${n}-S`)) o[pin].push({ t: 'srv', n }); } return o;
  }
  // Each servo: is it in use, which pin steers it, and is it wired safely?
  const need = parts => parts.some(p => legs(p).some(h => /^(V\d|P)-/.test(h)));   // is any servo wire on the board?
  function servos(parts) {
    const to = a => reach(parts, a), plus = to('P-5V'), no = msg => ({ ok: false, msg });
    const S = [1, 2].map(n => { const P = to(`V${n}-P`), G = to(`V${n}-G`), S = to(`V${n}-S`); return { n, P, G, on: P.size + G.size + S.size > 3, pin: DIG.find(p => S.has(p)) || null, usb: P.has('5V') }; }), live = S.filter(s => s.on), both = live.length > 1 && live.every(s => s.usb);
    return S.map(({ n, P, G, on, pin, usb }) => {
      const who = 'Servo ' + n, r = !on ? { ok: false, msg: '' } : plus.has('GND') || plus.has('P-GND') ? no('The servo supply’s + is joined straight to ground. On a real build, unplug it now.')
        : plus.has('5V') ? no('The servo supply’s + is joined to the Arduino’s 5V. Keep the two red sides apart and share only the ground.') : P.has('GND') || P.has('P-GND') || G.has('P-5V') || G.has('5V') ? no(who + ' has + and − swapped.')
        : !P.has('P-5V') && !usb ? no(who + ' has no power yet. Its + goes to the + of the servo supply.') : both ? no('Two servos are too much for the Arduino’s 5V pin. Run them from the servo supply.') : !usb && !G.has('P-GND') ? no(who + '’s − wire has no way back to the servo supply.')
        : !G.has('GND') ? no(`Servo ${n} and the Arduino do not share a ground, so it cannot read its signal. Join the servo supply’s − to GND.`) : !pin ? no(who + '’s signal wire needs to go to a numbered pin.') : { ok: true, msg: usb ? who + ' runs from the Arduino’s 5V. That is fine for a quick test of one small servo.' : who + ' has power, ground and its signal.' };
      return { n, on, pin, ...r };
    });
  }
  const KIND = { btn: 'button', pot: 'knob', ldr: 'light sensor', buz: 'buzzer', srv: 'servo' }, label = p => p.t === 'srv' ? 'servo ' + p.n : p.t === 'led' ? p.color + ' LED' : KIND[p.t];
  function checks(parts, rules) {
    if (!parts.length) return [{ ok: false, msg: 'The board is empty. Pick a part from the tray, or start from an example.' }];
    const out = [], U = uses(rules), W = wired(parts), bad = msg => out.push({ ok: false, msg }), good = msg => out.push({ ok: true, msg }), btns = new Set(parts.filter(p => p.t === 'btn').map(p => p.id)), V = servos(parts), pack = need(parts);
    const joined = V.find(s => s.on && /joined/.test(s.msg)) || pack && ['GND', 'P-GND'].some(g => reach(parts, 'P-5V').has(g)) && { msg: 'The servo supply’s + is joined straight to ground. On a real build, unplug it now.' }; if (joined) return [{ ok: false, msg: joined.msg }];
    const both = [...U.outs, ...U.servos, ...U.buz ? [U.buz] : []].filter(p => U.btns.includes(p)), drive = [...new Set([...U.outs, ...U.buz ? [U.buz] : [], ...DIG.filter(p => W[p] && !U.btns.includes(p) && !W[p].some(q => q.t === 'btn' || q.t === 'srv'))])];
    const env = (on, press, knob = .5) => ({ out: Object.fromEntries(drive.map(p => [p, on === true || on === p ? 1 : 0])), pull: U.btns.filter(p => !drive.includes(p)), pressed: press ? btns : new Set(), knob, light: knob, pack });
    if (solve(parts, env(true, false)).short) return [{ ok: false, msg: '5V is joined straight to GND. On a real board, pull the USB cable now.' }];
    if (btns.size && solve(parts, env(true, true)).short) return [{ ok: false, msg: 'Pressing the button joins 5V straight to GND. Give it a resistor, or move one of its wires.' }];
    for (const p of both) bad(cap(pinName(p)) + ' is used as a button and as an output. Give one of them another pin.');
    if (U.buz && U.outs.includes(U.buz)) bad(cap(pinName(U.buz)) + ' is asked to play notes and to switch on and off. Move one of those to another pin.');
    const all = []; for (const press of btns.size ? [false, true] : [false]) for (const k of [0, .5, 1]) for (const on of [true, ...drive.length > 1 ? drive : []]) all.push(solve(parts, env(on, press, k)));
    const hot = drive.filter(p => all.some(s => s.pinmA(p) > 40)); for (const p of hot) if (!W[p] || !W[p].some(q => q.t === 'led')) bad(cap(pinName(p)) + ' is joined straight to GND or 5V, with nothing in between. That can damage the pin.');
    const leds = parts.filter(p => p.t === 'led');
    for (const l of leds) {
      const I = Math.max(...all.map(s => s.led[l.id])), n = cap(l.color) + ' LED' + (leds.filter(q => q.color === l.color).length > 1 ? ' at ' + place(strip(l.a)) : '');
      const pin = drive.find(p => W[p] && W[p].includes(l) && !U.outs.includes(p) && p !== U.buz);
      if (I > 20) bad(`${n} can draw about ${Math.round(I)} mA. Its limit is 20 mA, so put a 220 ohm resistor in line.`);
      else if (I > .05 && pin && ![...U.outs].some(p => W[p] && W[p].includes(l))) bad(`${n} is wired up. Add a rule for ${pinName(pin)} to switch it on.`);
      else if (I >= .5) good(`${n} lights at up to ${I.toFixed(1)} mA.`); else if (I > .05) bad(`${n} gets only ${I.toFixed(2)} mA, so it barely glows. Use a smaller resistor.`);
      else { const f = parts.map(p => p === l ? { ...p, a: p.b, b: p.a } : p), back = [false, true].some(b => solve(f, env(true, b)).led[l.id] > .05); bad(back ? `${n} is in backwards. Turn it round so its long leg faces the + side.` : `${n} is not in a full loop yet. It needs a path from a pin or 5V, and a path to GND.`); }
    }
    for (const b of U.btns) if (!both.includes(b)) out.push(E.btnCheck(parts, b));
    const eye = parts.some(p => p.t === 'ldr'), dial = parts.some(p => p.t === 'pot');
    for (const a of U.anas) { const c = [...dial || !eye ? [E.potCheck(parts, a)] : [], ...eye ? [E.ldrCheck(parts, a)] : []]; out.push(c.find(x => x.ok) || (W[a] && W[a].some(p => p.t === 'ldr') ? c[c.length - 1] : c[0])); }
    if (U.buz) out.push(E.buzCheck(parts, U.buz));
    for (const s of V) if (s.on) { if (!s.ok) bad(s.msg); else if (!U.servos.includes(s.pin)) bad(U.outs.includes(s.pin) || s.pin === U.buz ? `${cap(pinName(s.pin))} steers servo ${s.n}. Give it a rule that turns a servo.` : `Servo ${s.n} is wired up. Add a rule for ${pinName(s.pin)} to move it.`); else good(s.msg); }
    for (const p of U.servos) { if (U.outs.includes(p) || p === U.buz) bad(cap(pinName(p)) + ' is asked to turn a servo and to do something else. Move one of those to another pin.'); if (!V.some(s => s.pin === p)) bad('A rule turns a servo on ' + pinName(p) + ', but no servo’s signal wire is there.'); }
    const lost = [...U.buz ? ['D3', 'D11'] : [], ...U.servos.length ? ['D9', 'D10'] : []], left = PWM.filter(p => !lost.includes(p)).map(num);
    for (const p of new Set(rules.filter(isDim).map(x => x.pin))) if (!PWM.includes(p)) bad(cap(pinName(p)) + ' can only be on or off. To set a level, use a pin marked ~: 3, 5, 6, 9, 10 or 11.'); else if (lost.includes(p)) bad((/^D(3|11)$/.test(p) ? 'Notes switch off dimming on pins 3 and 11.' : 'Servos switch off dimming on pins 9 and 10.') + ' Move the ' + pinName(p) + ' light to ' + left.slice(0, -1).join(', ') + ' or ' + left[left.length - 1] + '.');
    for (const p of U.outs) if (!W[p] || !W[p].length) bad('A rule uses ' + pinName(p) + ', but it is not wired to an LED or buzzer.');
    for (const p in W) { const part = W[p].find(q => KIND[q.t] && q.t !== 'srv'); if (part && !U.btns.includes(p) && !U.anas.includes(p) && !U.outs.includes(p) && p !== U.buz) bad(cap(pinName(p)) + ` is wired to a ${KIND[part.t]}, but no rule uses it yet.`); }
    if (parts.some(p => legs(p).some(h => h === 'D0' || h === 'D1'))) bad('Pins 0 and 1 carry messages to your computer. Use pins 2 to 13 instead.');
    if (!out.length) good('No faults so far.'); return out.filter((x, i) => out.findIndex(y => y.msg === x.msg) === i).map(({ ok, msg }) => ({ ok, msg }));
  }
  // A sensible next rule, judging by what is wired and not yet used
  function suggest(parts, rules) {
    const W = wired(parts), U = uses(rules), has = (p, t) => W[p] && W[p].some(q => q.t === t), acts = DIG.filter(p => has(p, 'led') || has(p, 'buz') || has(p, 'srv')), pin = acts.find(p => !U.outs.includes(p) && !U.servos.includes(p) && p !== U.buz) || acts[0] || 'D9';
    const bs = DIG.filter(p => has(p, 'btn') && !acts.includes(p)), as = ANA.filter(p => W[p]), b = bs.find(p => !U.btns.includes(p)), a = as.find(p => !U.anas.includes(p)), buz = has(pin, 'buz'), srv = has(pin, 'srv'), dims = PWM.includes(pin) && !(/^D(9|10)$/.test(pin) && (U.servos.length || acts.some(p => has(p, 'srv')))) && !(/^D(3|11)$/.test(pin) && U.buz);
    return tidy({ when: b ? 'press' : 'always', btn: b || bs[0], ana: a || as[0], src: a || as[0], pin, do: buz ? 'note' : srv ? b ? 'angle' : a ? 'steer' : 'sweep' : !b && a && dims ? 'follow' : b ? 'on' : 'blink' });
  }

  const lamp = (pin, c, color) => [w(pin, 'j' + c), r('h' + c, 'h' + (c + 3)), led('j' + (c + 3), 'T-' + (c + 3), color)], G = w('GND3', 'T-1'), LINK = w('T-30', 'B-30');
  const EXAMPLES = [
    { name: 'Railway lights', parts: [G, ...lamp('D9', 6, 'red'), ...lamp('D10', 14, 'red')], rules: [{ when: 'always', do: 'blink', pin: 'D9', val: 500 }, { when: 'always', do: 'swap', pin: 'D10', val: 500 }] },
    { name: 'Doorbell', parts: [G, LINK, ...lamp('D9', 6, 'blue'), btn('e14'), w('D2', 'a14'), w('a16', 'B-16'), { t: 'buz', a: 'c22', b: 'c25' }, w('D8', 'a22'), w('a25', 'B-25')], rules: [{ when: 'press', btn: 'D2', do: 'on', pin: 'D9' }, { when: 'press', btn: 'D2', do: 'note', pin: 'D8', val: 660 }] },
    { name: 'Dimmer', parts: [G, LINK, ...lamp('D9', 6, 'yellow'), ...lamp('D10', 14, 'red'), { t: 'pot', a: 'e22' }, w('5V', 'a26'), w('A0', 'a24'), w('a22', 'B-22')], rules: [{ when: 'always', do: 'follow', src: 'A0', pin: 'D9' }, { when: 'above', ana: 'A0', limit: 900, do: 'on', pin: 'D10' }] },
    { name: 'Parking barrier', parts: [G, LINK, ...lamp('D9', 6, 'red'), btn('e14'), w('D2', 'a14'), w('a16', 'B-16'), w('P-5V', 'B+2'), w('P-GND', 'B-3'), w('B+6', 'V1-P'), w('B-8', 'V1-G'), w('D6', 'V1-S')], rules: [{ when: 'always', do: 'angle', val: 0, pin: 'D6' }, { when: 'toggle', btn: 'D2', do: 'angle', val: 90, pin: 'D6' }, { when: 'toggle', btn: 'D2', do: 'blink', val: 300, pin: 'D9' }] }];

  const M = {
    id: 'free-build', name: 'Free build', free: true, outs: [], pull: [], start: [], ref: [], checks: [], params: {}, code: '', explain: [], *sim() {}, analog: [], needs: ['learn-loop', 'learn-breadboard', 'learn-code'],
    brief: 'An empty board and a tray of parts. Build whatever you like, then say what it should do. The page writes the sketch for you.',
    serialNote: 'Your sketch prints each button press, and shows any readings four times a second. Watch a reading while you turn a knob or cover a sensor, then use that number in a rule.',
    idea: ['Look, decide, act', 'Nearly every gadget runs this loop: read the inputs, decide what they mean, then change the outputs. It goes round many times a second, so it feels instant. Your rules are the deciding part.'],
    clinic: ['Rules and behaviour', 'A list of when-then rules is also how psychologists have described learned habits: this cue, that response. When two rules want the same pin, the later one wins here. People have to settle clashes like that too, and tasks such as the Stroop measure how long it takes.'],
    more: 'Make a night light with a dimmer. Make a two-note doorbell with two buttons. Make a light that only blinks in the dark. Make a servo point at how bright the room is. Or copy a lamp from another build and change one thing.'
  };
  function sync(rules, parts, name) {
    const R = rules.map(tidy), U = uses(R); M.pull = U.btns; M.outs = [...U.outs, ...U.buz ? [U.buz] : []].filter(p => !U.btns.includes(p)); M.analog = U.anas; M.buz = U.buz || 'D8'; M.servos = servos(parts);
    M.code = write(R, name); M.explain = explain(R); M.sim = sim(R); M.checks = checks(parts, R).map(x => ({ run: () => x }));
  }
  const Free = { M, WHEN, DO, VALUE, LIMIT, DIG, ANA, PWM, tidy, uses, write, sim, explain, checks, wired, label, suggest, EXAMPLES, sync, isBtn, isAna, isSrc, isNote, isServo, need, servos };
  root.Free = Free; Mis.all.push(M); if (node) module.exports = Free;
})(this);
