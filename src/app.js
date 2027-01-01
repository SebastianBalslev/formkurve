import { lager, fraTriQuest } from './lager.js';
import { createClient, toActivity, mergeHealth, readZones, GARMIN } from './garmin.js';
import * as an from './analyse.js';
import * as pl from './plan.js';
import { iso, addDays, gap, weekday, monday, kort, lang, klok, tal, timer, tid, MD, MDR, DAG } from './dato.js';
import { line, bars, legend, esc, clearCharts, hideTip } from './grafer.js';

const $ = (s) => document.querySelector(s);
const C = { swim: 'var(--swim)', bike: 'var(--bike)', run: 'var(--run)', other: 'var(--other)' };
const SP = ['swim', 'bike', 'run', 'other'];
const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  swim: svg('<path d="M3 18c2 0 2-1.4 4.5-1.4S10 18 12 18s2.5-1.4 4.5-1.4S19 18 21 18M4 13.5l5-3.5 5 3.5M9 10l4.5-3.5L17 8"/><circle cx="18" cy="12" r="1.9"/>'),
  bike: svg('<circle cx="5.5" cy="16" r="3.5"/><circle cx="18.5" cy="16" r="3.5"/><path d="M5.5 16 9 9h6l3.5 7M9 9l3.5 7L15 9M12.5 16h-7M14 6h2.5M7.5 9h3"/>'),
  run: svg('<circle cx="15" cy="4.5" r="1.9"/><path d="m6 9 4-2 3.5 1.5-2.5 5 3.5 2.5v5M11 13.5 9 17H4.5M13.5 8.5 16 11h3"/>'),
  other: svg('<path d="M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10"/>'),
  idag: svg('<path d="M4 11.5 12 5l8 6.5V20h-5.5v-5h-5v5H4z"/>'), pas: svg('<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>'), form: svg('<path d="M3 17l5-6 4 3 8-9M15 5h5v5"/>'),
  maal: svg('<path d="M6 21V4M6 5h12l-2.5 4L18 13H6"/>'), helbred: svg('<path d="M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.6 4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>'), plan: svg('<path d="M9 5H6v15h12V5h-3M9 3.5h6v3H9zM9 13l2 2 4-4"/>'), aar: svg('<path d="M4 6h16v14H4zM4 10.5h16M8.5 3.5V7M15.5 3.5V7"/>'),
  sync: svg('<path d="M20 11a8 8 0 0 0-14.3-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14.3 4L20 15M20 20v-5h-5"/>'), set: svg('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
};
const PAGES = [['idag', 'I dag'], ['plan', 'Plan'], ['pas', 'Pas'], ['form', 'Form'], ['maal', 'Mål'], ['helbred', 'Helbred'], ['aar', 'År']];
const START = { goal: { name: 'Ironman Nice', type: 'fuld', date: '2027-09-12', target: '', best: '' }, habits: [], hero: 'blaa', hrMax: null, hrRest: null, plan: null };

const S = { raw: [], health: {}, zones: null, conn: null, set: START, ticks: {}, preview: null, busy: false, week: null, view: 'kal', month: null, day: undefined, open: null, editPlan: false, filter: 'alle', shown: 25, year: null, healthErr: [], syncErr: null, triquest: null, streams: {} };
let M = {}; // beregnet model
const client = createClient({ load: () => lager.get('conn'), save: async (c) => { S.conn = c; await lager.set('conn', c); } });

function compute() {
  const today = S.preview?.hentet ?? iso(Date.now()), p = an.pulse(S.raw, S.set, S.zones, S.health), A = an.prepare(S.raw, p);
  const F = an.form(A, today), W = an.weeks(A, today, 12), G = S.set.goal?.date ? an.goal(A, S.set.goal, today) : null;
  M = { today, p, A, F, W, G, noHr: A.filter((a) => a.load == null).length, say: an.insights(A, F, W, G, today), rec: an.recovery(S.health, today) };
}

/* ---------- små byggeklodser ---------- */
const km = (a) => (a.sport === 'swim' ? `${tal(a.distance)} m` : `${tal(a.distance / 1000, 1)} km`);
const speed = (a) => (a.pace ? `${tid(a.pace)} /km` : a.pace100 ? `${tid(a.pace100)} /100 m` : a.kmh ? `${tal(a.kmh, 1)} km/t` : '');
const row = (a) => `<a class="row" href="#pas-${encodeURIComponent(a.garminId)}"><span class="ic" style="--c:${C[a.sport]}">${I[a.sport]}</span><span><h3>${esc(a.name || an.GRENE[a.sport])}</h3><span class="sm">${kort(a.d)} kl. ${klok(a.start)}${a.avgHr ? ` · puls ${a.avgHr}` : ''}</span></span><span class="r"><b>${a.distance ? km(a) : timer(a.min)}</b><span class="sm">${a.distance ? speed(a) || timer(a.min) : ''}</span></span></a>`;
const fig = (v, unit, t) => `<div class="fig"><b>${v}${unit ? `<small>${unit}</small>` : ''}</b><span>${t}</span></div>`;
const sec = (h, p, body = '') => `<section><h2>${h}</h2>${p ? `<p>${p}</p>` : ''}${body}</section>`;
const stacks = (list, k = 'min', d = 60) => SP.map((s) => ({ name: an.GRENE[s], color: C[s], vals: list.map((w) => w.sport[s][k] / d) })).filter((s) => s.vals.some((v) => v > 0));
const t1 = (v) => `${tal(v, 1)} t`;

function hero(title, sub, figs = '', chart = false) {
  $('#top').innerHTML = `<div class="wrap"><div class="bar"><b>Formkurve</b><div>${S.preview ? '' : `<button id="sync" class="${S.busy ? 'spin' : ''}" aria-label="Hent nye data fra Garmin">${I.sync}</button>`}<button id="opsaet" aria-label="Opsætning">${I.set}</button></div></div><div class="hero"><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}${figs ? `<div class="figs">${figs}</div>` : ''}${chart ? '<div id="hc"></div>' : ''}</div></div>`;
  $('#opsaet').onclick = () => { location.hash = 'opsaetning'; };
  if ($('#sync')) $('#sync').onclick = () => (S.conn?.apiKey ? sync() : (location.hash = 'opsaetning'));
}
const main = (html) => { $('#main').innerHTML = `<div class="wrap">${html}</div>`; };
const banner = () => (S.preview ? `<div class="note"><p><b>Forhåndsvisning med dine rigtige træninger</b> hentet ${kort(S.preview.hentet)} Nye data hentes først automatisk, når programmet ligger på din egen side.</p></div>` : S.syncErr ? `<div class="note"><p class="err">${esc(S.syncErr)}</p></div>` : '');

