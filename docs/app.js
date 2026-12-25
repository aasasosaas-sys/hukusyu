import { h, rich, figure, show, fit } from './render.js';
import { unlock, open } from './crypto.js';
import * as store from './store.js';

const $app = document.getElementById('app');
document.getElementById('fonts').media = 'all';
const A = { subj: ['国語', '数学', '英語'], B: ['理科基礎', '政経', '地理'] };
const EXAM = '2027-01-16';
const S = { key: null, priv: null, index: null, offline: false, day: null, results: {}, checked: 0, view: 'home', err: '' };

// ---- 日付はつねに日本時間で数える
const parts = (t = Date.now()) => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(t).map(p => [p.type, p.value]));
const today = () => { const p = parts(); return `${p.year}-${p.month}-${p.day}`; };
const mins = () => { const p = parts(); return p.hour * 60 + +p.minute; };
const dnum = d => Date.parse(d + 'T00:00:00Z') / 864e5;
const jp = d => { const [, m, x] = d.split('-').map(Number); return `${m}月${x}日`; };
const dow = d => '日月火水木金土'[new Date(d + 'T00:00:00Z').getUTCDay()];
const clock = t => { const p = parts(t); return `${+p.hour}:${p.minute}`; };

const btn = (t, cls, f, at = {}) => { const b = h('button', cls, t); b.type = 'button'; b.onclick = f; for (const k in at) b.setAttribute(k, at[k]); return b; };
let tt; const toast = t => { const e = document.getElementById('toast'); e.textContent = t; e.className = 'on'; clearTimeout(tt); tt = setTimeout(() => e.className = '', 3200); };
const paint = (...k) => { $app.replaceChildren(...k); scrollTo(0, 0); };

