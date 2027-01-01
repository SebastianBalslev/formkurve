// Træningsprogram: regnes ud fra målet, din nuværende mængde og dine ugedage. Ren JavaScript uden DOM.
// Programmet består af afsnit (segmenter). Ændrer du noget, begynder et nyt afsnit, så tidligere uger står, som de var.
import { addDays, gap, monday, weekday } from './dato.js';
import { DISTANCER } from './analyse.js';
import { NICE, fastUge } from './program.js';

export const STANDARD = { peak: 10, swimDays: [0, 2, 3], hardDay: 3, longBike: 5, longRun: 6, rest: 4, times: { swim: '', hard: '', bike: '', run: '' } };
const r5 = (v) => Math.round(v / 5) * 5;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const toRace = (w, date) => gap(w, monday(date)) / 7;
export const phaseOf = (left) => (left <= 1 ? 'Nedtrapning' : left <= 7 ? 'Løbsspecifik' : left <= 19 ? 'Opbygning' : 'Grundtræning');

/** Ugens mængde i minutter. Stiger jævnt og højst 10 % pr. uge, hver fjerde uge er lettere, og de to sidste trappes ned. */
export function volume(seg, w) {
  const left = toRace(w, seg.date), n = gap(seg.from, w) / 7, ramp = Math.max(1, toRace(seg.from, seg.date) - 4), peak = seg.peak * 60;
  let v = Math.min(seg.base, peak);
  const step = (peak - v) / ramp;
  for (let i = 0; i < n; i++) v = Math.min(peak, v * 1.1, v + step);
  const easy = left > 1 && left % 4 === 1 && n > 0;
  return { full: v, min: left === 1 ? v * 0.6 : easy ? v * 0.65 : v, easy, left, phase: phaseOf(left) };
}

const HARD = {
  run: { Grundtræning: ['4 × 3 min hårdt med 2 min roligt jog imellem', '6 × 2 min hårdt med 90 sek. jog imellem', '3 × 5 min i zone 4 med 2 min jog imellem'], Opbygning: ['4 × 5 min i zone 4 med 2 min jog imellem', '2 × 10 min lige under tærsklen med 3 min jog imellem', '5 × 4 min i zone 4 med 2 min jog imellem'], Løbsspecifik: ['3 × 10 min i øvre zone 3 med 3 min jog imellem', '2 × 16 min i det tempo, du vil løbe til løbet', '4 × 8 min i øvre zone 3 med 2 min jog imellem'] },
  bike: { Grundtræning: ['3 × 6 min i zone 3 med 3 min roligt imellem', '4 × 3 min med høj kadence og 3 min roligt imellem'], Opbygning: ['3 × 12 min i zone 4 med 5 min roligt imellem', '5 × 6 min i zone 4 med 4 min roligt imellem'], Løbsspecifik: ['3 × 20 min i løbsindsats med 5 min roligt imellem', '2 × 30 min i løbsindsats med 5 min roligt imellem'] },
};

