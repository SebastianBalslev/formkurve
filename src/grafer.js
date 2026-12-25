// SVG-grafer uden biblioteker: linjer og stablede søjler med aflæsning ved berøring og en taltabel under hver.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tip = () => document.getElementById('tip');
export function hideTip() { tip().hidden = true; }
function showTip(html, x, y) {
  const t = tip(); t.innerHTML = html; t.hidden = false;
  const w = t.offsetWidth, h = t.offsetHeight;
  t.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, x - w / 2))}px`; t.style.top = `${y - h - 14 < 8 ? y + 22 : y - h - 14}px`;
}
function ticks(lo, hi, k = 4) {
  const raw = (hi - lo) / k || 1, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw);
  const o = []; for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-6; v += step) o.push(+v.toFixed(6)); return o;
}
const seen = new Map();
const ro = new ResizeObserver((es) => es.forEach((e) => seen.get(e.target)?.()));
export function clearCharts() { ro.disconnect(); seen.clear(); hideTip(); }

function shell(el, label, table, draw) {
  el.classList.add('chart');
  el.innerHTML = `<svg role="img" aria-label="${esc(label)}"></svg>`;
  if (table) {
    const d = document.createElement('details'); d.className = 'data'; d.innerHTML = '<summary>Vis tal</summary>';
    d.addEventListener('toggle', () => { if (d.open && !d.querySelector('table')) { const [h, rows] = table(); d.insertAdjacentHTML('beforeend', `<div class="scroll" tabindex="0"><table><thead><tr>${h.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`); } });
    el.append(d);
  }
  const svg = el.querySelector('svg'); let last = 0;
  const go = () => { const w = svg.clientWidth; if (w && w !== last) { last = w; draw(svg, w); } };
  seen.set(svg, go); ro.observe(svg); go();
}
function scrub(svg, W, L, R, count, move) {
  const at = (e) => { const b = svg.getBoundingClientRect(), i = Math.round(((e.clientX - b.left - L) / (W - L - R)) * (count - 1)); move(Math.max(0, Math.min(count - 1, i)), e, b); };
  svg.onpointermove = at; svg.onpointerdown = at; svg.onpointerleave = () => { hideTip(); svg.querySelectorAll('.cur').forEach((c) => c.setAttribute('opacity', 0)); };
}
const xLabels = (labels, W, x, H, max) => {
  const k = Math.max(1, Math.ceil(labels.length / Math.max(2, Math.floor(W / (max ?? 78))))), n = labels.length; let s = '';
  for (let i = n - 1; i >= 0; i -= k) if (labels[i]) { const anchor = i === n - 1 && n > 7 ? 'end' : x(i) < 24 ? 'start' : 'middle'; s += `<text x="${x(i)}" y="${H - 4}" text-anchor="${anchor}">${esc(labels[i])}</text>`; }
  return s;
};

/** series: [{ name, color, vals, area?, dash?, dots? }], band: { lo: [], hi: [], name } */
export function line(el, { labels, long = labels, series, fmt = (v) => v, axis = fmt, h = 190, label, zero, invert, band, onlyDots }) {
  const all = series.flatMap((s) => s.vals).concat(band ? [...band.lo, ...band.hi] : []).filter((v) => v != null);
  if (!all.length) { el.innerHTML = '<p class="sm">Ingen målinger endnu.</p>'; return; }
  let lo = Math.min(...all), hi = Math.max(...all);
  if (zero) lo = Math.min(0, lo); const pad = (hi - lo) * 0.08 || 1; if (!zero || lo < 0) lo -= pad; hi += pad;
  const table = () => [['', ...series.map((s) => s.name)], labels.map((_, i) => [long[i], ...series.map((s) => (s.vals[i] == null ? '–' : fmt(s.vals[i])))]).reverse()];
  shell(el, label, table, (svg, W) => {
    const T = ticks(lo, hi), L = Math.max(...T.map((t) => String(axis(t)).length)) * 7.4 + 10, R = 8, H = h, B = 24, n = labels.length;
    const x = (i) => L + (n > 1 ? (i / (n - 1)) * (W - L - R) : (W - L - R) / 2), y = (v) => { const q = (v - lo) / (hi - lo); return 8 + (invert ? q : 1 - q) * (H - B - 8); };
    const path = (vals) => { let d = '', pen = false; vals.forEach((v, i) => { if (v == null) { if (n < 200) return; pen = false; return; } d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; pen = true; }); return d; };
    let s = T.map((t) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}"/><text x="${L - 8}" y="${y(t) + 4}" text-anchor="end">${esc(axis(t))}</text>`).join('');
    if (band) { const I = labels.map((_, i) => i).filter((i) => band.lo[i] != null && band.hi[i] != null); if (I.length > 1) s += `<path d="M${I.map((i) => `${x(i)} ${y(band.hi[i])}`).join('L')}L${[...I].reverse().map((i) => `${x(i)} ${y(band.lo[i])}`).join('L')}Z" fill="${series[0].color}" opacity=".13"/>`; }
    for (const q of series) {
      const d = path(q.vals), last = q.vals.findLastIndex((v) => v != null);
      if (q.area && d) s += `<path d="${d}L${x(last)} ${y(Math.max(lo, 0))}L${x(q.vals.findIndex((v) => v != null))} ${y(Math.max(lo, 0))}Z" fill="${q.color}" opacity=".16"/>`;
      if (!q.dots) s += `<path d="${d}" fill="none" stroke="${q.color}" stroke-width="${q.wide ? 3 : 2}" stroke-linejoin="round" stroke-linecap="round"${q.dash ? ' stroke-dasharray="6 5"' : ''}/>`;
      if (q.dots) s += q.vals.map((v, i) => (v == null ? '' : `<circle cx="${x(i)}" cy="${y(v)}" r="4" fill="${q.color}" stroke="var(--surf,var(--bg))" stroke-width="1.5"/>`)).join('');
      else if (last >= 0) s += `<circle cx="${x(last)}" cy="${y(q.vals[last])}" r="5" fill="${q.color}" stroke="var(--surf,var(--bg))" stroke-width="2"/>`;
    }
    s += xLabels(labels, W - L, x, H) + `<line class="cur" y1="4" y2="${H - B}" stroke="var(--ink)" opacity="0"/>`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.innerHTML = s;
    const cur = svg.querySelector('.cur');
    scrub(svg, W, L, R, n, (i, e, b) => {
      if (series.every((q) => q.vals[i] == null)) { for (let k = 1; k < n; k++) { const j = [i - k, i + k].find((m) => series.some((q) => q.vals[m] != null)); if (j != null) { i = j; break; } } }
      cur.setAttribute('x1', x(i)); cur.setAttribute('x2', x(i)); cur.setAttribute('opacity', 0.45);
      showTip(`<b>${esc(long[i])}</b>${series.filter((q) => q.vals[i] != null).map((q) => `${esc(q.name)}: ${esc(fmt(q.vals[i]))}`).join('<br>')}`, b.left + x(i), b.top + 16);
    });
  });
}

