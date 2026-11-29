# 06-pdf — HTMLスライドを PDF に書き出す

Playwright の `page.pdf()` で、1枚1ページの PDF を作る練習。グラフの数字は架空。

## 書き出し方

```
cd 06-pdf
npm install        # 初回だけ(Playwright が入る。node_modules は 06-pdf の中に閉じる)
npm run pdf        # → deck.pdf
npm run pdf:raw    # → deck-raw.pdf(準備なし。3D・グラフ・アニメが抜ける比較用)
```

スクリプトが自分で小さなサーバーを立てるので、`npx serve` は要らない。

## しくみ

- `index.html` の `@media print` と `@page { size: 1920px 1080px; margin: 0 }` で、印刷のときだけ全スライドを縦に並べ、`.slide + .slide` の前で改ページする。
- `preparePrint()` が印刷の前に、次の2つを行う。
  - アニメーションを完成形にする(D3 の棒、GSAP の流れの図)
  - 3D を描き直してすぐ `toDataURL()` し、`<img>` に差し替える
- `page.pdf()` は印刷なので `beforeprint` が来て、`preparePrint()` が自動で走る(Ctrl+P でも同じ)。スクリプトでは念のため明示的にも呼ぶ。
- `?noprep` を付けると、この自動の準備を止める(`pdf:raw` が使う)。
