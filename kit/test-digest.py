"""架空データだけで digest の結果反映を確認する。"""
import datetime as dt
import json
import pathlib
import subprocess
import tempfile
import unittest
import openpyxl

ROOT = pathlib.Path(__file__).resolve().parent

class DigestTest(unittest.TestCase):
    def test_feedback(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = pathlib.Path(tmp)
            w = openpyxl.Workbook()
            w.remove(w.active)
            def table(name, headers, records):
                s = w.create_sheet(name); s.append(headers)
                for r in records: s.append(r)
                return s
            table('演習記録', ['演習ID','科目','演習日','教材・年度','得点','満点','次回目標'], [['E1','数学','2020-01-01','','','', '']])
            headers = ['問題ID','演習ID','結果','復習状況','科目','確信度','大問・設問','自分の解答','正解','自分の思考過程','本文の根拠・言い換え','改善すべき思考','重点復習範囲・内容']
            table('問題分析',headers,[[f'Q{i}','E1','正解','','数学','','','','','','','',''] for i in range(1,51)])
            table('思考詳細',['問題ID','分類','記録内容'],[])
            table('運用方針',['方針ID','適用範囲','運用方針','状態'],[])
            sheet = table('朝の黒板結果',['結果'],[])
            def result(date, sec, items):
                sheet.append(['KOKUBAN1 '+json.dumps([dict(date=date,sec=sec,items=items)])])
            def item(q, ok, unsure=False, alt=None):
                return dict(id='fake',q=[q],ok=ok,unsure=unsure,alt=alt)
            result('2020-01-02',100,[item('Q2',True)])
            result('2020-01-03',100,[item('Q2',True),item('Q1',True)])
            result('2020-01-03',1201,[item('Q2',True),item('Q1',False,alt=True),item('Q3',True,True)])
            # Q2 の低下は全候補出力に現れなくても優先度上昇のQ1/Q3の順序を検証。
            result('2020-01-04',9999,[item('Q4',False)])
            w.save(p/'record.xlsx'); (p/'ledger.json').write_text('[]')
            def run():
                subprocess.run(['python3','-I',str(ROOT/'digest.py'),str(p/'record.xlsx'),str(p/'ledger.json'),str(p/'digest.md'),'2020-01-04'],check=True)
                return (p/'digest.md').read_text()
            out=run()
            self.assertIn('20分超',out)
            self.assertIn('**Q1** 優先度',out)
            self.assertIn('**Q3** 優先度',out)
            self.assertEqual(out.count('黒板で誤答・迷い'),2)
            self.assertNotIn('**Q2** 優先度',out)
            del w['朝の黒板結果']; w.save(p/'record.xlsx')
            self.assertNotIn('黒板で誤答・迷い',run())
if __name__ == '__main__': unittest.main()
