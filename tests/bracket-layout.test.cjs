// Map layout for the AES "Champs" bracket shape: four roots, with the consolation half marked
// Reversed and drawn by AES as a mirror image to the left of the shared round 1. The map must
// flip that half so every route runs left to right, and keep 1-root brackets as they were.
const fs = require('fs');
const { JSDOM } = require('jsdom');

const script = fs.readFileSync(require('path').join(__dirname, '..', 'dist', 'aes-bracket-viewer.user.js'), 'utf8');
const D1 = '2030-12-06';
const team = (id, name) => ({ TeamId: id, TeamName: name, TeamCode: `t${id}`, Club: { ClubId: id * 10, Name: `Club ${id}` } });
const teams = Array.from({ length: 8 }, (_, i) => team(i + 1, `Team ${i + 1}`));
const match = (n, fields) => ({ MatchId: 5000 + n, ShortName: `M${n}`, FullName: `Match ${n}`, ScheduledStartDateTime: `${D1}T${String(8 + n).padStart(2, '0')}:00:00`, HasScores: false, ...fields });
const seeded = (n, a, b) => match(n, {
    FirstTeamId: a.TeamId, FirstTeam: { TeamId: a.TeamId, TeamName: a.TeamName },
    SecondTeamId: b.TeamId, SecondTeam: { TeamId: b.TeamId, TeamName: b.TeamName }
});
const placeholder = (n, first, second) => match(n, { FirstTeamText: first, SecondTeamText: second });
const tree = (x, y, m, top = null, bottom = null, reversed = false, doubleCapped = false) => ({ X: x, Y: y, Reversed: reversed, DoubleCapped: doubleCapped, Match: m, TopSource: top, BottomSource: bottom });

// Round 1 at X=3 belongs to both halves (DoubleCapped, not Reversed).
const round1 = () => [
    tree(3, 0, seeded(1, teams[0], teams[1]), null, null, false, true),
    tree(3, 9, seeded(2, teams[2], teams[3]), null, null, false, true),
    tree(3, 18, seeded(3, teams[4], teams[5]), null, null, false, true),
    tree(3, 27, seeded(4, teams[6], teams[7]), null, null, false, true)
];
const champs = () => {
    const [r1, r2, r3, r4] = round1();
    const [c1, c2, c3, c4] = round1();
    return { PlayId: 701, Type: 1, CompleteShortName: 'CH', FullName: 'Gold', Roots: [
        tree(5, 7.5, placeholder(9, 'Winner of Match 5', 'Winner of Match 6'),
            tree(4, 3, placeholder(5, 'Winner of Match 1', 'Winner of Match 2'), r1, r2),
            tree(4, 21, placeholder(6, 'Winner of Match 3', 'Winner of Match 4'), r3, r4)),
        tree(5, 36, placeholder(11, 'Loser of Match 5', 'Loser of Match 6')),
        tree(1, 7.5, placeholder(10, 'Winner of Match 7', 'Winner of Match 8'),
            tree(2, 3, placeholder(7, 'Loser of Match 1', 'Loser of Match 2'), c1, c2, true),
            tree(2, 21, placeholder(8, 'Loser of Match 3', 'Loser of Match 4'), c3, c4, true), true),
        tree(1, 36, placeholder(12, 'Loser of Match 7', 'Loser of Match 8'), null, null, true)
    ] };
};
// An ordinary two-round bracket (1 root) in its own play, for the unchanged-layout check.
const plain = () => ({ PlayId: 702, Type: 1, CompleteShortName: 'PL', FullName: 'Plain', Roots: [
    tree(1, 1, placeholder(3, 'Winner of Match 1', 'Winner of Match 2'),
        tree(0, 0, seeded(1, teams[0], teams[2])),
        tree(0, 2, seeded(2, teams[4], teams[6])))
] });

const data = {
    '': { Name: 'Test Champs', TimeZone: 'Pacific Standard Time', Divisions: [{ DivisionId: 1, Name: '18 Boys' }] },
    '/timestamp': { LastUpdatedTimestamp: `${D1}T12:00:00` },
    '/division/1/playdays': [{ DateTime: `${D1}T00:00:00` }],
    '/division/1/plays': { Plays: [
            { PlayId: 701, RoundId: 9, RoundName: 'Champs', GroupId: 1, GroupName: 'Division 1' },
            { PlayId: 702, RoundId: 9, RoundName: 'Champs', GroupId: 1, GroupName: 'Division 1' }
        ] },
    [`/division/1/plays/${D1}`]: [champs(), plain()]
};

