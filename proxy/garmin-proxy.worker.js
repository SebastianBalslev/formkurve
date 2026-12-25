// Garmin-proxy til både TriQuest og Formkurve. Erstatter TriQuests proxy/garmin-proxy.worker.js én til én.
// Den gemmer og logger intet, videresender kun stierne herunder, og svarer kun de sider, der står i ALLOWED_ORIGIN
// (fx https://sebastianbalslev.github.io).
const GARMIN = 'https://personal.connectapi.garmin.com';
const D = '\\d{4}-\\d{2}-\\d{2}';
const ALLOWED_PATHS = [
  // TriQuest og Formkurve
  /^\/personalapitoken-service\/personal-api\/personal-api-key\/token$/,
  /^\/activitylist-service\/activities\/search\/activities$/,
  /^\/activity-service\/activity\/[\w-]+$/,
  /^\/download-service\/files\/activity\/\d+$/,
  // Formkurve: helbredsdata (kun læsning)
  /^\/usersummary-service\/v2\/dailysummaries$/,
  /^\/sleep-service\/sleep\/dailySleepSummariesByDate$/,
  /^\/biometric-service\/heartRateZones\/v2$/,
  new RegExp(`^/hrv-service/hrv/daily/${D}/${D}$`),
  new RegExp(`^/metrics-service/metrics/maxmet/daily/${D}/${D}$`),
];

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean);
    const okOrigin = allowed.length === 0 || allowed.includes(origin);
    const cors = {
      'Access-Control-Allow-Origin': okOrigin ? origin || '*' : 'null',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Accept, Content-Type',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (!okOrigin) return new Response('Forbudt oprindelse', { status: 403, headers: cors });

    const url = new URL(request.url);
    if (!ALLOWED_PATHS.some((re) => re.test(url.pathname))) return new Response('Ikke tilladt', { status: 404, headers: cors });
    if (!['GET', 'POST'].includes(request.method)) return new Response('Metode ikke tilladt', { status: 405, headers: cors });

    const upstream = await fetch(GARMIN + url.pathname + url.search, {
      method: request.method,
      headers: {
        Authorization: request.headers.get('Authorization') || '',
        Accept: request.headers.get('Accept') || '*/*',
      },
    });
    const headers = new Headers(cors);
    headers.set('Content-Type', upstream.headers.get('Content-Type') || 'application/octet-stream');
    return new Response(upstream.body, { status: upstream.status, headers });
  },
};