/* ---------- sider ---------- */
const V = {
  idag() {
    const { F, W, A, G, today } = M, f = F.at(-1), w = W.at(-1), up = F.length > 8 ? f.ctl - F.at(-8).ctl : 0;
    const title = f ? `Formen er ${up > 0.5 ? 'på vej op' : up < -0.5 ? 'på vej ned' : 'stabil'}` : 'Klar til din første træning';
    hero(title, `${lang(today)[0].toUpperCase()}${lang(today).slice(1)}${G && G.days >= 0 ? ` · ${tal(G.days)} dage til ${esc(G.name)}` : ''}`,
      f ? fig(tal(f.ctl), '', 'Kondition') + fig(tal(f.atl), '', 'Træthed') + fig((f.tsb > 0 ? '+' : '') + tal(f.tsb), '', `Overskud: ${an.tone(f.tsb).toLowerCase()}`) + fig(tal(w.min / 60, 1), 't', 'Trænet i denne uge') : '', !!f);
    if (f) formChart($('#hc'), F.slice(-90), true);
    const hab = S.set.habits, tk = S.ticks[today] ?? [];
    main(`${banner()}${S.set.plan ? todayPlan() : sec('Dit træningsprogram', 'Få et program frem til dit mål, bygget på det, du træner nu.', '<div class="btns"><button class="b p" data-go="plan">Vælg program</button></div>')}<div class="two">
      ${sec('Det siger tallene', '', `<ul class="say">${M.say.map((x) => `<li>${esc(x.t)}</li>`).join('') || '<li>Der skal nogle ugers træning til, før her kommer konklusioner.</li>'}</ul>`)}
      ${sec('Timer pr. uge', 'Ugerne går fra mandag til søndag.', `${legend(stacks(W))}<div id="wk"></div>`)}
      ${sec('Seneste pas', '', `${A.slice(0, 5).map(row).join('')}<div class="btns"><button class="b" data-go="pas">Se alle pas</button></div>`)}
      <div>${M.rec.length ? sec('Restitution', 'Seneste måling mod dit eget normale niveau de sidste 28 dage.', signals()) : ''}
      ${sec('Dagens vaner', hab.length ? `${tk.length} af ${hab.length} klaret i dag.` : 'Du har ikke valgt nogen vaner endnu.', hab.length ? hab.map((h, i) => `<label class="chk"><input type="checkbox" id="vane-${i}" data-h="${esc(h)}" ${tk.includes(h) ? 'checked' : ''}><span>${esc(h)}</span></label>`).join('') : '<div class="btns"><button class="b" data-go="opsaetning">Vælg vaner</button></div>')}</div></div>`);
    weekChart($('#wk'), W); bindSessions();
    document.querySelectorAll('[data-h]').forEach((c) => { c.onchange = async () => { const s = new Set(S.ticks[today] ?? []); c.checked ? s.add(c.dataset.h) : s.delete(c.dataset.h); S.ticks[today] = [...s]; await lager.set('ticks', S.ticks); $('#main').querySelector('[data-h]').closest('section').querySelector('p').textContent = `${hab.filter((h) => s.has(h)).length} af ${hab.length} klaret i dag.`; }; });
  },

  plan() {
    const plan = S.set.plan, g = S.set.goal, today = M.today;
    if (!g?.date || g.date <= today) { hero('Vælg et mål først', 'Programmet regnes baglæns fra løbsdagen.'); main('<div class="btns"><button class="b p" data-go="opsaetning">Vælg mål</button></div>'); return; }
    if (!plan || S.editPlan) { planForm(plan); return; }
    const all = pl.allWeeks(plan), w0 = monday(today), last = all.at(-1).w;
    if (!S.week || S.week < all[0].w || S.week > last) S.week = w0 < all[0].w ? all[0].w : w0 > last ? last : w0;
    const cal = S.view === 'kal', i = all.findIndex((x) => x.w === S.week), W = all[i], X = pl.match(W, M.A, today), past = W.w <= today, race = W.left === 0;
    if (cal) calHero(); else hero(`Uge ${i + 1} af ${all.length}`, `${W.phase}${W.easy ? ' · let uge' : race ? ' · løbsuge' : ''} · ${kort(W.w)} til ${kort(addDays(W.w, 6))}`,
      fig(tal(W.min / 60, 1), 't', 'planlagt') + (past ? fig(tal(X.doneMin / 60, 1), 't', 'trænet') : '') + fig(tal(W.left), '', W.left === 1 ? 'uge til løbet' : 'uger til løbet'));
    const b = pl.behind(plan, M.A, today), seg = plan.segs.at(-1), fast = pl.erFast(plan), moved = seg.date !== g.date || seg.type !== g.type;
    const weekNav = `<div class="wn"><button class="b" id="wp" aria-label="Forrige uge" ${i ? '' : 'disabled'}>‹</button><button class="b" id="wt" ${S.week === w0 || w0 < all[0].w || w0 > last ? 'disabled' : ''}>Denne uge</button><button class="b" id="wx" aria-label="Næste uge" ${i < all.length - 1 ? '' : 'disabled'}>›</button></div>`;
    main(`${banner()}<div class="seg" role="group" aria-label="Visning"><button data-vw="kal" aria-pressed="${cal}">Kalender</button><button data-vw="uge" aria-pressed="${!cal}">Uge</button></div>
      ${moved ? '<div class="note"><p><b>Dit mål er ændret, siden programmet blev lavet.</b></p><div class="btns"><button class="b p" id="re">Lav resten af programmet om</button></div></div>' : ''}
      ${b ? `<div class="note"><p><b>Du har nået ${b.pct} % af planen de sidste tre uger.</b> Skru hellere ned og byg op igen end at jagte det, du mangler.</p>${fast ? '' : '<div class="btns"><button class="b p" id="ad">Tilpas til det, jeg når</button></div>'}</div>` : ''}
      ${fastTilbud(plan)}
      ${cal ? calendar() : `${weekNav}<section>${X.ses.map((x) => session(x)).join('')}${X.extra.length ? `<h3 style="margin-top:22px">Trænet uden for planen</h3>${X.extra.map(row).join('')}` : ''}</section>`}
      ${sec('Hele vejen til løbet', 'Planlagte timer pr. uge.', `${legend(planStacks(all))}<div id="pv"></div>`)}
      <div class="two">${sec('Til din egen kalender', 'Hent resten af programmet som kalenderfil. Bruger du Google Kalender på telefonen, så brug i stedet linket på det enkelte pas, eller importér filen på en computer.', `<div class="btns"><button class="b" id="ic" ${S.preview ? 'disabled' : ''}>Hent kalenderfil</button></div>`)}
      ${fast ? sec('Dine tal', 'Watt og puls i passene regnes ud herfra. Ret FTP efter hver FTP-test. Tallene gemmes kun i denne browser.', talFelter(plan.tal)) : ''}
      ${sec(fast ? 'Skift program' : 'Ret programmet', fast ? 'Du følger det faste program til Ironman Nice. Enkelte pas kan flyttes, gøres rolige eller springes over. Vil du have andre dage eller timer, kan resten regnes ud automatisk i stedet.' : `Topper ved ${tal(seg.peak, seg.peak % 1 ? 1 : 0)} timer om ugen. Ændringer gælder fra næste mandag, og uger, du har trænet, røres ikke.`, '<div class="btns"><button class="b" id="ep">' + (fast ? 'Skift til automatisk program' : 'Ret timer og dage') + '</button><button class="b" id="sp">Slet programmet</button></div>')}</div>
      <p class="sm">Programmet følger almindelige principper for udholdenhedstræning og er ikke lavet af en træner. Få smerter eller sygdom vurderet, før du træner videre.</p>`);
    bindSessions();
    bars($('#pv'), { labels: all.map((x) => kort(x.w)), long: all.map((x, k) => `Uge ${k + 1} · ${x.phase}${x.easy ? ', let' : ''}`), stacks: planStacks(all), fmt: t1, axis: (v) => `${tal(v)} t`, label: 'Planlagte timer pr. uge' });
    const go = (k) => () => { S.week = k; S.open = null; render(true); };
    document.querySelectorAll('[data-vw]').forEach((q) => { q.onclick = () => { S.view = q.dataset.vw; S.open = null; if (S.view === 'uge' && S.day) { const w = monday(S.day); if (w >= all[0].w && w <= last) S.week = w; } render(true); }; });
    if (cal) bindCal(); else {
    $('#wp').onclick = go(addDays(S.week, -7)); $('#wx').onclick = go(addDays(S.week, 7)); $('#wt').onclick = go(w0); }
    bindFast(plan);
    $('#ep').onclick = () => { S.editPlan = true; render(); };
    if ($('#re')) $('#re').onclick = () => savePlan(pl.revise(plan, seg, g, today), 'Programmet er lavet om');
    if ($('#ad')) $('#ad').onclick = () => savePlan(pl.revise(plan, seg, g, today, b.actual), 'Programmet er tilpasset fra næste uge');
    $('#ic').onclick = () => { const l = all.flatMap((x) => x.ses).filter((x) => x.d >= today && !x.skip); download('formkurve.ics', pl.ics(l, new Date().toISOString().replace(/[-:]|\.\d+/g, '')), 'text/calendar'); };
    $('#sp').onclick = (e) => { if (!e.target.dataset.ok) { e.target.dataset.ok = 1; e.target.textContent = 'Tryk igen for at slette'; return; } S.week = null; savePlan(null, 'Programmet er slettet'); };
  },

  pas() {
    const { A, today } = M, sel = S.filter === 'alle' ? A : A.filter((a) => a.sport === S.filter), l28 = sel.filter((a) => a.d > addDays(today, -28)), T = an.totals(l28);
    hero(S.filter === 'alle' ? 'Dine pas' : an.GRENE[S.filter], 'De sidste 28 dage', fig(T.n, '', 'pas') + fig(tal(T.min / 60, 1), 't', 'træning') + fig(tal(T.km, T.km < 100 ? 1 : 0), 'km', 'i alt') + fig(tal(T.load), '', 'belastning'));
    let m = '';
    main(`${banner()}<div class="chips" role="group" aria-label="Vælg sportsgren">${['alle', ...SP].filter((s) => s === 'alle' || A.some((a) => a.sport === s)).map((s) => `<button data-f="${s}" aria-pressed="${S.filter === s}">${s === 'alle' ? 'Alle' : an.GRENE[s]}</button>`).join('')}</div>
      <section>${sel.slice(0, S.shown).map((a) => { const k = a.d.slice(0, 7), h = k !== m ? `<h2 style="margin-top:${m ? 26 : 0}px">${MDR[+k.slice(5) - 1][0].toUpperCase() + MDR[+k.slice(5) - 1].slice(1)} ${k.slice(0, 4)}</h2>` : ''; m = k; return h + row(a); }).join('') || '<p>Ingen pas her endnu.</p>'}
      ${sel.length > S.shown ? `<div class="btns"><button class="b" id="mere">Vis flere (${sel.length - S.shown})</button></div>` : ''}</section>`);
    document.querySelectorAll('[data-f]').forEach((b) => { b.onclick = () => { S.filter = b.dataset.f; S.shown = 25; render(true); }; });
    if ($('#mere')) $('#mere').onclick = () => { S.shown += 40; render(true); };
  },

  et(id) {
    const a = M.A.find((x) => String(x.garminId) === id);
    if (!a) { location.hash = 'pas'; return; }
    hero(esc(a.name || an.GRENE[a.sport]), `${lang(a.d)[0].toUpperCase()}${lang(a.d).slice(1)} kl. ${klok(a.start)}`,
      (a.distance ? fig(a.sport === 'swim' ? tal(a.distance) : tal(a.distance / 1000, 2), a.sport === 'swim' ? 'm' : 'km', 'distance') : '') + fig(tid(a.duration), '', 'tid') + (speed(a) ? fig(speed(a).split(' ')[0], speed(a).slice(speed(a).indexOf(' ') + 1), a.kmh ? 'fart' : 'tempo') : '') + (a.avgHr ? fig(a.avgHr, '', `gennemsnitspuls${a.maxHr ? `, maks. ${a.maxHr}` : ''}`) : ''));
    const same = M.A.filter((x) => x !== a && x.sport === a.sport && x.subSport === a.subSport && x.start < a.start && x.distance > 0 && Math.abs(x.distance / a.distance - 1) < 0.2).slice(0, 5);
    const facts = [['Belastning', a.load == null ? null : tal(a.load)], ['Belastning ifølge Garmin', a.garminLoad && tal(a.garminLoad)], ['Aerob træningseffekt', a.te && tal(a.te, 1)], ['Watt i snit', a.watt && tal(a.watt)], ['Højdemeter', a.ascent != null ? `${tal(a.ascent)} m` : null], ['Kalorier', a.kcal && `${tal(a.kcal)} kcal`], ['Puls i procent af maks.', a.hard && `${tal(a.hard * 100)} %`]].filter((x) => x[1] != null && x[1] !== false && x[1] !== 0);
    main(`<div class="btns"><button class="b" data-go="pas">‹ Alle pas</button></div><div class="two">
      ${sec('Nøgletal', '', `<table>${facts.map(([k, v]) => `<tr><td>${k}</td><td><b>${v}</b></td></tr>`).join('')}</table>${a.load == null ? '<p class="sm" style="margin-top:10px">Passet har ingen pulsdata og tæller derfor ikke med i formkurven.</p>' : ''}`)}
      ${same.length ? sec('Mod lignende pas', 'Tidligere pas med omtrent samme distance.', `<table><tr><th>Dato</th><th>Distance</th><th>${a.kmh ? 'Fart' : 'Tempo'}</th><th>Puls</th></tr>${[a, ...same].map((x, i) => `<tr><td>${i ? kort(x.d) : '<b>Dette pas</b>'}</td><td>${km(x)}</td><td>${speed(x)}</td><td>${x.avgHr ?? '–'}</td></tr>`).join('')}</table>`) : '<section></section>'}</div><div id="kurver"></div>`);
    stream(a);
  },

  form() {
    const { F, W, A, p } = M, f = F.at(-1);
    if (!f) { hero('Form', 'Kurven kommer, når der er pas med puls.'); main(banner()); return; }
    const top = F.reduce((b, x) => (x.ctl > b.ctl ? x : b));
    hero(an.tone(f.tsb), `Overskuddet er ${f.tsb > 0 ? '+' : ''}${tal(f.tsb)}. Konditionen toppede ${kort(top.d)} med ${tal(top.ctl)}.`, fig(tal(f.ctl), '', 'Kondition') + fig(tal(f.atl), '', 'Træthed') + fig(tal(W.at(-1).load), '', 'Belastning i denne uge'), true);
    formChart($('#hc'), F.slice(-180), true);
    const E = an.efficiency(A), med = E.map((_, i) => an.median(E.slice(Math.max(0, i - 4), i + 1).map((x) => x.v)));
    const hist = [0, 0, 0, 0, 0], L = A.filter((a) => a.d > addDays(M.today, -56) && a.avgHr), real = L.filter((a) => a.zones), useReal = real.length >= L.length / 2;
    if (useReal) real.forEach((a) => a.zones.forEach((v, i) => { hist[i] += v / 60; })); else L.forEach((a) => { hist[Math.max(0, p.floors.findLastIndex((z) => a.avgHr >= z))] += a.min; });
    main(`${banner()}<div class="two">
      ${sec('Overskud dag for dag', 'Over nul er du frisk. Under −20 er du hårdt belastet.', '<div id="tsb"></div>')}
      ${sec('Belastning pr. uge', 'Minutter vægtet efter puls.', '<div id="wl"></div>')}
      ${E.length > 3 ? sec('Løbeøkonomi', 'Meter pr. pulsslag på løbeture over 4 km. Stiger linjen, løber du hurtigere ved samme puls.', '<div id="ef"></div>') : ''}
      ${L.length ? sec('Tid i pulszoner', `De sidste 8 uger, ${useReal ? 'målt af uret' : 'fordelt efter passenes gennemsnitspuls'}.`, zoneRows(hist)) : ''}</div>
      ${sec('Sådan regnes det', '', `<p>Belastningen af et pas er minutter gange pulsreserve, hvor høj puls vejer mest (Banisters TRIMP). Kondition er et vægtet snit over 42 dage, træthed over 7 dage, og overskud er forskellen.</p><p style="margin-top:8px">Makspuls ${p.max} (${p.maxFrom}), hvilepuls ${p.rest} (${p.restFrom}). ${M.noHr ? `${M.noHr} pas uden puls tæller ikke med. ` : ''}${F.length < 60 ? 'Kurven har under to måneders data, så niveauet er stadig ved at finde sig selv.' : ''}</p><div class="btns"><button class="b" data-go="opsaetning">Ret puls</button></div>`)}`);
    const x = F.slice(-90); line($('#tsb'), { labels: x.map((d) => kort(d.d)), long: x.map((d) => kort(d.d)), series: [{ name: 'Overskud', color: 'var(--accent)', vals: x.map((d) => d.tsb), area: true }], fmt: (v) => tal(v), zero: true, label: 'Overskud pr. dag' });
    bars($('#wl'), { labels: W.map((w) => kort(w.w)), long: W.map((w) => `Uge fra ${kort(w.w)}`), stacks: [{ name: 'Belastning', color: 'var(--accent)', vals: W.map((w) => w.load) }], fmt: (v) => tal(v), label: 'Belastning pr. uge', top: true });
    if ($('#ef')) line($('#ef'), { labels: E.map((e) => kort(e.d)), long: E.map((e) => `${kort(e.d)} · ${tid(e.pace)} /km · puls ${e.hr}`), series: [{ name: 'Median af 5 ture', color: C.run, vals: med }, { name: 'Tur', color: C.run, vals: E.map((e) => e.v), dots: true }], fmt: (v) => tal(v, 2), label: 'Meter pr. pulsslag' });
  },

  maal() {
    const { G, today } = M;
    if (!G) { hero('Intet mål endnu', 'Vælg det løb, der betyder mest.'); main(`<div class="btns"><button class="b p" data-go="opsaetning">Vælg mål</button></div>`); return; }
    const done = G.days < 0, cur = G.phases.find((x) => x.from <= today && x.to >= today);
    hero(esc(G.name), `${lang(G.date)[0].toUpperCase()}${lang(G.date).slice(1)} ${G.date.slice(0, 4)} · ${esc(G.dist.navn)}`, done ? '' : fig(tal(G.days), '', 'dage tilbage') + fig(tal(Math.floor(G.days / 7)), '', 'hele uger') + (G.target ? fig(esc(G.target), '', 'måltid') : '') + (G.best ? fig(esc(G.best), '', 'bedste tid') : ''));
    const total = G.phases.reduce((a, x) => a + x.days, 0) || 1;
    main(`${banner()}<div class="two">
      ${sec('Længste pas mod løbsdistancen', 'De sidste 90 dage.', G.legs.map((l) => `<div class="leg"><div><h3>${an.GRENE[l.s]}</h3><span class="num">${l.top ? km(l.top) : 'Ingen'} <span class="sm">af ${l.s === 'swim' ? `${tal(l.need)} m` : `${tal(l.need / 1000, l.need % 1000 ? 1 : 0)} km`}</span></span></div><div class="track" style="display:block"><i style="--c:${C[l.s]};width:${l.pct * 100}%"></i></div><span class="sm">${l.top ? `${kort(l.top.d)} · ${speed(l.top)}` : ''}</span></div>`).join(''))}
      ${sec('Snit pr. uge', 'De sidste 28 dage.', `<table><tr><th>Gren</th><th>Distance</th><th>Tid</th></tr>${G.legs.map((l) => `<tr><td><i class="dot" style="--c:${C[l.s]}"></i>${an.GRENE[l.s]}</td><td>${tal(l.weekKm, 1)} km</td><td>${timer(l.weekMin)}</td></tr>`).join('')}</table>`)}</div>
      ${done ? '' : sec('Vejen til løbsdagen', `Et forslag regnet baglæns fra løbet, ikke en træningsplan.${cur ? ` Lige nu: ${cur.name.toLowerCase()}.` : ''}`, `<div class="phases" aria-hidden="true">${G.phases.map((x) => `<i class="${x === cur ? 'on' : ''}" style="flex:${x.days / total}"></i>`).join('')}</div><table>${G.phases.map((x) => `<tr><td>${x === cur ? `<b>${x.name}</b>` : x.name}</td><td>${kort(x.from)} – ${kort(x.to)}</td><td>${Math.round(x.days / 7)} uger</td></tr>`).join('')}</table>`)}
      <div class="btns"><button class="b" data-go="opsaetning">Ret målet</button></div>`);
  },

  helbred() {
    const H = S.health, from = addDays(M.today, -89), all = Array.from({ length: 90 }, (_, i) => addDays(from, i)), has = (k) => all.some((d) => H[d]?.[k] != null), any = ['sleep', 'hrv', 'rhr', 'bbMax', 'stress', 'vo2Run'].some(has);
    const late = (k) => { const d = all.findLast((x) => H[x]?.[k] != null); return d ? H[d][k] : null; };
    const errs = S.healthErr.length ? `<div class="note"><p><b>${S.healthErr.some((e) => e.code === 'gammel-proxy') ? 'Proxyen fra TriQuest henter kun træninger' : 'Noget kunne ikke hentes'}</b></p>${S.healthErr.map((e) => `<p>${esc(e.label)}: ${esc(e.message)}</p>`).join('')}<div class="btns"><a href="https://github.com/SebastianBalslev/formkurve#kom-i-gang" target="_blank" rel="noopener">Åbn vejledningen</a></div></div>` : '';
    if (!any) {
      hero('Helbred', 'Søvn, HRV, hvilepuls, stress, Body Battery og VO₂max.');
      main(`${errs}${sec('Her er ingen data endnu', S.preview ? 'Forhåndsvisningen har kun dine træninger, for der ligger ingen søvn- eller pulsmålinger i den Garmin-forbindelse, de er hentet fra. Når programmet er forbundet med din egen nøgle, henter det de sidste 120 dage.' : S.conn?.apiKey ? 'Tryk på hent-knappen øverst. Garmin leverer kun det, dit ur måler, og HRV kræver, at du sover med uret på.' : 'Forbind til Garmin, så hentes de sidste 120 dage.', S.preview ? '' : '<div class="btns"><button class="b" data-go="opsaetning">Gå til opsætning</button></div>')}`);
      return;
    }
    const low = M.rec.filter((r) => r.status === 'lav');
    hero(!M.rec.length ? 'Helbred' : low.length ? `${low.map((r) => r.name).join(' og ')} afviger` : 'Alt ser normalt ud', M.rec.length ? 'Seneste måling mod dit eget normale niveau.' : 'Ingen målinger de sidste to dage.', (late('sleep') ? fig(tal(late('sleep') / 60, 1), 't', 'søvn') : '') + (late('hrv') ? fig(tal(late('hrv')), 'ms', 'HRV') : '') + (late('rhr') ? fig(tal(late('rhr')), '', 'hvilepuls') : '') + (late('bbMax') ? fig(tal(late('bbMax')), '', 'højeste Body Battery') : ''));
    const col = (k) => all.map((d) => H[d]?.[k] ?? null), lab = all.map(kort), n30 = all.slice(-30);
    main(`${errs}${M.rec.length ? sec('Restitution', 'Normalniveauet er medianen af de 28 forrige dage.', signals()) : ''}<div class="two">
      ${has('sleep') ? sec('Søvn', 'De sidste 30 nætter.', `<div id="g1l"></div><div id="g1"></div>`) : ''}${has('hrv') ? sec('HRV om natten', has('hrvLow') ? 'Feltet er dit normale område ifølge Garmin.' : '', '<div id="g2"></div>') : ''}
      ${has('rhr') ? sec('Hvilepuls', 'De sidste 90 dage.', '<div id="g3"></div>') : ''}${has('stress') ? sec('Stress', 'Dagens gennemsnit, 0 til 100.', '<div id="g4"></div>') : ''}
      ${has('bbMax') ? sec('Body Battery', 'Dagens højeste og laveste.', `${legend([{ name: 'Højeste', color: 'var(--swim)' }, { name: 'Laveste', color: 'var(--bike)' }])}<div id="g5"></div>`) : ''}${has('vo2Run') || has('vo2Bike') ? sec('VO₂max', 'Urets skøn.', `${has('vo2Bike') ? legend([{ name: 'Løb', color: C.run }, { name: 'Cykling', color: C.bike }]) : ''}<div id="g6"></div>`) : ''}</div>`);
    const one = (id, k, name, color, o = {}) => $(id) && line($(id), { labels: lab, series: [{ name, color, vals: col(k) }], fmt: (v) => tal(v), label: name, ...o });
    if ($('#g1')) {
      const stg = [['deep', 'Dyb', 'var(--swim)'], ['rem', 'REM', 'var(--bike)'], ['light', 'Let', 'var(--run)']], use = n30.some((d) => H[d]?.deep != null) ? stg : [['sleep', 'Søvn', 'var(--swim)']];
      const st = use.map(([k, name, color]) => ({ name, color, vals: n30.map((d) => (H[d]?.[k] == null ? null : H[d][k] / 60)) }));
      if (use.length > 1) $('#g1l').innerHTML = legend(st);
      bars($('#g1'), { labels: n30.map(kort), stacks: st, fmt: t1, axis: (v) => `${tal(v)} t`, label: 'Søvn pr. nat' });
    }
    one('#g2', 'hrv', 'HRV', 'var(--accent)', { band: has('hrvLow') ? { lo: col('hrvLow'), hi: col('hrvHigh') } : null, fmt: (v) => `${tal(v)} ms`, axis: (v) => tal(v) }); one('#g3', 'rhr', 'Hvilepuls', 'var(--accent)'); one('#g4', 'stress', 'Stress', 'var(--accent)');
    if ($('#g5')) line($('#g5'), { labels: lab, series: [{ name: 'Højeste', color: 'var(--swim)', vals: col('bbMax') }, { name: 'Laveste', color: 'var(--bike)', vals: col('bbMin') }], fmt: (v) => tal(v), label: 'Body Battery' });
    if ($('#g6')) line($('#g6'), { labels: lab, series: [{ name: 'Løb', color: C.run, vals: col('vo2Run') }, ...(has('vo2Bike') ? [{ name: 'Cykling', color: C.bike, vals: col('vo2Bike') }] : [])], fmt: (v) => tal(v, 1), label: 'VO2max' });
  },

  aar() {
    const years = [...new Set(M.A.map((a) => +a.d.slice(0, 4)))].sort((a, b) => b - a), cur = +M.today.slice(0, 4);
    S.year = years.includes(S.year) ? S.year : years[0] ?? cur;
    const Y = an.yearStats(M.A, S.year, M.today), mo = an.months(M.A, S.year), R = an.records(M.A.filter((a) => a.d.startsWith(S.year)));
    hero(`${S.year} i tal`, Y.first ? `Fra ${kort(Y.first)}, hvor de første data ligger.` : '', fig(tal(Y.min / 60), 't', 'træning') + fig(tal(Y.km), 'km', 'i alt') + fig(Y.n, '', 'pas') + fig(Y.active, '', 'aktive dage'));
    const mx = Math.max(1, ...Object.values(Y.day)), shade = (m) => `color-mix(in oklab,var(--accent) ${Math.round(28 + 72 * Math.min(1, m / Math.min(mx, 120)))}%,var(--soft))`;
    const months = mo.map((m, i) => i).filter((i) => mo[i].n || (Y.first && `${S.year}-${String(i + 1).padStart(2, '0')}` > Y.first.slice(0, 7) && `${S.year}-${String(i + 1).padStart(2, '0')}` <= M.today.slice(0, 7)));
    main(`${banner()}${years.length > 1 ? `<div class="chips" role="group" aria-label="Vælg år">${years.map((y) => `<button data-y="${y}" aria-pressed="${y === S.year}">${y}</button>`).join('')}</div>` : ''}<div class="two">
      ${sec('Timer pr. måned', '', `${legend(stacks(mo))}<div id="mo"></div>`)}
      ${sec('Fordelt på grene', '', `<table><tr><th>Gren</th><th>Pas</th><th>Tid</th><th>Km</th></tr>${SP.filter((s) => Y.sport[s].n).map((s) => `<tr><td><i class="dot" style="--c:${C[s]}"></i>${an.GRENE[s]}</td><td>${Y.sport[s].n}</td><td>${tal(Y.sport[s].min / 60, 1)} t</td><td>${tal(Y.sport[s].km, 1)}</td></tr>`).join('')}</table>`)}
      ${sec('Højdepunkter', '', `${['run', 'bike', 'swim'].map((s) => Y.longest[s] && row(Y.longest[s])).filter(Boolean).join('')}<p class="sm" style="margin-top:12px">${Y.bigWeek ? `Største uge: ${timer(Y.bigWeek.min)} i ugen fra ${kort(Y.bigWeek.w)}` : ''} ${Y.streak > 1 ? `Længste stime: ${Y.streak} dage i træk til ${kort(Y.streakEnd)}` : ''}</p>`)}
      ${R.length ? sec('Hurtigste stræk', 'Bedste delstrækninger i årets pas ifølge Garmin.', `<table>${R.map((r) => `<tr><td>${r.name}</td><td><b>${tid(r.sec)}</b></td><td>${kort(r.a.d)}</td></tr>`).join('')}</table>`) : ''}</div>
      ${sec('Hver eneste dag', 'Jo stærkere farve, jo længere tid. Fuld farve er to timer eller mere.', `<div class="heat">${months.map((i) => { const pre = `${S.year}-${String(i + 1).padStart(2, '0')}`, n = new Date(Date.UTC(S.year, i + 1, 0)).getUTCDate(); return `<div><h3>${MDR[i][0].toUpperCase() + MDR[i].slice(1)}</h3><div class="mon">${'<b></b>'.repeat(weekday(`${pre}-01`))}${Array.from({ length: n }, (_, k) => { const d = `${pre}-${String(k + 1).padStart(2, '0')}`, m = Y.day[d]; return `<i title="${kort(d)}${m ? `: ${timer(m)}` : ''}" class="${d === M.today ? 't' : ''}" ${m ? `style="background:${shade(m)}"` : ''}></i>`; }).join('')}</div></div>`; }).join('')}</div>`)}`);
    bars($('#mo'), { labels: MD.map((m) => m.slice(0, 3)), long: MDR.map((m) => `${m} ${S.year}`), stacks: stacks(mo), fmt: t1, axis: (v) => `${tal(v)} t`, label: 'Timer pr. måned' });
    document.querySelectorAll('[data-y]').forEach((b) => { b.onclick = () => { S.year = +b.dataset.y; render(true); }; });
  },

  opsaetning() {
    const c = S.conn, g = S.set.goal ?? {}, on = c?.apiKey && c.connectedAt;
    hero('Opsætning', 'Alt gemmes kun i denne browser.');
    const steps = `<ol><li>Log ind på Garmin Connect i en browser, og åbn <a href="${GARMIN.keyPage}" target="_blank" rel="noopener">siden med personlige API-nøgler</a>.</li><li>Tryk Create Key, vælg hvor længe den gælder, og kopiér nøglen. Den vises kun én gang.</li><li>Indsæt nøglen her sammen med adressen på din Cloudflare-proxy. Det er den samme som i TriQuest.</li></ol><p class="sm">Garmin giver kun én nøgle ad gangen. Laver du en ny, skal den også ind i TriQuest.</p>`;
    main(`<div class="two">
      ${sec('Garmin Connect', S.preview ? 'Forhåndsvisningen kan ikke hente fra Garmin. Forbind først, når programmet ligger på din egen side.' : on ? `Forbundet. ${S.raw.length} pas gemt${c.lastSync ? `, senest hentet ${kort(iso(c.lastSync))} kl. ${klok(c.lastSync)}` : ''}.` : 'Samme forbindelse som i TriQuest: personlig API-nøgle og din egen proxy.',
        S.preview ? '' : on ? `<div class="btns"><button class="b p" id="hent" ${S.busy ? 'disabled' : ''}>${S.busy ? 'Henter …' : 'Hent nu'}</button><button class="b" id="helt">Hent alt forfra</button><button class="b" id="afbryd">Afbryd</button></div><form id="pf"><label for="px2">Proxy-adresse<small>Skift den her, hvis Formkurve skal have sin egen proxy.</small></label><input id="px2" type="url" autocomplete="off" value="${esc(c.proxyUrl)}"><div class="btns"><button class="b" type="submit">Skift proxy</button></div></form><p class="err" id="kerr" hidden></p>${S.syncErr ? `<p class="err">${esc(S.syncErr)}</p>` : ''}${S.healthErr.map((e) => `<p class="err">${esc(e.label)}: ${esc(e.message)}</p>`).join('')}`
          : `${S.triquest ? '<div class="note"><p><b>TriQuest er allerede forbundet i denne browser.</b> Du kan bruge samme nøgle og proxy.</p><div class="btns"><button class="b p" id="tq">Brug forbindelsen fra TriQuest</button></div></div>' : ''}<details ${S.triquest ? '' : 'open'}><summary style="min-height:44px;padding-top:10px;cursor:pointer">Forbind med nøgle</summary>${steps}<form id="kf"><label for="k">Personlig API-nøgle</label><input id="k" type="password" autocomplete="off" spellcheck="false"><label for="px">Proxy-adresse<small>For eksempel https://triquest.dit-navn.workers.dev</small></label><input id="px" type="url" autocomplete="off"><div class="btns"><button class="b p" type="submit">Forbind</button></div></form></details><p class="err" id="kerr" hidden></p>`)}
      ${sec('Dit mål', '', `<form id="gf"><label for="g-n">Løb</label><input id="g-n" value="${esc(g.name)}"><div class="f2"><div><label for="g-d">Dato</label><input id="g-d" type="date" value="${esc(g.date)}"></div><div><label for="g-t">Distance</label><select id="g-t">${Object.entries(an.DISTANCER).map(([k, d]) => `<option value="${k}" ${g.type === k ? 'selected' : ''}>${d.navn}</option>`).join('')}</select></div><div><label for="g-m">Måltid</label><input id="g-m" placeholder="11:30" value="${esc(g.target)}"></div><div><label for="g-b">Bedste tid</label><input id="g-b" value="${esc(g.best)}"></div></div></form>`)}
      ${sec('Puls', `Bruges til belastning og zoner. Lader du felterne stå tomme, bruges ${M.p.max} (${M.p.maxFrom}) og ${M.p.rest} (${M.p.restFrom}).`, `<div class="f2"><div><label for="h-m">Makspuls</label><input id="h-m" type="number" inputmode="numeric" min="120" max="230" value="${S.set.hrMax ?? ''}"></div><div><label for="h-r">Hvilepuls</label><input id="h-r" type="number" inputmode="numeric" min="25" max="100" value="${S.set.hrRest ?? ''}"></div></div>`)}
      ${sec('Udseende og vaner', '', `<label id="fl">Farve</label><div class="sw" role="group" aria-labelledby="fl">${[['blaa', '#1d3fd0', 'Blå'], ['petrol', '#006a70', 'Petrol'], ['blomme', '#7a2467', 'Blomme'], ['grafit', '#2d3340', 'Grafit']].map(([k, h, n]) => `<button data-c="${k}" style="background:${h}" aria-label="${n}" aria-pressed="${S.set.hero === k}"></button>`).join('')}</div><label for="va">Daglige vaner<small>Én pr. linje, højst seks</small></label><textarea id="va" rows="4">${esc(S.set.habits.join('\n'))}</textarea>`)}</div>
      ${S.preview ? '' : sec('Backup', 'Gemmer mål, program, vaner og indstillinger i en fil. Garmin-nøglen er ikke med, og træningerne hentes igen fra Garmin.', '<div class="btns"><button class="b" id="bk">Hent backup</button><button class="b" id="rs">Gendan fra fil</button></div><input type="file" id="rf" accept=".json,application/json" aria-label="Vælg backupfil" hidden><p class="err" id="rerr" hidden></p>')}
      ${S.preview ? '' : sec('Slet data', 'Fjerner nøgle, pas, helbredsdata og indstillinger fra denne browser. Garmin røres ikke.', '<div class="btns"><button class="b" id="slet">Slet alt her</button></div>')}`);
    const put = async (o) => { S.set = { ...S.set, ...o }; await lager.set('settings', S.set); compute(); };
    const bind = (id, fn) => { $(id).onchange = (e) => fn(e.target.value.trim()); };
    for (const [id, k] of [['#g-n', 'name'], ['#g-d', 'date'], ['#g-t', 'type'], ['#g-m', 'target'], ['#g-b', 'best']]) bind(id, (v) => put({ goal: { ...S.set.goal, [k]: v } }).then(() => toast('Gemt')));
    $('#gf').onsubmit = (e) => e.preventDefault();
    const hr = (lo, hi) => (v) => (+v >= lo && +v <= hi ? +v : null);
    bind('#h-m', (v) => put({ hrMax: hr(120, 230)(v) }).then(() => toast('Gemt'))); bind('#h-r', (v) => put({ hrRest: hr(25, 100)(v) }).then(() => toast('Gemt')));
    bind('#va', (v) => put({ habits: [...new Set(v.split('\n').map((x) => x.trim()).filter(Boolean))].slice(0, 6) }).then(() => toast('Gemt')));
    document.querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => put({ hero: b.dataset.c }).then(() => { look(); document.querySelectorAll('[data-c]').forEach((x) => x.setAttribute('aria-pressed', x === b)); }); });
    if ($('#kf')) $('#kf').onsubmit = (e) => { e.preventDefault(); connect({ apiKey: $('#k').value.trim(), proxyUrl: $('#px').value.trim() || null }); };
    if ($('#tq')) $('#tq').onclick = () => connect(S.triquest);
    if ($('#pf')) $('#pf').onsubmit = (e) => { e.preventDefault(); connect({ apiKey: S.conn.apiKey, proxyUrl: $('#px2').value.trim() || null }); };
    if ($('#hent')) $('#hent').onclick = () => sync();
    if ($('#helt')) $('#helt').onclick = () => sync({ all: true });
    if ($('#afbryd')) $('#afbryd').onclick = async () => { S.conn = null; await lager.set('conn', null); S.syncErr = null; S.healthErr = []; render(true); toast('Afbrudt. Dine hentede data er her stadig.'); };
    if ($('#bk')) {
      $('#bk').onclick = () => download(`formkurve-backup-${M.today}.json`, pl.makeBackup(S.set, S.ticks, M.today), 'application/json');
      $('#rs').onclick = () => $('#rf').click();
      $('#rf').onchange = async (e) => {
        const f = e.target.files[0]; if (!f) return;
        try { const o = pl.readBackup(await f.text()); S.set = { ...START, ...o.settings }; S.ticks = o.ticks; await lager.set('settings', S.set); await lager.set('ticks', S.ticks); look(); compute(); render(); toast('Backup gendannet'); } catch (x) { $('#rerr').textContent = x.message; $('#rerr').hidden = false; }
        e.target.value = '';
      };
    }
    if ($('#slet')) $('#slet').onclick = async (e) => { if (!e.target.dataset.ok) { e.target.dataset.ok = 1; e.target.textContent = 'Tryk igen for at slette alt'; return; } await lager.clear(); location.hash = ''; location.reload(); };
  },
};

/* ---------- træningsprogram ---------- */
const DG = DAG.map((d) => d[0].toUpperCase() + d.slice(1)), ST = { done: 'Gennemført', part: 'Kortere end planlagt', miss: 'Ikke registreret', skip: 'Sprunget over', plan: '' };
const planStacks = (all) => SP.map((k) => ({ name: an.GRENE[k], color: C[k], vals: all.map((w) => w.ses.reduce((a, x) => a + (x.sport === k && !x.skip ? x.min : 0), 0) / 60) })).filter((x) => x.vals.some((v) => v));
const talFelter = (t) => `<div class="f2"><div><label for="t-ftp">FTP i watt</label><input id="t-ftp" type="number" inputmode="numeric" min="80" max="500" value="${t?.ftp ?? ''}"></div><div><label for="t-hr">Højeste puls, rolige løb</label><input id="t-hr" type="number" inputmode="numeric" min="100" max="190" value="${t?.hr ?? ''}"></div></div>`;
const hentTal = () => pl.laesTal({ ftp: $('#t-ftp').value ? +$('#t-ftp').value : null, hr: $('#t-hr').value ? +$('#t-hr').value : null });
const fastTilbud = (plan) => (pl.kanFast(plan, S.set.goal, M.today) ? `<div class="note"><p><b>Dit program til Ironman Nice er klar.</b> 36 uger fra 4. januar med hvert pas beskrevet.${plan ? ' Det erstatter resten af dit nuværende program.' : ''} Skriv dine tal, så står der watt og puls i passene.</p>${talFelter(plan?.tal)}<div class="btns"><button class="b p" type="button" id="nice">Brug programmet</button></div></div>` : '');
function bindFast(plan) {
  if ($('#nice')) $('#nice').onclick = () => { S.week = null; S.open = null; savePlan(pl.brugFast(plan, S.set.goal, hentTal()), 'Programmet til Nice er lagt ind').then(() => scrollTo(0, 0)); };
  else if ($('#t-ftp')) for (const id of ['#t-ftp', '#t-hr']) $(id).onchange = () => savePlan({ ...S.set.plan, tal: hentTal() }, 'Passene er opdateret');
}
async function savePlan(plan, msg) { S.set = { ...S.set, plan }; S.editPlan = false; await lager.set('settings', S.set); render(true); toast(msg); }
const pulsText = (x) => (x.fast || x.sport !== 'run' || x.slot === 'runQ' || x.slot.startsWith('race') ? '' : `Zone 2 er puls ${M.p.floors[1]}–${M.p.floors[2] - 1}.`);
function session(x) {
  const w = x.id.slice(0, 10), isRace = x.sport === 'race', act = !x.block && !isRace;
  return `<details class="ses ${x.status}" data-id="${esc(x.id)}" ${S.open === x.id ? 'open' : ''}><summary><span class="ic" style="--c:${isRace ? 'var(--hero)' : C[x.sport]}">${isRace ? I.maal : I[x.sport]}</span><span><h3>${esc(x.title)}</h3><span class="sm">${DG[weekday(x.block?.d ?? x.d)]} ${kort(x.block?.d ?? x.d)}${x.time && !x.block ? ` kl. ${x.time.replace(':', '.')}` : ''}${ST[x.status] ? ` · <span class="stt">${ST[x.status]}</span>` : ''}</span></span><span class="r"><b>${x.min ? timer(x.block ? x.block.min : x.min) : ''}</b>${x.block ? `<span class="sm">af ${timer(x.min)}</span>` : ''}</span></summary>
    <div class="sb"><p>${esc(x.text)} ${pulsText(x)}</p>${x.block ? x.block.acts.map(row).join('') : ''}
    ${act ? `<label for="mv-${x.id}">Flyt til</label><select id="mv-${x.id}" data-mv>${DG.map((d, k) => `<option value="${addDays(w, k)}" ${addDays(w, k) === x.d ? 'selected' : ''}>${d} ${kort(addDays(w, k))}</option>`).join('')}</select>
    <div class="btns"><button class="b" data-sk>${x.skip ? 'Tag med igen' : 'Spring over'}</button>${x.skip ? '' : `<button class="b" data-ez>${x.easy ? 'Tilbage til planen' : 'Gør rolig'}</button>`}</div>` : ''}
    ${x.d >= M.today && !x.skip && !x.block ? `<p style="margin-top:12px"><a href="${esc(pl.googleUrl(x))}" target="_blank" rel="noopener">Føj til Google Kalender</a></p>` : ''}</div></details>`;
}
function bindSessions() {
  document.querySelectorAll('.ses').forEach((el) => {
    const id = el.dataset.id, cur = S.set.plan.edits?.[id] ?? {}, on = (q, ev, fn) => { const n = el.querySelector(q); if (n) n[ev] = fn; };
    const edit = (o, msg) => { const n = Object.fromEntries(Object.entries({ ...cur, ...o }).filter(([, v]) => v)), e = { ...S.set.plan.edits, [id]: n }; if (!Object.keys(n).length) delete e[id]; S.open = id; savePlan({ ...S.set.plan, edits: e }, msg); };
    el.ontoggle = () => { if (el.open) S.open = id; else if (S.open === id) S.open = null; };
    on('[data-mv]', 'onchange', (e) => { S.day = e.target.value; S.month = S.day.slice(0, 7); edit({ d: e.target.value }, 'Passet er flyttet'); });
    on('[data-sk]', 'onclick', () => edit({ skip: !cur.skip }, cur.skip ? 'Passet er med igen' : 'Passet er sprunget over'));
    on('[data-ez]', 'onclick', () => edit({ easy: !cur.easy }, cur.easy ? 'Passet er som planlagt' : 'Passet er gjort roligt'));
  });
}
/* Månedskalender: udførte pas ligger på den dag, de blev lavet, kommende på den planlagte dag. */
function calDays(m) {
  const from = monday(`${m}-01`), y = +m.slice(0, 4), mo = +m.slice(5), end = `${m}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, '0')}`, out = {};
  const at = (d) => (out[d] ??= { d, ses: [], extra: [] });
  for (let w = from; w <= end; w = addDays(w, 7)) {
    for (let i = 0; i < 7; i++) at(addDays(w, i));
    const W = S.set.plan && pl.week(S.set.plan, w), X = W && pl.match(W, M.A, M.today);
    if (X) { X.ses.forEach((x) => at(x.block?.d ?? x.d).ses.push(x)); X.extra.forEach((a) => at(a.d).extra.push(a)); } else M.A.filter((a) => a.d >= w && a.d <= addDays(w, 6)).forEach((a) => at(a.d).extra.push(a));
  }
  return Object.values(out);
}
const calInit = () => { S.month ??= M.today.slice(0, 7); if (S.day === undefined) S.day = M.today; };
const calName = () => `${MDR[+S.month.slice(5) - 1][0].toUpperCase()}${MDR[+S.month.slice(5) - 1].slice(1)} ${S.month.slice(0, 4)}`;
const calNameInit = () => { calInit(); return calName(); };
function calHero() {
  calInit();
  const D = calDays(S.month).filter((x) => x.d.startsWith(S.month)), T = an.totals(M.A.filter((a) => a.d.startsWith(S.month))), left = D.flatMap((x) => x.ses).filter((x) => x.status === 'plan' && x.sport !== 'race');
  hero(calName(), '', (T.n ? fig(tal(T.min / 60, 1), 't', 'trænet') + fig(T.n, '', 'pas lavet') : '') + (left.length ? fig(tal(left.reduce((a, x) => a + x.min, 0) / 60, 1), 't', 'planlagt endnu') + fig(left.length, '', 'pas foran dig') : ''));
}
function calendar() {
  calInit();
  const D = calDays(S.month), first = M.A.length ? M.A.at(-1).d.slice(0, 7) : M.today.slice(0, 7), plan = S.set.plan, end = plan ? plan.segs.at(-1).date.slice(0, 7) : M.today.slice(0, 7), lo = plan && plan.segs[0].from.slice(0, 7) < first ? plan.segs[0].from.slice(0, 7) : first, hi = end > M.today.slice(0, 7) ? end : M.today.slice(0, 7);
  const mark = (c, k) => `<i class="${k}" style="--c:${c}"></i>`;
  const cell = (x) => {
    if (!x.d.startsWith(S.month)) return '<span></span>';
    const ses = x.ses.filter((q) => q.status !== 'skip'), did = [...new Set([...ses.filter((q) => q.block).map((q) => q.sport), ...x.extra.map((a) => a.sport)])], todo = ses.filter((q) => !q.block);
    const txt = [...did.map((q) => `${an.GRENE[q]} trænet`), ...todo.map((q) => (q.status === 'miss' ? `${q.title} ikke registreret` : q.sport === 'race' ? q.title : `${q.title} planlagt`))];
    return `<button data-d="${x.d}" class="${x.d === M.today ? 'now' : ''}" aria-pressed="${x.d === S.day}" aria-label="${esc([lang(x.d), ...txt].join(', '))}"><b>${+x.d.slice(8)}</b><span class="mk">${did.map((q) => mark(C[q], 'on')).join('')}${todo.map((q) => (q.sport === 'race' ? mark('var(--accent)', 'race') : mark(C[q.sport], q.status === 'miss' ? 'miss' : 'todo'))).join('')}</span></button>`;
  };
  const day = S.day?.startsWith(S.month) ? D.find((x) => x.d === S.day) : null;
  return `<div class="wn"><button class="b" id="mp" aria-label="Forrige måned" ${S.month > lo ? '' : 'disabled'}>‹</button><button class="b" id="mt" ${S.month === M.today.slice(0, 7) && S.day === M.today ? 'disabled' : ''}>I dag</button><button class="b" id="mx" aria-label="Næste måned" ${S.month < hi ? '' : 'disabled'}>›</button></div>
    <div class="cal">${DG.map((d) => `<span class="wd">${d.slice(0, 3)}</span>`).join('')}${D.map(cell).join('')}</div>
    <div class="legend ck">${['swim', 'bike', 'run', 'other'].filter((k) => k !== 'other' || D.some((x) => x.ses.some((q) => q.sport === k) || x.extra.some((a) => a.sport === k))).map((k) => `<span><i style="--c:${C[k]}"></i>${an.GRENE[k]}</span>`).join('')}</div>
    <div class="legend ck mk"><span><i class="on" style="--c:var(--ink2)"></i>Trænet</span><span><i class="todo" style="--c:var(--ink2)"></i>Planlagt</span><span><i class="miss" style="--c:var(--ink2)"></i>Ikke registreret</span></div>
    <section id="dag">${day ? `<h2>${lang(day.d)[0].toUpperCase()}${lang(day.d).slice(1)}</h2>${day.ses.map((x) => session(x)).join('')}${day.extra.map(row).join('')}${day.ses.length + day.extra.length ? '' : `<p>${day.d < M.today ? 'Ingen træning registreret.' : 'Ingen planlagte pas.'}</p>`}` : '<p>Tryk på en dag for at se passene.</p>'}</section>`;
}
function bindCal() {
  const mv = (k) => { const d = new Date(Date.UTC(+S.month.slice(0, 4), +S.month.slice(5) - 1 + k, 1)).toISOString().slice(0, 7); S.month = d; S.day = d === M.today.slice(0, 7) ? M.today : null; S.open = null; render(true); };
  $('#mp').onclick = () => mv(-1); $('#mx').onclick = () => mv(1);
  $('#mt').onclick = () => { S.month = M.today.slice(0, 7); S.day = M.today; S.open = null; render(true); };
  document.querySelectorAll('[data-d]').forEach((b) => { b.onclick = () => { S.day = b.dataset.d; S.open = null; render(true); document.querySelector(`[data-d="${S.day}"]`)?.focus({ preventScroll: true }); }; });
}
function todayPlan() {
  const p = S.set.plan, t = M.today, get = (d) => { const w = pl.week(p, monday(d)); return w ? pl.match(w, M.A, t).ses.filter((x) => x.d === d && !x.skip) : []; };
  const now = get(t), next = get(addDays(t, 1)), low = M.rec.filter((r) => r.status === 'lav' && r.k !== 'stress'), hard = now.some((x) => x.status === 'plan' && !x.easy && (x.hard || x.min >= 90)), start = p.segs[0].from;
  return sec('Dagens træning', t < start ? `Programmet begynder ${lang(start)}.` : t > p.segs.at(-1).date ? 'Programmet er slut. Vælg et nyt mål, når du er klar.' : now.length ? '' : 'Ingen planlagte pas i dag.', `${low.length && hard ? `<div class="note" style="margin:0 0 8px"><p><b>${low.map((r) => r.name).join(' og ')} afviger fra dit normale.</b> Overvej at gøre dagens pas roligt. Du mærker selv bedst, om du er klar.</p></div>` : ''}${now.map((x) => session(x)).join('')}${next.length ? `<h3 style="margin-top:18px">I morgen</h3>${next.map((x) => session(x)).join('')}` : ''}<div class="btns"><button class="b" data-go="plan">Se programmet</button></div>`);
}
function planForm(plan) {
  const g = S.set.goal, old = plan?.segs?.at(-1), c = { ...pl.STANDARD, ...(old ?? {}) }, tri = !!an.DISTANCER[g.type]?.bike, full = M.W.slice(0, -1).slice(-4), avg = full.length ? full.reduce((a, w) => a + w.min, 0) / full.length : 0;
  hero(plan ? 'Ret programmet' : 'Dit træningsprogram', `Frem mod ${esc(g.name)} ${kort(g.date)} ${g.date.slice(0, 4)}.`);
  const sel = (id, v, t) => `<div><label for="${id}">${t}</label><select id="${id}">${DG.map((d, k) => `<option value="${k}" ${k === v ? 'selected' : ''}>${d}</option>`).join('')}</select></div>`;
  const tm = (k, t) => `<div><label for="t-${k}">${t}</label><input id="t-${k}" type="time" value="${esc(c.times[k])}"></div>`;
  main(`${plan ? '' : fastTilbud(plan)}<form id="plf"><div class="two">${sec('Mængde', plan ? 'Ændringen gælder fra næste mandag.' : `Du træner nu cirka ${tal(avg / 60, 1)} timer om ugen. Programmet bygger videre derfra og stiger højst 10 % pr. uge.`, `<label for="pk">Timer om ugen, når det topper<small>Flere timer giver længere cykel- og løbeture.</small></label><input id="pk" type="number" inputmode="decimal" min="3" max="25" step="0.5" value="${c.peak}" required>`)}
    ${sec('Dage', '', `<div class="f2">${tri ? sel('lb', c.longBike, 'Lang cykeltur') : ''}${sel('lr', c.longRun, 'Lang løbetur')}${sel('hd', c.hardDay, 'Intervalløb')}${sel('fri', c.rest, 'Hviledag')}</div>${tri ? `<fieldset><legend>Svømmedage</legend>${DG.map((d, k) => `<label class="day"><input type="checkbox" name="sw" value="${k}" ${c.swimDays.includes(k) ? 'checked' : ''}><span>${d.slice(0, 3)}</span></label>`).join('')}</fieldset>` : ''}`)}
    ${sec('Tidspunkter', 'Valgfrit. Bruges i kalenderen. Uden tid bliver passet en heldagsbegivenhed.', `<div class="f2">${tri ? tm('swim', 'Svømning') : ''}${tm('hard', 'Intervalløb')}${tri ? tm('bike', 'Cykling') : ''}${tm('run', 'Andre løb')}</div>`)}</div>
    <p class="err" id="perr" role="alert" hidden></p><div class="btns"><button class="b p" type="submit">${plan ? 'Gem ændringer' : 'Lav mit program'}</button>${plan ? '<button class="b" type="button" id="pc">Fortryd</button>' : ''}</div></form>${plan ? '' : `<section style="margin-top:26px"><h2>${calNameInit()}</h2>${calendar()}</section>`}`);
  if (!plan) { bindCal(); bindSessions(); bindFast(plan); }
  if ($('#pc')) $('#pc').onclick = () => { S.editPlan = false; render(); };
  $('#plf').onsubmit = (e) => {
    e.preventDefault();
    const v = (id, d) => ($(id) ? +$(id).value : d), t = (k) => $(`#t-${k}`)?.value ?? '';
    const cfg = { peak: v('#pk'), longBike: v('#lb', c.longBike), longRun: v('#lr'), hardDay: v('#hd'), rest: v('#fri'), swimDays: tri ? [...document.querySelectorAll('[name=sw]:checked')].map((x) => +x.value) : c.swimDays, times: { swim: t('swim'), hard: t('hard'), bike: t('bike'), run: t('run') } };
    const long = tri ? [cfg.longBike, cfg.longRun, cfg.hardDay] : [cfg.longRun, cfg.hardDay];
    const bad = new Set(long).size < long.length ? 'De lange ture og intervalløbet skal ligge på hver sin dag.' : [...long, ...(tri ? cfg.swimDays : [])].includes(cfg.rest) ? 'Hviledagen må ikke være en af træningsdagene.' : tri && !cfg.swimDays.length ? 'Vælg mindst én svømmedag.' : '';
    if (bad) { $('#perr').textContent = bad; $('#perr').hidden = false; return; }
    S.week = null; S.open = null; savePlan(pl.revise(plan, cfg, g, M.today, plan ? undefined : avg), plan ? 'Ændringerne er gemt' : 'Dit program er klar').then(() => scrollTo(0, 0));
  };
}
function download(name, text, type) { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([text], { type })); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000); }

