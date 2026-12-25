// Datoer er lokale 'ÅÅÅÅ-MM-DD'-strenge. Regning sker i UTC, så sommertid ikke flytter en dag.
const p2 = (v) => String(v).padStart(2, '0');
export const iso = (t) => { const d = new Date(t); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
const utc = (s) => Date.parse(`${s}T00:00:00Z`);
export const addDays = (s, k) => new Date(utc(s) + k * 864e5).toISOString().slice(0, 10);
export const gap = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
export const weekday = (s) => (new Date(utc(s)).getUTCDay() + 6) % 7; // 0 = mandag
export const monday = (s) => addDays(s, -weekday(s));
export const MD = ['jan.', 'feb.', 'mar.', 'apr.', 'maj', 'jun.', 'jul.', 'aug.', 'sep.', 'okt.', 'nov.', 'dec.'];
export const MDR = ['januar', 'februar', 'marts', 'april', 'maj', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'december'];
export const DAG = ['mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag', 'søndag'];
export const kort = (s) => `${+s.slice(8)}. ${MD[+s.slice(5, 7) - 1]}`;
export const lang = (s) => `${DAG[weekday(s)]} den ${+s.slice(8)}. ${MDR[+s.slice(5, 7) - 1]}`;
export const klok = (t) => { const d = new Date(t); return `${p2(d.getHours())}.${p2(d.getMinutes())}`; };

export const tal = (v, d = 0) => (v == null ? '–' : (+v).toLocaleString('da-DK', { minimumFractionDigits: d, maximumFractionDigits: d }));
export const timer = (min) => { const m = Math.round(min); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} t ${p2(m % 60)} min`; };
export const tid = (sec) => { const s = Math.round(sec), h = Math.floor(s / 3600); return `${h ? `${h}:${p2(Math.floor((s % 3600) / 60))}` : Math.floor(s / 60)}:${p2(s % 60)}`; };
