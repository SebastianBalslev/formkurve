// Alle beregninger. Ren JavaScript uden DOM, så de kan testes. Mangler en værdi, bliver den null – der gættes ikke.
import { iso, addDays, gap, monday } from './dato.js';

export const GRENE = { swim: 'Svømning', bike: 'Cykling', run: 'Løb', other: 'Andet' };
export const DISTANCER = {
  fuld: { navn: 'Ironman (fuld distance)', swim: 3800, bike: 180000, run: 42195 },
  halv: { navn: 'Ironman 70.3 (halv distance)', swim: 1900, bike: 90000, run: 21098 },
  olympisk: { navn: 'Olympisk triatlon', swim: 1500, bike: 40000, run: 10000 },
  marathon: { navn: 'Marathon', run: 42195 },
  halvmarathon: { navn: 'Halvmarathon', run: 21098 },
  ti: { navn: '10 km løb', run: 10000 },
};
const sum = (l) => l.reduce((a, b) => a + (b || 0), 0);
const mean = (l) => { const v = l.filter((x) => x != null); return v.length ? sum(v) / v.length : null; };
export const median = (l) => { const v = l.filter((x) => x != null).sort((a, b) => a - b); return v.length ? (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2 : null; };

/** Samme sportsgren, start inden for et minut = samme pas. Den første beholdes. */
export function dedupe(list) {
  const out = [];
  for (const a of [...list].sort((x, y) => x.start - y.start)) {
    const p = out.findLast((b) => b.sport === a.sport && a.start - b.start < 60000);
    if (!p) out.push(a);
  }
  return out;
}

/** Puls til beregningen: indstilling → Garmins zoner → højeste målte puls. Hvilepuls: indstilling → Garmin → antaget 50. */
export function pulse(acts, settings = {}, zones = null, health = {}) {
  const seen = Math.max(0, ...acts.map((a) => a.maxHr || 0)) || null;
  const rhr = median(Object.keys(health).sort().slice(-30).map((d) => health[d].rhr));
  const max = settings.hrMax || zones?.max || seen || 190;
  const rest = settings.hrRest || rhr || zones?.rest || 50;
  return {
    max, rest: Math.round(rest),
    maxFrom: settings.hrMax ? 'din indstilling' : zones?.max ? 'Garmin' : seen ? 'højeste målte puls' : 'antaget',
    restFrom: settings.hrRest ? 'din indstilling' : rhr || zones?.rest ? 'Garmin' : 'antaget',
    floors: zones?.floors ?? [0.5, 0.6, 0.7, 0.8, 0.9].map((k) => Math.round(max * k)),
    floorsFrom: zones?.floors ? 'Garmin' : 'procent af makspuls',
  };
}

/** Belastning efter Banisters TRIMP: minutter × pulsreserve, hvor høj puls vejer mest. Uden puls: null. */
export function trimp(a, p) {
  if (!a.avgHr || !a.duration) return null;
  const x = Math.min(1, Math.max(0, (a.avgHr - p.rest) / (p.max - p.rest)));
  return (a.duration / 60) * x * 0.64 * Math.exp(1.92 * x);
}

/** Gør aktiviteterne klar: dato, belastning, tempo. Nyeste først. */
export function prepare(acts, p) {
  return dedupe(acts).map((a) => ({
    ...a, d: iso(a.start), min: a.duration / 60, load: trimp(a, p),
    hard: a.avgHr ? a.avgHr / p.max : null,
    pace: a.sport === 'run' && a.distance > 0 ? a.duration / (a.distance / 1000) : null,
    pace100: a.sport === 'swim' && a.distance > 0 ? a.duration / (a.distance / 100) : null,
    kmh: a.sport === 'bike' && a.duration > 0 && a.distance > 0 ? a.distance / 1000 / (a.duration / 3600) : null,
  })).reverse();
}

/** Kondition (42 dages vægtet snit), træthed (7 dage) og overskud (forskellen) pr. dag. */
export function form(A, today) {
  const loaded = A.filter((a) => a.load != null);
  if (!loaded.length) return [];
  const by = {};
  for (const a of loaded) by[a.d] = (by[a.d] || 0) + a.load;
  const kc = 1 - Math.exp(-1 / 42), ka = 1 - Math.exp(-1 / 7), out = [];
  let ctl = 0, atl = 0;
  for (let d = loaded.at(-1).d; d <= today; d = addDays(d, 1)) {
    const l = by[d] || 0;
    ctl += (l - ctl) * kc; atl += (l - atl) * ka;
    out.push({ d, load: l, ctl, atl, tsb: ctl - atl });
  }
  return out;
}

const per = (list) => Object.fromEntries(Object.keys(GRENE).map((s) => { const l = list.filter((a) => a.sport === s); return [s, { n: l.length, min: sum(l.map((a) => a.min)), km: sum(l.map((a) => a.distance)) / 1000 }]; }));
export const totals = (list) => ({ n: list.length, min: sum(list.map((a) => a.min)), km: sum(list.map((a) => a.distance)) / 1000, load: sum(list.map((a) => a.load)), kcal: sum(list.map((a) => a.kcal)), sport: per(list) });

export function weeks(A, today, count = 12) {
  const w0 = monday(today), first = A.length ? monday(A.at(-1).d) : w0;
  return Array.from({ length: count }, (_, i) => addDays(w0, -7 * (count - 1 - i))).filter((w) => w >= first)
    .map((w) => ({ w, ...totals(A.filter((a) => a.d >= w && a.d <= addDays(w, 6))) }));
}
export function months(A, year) {
  return Array.from({ length: 12 }, (_, i) => totals(A.filter((a) => a.d.startsWith(`${year}-${String(i + 1).padStart(2, '0')}`))));
}

/** Meter pr. pulsslag på løbeture på mindst 4 km: højere tal = hurtigere ved samme puls. */
export const efficiency = (A) => A.filter((a) => a.sport === 'run' && a.subSport !== 'trail' && a.avgHr && a.distance >= 4000)
  .map((a) => ({ d: a.d, id: a.id, name: a.name, v: a.distance / (a.min * a.avgHr), pace: a.pace, hr: a.avgHr })).reverse();

export function goal(A, g, today) {
  const dist = DISTANCER[g.type] ?? DISTANCER.fuld, days = gap(today, g.date), from = addDays(today, -89);
  const legs = ['swim', 'bike', 'run'].filter((s) => dist[s]).map((s) => {
    const l = A.filter((a) => a.sport === s && a.d >= from && a.distance > 0), top = l.reduce((b, a) => (!b || a.distance > b.distance ? a : b), null);
    const l28 = A.filter((a) => a.sport === s && a.d > addDays(today, -28));
    return { s, need: dist[s], top, pct: top ? Math.min(1, top.distance / dist[s]) : 0, weekKm: sum(l28.map((a) => a.distance)) / 4000, weekMin: sum(l28.map((a) => a.min)) / 4 };
  });
  // Forslag til faser: regnet baglæns fra løbsdagen.
  const cuts = [['Nedtrapning', 2], ['Løbsspecifik', 6], ['Opbygning', 12], ['Grundtræning', 999]];
  const phases = [];
  let to = g.date;
  for (const [name, w] of cuts) {
    if (to < today) break;
    let s = addDays(to, 1 - w * 7);
    if (s < today) s = today;
    phases.unshift({ name, from: s, to, days: gap(s, to) + 1 });
    to = addDays(s, -1);
  }
  return { ...g, dist, days, legs, phases };
}

export function yearStats(A, year, today) {
  const Y = A.filter((a) => a.d.startsWith(String(year))), day = {};
  for (const a of Y) day[a.d] = (day[a.d] || 0) + a.min;
  let streak = 0, run = 0, streakEnd = null;
  const last = today < `${year}-12-31` ? today : `${year}-12-31`;
  for (let d = `${year}-01-01`; d <= last; d = addDays(d, 1)) { run = day[d] ? run + 1 : 0; if (run > streak) { streak = run; streakEnd = d; } }
  const top = (s) => Y.filter((a) => a.sport === s && a.distance > 0).reduce((b, a) => (!b || a.distance > b.distance ? a : b), null);
  const wk = {}; for (const a of Y) { const w = monday(a.d); wk[w] = (wk[w] || 0) + a.min; }
  const big = Object.entries(wk).sort((a, b) => b[1] - a[1])[0];
  return { ...totals(Y), day, active: Object.keys(day).length, streak, streakEnd, longest: { swim: top('swim'), bike: top('bike'), run: top('run') }, bigWeek: big && { w: big[0], min: big[1] }, first: Y.at(-1)?.d ?? null };
}

/** Hurtigste delstrækninger, som Garmin selv har fundet i passene. */
export function records(A) {
  const names = { run: { 1000: '1 km', 5000: '5 km', 10000: '10 km', 21098: 'Halvmarathon', 42195: 'Marathon' }, swim: { 100: '100 m svøm', 400: '400 m svøm', 1500: '1.500 m svøm' }, bike: { 40000: '40 km cykling' } };
  const out = [];
  for (const [s, list] of Object.entries(names)) for (const [m, name] of Object.entries(list)) {
    const b = A.filter((a) => a.sport === s && a.best?.[m]).reduce((x, a) => (!x || a.best[m] < x.best[m] ? a : x), null);
    if (b) out.push({ name, sec: b.best[m], a: b });
  }
  return out;
}

/** Restitutionssignaler: seneste værdi mod dit eget normale niveau (median af de 28 forrige dage). */
export function recovery(health, today) {
  const ds = Object.keys(health).filter((d) => d <= today).sort(), out = [];
  const add = (k, name, unit, worse, limit, fmt) => {
    const d = ds.findLast((x) => health[x][k] != null);
    if (!d || gap(d, today) > 2) return;
    const prev = ds.filter((x) => x < d && gap(x, d) <= 28 && health[x][k] != null).map((x) => health[x][k]);
    const v = health[d][k], base = prev.length >= 7 ? median(prev) : null, diff = base ? (v - base) / base : null;
    out.push({ k, name, unit, d, v, base, diff, fmt, status: diff == null ? null : diff * worse > limit ? 'lav' : 'ok' });
  };
  add('hrv', 'HRV i nat', 'ms', -1, 0.12);
  add('rhr', 'Hvilepuls', '', 1, 0.07);
  add('sleep', 'Søvn', '', -1, 0.15, 'timer');
  add('stress', 'Stress', '', 1, 0.25);
  return out;
}

/** Korte konklusioner i ord, hver med de tal de bygger på. */
export function insights(A, F, W, G, today) {
  const out = [], f = F.at(-1), full = W.slice(0, -1).slice(-4), now = W.at(-1);
  const da = (v, d = 0) => v.toLocaleString('da-DK', { maximumFractionDigits: d });
  if (now && full.length === 4) {
    const m = mean(full.map((w) => w.min)) / 60;
    out.push({ t: `Du har trænet ${da(now.min / 60, 1)} timer i denne uge. Dit snit for de fire forrige uger er ${da(m, 1)} timer.`, k: 'uge' });
  }
  if (f && F.length > 42) {
    const up = f.ctl - F.at(-8).ctl;
    out.push({ t: `Konditionen er ${up >= 0.5 ? 'steget' : up <= -0.5 ? 'faldet' : 'uændret'}${Math.abs(up) >= 0.5 ? ` ${da(Math.abs(up), 1)} point` : ''} på en uge${up > 6 ? '. Det er en hurtig stigning, så hold øje med trætheden' : ''}.`, k: 'form' });
  }
  const L = A.filter((a) => a.d > addDays(today, -56)), T = totals(L);
  if (G && G.dist.bike && T.min > 0) {
    const share = Math.round((T.sport.bike.min / T.min) * 100);
    out.push({ t: `Cykling fylder ${share} % af din træningstid de sidste 8 uger (${da(T.sport.bike.n)} ${T.sport.bike.n === 1 ? 'tur' : 'ture'}).${share < 35 ? ' På løbsdagen er cyklingen den klart længste del, så her er mest at hente.' : ''}`, k: 'fordeling' });
  }
  const runs = A.filter((a) => a.sport === 'run' && a.d > addDays(today, -28) && a.hard);
  if (runs.length >= 4) {
    const h = runs.filter((a) => a.hard > 0.8).length;
    out.push({ t: `${h} af ${runs.length} løb de sidste 28 dage havde en gennemsnitspuls over 80 % af maks.${h / runs.length > 0.35 ? ' Flere rolige ture kan give plads til mere mængde.' : ''}`, k: 'intensitet' });
  }
  return out;
}

/** Hvad overskuddet betyder, i ord. */
export const tone = (tsb) => (tsb > 10 ? 'Meget frisk' : tsb > 3 ? 'Frisk' : tsb > -8 ? 'I balance' : tsb > -20 ? 'Belastet' : 'Meget belastet');

/** Analyse af ét pas fra FIT-filens dataserie: km-tider, zoner, pulsdrift og rute uden kort. */
export function analyzeStream(S, a, p) {
  const t = S.t, dt = t.map((v, i) => (i < t.length - 1 ? Math.min(10, t[i + 1] - v) : 5));
  let zones = null;
  if (S.hr) { zones = [0, 0, 0, 0, 0]; S.hr.forEach((h, i) => { if (!h) return; const z = p.floors.findLastIndex((f) => h >= f); zones[Math.max(0, z)] += dt[i]; }); }
  const splits = [];
  if (S.dist && a.sport === 'run') {
    let k = 1, i0 = 0, t0 = t[0];
    for (let i = 1; i < t.length; i++) {
      while (S.dist[i] != null && S.dist[i - 1] != null && S.dist[i] >= k * 1000) {
        const q = (k * 1000 - S.dist[i - 1]) / (S.dist[i] - S.dist[i - 1] || 1), te = t[i - 1] + (t[i] - t[i - 1]) * q;
        splits.push({ km: k, sec: te - t0, hr: S.hr ? Math.round(mean(S.hr.slice(i0, i + 1)) ?? 0) || null : null });
        t0 = te; i0 = i; k++;
      }
    }
  }
  let drift = null;
  const eff = S.pwr ?? S.spd;
  if (S.hr && eff && t.at(-1) >= 2400 && a.sport !== 'swim') {
    const half = (lo, hi) => { let e = 0, h = 0, w = 0; t.forEach((v, i) => { if (v < lo || v >= hi || !S.hr[i] || !(eff[i] > (S.pwr ? 20 : 1))) return; e += eff[i] * dt[i]; h += S.hr[i] * dt[i]; w += dt[i]; }); return w > 600 ? e / h : null; };
    const x = half(0, t.at(-1) / 2), y = half(t.at(-1) / 2, Infinity);
    if (x && y) drift = ((x - y) / x) * 100;
  }
  let route = null;
  if (S.lat && S.lon) {
    const P = S.lat.map((la, i) => [S.lon[i], la]).filter(([x, y]) => x != null && y != null);
    if (P.length > 20) {
      const k = Math.cos((P[0][1] * Math.PI) / 180), X = P.map((q) => q[0] * k), Y = P.map((q) => q[1]);
      const x0 = Math.min(...X), y1 = Math.max(...Y), w = Math.max(...X) - x0, h = y1 - Math.min(...Y), s = Math.max(w, h) || 1, step = Math.ceil(P.length / 500);
      route = { w: w / s, h: h / s, pts: X.map((x, i) => [(x - x0) / s, (y1 - Y[i]) / s]).filter((_, i) => i % step === 0) };
    }
  }
  return { zones, splits, drift, route };
}