function compose(seg, w, V) {
  const T = V.min, race = DISTANCER[seg.type] ?? DISTANCER.fuld, tri = !!race.bike, ph = V.phase === 'Nedtrapning' ? 'Løbsspecifik' : V.phase, k = Math.abs(V.left), out = [], used = Array(7).fill(0);
  const put = (slot, sport, day, min, title, text, hard) => { used[day]++; out.push({ id: `${w}:${slot}`, slot, sport, d: addDays(w, day), min: r5(min), title, text, hard: !!hard }); };
  const free = (prefs) => { const o = [...prefs, 0, 1, 2, 3, 4, 5, 6].filter((d, i, a) => a.indexOf(d) === i && ![seg.rest, seg.longBike, seg.longRun].includes(d)); return o.length ? o.reduce((b, d) => (used[d] < used[b] ? d : b)) : seg.rest; };
  const pick = (l) => l[k % l.length];
  const quality = (sport, min) => (V.easy ? ['Rolig tur med stigninger', `Zone 2. Slut med ${sport === 'run' ? '5 × 20 sek. hurtigt løb' : '4 × 1 min høj kadence'} og god pause.`] : ['Intervaller', `Varm op i 10–15 min. ${pick(HARD[sport][ph])}. Resten roligt.`]);
  if (!tri) {
    const n = clamp(Math.round(T / 55), 2, 5), q = clamp(T * 0.24, 30, 65), l = n > 2 ? clamp(T * 0.38, 40, 170) : Math.min(170, T - q), e = n > 2 ? clamp((T - q - l) / (n - 2), 25, 75) : 0, [t, x] = quality('run', q);
    put('runQ', 'run', seg.hardDay, q, `Løb: ${t.toLowerCase()}`, x, !V.easy); put('runL', 'run', seg.longRun, l, 'Lang løbetur', 'Roligt i zone 2. Du skal kunne tale i hele sætninger.');
    for (let i = 0; i < n - 2; i++) put(`runE${i || ''}`, 'run', free([1, 2, 0]), e, 'Rolig løbetur', 'Zone 1–2 hele vejen.');
    return out;
  }
  const S = { Grundtræning: [0.21, 0.38, 0.41], Opbygning: [0.17, 0.48, 0.35], Løbsspecifik: [0.15, 0.51, 0.34] }[ph];
  const ns = Math.min(seg.swimDays.length, T < 260 ? 1 : T < 570 ? 2 : 3), sm = ns ? clamp((T * S[0]) / ns, 30, 75) : 0;
  const swims = [['Svømning: teknik', 'Rolig indsvømning, teknikøvelser og korte gentagelser på 50–100 m. Træner du på hold, så følg holdets program.'], ['Svømning: intervaller', 'For eksempel 8–12 × 100 m i jævnt, friskt tempo med 15–20 sek. pause. Træner du på hold, så følg holdets program.'], ['Svømning: udholdenhed', 'Lange, rolige gentagelser på 400–800 m med fokus på jævn rytme.']];
  const R = T * S[2], B = T - ns * sm - R;
  // De lange ture går forud: de ekstra pas kommer først på, når der er plads til dem.
  const some = (v, lo) => (v >= lo ? v : 0);
  const rq = clamp(R * 0.27, 35, 55), re = some(Math.min(R * 0.18, R - rq - 70, 45), 20);
  const be = T >= 660 ? 60 : 0, bq = some(Math.min(clamp(B * 0.3, 45, 90), B - be - 95), 30);
  // I opbygningen skiftes ugerne til at have ekstra lang løbetur eller ekstra lang cykeltur.
  const swing = ph === 'Grundtræning' || V.easy || V.left <= 1 ? 0 : k % 2 ? 25 : -25;
  const rl = clamp(R - rq - re + swing, 30, 150), bl = clamp(B - bq - be - swing, 45, 330);
  [...seg.swimDays].sort((a, b) => a - b).slice(0, ns).forEach((d, i) => put(`swim${i + 1}`, 'swim', d, sm, ...swims[i % 3]));
  const [rt, rx] = quality('run', rq);
  put('runQ', 'run', seg.hardDay, rq, `Løb: ${rt.toLowerCase()}`, rx, !V.easy);
  put('bikeL', 'bike', seg.longBike, bl, 'Lang cykeltur', ph === 'Løbsspecifik' && !V.easy ? 'Zone 2 med 2–3 stræk på 20–30 min i løbsindsats. Øv mad og drikke som på løbsdagen.' : 'Roligt i zone 2. Spis og drik undervejs på ture over 90 min.');
  if (bq) { const [t, x] = quality('bike', bq); put('bikeQ', 'bike', free([1, 0, 2]), bq, `Cykling: ${t.toLowerCase()}`, `${x} Hjemmetræner er fin.`, !V.easy); }
  if (be) put('bikeE', 'bike', free([0, 2, 1]), be, 'Rolig cykeltur', 'Zone 1–2, let gear.');
  if (re) { if (ph !== 'Grundtræning' && !V.easy) put('runE', 'run', seg.longBike, re, 'Løb direkte efter cyklen', 'Skift og løb med det samme. Hold igen de første 10 min.'); else put('runE', 'run', free([2, 1, 0]), re, 'Rolig løbetur', 'Zone 1–2 hele vejen.'); }
  put('runL', 'run', seg.longRun, rl, 'Lang løbetur', 'Roligt i zone 2. Du skal kunne tale i hele sætninger.');
  return out;
}

