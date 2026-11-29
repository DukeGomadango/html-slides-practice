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
- `05-transitions/` — View Transitions API で、前後のスライドに共通する要素が位置と大きさを変えながら次へ移るページ送り(数字はすべて架空)
  - ページ送りを `document.startViewTransition()` で包み、同じものに同じ `view-transition-name` を付ける(一覧のタイル → 大きなカード、12月の棒 → 内訳の面、左上の見出し)
  - 時間とイージングは `::view-transition-group(*)` と `::view-transition-old/new(名前)` の CSS で調整。戻るときは画面全体の滑る向きを逆にする
  - 見えないスライドは `display:none`(名前の重複を避けるため)。対応していないブラウザと `prefers-reduced-motion` では普通に切り替わる
  - クリックで開くカード:押したカードにだけ JS で名前を付け、詳細の側へ渡す。閉じ終わったら名前を外す
  - 並び替える棒グラフ:12本に別々の名前と `view-transition-class` を付け、DOM の並びを入れ替えるだけで動かす(SVG の中の要素には名前を付けられないので HTML で描く)
  - 遷移に種類(`types`)を付け、`:active-view-transition-type()` でページ送り・開く・並び替えの演出を分ける
  - ページをまたぐ遷移:ルートの `index.html` と 05 の両方に `@view-transition { navigation: auto; }` を書き、一覧の「05 transitions」と 05 の見出しをつなぐ(Chrome・Edge・Safari)。最初の描画で見出しが出ているよう `<link rel="expect" blocking="render">` で待たせる
- `06-pdf/` — HTMLスライドを1枚1ページの PDF に書き出す(Playwright の `page.pdf()`、グラフの数字は架空)。書き出し方は `06-pdf/README.md`
  - `@media print` と `@page { size: 1920px 1080px }` で、印刷のときだけ全スライドを縦に並べて改ページする
  - 印刷の前(`beforeprint`)に、アニメーションを終わりの状態で直接描き、3D を描き直してすぐ `toDataURL()` で `<img>` に差し替える
  - `deck.pdf` が書き出した結果。`deck-raw.pdf` は準備なしの比較用で、3D・グラフ・アニメが抜ける
- `07-scroll/` — スクロールで進む縦長版(スクロールテリング)。図を画面に固定し、文章だけがスクロールする
  - `index.html` は GSAP ScrollTrigger(scrub。図の固定は `position: sticky`)、`io.html` は IntersectionObserver で段階を切り替え、`css.html` は CSS の scroll-driven animations(`animation-timeline`)。同じ題材を3通りで作り比べる
- `08-shader/` — GLSL シェーダー(`ShaderMaterial`)。ゆらぐ背景、地域別売上で色が変わる地球儀、粒子、温度の流れ、スライドのディゾルブ
  - 出典はスライドに記載(ダイキン工業 2026年3月期 決算短信の地域別売上)
- `09-sankey/` — d3-sankey で、ダイキン工業の売上がどこから来てどこへ行くかをたどるサンキー図
  - 数字の出典はスライドに記載(ダイキン工業 2026年3月期 決算短信)
