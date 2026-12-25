// Garmin Connect Personal API – samme metode som i TriQuest:
// personlig API-nøgle → kortlivet token → kald gennem din egen Cloudflare-proxy (Garmin tillader ikke kald direkte fra en hjemmeside).
import { makeActivity } from './normalize.js';
import { iso, addDays } from './dato.js';

export const GARMIN = {
  baseUrl: 'https://personal.connectapi.garmin.com',
  tokenPath: '/personalapitoken-service/personal-api/personal-api-key/token',
  activitiesPath: '/activitylist-service/activities/search/activities',
  filePath: '/download-service/files/activity/',
  keyPage: 'https://connect.garmin.com/app/settings/personalApiToken',
  pageSize: 100, maxPages: 20, firstDays: 400, overlapDays: 7,
  healthDays: 120, healthOverlap: 3,
  autoSyncMinutes: 15,
};

export class GarminError extends Error { constructor(msg, code) { super(msg); this.code = code; } }

const n = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const pos = (v) => (n(v) > 0 ? v : null);
const gmt = (s) => (s ? Date.parse(String(s).trim().replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? '' : 'Z')) : NaN);

export function jwtExpiry(token) {
  try {
    const p = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return n(JSON.parse(atob(p.padEnd(Math.ceil(p.length / 4) * 4, '='))).exp);
  } catch { return null; }
}

/** Én aktivitet fra Garmins liste → programmets format. Felter, Garmin ikke leverer, bliver null. */
export function toActivity(g) {
  const start = Number.isFinite(gmt(g.startTimeGMT)) ? gmt(g.startTimeGMT) : n(g.beginTimestamp);
  const a = makeActivity({
    id: `garmin-${g.activityId}`, source: 'garmin', rawType: g.activityType?.typeKey ?? '', name: g.activityName, start,
    duration: Math.round(pos(g.movingDuration) && !/swim/.test(g.activityType?.typeKey ?? '') ? Math.min(g.movingDuration, g.duration ?? Infinity) : g.duration ?? g.elapsedDuration ?? 0),
    distance: Math.round(n(g.distance) ?? 0), avgHr: pos(g.averageHR) && Math.round(g.averageHR), maxHr: pos(g.maxHR) && Math.round(g.maxHR),
    ascent: n(g.elevationGain) == null ? null : Math.round(g.elevationGain),
  });
  a.garminId = g.activityId;
  a.kcal = pos(g.calories);
  a.garminLoad = pos(g.activityTrainingLoad);
  a.te = pos(g.aerobicTrainingEffect);
  a.vo2 = pos(g.vO2MaxValue);
  a.watt = pos(g.avgPower);
  const z = [1, 2, 3, 4, 5].map((i) => n(g[`hrTimeInZone_${i}`]));
  a.zones = z.some((v) => v > 0) ? z.map((v) => Math.round(v ?? 0)) : null;
  const best = {};
  for (const m of [100, 400, 1000, 1500, 5000, 10000, 21098, 42195, 40000]) if (pos(g[`fastestSplit_${m}`])) best[m] = Math.round(g[`fastestSplit_${m}`]);
  a.best = Object.keys(best).length ? best : null;
  return a;
}

/** Saml de fire helbredskilder til én post pr. dato. */
export function mergeHealth(days, { summaries, sleep, hrv, vo2 }) {
  const out = { ...days };
  const put = (d, o) => { if (d) out[d] = { ...(out[d] ?? {}), ...Object.fromEntries(Object.entries(o).filter(([, v]) => v != null)) }; };
  for (const s of (Array.isArray(summaries) ? summaries : summaries?.data) ?? []) {
    put(s.calendarDate, {
      rhr: pos(s.heartRate?.restingValue), steps: n(s.movement?.steps?.value), stress: pos(s.stress?.avgLevel),
      bbMax: pos(s.bodyBattery?.maxValue), bbMin: pos(s.bodyBattery?.minValue), bbUp: n(s.bodyBattery?.chargedValue), bbDown: n(s.bodyBattery?.drainedValue),
    });
  }
  const min = (v) => (n(v) == null ? null : Math.round(v / 60));
  for (const s of sleep ?? []) {
    if (!pos(s.sleepTimeSeconds)) continue;
    put(s.calendarDate, { sleep: min(s.sleepTimeSeconds), deep: min(s.deepSleepSeconds), light: min(s.lightSleepSeconds), rem: min(s.remSleepSeconds), awake: min(s.awakeSleepSeconds), score: pos(s.sleepScores?.overall?.value) });
  }
  for (const h of hrv?.hrvSummaries ?? []) {
    put(h.calendarDate, { hrv: pos(h.lastNightAvg), hrvWeek: pos(h.weeklyAvg), hrvLow: pos(h.baseline?.balancedLow), hrvHigh: pos(h.baseline?.balancedUpper), hrvStatus: h.status && !/NONE|INVALID/.test(h.status) ? h.status : null });
  }
  for (const v of vo2 ?? []) {
    put(v.generic?.calendarDate, { vo2Run: pos(v.generic?.vo2MaxPreciseValue) ?? pos(v.generic?.vo2MaxValue) });
    put(v.cycling?.calendarDate, { vo2Bike: pos(v.cycling?.vo2MaxPreciseValue) ?? pos(v.cycling?.vo2MaxValue) });
  }
  return out;
}

