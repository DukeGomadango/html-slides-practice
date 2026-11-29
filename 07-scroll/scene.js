// 07-scroll の3つの版(A/B/C)で共通の 3D シーン。
// どの版も「今どこまで進んだか」を p(0 〜 STOPS.length-1 の小数)で渡すだけ。
// 渡し方(ScrollTrigger / IntersectionObserver / CSS)だけが版ごとに違う。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// 段階ごとのカメラ位置と見る点(モデルは 03-blender の island.glb)
export const STOPS = [
  { cam: [6, 5, 14],     look: [0, 0, 0] },          // 0 全景
  { cam: [2.6, 2.1, 5.6], look: [0.6, 0.35, 1.0] },  // 1 家と池
  { cam: [-1.6, 2.9, 3.4], look: [-0.3, 2.3, -0.55] }, // 2 風車
  { cam: [0.5, 6.5, 8.5], look: [-1, 3.6, -1] },    // 3 雲
  { cam: [8, -2.2, 8],   look: [0, -1.6, 0] },       // 4 浮き岩
  { cam: [-7, 4.5, 14],  look: [0, -0.3, 0] },       // 5 結び
];

const v = (a) => new THREE.Vector3(...a);
const POS = STOPS.map((s) => v(s.cam));
const LOOK = STOPS.map((s) => v(s.look));
const clamp01 = (x) => Math.min(1, Math.max(0, x));
// 段階のまわりでは止まって見えるように、区間の前後15%は動かさない
const hold = (t) => { const x = clamp01((t - 0.15) / 0.7); return x * x * (3 - 2 * x); };

export function createIsland(canvas, { reduceMotion = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); // スマホの高解像度で重くしない
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  scene.add(new THREE.HemisphereLight(0xdbeeff, 0x3a2a1a, 1.4));
  const sun = new THREE.DirectionalLight(0xfff1dd, 2.4);
  sun.position.set(5, 8, 6);
  scene.add(sun);

  const holder = new THREE.Group();
  scene.add(holder);
  let mixer = null;

  const ready = new Promise((resolve, reject) => {
    new GLTFLoader().load('../03-blender/island.glb', (gltf) => {
      holder.add(gltf.scene);
      mixer = new THREE.AnimationMixer(gltf.scene);
      gltf.animations.forEach((clip) => mixer.clipAction(clip).play());
      if (reduceMotion) mixer.update(0); // 動きを減らす設定: 最初の姿勢で止める
      resolve();
    }, undefined, reject);
  });

  // 大きさはスクロールで変わらない sticky の箱に合わせる
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // 縦長(スマホ)では引いて、島が画面からはみ出さないようにする
    const portrait = w / h < 0.8;
    camera.fov = portrait ? 58 : 40;
    // 文章のカードに隠れないよう、絵の中心をずらす
    // 横長: 文章は左 → 絵を右へ / 縦長: 文章は下 → 絵を上へ
    camera.setViewOffset(w, h, portrait ? 0 : -w * 0.18, portrait ? h * 0.16 : 0, w, h);
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  // p: 今の位置 / target: 近づいていく先(goTo 用)
  let p = 0;
  let target = null;
  const look = new THREE.Vector3();
  const last = STOPS.length - 1;

  function place() {
    const q = Math.min(last, Math.max(0, p));
    const i = Math.min(last - 1, Math.floor(q));
    const t = hold(q - i);
    camera.position.lerpVectors(POS[i], POS[i + 1], t);
    look.lerpVectors(LOOK[i], LOOK[i + 1], t);
    camera.lookAt(look);
  }

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    if (target !== null) {
      // 目標に少しずつ近づく(B の版で使う。ライブラリなしの補間)
      p += (target - p) * (1 - Math.exp(-dt * 3));
      if (Math.abs(target - p) < 0.001) { p = target; target = null; }
    }
    if (mixer && !reduceMotion) mixer.update(dt);
    holder.position.y = reduceMotion ? 0 : Math.sin(clock.elapsedTime * 0.8) * 0.1;
    place();
    renderer.render(scene, camera);
  });

  return {
    ready,
    count: STOPS.length,
    /** スクロール量どおりに置く(A の scrub、C の CSS 変数) */
    setProgress(x) { target = null; p = x; },
    /** 段階まで自分で動いていく(B) */
    goTo(x) { target = x; },
    /** すぐその段階にする(動きを減らす設定) */
    jumpTo(x) { target = null; p = x; },
  };
}
