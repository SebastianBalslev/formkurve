// Fast program til Ironman Nice 2027, uge for uge. Ren JavaScript uden DOM.
// {88-93} er procent af FTP og bliver til watt, {puls} er loftet for rolige løb. Tallene selv gemmes kun i browseren.
import { addDays } from './dato.js';

export const NICE = { key: 'nice2027', navn: 'Ironman Nice 2027', from: '2027-01-04', date: '2027-09-12', type: 'fuld', peak: 15 };

const FASER = [[8, 'Grundform'], [16, 'Udholdenhed'], [23, 'Opbygning'], [33, 'Ironman-specifik'], [36, 'Nedtrapning']];
const LET = [4, 8, 12, 16, 20, 24, 28, 31];
const r5 = (v) => Math.round(v / 5) * 5;
const komma = (v) => String(v).replace('.', ',');

const TEST = ['FTP-test', 'Varm op i 15 min med 3 korte ryk. Kør så 20 min så hårdt, du kan holde jævnt. Gang snitwatten med 0,95, og skriv resultatet under Dine tal på Plan-siden.', true];
const ROLIG = ['Cykling: roligt', 'Let gear i {56-70}. Læg 5 × 1 min med høj kadence ind.', false];
const iv = (navn, hvad) => [`Cykling: ${navn}`, `Varm op i 15 min. ${hvad}. Kør roligt ned. Hjemmetræner er fin.`, true];
const STRIDES = ['Løb: roligt med stigninger', 'Roligt hele vejen. Slut med 6 × 20 sek. hurtigt løb og god pause imellem.', false];
const lob = (hvad) => ['Løb: intervaller', `Varm op i 15 min. ${hvad}. Jog roligt ned. Har holdet sit eget program, så følg det, og brug farten her som loft.`, true];