/** Pulszoner fra Garmin: { floors: [z1..z5], max, rest } eller null. */
export function readZones(list) {
  const z = (list ?? []).find((x) => x.sport === 'RUNNING') ?? (list ?? []).find((x) => x.sport === 'DEFAULT') ?? list?.[0];
  if (!z) return null;
  const floors = [1, 2, 3, 4, 5].map((i) => pos(z[`zone${i}Floor`]));
  return { floors: floors.every(Boolean) ? floors : null, max: pos(z.maxHeartRateUsed), rest: pos(z.restingHeartRateUsed) };
}

/** Del en periode i bidder, som Garmin accepterer (søvn: højst 31 dage pr. kald). */
export function chunks(from, to, size) {
  const out = [];
  for (let s = from; s <= to; s = addDays(s, size)) { const e = addDays(s, size - 1); out.push([s, e < to ? e : to]); }
  return out;
}

export function createClient({ load, save, fetch = globalThis.fetch.bind(globalThis), now = () => Date.now() }) {
  const base = (c) => (c.proxyUrl || GARMIN.baseUrl).replace(/\/+$/, '');
  const call = async (url, opts) => {
    try { return await fetch(url, opts); } catch { throw new GarminError('Kunne ikke nå Garmin. Tjek internettet, proxy-adressen, og at proxyen tillader denne sides adresse.', 'netværk'); }
  };
  async function token(force) {
    const c = await load();
    if (!c?.apiKey) throw new GarminError('Ikke forbundet til Garmin.', 'nøgle');
    if (!force && c.token && c.tokenExp - 3600 > now() / 1000) return c.token;
    const r = await call(base(c) + GARMIN.tokenPath, { method: 'POST', headers: { Accept: '*/*', Authorization: `ApiKey ${c.apiKey}` } });
    if (r.status === 401 || r.status === 403) throw new GarminError('Garmin afviste API-nøglen. Den kan være udløbet eller kopieret forkert, eller proxyen tillader ikke denne side.', 'nøgle');
    if (!r.ok) throw new GarminError(`Garmin svarede ${r.status} ved login.`, r.status);
    const t = (await r.text()).trim().replace(/^"|"$/g, '');
    if (!t.includes('.')) throw new GarminError('Garmin sendte et uventet svar ved login. Er proxy-adressen rigtig?', 'format');
    await save({ ...c, token: t, tokenExp: jwtExpiry(t) ?? Math.floor(now() / 1000) + 3600 });
    return t;
  }
  async function get(path, params, accept = 'application/json') {
    const c = await load();
    const url = base(c) + path + (params ? `?${new URLSearchParams(params)}` : '');
    const go = async (force) => call(url, { headers: { Accept: accept, Authorization: `Bearer ${await token(force)}` } });
    let r = await go(false);
    if (r.status === 401) r = await go(true);
    if (r.status === 204) return null;
    if (r.status === 404) {
      if ((await r.text()).trim() === 'Ikke tilladt') throw new GarminError('Din proxy tillader kun aktiviteter. Giv Formkurve sin egen proxy for også at hente søvn, HRV og hvilepuls (se vejledningen på GitHub).', 'gammel-proxy');
      return null;
    }
    if (r.status === 401 || r.status === 403) throw new GarminError('Garmin-nøglen virker ikke længere. Lav en ny i Garmin Connect.', 'nøgle');
    if (r.status === 429) throw new GarminError('Garmin begrænser antallet af kald lige nu. Prøv igen senere.', 429);
    if (!r.ok) throw new GarminError(`Garmin svarede ${r.status}.`, r.status);
    return accept === 'application/json' ? r.json() : new Uint8Array(await r.arrayBuffer());
  }

  return {
    login: () => token(true),
    async activities(from, to) {
      const raw = [];
      for (let p = 0; p < GARMIN.maxPages; p++) {
        const d = await get(GARMIN.activitiesPath, { startDate: from, endDate: to, start: p * GARMIN.pageSize, limit: GARMIN.pageSize });
        const list = Array.isArray(d) ? d : [];
        raw.push(...list);
        if (list.length < GARMIN.pageSize) break;
      }
      return raw.filter((g) => g?.activityId != null).map(toActivity);
    },
    /** Helbredsdata. Hver kilde hentes for sig, så én fejl ikke stopper resten. */
    async health(from, to) {
      const got = {}, errors = [];
      const step = async (key, label, fn) => { try { got[key] = await fn(); } catch (e) { errors.push({ label, message: e.message, code: e.code }); } };
      await step('summaries', 'Hvilepuls, stress og Body Battery', () => get('/usersummary-service/v2/dailysummaries', { startDate: from, endDate: to }));
      if (errors[0]?.code === 'gammel-proxy' || errors[0]?.code === 'nøgle') return { got, errors };
      const many = async (size, fn) => { const o = []; for (const [s, e] of chunks(from, to, size)) o.push(await fn(s, e)); return o; };
      await step('sleep', 'Søvn', async () => (await many(31, (s, e) => get('/sleep-service/sleep/dailySleepSummariesByDate', { startDate: s, endDate: e }))).flatMap((x) => (Array.isArray(x) ? x : [])));
      await step('hrv', 'HRV', async () => ({ hrvSummaries: (await many(28, (s, e) => get(`/hrv-service/hrv/daily/${s}/${e}`))).flatMap((x) => x?.hrvSummaries ?? []) }));
      await step('vo2', 'VO₂max', () => get(`/metrics-service/metrics/maxmet/daily/${from}/${to}`));
      await step('zones', 'Pulszoner', () => get('/biometric-service/heartRateZones/v2'));
      return { got, errors };
    },
    file: (id) => get(GARMIN.filePath + encodeURIComponent(id), null, 'application/zip, application/octet-stream'),
    today: () => iso(now()),
  };
}
