// A small engine for the live dashboards: it loads the data, filters it and draws the charts.
// Clicking a bar, slice, dot or cell filters every other chart, as it does in Power BI.
const $ = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const k in attrs) k === 'text' ? e.textContent = attrs[k] : k.startsWith('on') ? e.addEventListener(k.slice(2), attrs[k]) : attrs[k] != null && attrs[k] !== false && e.setAttribute(k, attrs[k] === true ? '' : attrs[k]); e.append(...kids.filter(x => x != null)); return e; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const nf = (d = 0) => { const f = new Intl.NumberFormat('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d }); return v => Number.isFinite(v) ? f.format(v) : '–'; };
export const pct = (d = 0) => { const f = nf(d); return v => Number.isFinite(v) ? f(v * 100) + '%' : '–'; };
export const short = (pre = '') => v => { if (!Number.isFinite(v)) return '–'; const a = Math.abs(v), [d, s, p] = a >= 1e9 ? [1e9, 'bn', 2] : a >= 9.995e5 ? [1e6, 'M', a >= 1e8 ? 0 : a >= 1e7 ? 1 : 2] : a >= 1e3 ? [1e3, 'K', 1] : [1, '', 0]; return (v < 0 ? '-' : '') + pre + nf(p)(a / d) + s; };

export const ax = pre => v => short(pre)(v).replace(/\.0+(?=\D|$)|(\.\d)0(?=\D|$)/, '$1');

export const D = { sel: {}, opt: {}, n: 0, dict: {} };
const cache = new Map();

async function load(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(r.status);
  const buf = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const len = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)));
  let at = 4 + len; D.n = head.n; D.meta = head.meta;
  for (const c of head.cols) { at += (8 - at % 8) % 8; const T = { u1: Uint8Array, u2: Uint16Array, i4: Int32Array, f4: Float32Array, f8: Float64Array }[c.t]; D[c.name] = new T(buf, at, head.n); at += T.BYTES_PER_ELEMENT * head.n; if (c.dict) D.dict[c.name] = c.dict; }
}
// 1 for each row that passes the filters. A chart leaves out the filter made on its own field, so its other bars stay visible.
// skip is that field, or a list of fields.
function mask(skip) {
  const own = [].concat(skip ?? []), key = own.join(); if (cache.has(key)) return cache.get(key);
  const m = new Uint8Array(D.n).fill(1);
  for (const f in D.sel) { if (own.includes(f)) continue; const c = D[f], v = D.sel[f]; for (let i = 0; i < D.n; i++) if (c[i] !== v) m[i] = 0; }
  cache.set(key, m); return m;
}
// Totals of the value columns. With fields, one list per value, indexed by field code. by(['a', 'b'], ...) groups by a and ignores filters on both.
export const total = (...vals) => totalSkip(null, ...vals);
export function totalSkip(skip, ...vals) { const m = mask(skip), out = vals.map(() => 0); vals.forEach((v, j) => { const c = D[v]; let s = 0; for (let i = 0; i < D.n; i++) if (m[i]) s += c[i]; out[j] = s; }); return out; }
export function by(skip, ...vals) { const field = [].concat(skip)[0], m = mask(skip), k = D[field], n = D.dict[field].length; return vals.map(v => { const c = D[v], o = new Float64Array(n); for (let i = 0; i < D.n; i++) if (m[i]) o[k[i]] += c[i]; return o; }); }
export const matches = () => { const m = mask(), o = []; for (let i = 0; i < D.n; i++) if (m[i]) o.push(i); return o; };
export function by2(f1, f2, val, skip = f1) { const m = mask(skip), a = D[f1], b = D[f2], w = D.dict[f2].length, c = D[val], o = new Float64Array(D.dict[f1].length * w); for (let i = 0; i < D.n; i++) if (m[i]) o[a[i] * w + b[i]] += c[i]; return (x, y) => o[x * w + y]; }
export const derive = (name, fn, T = Float64Array) => { const o = D[name] = new T(D.n); for (let i = 0; i < D.n; i++) o[i] = fn(i); };
export const rows = (field, v, { order = 'v', top = Infinity, keep = () => true, color } = {}) => { let r = D.dict[field].map((label, k) => ({ k, label: String(label), v: v[k], f: field, color: typeof color === 'function' ? color(label, k) : color })).filter(x => keep(x.label, x.k)); if (order === 'v') r = r.filter(x => x.v > 0).sort((a, b) => b.v - a.v); return r.slice(0, top); };

