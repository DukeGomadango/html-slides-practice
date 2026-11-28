# html-slides-practice

HTML / CSS / JavaScript と Three.js でブラウザ用のスライドを作る練習用リポジトリ。

## 構成

- `index.html` — 練習スライドの一覧
- `01-basic/` — ページ送り、画面サイズに合わせた縮小、Three.js の3Dを1枚

練習ごとに `02-xxx/` のようにフォルダを増やし、`index.html` の一覧に追加する。

## 手元で見る

Three.js を ES Module で読み込んでいるので、ファイルをダブルクリックではなくローカルサーバーで開く。

```
npx serve .
```

または VS Code の拡張機能 Live Server を使う。

## 操作

- ← → キー、スワイプ、画面の左右クリックでページ送り
- URL の `#3` のように番号を付けると、そのページを直接開ける
