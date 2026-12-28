// The Learn track: eight short lessons. Each has a thing to try, the idea, why it matters and two questions.
(function (root) {
  const INK = '#06323a', RED = '#d9281e', LEDC = { red: '#ee2b22', yellow: '#ffd21c', green: '#1fbf4a', blue: '#2f7cf6' }, DROP = { red: 1.8, yellow: 1.9, green: 2.1, blue: 2.9 };
  // moving dots along a path; speed follows the current
  const flow = (d, mA, color = '#ffc61a') => mA < .005 ? '' : `<g class="flow" style="--d:${(18 / Math.min(150, 10 + Math.sqrt(mA) * 18)).toFixed(3)}s"><path d="${d}" stroke="${INK}" stroke-width="11"/><path d="${d}" stroke="${color}" stroke-width="7"/></g>`;
  const svg = (w, h, s, label) => `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${s}</svg>`;
  const txt = (x, y, s, o = '') => `<text x="${x}" y="${y}" font-size="17" fill="${INK}" text-anchor="middle" ${o}>${s}</text>`;
  const bulb = (x, y, color, g, r = 24) => `${g > .01 ? `<circle cx="${x}" cy="${y}" r="${r * (1.5 + g * 1.3)}" fill="${LEDC[color]}" opacity="${(.12 + g * .28).toFixed(2)}"/>` : ''}<circle cx="${x}" cy="${y}" r="${r}" fill="${LEDC[color]}" stroke="${INK}" stroke-width="2.5"/><circle cx="${x}" cy="${y}" r="${r}" fill="#1a0f00" opacity="${(.5 * (1 - g)).toFixed(2)}"/><circle cx="${x - r * .3}" cy="${y - r * .35}" r="${r * .28}" fill="#fff" opacity=".7"/>`;
  const battery = (x, y, v) => `<rect x="${x - 27}" y="${y - 52}" width="54" height="104" rx="8" fill="#17191b"/><rect x="${x - 27}" y="${y - 52}" width="54" height="34" rx="8" fill="${RED}"/><rect x="${x - 11}" y="${y - 61}" width="22" height="10" rx="2" fill="#a9b2b5"/>${txt(x, y - 29, '+', 'fill="#fff" font-weight="650" style="fill:#fff"')}${txt(x, y + 14, v, 'style="fill:#fff;font-weight:650"')}${txt(x, y + 40, '−', 'style="fill:#fff"')}`;
  const loop = 'M110 88V50H530V270H110V192';
  const wire = d => `<path d="${d}" fill="none" stroke="#8b9497" stroke-width="13" stroke-linejoin="round"/>`;
  const slider = (id, label, min, max, val, step = 1) => `<label for="${id}">${label}<input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"></label>`;
  const q = (el, id) => el.querySelector('#' + id);
  const set = (el, sel, h) => { el.querySelector(sel).innerHTML = h; };
  const frame = (el, controls) => { el.innerHTML = `<div class="pic"></div><div class="big" aria-live="polite"></div><div class="ctl">${controls}</div>`; };

  const L = [
    {
      id: 'learn-current', name: 'Current', title: 'Voltage, current and resistance',
      text: ['Electricity is charge on the move. Voltage is how hard it is pushed, in volts. Current is how much flows, in amps, or thousandths of an amp (mA). Resistance is how much the path holds it back, in ohms (Ω).', 'The three are tied together by Ohm’s law: current = voltage ÷ resistance. Move the sliders and watch the dots.'],
      why: 'Every part has a limit on how much current it can take. An Arduino gives you a fixed 5 volts, so resistance is the thing you choose. Nearly every resistor you place is there to set a current.',
      demo(el) {
        frame(el, slider('dV', 'Voltage', 1, 9, 5, .5) + slider('dR', 'Resistance', 100, 2000, 400, 20));
        const go = () => {
          const v = +q(el, 'dV').value, r = +q(el, 'dR').value, i = v / r * 1000, h = 30 - (r - 100) / 1900 * 24;
          set(el, '.pic', svg(640, 310, wire(loop) + `<path d="M230 24H410V76H230z" fill="#e2c08d" stroke="#a5814c" stroke-width="2"/><rect x="222" y="${50 - h / 2}" width="196" height="${h}" fill="#8b9497"/>` + flow(loop, i) + battery(110, 140, v + ' V') + txt(320, 108, 'Resistor: ' + r + ' Ω') + txt(320, 246, 'The same current flows all the way round'), 'A battery pushing current round a loop through a resistor'));
          set(el, '.big', `${v} V ÷ ${r} Ω = <b>${i.toFixed(1)} mA</b>`);
        };
        el.oninput = go; go();
      },
      quiz: [
        ['You double the resistance and leave the voltage alone. What does the current do?', ['It doubles', 'It halves', 'It stays the same'], 1, 'Current is voltage ÷ resistance. Divide by twice as much and you get half.'],
        ['On an Arduino project, what do you usually change to control the current?', ['The voltage', 'The resistance', 'The length of the wire'], 1, 'The pins give a fixed 5 volts, so you choose the resistor.']],
      use: 'stimulus-light'
    },
    {
      id: 'learn-loop', name: 'Loops', title: 'A circuit is a loop',
      text: ['Current only flows when it has a complete path out from the source and back again. Break the path anywhere and it stops everywhere at once.', 'Try the switch, cut each wire, and turn the LED round. An LED is a one-way part: it only lets current through from its long leg to its short leg.'],
      why: 'When something on your board is dead, the question is always the same: where does the loop break? That is why every part in these builds ends up wired to GND, the way home.',
      demo(el) {
        const s = { sw: false, top: false, bot: false, flip: false };
        frame(el, '<button id="dS"></button><button id="dT"></button><button id="dB"></button><button id="dF"></button>');
        const go = () => {
          const why = !s.sw ? 'The switch is open.' : s.top ? 'The top wire is cut.' : s.bot ? 'The bottom wire is cut, so there is no way back.' : s.flip ? 'The LED is backwards.' : '', on = !why;
          const cut = (x, y) => `<rect x="${x - 16}" y="${y - 14}" width="32" height="28" fill="#fff"/><path d="M${x - 24} ${y - 13}l10 26M${x + 14} ${y - 13}l10 26" stroke="${RED}" stroke-width="4"/>`;
          set(el, '.pic', svg(640, 310, wire(loop) + (on ? flow(loop, 14) : '') + (s.top ? cut(420, 50) : '') + (s.bot ? cut(320, 270) : '')
            + `<rect x="196" y="30" width="88" height="40" fill="#fff"/><circle cx="200" cy="50" r="9" fill="${INK}"/><circle cx="280" cy="50" r="9" fill="${INK}"/><path d="M200 50L${s.sw ? '280 50' : '270 12'}" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>` + txt(240, 100, s.sw ? 'Switch closed' : 'Switch open')
            + battery(110, 140, '5 V') + bulb(530, 160, 'red', on ? 1 : 0, 28) + txt(576, s.flip ? 210 : 122, '+', 'font-weight="650"') + txt(576, s.flip ? 122 : 210, '−', 'font-weight="650"') + `<rect x="376" y="256" width="72" height="28" rx="8" fill="#e2c08d" stroke="#a5814c" stroke-width="2"/>` + txt(412, 246, 'Resistor'), 'A loop with a battery, switch, LED and resistor'));
          set(el, '.big', on ? '<b>Light on.</b> The loop is complete.' : '<b>Light off.</b> ' + why);
          q(el, 'dS').textContent = s.sw ? 'Open the switch' : 'Close the switch'; q(el, 'dT').textContent = s.top ? 'Mend the top wire' : 'Cut the top wire'; q(el, 'dB').textContent = s.bot ? 'Mend the bottom wire' : 'Cut the bottom wire'; q(el, 'dF').textContent = 'Turn the LED round';
        };
        el.oninput = null; el.onclick = e => { const k = { dS: 'sw', dT: 'top', dB: 'bot', dF: 'flip' }[e.target.id]; if (k) { s[k] = !s[k]; go(); } }; go();
      },
      quiz: [
        ['An LED’s long leg is wired to pin 9. Its short leg is in an empty column. What happens?', ['It lights dimly', 'It stays dark', 'It burns out'], 1, 'There is no way back to ground, so no current flows at all.'],
        ['In a single loop, where is the current largest?', ['Just after the source', 'Just before ground', 'It is the same everywhere'], 2, 'Current is not used up on the way round. What leaves the source comes back to it.']],
      use: 'traffic-light'
    },
    {
      id: 'learn-breadboard', name: 'Breadboard', title: 'Inside the breadboard',
      text: ['A breadboard lets you join parts without solder. Under the holes are metal strips. Two leads pushed into the same strip are connected, as if you had twisted them together.', 'Each column has two strips of five holes, one on each side of the middle gap. The long rails along the edges are single strips. Can you tell which pairs are joined?'],
      why: 'Most beginner faults are a lead one hole away from where it should be. Once you can see the strips in your head, you can check a circuit by eye.',
      demo(el) {
        const C = 12, x = c => 60 + c * 47, Y = [34, 60, 104, 128, 152, 176, 200, 248, 272, 296, 320, 344], strips = i => i < 2;
        const key = ([r, c]) => i2(r) + (r < 2 ? '' : ':' + c), i2 = r => r < 2 ? 'rail' + r : r < 7 ? 'top' : 'bottom';
        let a, b, told = null, streak = 0, see = false;
        const R = n => Math.floor(Math.random() * n);
        const deal = () => { told = null; do { a = [R(12), R(C)]; const near = Math.random() < .6; b = near ? (a[0] < 2 ? [a[0], R(C)] : [a[0] < 7 ? 2 + R(5) : 7 + R(5), a[1]]) : [R(12), Math.max(0, Math.min(C - 1, a[1] + R(3) - 1))]; } while (a + '' === b + ''); };
        frame(el, '<button id="dY" class="main">Joined</button><button id="dN" class="main">Not joined</button><button id="dX"></button>');
        const go = () => {
          let s = '<rect x="22" y="10" width="600" height="358" rx="8" fill="#fbfbf8" stroke="#c9cfca" stroke-width="2"/><rect x="22" y="216" width="600" height="16" fill="#e3e3dc"/>';
          const show = see || told !== null;
          if (show) { for (let r = 0; r < 2; r++) s += `<rect x="48" y="${Y[r] - 9}" width="${x(C - 1) - 36}" height="18" rx="5" fill="#ffd98a"/>`; for (let c = 0; c < C; c++) s += `<rect x="${x(c) - 9}" y="${Y[2] - 10}" width="18" height="${Y[6] - Y[2] + 20}" rx="5" fill="#ffd98a"/><rect x="${x(c) - 9}" y="${Y[7] - 10}" width="18" height="${Y[11] - Y[7] + 20}" rx="5" fill="#ffd98a"/>`; }
          s += `<path d="M50 20H600" stroke="${RED}" stroke-width="2"/><path d="M50 76H600" stroke="#2a5bd0" stroke-width="2"/>`;
          for (let r = 0; r < 12; r++) for (let c = 0; c < C; c++) s += `<rect x="${x(c) - 4}" y="${Y[r] - 4}" width="8" height="8" fill="#4d5557"/>`;
          for (const [r, c] of [a, b]) s += `<circle cx="${x(c)}" cy="${Y[r]}" r="12" fill="none" stroke="#c2006b" stroke-width="5"/>`;
          set(el, '.pic', svg(644, 378, s, 'A small breadboard with two holes ringed'));
          const same = key(a) === key(b);
          set(el, '.big', told === null ? 'Are the two ringed holes joined?' : `<b>${told ? 'Right.' : 'Not this time.'}</b> ${same ? 'They share a strip.' : a[0] > 1 && b[0] > 1 && a[1] === b[1] ? 'Same column, but the gap separates them.' : 'They are on different strips.'}${streak > 1 ? ' ' + streak + ' in a row.' : ''}`);
          q(el, 'dY').hidden = q(el, 'dN').hidden = told !== null; q(el, 'dX').textContent = told !== null ? 'Next pair' : see ? 'Hide the strips' : 'Show the strips';
        };
        el.oninput = null; el.onclick = e => { const id = e.target.id, same = key(a) === key(b); if (id === 'dY' || id === 'dN') { told = same === (id === 'dY'); streak = told ? streak + 1 : 0; } else if (id === 'dX') { if (told !== null) deal(); else see = !see; } else return; go(); };
        deal(); go();
      },
      quiz: [
        ['Rows are lettered a to e below the gap and f to j above it. Which hole is joined to b7?', ['b8', 'e7', 'f7'], 1, 'b7 and e7 are in the same column on the same side. f7 is across the gap, and b8 is the next column.'],
        ['Why does an LED need its two legs in different columns?', ['So it fits', 'In one column its legs would be joined together', 'So it points the right way'], 1, 'A shared strip would give current a way round the LED, and no voltage would build up across it.']],
      use: 'pocket-piano'
    },
    {
      id: 'learn-led', name: 'LEDs', title: 'LEDs and their resistors',
      text: ['An LED takes a fixed bite out of the voltage, about 2 volts, and then barely resists at all. On its own it would let far too much current through. The resistor takes up the voltage that is left and sets the current.', 'So: current = (5 V − LED drop) ÷ resistance. Pick a colour and a resistor.'],
      why: 'An ordinary LED is rated for 20 mA. 220 Ω keeps every common colour under that at 5 volts, which is why kits come with so many of them. Coloured bands tell you the value, so you can check before you power up.',
      demo(el) {
        const R = [47, 100, 220, 330, 1000, 4700, 10000], BC = ['#111', '#6b3a16', '#c62518', '#e8790c', '#f2c500', '#1d8f3f', '#2458c7', '#7b3fb0', '#8a8f92', '#fff'], BN = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white'];
        let color = 'red';
        frame(el, slider('dR', 'Resistor', 0, R.length - 1, 2) + ['red', 'yellow', 'green', 'blue'].map(c => `<button data-c="${c}">${c[0].toUpperCase() + c.slice(1)}</button>`).join(''));
        const go = () => {
          const r = R[+q(el, 'dR').value], i = (5 - DROP[color]) / r * 1000, s = String(r), b = [+s[0], +s[1], s.length - 2], g = Math.min(1, Math.sqrt(i / 14)), d = 'M50 110H590';
          set(el, '.pic', svg(640, 230, wire(d) + flow(d, i) + `<rect x="150" y="76" width="190" height="68" rx="24" fill="#e2c08d" stroke="#a5814c" stroke-width="2"/>${[...b.map(n => BC[n]), '#c99a1d'].map((c, k) => `<rect x="${182 + k * 34 + (k === 3 ? 10 : 0)}" y="77" width="17" height="66" fill="${c}"/>`).join('')}` + bulb(470, 110, color, g, 34) + (i > 20 ? `<circle cx="470" cy="110" r="48" fill="none" stroke="${RED}" stroke-width="5" stroke-dasharray="9 7"/>` : '') + txt(245, 178, (r >= 1000 ? r / 1000 + ' kΩ' : r + ' Ω') + ': ' + b.map(n => BN[n]).join(', ') + ', gold') + txt(470, 190, 'Drops ' + DROP[color] + ' V') + txt(50, 80, '5 V', 'font-weight="650"') + txt(590, 80, 'GND', 'font-weight="650"'), 'A resistor and an LED in a row between 5 volts and ground'));
          set(el, '.big', `(5 − ${DROP[color]}) V ÷ ${r} Ω = <b>${i < 1 ? i.toFixed(2) : i.toFixed(1)} mA</b> ${i > 20 ? 'Too much. The LED is rated for 20 mA.' : i < 1.5 ? 'Safe, but hard to see in a bright room.' : 'Safe and easy to see.'}`);
          el.querySelectorAll('[data-c]').forEach(x => x.setAttribute('aria-pressed', x.dataset.c === color));
        };
        el.oninput = go; el.onclick = e => { if (e.target.dataset.c) { color = e.target.dataset.c; go(); } }; go();
      },
      quiz: [
        ['Which is the brightest safe choice for a red LED on 5 volts?', ['47 Ω', '220 Ω', '10 kΩ'], 1, '47 Ω would pass about 68 mA, well over the limit. 10 kΩ passes about a third of a milliamp.'],
        ['Your LED is dark and the wiring looks right. What is the quickest thing to try?', ['Turn it round', 'Remove the resistor', 'Use a bigger resistor'], 0, 'LEDs work one way only, so a reversed one is the most common cause. Never test by removing the resistor.']],
      use: 'night-light'
    },
    {
      id: 'learn-buttons', name: 'Buttons', title: 'Pins that push, pins that listen',
      text: ['A digital pin knows two states: HIGH, near 5 volts, and LOW, near 0. Set as an output, it pushes one of those out. Set as an input, it reports which one it sees.', 'An input wired to nothing drifts. The fix is a pull-up: a resistor that gently holds the pin at 5 volts until a button ties it to ground. Turn it off and see what the pin reads.'],
      why: 'The Arduino has pull-ups built in, and INPUT_PULLUP switches one on. That is why your buttons need only two wires, and why the code checks for LOW to mean pressed. It feels backwards for about a day.',
      demo(el) {
        let pull = true, down = false, noise = 2.1, on = true;
        frame(el, '<button id="dP" class="main">Hold to press the button</button><button id="dU"></button>');
        const go = () => {
          const v = down ? 0 : pull ? 5 : noise, hi = v > 2.5, path = 'M320 40V150M320 150V262';
          set(el, '.pic', svg(640, 310, wire('M320 40V262') + `<rect x="230" y="135" width="0" height="0"/><path d="M320 150H470" stroke="#8b9497" stroke-width="13"/>` + (pull && down ? flow(path, .15) : '')
            + (pull ? `<rect x="303" y="62" width="34" height="62" rx="10" fill="#e2c08d" stroke="#a5814c" stroke-width="2"/>` + txt(228, 98, 'Pull-up resistor') : `<rect x="308" y="56" width="24" height="74" fill="#fff"/>` + txt(228, 98, 'No pull-up'))
            + `<rect x="304" y="186" width="32" height="48" fill="#fff"/><circle cx="320" cy="184" r="8" fill="${INK}"/><circle cx="320" cy="236" r="8" fill="${INK}"/><path d="M320 236L${down ? '320 184' : '352 192'}" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>` + txt(236, 216, 'Button')
            + txt(320, 28, '5 V', 'font-weight="650"') + txt(320, 296, 'GND', 'font-weight="650"')
            + `<rect x="466" y="104" width="146" height="92" rx="10" fill="#00797f"/>` + txt(539, 134, 'Pin 2 reads', 'style="fill:#fff"') + `<text x="539" y="176" text-anchor="middle" font-size="32" font-weight="650" fill="#fff">${hi ? 'HIGH' : 'LOW'}</text>`, 'A pin joined to 5 volts through a pull-up resistor and to ground through a button'));
          set(el, '.big', `<b>${v.toFixed(1)} V</b> ${down ? 'The button joins the pin straight to ground.' : pull ? 'The pull-up holds the pin at 5 volts.' : 'Floating. It picks up stray noise and reads at random.'}`);
          q(el, 'dU').textContent = pull ? 'Turn the pull-up off' : 'Turn the pull-up on';
        };
        const t = setInterval(() => { if (!pull && !down) { noise = Math.random() * 5; go(); } }, 700), b = q(el, 'dP'), hold = x => { if (down !== x) { down = x; go(); } };
        b.onpointerdown = e => { e.preventDefault(); b.focus(); hold(true); }; b.onpointerup = b.onpointerleave = b.onpointercancel = b.onblur = () => hold(false);
        b.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hold(true); } }; b.onkeyup = () => hold(false);
        el.oninput = null; el.onclick = e => { if (e.target.id === 'dU') { pull = !pull; go(); } }; go(); return () => clearInterval(t);
      },
      quiz: [
        ['With INPUT_PULLUP, what does the pin read while you hold the button?', ['HIGH', 'LOW', 'It depends'], 1, 'The button ties the pin to ground, and that beats the weak pull-up.'],
        ['An input pin is wired to nothing and has no pull-up. What will it read?', ['Always LOW', 'Always HIGH', 'You cannot predict it'], 2, 'Nothing sets its voltage, so nearby wires and even your hand can move it.']],
      use: 'quick-draw'
    },
    {
      id: 'learn-analog', name: 'Sensors', title: 'Reading the in-between',
      text: ['Light, heat and knobs do not come as on or off. The analog pins, A0 to A5, measure a voltage anywhere from 0 to 5 and give you a number from 0 to 1023.', 'A light sensor changes its resistance, and pins cannot measure resistance. So you put it in a row with a fixed resistor. The two share the 5 volts, and the bigger one takes the bigger share. Slide the light and watch the middle.'],
      why: 'This arrangement is called a voltage divider. A knob is one in a single package. Once you know it, you can add almost any sensor whose resistance changes: light, heat, bend or pressure.',
      demo(el) {
        frame(el, slider('dL', 'Light on the sensor', 0, 100, 60));
        const go = () => {
          const l = q(el, 'dL').value / 100, r = Eng.ldrOhms(l), v = 5 * 10000 / (r + 10000), n = Math.round(v / 5 * 1023), k = x => x >= 1000 ? (x / 1000).toFixed(x < 10000 ? 1 : 0) + ' k' : Math.round(x) + ' ', H = 200, y = 50 + H * (1 - v / 5);
          set(el, '.pic', svg(640, 310, `<rect x="40" y="50" width="26" height="${H}" rx="4" fill="#dfe7e6"/><rect x="40" y="${y}" width="26" height="${250 - y}" rx="4" fill="#ffc61a"/><path d="M40 ${y}H78" stroke="${INK}" stroke-width="3"/>` + txt(56, 36, '5 V') + txt(56, 276, '0 V')
            + wire('M230 40V266M230 150H440') + flow('M230 40V266', 5 / (r + 10000) * 1000)
            + `<circle cx="230" cy="96" r="30" fill="#f0c98a" stroke="${INK}" stroke-width="2.5"/><path d="M212 88h36v8h-36v8h36" fill="none" stroke="#a3431c" stroke-width="4"/>${[0, 1, 2].map(i => `<path d="M${146 + i * 6} ${66 + i * 18}l28 10" stroke="#e8a800" stroke-width="5" stroke-linecap="round" opacity="${l.toFixed(2)}"/>`).join('')}<rect x="213" y="176" width="34" height="62" rx="10" fill="#e2c08d" stroke="#a5814c" stroke-width="2"/>`
            + txt(268, 88, 'Light sensor', 'text-anchor="start" style="text-anchor:start"') + txt(268, 112, k(r) + 'Ω, takes ' + (5 - v).toFixed(1) + ' V', 'style="text-anchor:start"') + txt(262, 204, 'Fixed resistor', 'style="text-anchor:start"') + txt(262, 228, '10 kΩ, takes ' + v.toFixed(1) + ' V', 'style="text-anchor:start"') + txt(230, 28, '5 V', 'font-weight="650"') + txt(230, 292, 'GND', 'font-weight="650"')
            + `<rect x="440" y="106" width="172" height="92" rx="10" fill="#00797f"/>` + txt(526, 136, 'analogRead(A0)', 'style="fill:#fff"') + `<text x="526" y="178" text-anchor="middle" font-size="34" font-weight="650" fill="#fff">${n}</text>`, 'A light sensor and a fixed resistor sharing 5 volts, with A0 reading the point between'));
          set(el, '.big', `<b>${v.toFixed(2)} V</b> ÷ 5 V × 1023 = <b>${n}</b>`);
        };
        el.oninput = go; el.onclick = null; go();
      },
      quiz: [
        ['analogRead gives 512. About what voltage is on the pin?', ['0.5 V', '2.5 V', '5 V'], 1, '512 is about halfway to 1023, and halfway to 5 volts is 2.5.'],
        ['Why does the light sensor need a second resistor?', ['To protect the sensor', 'To turn changing resistance into changing voltage', 'To make it more sensitive to colour'], 1, 'The pin measures voltage. The pair splits the 5 volts, and the split moves with the light.']],
      use: 'night-light'
    },
    {
      id: 'learn-fading', name: 'Fading', title: 'Fading with on and off',
      text: ['A digital pin can only be fully on or fully off. To dim a light, the Arduino switches it hundreds of times a second and changes how much of each cycle is on. Your eye blends it into one brightness.', 'This is pulse-width modulation, or PWM. analogWrite(pin, 0 to 255) sets the share of time spent on.'],
      why: 'The same trick sets the speed of a motor and mixes colours in an RGB light. Only pins marked ~ on the Uno can do it: 3, 5, 6, 9, 10 and 11.',
      demo(el) {
        frame(el, slider('dD', 'analogWrite value', 0, 255, 64));
        const go = () => {
          const n = +q(el, 'dD').value, d = n / 255, W = 112; let p = '', f = '';
          for (let i = 0; i < 4; i++) { const x = 40 + i * W; p += `${i ? 'L' : 'M'}${x} ${d ? 70 : 210}` + (d ? `H${x + W * d}` : '') + (d < 1 ? `V210H${x + W}` : `H${x + W}`) + (d && d < 1 && i < 3 ? 'V70' : ''); f += `<rect x="${x}" y="70" width="${W * d}" height="140" fill="#ffc61a"/>`; }
          const y = 210 - 140 * d;
          set(el, '.pic', svg(640, 290, f + `<path d="M40 210H488" stroke="#c9cfca" stroke-width="2"/><path d="${p}" fill="none" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><path d="M40 ${y}H488" stroke="${RED}" stroke-width="3" stroke-dasharray="9 7"/>` + txt(20, 76, '5') + txt(20, 216, '0') + txt(264, 244, 'Four cycles, about 2 ms each') + `<text x="264" y="42" text-anchor="middle" font-size="17" fill="${INK}">Dashed line: average, ${(5 * d).toFixed(1)} V</text>` + bulb(566, 140, 'yellow', Math.pow(d, .6), 32), 'A square wave whose on-time grows with the slider, beside an LED'));
          set(el, '.big', `analogWrite(9, ${n}) is on <b>${Math.round(d * 100)}%</b> of the time`);
        };
        el.oninput = go; el.onclick = null; go();
      },
      quiz: [
        ['analogWrite(9, 64) keeps the pin on for about how much of the time?', ['A quarter', 'Two thirds', 'All of it, at a lower voltage'], 0, '64 is about a quarter of 255. The voltage is still a full 5 volts whenever the pin is on.'],
        ['You want to fade an LED on pin 8, and analogWrite only turns it on or off. Why?', ['The resistor is too large', 'Pin 8 has no ~ mark', 'Pin 8 is broken'], 1, 'Only the ~ pins have the timing hardware. Move the wire to pin 9 and change the number in the sketch.']],
      use: 'safe-cracker'
    },
    {
      id: 'learn-code', name: 'Code', title: 'How a sketch runs',
      text: ['A sketch is a list of instructions, carried out one line at a time from top to bottom. setup() runs once, when the board gets power. loop() then runs again and again until you unplug it.', 'Step through this one and watch what each line changes.'],
      why: 'The board does exactly what the line says, then moves on. When a project misbehaves, reading it one step at a time like this will usually show you the moment it goes wrong.',
      demo(el) {
        const C = ['int count = 0;', '', 'void setup() {', '  pinMode(9, OUTPUT);', '}', '', 'void loop() {', '  digitalWrite(9, HIGH);', '  delay(1000);', '  digitalWrite(9, LOW);', '  delay(1000);', '  count = count + 1;', '}'];
        const S = [[0, 'Makes a box in memory called count and puts 0 in it.'], [3, 'setup() runs once. Pin 9 is told to push voltage out.'], [7, 'Pin 9 goes to 5 volts and the light comes on.'], [8, 'Waits 1000 ms. The pin stays HIGH, but nothing else can happen.'], [9, 'Pin 9 drops to 0 volts and the light goes off.'], [10, 'Waits another second.'], [11, 'Takes what is in count, adds 1, and puts it back.'], [12, 'End of loop(). It goes back to the top of loop(), not to setup().']];
        let i = 0, on = false, n = 0, ms = 0, t = null;
        frame(el, '<button id="dN" class="main">Next line</button><button id="dG"></button><button id="dZ">Restart</button>');
        const go = () => {
          set(el, '.pic', `<div class="steps"><pre>${C.map((l, k) => `<span class="${k === S[i][0] ? 'now' : ''}">${l || ' '}</span>`).join('')}</pre>${svg(200, 230, bulb(100, 70, 'red', on ? 1 : 0, 30) + txt(100, 150, 'Pin 9: ' + (on ? 'HIGH' : 'LOW'), 'font-weight="650"') + txt(100, 180, 'count: ' + n) + txt(100, 210, 'Clock: ' + (ms / 1000) + ' s'), 'LED and variables')}</div>`);
          set(el, '.big', S[i][1]); q(el, 'dG').textContent = t ? 'Pause' : 'Play';
        };
        const next = () => { i = i === 7 ? 2 : i + 1; const l = S[i][0]; if (l === 7) on = true; if (l === 9) on = false; if (l === 8 || l === 10) ms += 1000; if (l === 11) n++; go(); }, halt = () => { clearInterval(t); t = null; };
        el.oninput = null; el.onclick = e => { const id = e.target.id; if (id === 'dN') { halt(); next(); } if (id === 'dG') { if (t) halt(); else t = setInterval(next, 1100); go(); } if (id === 'dZ') { halt(); i = n = ms = 0; on = false; go(); } }; go(); return halt;
      },
      quiz: [
        ['How often does setup() run?', ['Once, at power-up or reset', 'Before every loop()', 'Whenever you press a button'], 0, 'It runs once to get things ready. Everything that repeats belongs in loop().'],
        ['The sketch is in the middle of delay(1000) and you tap a button. Will a digitalRead on the next line notice?', ['Yes, always', 'Only if you are still holding it', 'No, never'], 1, 'digitalRead sees the pin at the moment it runs. A quick tap during the delay is over before anyone looks.']],
      use: 'traffic-light'
    }
  ];
  root.Les = L; if (typeof module !== 'undefined') module.exports = L;
})(this);
