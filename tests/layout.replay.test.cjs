// Map layout baseline on the real capture (1-root brackets and pools): no route is drawn right
// to left and no two cards overlap. Run with TZ=America/Los_Angeles (scripts/test.mjs does this).
const boot = require('./replay.cjs');
(async () => {
  const results = [];
  const check = (name, ok, got = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${got !== '' ? `  [${got}]` : ''}`); };
  const { doc, errors } = await boot({ now: new Date('2026-10-17T07:00:00-07:00').getTime() });
  const q = s => doc.querySelector('#aes-bracket-viewer ' + s);
  const measure = () => {
    const canvas = q('[data-canvas="tournament"]');
    const cards = [...canvas.querySelectorAll('[data-node-key]')].map(el => ({
      key: el.dataset.nodeKey, x: parseFloat(el.style.left), y: parseFloat(el.style.top), w: parseFloat(el.style.width), h: parseFloat(el.style.height)
    }));
    const paths = [...canvas.querySelectorAll('path[data-edge-key]')];
    const backward = paths.filter(p => {
      const n = p.getAttribute('d').match(/-?[\d.]+/g).map(Number);
      return n[n.length - 2] < n[0];
    }).length;
    // Sweep by x so the whole division stays fast.
    cards.sort((a, b) => a.x - b.x);
    let overlaps = 0;
    for (let i = 0; i < cards.length; i++) {
      for (let j = i + 1; j < cards.length && cards[j].x < cards[i].x + cards[i].w; j++) {
        const a = cards[i], b = cards[j];
        if (a.y < b.y + b.h && b.y < a.y + a.h) overlaps += 1;
      }
    }
    return { cards: cards.length, edges: paths.length, backward, overlaps };
  };
  const team = measure();
  check('team map: no backward routes, no overlaps', team.cards > 10 && team.backward === 0 && team.overlaps === 0, JSON.stringify(team));
  q('[data-action="reset-filters"]').click();
  await new Promise(r => setTimeout(r, 0));
  const all = measure();
  check('whole division: no backward routes, no overlaps', all.cards > 1000 && all.backward === 0 && all.overlaps === 0, JSON.stringify(all));
  check('no runtime errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
  process.exit(results.every(Boolean) ? 0 : 1);
})();
