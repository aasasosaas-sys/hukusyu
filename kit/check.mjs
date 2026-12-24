// 本番と同じアプリを試験用の鍵で動かし、スマホとPCの画面で最初から最後まで操作する。
// node kit/check.mjs work/day.json → work/shots/*.png と合否
import fs from 'fs'; import http from 'http'; import path from 'path'; import { createRequire } from 'module';
import { makeKeys, seal } from '../docs/crypto.js'; import { jst, load } from './build.mjs';
let pw; try { pw = createRequire(import.meta.url)('playwright'); } catch { pw = createRequire('/usr/lib/node_modules/')('playwright'); }
const root = new URL('..', import.meta.url).pathname, shots = root + 'work/shots';
const day = await load(process.argv[2]); day.date ??= jst(); day.generatedAt = Date.now(); day.minutes ??= 20;
fs.rmSync(shots, { recursive: true, force: true }); fs.mkdirSync(shots, { recursive: true });
const keys = await makeKeys('test-test-test-test'), T = day.date, prev = new Date(Date.parse(T) - 864e5).toISOString().slice(0, 10);
const bad = [], ok = (c, m) => { console.log((c ? '合格 ' : '失敗 ') + m); if (!c) bad.push(m); };
const b = await pw.chromium.launch(), at = h => new Date(`${T}T${h}+09:00`);
const slides = day.topics.flatMap(t => t.slides.map((s, i) => ({ ...s, at: `${t.id}-${i + 1}` })));
// 端末ごとに別の置き場とサーバーを使い、並列に試す
async function device(name, vp) {
  const site = `${root}work/site-${name}`; fs.rmSync(site, { recursive: true, force: true }); fs.cpSync(root + 'docs', site, { recursive: true });
  const put = async (days) => { fs.writeFileSync(site + '/data/index.json', JSON.stringify({ days: days.map(d => ({ date: d, hash: 'h' + d })) })); for (const d of days) fs.writeFileSync(`${site}/data/${d}.enc.json`, JSON.stringify(await seal(keys, { ...day, date: d }))); };
  fs.writeFileSync(site + '/data/key.json', JSON.stringify(keys));
  const TY = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
  const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(site, p); if (!f.startsWith(site) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TY[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f)); }).listen(0);
  await new Promise(r => srv.on('listening', r)); const url = `http://localhost:${srv.address().port}/`;
  await put([prev]); const cx = await b.newContext({ viewport: vp, hasTouch: name === 'phone', deviceScaleFactor: 1 }), p = await cx.newPage();
  p.on('pageerror', e => bad.push(`${name} エラー: ${e.message}`)); p.on('console', m => m.type() === 'error' && !/fonts\.g|Failed to load/.test(m.text()) && bad.push(`${name} console: ${m.text()}`));
  const click = t => p.getByRole('button', { name: t }).first().click(), txt = () => p.locator('#app').innerText();
  await p.clock.install({ time: at('05:30') }); await p.goto(url);
  await p.fill('#pass', 'wrong'); await click('ひらく'); await p.getByText('合言葉が違います').waitFor(); ok(true, `${name}: 違う合言葉では開かない`);
  await p.fill('#pass', 'TEST test-test test'); await click('ひらく'); await p.locator('.hero').waitFor();
  ok(/5:40から/.test(await txt()) && /7:00に表示/.test(await txt()), `${name}: 5:40前は前日分と案内、予想問題は7:00まで非表示`);
  await put([prev, T]); await p.clock.setFixedTime(at('07:01')); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))); await p.waitForFunction(() => !document.querySelector('.note'), null, { timeout: 8000 }).catch(() => { });
  const t = await txt(), sb = day.plan.b.subject === '理科基礎' ? '生物基礎＋化学基礎' : day.plan.b.subject;
  ok(!/内容です/.test(t) && t.includes(`${+T.slice(5, 7)}月${+T.slice(8)}日`), `${name}: 開いたままでも当日分に切り替わる`); ok(t.includes(day.plan.a.subject) && t.includes(sb), `${name}: 7:00以降に予想問題2セット`);
  await p.waitForTimeout(500); await p.screenshot({ path: `${shots}/${name}-00-home.png`, fullPage: true });
  await click(/復習をはじめる/);
  for (const [i, s] of slides.entries()) {
    for (let n = 1; n <= s.steps.length; n++) {
      const m = await p.evaluate(() => { const a = document.querySelector('.area'), r = a.getBoundingClientRect(); const out = []; for (const e of a.querySelectorAll('svg')) { const v = e.getBoundingClientRect(); for (const x of e.querySelectorAll('text')) { const c = x.getBoundingClientRect(); if (c.width && (c.left < v.left - 3 || c.right > v.right + 3 || c.top < v.top - 3 || c.bottom > v.bottom + 3)) out.push(x.textContent); if (c.width && !x.closest('.map') && c.height < 9) out.push('字が小さい:' + x.textContent); } const T = [...e.querySelectorAll('text')].filter(x => !x.closest('.off')).map(x => [x, x.getBoundingClientRect()]); for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const [A, B] = [T[i][1], T[j][1]], w = Math.min(A.right, B.right) - Math.max(A.left, B.left), h = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top); if (w > 4 && h > Math.min(A.height, B.height) * .35) out.push(`重なり:${T[i][0].textContent}×${T[j][0].textContent}`); } } return { over: a.scrollHeight - a.clientHeight, wide: a.scrollWidth - a.clientWidth, out }; });
      if (m.over > 2) console.log(`注意 ${name} ${s.at} 手順${n}: 縦に${m.over}pxはみ出す（スクロールになる）`); if (m.wide > 2) bad.push(`${name} ${s.at}: 横にはみ出す`); for (const o of new Set(m.out)) console.log(`注意 ${name} ${s.at} 手順${n}: ${o}`);
      if (n === s.steps.length) { await p.waitForTimeout(1250); await p.screenshot({ path: `${shots}/${name}-${String(i + 1).padStart(2, '0')}-${s.at}.png` }); }
      // 押した直後の1コマ目に、まだ出番でない答えが見えたり、読んでいる本文が消えたりしないか
      const flash = await p.evaluate(() => { document.querySelector('.nav.main').click(); const o = e => +getComputedStyle(e).opacity, a = document.querySelector('.area'); if (!a) return []; const n = +document.querySelector('.dots').textContent.split('/')[0]; return [...a.querySelectorAll('[data-s]')].filter(e => +e.dataset.s > n && o(e) > .01).map(e => 'まだ出番でない:' + e.textContent.slice(0, 12)).concat([...a.querySelectorAll('mark')].filter(e => o(e) < .99).map(e => '本文が消える:' + e.textContent.slice(0, 12))); });
      if (flash.length) bad.push(`${name} ${s.at} 手順${n}の次の1コマ目: ${flash[0]}`);
    }
  }
  await p.locator('.stem').waitFor(); ok(true, `${name}: 全${slides.length}枚を見終わると確認テストになる`);
  for (const [i, q] of day.quiz.entries()) { if (i === 1) await click('迷っている'); await p.locator('.ch').nth(i === 0 ? (q.answer + 1) % q.choices.length : q.answer).click(); await p.locator('.out h2').waitFor(); if (i < 2) { await p.waitForTimeout(500); await p.screenshot({ path: `${shots}/${name}-q${i + 1}.png`, fullPage: true }); } await p.locator('.out .go').click(); }
  ok((await txt()).includes(`${day.quiz.length - 1} / ${day.quiz.length}問`), `${name}: その場で採点`); await p.screenshot({ path: `${shots}/${name}-result.png` });
  await click(/間違えた1問に再挑戦/); ok((await p.locator('.stem').innerText()).slice(0, 8) !== '' && /別の聞き方/.test(await txt()), `${name}: 間違えた問題だけを別パターンで再出題`);
  await p.locator('.ch').nth(day.quiz[0].alt.answer).click(); await p.locator('.out .go').click(); await click('ホームへ');
  await p.reload(); await p.locator('.score').waitFor(); ok((await txt()).includes(`${day.quiz.length - 1}/${day.quiz.length}`), `${name}: 開き直しても合言葉は不要で、結果が残っている`);
  await click('履歴'); await p.locator('.hist li .pt').nth(1).waitFor(); ok(/\d\/\d/.test(await p.locator('.hist li .pt').first().innerText()) && await p.locator('.marks .fix').count() === 1, `${name}: 日付ごとの履歴`); await p.screenshot({ path: `${shots}/${name}-history.png` });
  await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.locator('.hero').waitFor(); await cx.setOffline(true); srv.closeAllConnections?.(); await p.reload(); await p.locator('.hero .today').waitFor(); ok(/保存してある/.test(await txt()), `${name}: 圏外でも開ける`); await cx.close();
  srv.close();
}
await Promise.all([device('phone', { width: 390, height: 780 }), device('pc', { width: 1280, height: 760 })]);
// 一覧画像（目視用）
for (const name of ['phone', 'pc']) { const f = fs.readdirSync(shots).filter(x => new RegExp(`^${name}-\\d`).test(x)), g = await b.newPage({ viewport: { width: name === 'phone' ? 1480 : 1560, height: 600 } }); await g.setContent(`<body style="margin:0;background:#888;display:grid;grid-template-columns:repeat(${name === 'phone' ? 5 : 3},1fr);gap:8px">` + f.map(x => `<img style="width:100%" src="data:image/png;base64,${fs.readFileSync(shots + '/' + x, 'base64')}">`).join('')); await g.waitForTimeout(300); await g.screenshot({ path: `${shots}/sheet-${name}.png`, fullPage: true }); }
await b.close(); if (bad.length) { console.log('\n不合格:\n' + [...new Set(bad)].join('\n')); process.exit(1); } console.log('\nすべて合格');
