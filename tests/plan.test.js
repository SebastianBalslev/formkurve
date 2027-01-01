import test from 'node:test';
import assert from 'node:assert/strict';
import * as p from '../src/plan.js';
import { addDays, monday, weekday } from '../src/dato.js';
const G = { date: '2027-09-12', type: 'fuld', name: 'Løb' }, P = p.revise(null, {}, G, '2026-12-25', 189), W = p.allWeeks(P);

test('programmet dækker alle uger fra næste mandag til løbsugen', () => {
  assert.equal(W.length, 37); assert.equal(W[0].w, '2026-12-28'); assert.equal(W.at(-1).ses.at(-1).d, G.date);
  for (const w of W) for (const s of w.ses) { assert.equal(monday(s.d), w.w); assert.ok(s.sport === 'race' || s.min >= 20); if (w.left) assert.notEqual(weekday(s.d), 4); }
});
test('mængden stiger højst 10 % pr. uge og når toppen', () => {
  const V = W.map((w) => w.full); V.slice(1).forEach((v, i) => assert.ok(v <= V[i] * 1.1001));
  assert.ok(Math.abs(Math.max(...V) - 600) < 1);
  for (const w of W) if (w.left) assert.ok(Math.abs(w.min - w.ses.reduce((a, s) => a + s.min, 0)) < 1 && w.min <= 625);
});
test('alle distancer og mængder giver gyldige uger', () => {
  for (const type of ['fuld', 'halv', 'olympisk', 'marathon', 'halvmarathon', 'ti']) for (const peak of [3, 6, 12, 20]) for (const d of ['2027-01-09', '2027-05-12', '2027-09-12']) {
    const L = p.allWeeks(p.revise(null, { peak }, { type, date: d, name: 'x' }, '2026-12-25', 200));
    assert.ok(L.length); for (const w of L) for (const s of w.ses) assert.ok(Number.isFinite(s.min) && s.min >= 0 && s.title && s.text && !/undefined|NaN/.test(s.title + s.text), JSON.stringify(s));
  }
});
test('udførte pas findes på en anden dag, og delte pas lægges sammen', () => {
  const w = W[0], a = (d, sport, min) => ({ d, sport, min, start: 0 });
  const X = p.match(w, [a('2026-12-29', 'swim', 20), a('2026-12-29', 'swim', 25), a('2026-12-31', 'run', 10), a('2027-01-01', 'other', 30)], '2027-01-02');
  const s = Object.fromEntries(X.ses.map((x) => [x.slot, x.status]));
  assert.equal(s.swim1, 'done'); assert.equal(s.runQ, 'part'); assert.equal(s.bikeL, 'plan'); assert.equal(X.extra.length, 1); assert.equal(X.doneMin, 85);
});
test('ændringer rører ikke uger, der er gået', () => {
  const now = '2027-03-10', Q = p.revise(P, { ...P.segs[0], peak: 6 }, G, now), a = p.allWeeks(P), b = p.allWeeks(Q);
  a.forEach((w, i) => { if (w.w <= monday(now)) assert.deepEqual(w.ses, b[i].ses); });
  assert.ok(Math.max(...b.map((w) => w.min)) < 400);
});
test('flyt, spring over og gør rolig', () => {
  const id = `${W[0].w}:runQ`, x = (e) => p.week({ ...P, edits: { [id]: e } }, W[0].w), g = (w) => w.ses.find((s) => s.id === id);
  assert.equal(g(x({ d: addDays(W[0].w, 1) })).d, addDays(W[0].w, 1)); assert.equal(x({ skip: true }).min, W[0].min - 35); assert.equal(g(x({ easy: true })).min, 25);
});
test('halter du bagefter, foreslås en tilpasning', () => {
  assert.ok(p.behind(P, [], '2027-01-20')); assert.equal(p.behind(P, [], '2027-01-05'), null);
});
test('kalenderfilen er gyldig, også hen over midnat', () => {
  const c = p.ics([{ id: '2026-12-28:x', d: '2026-12-31', min: 90, time: '23:00', title: 'Æ, ø; å', text: 'x'.repeat(200) }, { id: '2026-12-28:y', d: '2026-12-31', min: 40, time: '', title: 'B', text: '' }], '20261225T120000Z');
  assert.match(c, /DTSTART:20261231T230000\r\n/); assert.match(c, /DTEND:20270101T003000/); assert.match(c, /DTEND;VALUE=DATE:20270101/); assert.match(c, /Æ\\, ø\\; å/);
  for (const l of c.split('\r\n')) assert.ok(new TextEncoder().encode(l).length <= 75);
});
test('backup kan gendannes, og fremmede eller ødelagte filer afvises', () => {
  const set = { goal: { ...G, target: '11:30', best: '' }, habits: ['Styrke'], hero: 'petrol', hrMax: 195, hrRest: null, plan: { ...P, edits: { '2026-12-28:runQ': { easy: true } } } };
  const b = p.readBackup(p.makeBackup(set, { '2026-12-25': ['Styrke'] }, '2026-12-25'));
  assert.deepEqual(p.allWeeks(b.settings.plan), p.allWeeks(set.plan)); assert.equal(b.settings.hero, 'petrol'); assert.deepEqual(b.ticks, { '2026-12-25': ['Styrke'] });
  assert.throws(() => p.readBackup('{}')); assert.throws(() => p.readBackup('x'));
  const evil = p.readBackup(JSON.stringify({ app: 'formkurve', settings: { hero: '"><script>', hrMax: '<b>', plan: { segs: [{ from: 'x' }], edits: { '"onx': {} } } } }));
  assert.equal(evil.settings.hero, 'blaa'); assert.equal(evil.settings.hrMax, null); assert.equal(evil.settings.plan, null);
});

