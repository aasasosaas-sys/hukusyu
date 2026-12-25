// 検証 → 暗号化 → 目次の更新
// node kit/build.mjs work/day.json [--check] [--date YYYY-MM-DD]
import fs from 'fs'; import crypto from 'crypto'; import { seal } from '../docs/crypto.js';
const KINDS = ['svg', 'compare', 'flow', 'timeline', 'calc', 'clue', 'passage', 'map', 'chart'];
const SA = ['国語', '数学', '英語'], SB = ['理科基礎', '政経', '地理'];
export function validate(d, date) {
  const E = [], W = []; const need = (c, m) => c || E.push(m);
  need(d.date === date, `date が ${date} ではない: ${d.date}`); need(d.title, 'title が無い');
  need(d.topics?.length >= 2 && d.topics.length <= 5, 'topics は2〜5個（通常3〜4）');
  const slides = (d.topics || []).flatMap(t => t.slides || []), ids = new Set();
  need(slides.length >= (d.topics?.length === 2 ? 6 : 8) && slides.length <= 14, `スライドは通常8〜14枚、短縮時6枚以上（今 ${slides.length}枚）`);
  const fig = (at, k, v, n) => {
    if (!KINDS.includes(k)) return E.push(`${at}: 図の種類 ${k}`); if (!v) return E.push(`${at}: d が無い`);
    if (k === 'svg') { need(/<svg[^>]*viewBox=/.test(v.svg || ''), `${at}: svg に viewBox が無い`); need(!/<(style|image|foreignObject|script|marker|defs|use)/.test(v.svg), `${at}: 使えないSVG要素`); }
    const ends = [], starts = [];
    if (k === 'svg') for (const [tag] of (v.svg || '').matchAll(/<[^!?/][^>]*>/g)) {
      const attrs = {};
      for (const [, key, raw] of tag.matchAll(/\b(data-s|data-until)\s*=\s*([\"'][^\"']*[\"']|[^\s>]+)/g)) {
        const val = raw.slice(1, -1);
        need(/^[\"']\d+[\"']$/.test(raw) && +val >= 1, `${at}: ${key} は1以上の整数`); attrs[key] = +val;
        if (n) need(+val <= n, `${at}: ${key} が手順数を超える`);
      }
      if (attrs['data-s'] != null) starts.push(attrs['data-s']);
      if (attrs['data-until'] != null) { ends.push(attrs['data-until']); need((attrs['data-s'] ?? 1) <= attrs['data-until'], `${at}: data-s > data-until`); }
    }
    const str = JSON.stringify(v), ss = [...str.matchAll(/"s":(\d+)/g), ...str.matchAll(/\[\[(\d+)\|/g)].map(m => +m[1]).concat(starts);
    if (n) { for (const s of ss) if (s > n) E.push(`${at}: 手順${s}の要素があるが steps は${n}個`); if (n > 1 && !ss.some(s => s > 1) && !ends.some(u => u < n)) W.push(`${at}: 手順を進めても図が変化しない`); }
    need(!/"s":|data-s/.test(str) || ss.length, `${at}: s は数値で書く`);
  };
  for (const t of d.topics || []) {
    need(t.id && !ids.has(t.id), `topic id ${t.id}`); ids.add(t.id); need(t.subject && t.title && t.reason, `${t.id}: subject/title/reason`);
    need(t.q?.length && t.q.every(q => /^Q\d+$/.test(q)), `${t.id}: q は根拠の問題ID（Q123）の配列`);
    (t.slides || []).forEach((s, i) => { const at = `${t.id}-${i + 1}`; need(s.title && s.steps?.length >= 1 && s.steps.length <= 7, `${at}: title と steps(1〜7)`); (s.steps || []).forEach((c, k) => { if (c.replace(/[*!{}\\_^]/g, '').length > 95) W.push(`${at}: 手順${k + 1}の説明が長い(${c.length}字)`); }); fig(at, s.kind, s.d, s.steps?.length); });
  }
  if (!slides.some(s => s.kind === 'clue')) W.push('初見問題での手がかり（clue）が1枚も無い');
  if (slides.filter(s => ['svg', 'map', 'chart'].includes(s.kind)).length < 3) W.push('図解（svg/map/chart）が3枚未満');
  need(d.quiz?.length >= 3 && d.quiz.length <= 5, '確認問題は3〜5問'); const qi = new Set();
  const one = (at, q) => { need(q.stem && q.why, `${at}: stem/why`); need(q.choices?.length >= 3 && q.choices.length <= 6, `${at}: 選択肢は3〜6個`); need(new Set(q.choices).size === q.choices?.length, `${at}: 選択肢が重複`); need(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.choices?.length, `${at}: answer は0始まりの番号`); need(q.notes?.length === q.choices?.length, `${at}: notes は選択肢と同数`); if (q.fig) fig(at, q.fig.kind, q.fig.d); };
  for (const q of d.quiz || []) { need(q.id && !qi.has(q.id), `quiz id ${q.id}`); qi.add(q.id); need(ids.has(q.topic), `${q.id}: topic ${q.topic} が無い`); one(q.id, q); need(q.alt, `${q.id}: 別パターン alt が無い`); if (q.alt) one(q.id + '-alt', q.alt); }
  if (new Set((d.quiz || []).map(q => q.answer)).size < 2) W.push('正解の番号が全部同じ');
  need(SA.includes(d.plan?.a?.subject) && SB.includes(d.plan?.b?.subject), `plan は a:${SA}、b:${SB} から1つずつ`);
  need(d.plan?.a?.focus && d.plan?.a?.why && d.plan?.b?.focus && d.plan?.b?.why, 'plan の focus と why');
  return { E, W };
}
// .json でも、export default する .mjs でもよい（SVGや \\f{}{} は String.raw が書きやすい）
export const load = async p => p.endsWith('.json') ? JSON.parse(fs.readFileSync(p, 'utf8')) : structuredClone((await import(new URL(p, `file://${process.cwd()}/`))).default);
export const jst = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
if (process.argv[1]?.endsWith('build.mjs')) {
  const [src, ...o] = process.argv.slice(2), date = o.includes('--date') ? o[o.indexOf('--date') + 1] : jst();
  const d = await load(src), { E, W } = validate(d, date);
  W.forEach(w => console.log('注意:', w)); if (E.length) { E.forEach(e => console.log('誤り:', e)); process.exit(1); }
  if (o.includes('--check')) { console.log('検証OK'); process.exit(0); }
  d.generatedAt = Date.now(); d.minutes ??= 20;
  const D = new URL('../docs/data/', import.meta.url).pathname, rd = (f, z) => fs.existsSync(D + f) ? JSON.parse(fs.readFileSync(D + f)) : z;
  const txt = JSON.stringify(await seal(rd('key.json'), d)); fs.writeFileSync(`${D}${date}.enc.json`, txt);
  const ix = rd('index.json', { days: [] }); ix.days = [...ix.days.filter(x => x.date !== date), { date, hash: crypto.createHash('sha256').update(txt).digest('hex').slice(0, 16) }].sort((a, b) => a.date < b.date ? -1 : 1); ix.updatedAt = d.generatedAt;
  fs.writeFileSync(D + 'index.json', JSON.stringify(ix));
  // 次回以降の間隔調整に使う。公開されるので問題IDと科目の番号だけ
  const L = rd('ledger.json', []).filter(x => x.date !== date); L.push({ date, t: d.topics.map(t => t.q), plan: [SA.indexOf(d.plan.a.subject), SB.indexOf(d.plan.b.subject)] }); L.sort((a, b) => a.date < b.date ? -1 : 1);
  fs.writeFileSync(D + 'ledger.json', JSON.stringify(L)); console.log(`作成: ${date}（${(txt.length / 1024).toFixed(0)}KB、暗号化済み）`);
}