/** Stablede søjler. stacks: [{ name, color, vals }] */
export function bars(el, { labels, long = labels, stacks, fmt = (v) => v, axis = fmt, h = 190, label, top }) {
  const tot = labels.map((_, i) => stacks.reduce((a, s) => a + (s.vals[i] || 0), 0)), hi = Math.max(...tot, 0.001) * 1.12;
  const table = () => [['', ...stacks.map((s) => s.name), ...(stacks.length > 1 ? ['I alt'] : [])], labels.map((_, i) => [long[i], ...stacks.map((s) => (s.vals[i] == null ? '–' : fmt(s.vals[i]))), ...(stacks.length > 1 ? [fmt(tot[i])] : [])]).reverse()];
  shell(el, label, table, (svg, W) => {
    const T = ticks(0, hi), L = Math.max(...T.map((t) => String(axis(t)).length)) * 7.4 + 10, H = h, B = 24, n = labels.length, bw = (W - L) / n, w = Math.min(24, Math.max(2, bw * 0.68));
    const x = (i) => L + bw * (i + 0.5), y = (v) => 14 + (1 - v / hi) * (H - B - 14);
    let s = T.map((t) => `<line class="grid" x1="${L}" x2="${W}" y1="${y(t)}" y2="${y(t)}"/><text x="${L - 8}" y="${y(t) + 4}" text-anchor="end">${esc(axis(t))}</text>`).join('');
    labels.forEach((_, i) => {
      let acc = 0; const lastS = stacks.findLastIndex((q) => q.vals[i] > 0);
      stacks.forEach((q, j) => {
        const v = q.vals[i]; if (!v) return;
        const y0 = y(acc), y1 = y(acc + v), H1 = Math.max(1, y0 - y1 - (j === lastS ? 0 : 2)), r = j === lastS ? Math.min(4, w / 2, H1) : 0, X = x(i) - w / 2, t = y0 - H1; acc += v;
        s += `<path d="M${X} ${y0}V${t + r}Q${X} ${t} ${X + r} ${t}H${X + w - r}Q${X + w} ${t} ${X + w} ${t + r}V${y0}Z" fill="${q.color}"/>`;
      });
      if (top && i === n - 1 && tot[i]) s += `<text x="${Math.min(W - 2, x(i) + 12)}" y="${y(tot[i]) - 6}" text-anchor="end" style="fill:var(--ink);font-weight:600">${esc(fmt(tot[i]))}</text>`;
    });
    s += xLabels(labels, W - L, x, H, 76) + `<rect class="cur" y="6" width="${bw}" height="${H - B - 6}" fill="var(--ink)" opacity="0"/>`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.innerHTML = s;
    const cur = svg.querySelector('.cur');
    scrub(svg, W, L + bw / 2, bw / 2, n, (i, e, b) => {
      cur.setAttribute('x', L + bw * i); cur.setAttribute('opacity', 0.07);
      showTip(`<b>${esc(long[i])}</b>${stacks.filter((q) => q.vals[i]).map((q) => `${esc(q.name)}: ${esc(fmt(q.vals[i]))}`).join('<br>') || 'Ingen træning'}${stacks.length > 1 && tot[i] ? `<br>I alt: ${esc(fmt(tot[i]))}` : ''}`, b.left + x(i), b.top + y(tot[i]));
    });
  });
}
export const legend = (l) => `<div class="legend">${l.map((s) => `<span><i style="--c:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>`;
