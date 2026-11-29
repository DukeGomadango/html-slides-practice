// デッキ全体: 縮小・ページ送り・WebGL の描画ループ・ページ送りのディゾルブ。
// WebGL のキャンバスは1枚だけ作り、全スライドで使い回す(1ページに作れる数には上限があるため)。
import * as THREE from 'three';
import { gsap } from 'gsap';
import { QUAD_VERT, DISSOLVE_FRAG } from './glsl.js';
import { createBackground } from './a-background.js';
import { createGlobe } from './b-globe.js';
import { createParticles } from './c-particles.js';
import { createThermal } from './d-thermal.js';
import { createDissolve } from './e-dissolve.js';

const W = 1920, H = 1080;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;
// 動きを減らす設定のときは、時間を止めた1コマで描く(色やデータの表現は残す)
const FROZEN_TIME = 18.0;

const deck = document.getElementById('deck');
const slides = [...deck.querySelectorAll('.slide')];
let current = 0;
let scale = 1;

/* ---------- WebGL(1枚だけ) ---------- */
// 色の管理(sRGB ⇔ リニアの変換)を切る。#0b1220 などの色や、シェーダーで書いた色を、そのまま画面の色として扱う
THREE.ColorManagement.enabled = false;
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.domElement.id = 'gl';
deck.prepend(renderer.domElement);

// シェーダーで使う共通の値。全マテリアルが同じオブジェクトを参照するので、ここを1回書き換えれば全部に効く
const shared = {
  uTime: { value: reduced ? FROZEN_TIME : 0 },
};

let dirty = true;                       // 動きを減らす設定のとき「描き直しが必要か」
const invalidate = () => { dirty = true; };

// ページ送りでディゾルブを使うか(E のスライドで切り替えられる)
const settings = { dissolve: true };

const ctx = {
  renderer, shared, settings, reduced, touch, invalidate, W, H,
  getScale: () => scale,
  // 画面の座標 → 1920×1080 の座標(縮小しているので / scale で戻す)
  toDeck(e) {
    const r = deck.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  },
};

const scenes = [];
const byName = {
  background: createBackground,
  globe: createGlobe,
  particles: createParticles,
  thermal: createThermal,
};
slides.forEach((el, i) => {
  const name = el.dataset.gl;
  scenes[i] = name === 'dissolve'
    ? createDissolve({ ...ctx, slideEl: el, sources: scenes })
    : byName[name]({ ...ctx, slideEl: el });
});

/* ---------- 縮小と解像度 ---------- */
const rtFrom = new THREE.WebGLRenderTarget(1, 1);
const rtTo = new THREE.WebGLRenderTarget(1, 1);
function fit() {
  scale = Math.min(innerWidth / W, innerHeight / H);
  deck.style.transform = `translate(-50%, -50%) scale(${scale})`;
  // 実際に画面に出る大きさに合わせて描く(縮小して見せるのに 1920×1080 で描くのは無駄)。
  // ピクセル数が重さに直結するので、上限を決める。タッチ端末(スマホ)はさらに下げる
  const cap = touch ? 1.0 : 1.5;
  renderer.setPixelRatio(Math.min(scale * devicePixelRatio, cap));
  renderer.setSize(W, H, false);
  const v = renderer.getDrawingBufferSize(new THREE.Vector2());
  rtFrom.setSize(v.x, v.y);
  rtTo.setSize(v.x, v.y);
  scenes.forEach((s) => s.resize?.());
  invalidate();
}
addEventListener('resize', fit);
fit();

/* ---------- ページ送りのディゾルブ ---------- */
const comp = new THREE.ShaderMaterial({
  uniforms: {
    tFrom: { value: rtFrom.texture },
    tTo: { value: rtTo.texture },
    uProgress: { value: 0 },
    uEdge: { value: 0.12 },
    uAspect: { value: W / H },
  },
  vertexShader: QUAD_VERT,
  fragmentShader: DISSOLVE_FRAG,
});
const compScene = new THREE.Scene();
compScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), comp));
const compCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