// ---- 読み込み。index.json を毎回取り直し、当日 → なければ最新の日付を開く
async function getJson(u) {
  const r = await fetch(`${u}?t=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`${u} ${r.status}`);
  return [await r.json(), r.headers.get('x-from-cache') === '1'];
}
async function loadDay(e) {
  const c = await store.get('days', e.date);
  if (c && c.hash === e.hash) return c.day;
  const [box] = await getJson(`data/${e.date}.enc.json`);
  const day = await open(S.priv, box);
  await store.put('days', e.date, { hash: e.hash, day }); return day;
}
let busy;
function refresh() {
  return busy ??= (async () => {
    try {
      const [ix, cached] = await getJson('data/index.json');
      S.offline = cached; S.index = ix.days.sort((a, b) => a.date < b.date ? 1 : -1); S.checked = Date.now(); S.err = '';
      const e = S.index.find(d => d.date <= today());
      if (e && (!S.day || S.day.date !== e.date || S.day._h !== e.hash)) { const d = await loadDay(e); S.day = { ...d, _h: e.hash }; }
      return true;
    } catch (x) { console.error(x); S.err = navigator.onLine === false ? 'オフラインです。' : '更新を確認できませんでした。'; return false; }
    finally { busy = null; }
  })();
}
async function tick() { if (!S.priv) return; const was = S.day?._h, d = S.shown; await refresh(); if (S.view === 'home' && (S.day?._h !== was || d !== stamp())) home(); }
const stamp = () => today() + (mins() >= 420 ? 'b' : 'a') + S.offline + S.err;
addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
addEventListener('online', tick); addEventListener('pageshow', e => e.persisted && tick());
setInterval(() => { if (!document.hidden && (S.day?.date !== today() || S.shown !== stamp())) tick(); }, 60000);

const res = d => S.results[d] ??= { date: d, attempts: [] };
// 実際に開いていた復習・テストの時間だけを加算（旧記録の時間は不明）。
let timing = null;
function startTimer(d) { stopTimer(); timing = { d, at: document.hidden ? null : performance.now() }; }
function pauseTimer() {
  if (!timing || timing.at == null) return;
  const { d, at } = timing; timing.at = null;
  const r = res(d); r.elapsedMs = (r.elapsedMs || 0) + Math.max(0, performance.now() - at); save(d);
}
function stopTimer() { pauseTimer(); timing = null; }
addEventListener('visibilitychange', () => { if (document.hidden) pauseTimer(); else if (timing && timing.at == null) timing.at = performance.now(); });
addEventListener('pagehide', pauseTimer);
const save = async d => { try { await store.put('results', d, S.results[d]); } catch (e) { toast('記録を保存できませんでした。端末の空き容量を確認してください。'); } };

// ---- 鍵画面
function lock(msg = '') {
  S.view = 'lock';
  const i = h('input'); Object.assign(i, { id: 'pass', type: 'password', autocomplete: 'current-password', autocapitalize: 'none', spellcheck: false, placeholder: '合言葉' });
  const m = h('p', 'msg', msg), b = btn('ひらく', 'go', null); b.type = 'submit';
  const f = h('form', 'lock', h('h1', '', '朝の黒板'), h('label', '', '合言葉を入れてください。この端末では最初の1回だけです。'), i, b, m); f.querySelector('label').htmlFor = 'pass';
  f.onsubmit = async e => { e.preventDefault(); b.disabled = true; m.textContent = '確認しています…'; if (!await enter(i.value)) { m.textContent = '合言葉が違います。もう一度入れてください。'; b.disabled = false; i.select(); } };
  paint(h('main', 'board full', f));
}
async function enter(pass) {
  try { S.priv = await unlock(S.key, pass); } catch { return false; }
  await store.put('kv', 'key', { pub: S.key.pub, priv: S.priv }); navigator.storage?.persist?.().catch(() => {});
  paint(h('p', 'boot', '今日の黒板を用意しています…')); await refresh(); home(); return true;
}

// ---- ホーム
const last = (d, id) => S.results[d]?.attempts.filter(a => a.qid === id).at(-1);
const wrongs = day => day.quiz.filter(q => { const a = last(day.date, q.id); return a && !a.ok; });
const first = (r, day) => day.quiz.map(q => r?.attempts.find(a => a.qid === q.id)).filter(Boolean);
function planCard() {
  const t = today(), d = S.day?.date === t ? S.day.plan : null, r = res(t), box = h('section', 'plan');
  box.append(h('h2', '', '今日の予想問題'), h('p', 'sub', '復習とは別に2セット'));
  if (mins() < 420) { box.append(h('p', 'wait', '毎朝7:00に表示します。')); return box; }
  const n = dnum(t), p = d || { a: { subject: A.subj[n % 3] }, b: { subject: A.B[n % 3] } };
  for (const k of ['a', 'b']) {
    const x = p[k], done = !!r.plan?.[k], b = h('button', 'set' + (done ? ' done' : ''), h('i'), h('span', '', h('strong', '', x.subject === '理科基礎' ? '生物基礎＋化学基礎' : x.subject), x.focus ? h('small', '', rich(x.focus)) : null, x.why ? h('small', 'why', rich(x.why)) : null));
    b.type = 'button'; b.setAttribute('aria-pressed', done); b.onclick = async () => { r.plan = { ...r.plan, [k]: !done }; await save(t); home(true); }; box.append(b);
  }
  if (!d) box.append(h('p', 'sub', '順番どおりの仮の割り当てです。今日の分ができると、弱点に合わせた内容に変わります。'));
  return box;
}
function home(keep) {
  stopTimer(); S.view = 'home'; S.shown = stamp(); const y = scrollY, t = today(), day = S.day, left = dnum(EXAM) - dnum(t);
  const hero = h('header', 'board hero');
  hero.append(h('div', 'bar', h('span', '', left > 0 ? `共通テストまで ${left}日` : left > -2 ? '共通テスト当日' : ''), btn('履歴', 'txt', history), btn('設定', 'txt', settings)));
  hero.append(h('h1', '', jp(t), h('small', '', `（${dow(t)}）`)));
  if (!day) hero.append(h('p', 'lead', S.err || '最初の復習を準備しています。'), btn('もう一度確認する', 'go', again));
  else {
    const old = day.date !== t, r = S.results[day.date], fin = r?.finishedAt;
    if (old) hero.append(h('p', 'note', (mins() < 340 ? '今日の分は5:40から作ります。' : mins() < 390 ? '今日の分を作っています。できると自動で切り替わります。' : '今日の分がまだ届いていません。1分ごとに確認しています。') + `下は${jp(day.date)}の内容です。`));
    hero.append(h('p', 'lead', rich(day.title)));
    hero.append(h('ul', 'today', day.topics.map(x => h('li', '', h('span', 'sj', x.subject), h('div', '', h('strong', '', rich(x.title)), h('small', '', rich(x.reason)))))));
    const w = wrongs(day);
    hero.append(h('div', 'acts',
      fin ? btn('スライドをもう一度', 'go alt', () => slides(day)) : btn(r?.pos ? '続きから' : `復習をはじめる（約${day.minutes || 20}分）`, 'go', () => slides(day, r?.pos)),
      r?.seen && !fin ? btn('確認テストへ', 'go alt', () => quiz(day)) : null,
      fin && w.length ? btn(`間違えた${w.length}問に再挑戦`, 'go', () => quiz(day, w)) : null));
    if (fin) { const f = first(r, day), ok = f.filter(a => a.ok).length; hero.append(h('p', 'score', `確認テスト ${ok}/${f.length}　`, w.length ? '' : ok === f.length ? '全問正解' : '間違えた問題も解き直し済み')); }
  }
  const foot = h('footer', 'foot', h('span', '', S.err || S.offline ? `${S.err}保存してある内容を表示しています。` : day ? `${jp(day.date)}分を${clock(day.generatedAt)}に作成・${clock(S.checked)}に確認` : ''), btn('最新を確認', 'txt', again));
  paint(hero, h('main', 'wrap', planCard(), stock(), foot)); if (keep) scrollTo(0, y);
}
async function again() { toast('確認しています…'); const ok = await refresh(); home(); toast(!ok ? S.err : S.offline ? 'つながらないため、保存分を表示しています。' : S.day?.date === today() ? '今日の内容が表示されています。' : '今日の分はまだ届いていません。'); }

// 過去日に間違えたまま、または迷って正解した問題
function stock() {
  const n = S.index?.filter(e => e.date !== S.day?.date && S.results[e.date]).reduce((a, e) => a + new Set(S.results[e.date].attempts.map(x => x.qid)).size - [...new Set(S.results[e.date].attempts.map(x => x.qid))].filter(q => { const l = last(e.date, q); return l.ok && !l.unsure; }).length, 0);
  if (!n) return null;
  return h('section', 'stock', h('h2', '', `まだ怪しい問題が${n}問`), h('p', 'sub', '前の日に間違えた、または迷った問題です。時間があるときにどうぞ。'), btn('まとめて解き直す', 'line', async () => {
    const out = []; for (const e of S.index) { if (e.date === S.day?.date || !S.results[e.date]) continue; try { const d = await loadDay(e); for (const q of d.quiz) { const l = last(e.date, q.id); if (l && (!l.ok || l.unsure)) out.push({ ...q, _d: e.date }); } } catch { } }
    out.length ? quiz(null, out.slice(0, 5)) : toast('問題を読み込めませんでした。');
  }));
}

// ---- スライド
function slides(day, from) {
  S.view = 'slides'; const list = day.topics.flatMap((t, ti) => t.slides.map(s => ({ ...s, topic: t, ti }))), r = res(day.date);
  let i = Math.min(from?.i || 0, list.length - 1), n = from?.n || 1, body; r.startedAt ??= Date.now(); startTimer(day.date);
  const segs = list.map(() => h('i')), subj = h('span', 'sj'), ttl = h('h1'), area = h('div', 'area'), cap = h('div', 'cap'), dots = h('span', 'dots');
  const back = btn('もどる', 'nav', () => go(-1)), next = btn('次へ', 'nav main', () => go(1));
  const root = h('main', 'board full deck', h('div', 'segs', segs), h('div', 'top', h('div', '', subj, ttl), btn('閉じる', 'txt', leave)), area, h('div', 'tray', cap, h('div', 'ctl', back, dots, next)));
  const draw = () => {
    const s = list[i]; subj.textContent = s.topic.subject; ttl.replaceChildren(rich(s.title));
    segs.forEach((e, k) => e.className = (k < i ? 'full' : k === i ? 'cur' : '') + (k && list[k].ti !== list[k - 1].ti ? ' gap' : ''));
    body = h('div', 'body k-' + s.kind, figure(s.kind, s.d)); show(body, n); /* 隠してから画面に出す。逆だと答えが一瞬見える */ area.replaceChildren(body); area.scrollTop = 0; step();
  };
  const step = () => {
    const s = list[i]; show(body, n); cap.replaceChildren(h('p', '', rich(s.steps[n - 1]))); cap.firstChild.className = 'in';
    segs[i].style.setProperty('--p', n / s.steps.length); dots.textContent = `${n} / ${s.steps.length}`;
    back.disabled = !i && n === 1; next.textContent = i === list.length - 1 && n === s.steps.length ? '確認テストへ' : '次へ'; fit(area, body);
    const nw = body.querySelector('.now'); if (nw && area.scrollHeight > area.clientHeight + 4) nw.scrollIntoView({ block: 'center', behavior: 'smooth' });
    r.pos = { i, n }; clearTimeout(step.t); step.t = setTimeout(() => save(day.date), 500);
  };
  const go = d => {
    const len = list[i].steps.length;
    if (d > 0) { if (n < len) { n++; return step(); } if (i < list.length - 1) { i++; n = 1; return draw(); } r.seen = Date.now(); delete r.pos; clearTimeout(step.t); save(day.date); off(); return quiz(day); }
    if (n > 1) { n--; return step(); } if (i) { i--; n = list[i].steps.length; draw(); }
  };
  const key = e => { if (e.key === 'ArrowRight' || (e.key === ' ' && e.target.tagName !== 'BUTTON')) { e.preventDefault(); go(1); } else if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'Escape') leave(); };
  const rs = () => fit(area, body); let x0, y0;
  area.addEventListener('pointerdown', e => { x0 = e.clientX; y0 = e.clientY; });
  area.addEventListener('pointerup', e => { const dx = e.clientX - x0, dy = e.clientY - y0; if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) go(dx < 0 ? 1 : -1); else if (Math.hypot(dx, dy) < 8) go(e.clientX < innerWidth * .28 ? -1 : 1); });
  const off = () => { removeEventListener('keydown', key); removeEventListener('resize', rs); };
  function leave() { off(); save(day.date); home(); }
  addEventListener('keydown', key); addEventListener('resize', rs); paint(root); draw(); document.fonts?.ready.then(rs);
}

// ---- 確認テスト。qs を渡すと、その問題だけを別パターンで出す
function quiz(day, qs) {
  S.view = 'quiz'; const retry = !!qs, list = qs || day.quiz, log = []; let i = 0;
  const ask = () => {
    const q = list[i], dt = q._d || day.date, r = res(dt); if (timing?.d !== dt) startTimer(dt); const tries = r.attempts.filter(a => a.qid === q.id).length, alt = retry && q.alt && tries % 2 === 1, v = alt ? q.alt : q;
    let unsure = false, pick = null; const tp = day?.topics.find(t => t.id === q.topic);
    const u = btn('迷っている', 'unsure', () => { unsure = !unsure; u.setAttribute('aria-pressed', unsure); }, { 'aria-pressed': 'false' });
    const out = h('div', 'out'), cs = v.choices.map((c, k) => btn('', 'ch', () => ans(k)));
    cs.forEach((b, k) => b.append(h('b', '', '①②③④⑤⑥⑦⑧'[k]), h('span', '', rich(v.choices[k]))));
    const fg = v.fig ? h('div', 'body board qfig k-' + v.fig.kind, figure(v.fig.kind, v.fig.d)) : null; if (fg) show(fg, 99);
    const ans = async k => {
      if (pick != null) return; pick = k; const ok = k === v.answer; log.push({ q, v, k, ok, unsure });
      cs.forEach((b, j) => { b.disabled = true; if (j === v.answer) b.classList.add('ok'); else if (j === k) b.classList.add('ng'); if (v.notes?.[j]) b.lastChild.append(h('small', '', rich(v.notes[j]))); }); u.remove();
      out.append(h('h2', ok ? 'good' : 'bad', ok ? (unsure ? '正解。迷った点を確かめよう' : '正解') : `不正解。正しいのは${'①②③④⑤⑥⑦⑧'[v.answer]}`), h('p', '', rich(v.why)), v.hint ? h('p', 'hint', h('strong', '', '初見で気づく手がかり'), rich(v.hint)) : null, btn(i < list.length - 1 ? '次の問題' : '結果を見る', 'go', () => { i++; i < list.length ? ask() : end(); }));
      r.attempts.push({ qid: q.id, alt, retry, choice: k, ok, unsure, at: Date.now() }); if (!retry && i === list.length - 1) r.finishedAt = Date.now(); out.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); await save(dt);
    };
    paint(h('main', 'wrap quiz', h('div', 'bar', h('span', '', `${retry ? '再挑戦' : '確認テスト'} ${i + 1} / ${list.length}`), btn('閉じる', 'txt', home)), h('div', 'prog', list.map((_, k) => h('i', k < i ? 'full' : k === i ? 'cur' : ''))),
      tp ? h('p', 'sub', `${tp.subject}・`, rich(tp.title)) : null, alt ? h('p', 'sub', '同じ知識を、別の聞き方で確かめます。') : null, h('div', 'stem', rich(v.stem)), fg, h('div', 'chs', cs), u, out)); if (fg) fg.style.fontSize = '';
  };
  const end = () => {
    stopTimer(); const ng = log.filter(l => !l.ok), ok = log.length - ng.length;
    paint(h('main', 'wrap quiz', h('div', 'board result', h('p', 'big', `${ok}`, h('small', '', ` / ${log.length}問`)), h('p', '', ng.length ? '間違えた問題だけ、聞き方を変えてもう一度。' : log.some(l => l.unsure) ? '全問正解。迷った問題は後日の解き直しに残しました。' : '全問正解。今日の復習は終わりです。')),
      h('ul', 'rl', log.map(l => h('li', l.ok ? 'ok' : 'ng', h('b', '', l.ok ? '○' : '×'), h('span', '', rich(l.v.stem.split('\n')[0]))))),
      ng.length ? btn(`間違えた${ng.length}問に再挑戦`, 'go', () => quiz(day, ng.map(l => l.q))) : null, btn('結果をコピー', 'line', () => copyResults(day, list)), btn('ホームへ', ng.length ? 'line' : 'go', home)));
  };
  ask();
}

// 1行・手動コピーのみ。問題文や氏名などは含めない。
async function copyResults(day, list) {
  try {
    const dates = [...new Set(list.map(q => q._d || day?.date))];
    const days = [];
    for (const date of dates) {
      const d = day?.date === date ? day : await loadDay(S.index.find(e => e.date === date));
      const r = res(date);
      const items = d.quiz.flatMap(q => {
        const a = r.attempts.filter(x => x.qid === q.id), main = a.filter(x => !x.alt), alt = a.filter(x => x.alt);
        if (!a.length) return [];
        return [{ id: q.id, q: d.topics.find(t => t.id === q.topic)?.q || [],
          ok: main[0]?.ok ?? null, unsure: a.some(x => x.unsure), alt: alt.at(-1)?.ok ?? null }];
      });
      days.push({ date, sec: Number.isFinite(r.elapsedMs) ? Math.round(r.elapsedMs / 1000) : null, items });
    }
    const line = 'KOKUBAN1 ' + JSON.stringify(days);
    try { await navigator.clipboard.writeText(line); toast('結果をコピーしました'); }
    catch {
      const field = h('textarea', 'copy-result'); field.readOnly = true; field.value = line; field.setAttribute('aria-label', 'コピーする結果');
      document.querySelector('.copy-result')?.remove(); $app.querySelector('main').append(field); field.focus(); field.select(); toast('自動コピーできないため、選択した行をコピーしてください。');
    }
  } catch { toast('結果を読み込めませんでした。'); }
}

// ---- 履歴
async function history() {
  S.view = 'history'; const ul = h('ul', 'hist'), dates = [...new Set([...(S.index || []).filter(e => e.date <= today()).map(e => e.date), ...Object.keys(S.results).filter(d => S.results[d].attempts.length)])].sort().reverse();
  paint(h('main', 'wrap', h('div', 'bar', h('h1', '', '復習の履歴'), btn('閉じる', 'txt', home)), dates.length ? ul : h('p', 'sub', 'まだ記録がありません。')));
  for (const d of dates) {
    const li = h('li', '', h('div', 'hd', h('strong', '', `${jp(d)}（${dow(d)}）`))); ul.append(li);
    const e = S.index?.find(x => x.date === d); let day; try { if (e) day = await loadDay(e); } catch { }
    if (S.view !== 'history') return; const r = S.results[d];
    if (!day) { li.append(h('p', 'sub', '内容を読み込めませんでした。')); continue; }
    const f = first(r, day), ok = f.filter(a => a.ok).length, w = wrongs(day);
    li.firstChild.append(h('span', f.length ? 'pt' : 'pt none', f.length ? `${ok}/${day.quiz.length}` : r?.seen ? 'スライドのみ' : '未受験'));
    if (f.length) li.append(h('div', 'marks', day.quiz.map(q => { const a = r.attempts.find(z => z.qid === q.id), l = last(d, q.id); return h('i', !a ? '' : a.ok ? (a.unsure ? 'un' : 'ok') : l.ok ? 'fix' : 'ng'); })));
    li.append(h('p', 'sub', day.topics.map(t => t.subject).filter((x, i, a) => a.indexOf(x) === i).join('・') + '　', rich(day.title)), h('div', 'row', btn('スライド', 'line', () => slides(day)), btn(f.length ? 'テストをもう一度' : '確認テスト', 'line', () => quiz(day, f.length ? day.quiz : null)), w.length ? btn(`間違い${w.length}問`, 'line', () => quiz(day, w)) : null, f.length ? btn('結果をコピー', 'line', () => copyResults(day, day.quiz)) : null));
  }
  if (dates.length && S.view === 'history') ul.after(h('p', 'legend', [['ok', '正解'], ['un', '迷って正解'], ['fix', '解き直して正解'], ['ng', 'まだ不正解']].map(([c, t]) => h('span', '', h('i', c), t))));
}

// ---- 設定
function settings() {
  S.view = 'settings'; const file = h('input'); file.type = 'file'; file.accept = '.json,application/json'; file.hidden = true; file.id = 'imp';
  file.onchange = async () => {
    try {
      const d = JSON.parse(await file.files[0].text()); if (d.app !== 'kokuban') throw 0; let n = 0;
      for (const [k, v] of Object.entries(d.results)) { if (!/^\d{4}-\d\d-\d\d$/.test(k) || !Array.isArray(v.attempts)) continue; const m = res(k), seen = new Set(m.attempts.map(a => a.qid + a.at)); m.attempts = [...m.attempts, ...v.attempts.filter(a => !seen.has(a.qid + a.at))].sort((a, b) => a.at - b.at); if (Number.isFinite(v.elapsedMs)) m.elapsedMs = Math.max(m.elapsedMs || 0, v.elapsedMs); m.finishedAt ??= v.finishedAt; m.seen ??= v.seen; m.plan = { ...v.plan, ...m.plan }; await save(k); n++; }
      toast(`${n}日分の記録を取り込みました。`);
    } catch { toast('このアプリの記録ファイルではないようです。'); }
  };
  paint(h('main', 'wrap', h('div', 'bar', h('h1', '', '設定'), btn('閉じる', 'txt', home)),
    h('section', '', h('h2', '', 'ホーム画面に追加'), h('p', '', 'Android：Chromeのメニューから「ホーム画面に追加」または「アプリをインストール」。'), h('p', '', 'iPhone：Safariの共有ボタンから「ホーム画面に追加」。'), S.install ? btn('この端末に追加する', 'go', async () => { S.install.prompt(); await S.install.userChoice; S.install = null; settings(); }) : null),
    h('section', '', h('h2', '', '記録の引っ越し'), h('p', '', 'テスト結果はこの端末の中だけに保存します。別の端末でも見たいときは、書き出したファイルを相手の端末で取り込んでください。'), h('div', 'row', btn('記録を書き出す', 'line', () => { const a = h('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'kokuban', results: S.results })], { type: 'application/json' })); a.download = `復習記録_${today()}.json`; a.click(); }), btn('記録を取り込む', 'line', () => file.click()), file)),
    h('section', '', h('h2', '', 'この端末をロックする'), h('p', '', '次に開くとき、合言葉が必要になります。テストの記録は消えません。'), btn('ロックする', 'line', async () => { await store.del('kv', 'key'); for (const k of Object.keys(await store.all('days'))) await store.del('days', k); S.priv = S.day = S.index = null; lock(); }))));
}
addEventListener('beforeinstallprompt', e => { e.preventDefault(); S.install = e; });

// ---- 起動
(async () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(console.error);
  try {
    const m = /^#k=(.+)/.exec(location.hash); if (m) window.history.replaceState(null, '', location.pathname);
    const [saved, results] = await Promise.all([store.get('kv', 'key'), store.all('results')]); S.results = results;
    try { [S.key] = await getJson('data/key.json'); } catch (e) { if (!saved) throw e; S.key = { pub: saved.pub }; }
    if (m && await enter(decodeURIComponent(m[1]))) return;
    if (!saved || saved.pub !== S.key.pub) return lock(m ? 'リンクの合言葉が違います。' : '');
    S.priv = saved.priv; await refresh(); home();
  } catch (e) { console.error(e); paint(h('main', 'board full', h('div', 'lock', h('h1', '', '開けませんでした'), h('p', '', '通信を確認して、もう一度読み込んでください。'), btn('読み込み直す', 'go', () => location.reload())))); }
})();