const N = p.brugFast(P, G, { ftp: 200, hr: 150 }), NW = p.allWeeks(N).filter((w) => w.w >= '2027-01-04');
test('det faste program dækker 36 uger og slutter på løbsdagen', () => {
  assert.equal(NW.length, 36); assert.equal(NW.at(-1).ses.at(-1).d, G.date); assert.equal(NW.at(-1).ses.at(-1).sport, 'race');
  for (const w of NW) {
    assert.equal(new Set(w.ses.map((s) => s.id)).size, w.ses.length);
    for (const s of w.ses) { assert.equal(monday(s.d), w.w); assert.match(s.id, /^\d{4}-\d\d-\d\d:\w+$/); assert.ok(s.sport === 'race' || s.min >= 15); assert.ok(!/[{}]|undefined|NaN/.test(s.title + s.text), s.text); }
  }
  assert.ok(Math.max(...NW.map((w) => w.min)) <= 16.5 * 60);
});
test('det faste program lader tidligere uger stå og bruger egne tal', () => {
  assert.deepEqual(p.allWeeks(N)[0].ses, W[0].ses);
  const q = (plan) => p.week(plan, '2027-01-04').ses.find((s) => s.slot === 'bikeQ').text;
  assert.match(q(N), /i 175 W/); assert.match(q({ ...N, tal: {} }), /88 % af FTP/);
  assert.deepEqual(NW[3].ses.filter((s) => s.sport === 'race').map((s) => s.d), ['2027-01-29', '2027-01-30', '2027-01-31']);
  assert.equal(p.kanFast(N, G, '2027-01-02'), false); assert.equal(p.kanFast(P, G, '2027-01-02'), true); assert.equal(p.kanFast(P, { ...G, date: '2027-06-01' }, '2027-01-02'), false);
});
test('det faste program overlever backup og kan skiftes til et automatisk', () => {
  const b = p.readBackup(p.makeBackup({ goal: G, habits: [], plan: N }, {}, '2027-01-02'));
  assert.deepEqual(p.allWeeks(b.settings.plan), p.allWeeks(N));
  const Q = p.revise(N, N.segs.at(-1), G, '2027-03-10'); assert.equal(p.erFast(Q), false); assert.deepEqual(Q.tal, N.tal);
  const a = p.allWeeks(N), c = p.allWeeks(Q); a.forEach((w, i) => { if (w.w <= '2027-03-08') assert.deepEqual(w.ses, c[i].ses); });
});
