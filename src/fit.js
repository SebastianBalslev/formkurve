// Læser Garmins FIT-fil og laver en dataserie med højst ét punkt pr. 5 sekunder (samme metode som i TriQuest).
import FitParser from '../vendor/fit-file-parser.js';
import { unzip, isZip } from './unzip.js';

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const MEAN = ['hr', 'spd', 'pwr'], LAST = ['dist', 'alt', 'lat', 'lon'];

export function series(records, start, end = Infinity) {
  const out = { t: [] }, all = [...MEAN, ...LAST];
  for (const k of all) out[k] = [];
  let b = null, acc;
  const flush = () => { if (b == null) return; out.t.push(b * 5); for (const k of MEAN) out[k].push(acc[k].n ? acc[k].s / acc[k].n : null); for (const k of LAST) out[k].push(acc[k]); };
  for (const r of records) {
    const ms = new Date(r.timestamp).getTime();
    if (!(ms >= start - 1000 && ms <= end)) continue;
    const v = { hr: r.heart_rate, spd: r.enhanced_speed ?? r.speed, pwr: r.power, dist: r.distance, alt: r.enhanced_altitude ?? r.altitude, lat: r.position_lat, lon: r.position_long };
    const nb = Math.max(0, Math.floor((ms - start) / 5000));
    if (nb !== b) { flush(); b = nb; acc = Object.fromEntries([...MEAN.map((k) => [k, { s: 0, n: 0 }]), ...LAST.map((k) => [k, null])]); }
    for (const k of MEAN) if (num(v[k]) != null) { acc[k].s += v[k]; acc[k].n++; }
    for (const k of LAST) if (num(v[k]) != null) acc[k] = v[k];
  }
  flush();
  for (const k of all) if (!out[k].some((v) => v != null)) delete out[k];
  return out.t.length > 10 ? out : null;
}

export async function readFit(bytes, activityStart) {
  if (isZip(bytes)) bytes = (await unzip(bytes)).find((f) => /\.fit$/i.test(f.name))?.data;
  if (!bytes) return null;
  const data = await new FitParser({ force: true, speedUnit: 'm/s', lengthUnit: 'm', mode: 'list' }).parseAsync(bytes);
  const ses = (data.sessions ?? []).map((s) => ({ s: new Date(s.start_time).getTime(), e: s.total_elapsed_time })).filter((x) => x.s).sort((x, y) => Math.abs(x.s - activityStart) - Math.abs(y.s - activityStart))[0];
  return series(data.records ?? [], ses?.s ?? activityStart, ses?.e ? ses.s + ses.e * 1000 + 1000 : Infinity);
}
