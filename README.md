# 朝の黒板

毎朝の復習スライドと確認テストのWebアプリ。`docs/` を GitHub Pages で配信する。

- 学習内容は暗号化して `docs/data/` に置く。読むには合言葉が必要。リポジトリには公開鍵と、合言葉で保護した秘密鍵だけがある。
- 内容の作成は `kit/GUIDE.md` の手順で毎朝自動で行う。
- 動作確認: `node kit/check.mjs kit/example.mjs`
