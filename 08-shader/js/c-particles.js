// C. 粒子で数字を描く: 頂点シェーダーが主役。
// 1粒 = 1頂点。粒ごとの「散った位置」「数字の中の位置」を attribute で渡し、
// uniform の進み具合(0〜1)だけを JS から動かす。位置の計算は全部 GPU がやる。
import * as THREE from 'three';
import { gsap } from 'gsap';

const VERT = /* glsl */ `
attribute vec3 aScatter;   // attribute: 粒ごとの値。散っているときの位置
attribute vec3 aTargetA;   // 1つ目の数字の中での位置
attribute vec3 aTargetB;   // 2つ目の数字の中での位置
attribute float aSeed;     // 粒ごとの乱数(0〜1)。出発のずれや大きさに使う
uniform float uTime;
uniform float uGather;     // 0 = 散る、1 = 集まる
uniform float uMorph;      // 0 = 1つ目の数字、1 = 2つ目の数字
uniform float uSize;       // 粒の大きさ(px)
uniform float uPixelRatio; // 画面の解像度の倍率(粒の大きさをそろえるため)
varying float vGather;     // フラグメントへ: 集まり具合(色に使う)
void main() {
  // 粒ごとに出発を少しずらす。aSeed が大きい粒ほど遅れて動き出す
  float g = smoothstep(aSeed * 0.5, aSeed * 0.5 + 0.5, uGather);
  float m = smoothstep(aSeed * 0.4, aSeed * 0.4 + 0.6, uMorph);
  vec3 target = mix(aTargetA, aTargetB, m);
  // 組み替えの途中は、上下にふくらんで移る(sin は m=0.5 のとき最大)
  target.y += sin(m * 3.14159) * (aSeed - 0.5) * 260.0;
  // 散っているあいだは、ふわふわ漂う
  vec3 drift = vec3(sin(uTime * 0.6 + aSeed * 40.0), cos(uTime * 0.5 + aSeed * 70.0), 0.0) * 40.0;
  vec3 pos = mix(aScatter + drift, target, g);
  // 集まったあとも、ほんの少しだけ揺らす(止まっていると粒に見えない)
  pos.xy += vec2(sin(uTime * 2.0 + aSeed * 90.0), cos(uTime * 1.7 + aSeed * 60.0)) * 1.2;

  vGather = g;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  // 点の大きさ(画面のピクセル単位)。粒ごとに少しばらつかせる
  gl_PointSize = uSize * uPixelRatio * (0.7 + aSeed * 0.6);
}
`;

const FRAG = /* glsl */ `
varying float vGather;
void main() {
  // 点は四角で描かれるので、中心からの距離で丸く切り抜き、ふちをぼかす
  float d = length(gl_PointCoord - 0.5);
  float alpha = smoothstep(0.5, 0.15, d);
  // 散っているときは暗い青、集まると明るい水色
  vec3 col = mix(vec3(0.25, 0.35, 0.6), vec3(0.45, 0.85, 1.0), vGather);
  gl_FragColor = vec4(col, alpha * mix(0.35, 0.9, vGather));
}
`;

const N = 9000;                       // 粒の数。多いほどくっきりするが重くなる
const CX = 1330, CY = 600, BOX_W = 980, BOX_H = 360;   // 数字を描く範囲(1920×1080 の座標)