// uge: [lang cykel (min), løb efter cykel (min), langt løb (km), svøm mandag, svøm onsdag (km), styrke (min), onsdag (min, minus = cykel), tirsdag (min, pas), torsdag (min, pas), note til lørdag]
const U = {
  1: [90, 0, 10, 1.5, 1, 20, 0, 60, iv('sweet spot', '3 × 8 min i {88} med 4 min roligt imellem'), 60, lob('6 × 3 min i 4:20/km med 2 min jog imellem')],
  2: [105, 0, 11, 1.5, 1.5, 30, 0, 60, iv('sweet spot', '3 × 10 min i {88} med 4 min roligt imellem'), 60, lob('5 × 4 min i 4:20/km med 2 min jog imellem')],
  3: [120, 0, 12, 1.5, 1.5, 30, 25, 60, iv('sweet spot', '4 × 8 min i {91} med 4 min roligt imellem'), 60, lob('4 × 6 min i 4:40/km med 2 min jog imellem')],
  5: [135, 0, 13, 1.5, 1.5, 30, 25, 60, TEST, 60, lob('6 × 800 m i 4:15/km med 2 min jog imellem')],
  6: [150, 15, 14, 2, 1.5, 30, 25, 60, iv('sweet spot', '2 × 20 min i {88-93} med 5 min roligt imellem'), 60, lob('3 × 10 min i 4:40/km med 3 min jog imellem')],
  7: [165, 15, 15, 2, 1.5, 30, 30, 70, iv('sweet spot', '3 × 15 min i {88-93} med 5 min roligt imellem'), 60, lob('5 × 1 km i 4:15/km med 2 min jog imellem')],
  8: [105, 0, 10, 1.5, 1.5, 20, 0, 60, iv('korte, hårde stræk', '4 × 5 min i {105} med 4 min roligt imellem'), 45, lob('3 × 5 min i 4:40/km med 2 min jog imellem')],
  9: [180, 15, 15, 2, 2, 30, 30, 75, iv('sweet spot', '3 × 15 min i {88-93} med 5 min roligt imellem'), 60, lob('5 × 1 km i 4:15/km med 2 min jog imellem')],
  10: [195, 15, 16, 2, 2, 30, 30, 75, iv('lav kadence', '5 × 8 min i {85-90} med 50–60 omdrejninger og 4 min roligt imellem'), 60, lob('3 × 10 min i 4:40/km med 3 min jog imellem')],
  11: [210, 15, 17, 2, 2, 30, 30, 75, iv('sweet spot', '2 × 20 min i {90-93} med 5 min roligt imellem'), 60, lob('6 × 800 m i 4:15/km med 2 min jog imellem'), 'Øv 60 g kulhydrat i timen.'],
  12: [120, 0, 11, 2, 1.5, 20, 0, 60, TEST, 45, STRIDES],
  13: [210, 15, 17, 2.5, 2, 20, -30, 75, iv('tærskel', '3 × 10 min i {95-100} med 5 min roligt imellem'), 60, lob('4 × 8 min i 4:40/km med 2 min jog imellem')],
  14: [240, 15, 18, 2.5, 2, 20, -30, 75, iv('tærskel', '4 × 8 min i {98-102} med 4 min roligt imellem'), 60, lob('5 × 1 km i 4:15/km med 2 min jog imellem'), 'Kør udendørs, hvis vejret tillader det.'],
  15: [255, 20, 20, 2.5, 2, 20, -30, 80, iv('sweet spot', '2 × 20 min i {92-95} med 5 min roligt imellem'), 60, lob('2 × 15 min i 4:40/km med 3 min jog imellem')],
  16: [150, 0, 12, 2, 1.5, 20, 0, 60, ROLIG, 45, STRIDES],
  17: [270, 20, 18, 2.5, 2.5, 20, -45, 80, iv('lav kadence', '5 × 6 min i {90-95} med 50–60 omdrejninger og 4 min roligt imellem'), 60, lob('6 × 3 min op ad bakke i hårdt, jævnt tempo. Jog ned som pause'), 'Find bakker, for eksempel ved Vejle.'],
  18: [285, 20, 19, 2.5, 2.5, 20, -45, 90, iv('tærskel', '3 × 15 min i {93-97} med 5 min roligt imellem'), 60, lob('3 × 10 min i 4:40/km med 3 min jog imellem'), 'Øv 75 g kulhydrat i timen.'],
  19: [300, 20, 20, 2.5, 2.5, 20, -45, 90, iv('tærskel', '4 × 12 min i {95-100} med 5 min roligt imellem'), 60, lob('5 × 5 min i 4:35/km med 2 min jog imellem'), 'Hold højst 20 min pause i alt.'],
  20: [150, 0, 12, 2, 2, 20, -30, 60, TEST, 45, STRIDES],
  21: [270, 40, 18, 3, 2.5, 20, -45, 90, iv('halvdistance-watt', '3 × 20 min i {80-85} med 5 min roligt imellem'), 60, lob('3 × 12 min i 5:10/km med 2 min jog imellem'), 'Kør 2 timer i {75-82} midt på turen. Løbet bagefter er i 5:20–5:30/km.'],
  22: [180, 20, 14, 2.5, 2, 0, -45, 60, iv('korte stræk', '4 × 5 min i {95-100} med 5 min roligt imellem'), 45, lob('3 × 6 min i 5:10/km med 2 min jog imellem')],
  24: [90, 0, 8, 2, 1.5, 0, 0, 45, ROLIG, 40, ['Rolig løbetur', 'Helt roligt. Spring over, hvis benene stadig er tunge.', false]],
  25: [270, 20, 18, 3, 2.5, 20, -60, 90, iv('tærskel', '3 × 15 min i {90-95} med 5 min roligt imellem'), 60, lob('4 × 8 min i 4:40/km med 2 min jog imellem')],
  26: [315, 30, 20, 3, 3, 20, -60, 90, iv('tærskel', '5 × 8 min i {98-103} med 4 min roligt imellem'), 60, lob('5 × 1 km i 4:20/km med 2 min jog imellem'), 'Øv 80–90 g kulhydrat i timen.'],
  27: [345, 30, 22, 3, 3, 20, -60, 90, iv('lange stræk', '3 × 20 min i {85-90} med 5 min roligt imellem'), 60, lob('2 × 20 min i 5:00/km med 3 min jog imellem'), 'Kør 3 × 1 time i Ironman-watt, {65-72}.'],
  28: [150, 0, 13, 2.5, 2, 20, -45, 60, TEST, 45, STRIDES],
  29: [330, 30, 23, 3, 3, 20, -60, 90, iv('lange stigninger', '4 × 12 min i {88-93} med 60–70 omdrejninger og 5 min roligt imellem'), 60, lob('4 × 10 min i 4:45/km med 2 min jog imellem'), 'Kør kuperet, hvis du kan.'],
  31: [150, 0, 14, 2.5, 2, 0, -30, 60, ROLIG, 45, STRIDES],
  32: [360, 30, 26, 3.8, 2.7, 0, -60, 90, iv('lange stræk', '3 × 20 min i {85-90} med 5 min roligt imellem'), 60, lob('3 × 12 min i 4:45/km med 3 min jog imellem'), 'Programmets længste tur. Kør 3 × 1 time i Ironman-watt, {65-72}.'],
  33: [300, 60, 16, 3, 3, 0, -45, 75, iv('tærskel', '3 × 10 min i {90-95} med 5 min roligt imellem'), 60, lob('2 × 15 min i 5:00/km med 3 min jog imellem'), 'Generalprøve: løbstøj, løbsmad og Ironman-watt, {65-72}. Løbet bagefter er i 6:15–6:45/km.'],
  34: [210, 20, 14, 2.5, 2.5, 0, -45, 75, iv('korte stræk', '4 × 8 min i {90-95} med 5 min roligt imellem'), 50, lob('3 × 8 min i 4:45/km med 2 min jog imellem')],
  35: [120, 15, 10, 2, 1.5, 0, -30, 60, iv('korte stræk', '3 × 6 min i {80-85} med 5 min roligt imellem'), 40, lob('3 × 5 min i 5:00/km med 2 min jog imellem')],
};