function raceWeek(seg, w) {
  const race = DISTANCER[seg.type] ?? DISTANCER.fuld, L = race.bike ? [[6, 'swim', 30, 'Rolig svømning'], [5, 'bike', 40, 'Kort cykeltur'], [4, 'run', 30, 'Kort løbetur'], [3, 'swim', 20, 'Let svømning'], [1, 'bike', 20, 'Tjek cyklen']] : [[5, 'run', 35, 'Rolig løbetur'], [3, 'run', 25, 'Kort løbetur'], [1, 'run', 15, 'Let jog']];
  return [...L.map(([b, sport, min, title], i) => ({ id: `${w}:race${i}`, slot: `race${i}`, sport, d: addDays(seg.date, -b), min, title, text: 'Let hele vejen med 3–4 korte stræk i løbstempo.', hard: false })).filter((s) => s.d >= w),
    { id: `${w}:race`, slot: 'race', sport: 'race', d: seg.date, min: 0, title: seg.name || race.navn, text: 'Løbsdag. God tur!', hard: false }];
}

export const segFor = (plan, w) => (plan?.segs ?? []).findLast((s) => s.from <= w) ?? null;

/** Én uge i programmet med dine ændringer lagt ovenpå. null, hvis ugen ligger uden for programmet. */
export function week(plan, w) {
  const seg = segFor(plan, w);
  if (!seg || w > monday(seg.date)) return null;
  const fast = seg.fast === NICE.key ? fastUge(w, toRace(w, seg.date), plan.tal) : null;
  const V = fast?.V ?? volume(seg, w), list = fast?.ses ?? (V.left === 0 ? raceWeek(seg, w) : compose(seg, w, V));
  const ses = list.map((s) => {
    const o = plan.edits?.[s.id] ?? {}, x = { ...s };
    if (o.d) x.d = o.d;
    if (o.skip) x.skip = true;
    if (o.easy) { x.easy = true; x.min = r5(s.min * 0.7); x.title = `${s.title} (gjort rolig)`; x.text = 'Zone 1–2 hele vejen. Stop før tid, hvis kroppen siger fra.'; x.hard = false; }
    x.time = s.fast ? s.time : seg.times?.[s.slot === 'runQ' ? 'hard' : s.sport] || '';
    return x;
  }).sort((a, b) => a.d.localeCompare(b.d) || (fast ? 0 : (a.time || '99').localeCompare(b.time || '99')));
  return { w, ...V, ses, min: ses.reduce((a, s) => a + (s.skip ? 0 : s.min), 0) };
}

export function allWeeks(plan) {
  if (!plan?.segs?.length) return [];
  const out = [], end = monday(plan.segs.at(-1).date);
  for (let w = plan.segs[0].from; w <= end; w = addDays(w, 7)) { const x = week(plan, w); if (x) out.push(x); }
  return out;
}

/** Sæt udførte pas på de planlagte: samme gren, helst samme dag, ellers nærmeste dag i ugen. Delte pas samme dag lægges sammen. */
export function match(W, A, today) {
  const blocks = {};
  for (const a of A) if (a.d >= W.w && a.d <= addDays(W.w, 6)) { const b = (blocks[`${a.d}|${a.sport}`] ??= { d: a.d, sport: a.sport, min: 0, acts: [] }); b.min += a.min; b.acts.push(a); }
  const free = Object.values(blocks), done = {};
  const pairs = W.ses.filter((s) => !s.skip && s.sport !== 'race').flatMap((s) => free.filter((b) => b.sport === s.sport).map((b) => ({ s, b, c: Math.abs(gap(s.d, b.d)) * 1000 + Math.abs(b.min - s.min) }))).sort((x, y) => x.c - y.c), taken = new Set();
  for (const { s, b } of pairs) if (!done[s.id] && !taken.has(b)) { done[s.id] = b; taken.add(b); }
  return {
    ses: W.ses.map((s) => { const b = done[s.id]; return { ...s, block: b, status: s.skip ? 'skip' : b ? (b.min >= s.min * 0.6 ? 'done' : 'part') : s.d < today && s.sport !== 'race' ? 'miss' : 'plan' }; }),
    extra: free.filter((b) => !taken.has(b)).flatMap((b) => b.acts), doneMin: free.reduce((a, b) => a + b.min, 0),
  };
}