/* ---------- grafer, der bruges flere steder ---------- */
function formChart(el, x) {
  line(el, { labels: x.map((d) => kort(d.d)), series: [{ name: 'Kondition', color: '#fff', vals: x.map((d) => d.ctl), area: true, wide: true }, { name: 'Træthed', color: '#ffc36b', vals: x.map((d) => d.atl) }], fmt: (v) => tal(v), zero: true, h: 200, label: 'Kondition og træthed over tid' });
  el.insertAdjacentHTML('afterbegin', legend([{ name: 'Kondition', color: '#fff' }, { name: 'Træthed', color: '#ffc36b' }]));
}
const weekChart = (el, W) => bars(el, { labels: W.map((w) => kort(w.w)), long: W.map((w) => `Uge fra ${kort(w.w)}`), stacks: stacks(W), fmt: t1, axis: (v) => `${tal(v)} t`, label: 'Timer pr. uge fordelt på grene', top: true });
const zoneRows = (min) => { const T = min.reduce((a, b) => a + b, 0) || 1; return min.map((m, i) => `<div class="zone"><span>Zone ${i + 1}</span><div class="track"><i style="--c:var(--accent);width:${(m / T) * 100}%"></i></div><span>${Math.round((m / T) * 100)} %</span></div>`).join('') + `<p class="sm" style="margin-top:8px">Zonerne starter ved ${M.p.floors.join(', ')} slag/min (${M.p.floorsFrom}).</p>`; };
const signals = () => `<div class="sig">${M.rec.map((r) => { const f = (v) => (r.fmt === 'timer' ? timer(v) : `${tal(v)}${r.unit ? ` ${r.unit}` : ''}`); return `<div><b>${r.name}</b><div class="num">${f(r.v)}</div><span class="sm ${r.status ? `st ${r.status}` : ''}">${r.base ? `normalt ${f(r.base)}` : 'for få målinger til at sammenligne'}</span></div>`; }).join('')}</div>`;