const KM = { 1: 'roligt med teknikøvelser', 2: '5 × 200 m i jævnt, friskt tempo med 20 sek. pause', 3: '8 × 100 m i friskt tempo med 15 sek. pause' };
const LANG = ['Lange, rolige gentagelser på 400 m med jævn rytme.', '3–5 × 300 m i jævnt tempo med 30 sek. pause.'];

// De særlige uger: [slot, dag (0 = mandag), gren, minutter, titel, tekst, hårdt, tid]
const SAER = {
  4: [['swim1', 0, 'swim', 35, 'Svømning 1,5 km: teknik', 'Roligt med 6 × 25 m hurtigt.', false, '19:00'], ['bikeQ', 1, 'bike', 45, ROLIG[0], 'Let gear i {56-70}. Du skal være frisk til DM.', false], ['swim2', 2, 'swim', 20, 'Svømning 1 km: let', 'Roligt med 4 × 25 m hurtigt.', false, '19:00'], ['runQ', 3, 'run', 30, 'Rolig løbetur', 'Helt roligt. Spring intervallerne over i denne uge.', false, '17:45'],
    ...[4, 5, 6].map((d, i) => [`dm${i + 1}`, d, 'race', 0, 'DM i isvømning', 'DM 29.–31. januar. Ingen anden træning i dag.', false])],
  23: [['swim1', 0, 'swim', 35, 'Svømning 1,5 km: let', 'Roligt med 4 × 50 m i løbstempo.', false, '19:00'], ['bikeQ', 1, 'bike', 45, 'Cykling: kort', 'Roligt med 3 × 3 min i {80-85}.', false], ['swim2', 2, 'swim', 25, 'Svømning 1 km: let', 'Roligt hele vejen.', false, '19:00'], ['runQ', 3, 'run', 30, 'Kort løbetur', 'Roligt med 4 × 20 sek. hurtigt.', false, '17:45'], ['bikeL', 5, 'bike', 20, 'Tjek cyklen', 'Kort tur, hvor du prøver gear, bremser og udstyr.', false],
    ['test', 6, 'race', 0, 'Test: halv distance', '1,9 km svømning, 90 km cykling og 21 km løb, til et stævne eller på egen hånd. Cykl i {75-82}, og øv mad og drikke som i Nice.', true]],
  30: [['swim1', 0, 'swim', 45, 'Svømning 2 km', 'Roligt, gerne i åbent vand.', false, '19:00'], ['runE', 1, 'run', 45, 'Rolig løbetur', 'Roligt hele vejen.', false], ['bike1', 2, 'bike', 240, 'Bjergtur 1', 'Kør stigningerne i {75-85}, og øv lange nedkørsler. Er du hjemme, så kør i stedet 90 min med 2 × 30 min stigning på hjemmetræneren.', true], ['runL', 3, 'run', 60, 'Rolig løbetur', 'Roligt hele vejen.', false], ['bike2', 4, 'bike', 270, 'Bjergtur 2', 'Kør stigningerne i {75-85}. Spis 80–90 g kulhydrat i timen. Er du hjemme, så flyt turen til lørdag, og kør i bakker.', true], ['bikeL', 6, 'bike', 300, 'Bjergtur 3', 'Ugens længste tur. Hold igen på de første stigninger, {70-80}.', true]],
  36: [['swim1', 0, 'swim', 35, 'Svømning 1,5 km: let', 'Roligt med 4 × 50 m i løbstempo.', false, '19:00'], ['bikeQ', 1, 'bike', 45, 'Cykling: kort', 'Roligt med 3 × 3 min i {65-72}.', false], ['runQ', 2, 'run', 25, 'Kort løbetur', 'Roligt med 4 × 20 sek. hurtigt.', false], ['swim2', 3, 'swim', 20, 'Let svømning', 'Gerne i havet, så du kender vandet.', false], ['bikeL', 5, 'bike', 20, 'Tjek cyklen', 'Kort tur, hvor du prøver gear og bremser. Aflever cyklen bagefter.', false],
    ['race', 6, 'race', 0, 'Ironman Nice', 'Cykl i {65-72} i snit og højst {85} på stigningerne. Løb de første 10 km i 6:30–6:45/km. God tur!', false]],
};