/** Lav eller ændr programmet. Et nyt afsnit begynder på mandag; er ugen ikke begyndt, erstattes det sidste afsnit. */
export function revise(plan, cfg, goal, today, actual) {
  const start = weekday(today) === 0 ? today : addDays(monday(today), 7), segs = (plan?.segs ?? []).filter((s) => s.from < start), old = segs.at(-1);
  const base = Math.max(150, Math.round(actual ?? (old ? (old.fast ? week({ segs: [old] }, start)?.full : volume(old, start).full) : plan?.segs?.at(-1)?.base) ?? 180));
  const seg = { ...STANDARD, ...cfg, from: start, base, date: goal.date, type: goal.type, name: goal.name };
  delete seg.fast; // et tilpasset program regnes altid ud
  const edits = Object.fromEntries(Object.entries(plan?.edits ?? {}).filter(([id]) => id.slice(0, 10) < start));
  return { ...(plan?.tal ? { tal: plan.tal } : {}), segs: [...segs, seg], edits };
}

/** Passer det faste program til målet, og er det ikke allerede valgt? */
export const kanFast = (plan, goal, today) => goal?.date === NICE.date && goal.type === NICE.type && today < NICE.date && !plan?.segs?.at(-1)?.fast;
export const erFast = (plan) => !!plan?.segs?.at(-1)?.fast;

/** Tag det faste program i brug. Det begynder altid på sin egen første mandag. Uger før den står, som de var. */
export function brugFast(plan, goal, tal) {
  const edits = Object.fromEntries(Object.entries(plan?.edits ?? {}).filter(([id]) => id.slice(0, 10) < NICE.from));
  return { tal: tal ?? plan?.tal ?? {}, segs: [...(plan?.segs ?? []).filter((s) => s.from < NICE.from), { ...STANDARD, from: NICE.from, base: 360, peak: NICE.peak, date: NICE.date, type: NICE.type, name: goal?.name || NICE.navn, fast: NICE.key }], edits };
}

/** Når du langt mindre end planlagt i de tre seneste hele uger? Så giver det mening at tilpasse. */
export function behind(plan, A, today) {
  if (plan.segs.length > 1 && plan.segs.at(-1).from > addDays(monday(today), -21)) return null; // lige tilpasset: giv det tre uger
  const w0 = monday(today), L = [1, 2, 3].map((i) => week(plan, addDays(w0, -7 * i)));
  if (L.some((x) => !x)) return null;
  const p = L.reduce((a, x) => a + x.min, 0), d = L.reduce((a, x) => a + match(x, A, today).doneMin, 0);
  return p > 0 && d / p < 0.65 ? { pct: Math.round((d / p) * 100), actual: d / 3 } : null;
}