async function stream(a) {
  const el = $('#kurver'), key = `stream:${a.id}`, here = location.hash;
  if (a.sport === 'other') return;
  const say = (t) => { el.innerHTML = sec('Kurver fra passet', t); };
  let s = S.streams[a.id] ?? await lager.get(key);
  if (location.hash !== here) return;
  if (s === undefined) {
    if (!S.conn?.apiKey) return say('Puls, tempo, kilometertider og rute sekund for sekund hentes fra Garmin, når programmet er forbundet.');
    say('Henter kurver fra Garmin …');
    try {
      const f = await client.file(a.garminId), { readFit } = await import('./fit.js');
      s = f ? await readFit(f, a.start) : null;
      await lager.set(key, s);
    } catch (e) { if (location.hash === here) say(`Kurverne kunne ikke hentes. ${esc(e.message)}`); return; }
    if (location.hash !== here) return;
  }
  if (!s) return say('Passet har ingen dataserie i Garmin.');
  S.streams[a.id] = s;
  const X = an.analyzeStream(s, a, M.p), step = Math.max(1, Math.ceil(s.t.length / 400)), ix = s.t.map((_, i) => i).filter((i) => i % step === 0);
  const smooth = (l, w = 6) => l.map((_, i) => { const v = l.slice(Math.max(0, i - w), i + w + 1).filter((q) => q != null); return v.length ? v.reduce((p, q) => p + q, 0) / v.length : null; });
  const lab = ix.map((i) => tid(s.t[i])), tempo = s.spd && a.sport !== 'bike' ? smooth(s.spd).map((v) => (v > (a.sport === 'swim' ? 0.3 : 1.2) ? (a.sport === 'swim' ? 100 : 1000) / v : null)) : null;
  el.innerHTML = `<div class="two">${s.hr ? sec('Puls', X.drift != null ? `Pulsdrift ${tal(X.drift, 1)} %. ${X.drift < 5 ? 'Under 5 % betyder, at du holdt niveauet hele vejen.' : 'Over 5 % betyder, at pulsen steg i forhold til farten undervejs.'}` : '', '<div id="s1"></div>') : ''}${tempo ? sec('Tempo', a.sport === 'swim' ? 'Tid pr. 100 meter.' : 'Tid pr. kilometer. Højere på grafen er hurtigere.', '<div id="s2"></div>') : s.spd ? sec('Fart', '', '<div id="s2b"></div>') : ''}
    ${s.pwr ? sec('Watt', '', '<div id="s5"></div>') : ''}${X.zones ? sec('Tid i pulszoner', '', zoneRows(X.zones.map((v) => v / 60))) : ''}${X.splits.length ? sec('Kilometer for kilometer', '', `<div class="scroll" tabindex="0"><table><tr><th>Km</th><th>Tid</th><th>Puls</th></tr>${X.splits.map((k) => `<tr><td>${k.km}</td><td>${tid(k.sec)}</td><td>${k.hr ?? '–'}</td></tr>`).join('')}</table></div>`) : ''}${s.alt ? sec('Højde', '', '<div id="s3"></div>') : ''}
    ${X.route ? sec('Rute', 'Kun formen, uden kort og stednavne.', `<svg viewBox="-.03 -.03 ${X.route.w + 0.06} ${X.route.h + 0.06}" style="width:100%;max-height:320px" role="img" aria-label="Rutens form"><path d="M${X.route.pts.map((q) => q.map((v) => v.toFixed(4)).join(' ')).join('L')}" fill="none" stroke="${C[a.sport]}" stroke-width="3" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/></svg>`) : ''}</div>`;
  const g = (id, vals, name, color, o = {}) => $(id) && line($(id), { labels: lab, series: [{ name, color, vals: ix.map((i) => vals[i]) }], fmt: (v) => tal(v), label: name, ...o });
  g('#s1', s.hr ?? [], 'Puls', 'var(--accent)'); if (tempo) g('#s2', tempo, 'Tempo', C[a.sport], { fmt: tid, invert: true });
  if ($('#s2b')) g('#s2b', smooth(s.spd).map((v) => v && v * 3.6), 'Fart', C.bike, { fmt: (v) => `${tal(v, 1)} km/t`, axis: (v) => tal(v) });
  if (s.pwr) g('#s5', smooth(s.pwr), 'Watt', 'var(--accent)'); if (s.alt) g('#s3', s.alt, 'Højde', 'var(--accent)', { fmt: (v) => `${tal(v)} m`, axis: (v) => tal(v) });
}

