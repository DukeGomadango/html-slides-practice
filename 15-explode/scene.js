// 室外機の分解図の 3D シーン。
// スクロール側(index.html)は state の数値(部品ごとの開き具合 0〜1 とカメラの段階)を動かすだけ。
// このファイルは毎フレーム state を読んで、部品の位置・カメラ・ラベルを置き直す。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// 部品ごとの「ばらける向きと距離」(Three.js の座標: Y が上、手前が +Z)。
// 中心からの向きで自動に決めると、真ん中の部品が動かず斜めに散らばるので、手で決めている。
// 外側の部品ほど遠くへ。となりの部品と重ならない最小限 + 少し。
export const PARTS = {
  TopPanel:      { dir: [0, 1, 0],        dist: 1.3, label: '天板' },
  FrontPanel:    { dir: [0, 0, 1],        dist: 1.9, label: '前面パネル' },
  SidePanel:     { dir: [1, 0, 0],        dist: 1.15, label: '側板' },
  Fan:           { dir: [0, 0, 1],        dist: 1.0, label: 'ファン' },
  HeatExchanger: { dir: [-0.25, 0, -1],   dist: 1.3, label: '熱交換器', anchorX: 0.25 },
  Compressor:    { dir: [0.75, 0, 0.65],  dist: 1.1, label: '圧縮機' },
  ControlBox:    { dir: [0.3, 1, 0.2],    dist: 1.0, label: '電装品箱' },
};

// 段階ごとのカメラ(見る点のまわりの角度で持ち、角度で補間する。
// 位置を直線で補間すると、裏へ回り込むときに機械の中を突き抜けるため)
// az: 正面(+Z)から右回りの角度 / el: 見下ろす角度 / r: 距離
export const STOPS = [
  { az: 35,   el: 18, r: 6.0, look: [0, 0.8, 0] },        // 0 全体
  { az: 35,   el: 22, r: 8.6, look: [0.2, 1.0, 0.3] },    // 1 外装
  { az: -72,  el: 16, r: 6.0, look: [-0.45, 0.8, 1.0] },  // 2 ファン(左から。前面パネルが手前に来ない向き)
  { az: -140, el: 18, r: 6.2, look: [-0.3, 0.8, -0.8] },  // 3 熱交換器(裏から)
  { az: 45,   el: 16, r: 5.2, look: [1.3, 0.6, 0.7] },    // 4 圧縮機(右前から)
  { az: 40,   el: 30, r: 6.0, look: [0.8, 1.8, 0.2] },    // 5 電装品箱
  { az: 20,   el: 42, r: 9.6, look: [0.2, 0.9, 0.3] },    // 6 全体(高めから。前面パネルの奥の部品が上にのぞく)
];

const DIM = 0.16; // 注目していない部品の不透明度