// 文字を 2D キャンバスに描き、塗れたピクセルから N 個の点を拾う
function sampleText(text) {
  const c = document.createElement('canvas');
  c.width = BOX_W; c.height = BOX_H;
  const g = c.getContext('2d', { willReadFrequently: true });
  let size = 260;
  g.font = `900 ${size}px "Noto Sans JP"`;
  size *= Math.min(1, (BOX_W * 0.95) / g.measureText(text).width);
  g.font = `900 ${size}px "Noto Sans JP"`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  g.fillText(text, BOX_W / 2, BOX_H / 2);
  const a = g.getImageData(0, 0, BOX_W, BOX_H).data;
  const filled = [];
  for (let y = 0; y < BOX_H; y += 2) for (let x = 0; x < BOX_W; x += 2) {
    if (a[(y * BOX_W + x) * 4 + 3] > 128) filled.push(x, y);
  }
  const out = new Float32Array(N * 3);
  const count = filled.length / 2;
  for (let i = 0; i < N; i++) {
    const k = Math.floor(Math.random() * count) * 2;
    // キャンバスは下向きが +、カメラ(下で作る)は上向きが + なので反転
    out[i * 3] = CX - BOX_W / 2 + filled[k] + Math.random() * 2;
    out[i * 3 + 1] = 1080 - (CY - BOX_H / 2 + filled[k + 1] + Math.random() * 2);
  }
  return out;
}

export function createParticles({ shared, slideEl, reduced, renderer, invalidate, W, H }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070b16);
  // 1920×1080 のピクセル座標そのままで置けるカメラ(左下が 0,0)
  const camera = new THREE.OrthographicCamera(0, W, H, 0, -10, 10);

  const geo = new THREE.BufferGeometry();
  const scatter = new Float32Array(N * 3);
  const seed = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    scatter[i * 3] = 760 + Math.random() * 1160;
    scatter[i * 3 + 1] = Math.random() * H;
    seed[i] = Math.random();
  }
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));   // 使わないが必須
  geo.setAttribute('aScatter', new THREE.BufferAttribute(scatter, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  geo.setAttribute('aTargetA', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  geo.setAttribute('aTargetB', new THREE.BufferAttribute(new Float32Array(N * 3), 3));

  const uniforms = {
    uTime: shared.uTime,
    uGather: { value: 0 },
    uMorph: { value: 0 },
    uSize: { value: 4.5 },
    uPixelRatio: { value: 1 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending,   // 重なった粒は明るく足し合わせる
  });
  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;   // 位置は GPU で決めるので、JS 側の見切り判定は使えない
  scene.add(points);

  // フォントが読み込まれてから文字を拾う(読み込み前だと別のフォントの形になる)
  const TEXT_A = '5兆150億円', TEXT_B = '83.9%';
  document.fonts.load(`900 200px "Noto Sans JP"`, TEXT_A + TEXT_B).then(() => {
    geo.attributes.aTargetA.array.set(sampleText(TEXT_A));
    geo.attributes.aTargetB.array.set(sampleText(TEXT_B));
    geo.attributes.aTargetA.needsUpdate = true;
    geo.attributes.aTargetB.needsUpdate = true;
    invalidate();
  });

  const label = slideEl.querySelector('.figure-label');
  const LABELS = ['売上(2026年3月期)', '日本以外の売上の割合'];
  function tween(u, value, duration) {
    if (reduced) { u.value = value; invalidate(); return; }   // 終わりの状態を直接描く
    gsap.to(u, { value, duration, ease: 'power2.inOut', overwrite: true });
  }
  const btns = slideEl.querySelectorAll('[data-act]');
  function press(act) {
    btns.forEach((b) => b.setAttribute('aria-pressed', b.dataset.act === act));
    if (act === 'scatter') { tween(uniforms.uGather, 0, 1.6); label.style.opacity = 0; return; }
    const m = act === 'b' ? 1 : 0;
    if (uniforms.uGather.value < 0.99) tween(uniforms.uGather, 1, 2.2);
    tween(uniforms.uMorph, m, 1.8);
    label.textContent = LABELS[m];
    label.style.opacity = 1;
  }
  btns.forEach((b) => b.addEventListener('click', () => press(b.dataset.act)));

  return {
    scene, camera,
    enter() {
      // 入るたびに、散った状態から集める
      uniforms.uGather.value = reduced ? 1 : 0;
      press(uniforms.uMorph.value > 0.5 ? 'b' : 'a');
    },
    update() {
      uniforms.uPixelRatio.value = renderer.getPixelRatio();
    },
  };
}
