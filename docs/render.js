// スライドの図を描く。データは文字列として扱い、HTMLとしては解釈しない。
const NS = 'http://www.w3.org/2000/svg';
export const h = (tag, cls, ...kids) => {
  const e = document.createElement(tag); if (cls) e.className = cls;
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k); return e;
};
const sv = (tag, at = {}, ...kids) => {
  const e = document.createElementNS(NS, tag);
  for (const k in at) if (at[k] != null) e.setAttribute(k, at[k]);
  e.append(...kids.filter(k => k != null)); return e;
};
const step = (e, s) => { if (s > 1) e.dataset.s = s; return e; };
const tone = t => ['key', 'hot', 'cool', 'warm', 'dim'].includes(t) ? ' t-' + t : '';

// ---- 文字の装飾: **重要** !!決め手!! _{下付き} ^{上付き} \f{分子}{分母} \r{根号の中} 改行
export function rich(src) {
  const f = document.createDocumentFragment(); let i = 0, buf = ''; const s = String(src ?? '');
  const flush = () => { if (buf) f.append(buf); buf = ''; };
  const brace = p => { let d = 0; for (let j = p; j < s.length; j++) { if (s[j] === '{') d++; if (s[j] === '}' && !--d) return j; } return -1; };
  const wrap = (cls, inner, tag = 'span') => { flush(); f.append(h(tag, cls, rich(inner))); };
  while (i < s.length) {
    const two = s.slice(i, i + 2); let j;
    if ((two === '**' || two === '!!') && (j = s.indexOf(two, i + 2)) > 0) { wrap(two === '**' ? 'key' : 'hot', s.slice(i + 2, j), 'b'); i = j + 2; continue; }
    if ((two === '_{' || two === '^{') && (j = brace(i + 1)) > 0) { wrap('', s.slice(i + 2, j), two[0] === '_' ? 'sub' : 'sup'); i = j + 1; continue; }
    if (two === '\\f' && s[i + 2] === '{') {
      const a = brace(i + 2), b = s[a + 1] === '{' ? brace(a + 1) : -1;
      if (b > 0) { flush(); f.append(h('span', 'frac', h('span', '', rich(s.slice(i + 3, a))), h('span', '', rich(s.slice(a + 2, b))))); i = b + 1; continue; }
    }
    if (two === '\\r' && s[i + 2] === '{' && (j = brace(i + 2)) > 0) { flush(); f.append('√', h('span', 'root', rich(s.slice(i + 3, j)))); i = j + 1; continue; }
    if (s[i] === '\n') { flush(); f.append(h('br')); i++; continue; }
    buf += s[i++];
  }
  flush(); return f;
}