/* drawing */
const S = (w, h, body, label) => `<svg width="${w}" height="${h}" role="group" aria-label="${esc(label)}">${body}</svg>`;
const hit = (r, tip, tab = true) => `${r.f != null ? `data-f="${r.f}" data-k="${r.k}" ${tab ? `tabindex="0" role="button" aria-pressed="${D.sel[r.f] === r.k}"` : ''}` : ''} data-tip="${esc(tip)}" aria-label="${esc(tip.replace('\n', ', '))}" class="${r.f != null && D.sel[r.f] != null && D.sel[r.f] !== r.k ? 'off' : ''}"`;
const cut = (s, px) => { if (tw(s) <= px) return s; let n = s.length - 1; while (n > 1 && tw(s.slice(0, n) + '…') > px) n--; return s.slice(0, n).trimEnd() + '…'; };
const nice = (max, n = 5) => { if (!(max > 0)) return [0, 1]; const p = 10 ** Math.floor(Math.log10(max / n)), s = [1, 2, 2.5, 5, 10].find(q => max / n <= q * p) * p; const o = []; for (let v = 0; v < max + s * .999; v += s) o.push(v); return o; };
// Black or white text, whichever is easier to read on the colour.
const ink = hex => { const n = parseInt(hex.slice(1), 16), c = x => (x /= 255) <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; return .2126 * c(n >> 16) + .7152 * c(n >> 8 & 255) + .0722 * c(n & 255) > .2 ? '#1b1b1b' : '#fff'; };
// Width of a text in the page's own font.
const pen = document.createElement('canvas').getContext('2d'), tw = s => { pen.font = `12.5px ${getComputedStyle(document.documentElement).fontFamily}`; return pen.measureText(s).width; }, widest = a => Math.max(0, ...a.map(tw));
const halo = 'paint-order:stroke;stroke:var(--card);stroke-width:3px;stroke-linejoin:round;pointer-events:none';
export const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
const colR = (x, y, w, h, r = 3) => { r = Math.min(r, w / 2, Math.max(0, h)); return `M${x},${y + h}V${y + r}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}V${y + h}z`; };
const barR = (x, y, w, h, r = 3) => { r = Math.min(r, h / 2, Math.max(0, w)); return `M${x},${y}h${w - r}q${r},0 ${r},${r}v${h - 2 * r}q0,${r} ${-r},${r}H${x}z`; };
// A label on two lines at most.
const wrap = (s, px) => { if (tw(s) <= px) return [s]; const w = s.split(' '); let a = w.shift(); while (w.length > 1 && tw(a + ' ' + w[0]) <= px) a += ' ' + w.shift(); return [a, cut(w.join(' '), px)].filter(Boolean); };
const every = (n, w, min) => Math.max(1, Math.ceil(n * min / w));