const plus = (t, min) => { const m = +t.slice(0, 2) * 60 + +t.slice(3, 5) + min; return [Math.floor(m / 1440), `${String(Math.floor(m / 60) % 24).padStart(2, '0')}${String(m % 60).padStart(2, '0')}00`]; };
const span = (s) => { const day = (d) => d.replaceAll('-', ''); if (!/^\d\d:\d\d$/.test(s.time)) return [day(s.d), day(addDays(s.d, 1)), false]; const [k, e] = plus(s.time, s.min || 60); return [`${day(s.d)}T${s.time.replace(':', '')}00`, `${day(addDays(s.d, k))}T${e}`, true]; };
const head = (s) => (s.min ? `${s.title}, ${s.min} min` : s.title);
export const googleUrl = (s) => { const [a, b] = span(s); return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: head(s), dates: `${a}/${b}`, details: s.text })}`; };

/** Kalenderfil. Samme pas har altid samme id, så en ny fil opdaterer de gamle begivenheder i de fleste kalendere. */
export function ics(list, stamp) {
  const e = (t) => String(t).replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');
  const fold = (l) => { const b = [...l]; let o = '', n = 0; for (const c of b) { const z = new TextEncoder().encode(c).length; if (n + z > 73) { o += '\r\n '; n = 1; } o += c; n += z; } return o; };
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Formkurve//DA', 'X-WR-CALNAME:Formkurve', ...list.flatMap((s) => { const [a, b, t] = span(s), v = t ? '' : ';VALUE=DATE'; return ['BEGIN:VEVENT', `UID:${s.id.replace(':', '-')}@formkurve`, `DTSTAMP:${stamp}`, `DTSTART${v}:${a}`, `DTEND${v}:${b}`, `SUMMARY:${e(head(s))}`, `DESCRIPTION:${e(s.text)}`, 'END:VEVENT']; }), 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}

/* ---------- backup ---------- */
const DATE = /^\d{4}-\d\d-\d\d$/, str = (v, n = 80) => (typeof v === 'string' ? v.slice(0, n) : '');
const num = (v, a, b) => (Number.isFinite(v) && v >= a && v <= b ? v : null);
const day = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 6 ? v : d);
/** Egne tal til det faste program: FTP i watt og loftet for puls på rolige løb. */
export const laesTal = (t) => ({ ftp: num(t?.ftp, 80, 500), hr: num(t?.hr, 100, 190) });
export const makeBackup = (settings, ticks, date) => JSON.stringify({ app: 'formkurve', version: 1, date, settings, ticks }, null, 1);
/** Læs en backup og behold kun kendte felter i rigtigt format. Kaster en fejl, hvis filen ikke er fra Formkurve. */
export function readBackup(text) {
  let o; try { o = JSON.parse(text); } catch { throw new Error('Filen kan ikke læses.'); }
  if (o?.app !== 'formkurve' || typeof o.settings !== 'object' || !o.settings) throw new Error('Det er ikke en backup fra Formkurve.');
  const s = o.settings, g = s.goal ?? {}, segs = (Array.isArray(s.plan?.segs) ? s.plan.segs : []).filter((x) => DATE.test(x?.from) && DATE.test(x?.date)).map((x) => ({
    from: monday(x.from), date: x.date, type: DISTANCER[x.type] ? x.type : 'fuld', name: str(x.name), base: num(x.base, 60, 3000) ?? 180, peak: num(x.peak, 3, 25) ?? 10,
    swimDays: (Array.isArray(x.swimDays) ? x.swimDays : []).filter((d) => day(d, null) != null), hardDay: day(x.hardDay, 3), longBike: day(x.longBike, 5), longRun: day(x.longRun, 6), rest: day(x.rest, 4), ...(x.fast === NICE.key && x.date === NICE.date ? { fast: NICE.key } : {}),
    times: Object.fromEntries(['swim', 'hard', 'bike', 'run'].map((k) => [k, /^\d\d:\d\d$/.test(x.times?.[k]) ? x.times[k] : ''])) }));
  const edits = Object.fromEntries(Object.entries(s.plan?.edits ?? {}).filter(([k, v]) => /^\d{4}-\d\d-\d\d:\w+$/.test(k) && v && typeof v === 'object').map(([k, v]) => [k, { ...(DATE.test(v.d) ? { d: v.d } : {}), ...(v.skip ? { skip: true } : {}), ...(v.easy ? { easy: true } : {}) }]));
  return {
    settings: { goal: { name: str(g.name), type: DISTANCER[g.type] ? g.type : 'fuld', date: DATE.test(g.date) ? g.date : '', target: str(g.target, 12), best: str(g.best, 12) }, habits: (Array.isArray(s.habits) ? s.habits : []).map((h) => str(h)).filter(Boolean).slice(0, 6), hero: ['blaa', 'petrol', 'blomme', 'grafit'].includes(s.hero) ? s.hero : 'blaa', hrMax: num(s.hrMax, 120, 230), hrRest: num(s.hrRest, 25, 100), plan: segs.length ? { ...(s.plan.tal ? { tal: laesTal(s.plan.tal) } : {}), segs, edits } : null },
    ticks: Object.fromEntries(Object.entries(o.ticks ?? {}).filter(([k, v]) => DATE.test(k) && Array.isArray(v)).map(([k, v]) => [k, v.map((x) => str(x)).filter(Boolean)])),
  };
}