function almindelig(n) {
  const [bl, rb, km, s1, s2, styrke, ons, tmin, t, qmin, q, note] = U[n], let_ = LET.includes(n), L = [];
  const mad = bl > 90 ? ' Spis og drik fra start.' : '', vand = n >= 25 && n < 36 ? ' Mindst ét af ugens svømmepas er i åbent vand.' : '';
  if (styrke) L.push(['str', 0, 'other', styrke, 'Styrke', 'Squat, rumænsk dødløft, step-up, lægløft og planke. 3 × 6–10 gentagelser.', false]);
  L.push(['swim1', 0, 'swim', s1 * 22, `Svømning ${komma(s1)} km`, n === 32 ? '3,8 km i træk i åbent vand og våddragt. Svøm aldrig alene.' : n === 2 ? 'Test: 400 m og 200 m for fuld kraft med god pause imellem. Tærskelfarten pr. 100 m er 400-tiden minus 200-tiden, divideret med 2.' : `Indsvømning, så ${let_ || n === 1 || n === 5 ? KM[1] : n % 2 ? KM[3] : KM[2]}.${vand}`, false, '19:00']);
  L.push(['bikeQ', 1, 'bike', tmin, ...t]);
  if (ons > 0) L.push(['runE', 2, 'run', ons, 'Rolig løbetur', 'Roligt før svømning.{puls}', false]);
  if (ons < 0) L.push(['bikeE', 2, 'bike', -ons, 'Rolig cykeltur', 'Let gear i {56-70} før svømning.', false]);
  L.push(['swim2', 2, 'swim', s2 * 22, `Svømning ${komma(s2)} km`, s2 <= 1.5 ? 'Roligt med jævn rytme.' : `${LANG[n % 2]}${vand}`, false, '19:00']);
  L.push(['runQ', 3, 'run', qmin, ...q, '17:45']);
  L.push(['bikeL', 5, 'bike', bl, n === 33 ? 'Generalprøve på cyklen' : 'Lang cykeltur', `Roligt i {56-74}.${mad}${note ? ` ${note}` : ''}`, false]);
  if (rb) L.push(['runB', 5, 'run', rb, 'Løb direkte efter cyklen', 'Skift og løb med det samme. Hold igen de første 10 min.', false]);
  L.push(['runL', 6, 'run', km * 6.17, `Langt løb ${km} km`, `Roligt, cirka 5:50–6:30/km. Du skal kunne tale i hele sætninger.{puls}${km >= 20 ? ' Tag energi med.' : ''}`, false]);
  return L;
}

/** Sæt watt og puls ind. Uden egne tal står der procent af FTP. */
export const medTal = (text, tal = {}) => text
  .replace(/\{(\d+)(?:-(\d+))?\}/g, (_, a, b) => { const w = (v) => r5((v / 100) * tal.ftp); return tal.ftp ? (b && w(a) !== w(b) ? `${w(a)}–${w(b)} W` : `${w(b ?? a)} W`) : `${b ? `${a}–${b}` : a} % af FTP`; })
  .replace('{puls}', tal.hr ? ` Hold pulsen under ${tal.hr}.` : '');

/** Uge w i det faste program, left er uger til løbet. null uden for de 36 uger. */
export function fastUge(w, left, tal) {
  const n = 36 - left;
  if (n < 1 || n > 36) return null;
  const ses = (SAER[n] ?? almindelig(n)).map(([slot, d, sport, min, title, text, hard, time]) => ({ id: `${w}:${slot}`, slot, sport, d: addDays(w, d), min: r5(min), title, text: medTal(text, tal), hard: !!hard, time: time ?? '', fast: true }));
  const min = ses.reduce((a, s) => a + s.min, 0);
  return { V: { full: min, min, easy: LET.includes(n), left, phase: FASER.find(([til]) => n <= til)[1] }, ses };
}
