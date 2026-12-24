"""学習記録（xlsx）を読み、復習の優先順位つき一覧を作る。
使い方: python3 -I kit/digest.py 記録.xlsx docs/data/ledger.json work/digest.md [YYYY-MM-DD]
出力は平文の学習記録なので work/ にだけ置く。"""
import sys, re, json, datetime as dt
import openpyxl
from collections import defaultdict

xlsx, ledger_p, out = sys.argv[1:4]
now = dt.datetime.now(dt.timezone(dt.timedelta(hours=9)))
day = dt.date.fromisoformat(sys.argv[4]) if len(sys.argv) > 4 else now.date()
wb = openpyxl.load_workbook(xlsx, data_only=True)

def rows(name):
    it = wb[name].iter_rows(values_only=True); head = [str(c or '').strip() for c in next(it)]
    need = {'問題分析': ['問題ID', '結果', '復習状況', '科目'], '演習記録': ['演習ID', '科目']}.get(name, [])
    miss = [n for n in need if n not in head]
    if miss: sys.exit(f'シート「{name}」の列が変わっています: {miss} が無い。見出し={head}')
    for r in it:
        d = {h: ('' if c is None else str(c)).strip() for h, c in zip(head, r) if h}
        if any(d.values()): yield d

ex = {e['演習ID']: e for e in rows('演習記録')}
think = defaultdict(list)
for t in rows('思考詳細'): think[t['問題ID']].append(t)
led = json.load(open(ledger_p)); shown = defaultdict(list)
for L in led:
    if L['date'] >= day.isoformat(): continue
    for t in L['t']:
        for q in t: shown[q].append(L['date'])

def last_date(q):
    """最後に触れた日。本文中の 12/20 のような日付も手がかりにする"""
    txt = q['復習状況'] + q.get('重点復習範囲・内容', '') + ex.get(q['演習ID'], {}).get('次回目標', ''); ds = []
    m = re.match(r'(\d{4})-(\d\d)-(\d\d)', ex.get(q['演習ID'], {}).get('演習日', ''))
    if m: ds.append(dt.date(*map(int, m.groups())))
    for a, b in re.findall(r'(?<![\d/])(1[0-2]|[1-9])/([12]\d|3[01]|[1-9])(?![\d/])', txt):
        for y in (day.year, day.year - 1):
            try: c = dt.date(y, int(a), int(b))
            except ValueError: continue
            if 0 <= (day - c).days < 60: ds.append(c); break
    return max(ds) if ds else None

def score(q):
    r, st, why = q['結果'] + q.get('確信度', ''), q['復習状況'], []
    s = 0
    if re.search('不正解|誤答|未回答', r): s += 3; why.append('誤答/未回答')
    if re.search('低|不安|自信なし|不明', r): s += 2; why.append('自信なし')
    full = st + q.get('重点復習範囲・内容', '')
    n = len(re.findall('誤答|未回答|未定着|混同|再混同|不足|曖昧|説明できず', full))
    if n: s += min(4, n * .8); why.append(f'解説後もつまずき×{n}')
    if re.search('再確認必要|再確認待ち|未定着|翌日優先|重点復習に回す|回答待ち', full): s += 2; why.append('再確認の指示あり')
    if '未確認' in full or not st: s += .8; why.append('長期定着は未確認')
    if re.fullmatch('定着|定着確認済', st) : s -= 2.5; why.append('定着と記録')
    d = last_date(q); gap = (day - d).days if d else None
    if gap is not None:
        if gap == 0: s -= 1
        elif 1 <= gap <= 3: s += .8
        elif gap >= 4: s += 1.6; why.append(f'{gap}日あいた')
    h = shown.get(q['問題ID'], [])
    if h:
        g = (day - dt.date.fromisoformat(h[-1])).days; want = [2, 5, 10, 20][min(len(h), 4) - 1]
        s += -6 if g < want else 1; why.append(f'アプリで{len(h)}回出題・{g}日前' + ('（まだ早い）' if g < want else '（再確認の時期）'))
    return round(s, 1), why

qs = []
for q in rows('問題分析'):
    if not re.match(r'Q\d+', q['問題ID']): continue
    s, w = score(q); qs.append((s, w, q))
if len(qs) < 50: sys.exit(f'問題分析が{len(qs)}件しか読めません。取得が不完全な可能性があります。')
subj = lambda q: q['科目'] or '未分類'
cut = lambda t, n: (t if len(t) <= n else t[:n * 2 // 3] + ' … ' + t[-n // 3:]).replace('\n', ' ')
o = [f'# {day} の分析材料', f'問題 {len(qs)}件 / 演習 {len(ex)}件 / 最新ID {qs[-1][2]["問題ID"]}', '', '## 運用方針（有効）']
o += [f"- {p['方針ID']} [{p['適用範囲']}] {cut(p['運用方針'], 260)}" for p in rows('運用方針') if p.get('状態') == '有効']
o += ['', '## 直近の演習（新しい順）'] + [f"- {e['演習ID']} {e['演習日'][:10]} {e['科目']} {e['教材・年度']} 得点{e['得点']}/{e['満点']} {cut(e['次回目標'], 420)}" for e in list(ex.values())[-10:][::-1]]
o += ['', '## アプリの出題履歴（問題IDのみ）'] + ([f"- {L['date']} 復習{L['t']} 予想問題{L['plan']}" for L in led[-14:]] or ['- まだなし'])
by = defaultdict(list)
for x in sorted(qs, key=lambda x: -x[0]): by[subj(x[2])].append(x)
o += ['', '## 科目別の状況'] + [f"- {k}: {len(v)}件、優先度5以上 {sum(a[0] >= 5 for a in v)}件" for k, v in by.items()]
causes = defaultdict(int)
for s, w, q in qs:
    if s > 2 and q.get('主なミス原因'): causes[q['主なミス原因']] += 1
o += ['ミス原因の多い順: ' + '、'.join(f'{k}{v}' for k, v in sorted(causes.items(), key=lambda x: -x[1])[:10])]
for k, v in by.items():
    o += ['', f'## 候補 {k}（優先度順）']
    for s, w, q in v[:8]:
        o.append(f"- **{q['問題ID']}** 優先度{s}（{'・'.join(w)}）{cut(q['大問・設問'], 50)} [{q['結果']}{q['確信度']}] 解答{q['自分の解答'][:12]}→正解{q['正解'][:12]}\n  思考: {cut(q['自分の思考過程'], 230)}\n  根拠: {cut(q['本文の根拠・言い換え'], 230)}\n  改善: {cut(q['改善すべき思考'], 120)}\n  状況: {cut(q['復習状況'], 420)}\n  重点: {cut(q['重点復習範囲・内容'], 220)}")
o += ['', '## 思考の詳細（優先度上位のみ）']
for s, w, q in sorted(qs, key=lambda x: -x[0])[:12]:
    for t in think[q['問題ID']][:6]: o.append(f"- {q['問題ID']} {t['分類']}: {cut(t['記録内容'], 200)}")
open(out, 'w').write('\n'.join(o)); print(f'{out}: {len(qs)}問を分析、最新 {qs[-1][2]["問題ID"]}')