export const bars = (r, { fmt, color = 'var(--accent)', name = '', share, center } = {}) => (w, h, t) => {
  const mx = Math.max(...r.map(x => x.v), 0) || 1, lw = Math.min(w * .42, widest(r.map(x => x.label)) + 12), vw = center ? 0 : widest(r.map(x => fmt(x.v))) + 10, st = h / r.length, bh = Math.min(34, st * .66);
  return S(w, h, r.map((x, i) => { const y = st * i + (st - bh) / 2, L = Math.max(1, (w - lw - vw) * x.v / mx), X = center ? lw + (w - lw - L) / 2 : lw, c = x.color ?? color, f = fmt(x.v), inside = L > f.length * 7.5 + 10;
    return `<text class="m" x="${lw - 8}" y="${y + bh / 2 + 4}" text-anchor="end">${esc(cut(x.label, lw - 8))}</text><path d="${center ? `M${X},${y}h${L}v${bh}h${-L}z` : barR(X, y, L, bh)}" fill="${c}" ${hit(x, `${x.label}\n${f} ${name}${share ? ` (${pct()(x.v / share)})` : ''}`)}/>` + (center ? `<text x="${inside ? X + L / 2 : X + L + 6}" y="${y + bh / 2 + 4}" ${inside ? `text-anchor="middle" style="fill:#fff;pointer-events:none"` : ''}>${f}</text>` : `<text x="${X + L + 6}" y="${y + bh / 2 + 4}">${f}</text>`); }).join(''), t);
};
export const cols = (r, { fmt, color = 'var(--accent)', name = '', label, axis, max, tick = x => x } = {}) => (w, h, t) => {
  const mx = max ?? (Math.max(...r.map(x => x.v), 0) || 1), tk = axis ? nice(mx, 4) : [0, mx], top = tk.at(-1), l = axis ? widest(tk.map(axis)) + 10 : 4, T = label ? 20 : 8, st = (w - l - 4) / r.length, lo = widest(r.map(x => tick(x.label))) + 6, words = lo > st && r.some(x => tick(x.label).includes(' ')), H = h - T - (words ? 36 : 22), bw = Math.min(54, st * .76), ev = words ? 1 : every(r.length, w - l, lo);
  return S(w, h, (axis ? tk.map(v => `<line class="grid" x1="${l}" x2="${w}" y1="${T + H - H * v / top}" y2="${T + H - H * v / top}"/><text class="m" x="${l - 6}" y="${T + H - H * v / top + 4}" text-anchor="end">${axis(v)}</text>`).join('') : '') + r.map((x, i) => { const X = l + st * i + (st - bw) / 2, L = Math.max(x.v > 0 ? 1 : 0, H * x.v / top); return `<path d="${colR(X, T + H - L, bw, L)}" fill="${x.color ?? color}" ${hit(x, `${x.label}\n${fmt(x.v)} ${name}`)}/>` + (label && st > label(x.v).length * 6.5 ? `<text x="${X + bw / 2}" y="${T + H - L - 5}" text-anchor="middle">${label(x.v)}</text>` : '') + (i % ev ? '' : (words ? wrap(tick(x.label), st) : [tick(x.label)]).map((q, j) => `<text class="m" x="${X + bw / 2}" y="${T + H + 16 + j * 14}" text-anchor="middle">${esc(q)}</text>`).join('')); }).join(''), t);
};
// Stacked columns or bars. part(k, j) gives the value of series j for row k. full makes every bar 100%.
export const stack = (r, series, { part, fmt, full, axis, horizontal, tick = x => x, label } = {}) => (w, h, t) => {
  const tot = r.map(x => series.reduce((a, _, j) => a + part(x.k, j), 0)), tk = full ? [0, .25, .5, .75, 1] : nice(Math.max(...tot)), top = tk.at(-1), g = 1.5; let o = '';
  const seg = (x, i, j, v, geo) => { const s = series[j], tip = `${x.label}, ${s.label}\n${fmt(v)} (${pct(1)(v / tot[i])})`, z = { f: s.f ?? x.f, k: s.f ? s.k : x.k }; return `<rect ${geo} fill="${s.color}" ${hit(z, tip, false)} style="${D.sel[x.f] != null && D.sel[x.f] !== x.k ? 'opacity:.28' : ''}"/>`; };
  if (horizontal) { const lw = Math.min(w * .36, widest(r.map(x => x.label)) + 12), st = h / r.length, bh = Math.min(44, st * .62), W = w - lw - (full ? 4 : 62);
    r.forEach((x, i) => { let X = lw; const y = st * i + (st - bh) / 2, d = full ? tot[i] || 1 : top; series.forEach((s, j) => { const v = part(x.k, j), L = W * v / d; if (L > .5) { o += seg(x, i, j, v, `x="${X}" y="${y}" width="${Math.max(.5, L - g)}" height="${bh}"`); const f = label?.(v, v / tot[i]); if (f && L > f.length * 7 + 6) o += `<text x="${X + L / 2}" y="${y + bh / 2 + 4}" text-anchor="middle" style="fill:${ink(s.color)};pointer-events:none">${f}</text>`; } X += L; }); o += `<text class="m" x="${lw - 8}" y="${y + bh / 2 + 4}" text-anchor="end">${esc(cut(x.label, lw - 8))}</text>` + (full ? '' : `<text x="${X + 5}" y="${y + bh / 2 + 4}">${fmt(tot[i])}</text>`); });
  } else { const l = axis ? 44 : 4, H = h - 30, st = (w - l - 4) / r.length, bw = Math.min(56, st * .74), ev = every(r.length, w - l, widest(r.map(x => tick(x.label))) + 8);
    if (axis) o += tk.map(v => `<line class="grid" x1="${l}" x2="${w}" y1="${8 + H - H * v / top}" y2="${8 + H - H * v / top}"/><text class="m" x="${l - 6}" y="${12 + H - H * v / top}" text-anchor="end">${axis(v)}</text>`).join('');
    r.forEach((x, i) => { let y = 8 + H; const X = l + st * i + (st - bw) / 2, d = full ? tot[i] || 1 : top; series.forEach((s, j) => { const v = part(x.k, j), L = H * v / d; if (L > .3) o += seg(x, i, j, v, `x="${X}" y="${y - L}" width="${bw}" height="${Math.max(.6, L - g)}"`); y -= L; }); if (!(i % ev)) o += `<text class="m" x="${X + bw / 2}" y="${h - 5}" text-anchor="middle">${esc(tick(x.label))}</text>`; }); }
  return S(w, h, o, t);
};
export const donut = (r, { fmt, name = '', hole = .6, mid } = {}) => (w, h, t) => {
  const tot = r.reduce((a, x) => a + x.v, 0) || 1, R = Math.max(20, Math.min(h / 2 - 20, w / 2 - 40)), cx = w / 2, cy = h / 2, P = (a, q) => `${cx + q * Math.sin(a)},${cy - q * Math.cos(a)}`; let a = 0, o = '';
  r.forEach(x => { const s = x.v / tot, b = a + Math.min(s, .9999) * 2 * Math.PI, big = s > .5 ? 1 : 0; if (s > 0) { o += `<path d="M${P(a, R)}A${R},${R} 0 ${big} 1 ${P(b, R)}L${P(b, R * hole)}A${R * hole},${R * hole} 0 ${big} 0 ${P(a, R * hole)}z" fill="${x.color}" stroke="var(--card)" stroke-width="2" ${hit(x, `${x.label}\n${fmt(x.v)} ${name} (${pct(1)(s)})`)}/>`; const m = (a + b) / 2; if (s > .03) o += `<text x="${cx + (R + 9) * Math.sin(m)}" y="${cy - (R + 9) * Math.cos(m) + 4}" text-anchor="${Math.abs(Math.sin(m)) < .2 ? 'middle' : Math.sin(m) > 0 ? 'start' : 'end'}">${pct()(s)}</text>`; } a = b; });
  if (mid) o += `<text x="${cx}" y="${cy + 6}" text-anchor="middle" style="font-size:20px;font-weight:650">${mid}</text>`;
  return S(w, h, o, t);
};
// Lines over an ordered list of points. series: [{label, color, v: array, area, dash}]
export const lines = (r, series, { fmt, axis = fmt, from0 = true, label, tick = x => x, pad = 46 } = {}) => (w, h, t) => {
  const all = series.flatMap(s => r.map((_, i) => s.v[i])).filter(Number.isFinite); let tk = nice(Math.max(...all, 0));
  if (!from0) { const lo = Math.min(...all), hi = Math.max(...all), st = nice((hi - lo) || hi || 1, 3)[1], b = Math.floor(lo / st) * st; tk = []; for (let v = b; v < hi + st * .999; v += st) tk.push(v); }
  const lo = tk[0], top = tk.at(-1), T = label ? 20 : 10, H = h - T - 24, l = pad, rp = Math.max(14, tw(tick(r.at(-1)?.label ?? '')) / 2 + 6), st = (w - l - rp) / Math.max(1, r.length - 1), X = i => r.length < 2 ? (l + w) / 2 : l + 4 + st * i, Y = v => T + H - H * (v - lo) / (top - lo || 1), ev = Math.max(1, Math.ceil((Math.max(0, ...r.slice(1).map((x, i) => (tw(tick(x.label)) + tw(tick(r[i].label))) / 2)) + 7) / st));
  let o = tk.map(v => `<line class="grid" x1="${l}" x2="${w}" y1="${Y(v)}" y2="${Y(v)}"/><text class="m" x="${l - 6}" y="${Y(v) + 4}" text-anchor="end">${axis(v)}</text>`).join('');
  const el = label ? Math.max(1, Math.ceil((widest(r.map((_, i) => label(series[0].v[i]))) + 6) / st)) : 1, last = r.length - 1;
  for (const s of series) { const p = r.map((_, i) => Number.isFinite(s.v[i]) ? `${X(i)},${Y(s.v[i])}` : null).filter(Boolean); if (!p.length) continue; if (s.area) o += `<path d="M${X(0)},${Y(lo)}L${p.join('L')}L${X(r.length - 1)},${Y(lo)}z" fill="${s.color}" opacity="${s.area}"/>`; o += `<path d="M${p.join('L')}" fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round" ${s.dash ? 'stroke-dasharray="5 4"' : ''}/>`; }
  r.forEach((x, i) => { const sel = D.sel[x.f] === x.k; o += `<g class="band"><rect x="${X(i) - st / 2}" y="${T}" width="${Math.max(st, 8)}" height="${H + 22}" fill="transparent" ${hit(x, x.label + series.map(s => `\n${s.label}: ${fmt(s.v[i])}`).join(''))}/><g class="x" style="pointer-events:none${sel ? ';opacity:1' : ''}"><line x1="${X(i)}" x2="${X(i)}" y1="${T}" y2="${T + H}" stroke="var(--muted)"/>${series.map(s => Number.isFinite(s.v[i]) ? `<circle cx="${X(i)}" cy="${Y(s.v[i])}" r="4.5" fill="${s.color}" stroke="var(--card)" stroke-width="2"/>` : '').join('')}</g>${label && (last - i) % el === 0 ? `<text x="${X(i)}" y="${Y(series[0].v[i]) - 9}" text-anchor="${i === 0 ? 'start' : i === r.length - 1 ? 'end' : 'middle'}" style="${halo}">${label(series[0].v[i])}</text>` : ''}${i % ev ? '' : `<text class="m" x="${X(i)}" y="${h - 5}" text-anchor="middle" style="pointer-events:none">${esc(tick(x.label))}</text>`}</g>`; });
  return S(w, h, o, t);
};
// Dots on a map or a scatter chart. points: [{x, y, v, label, tip}]
export const dots = (pts, { color, ratio, xa, ya, xt, yt, rmin = 2, rmax = 12, alpha = .8, box } = {}) => (w, h, t) => {
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y), bx = box ?? [0, nice(Math.max(...xs, 0)).at(-1), 0, nice(Math.max(...ys, 0)).at(-1)], mv = Math.max(...pts.map(p => p.v ?? 1), 1), l = xa ? 52 : 4, B = xa ? 36 : 4; let W = w - l - (xa ? 18 : 8), H = h - B - 8, ox = l, oy = 8;
  if (ratio) { const k = Math.min(W / ((bx[1] - bx[0]) * ratio), H / (bx[3] - bx[2])), W2 = k * ratio * (bx[1] - bx[0]), H2 = k * (bx[3] - bx[2]); ox += (W - W2) / 2; oy += (H - H2) / 2; W = W2; H = H2; }
  const X = v => ox + W * (v - bx[0]) / (bx[1] - bx[0]), Y = v => oy + H - H * (v - bx[2]) / (bx[3] - bx[2]), k = ratio ? Math.min(1, H / 560) : 1; let o = '';
  if (xa) o += nice(Math.max(...ys, 0)).map(v => `<line class="grid" x1="${l}" x2="${w}" y1="${Y(v)}" y2="${Y(v)}"/><text class="m" x="${l - 6}" y="${Y(v) + 4}" text-anchor="end">${ya(v)}</text>`).join('') + nice(Math.max(...xs, 0)).map(v => `<text class="m" x="${X(v)}" y="${h - 20}" text-anchor="middle">${xa(v)}</text>`).join('') + `<text class="m" x="${l + W / 2}" y="${h - 3}" text-anchor="middle">${xt}</text>`;
  o += pts.sort((a, b) => b.v - a.v).map(p => `<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="${(p.v == null ? 6 : k * rmin + k * (rmax - rmin) * Math.sqrt(p.v / mv)).toFixed(1)}" fill="${color}" fill-opacity="${alpha}" stroke="var(--card)" stroke-width="${xa ? 1.5 : .5}" ${hit(p, p.tip, !!xa)}/>`).join('');
  return S(w, h, o, t);
};
export const gauge = (v, { fmt, color, back }) => (w, h, t) => { const R = Math.min(w / 2 - 12, h - 26), cx = w / 2, cy = h - 18, a = Math.PI * Math.min(1, Math.max(0, v || 0)), q = R * .68, P = (g, r) => `${cx - r * Math.cos(g)},${cy - r * Math.sin(g)}`, arc = (b, c) => `<path d="M${P(0, R)}A${R},${R} 0 0 1 ${P(b, R)}L${P(b, q)}A${q},${q} 0 0 0 ${P(0, q)}z" fill="${c}"/>`; return S(w, h, arc(Math.PI, back) + arc(a, color) + `<text x="${cx}" y="${cy - 4}" text-anchor="middle" style="font-size:${Math.min(34, R * .3)}px;font-weight:650">${fmt(v)}</text><text class="m" x="${cx - R}" y="${h - 2}">0%</text><text class="m" x="${cx + R}" y="${h - 2}" text-anchor="end">100%</text>`, t); };
export const treemap = (r, { fmt, name = '' }) => (w, h, t) => {
  let o = '', x = 0, y = 0, W = w, H = h, left = r.reduce((a, b) => a + b.v, 0), i = 0;
  while (i < r.length) { const tall = W >= H, side = tall ? H : W; let row = [], sum = 0, worst = Infinity; const A = W * H / left;
    while (i + row.length < r.length) { const c = r[i + row.length], s2 = sum + c.v, d = s2 * A / side, n = Math.max(...[...row, c].map(q => { const z = q.v * A / d; return Math.max(z / d, d / z); })); if (n > worst) break; worst = n; row.push(c); sum = s2; }
    const d = sum * A / side; let p = 0; for (const c of row) { const z = c.v * A / d, [X, Y, ww, hh] = tall ? [x, y + p, d, z] : [x + p, y, z, d]; o += `<rect x="${X + 1}" y="${Y + 1}" width="${Math.max(0, ww - 2)}" height="${Math.max(0, hh - 2)}" rx="3" fill="${c.color}" ${hit(c, `${c.label}\n${fmt(c.v)} ${name}`)}/>`; if (ww > 50 && hh > 22) o += `<g style="pointer-events:none"><text x="${X + 8}" y="${Y + 18}" style="fill:${ink(c.color)}">${esc(cut(c.label, ww - 14))}</text>${hh > 42 ? `<text x="${X + 8}" y="${Y + hh - 9}" style="fill:${ink(c.color)};font-weight:650">${fmt(c.v)}</text>` : ''}</g>`; p += z; }
    if (tall) { x += d; W -= d; } else { y += d; H -= d; } left -= sum; i += row.length; }
  return S(w, h, o, t);
};
export const heat = (r, c, val, { fmt, from, to, tip, width = 0, first = '', label = 58, zero } = {}) => () => {
  const v = r.map(a => c.map(b => val(a.k, b.k))), f = v.flat().filter(Number.isFinite), lo = zero ? 0 : Math.min(...f), hi = Math.max(...f);
  return `<table class="heat" style="--hw:${width}px;--hl:${label}px"><thead><tr><th>${first}</th>${c.map(b => `<th>${esc(b.label)}</th>`).join('')}</tr></thead><tbody>${r.map((a, i) => `<tr><th data-f="${a.f}" data-k="${a.k}" tabindex="0" role="button" aria-pressed="${D.sel[a.f] === a.k}" title="${esc(a.label)}">${esc(a.label)}</th>${c.map((b, j) => { const x = v[i][j], k = mix(from, to, hi > lo && Number.isFinite(x) ? (x - lo) / (hi - lo) : 0), off = D.sel[a.f] != null && D.sel[a.f] !== a.k || D.sel[b.f] != null && D.sel[b.f] !== b.k; return `<td data-f="${a.f}" data-k="${a.k}" data-f2="${b.f}" data-k2="${b.k}" class="${off ? 'off' : ''}" style="background:${k};color:${ink(k)}" data-tip="${esc(tip(a.label, b.label, fmt(x)))}">${fmt(x)}</td>`; }).join('')}</tr>`).join('')}</tbody></table>`;
};
// A sortable table. columns: [{h, v: row => value, fmt, left, bar}]
const sorted = {};
export const table = (id, r, columns, { foot, sort = 1, top = Infinity } = {}) => () => {
  const s = sorted[id] ??= { c: sort, d: -1 }, c = columns[s.c], list = !c ? r : [...r].sort((a, b) => { const x = c.v(a), y = c.v(b); return s.d * (typeof x === 'string' ? x.localeCompare(y) : (Number.isFinite(x) ? x : -Infinity) - (Number.isFinite(y) ? y : -Infinity)); }), mx = columns.map(k => k.bar ? Math.max(...r.map(k.v)) : 0);
  return `<table><thead><tr>${columns.map((k, i) => `<th class="${k.left ? 'l' : ''}" aria-sort="${i === s.c ? s.d < 0 ? 'descending' : 'ascending' : 'none'}"><button type="button" data-sort="${id}:${i}">${k.h}${i === s.c ? s.d < 0 ? ' ▾' : ' ▴' : ''}</button></th>`).join('')}</tr></thead><tbody>${list.slice(0, top).map(x => `<tr ${x.f ? `data-f="${x.f}" data-k="${x.k}" tabindex="0" class="${D.sel[x.f] != null && D.sel[x.f] !== x.k ? 'off' : ''}"` : ''}>${columns.map((k, i) => { const v = k.v(x), q = k.fmt ? k.fmt(v) : esc(v); return `<td class="${k.left ? 'l' : ''}${k.bar ? ' num' : ''}">${k.bar ? `<i style="width:${Math.max(0, 100 * v / mx[i])}%;background:${k.bar}"></i><span>${q}</span>` : q}</td>`; }).join('')}</tr>`).join('')}</tbody>${foot ? `<tfoot><tr>${foot.map((q, i) => `<td class="${columns[i].left ? 'l' : ''}">${q}</td>`).join('')}</tr></tfoot>` : ''}</table>`;
};

