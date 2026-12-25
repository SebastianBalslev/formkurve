// Fælles aktivitetsformat for alle kilder (FIT, CSV, eksempeldata og senere Garmin API).
//
// Activity = {
//   id, source, sport: 'swim'|'bike'|'run'|'other', subSport: 'pool'|'openwater'|'road'|'gravel'|'indoor'|'mtb'|'trail'|'treadmill'|null,
//   name, start (epoch ms), duration (sek.), distance (m), avgHr, maxHr, ascent (m), waterTemp (°C), rawType
// }

const RULES = [
  // Rækkefølgen betyder noget: svøm før løb (fx "Svømning" vs. "løb"), multisport først.
  { re: /(multisport|triat(h)?lon|duat(h)?lon|transition|skift)/, sport: 'other' },
  { re: /(open[ _-]?water|åbent vand|åben vand|havsvøm|ocean|sø-?svøm)/, sport: 'swim', sub: 'openwater' },
  { re: /(swim|svøm|bassin|pool)/, sport: 'swim', sub: 'pool' },
  { re: /(mountain|mtb|bjergcykl)/, sport: 'bike', sub: 'mtb' },
  { re: /(indoor[ _-]?cycl|indendørs[ _-]?cykl|virtual[ _-]?ride|virtuel|spinning|hometrainer|trainer|zwift)/, sport: 'bike', sub: 'indoor' },
  { re: /(gravel|grus)/, sport: 'bike', sub: 'gravel' },
  { re: /(cykl|cycl|bik(e|ing)|ride|landevej|road|e-?bike)/, sport: 'bike', sub: 'road' },
  { re: /(trail)/, sport: 'run', sub: 'trail' },
  { re: /(treadmill|løbebånd)/, sport: 'run', sub: 'treadmill' },
  { re: /(run|løb|jog)/, sport: 'run', sub: 'road' },
];

/** Normalisér en (evt. dansk) sportsbetegnelse til swim/bike/run/other. */
export function normalizeSport(type, subType = '') {
  const s = `${type ?? ''} ${subType ?? ''}`.toLowerCase().replace(/_/g, ' ');
  for (const r of RULES) {
    if (r.re.test(s)) {
      let sub = r.sub ?? null;
      // FIT: sport=swimming, sub_sport=open_water
      if (r.sport === 'swim' && /open ?water|åbent/.test(s)) sub = 'openwater';
      return { sport: r.sport, subSport: sub };
    }
  }
  return { sport: 'other', subSport: null };
}

const num = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

/** Byg en gyldig aktivitet med ens felter og et stabilt id. */
export function makeActivity(fields) {
  const start = typeof fields.start === 'number' ? fields.start : new Date(fields.start).getTime();
  if (!Number.isFinite(start)) throw new Error('Ugyldig starttid');
  const { sport, subSport } = fields.sport && !fields.rawType
    ? { sport: fields.sport, subSport: fields.subSport ?? null }
    : normalizeSport(fields.rawType, fields.rawSubType);
  const a = {
    id: fields.id ?? `${sport}-${Math.round(start / 1000)}`,
    source: fields.source ?? 'ukendt',
    sport,
    subSport: fields.subSport ?? subSport,
    name: (fields.name ?? '').trim() || null,
    start,
    duration: num(fields.duration) ?? 0,
    distance: num(fields.distance) ?? 0,
    avgHr: num(fields.avgHr) || null,
    maxHr: num(fields.maxHr) || null,
    ascent: num(fields.ascent),
    waterTemp: num(fields.waterTemp),
    rawType: fields.rawType ?? null,
  };
  if (a.sport !== 'swim') a.waterTemp = null;
  return a;
}
