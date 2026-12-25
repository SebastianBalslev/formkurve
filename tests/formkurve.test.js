import test from 'node:test';
import assert from 'node:assert/strict';
import { toActivity, mergeHealth, readZones, chunks, createClient } from '../src/garmin.js';
import * as an from '../src/analyse.js';
import worker from '../proxy/garmin-proxy.worker.js';

const g = (id, gmt, type, dur, dist, hr, x = {}) => ({ activityId: id, activityName: 'T', startTimeGMT: gmt, activityType: { typeKey: type }, duration: dur, distance: dist, averageHR: hr, maxHR: hr + 20, ...x });
const P = { max: 190, rest: 50, floors: [95, 114, 133, 152, 171] };

test('aktiviteter får sport, distance og bedste tider; manglende puls bliver null', () => {
  const a = toActivity(g(1, '2026-12-01 10:00:00', 'open_water_swimming', 600, 500, 120));
  assert.equal(a.sport, 'swim'); assert.equal(a.subSport, 'openwater'); assert.equal(a.start, Date.UTC(2026, 11, 1, 10));
  const b = toActivity({ ...g(2, '2026-12-01 10:00:00', 'road_biking', 3600, 30000, 0), fastestSplit_40000: 4000 });
  assert.equal(b.avgHr, null); assert.equal(an.trimp(b, P), null); assert.deepEqual(b.best, { 40000: 4000 });
});
test('konditionen går mod den daglige belastning', () => {
  const A = Array.from({ length: 200 }, (_, i) => ({ d: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), load: 50 })).reverse();
  const f = an.form(A, A[0].d).at(-1);
  assert.ok(Math.abs(f.ctl - 50) < 1 && Math.abs(f.tsb) < 1);
});
test('samme pas to gange tælles én gang', () => {
  const l = [g(1, '2026-12-01 10:00:00', 'running', 600, 2000, 140), g(2, '2026-12-01 10:00:30', 'running', 600, 2000, 140), g(3, '2026-12-01 10:20:00', 'running', 600, 2000, 140)].map(toActivity);
  assert.equal(an.dedupe(l).length, 2);
});
test('faserne dækker hele vejen til løbet uden huller', () => {
  const G = an.goal([], { type: 'fuld', date: '2027-09-12' }, '2026-12-25');
  assert.equal(G.days, 261); assert.equal(G.phases.reduce((a, x) => a + x.days, 0), 262);
});
test('helbredskilder samles pr. dag', () => {
  const h = mergeHealth({}, { summaries: { data: [{ calendarDate: '2026-12-01', heartRate: { restingValue: 48 }, bodyBattery: { maxValue: 90 } }] }, sleep: [{ calendarDate: '2026-12-01', sleepTimeSeconds: 27000, sleepScores: { overall: { value: 80 } } }], hrv: { hrvSummaries: [{ calendarDate: '2026-12-01', lastNightAvg: 60, baseline: { balancedLow: 50, balancedUpper: 70 } }] }, vo2: [{ generic: { calendarDate: '2026-12-01', vo2MaxPreciseValue: 52.3 } }] });
  assert.deepEqual(h['2026-12-01'], { rhr: 48, bbMax: 90, sleep: 450, score: 80, hrv: 60, hrvLow: 50, hrvHigh: 70, vo2Run: 52.3 });
  assert.deepEqual(readZones([{ sport: 'DEFAULT', zone1Floor: 90, zone2Floor: 110, zone3Floor: 130, zone4Floor: 150, zone5Floor: 170, maxHeartRateUsed: 190 }]).floors, [90, 110, 130, 150, 170]);
});
test('perioder deles i bidder uden overlap', () => assert.deepEqual(chunks('2026-01-01', '2026-02-05', 31), [['2026-01-01', '2026-01-31'], ['2026-02-01', '2026-02-05']]));
test('gammel proxy giver en forklaring, og aktiviteter virker stadig', async () => {
  let c = { apiKey: 'k', proxyUrl: 'https://p.dev' };
  const f = async (u) => (u.includes('/token') ? new Response('a.b.c') : u.includes('activitylist') ? Response.json([g(1, '2026-12-01 10:00:00', 'running', 600, 2000, 140)]) : new Response('Ikke tilladt', { status: 404 }));
  const cl = createClient({ load: async () => c, save: async (x) => { c = x; }, fetch: f });
  assert.equal((await cl.activities('2026-01-01', '2026-12-31')).length, 1);
  assert.equal((await cl.health('2026-12-01', '2026-12-31')).errors[0].code, 'gammel-proxy');
});
test('proxyen lukker kun de nødvendige stier og den rigtige side ind', async () => {
  const org = globalThis.fetch; globalThis.fetch = async () => new Response('{}');
  const go = (p, o = 'https://a.dk') => worker.fetch(new Request(`https://x.dev${p}`, { headers: { Origin: o } }), { ALLOWED_ORIGIN: 'https://a.dk' }).then((r) => r.status);
  try {
    for (const p of ['/usersummary-service/v2/dailysummaries?startDate=2026-01-01', '/hrv-service/hrv/daily/2026-01-01/2026-01-28', '/metrics-service/metrics/maxmet/daily/2026-01-01/2026-01-28', '/sleep-service/sleep/dailySleepSummariesByDate', '/biometric-service/heartRateZones/v2', '/download-service/files/activity/12']) assert.equal(await go(p), 200, p);
    assert.equal(await go('/userprofile-service/userprofile/settings'), 404); assert.equal(await go('/hrv-service/hrv/daily/x/y'), 404);
    assert.equal(await go('/biometric-service/heartRateZones/v2', 'https://b.dk'), 403);
  } finally { globalThis.fetch = org; }
});