/* page */
let app, render;
const set = (f, k) => { if (D.sel[f] === k || k == null) delete D.sel[f]; else D.sel[f] = k; };
function refresh() { cache.clear(); const a = document.activeElement?.dataset ?? {}; render(); if (a.k != null) document.querySelector(`[data-f="${a.f}"][data-k="${a.k}"]`)?.focus({ preventScroll: true }); }

export async function start(cfg) {
  app = cfg; document.title = `${cfg.title} | Live dashboard`;
  const head = $('header', { class: 'top' }, $('div', { class: 'name' }, $('a', { class: 'back', href: cfg.back ?? 'index.html', text: '← About this project' }), $('h1', { text: cfg.title }), $('p', { class: 'sub' }))), fl = $('div', { class: 'filters' }), tabs = $('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Pages' }), stage = $('main', { class: 'stage' }), tip = $('div', { id: 'tip', role: 'status' });
  document.body.append(head, stage, $('p', { class: 'foot', text: cfg.note }), tip); head.append(fl, tabs);
  stage.append($('p', { class: 'load', text: 'Loading the data…' }));
  try { await load(cfg.data); } catch (e) { stage.firstChild.textContent = 'The data did not load. Please refresh the page, or go back and download the Power BI file.'; console.error(e); return; }
  cfg.prepare?.(); stage.replaceChildren();
  const sels = cfg.slicers.map(([f, label, order]) => { const s = $('select', { onchange: () => { s.value === '' ? delete D.sel[f] : D.sel[f] = +s.value; refresh(); } }, $('option', { value: '', text: 'All' }), ...(order ?? D.dict[f].map((_, i) => i)).map(i => $('option', { value: i, text: D.dict[f][i] }))); fl.append($('label', {}, label, s)); return [f, s]; });
  for (const [id, label, list] of cfg.options ?? []) { D.opt[id] = 0; const s = $('select', { onchange: () => { D.opt[id] = +s.value; refresh(); } }, ...list.map((x, i) => $('option', { value: i, text: x }))); fl.append($('label', {}, label, s)); }
  for (const [f, k] of Object.entries(cfg.initial ?? {})) D.sel[f] = D.dict[f].indexOf(k);
  const first = JSON.stringify(D.sel), clear = $('button', { class: 'clear', type: 'button', text: 'Clear filters', onclick: () => { D.sel = JSON.parse(first); refresh(); } }); fl.append(clear);
  const pages = cfg.pages.map((p, i) => { const el = $('section', { class: 'page p' + i, 'aria-label': p.name, hidden: true }), b = $('button', { type: 'button', role: 'tab', text: p.name, onclick: () => go(i, true) }); stage.append(el); tabs.append(b); const views = p.cards.map(c => { const box = $('div', { class: (c.kpi ? 'kpis a-' : 'card a-') + c.area, style: `grid-area:${c.area};${c.mh ? `--mh:${c.mh}px` : ''}` }); el.append(box); if (c.kpi) return { c, box }; const plot = $('div', { class: 'plot' + (c.scroll ? ' scroll' : '') }), lg = c.legend && $('div', { class: 'legend' }), v = { c, box, plot, lg }; box.append($('h2', { text: typeof c.title === 'function' ? c.title() : c.title }), ...(lg ? [lg] : []), plot, ...(c.note ? [$('p', { class: 'note', text: c.note })] : [])); if (c.table) { const fb = $('button', { class: 'flip', type: 'button', 'aria-pressed': 'false', title: 'Show the numbers', 'aria-label': `Show the numbers for ${typeof c.title === 'function' ? 'this chart' : c.title}`, onclick: () => { v.flat = !v.flat; fb.setAttribute('aria-pressed', v.flat); plot.classList.toggle('scroll', !!(v.flat || c.scroll)); render(); } }); fb.innerHTML = '<svg style="position:static" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M2 3h12v10H2zM2 6.5h12M2 9.8h12M7 3v10"/></svg>'; box.append(fb); } return v; }); return { p, el, b, views }; });
  let cur = 0;
  const go = (i, push) => { cur = i; pages.forEach((q, j) => { q.el.hidden = j !== i; q.b.setAttribute('aria-selected', j === i); }); head.querySelector('.sub').textContent = pages[i].p.sub; if (push) history.replaceState(null, '', '#' + pages[i].p.name.toLowerCase()); render(); };
  render = () => { cache.clear(); sels.forEach(([f, s]) => s.value = D.sel[f] ?? ''); clear.hidden = JSON.stringify(D.sel) === first;
    for (const v of pages[cur].views) { const { c } = v; if (c.kpi) { const k = c.kpi(); v.box.style.gridTemplateColumns = c.cols ?? `repeat(${k.length},1fr)`; v.box.innerHTML = k.map(x => `<div class="kpi" style="${x.style ?? ''}"><p class="t">${x.t}</p><p class="v">${x.v}</p>${x.d ? `<p class="d">${x.d}</p>` : ''}</div>`).join(''); continue; }
      if (typeof c.title === 'function') v.box.firstChild.textContent = c.title();
      if (v.lg) v.lg.innerHTML = c.legend().map(([a, b]) => `<span><i style="background:${b}"></i>${esc(a)}</span>`).join('');
      const { scrollTop: y, scrollLeft: x } = v.plot, w = v.plot.clientWidth, h = v.plot.clientHeight; if (w < 40 || h < 40) continue;
      if (v.flat) { const q = c.table(); v.plot.innerHTML = table('flat' + c.area, q.rows, q.cols, { sort: q.sort ?? 1 })(); } else { const d = c.draw(); v.plot.innerHTML = d ? d(w, h, v.box.querySelector('h2').textContent) : '<p class="empty">Nothing matches these filters.</p>'; }
      v.plot.scrollTop = y; v.plot.scrollLeft = x; } };
  const act = e => { const t = e.target.closest?.('[data-sort]'); if (t) { const [id, i] = t.dataset.sort.split(':'), s = sorted[id]; s.d = s.c === +i ? -s.d : -1; s.c = +i; render(); document.querySelector(`[data-sort="${id}:${i}"]`)?.focus(); return; }
    const m = e.target.closest?.('[data-k]'); if (!m) return; const q = m.dataset; if (q.f2) { const on = D.sel[q.f] === +q.k && D.sel[q.f2] === +q.k2; if (on) { delete D.sel[q.f]; delete D.sel[q.f2]; } else { D.sel[q.f] = +q.k; D.sel[q.f2] = +q.k2; } } else set(q.f, +q.k); hide(); refresh(); };
  const hide = () => tip.classList.remove('on');
  stage.addEventListener('click', act); stage.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset?.k != null) { e.preventDefault(); act(e); } });
  const show = (m, x, y) => { tip.textContent = m.dataset.tip; tip.classList.add('on'); const r = tip.getBoundingClientRect(); tip.style.transform = `translate(${Math.max(6, Math.min(innerWidth - r.width - 8, x + 14))}px,${y + r.height + 24 > innerHeight ? y - r.height - 12 : y + 16}px)`; };
  stage.addEventListener('pointermove', e => { const m = e.target.closest?.('[data-tip]'); m && e.pointerType !== 'touch' ? show(m, e.clientX, e.clientY) : hide(); }); stage.addEventListener('pointerleave', hide); stage.addEventListener('focusin', e => { if (e.target.dataset?.tip && e.target.matches(':focus-visible')) { const r = e.target.getBoundingClientRect(); show(e.target, r.x + r.width / 2, r.y + r.height / 2); } }); stage.addEventListener('focusout', hide);
  let tm, ow = innerWidth; new ResizeObserver(() => { clearTimeout(tm); tm = setTimeout(render, 60); }).observe(stage); addEventListener('resize', () => { if (innerWidth !== ow) { ow = innerWidth; render(); } });
  const want = pages.findIndex(q => '#' + q.p.name.toLowerCase() === location.hash); go(Math.max(0, want));
}