// textRight: 横長のとき、文章のカードの右端(px)を返す関数。絵はその右の空きの中央に置く
export function createUnit(canvas, labelLayer, { reduceMotion = false, textRight = () => 0 } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  scene.add(new THREE.HemisphereLight(0xe6f0ff, 0x2a2f36, 1.6));
  const sun = new THREE.DirectionalLight(0xfff4e6, 2.2);
  sun.position.set(4, 7, 5);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x9fc6ff, 1.0);
  rim.position.set(-5, 3, -4);
  scene.add(rim);

  // スクロール側が動かす数値。部品名: 0(組み立て)〜1(分解) / cam: 段階(小数)
  const state = { cam: 0 };
  Object.keys(PARTS).forEach((n) => { state[n] = 0; });

  const parts = {}; // name → { obj, home, dir, anchor, mats, opacity, label }
  let focus = null; // 注目する部品名の配列(null なら全部はっきり)
  let portrait = false;
  let loaded = false;

  const ready = new Promise((resolve, reject) => {
    new GLTFLoader().load('outdoor_unit.glb', (gltf) => {
      scene.add(gltf.scene);
      const names = ['Base', 'Partition', ...Object.keys(PARTS)];
      for (const name of names) {
        const obj = gltf.scene.getObjectByName(name);
        if (!obj) throw new Error(`部品が見つかりません: ${name}`);
        // 薄くするため、部品ごとにマテリアルを複製して透明を許可する
        const mats = [];
        obj.traverse((m) => {
          if (!m.isMesh) return;
          m.material = m.material.clone();
          m.material.transparent = true;
          mats.push(m.material);
        });
        // ラベルの付け根: 部品の外形の上面の中心(部品のローカル座標)
        const bb = new THREE.Box3().setFromObject(obj);
        const cfg = PARTS[name];
        const ax = cfg?.anchorX ?? 0.5; // 左右のどこに付けるか(0 左端〜1 右端)。ほかのラベルと重なるときにずらす
        const anchor = obj.worldToLocal(new THREE.Vector3(bb.min.x + (bb.max.x - bb.min.x) * ax, bb.max.y, (bb.min.z + bb.max.z) / 2));
        let label = null;
        if (cfg) {
          label = document.createElement('div');
          label.className = 'part-label';
          label.textContent = cfg.label;
          labelLayer.appendChild(label);
        }
        parts[name] = {
          obj, mats, anchor, label, opacity: 1,
          home: obj.position.clone(), // 組み立てた状態の位置を覚えておく
          dir: cfg ? new THREE.Vector3(...cfg.dir).normalize() : null,
          dist: cfg ? cfg.dist : 0,
        };
      }
      resolve();
    }, undefined, reject);
  }).then(() => { loaded = true; });

  let w = 1; let h = 1;
  let zoom = 1; // 絵を置ける空きが狭いときに、カメラを引く倍率
  const resize = () => {
    w = canvas.clientWidth; h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    portrait = w / h < 0.8;
    camera.fov = portrait ? 50 : 36;
    // 文章に隠れないよう、絵の中心をずらす(横長: 右へ / 縦長: 上へ)
    // 横長: カードの右端から画面の右端までの空きの中央に絵の中心を置く。
    // 幅の割合で決めると、カードの幅は変わらないので、狭い画面でカードが絵に重なる
    let shiftX = 0;
    zoom = portrait ? 1.6 : 1;
    if (!portrait) {
      const right = Math.min(textRight(), w * 0.6);
      shiftX = right / 2;
      // 空きが画面の 70% より狭ければ、そのぶん引く(端の部品がはみ出さないよう、少し余裕を持たせる)
      zoom = Math.min(1.8, Math.max(1, (0.7 * w) / (w - right)));
    }
    camera.setViewOffset(w, h, -shiftX, portrait ? h * 0.2 : 0, w, h);
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  const look = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const rad = THREE.MathUtils.degToRad;

  function placeCamera() {
    const last = STOPS.length - 1;
    const q = Math.min(last, Math.max(0, state.cam));
    const i = Math.min(last - 1, Math.floor(q));
    const t = q - i;
    const a = STOPS[i]; const b = STOPS[i + 1];
    const az = rad(a.az + (b.az - a.az) * t);
    const el = rad(a.el + (b.el - a.el) * t);
    const r = (a.r + (b.r - a.r) * t) * zoom;
    look.set(...a.look).lerp(tmp.set(...b.look), t);
    camera.position.set(
      look.x + r * Math.cos(el) * Math.sin(az),
      look.y + r * Math.sin(el),
      look.z + r * Math.cos(el) * Math.cos(az),
    );
    camera.lookAt(look);
  }

  function placeParts(dt) {
    const k = portrait ? 0.75 : 1; // 縦長では広げる距離を縮めて、画面からはみ出さないようにする
    for (const [name, p] of Object.entries(parts)) {
      // 位置は毎回「組み立て位置 + 向き × 距離 × 開き具合」で決める(足していかない)
      if (p.dir) p.obj.position.copy(p.home).addScaledVector(p.dir, p.dist * k * state[name]);
      const want = !focus || focus.includes(name) ? 1 : DIM;
      p.opacity = reduceMotion ? want : p.opacity + (want - p.opacity) * (1 - Math.exp(-dt * 8));
      for (const m of p.mats) {
        m.opacity = p.opacity;
        m.depthWrite = p.opacity > 0.99; // 薄い部品が奥の部品を隠さないように
      }
    }
  }

  function placeLabels() {
    for (const [name, p] of Object.entries(parts)) {
      if (!p.label) continue;
      // 開き始めた部品にだけラベルを出す。注目していない部品は薄く
      const open = state[name] > 0.5;
      tmp.copy(p.anchor);
      p.obj.localToWorld(tmp);
      tmp.project(camera); // -1〜1 の画面座標(setViewOffset のずれも含む)
      const visible = open && tmp.z < 1;
      p.label.classList.toggle('show', visible);
      p.label.classList.toggle('dim', !!focus && !focus.includes(name));
      if (!visible) continue;
      const x = (tmp.x + 1) / 2 * w;
      const y = (1 - tmp.y) / 2 * h;
      // 右端からはみ出すラベルは、付け根の左側へ出す
      p.label.classList.toggle('flip', x + p.label.offsetWidth > w - 8);
      p.label.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
  }

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    placeCamera();
    if (loaded) {
      placeParts(dt);
      if (!reduceMotion) parts.Fan.obj.rotation.z -= dt * 2.4; // ファンを回す(軸は前後方向 = Z)
      scene.updateMatrixWorld();
      placeLabels();
    }
    renderer.render(scene, camera);
  });

  return {
    ready,
    state,
    /** 注目する部品(名前の配列)。null で全部はっきり */
    setFocus(names) { focus = names; },
  };
}