- `10-plateau/` — 国土交通省 Project PLATEAU の3D都市モデル(東京都江戸川区、葛西臨海公園駅から北東へ 1.3km × 1.2km、建物 987 棟)を読み込み、浸水を見る
  - 作り方:CityGML(建物 LOD1、1kmメッシュ×4、約21MB)→ `build/parse_gml.py` で建物を取り出す → `build/clip.py` で範囲を切り出し、緯度経度(JGD2011)をメートルに直して範囲の中心を原点にする → `build/build_glb.py` を Blender で動かして `kasai.glb`(約2MB)に書き出す。元の CityGML はリポジトリに入れていない
  - 高さは PLATEAU のまま標高(T.P.)。地形データ(dem)は大きいので使わず、地面は建物の足もとの標高から補間した
  - 地面には国土地理院の航空写真(地理院タイル「全国最新写真(シームレス)」ズーム17を36枚)をつなげて範囲どおりに切り抜いた `ground.jpg`(1画素 = 1m、約430KB)を貼る。作るのは `build/ground_photo.py`
  - LOD1 は輪郭を高さの分だけ持ち上げた箱なので、見た目はシェーダーで足す:用途(`bldg:usage`)で色分け、階数から1階分の高さを出して壁に窓の帯を描く(倉庫・工場は窓なし)、太陽の影を地面に落とす
  - 浸水深などの属性は glTF の extras(Three.js の `userData`)で持ち、読み込み後に1つのメッシュにまとめる。シェーダーで「水面より下を青く」「PLATEAU の想定浸水深で色分け」を切り替える
  - スライダーは水面の標高を平らに上げるだけの見方(堤防や時間の変化は考えない)。PLATEAU の高潮の想定は「足もとの標高 + 浸水深」がほぼ T.P. +3.2m にそろっていたので、その位置に目印を付けた
  - 建物にマウスを乗せると、高さ・階数・足もとの標高・想定浸水深(高潮/洪水)が出る
  - **出典**:国土交通省 Project PLATEAU「3D都市モデル(東京都江戸川区)2025年度」建築物モデル(https://www.mlit.go.jp/plateau/)を加工して作成。ライセンスは公共データ利用規約(第1.0版)(PDL1.0、CC BY 4.0 互換)。地面の写真は国土地理院 地理院タイル「全国最新写真(シームレス)」(https://maps.gsi.go.jp/development/ichiran.html)を加工して作成
  - 作り直すとき(リポジトリのルートで。CityGML は [PLATEAU のデータカタログ](https://api.plateau.reearth.io/datacatalog/citygml/m:53393678) から 53393668・53393669・53393678・53393679 の bldg を取る):

    ```
    python -I 10-plateau/build/parse_gml.py all.json <ダウンロードした *_bldg_6697_op.gml>
    python -I -X utf8 10-plateau/build/clip.py all.json clip.json
    & "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --factory-startup --python 10-plateau/build/build_glb.py -- clip.json 10-plateau/kasai.glb
    python -I 10-plateau/build/ground_photo.py clip.json <地理院タイル 17_x_y.jpg のフォルダ> 10-plateau/ground.jpg
    ```
- `11-horizontal/` — 縦スクロールの途中に、横へ流れる区間を入れる(ScrollTrigger の `pin` と `containerAnimation`)。題材はダイキン工業の沿革
  - 出典はスライドに記載(ダイキン工業の公式資料・有価証券報告書ほか)
- `12-morph/` — 1つの D3 グラフを、棒 → 色分け → 2期を並べる → 積み上げ → 散布図、とスクロールで変形させる
  - `index.html` は段階で切り替える版、`scrub.html` は連続でつなぐ版。データは `table.js`、描画は `chart.js` で共通
  - 出典はスライドに記載(ダイキン工業 2026年3月期 決算短信の地域別売上)
- `13-frames/` — 連番画像のスクラブ。スクロール量に合わせて、島を一周撮った120枚の画像をコマ送りする
  - `render.py` で Blender から撮り、`encode.py` で WebP にして `frames/` に置く(2組、合計約4.5MB)
- `14-map/` — 世界地図の上で、ズームしながらダイキン工業の生産拠点37か所をスクロールで巡る(D3)
  - 拠点の出典はスライドに記載(ダイキン工業 公式サイトのグループ会社一覧)。点の位置は都市のおおよその中心
- `15-explode/` — 室外機の3Dの分解図。スクロールに合わせて部品(ファン・熱交換器・圧縮機・電装品)が分かれていく
  - モデルは `build_unit.py` を Blender で動かして作った模式図(`outdoor_unit.blend` → `outdoor_unit.glb`)。特定の製品の形や寸法は写していない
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