const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra !== '' ? `  [${extra}]` : ''}`); };

(async () => {
    const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', {
        url: 'https://results.advancedeventsystems.com/event/TESTKEY/home',
        pretendToBeVisual: true,
        runScripts: 'outside-only'
    });
    const { window } = dom;
    const errors = [];
    window.addEventListener('error', e => errors.push(e.message));
    window.console.error = (...args) => errors.push(args.map(String).join(' '));
    window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
    window.Element.prototype.scrollTo = function () {};
    window.fetch = async url => {
        const path = String(url).replace('/api/event/TESTKEY', '');
        if (!(path in data)) return { ok: false, status: 404, json: async () => null };
        return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(data[path])) };
    };
    window.eval(script);
    const doc = window.document;
    doc.getElementById('aes-bracket-viewer-button').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    for (let i = 0; i < 100 && !doc.querySelector('#aes-bracket-viewer [data-node-key="CHM9"]'); i++) await new Promise(r => setTimeout(r, 20));

    const canvas = doc.querySelector('#aes-bracket-viewer [data-canvas="tournament"]');
    const box = key => {
        const el = canvas.querySelector(`[data-node-key="${key}"]`);
        return el && { x: parseFloat(el.style.left), y: parseFloat(el.style.top), w: parseFloat(el.style.width), h: parseFloat(el.style.height) };
    };
    const ch = n => box(`CHM${n}`);
    check('all 12 Champs matches rendered', [...Array(12)].every((_, i) => ch(i + 1)));

    const paths = [...canvas.querySelectorAll('path[data-edge-key]')];
    const backward = paths.filter(p => {
        const n = p.getAttribute('d').match(/-?[\d.]+/g).map(Number);
        return n[n.length - 2] < n[0];
    }).map(p => p.getAttribute('data-edge-key'));
    check('every route runs left to right', paths.length > 0 && backward.length === 0, backward.join(', '));
    check('consolation routes are drawn', ['CHM7|WIN|CHM10|advancement', 'CHM1|LOSS|CHM7|advancement'].every(key => canvas.querySelector(`path[data-edge-key="${key}"]`)));

    const xs = [1, 2, 3, 4].map(n => ch(n).x);
    check('round 1 is one column, the leftmost', new Set(xs).size === 1 && [5, 6, 7, 8, 9, 10, 11, 12].every(n => ch(n).x > xs[0]));
    check('consolation semis share the main semis column', [6, 7, 8].every(n => ch(n).x === ch(5).x));
    check('consolation finals share the main final column', [10, 11, 12].every(n => ch(n).x === ch(9).x));

    const mainBottom = Math.max(...[1, 2, 3, 4, 5, 6, 9, 11].map(n => ch(n).y + ch(n).h));
    check('consolation half sits below the main half', [7, 8, 10, 12].every(n => ch(n).y >= mainBottom), `main bottom ${mainBottom}`);
    check('consolation half keeps AES row order', ch(7).y < ch(8).y && ch(10).y < ch(12).y);

    const cards = [...canvas.querySelectorAll('[data-node-key]')].map(el => ({ key: el.dataset.nodeKey, ...box(el.dataset.nodeKey) }));
    const overlaps = [];
    for (let i = 0; i < cards.length; i++) {
        for (let j = i + 1; j < cards.length; j++) {
            const a = cards[i], b = cards[j];
            if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) overlaps.push(`${a.key}/${b.key}`);
        }
    }
    check('no cards overlap', overlaps.length === 0, overlaps.slice(0, 3).join(', '));

    // A plain 1-root bracket keeps AES's geometry: two first-round rows, one card plus a gap apart.
    const p1 = box('PLM1'), p2 = box('PLM2'), p3 = box('PLM3');
    const gapY = p1.h === 104 ? 10 : 14;   // compact or comfortable density (layoutMetrics)
    check('plain bracket: round 1 stacked one card apart', p1.x === p2.x && p2.y - p1.y === p1.h + gapY, `${p1.y} ${p2.y}`);
    check('plain bracket: final to the right, centered between', p3.x > p1.x && p3.y === (p1.y + p2.y) / 2, `${p3.x} ${p3.y}`);

    check('no runtime errors', errors.length === 0, errors.slice(0, 2).join(' | '));
    console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
    window.close();
    process.exit(results.every(Boolean) ? 0 : 1);
})().catch(error => { console.error(error); process.exit(1); });