// ---- SVG文字列は、許可した要素と属性だけを使って作り直す
const TAGS = new Set(['svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan']);
const ATTR = new Set('viewBox x y x1 y1 x2 y2 cx cy r rx ry d points width height transform fill stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray opacity fill-opacity font-size font-weight text-anchor dominant-baseline dx dy class data-s data-until data-move'.split(' '));
export function safeSvg(src) {
  const doc = new DOMParser().parseFromString(src.includes('xmlns') ? src : src.replace('<svg', `<svg xmlns="${NS}"`), 'image/svg+xml');
  if (doc.querySelector('parsererror')) throw new Error('SVGの書式エラー: ' + doc.querySelector('parsererror').textContent.slice(0, 200));
  const copy = n => {
    if (n.nodeType === 3) return document.createTextNode(n.data);
    if (n.nodeType !== 1 || !TAGS.has(n.localName)) return null;
    const e = document.createElementNS(NS, n.localName);
    for (const a of n.attributes) if (ATTR.has(a.name) && !/url|javascript|expression/i.test(a.value)) e.setAttribute(a.name, a.value);
    const mv = /^(-?[\d.]+)[ ,]+(-?[\d.]+)$/.exec(n.getAttribute('data-move') || '');
    if (mv) { e.style.setProperty('--mx', mv[1] + 'px'); e.style.setProperty('--my', mv[2] + 'px'); }
    if (e.classList.contains('draw')) e.setAttribute('pathLength', 1);
    e.append(...[...n.childNodes].map(copy).filter(Boolean)); return e;
  };
  return copy(doc.documentElement);
}
const box = (x, y, w, hh) => `${x} ${y} ${w} ${hh}`;
const TONE = { key: '#ffd95a', hot: '#ff9fb0', cool: '#8fd6ff', warm: '#ffb780', dim: '#9dbdb0' };
const col = t => TONE[t] || '#f4f6ef';
const label = (x, y, t, at = {}) => {
  const e = sv('text', { x, y, class: 'halo', 'text-anchor': 'middle', 'font-size': 16, fill: '#f4f6ef', ...at });
  String(t).split('\n').forEach((l, i) => e.append(sv('tspan', { x, dy: i ? '1.2em' : 0 }, l))); return e;
};
function arrow(pts, t, s, cls = '') {
  const [a, b] = pts.slice(-2), g = Math.atan2(b[1] - a[1], b[0] - a[0]), c = col(t), L = 9;
  let d = 'M' + pts[0]; // 3点なら曲線、それ以外は折れ線
  d += pts.length === 3 ? `Q${pts[1]} ${pts[2]}` : pts.slice(1).map(p => 'L' + p).join('');
  const head = [b, [b[0] - L * Math.cos(g - .5), b[1] - L * Math.sin(g - .5)], [b[0] - L * Math.cos(g + .5), b[1] - L * Math.sin(g + .5)]];
  return step(sv('g', {}, sv('path', { d, fill: 'none', stroke: c, 'stroke-width': 3, 'stroke-linecap': 'round', class: cls || 'draw', pathLength: cls ? null : 1 }), sv('polygon', { points: head.join(' '), fill: c, stroke: c })), s);
}

