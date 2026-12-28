// Circuit engine: turns the parts on the breadboard into a network and solves it.
// Works in the page (window.Eng) and in Node (module.exports) for tests.
(function (root) {
  const LED_DROP = { red: 1.8, yellow: 1.9, green: 2.1, blue: 2.9 };
  const PIN_R = 25;        // an Uno output pin behaves like 5 V behind about 25 ohms
  const PULLUP_R = 35000;  // the built-in pull-up resistor
  const SUPPLY_R = 0.5, LED_R = 10, BUZZER_R = 10000, POT_R = 10000;

  // A light sensor: about 100 k in the dark, 500 ohms in bright light
  const ldrOhms = light => 500 * Math.pow(200, 1 - light);

  // Which joined strip does a hole belong to? Holes in one strip are the same electrical point.
  function strip(h) {
    let m;
    if (/^GND/.test(h)) return 'GND';
    if ((m = /^([TB][+-])\d+$/.exec(h))) return m[1];
    if ((m = /^([a-j])(\d+)$/.exec(h))) return 'c' + m[2] + (m[1] >= 'f' ? 't' : 'b');
    return h;
  }
  // Holes that a part occupies
  function legs(p) {
    const n = p.a && +p.a.slice(1);
    if (p.t === 'btn') return ['e' + n, 'e' + (n + 2), 'f' + n, 'f' + (n + 2)];
    if (p.t === 'pot') return [p.a, p.a[0] + (n + 2), p.a[0] + (n + 4)];
    return [p.a, p.b];
  }

  // env: {out:{D9:1}, pull:['D2'], pressed:Set of button ids, knob:0..1, knobs:{id:0..1}, mic:true if powered, pack:true if there is a servo supply}
  function solve(parts, env) {
    const up = {};
    const find = x => { if (!(x in up)) up[x] = x; while (up[x] !== x) x = up[x]; return x; };
    const join = (a, b) => { a = find(a); b = find(b); if (a !== b) { if (b === 'GND') up[a] = b; else up[b] = a; } };
    find('GND'); find('5V'); find('3V3');
    const out = env.out || {}, pull = env.pull || [], pressed = env.pressed || new Set(), knob = env.knob == null ? .5 : env.knob, light = env.light == null ? .5 : env.light;
    for (const p of parts) if (p.t === 'wire' && !p.dead) join(strip(p.a), strip(p.b));
    for (const p of parts) legs(p).forEach(h => find(strip(h)));
    for (const p of parts) if (p.t === 'btn') {
      const [e1, e2, f1, f2] = legs(p).map(strip);
      join(e1, f1); join(e2, f2);
      if (pressed.has(p.id)) join(e1, e2);
    }
    Object.keys(out).concat(pull, env.mic ? ['M-OUT'] : [], env.pack ? ['P-5V', 'P-GND'] : [], env.batt ? ['BT-POS', 'BT-NEG'] : []).forEach(find);

    const idx = {}; let n = 0; const G0 = find('GND');
    for (const k in up) { const r = find(k); if (r !== G0 && !(r in idx)) idx[r] = n++; }
    const at = s => { const r = find(s); return r === G0 ? -1 : idx[r]; };

    const base = Array.from({ length: n }, () => new Float64Array(n + 1));
    const cond = (M, a, b, g) => {
      if (a === b) return;
      if (a >= 0) M[a][a] += g; if (b >= 0) M[b][b] += g;
      if (a >= 0 && b >= 0) { M[a][b] -= g; M[b][a] -= g; }
    };
    const src = (M, a, v, r) => { if (a >= 0) { M[a][a] += 1 / r; M[a][n] += v / r; } };
    for (let i = 0; i < n; i++) base[i][i] += 1e-9;
    src(base, at('5V'), 5, SUPPLY_R); src(base, at('3V3'), 3.3, SUPPLY_R);
    for (const p in out) src(base, at(p), out[p] ? 5 : 0, PIN_R);
    for (const p of pull) src(base, at(p), 5, PULLUP_R);
    if (env.mic) src(base, at('M-OUT'), 1.25, 200);
    if (env.batt) {   // six AA cells, 9 V between the two wires
      const a = at('BT-POS'), b = at('BT-NEG'); cond(base, a, b, 1 / SUPPLY_R);
      if (a !== b) { if (a >= 0) base[a][n] += 9 / SUPPLY_R; if (b >= 0) base[b][n] -= 9 / SUPPLY_R; }
    }
    if (env.pack) {   // a supply of its own: 5 V between its two pins, tied to nothing else until it is wired
      const a = at('P-5V'), b = at('P-GND'); cond(base, a, b, 1 / SUPPLY_R);
      if (a !== b) { if (a >= 0) base[a][n] += 5 / SUPPLY_R; if (b >= 0) base[b][n] -= 5 / SUPPLY_R; }
    }
    const leds = [];
    for (const p of parts) {
      const [a, b, c] = legs(p).map(h => at(strip(h)));
      if (p.t === 'res') cond(base, a, b, 1 / p.v);
      if (p.t === 'buz') cond(base, a, b, 1 / BUZZER_R);
      if (p.t === 'ldr') cond(base, a, b, 1 / ldrOhms(light));
      if (p.t === 'pot') { const k = env.knobs && p.id in env.knobs ? env.knobs[p.id] : knob; cond(base, a, b, 1 / Math.max(1, POT_R * k)); cond(base, b, c, 1 / Math.max(1, POT_R * (1 - k))); }
      if (p.t === 'led') leds.push({ id: p.id, a, b, vf: LED_DROP[p.color] || 1.9, on: false });
    }
    let V = [];
    const volt = i => i < 0 ? 0 : V[i];
    for (let it = 0; it < 60; it++) {
      const M = base.map(r => r.slice());
      for (const l of leds) if (l.on && l.a !== l.b) {
        cond(M, l.a, l.b, 1 / LED_R);
        if (l.a >= 0) M[l.a][n] += l.vf / LED_R; if (l.b >= 0) M[l.b][n] -= l.vf / LED_R;
      }
      V = gauss(M, n);
      let flip = null, worst = 1e-4;
      for (const l of leds) {
        const d = volt(l.a) - volt(l.b) - l.vf, bad = l.on ? -d : d;
        if (bad > worst) { worst = bad; flip = l; }
      }
      if (!flip) break; flip.on = !flip.on;
    }
    const led = {};
    for (const l of leds) led[l.id] = l.on ? Math.max(0, (volt(l.a) - volt(l.b) - l.vf) / LED_R * 1000) : 0; // mA
    const v = s => { s = strip(s); return s in up ? volt(at(s)) : 0; };
    const i5 = find('5V') === G0 ? 10 : (5 - v('5V')) / SUPPLY_R;
    const i3 = find('3V3') === G0 ? 10 : Math.abs(3.3 - v('3V3')) / SUPPLY_R;
    return { v, led, short: !!env.batt && find('BT-POS') === find('BT-NEG') ? 'batt' : i5 > .5 || i3 > .4 || !!env.pack && find('P-5V') === find('P-GND'), pinmA: p => Math.abs((out[p] ? 5 : 0) - v(p)) / PIN_R * 1000 };
  }
  function gauss(M, n) {
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      [M[c], M[p]] = [M[p], M[c]];
      for (let r = c + 1; r < n; r++) { const f = M[r][c] / M[c][c]; if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
    }
    const x = new Array(n).fill(0);
    for (let r = n - 1; r >= 0; r--) { let s = M[r][n]; for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k]; x[r] = s / M[r][r]; }
    return x;
  }

  // ---- bench checks: each works like a small experiment on the circuit ----
  const MODS = { BT: 'the battery’s ', DR: 'the motor driver’s ', ML: 'the left motor’s ', MR: 'the right motor’s ', US: 'the distance sensor’s ', S: 'the screen’s ', R: 'the colour screen’s ', M: 'the microphone’s ', P: 'the servo supply’s ', V1: 'servo 1’s ', V2: 'servo 2’s ', J1: 'the base servo’s ', J2: 'the shoulder servo’s ', J3: 'the elbow servo’s ', J4: 'the grip servo’s ' };
  const CAR = { POS: '+ wire', NEG: '− wire', 1: 'red wire', 2: 'black wire', '12V': '12V terminal', GND: 'GND', '5V': '5V terminal' };
  const PNAME = { '5V': '+ pin', P: '+ wire', G: '− wire', S: 'signal wire' };
  const modPin = p => { const m = /^(S|R|M|P|[JV]\d|BT|DR|ML|MR|US)-(\w+)$/.exec(p); return m && MODS[m[1]] + (m[1].length > 1 && !/^[JV]/.test(m[1]) ? CAR[m[2]] || m[2] + (/^OUT/.test(m[2]) ? ' terminal' : ' pin') : m[1] === 'P' && m[2] === 'GND' ? '− pin' : /[SRM]/.test(m[1]) ? m[2] + ' pin' : PNAME[m[2]]); };
  const pinName = p => modPin(p) ? modPin(p) : /^S-/.test(p) ? 'the screen’s ' + p.slice(2) + ' pin' : p === '5V' ? '5V' : /^GND/.test(p) ? 'GND' : /^D/.test(p) ? 'pin ' + p.slice(1) : 'pin ' + p;
  function place(s) {
    const m = /^c(\d+)([tb])$/.exec(s);
    if (m) return 'column ' + m[1] + ' (rows ' + (m[2] === 't' ? 'f to j' : 'a to e') + ')';
    return { 'T+': 'the top red rail', 'T-': 'the top blue rail', 'B+': 'the bottom red rail', 'B-': 'the bottom blue rail' }[s] || pinName(s);
  }
  const used = (parts, pin) => parts.some(p => legs(p).some(h => strip(h) === strip(pin)));
  const SHORT = '5V is joined straight to GND. On a real board, pull the USB cable now.';
  // Strips reachable from a pin through wires, resistors and closed button sides
  function reach(parts, from) {
    const seen = new Set([strip(from)]); let grew = true;
    while (grew) {
      grew = false;
      for (const p of parts) {
        const s = legs(p).map(strip);
        const pairs = p.t === 'wire' ? (p.dead ? [] : [[0, 1]]) : p.t === 'res' ? [[0, 1]] : p.t === 'btn' ? [[0, 2], [1, 3]] : [];
        for (const [i, j] of pairs) if (seen.has(s[i]) !== seen.has(s[j])) { seen.add(s[i]); seen.add(s[j]); grew = true; }
      }
    }
    return seen;
  }
  const no = msg => ({ ok: false, msg }), yes = (msg, x) => Object.assign({ ok: true, msg }, x);

  function ledCheck(parts, pin, outs) {
    const env = { out: Object.fromEntries(outs.map(p => [p, p === pin ? 1 : 0])) }, P = pinName(pin);
    const s = solve(parts, env);
    if (s.short) return no(SHORT);
    const lit = parts.filter(p => p.t === 'led' && s.led[p.id] > .05);
    if (lit.length > 1) return no('Setting ' + P + ' HIGH lights ' + lit.length + ' LEDs. Give each its own column.');
    if (lit.length) {
      const i = s.led[lit[0].id];
      if (i > 20) return no('The LED would draw about ' + Math.round(i) + ' mA. Its limit is 20 mA, so add a 220 ohm resistor in line.');
      if (i < 2) return no('The LED gets only ' + i.toFixed(1) + ' mA, so it barely glows. Use a smaller resistor.');
      return yes('LED on ' + P + ' lights at ' + i.toFixed(1) + ' mA.', { led: lit[0].id });
    }
    if (!used(parts, pin)) return no('Nothing is plugged into ' + P + ' yet.');
    if (s.pinmA(pin) > 40) return no(P[0].toUpperCase() + P.slice(1) + ' is wired straight to GND, with no LED in between.');
    for (const l of parts.filter(p => p.t === 'led')) {
      const t = solve(parts.map(p => p === l ? { ...p, a: p.b, b: p.a } : p), env);
      if (t.led[l.id] > .05) return no('The LED is in backwards. Its long leg should face ' + P + '.');
    }
    const R = reach(parts, pin), touch = parts.filter(p => p.t === 'led' && legs(p).some(h => R.has(strip(h))));
    if (!touch.length) return no('The path from ' + P + ' stops at ' + place([...R].pop()) + ', before it meets an LED.');
    return no('Current leaves ' + P + ' and reaches the LED, but has no way back to GND.');
  }
  function btnCheck(parts, pin) {
    const P = pinName(pin), env = { pull: [pin] };
    if (!used(parts, pin)) return no('Nothing is plugged into ' + P + ' yet.');
    const rest = solve(parts, env);
    if (rest.short) return no(SHORT);
    if (rest.v(pin) < 2.5) return no(P[0].toUpperCase() + P.slice(1) + ' reads LOW before anyone presses. Its wire and the GND wire are on legs that are already joined.');
    for (const b of parts.filter(p => p.t === 'btn')) {
      const s = solve(parts, { ...env, pressed: new Set([b.id]) });
      if (s.short) return no(SHORT);
      if (s.v(pin) < 1.5) return yes('Button pulls ' + P + ' from HIGH to LOW.', { btn: b.id });
    }
    if (!parts.some(p => p.t === 'btn')) return no('There is no button on the board yet.');
    return no('Pressing the button does not pull ' + P + ' down to GND.');
  }
  function buzCheck(parts, pin) {
    const s = solve(parts, { out: { [pin]: 1 } });
    if (s.short) return no(SHORT);
    if (!used(parts, pin)) return no('Nothing is plugged into ' + pinName(pin) + ' yet.');
    const ok = buzzing(parts, s);
    return ok ? yes('Buzzer sounds from ' + pinName(pin) + '.') : no('The buzzer needs one leg on ' + pinName(pin) + ' and the other on GND.');
  }
  const buzzing = (parts, s) => parts.some(p => p.t === 'buz' && Math.abs(s.v(p.a) - s.v(p.b)) > 4);
  const adc = v => Math.max(0, Math.min(1023, Math.round(v / 5 * 1023)));
  function potCheck(parts, pin) {
    if (!used(parts, pin)) return no('Nothing is plugged into ' + pinName(pin) + ' yet.');
    const r = [0, .5, 1].map(k => solve(parts, { knob: k }));
    if (r.some(s => s.short)) return no('At one end of its turn the knob joins 5V to GND. The middle leg goes to ' + pinName(pin) + '.');
    const [a, m, b] = r.map(s => adc(s.v(pin)));
    if (Math.abs(a - b) > 900 && m > 400 && m < 620) return yes('Knob sweeps ' + pinName(pin) + ' from ' + Math.min(a, b) + ' to ' + Math.max(a, b) + '.');
    return no('Turning the knob moves ' + pinName(pin) + ' from ' + a + ' to ' + b + '. It should sweep 0 to 1023.');
  }
  function ldrCheck(parts, pin) {
    if (!used(parts, pin)) return no('Nothing is plugged into ' + pinName(pin) + ' yet.');
    const r = [0, 1].map(k => solve(parts, { light: k }));
    if (r.some(s => s.short)) return no(SHORT);
    const [d, b] = r.map(s => adc(s.v(pin)));
    if (d < 350 && b > 700) return yes('Light sensor moves ' + pinName(pin) + ' from ' + d + ' in the dark to ' + b + ' in bright light.');
    if (d > 700 && b < 350) return no('The sensor works, but upside down: more light gives a lower number. Swap the 5V and GND ends.');
    if (Math.abs(d - b) < 30) return no('Covering the sensor does not change ' + pinName(pin) + '. It stays near ' + b + '.');
    return no(pinName(pin)[0].toUpperCase() + pinName(pin).slice(1) + ' only moves from ' + d + ' to ' + b + '. Use a 10 k resistor from the sensor to GND.');
  }

  // LED screen: power, ground and three signal wires, each traced to where the sketch expects it
  function scrCheck(parts) {
    const to = a => reach(parts, a), P = to('S-VCC'), G = to('S-GND');
    if (P.has('GND') && P.has('5V')) return no(SHORT);
    if (P.has('GND') || G.has('5V')) return no('The screen’s power is the wrong way round. Swap VCC and GND before you plug in, because this can damage it.');
    if (!P.has('5V')) return no('The screen has no power yet. Wire 5V to its VCC pin.');
    if (!G.has('GND')) return no('The screen’s GND pin has no way back to GND.');
    for (const [s, d] of [['DIN', 'D11'], ['CS', 'D10'], ['CLK', 'D13']]) {
      const R = to('S-' + s); if (R.has(d)) continue;
      const other = [...R].find(x => /^(D\d+|A\d|GND|5V|3V3)$/.test(x));
      return no('The screen’s ' + s + (other ? ' pin is on ' + pinName(other) + ', but the sketch uses ' + pinName(d) + '.' : ' pin needs a wire to ' + pinName(d) + '.'));
    }
    return yes('Screen has power and all three signal wires.');
  }

  const other = R => [...R].find(x => /^(D\d+|A\d|GND|5V|3V3)$/.test(x));
  function rgbCheck(parts) {   // the colour screen: power, ground and one signal wire
    const to = a => reach(parts, a), P = to('R-VCC'), G = to('R-GND'), D = to('R-DIN');
    if (P.has('GND') && P.has('5V')) return no(SHORT);
    if (P.has('GND') || G.has('5V')) return no('The screen’s power is the wrong way round. Swap VCC and GND before you plug in, because this can damage it.');
    if (!P.has('5V')) return no('The screen has no power yet. Wire 5V to its VCC pin.');
    if (!G.has('GND')) return no('The screen’s GND pin has no way back to GND.');
    if (D.has('D6')) return D.has('GND') || D.has('5V') ? no('The screen’s DIN pin is joined to a power pin.') : yes('Screen has power, and one wire carries all its colours.');
    return no('The screen’s DIN' + (other(D) ? ' pin is on ' + pinName(other(D)) + ', but the sketch uses pin 6.' : ' pin needs a wire to pin 6.'));
  }
  function micCheck(parts, pin) {
    const to = a => reach(parts, a), P = to('M-VCC'), G = to('M-GND'), O = to('M-OUT');
    if (P.has('GND') && P.has('5V')) return no(SHORT);
    if (P.has('GND') || G.has('5V')) return no('The microphone’s power is the wrong way round. Swap VCC and GND before you plug in, because this can damage it.');
    if (!P.has('5V')) return no('The microphone has no power yet. Wire 5V to its VCC pin.');
    if (!G.has('GND')) return no('The microphone’s GND pin has no way back to GND.');
    if (O.has(pin)) return O.has('GND') || O.has('5V') ? no('The microphone’s OUT pin is joined to a power pin.') : yes('Microphone has power and its signal reaches ' + pinName(pin) + '.');
    return no(other(O) ? 'The microphone’s OUT pin is on ' + pinName(other(O)) + ', but the sketch listens on ' + pinName(pin) + '.' : 'The microphone’s OUT pin needs a wire to ' + pinName(pin) + '.');
  }
  // One servo on its own supply. j is 0 to 3; its signal belongs on pin 4 + j
  const JN = ['base', 'shoulder', 'elbow', 'grip'];
  function srvCheck(parts, j) {
    const to = a => reach(parts, a), n = 'J' + (j + 1) + '-', P = to(n + 'P'), G = to(n + 'G'), S = to(n + 'S'), plus = to('P-5V'), pin = 'D' + (4 + j), who = 'The ' + JN[j] + ' servo';
    if (plus.has('P-GND') || plus.has('GND')) return no('The servo supply’s + is joined straight to ground. On a real build, unplug it now.');
    if (to('5V').has('GND')) return no(SHORT);
    if (plus.has('5V')) return no('The servo supply’s + is joined to the Arduino’s 5V. Keep the two red sides apart and share only the ground.');
    if (P.has('5V')) return no(who + ' is running from the Arduino’s 5V pin, which cannot feed it. Use the separate supply.');
    if (P.has('GND') || P.has('P-GND') || G.has('P-5V')) return no(who + ' has + and − swapped.');
    if (!P.has('P-5V')) return no(who + ' has no power yet. Its + goes to the servo supply.');
    if (!G.has('P-GND')) return no(who + '’s − wire has no way back to the servo supply.');
    if (!G.has('GND')) return no('The two grounds are not joined, so ' + who.toLowerCase() + ' cannot read its signal. Link the blue rails.');
    if (!S.has(pin)) return no(who + (other(S) ? '’s signal is on ' + pinName(other(S)) + ', but the sketch uses ' + pinName(pin) + '.' : '’s signal wire needs to go to ' + pinName(pin) + '.'));
    return yes(who + ' has power, ground and its signal.');
  }

  // The robot: which pin drives what, and where each motor wire ends up
  function carWire(parts) {
    const to = a => reach(parts, a), plus = to('BT-POS'), minus = to('BT-NEG'), G = to('DR-GND'), pin = {};
    for (const n of ['ENA', 'IN1', 'IN2', 'IN3', 'IN4', 'ENB']) pin[n] = [...to('DR-' + n)].find(x => /^D\d+$/.test(x)) || null;
    const ends = m => [1, 2].map(k => [...to(m + '-' + k)].find(x => /^DR-OUT\d$/.test(x)) || null);
    return { plus, minus, G, pin, power: plus.has('DR-12V') && minus.has('DR-GND') && !plus.has('BT-NEG'), common: G.has('GND'), vin: plus.has('VIN'), left: ends('ML'), right: ends('MR'), eyes: carCheck(parts, 'sensor').ok };
  }
  function carCheck(parts, k) {
    const to = a => reach(parts, a);
    if (k === 'sensor') {
      const P = to('US-VCC'), S = to('US-GND');
      if (P.has('BT-POS')) return no('The distance sensor is on the battery’s 9 volts, which would destroy it. Move it to the 5V rail.');
      if (P.has('GND') || S.has('5V')) return no('The distance sensor’s power is the wrong way round. Swap VCC and GND.');
      if (!P.has('5V')) return no('The distance sensor needs 5V on its VCC pin.'); if (!S.has('GND')) return no('The distance sensor’s GND has no way back to GND.');
      for (const [n, d] of [['TRIG', 'D12'], ['ECHO', 'D11']]) { const R = to('US-' + n); if (!R.has(d)) return no('The distance sensor’s ' + n + (other(R) ? ' is on ' + pinName(other(R)) + ', but the sketch uses ' + pinName(d) + '.' : ' needs a wire to ' + pinName(d) + '.')); }
      return yes('Distance sensor has power and both signal wires.');
    }
    const c = carWire(parts), side = k === 'left' ? 'left' : 'right';
    if (k === 'power') {
      if (c.plus.has('BT-NEG') || c.plus.has('GND')) return no('The battery’s + and − are joined. On a real build, switch it off now.');
      if (c.plus.has('5V') || to('DR-12V').has('5V')) return no('The battery’s 9 volts reach the 5V rail. That would destroy the Arduino, so take that wire out.');
      if (c.minus.has('DR-12V') || c.plus.has('DR-GND')) return no('The battery is the wrong way round at the driver. That would destroy it.');
      if (!c.plus.has('DR-12V')) return no('The battery’s + wire needs to reach the driver’s 12V terminal.'); if (!c.minus.has('DR-GND')) return no('The battery’s − wire needs to reach the driver’s GND.');
      if (!c.common) return no('The driver and the Arduino do not share a ground, so the driver cannot read its orders.'); if (!c.vin) return no('The Arduino needs battery power on VIN, or it stops when you unplug the USB cable.');
      return yes('Battery feeds the driver and the Arduino, and they share a ground.');
    }
    if (k === 'control') {
      for (const [n, d] of [['ENA', 'D5'], ['IN1', 'D7'], ['IN2', 'D8'], ['IN3', 'D9'], ['IN4', 'D10'], ['ENB', 'D6']]) if (!to('DR-' + n).has(d)) return no('The driver’s ' + n + (c.pin[n] ? ' is on ' + pinName(c.pin[n]) + ', but the sketch uses ' + pinName(d) + '.' : ' needs a wire to ' + pinName(d) + '.'));
      return yes('All six control wires reach the driver.');
    }
    const want = { left: ['DR-OUT1', 'DR-OUT2'], right: ['DR-OUT3', 'DR-OUT4'] }, there = s => c[s].slice().sort().join() === want[s].join();
    if (k !== 'forward') return there(side) ? yes('The ' + side + ' motor is connected.') : no('The ' + side + ' motor’s two wires go to ' + (side === 'left' ? 'OUT1 and OUT2.' : 'OUT3 and OUT4.'));
    if (!there('left') || !there('right')) return no('Connect both motors, then check which way they turn.');
    const back = [c.left[0] !== 'DR-OUT1' && 'left', c.right[0] !== 'DR-OUT4' && 'right'].filter(Boolean);
    return back.length ? no((back.length > 1 ? 'Both wheels roll' : 'The ' + back[0] + ' wheel rolls') + ' backwards. Run the wheel test to see it, then swap ' + (back.length > 1 ? 'each' : 'that') + ' motor’s two wires at the driver.') : yes('Both wheels roll forwards.');
  }

  // Where is current flowing? One route for each part that is carrying some:
  // a list of hops {p, from, to} from a source to ground. Hops meet inside joined strips.
  function trace(parts, env, sol) {
    const out = env.out || {}, pressed = env.pressed || new Set();
    const strong = new Set(['5V', '3V3', ...Object.keys(out).filter(p => out[p])]), sink = new Set(['GND', 'P-GND', ...Object.keys(out).filter(p => !out[p])]), weak = new Set(env.pull || []);
    const hops = p => {
      const L = legs(p), two = (i, j) => [{ p, from: L[i], to: L[j] }, { p, from: L[j], to: L[i] }];
      if (p.t === 'wire') return p.dead ? [] : two(0, 1);
      if (p.t === 'btn') return [...two(0, 2), ...two(1, 3), ...(pressed.has(p.id) ? two(0, 1) : [])];
      if (p.t === 'led') return sol.led[p.id] > .05 ? [{ p, from: L[0], to: L[1] }] : [];
      if (p.t === 'pot') return [...two(0, 1), ...two(1, 2)];
      return /^(buz|scr|mic|srv|drv|us)$/.test(p.t) ? [] : two(0, 1);
    };
    // shortest chain of hops from strip s to any strip in goal; back = walk against the current
    const walk = (s, goal, skip, back) => {
      const seen = { [s]: null }, q = [s];
      while (q.length) {
        const n = q.shift();
        if (goal.has(n)) { const r = []; for (let k = n; seen[k]; k = seen[k].prev) r.push(seen[k].hop); return back ? r : r.reverse(); }
        for (const p of parts) if (p !== skip) for (const h of hops(p)) {
          const a = strip(back ? h.to : h.from), b = strip(back ? h.from : h.to);
          if (a === n && !(b in seen)) { seen[b] = { prev: n, hop: h }; q.push(b); }
        }
      }
      return null;
    };
    const routes = [];
    const via = (p, a, b, from, soft, to = sink) => { const x = walk(strip(a), from, p, true), y = x && walk(strip(b), to, p, false); if (y) routes.push({ part: p, weak: soft, hops: [...x, { p, from: a, to: b }, ...y] }); return !!y; };
    for (const p of parts) {
      const L = legs(p);
      if (p.t === 'led' && sol.led[p.id] > .05) via(p, L[0], L[1], strong);
      if (p.t === 'buz' && Math.abs(sol.v(L[0]) - sol.v(L[1])) > 4) via(p, L[0], L[1], strong, true) || via(p, L[1], L[0], strong, true);
      if (p.t === 'srv') via(p, L[0], L[1], new Set(['P-5V', '5V']), true);
      if (p.t === 'drv' && env.batt) via(p, L[0], L[1], new Set(['BT-POS']), false, new Set(['BT-NEG']));
      if (p.t === 'scr' || p.t === 'mic' || p.t === 'us') via(p, L[0], L[1], new Set(['5V']), true);
      if (p.t === 'ldr') via(p, L[0], L[1], new Set(['5V']), true) || via(p, L[1], L[0], new Set(['5V']), true);
      if (p.t === 'pot') {   // try both directions and keep the shorter, so the path never detours through another knob
        const n = routes.length; via(p, L[0], L[2], new Set(['5V']), true); via(p, L[2], L[0], new Set(['5V']), true);
        if (routes.length - n === 2) routes.splice(routes[n].hops.length <= routes[n + 1].hops.length ? n + 1 : n, 1);
      }
      if (p.t === 'btn' && pressed.has(p.id)) via(p, L[0], L[1], weak, true) || via(p, L[1], L[0], weak, true);
    }
    return routes;
  }
  const Eng = { reach, micCheck, srvCheck, scrCheck, carWire, carCheck, rgbCheck, ldrOhms, ldrCheck, trace, strip, legs, solve, place, pinName, ledCheck, btnCheck, buzCheck, potCheck, buzzing, adc };
  if (typeof module !== 'undefined') module.exports = Eng; else root.Eng = Eng;
})(this);