/* ---------- Garmin ---------- */
async function connect({ apiKey, proxyUrl }) {
  const err = (t) => { const e = $('#kerr'); if (e) { e.textContent = t; e.hidden = false; } };
  if (!apiKey) return err('Indsæt din API-nøgle fra Garmin Connect.');
  if (proxyUrl && !/^https:\/\/[^/]+\.[^/]+\/?$/.test(proxyUrl)) return err('Proxy-adressen skal ligne https://navn.dit-navn.workers.dev');
  const old = S.conn;
  toast('Forbinder …');
  await lager.set('conn', { apiKey, proxyUrl });
  try { await client.login(); } catch (e) {
    S.conn = old; await lager.set('conn', old); // en fejl må ikke ødelægge en forbindelse, der virkede
    return err(!proxyUrl && e.code === 'netværk' ? 'Garmin tillader ikke kald direkte fra en hjemmeside. Udfyld proxy-adressen, den er den samme som i TriQuest.' : e.message);
  }
  S.healthErr = [];
  S.conn = { ...(await lager.get('conn')), connectedAt: Date.now() }; await lager.set('conn', S.conn);
  render(true); await sync();
}

async function sync({ all = false, quiet = false } = {}) {
  if (S.busy || !S.conn?.apiKey) return;
  S.busy = true; S.syncErr = null; if (!quiet) toast('Henter fra Garmin …'); $('#sync')?.classList.add('spin');
  try {
    const today = iso(Date.now()), newest = S.raw.length ? iso(Math.max(...S.raw.map((a) => a.start))) : null;
    const from = all || !newest ? addDays(today, -GARMIN.firstDays) : addDays(newest, -GARMIN.overlapDays);
    const got = await client.activities(from, addDays(today, 1)), before = new Set(S.raw.map((a) => a.id));
    const ids = new Set(got.map((a) => a.id));
    S.raw = [...S.raw.filter((a) => iso(a.start) < from && !ids.has(a.id)), ...got]; // perioden erstattes, så rettelser og sletninger i Garmin følger med
    await lager.set('activities', S.raw);
    const hd = Object.keys(S.health).sort().at(-1), hf = all || !hd ? addDays(today, -GARMIN.healthDays) : addDays(hd < today ? hd : today, -GARMIN.healthOverlap);
    const h = await client.health(hf, today); S.healthErr = h.errors;
    S.health = mergeHealth(S.health, h.got); await lager.set('health', S.health);
    if (h.got.zones) { S.zones = readZones(h.got.zones); await lager.set('zones', S.zones); }
    S.conn = { ...(await lager.get('conn')), lastSync: Date.now() }; await lager.set('conn', S.conn);
    const nye = got.filter((a) => !before.has(a.id)).length;
    if (!quiet || nye) toast(nye ? `${nye} ${nye === 1 ? 'nyt pas' : 'nye pas'} hentet` : 'Alt er opdateret');
  } catch (e) { S.syncErr = e.message; if (!quiet) toast(e.message); }
  S.busy = false; compute();
  if (!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) render(true); else $('#sync')?.classList.remove('spin');
}

