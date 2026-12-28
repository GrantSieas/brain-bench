// The welcome page: a circuit board. The switch completes the circuit, which lights the title and the four chips.
(function (root) {
  const FONT = { B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'], R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'], A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'], I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'], N: ['10001', '11001', '10101', '10101', '10011', '10001', '10001'], E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'], C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'], H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'] };
  const COLS = 31, ROWS = 17, KEY = 'brain-bench-power';
  function title() {
    const lit = new Set(); ['BRAIN', 'BENCH'].forEach((word, l) => [...word].forEach((ch, i) => FONT[ch].forEach((row, r) => [...row].forEach((b, c) => { if (b === '1') lit.add((1 + i * 6 + c) + ',' + (1 + l * 8 + r)); }))));
    let s = '';
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) s += lit.has(x + ',' + y) ? `<g class="px" style="--i:${x + y}"><circle class="halo" cx="${x * 10 + 5}" cy="${y * 10 + 5}" r="7"/><circle cx="${x * 10 + 5}" cy="${y * 10 + 5}" r="3.9"/></g>` : `<circle class="dim" cx="${x * 10 + 5}" cy="${y * 10 + 5}" r="3.2"/>`;
    return `<svg viewBox="0 0 ${COLS * 10} ${ROWS * 10}" aria-hidden="true">${s}</svg>`;
  }
  const ABOUT = { learn: 'Short lessons with something to try in each one.', fun: 'A piano, a light-up game, a robotic arm, a little robot and more.', brain: 'Reaction time, a Stroop task, memory span and more.', fault: 'Broken circuits. Find the fault and fix it.' };
  let on = false, el, built = false, wait = 0;
  try { on = localStorage.getItem(KEY) === '1'; } catch (e) {}

  function build() {
    built = true;
    el.innerHTML = `<svg class="tracks" aria-hidden="true"></svg>
    <div class="hero"><h1 class="panel" aria-label="Brain bench">${title()}</h1>
      <div class="intro"><p class="lede">Learn electronics by building things.</p><p>Wire circuits on screen, see why they work, then make them on your desk with an Arduino. You don’t need a kit to start.</p><p class="go"></p></div>
      <div class="power"><button role="switch" id="power" aria-label="Power" aria-describedby="powerSay"><i></i></button><p id="powerSay" aria-live="polite"></p></div></div>
    <div class="chips"></div>`;
    el.querySelector('#power').onclick = () => { on = !on; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) {} power(); };
    new ResizeObserver(() => { cancelAnimationFrame(wait); wait = requestAnimationFrame(wires); }).observe(el);
  }
  function power() {
    el.classList.toggle('on', on); el.querySelector('#power').setAttribute('aria-checked', on);
    el.querySelector('#powerSay').textContent = on ? 'Circuit complete. Current is flowing.' : 'Flip the switch to complete the circuit.';
  }
  // Copper tracks, measured from where things sit on the page. Corners are cut at 45 degrees, as on a real board.
  function track(ps) {
    let d = `M${ps[0]}`; for (let i = 1; i < ps.length - 1; i++) { const [a, b, c] = [ps[i - 1], ps[i], ps[i + 1]], cut = q => { const L = Math.hypot(q[0] - b[0], q[1] - b[1]) || 1, k = Math.min(14, L / 2) / L; return [b[0] + (q[0] - b[0]) * k, b[1] + (q[1] - b[1]) * k]; }; d += `L${cut(a)}L${cut(c)}`; }
    return d + `L${ps[ps.length - 1]}`;
  }
  function wires() {
    if (!el || !el.offsetWidth) return; const o = el.getBoundingClientRect(), box = q => { const r = (q.getBoundingClientRect ? q : el.querySelector(q)).getBoundingClientRect(); return { l: r.left - o.left, r: r.right - o.left, t: r.top - o.top, b: r.bottom - o.top, x: (r.left + r.right) / 2 - o.left, y: (r.top + r.bottom) / 2 - o.top }; };
    const P = box('.panel'), S = box('#power'), C = [...el.querySelectorAll('.chip')].map(box), W = o.width, H = o.height, T = [], first = C[0], cols = C.filter(c => Math.abs(c.t - first.t) < 4).length;
    T.push(track([[W, S.y], [S.r, S.y]]));   // supply comes in from the edge of the board
    T.push(S.l > P.r ? track(S.y < P.b - 24 ? [[S.l, S.y], [P.r, S.y]] : [[S.l, S.y], [(S.l + P.r) / 2, S.y], [(S.l + P.r) / 2, P.b - 40], [P.r, P.b - 40]]) : track([[S.x, S.t], [S.x, P.b]]));             // switch to title
    const from = i => P.l + (P.r - P.l) * (.2 + i * .2), gap = first.t - Math.max(P.b, S.b);
    if (cols === 4) C.forEach((c, i) => { const y = first.t - gap * .5 + (2 - i) * 13 - 6; T.push(track(Math.abs(from(i) - c.x) < 40 ? [[c.x, P.b], [c.x, c.t]] : [[from(i), P.b], [from(i), y], [c.x, y], [c.x, c.t]])); T.push(track([[c.x, c.b], [c.x, H]])); });
    else if (cols === 2) { const m = (C[0].r + C[1].l) / 2; C.forEach((c, i) => { const x = m + (i % 2 ? 5 : -5); T.push(track([[from(1) + (i % 2) * 10, P.b], [from(1) + (i % 2) * 10, first.t - 20], [x, first.t - 20], [x, c.y], [i % 2 ? c.l : c.r, c.y]])); }); for (const c of C.slice(2)) T.push(track([[c.x, c.b], [c.x, H]])); }
    else { const x = first.l / 2 - 1; C.forEach(c => T.push(track([[P.l + 14, P.b], [P.l + 14, P.b + 12], [x, P.b + 12], [x, c.y], [c.l, c.y]]))); T.push(track([[C[3].x, C[3].b], [C[3].x, H]])); }
    const svg = el.querySelector('.tracks'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = T.map(d => `<path class="cu" d="${d}"/>`).join('') + T.map(d => `<g class="flow" style="--d:.9s"><path d="${d}" stroke="#ffd21c" stroke-width="6"/></g>`).join('');
  }
  // groups: [{id, name, done, total, to}], go: {to, text}
  root.Home = { show(target, groups, go) {
    el = target; if (!built) build();
    el.querySelector('.go').innerHTML = ''; const a = document.createElement('a'); a.href = '#' + go.to; a.textContent = go.text; const f = document.createElement('a'); f.href = '#free-build'; f.textContent = 'Free build'; f.className = 'alt'; el.querySelector('.go').append(a, ...(go.to === 'free-build' ? [] : [f]));
    el.querySelector('.chips').innerHTML = groups.map(g => `<a class="chip" href="#${g.to}"><i class="lamp"></i><strong>${g.name}</strong><span>${ABOUT[g.id]}</span><small>${g.done ? g.done + ' of ' + g.total + ' done' : g.total + (g.id === 'learn' ? ' lessons' : g.id === 'fault' ? ' cases' : ' builds')}</small></a>`).join('');
    power(); wires(); if (document.fonts) document.fonts.ready.then(wires);
  } };
})(this);
