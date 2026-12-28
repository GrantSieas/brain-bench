// Surprise faults: take a working circuit and break one thing, the way real circuits break.
// Loads before app.js.
(function (root) {
  const node = typeof module !== 'undefined', E = node ? require('./engine.js') : root.Eng, { strip, legs } = E;
  const KINDS = ['moved', 'dead', 'missing', 'flipped', 'value'];
  const DANGER = /destroy|joined|unplug|swapped|wrong way round|straight to/;   // never hand over a circuit that would harm a real board
  const shuffle = (a, rnd) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function next(h) {   // the holes a hurried hand might use instead: one along
    let m; if ((m = /^([a-j])(\d+)$/.exec(h))) return [m[1] + (+m[2] - 1), m[1] + (+m[2] + 1)]; if ((m = /^([DA])(\d+)$/.exec(h))) return [m[1] + (+m[2] - 1), m[1] + (+m[2] + 1)].filter(x => x !== 'D0' && x !== 'D1'); return [];
  }
  function options(parts, kind, exists) {
    const taken = new Set(parts.flatMap(legs)), out = [];
    for (const p of parts) {
      if (p.t === 'wire' && kind === 'dead') out.push([p, { ...p, dead: true }]);
      if (p.t === 'wire' && kind === 'missing') out.push([p, null]);
      if (p.t === 'led' && kind === 'flipped') out.push([p, { ...p, a: p.b, b: p.a }]);
      if (p.t === 'res' && kind === 'value' && p.v < 10000) out.push([p, { ...p, v: 10000 }]);
      if (p.t === 'wire' && kind === 'moved') for (const k of ['a', 'b']) for (const h of next(p[k])) if (exists(h) && !taken.has(h) && strip(h) !== strip(p[k])) out.push([p, { ...p, [k]: h }]);
    }
    return out;
  }
  // test(parts) gives the board's checks. last is the kind used before, so the same trick does not come twice running.
  function make(parts, test, exists, last, rnd = Math.random) {
    for (const kind of [...shuffle(KINDS.filter(k => k !== last), rnd), last].filter(Boolean)) for (const [was, now] of shuffle(options(parts, kind, exists), rnd)) {
      const broken = parts.flatMap(p => p === was ? now ? [now] : [] : [p]), r = test(broken); if (r.some(x => !x.ok) && !r.some(x => !x.ok && DANGER.test(x.msg))) return { kind, was: { ...was }, now: now && { ...now }, parts: broken };
    }
    return null;
  }
  const spot = f => f.kind === 'moved' ? f.now.a !== f.was.a ? f.now.a : f.now.b : f.was.a;   // where to look
  const CLUE = {
    moved: 'Every part is on the board, and every part works. One of them is not quite where it should be.', dead: 'Everything looks right, so trust the meter rather than your eyes. A good wire reads the same voltage at both ends.',
    missing: 'Count what should be there. Something is missing.', flipped: 'Some parts only work one way round.', value: 'Read the colour bands. They all matter.'
  };
  const Fault = { KINDS, options, make, spot, CLUE, DANGER }; root.Fault = Fault; if (node) module.exports = Fault;
})(this);