/* ---------- ramme ---------- */
let tt; function toast(t) { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => { e.hidden = true; }, 3200); }
const look = () => { document.documentElement.dataset.hero = S.set.hero; };
function render(keep) {
  const h = decodeURIComponent(location.hash.slice(1)), one = h.match(/^pas-(.+)$/), page = one ? 'pas' : V[h] && h !== 'et' ? h : 'idag', y = scrollY;
  clearCharts();
  $('#nav').innerHTML = PAGES.map(([k, n]) => `<a href="#${k}" ${k === page ? 'aria-current="page"' : ''}>${I[k]}${n}</a>`).join('');
  if (!S.raw.length && page !== 'opsaetning' && page !== 'helbred') {
    hero('Se din form på én side', 'Formkurve henter dine træninger, din søvn og din puls fra Garmin og regner form, fremgang og balance ud.');
    main(sec('Kom i gang', S.busy ? 'Henter dine træninger …' : S.triquest ? 'TriQuest er allerede forbundet i denne browser, så det tager ét tryk.' : 'Forbind på samme måde som i TriQuest.', S.busy ? '' : '<div class="btns"><button class="b p" data-go="opsaetning">Forbind til Garmin</button></div>'));
  } else one ? V.et(one[1]) : V[page]();
  document.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { location.hash = b.dataset.go; }; });
  scrollTo(0, keep ? y : 0);
}
addEventListener('hashchange', () => { S.editPlan = false; S.open = null; render(); });
addEventListener('scroll', hideTip, { passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) auto(); });
const auto = () => { if (S.conn?.connectedAt && Date.now() - (S.conn.lastSync ?? 0) > GARMIN.autoSyncMinutes * 60000) sync({ quiet: true }); else if (!document.hidden && S.raw.length && !S.preview && M.today !== iso(Date.now())) { compute(); render(true); } };

const [raw, health, zones, conn, set, ticks] = await Promise.all(['activities', 'health', 'zones', 'conn', 'settings', 'ticks'].map((k) => lager.get(k)));
Object.assign(S, { raw: raw ?? [], health: health ?? {}, zones: zones ?? null, conn: conn ?? null, set: { ...START, ...(set ?? {}) }, ticks: ticks ?? {} });
if (!S.raw.length && !S.conn) {
  S.triquest = await fraTriQuest();
  try { const r = await fetch('data/snapshot.json'); if (r.ok) { S.preview = await r.json(); S.raw = S.preview.activities.map(toActivity); } } catch { /* ingen forhåndsvisning */ }
}
look(); compute(); render(); auto();
if ('serviceWorker' in navigator && !S.preview && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