const KINDS = {
  svg: d => h('div', 'fig', safeSvg(d.svg)),

  compare(d) {
    const n = d.cols.length, t = h('div', 'cmp'); t.style.setProperty('--n', n);
    t.append(h('div', 'c0'), ...d.cols.map(c => h('div', 'ch' + tone(c.tone), rich(c.h))));
    for (const r of d.rows) t.append(step(h('div', 'cl', rich(r.label)), r.s), ...r.cells.map((c, i) => step(h('div', 'cc' + tone(d.cols[i].tone), h('span', 'cc-text', rich(c))), r.s)));
    return t;
  },

  flow(d) {
    const t = h('div', 'flow');
    d.nodes.forEach((n, i) => {
      if (i) t.append(step(h('div', 'ar', h('i'), n.arrow ? h('span', '', rich(n.arrow)) : null), n.s));
      t.append(step(h('div', 'nd' + tone(n.tone), h('strong', '', rich(n.t)), n.sub ? h('small', '', rich(n.sub)) : null), n.s));
    });
    return t;
  },

  timeline(d) {
    return h('ol', 'tl', d.events.map(e => step(h('li', 'ev' + tone(e.tone), h('time', '', String(e.y)), h('div', '', h('strong', '', rich(e.t)), e.status ? h('em', 'st', rich(e.status)) : null, e.sub ? h('small', '', rich(e.sub)) : null)), e.s)));
  },

  calc(d) {
    return h('div', 'calc', d.given?.length ? h('div', 'given', d.given.map(g => h('div', '', rich(g)))) : null,
      d.lines.map(l => step(h('div', 'ln' + tone(l.tone), h('div', 'f', rich(l.f)), l.note ? h('small', '', rich(l.note)) : null), l.s)));
  },

  clue(d) {
    return h('div', 'clue', d.items.map(x => step(h('div', 'cu', h('div', 'see', rich(x.see)), h('div', 'thk', rich(x.think))), x.s)));
  },

  // 本文: "… [[2|この部分]] …" は手順2で光る
  passage(d) {
    const p = h('p', 'hon'); let m, last = 0; const re = /\[\[(\d+)\|([^\]]*)\]\]/g;
    while ((m = re.exec(d.text))) { p.append(rich(d.text.slice(last, m.index))); const k = h('mark', '', rich(m[2])); k.dataset.lit = m[1]; p.append(k); last = re.lastIndex; }
    p.append(rich(d.text.slice(last)));
    return h('div', 'psg', p, (d.notes || []).map(n => step(h('div', 'pn' + tone(n.tone), rich(n.t)), n.s)));
  },

  map(d) {
    let [w, s, e, n] = d.view; const W = 400, k = W / (e - w), mid = Math.cos((s + n) / 2 * Math.PI / 180), ky = k / Math.max(.45, mid), lack = 270 / ky - (n - s);
    if (lack > 0) { s = Math.max(-80, s - lack / 2); n = Math.min(84, n + lack / 2); } // 横長すぎる地図は南北を広げて大きく見せる
    const H = (n - s) * ky;
    const P = ([x, y]) => [+((x - w) * k).toFixed(1), +((n - y) * ky).toFixed(1)];
    const g = sv('svg', { viewBox: box(0, 0, W, H.toFixed(0)), class: 'map' }); g.style.maxWidth = `calc((100dvh - 300px) * ${(W / H).toFixed(3)})`; g.append(sv('rect', { width: W, height: H, class: 'sea' }));
    const areas = new Map((d.areas || []).map(a => [a.name, a]));
    for (const [name, rings] of window.WORLD || []) for (const off of e > 180 ? [0, 360] : w < -180 ? [0, -360] : [0]) {
      let path = '';
      for (const r of rings) {
        let a = 1e9, b = -1e9, c = 1e9, q = -1e9; for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); b = Math.max(b, r[i]); c = Math.min(c, r[i + 1]); q = Math.max(q, r[i + 1]); }
        if (b + off < w || a + off > e || q < s || c > n) continue;
        for (let i = 0; i < r.length; i += 2) path += (i ? 'L' : 'M') + P([r[i] + off, r[i + 1]]); path += 'Z';
      }
      if (!path) continue; g.append(sv('path', { d: path, class: 'land' }));
      const A = areas.get(name); if (A) g.append(step(sv('path', { d: path, fill: col(A.tone), 'fill-opacity': .75, stroke: col(A.tone), class: 'pop0' }), A.s));
    }
    for (const lat of d.lats || []) g.append(sv('line', { x1: 0, x2: W, y1: P([w, lat])[1], y2: P([w, lat])[1], stroke: '#9dbdb0', 'stroke-dasharray': '3 4' }), label(4, P([w, lat])[1] - 4, lat ? `${lat > 0 ? '北緯' : '南緯'}${Math.abs(lat)}°` : '赤道', { 'text-anchor': 'start', 'font-size': 13, fill: '#c9dbd1' }));
    for (const z of d.zones || []) { const q = z.poly.map(P); g.append(step(sv('g', {}, sv('polygon', { points: q.join(' '), fill: col(z.tone), 'fill-opacity': .4, stroke: col(z.tone), 'stroke-linejoin': 'round', class: 'pop0' }), z.t ? label(q.reduce((a, b) => a + b[0], 0) / q.length, q.reduce((a, b) => a + b[1], 0) / q.length + 4, z.t) : null), z.s)); }
    for (const a of d.arrows || []) { const q = a.pts.map(P), m = q[q.length >> 1]; const o = arrow(q, a.tone, a.s, a.flow ? 'stream' : ''); if (a.t) o.append(label(m[0] + (a.dx || 0), m[1] - 10 + (a.dy || 0), a.t, { fill: col(a.tone) })); g.append(o); }
    for (const p of d.points || []) { const [x, y] = P(p.at); g.append(step(sv('g', {}, sv('circle', { cx: x, cy: y, r: 5, fill: col(p.tone), stroke: '#17382f', class: 'dot' }), label(x + (p.dx || 0), y - 10 + (p.dy || 0), p.t, { fill: col(p.tone) })), p.s)); }
    return h('div', 'fig', g);
  },

  // 棒・折れ線
  chart(d) {
    const W = 400, H = 270, L = 44, R = 12, T = 26, B = 38, all = d.series.flatMap(s => s.y).filter(v => v != null);
    const lo = d.min ?? Math.min(0, ...all), hi0 = d.max ?? Math.max(...all), raw = (hi0 - lo) / 4, mag = 10 ** Math.floor(Math.log10(raw || 1)), inc = [1, 2, 2.5, 5, 10].map(v => v * mag).find(v => v >= raw) || 1;
    const hi = d.max ?? lo + inc * Math.ceil((hi0 - lo) / inc), Y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo)), n = d.x.length, sw = (W - L - R) / n;
    const g = sv('svg', { viewBox: box(0, 0, W, H) });
    for (let v = lo; v <= hi + 1e-9; v += inc) g.append(sv('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: '#4c7566', 'stroke-width': 1 }), label(L - 6, Y(v) + 4, +v.toFixed(4), { 'text-anchor': 'end', 'font-size': 14, fill: '#c9dbd1' }));
    if (d.unit) g.append(label(L, 16, d.unit, { 'text-anchor': 'start', 'font-size': 14, fill: '#c9dbd1' }));
    d.x.forEach((x, i) => g.append(label(L + sw * (i + .5), H - B + 17, x, { 'font-size': n > 7 ? 12 : 15 })));
    d.series.forEach((s, si) => {
      const c = col(s.tone), o = sv('g'), bars = (s.type || d.type) === 'bar', nb = d.series.filter(q => (q.type || d.type) === 'bar').length, bw = sw * .7 / Math.max(1, nb);
      if (bars) s.y.forEach((v, i) => { if (v == null) return; const x = L + sw * (i + .15) + bw * si; o.append(sv('rect', { x, width: Math.max(2, bw - 3), y: Math.min(Y(v), Y(0)), height: Math.max(1, Math.abs(Y(v) - Y(0))), fill: c, rx: 2, class: 'grow' })); if (d.values !== false && n * nb <= 9) o.append(label(x + bw / 2 - 1, Y(v) - 5, v, { 'font-size': 14, fill: c })); });
      else {
        const q = s.y.map((v, i) => v == null ? null : [+(L + sw * (i + .5)).toFixed(1), +Y(v).toFixed(1)]).filter(Boolean);
        o.append(sv('path', { d: 'M' + q.join('L'), fill: 'none', stroke: c, 'stroke-width': 3.5, 'stroke-linejoin': 'round', class: 'draw', pathLength: 1 }), ...q.map(p => sv('circle', { cx: p[0], cy: p[1], r: 4, fill: c })));
      }
      g.append(step(o, s.s));
    });
    const lg = d.series.length > 1 ? h('div', 'lg', d.series.map(s => { const e = h('span', tone(s.tone).trim(), s.name); return step(e, s.s); })) : null;
    return h('div', 'fig', lg, g);
  },
};
export const kinds = Object.keys(KINDS);

export function figure(kind, d) {
  if (!KINDS[kind]) throw new Error('知らない図の種類: ' + kind);
  return KINDS[kind](d);
}
// 手順 n までを表示する。いま現れた要素には now が付く
export function show(root, n) {
  root.querySelectorAll('[data-s], [data-until]').forEach(e => { const s = +(e.dataset.s ?? 1), u = +(e.dataset.until ?? Infinity), visible = s <= n && n <= u; e.classList.toggle('off', !visible); e.classList.toggle('now', visible && s === n && n > 1); });
  root.querySelectorAll('[data-lit]').forEach(e => { e.classList.toggle('lit', +e.dataset.lit <= n); e.classList.toggle('now', +e.dataset.lit === n); });
}
// 余白があれば文字を大きく、入り切らなければ小さくする（下限あり、残りはスクロール）
export function fit(area, body) {
  let z = 1.36; body.style.fontSize = z + 'em';
  while (z > .74 && (body.scrollHeight > area.clientHeight - 17 || body.scrollWidth > area.clientWidth - 31)) { z -= .04; body.style.fontSize = z + 'em'; }
  return z;
}