let trans = null;   // { from, to } 遷移中だけ入る

/* ---------- ページ送り ---------- */
function show(i, { instant = false } = {}) {
  const next = Math.max(0, Math.min(slides.length - 1, i));
  if (next === current && !instant) return;
  const prev = current;
  current = next;
  slides.forEach((s, n) => s.classList.toggle('active', n === current));
  document.getElementById('page').textContent = `${current + 1} / ${slides.length}`;
  document.getElementById('progress').style.width = `${((current + 1) / slides.length) * 100}%`;
  history.replaceState(null, '', `#${current + 1}`);
  scenes[prev]?.leave?.();
  scenes[current]?.enter?.();

  gsap.killTweensOf(transState);
  // 動きを減らす設定・ディゾルブを切ったとき・最初の表示は、即時に切り替える
  if (instant || reduced || !settings.dissolve) {
    trans = null;
  } else {
    trans = { from: prev, to: current };
    transState.p = 0;
    gsap.to(transState, {
      p: 1, duration: 1.1, ease: 'power1.inOut',
      onComplete: () => { trans = null; },
    });
  }
  invalidate();
}
const transState = { p: 0 };

const isTyping = () => document.activeElement?.matches('input, select, textarea');
addEventListener('keydown', (e) => {
  if (isTyping()) return;   // スライダーを操作中の矢印キーはページ送りにしない
  if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); show(current + 1); }
  if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); show(current - 1); }
});
// 図の上(.interactive)のクリック・スワイプはページ送りにしない
let touchX = null;
deck.addEventListener('touchstart', (e) => {
  touchX = e.target.closest('.interactive, button, input') ? null : e.touches[0].clientX;
}, { passive: true });
deck.addEventListener('touchend', (e) => {
  if (touchX === null) return;
  const dx = e.changedTouches[0].clientX - touchX;
  if (Math.abs(dx) > 50) show(current + (dx < 0 ? 1 : -1));
  touchX = null;
});
deck.addEventListener('click', (e) => {
  if (e.target.closest('.interactive, button, input, label, a')) return;
  if (touch) return;   // タッチ端末はスワイプとボタンで送る
  const p = ctx.toDeck(e);
  show(current + (p.x > W / 2 ? 1 : -1));
});
document.getElementById('prev').addEventListener('click', () => show(current - 1));
document.getElementById('next').addEventListener('click', () => show(current + 1));

/* ---------- 描画ループ ---------- */
const clock = new THREE.Clock();
let time = shared.uTime.value;
function draw(i, target) {
  renderer.setRenderTarget(target);
  renderer.render(scenes[i].scene, scenes[i].camera);
}
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  // 動きを減らす設定のときは、何か変わったときだけ描く
  if (reduced && !dirty && !trans) return;
  dirty = false;
  if (!reduced) {
    time += dt;
    // 時間は 600 秒でひと回りさせる。大きな数のままだと、
    // スマホの精度(mediump)では小数が足りず、模様がガタつく
    shared.uTime.value = time % 600;
  }
  if (trans) {
    // 遷移中だけ、前後の2枚を別の絵(レンダーターゲット)に描いてから混ぜる
    scenes[trans.from].update?.(dt);
    scenes[trans.to].update?.(dt);
    draw(trans.from, rtFrom);
    draw(trans.to, rtTo);
    comp.uniforms.uProgress.value = transState.p;
    renderer.setRenderTarget(null);
    renderer.render(compScene, compCam);
  } else {
    // ふだんは表示中の1枚だけを描く(見えていないスライドは描かない)
    scenes[current].update?.(dt);
    draw(current, null);
  }
});

show((parseInt(location.hash.slice(1), 10) || 1) - 1, { instant: true });
// 確認用
window.__deck = { show, scenes, settings, renderer, get current() { return current; } };
