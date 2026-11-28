# html-slides-practice

HTML / CSS / JavaScript と Three.js でブラウザ用のスライドを作る練習用リポジトリ。

## 構成

- `index.html` — 練習スライドの一覧
- `01-basic/` — ページ送り、画面サイズに合わせた縮小、Three.js の3Dを1枚
- `02-camera/` — 全スライド共通の3D空間を背景に置き、ページ送りに合わせてカメラを GSAP で移動
  - 各 `<section>` の `data-cam`(カメラ位置)と `data-look`(見る点)を書き換えるだけで演出を変えられる
  - `data-enter` でスライド到着時の演出(棒グラフが伸びるなど)を呼ぶ
- `03-blender/` — Blender で作った浮島のモデル(`island.glb`)を `GLTFLoader` で読み込む
  - `data-interactive` を付けたスライドだけ `OrbitControls` でドラッグ回転・拡大縮小できる
  - 風車の回転は Blender のキーフレームを `AnimationMixer` で再生
- `04-chart/` — D3.js で触れるグラフと図解(数字はすべて架空)
  - 棒グラフ:ホバーで数字、ボタンで並び替え(アニメーション)、「表で見る」に切り替え
  - 線グラフ:スライダーで値段を変えると、客数・売上・最大との差が変わる
  - 図解:力学シミュレーションで配置した図。丸をドラッグでき、ホバーでつながりを強調
  - グラフや図の上での操作(`.interactive`)は、ページ送りにならないようにしている
- `blender/` — モデルの元データ
  - `build_island.py` … 島の土台(芝・岩・木・小屋・風車)を作って `03-blender/island.glb` に書き出すスクリプト
  - `decorate_island.py` … 土台に細部と動きを足すスクリプト(ドアと窓、池、丸い木、上下する雲と岩)
  - `island.blend` … Blender で開いて手直しできるファイル。**今はこれが正本**。スクリプトを実行し直すと手で直した分は消える。手で直したら「ファイル → エクスポート → glTF 2.0」で GLB 形式を選び、`03-blender/island.glb` に上書きする

モデルを作り直すとき(リポジトリのルートで):

```
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --factory-startup --python blender/build_island.py
```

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
