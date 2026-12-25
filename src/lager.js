// Alt gemmes kun i denne browser (IndexedDB). Er den ikke tilgængelig, holdes data i hukommelsen, til siden lukkes.
let dbp;
const mem = new Map();
const open = () => (dbp ??= new Promise((ok, no) => {
  const r = indexedDB.open('formkurve', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
}));
const tx = async (mode, fn) => { const db = await open(); return new Promise((ok, no) => { const t = db.transaction('kv', mode), q = fn(t.objectStore('kv')); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); };
export const lager = {
  async get(k) { try { return await tx('readonly', (s) => s.get(k)); } catch { return mem.get(k); } },
  async set(k, v) { try { await tx('readwrite', (s) => s.put(v, k)); } catch { mem.set(k, v); } },
  async clear() { mem.clear(); try { await tx('readwrite', (s) => s.clear()); } catch { /* intet at slette */ } },
};

/** TriQuest på samme adresse har allerede nøgle og proxy. Læs dem – uden nogensinde at oprette eller ændre TriQuests database. */
export function fraTriQuest() {
  return new Promise((ok) => {
    try {
      const r = indexedDB.open('triquest');
      r.onupgradeneeded = () => r.transaction.abort(); // findes ikke: afbryd, så der ikke laves en tom database
      r.onerror = (e) => { e.preventDefault?.(); ok(null); };
      r.onsuccess = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains('kv')) { db.close(); ok(null); return; }
        const q = db.transaction('kv', 'readonly').objectStore('kv').get('garmin');
        q.onsuccess = () => { db.close(); ok(q.result?.apiKey ? { apiKey: q.result.apiKey, proxyUrl: q.result.proxyUrl ?? null } : null); };
        q.onerror = () => { db.close(); ok(null); };
      };
    } catch { ok(null); }
  });
}
