// A. ゆらぐ背景: フラグメントシェーダーだけで描くグラデーション。
// 形は「画面いっぱいの四角」1枚だけ。色はピクセルごとにシェーダーが計算する。
import * as THREE from 'three';
import { NOISE, QUAD_VERT } from './glsl.js';

const FRAG = /* glsl */ `
uniform float uTime;     // uniform: 全ピクセル共通の値。JS が毎フレーム書き換える(経過秒)
uniform vec2 uMouse;     // マウスの位置(0〜1)
varying vec2 vUv;        // このピクセルの位置(0〜1)。頂点シェーダーから届く
${NOISE}
void main() {
  // 横長の画面でも模様が伸びないよう、横を 16:9 に合わせる
  vec2 p = vUv * vec2(16.0 / 9.0, 1.0) * 1.6;

  // ドメインワープ: ノイズの値で座標をずらしてから、もう一度ノイズを引く。
  // 時間 uTime を足しているので、ずれ方が少しずつ変わり、模様がゆらぐ
  vec2 q = vec2(fbm(p + uTime * 0.05),
                fbm(p + vec2(5.2, 1.3) - uTime * 0.04));
  float n = fbm(p + 2.0 * q + uTime * 0.03);

  // ノイズの値(0〜1)を、紺 → 青緑 → 紫 の色に置き換える
  vec3 navy   = vec3(0.04, 0.07, 0.16);
  vec3 teal   = vec3(0.05, 0.45, 0.62);
  vec3 violet = vec3(0.42, 0.24, 0.62);
  vec3 col = mix(navy, teal, smoothstep(0.25, 0.75, n));
  col = mix(col, violet, smoothstep(0.45, 0.9, q.x) * 0.6);

  // マウスの近くだけ明るくする(距離が近いほど 1 に近づく)
  vec2 aspect = vec2(16.0 / 9.0, 1.0);
  float d = distance(vUv * aspect, uMouse * aspect);
  col += vec3(0.35, 0.55, 0.7) * exp(-d * d * 10.0) * 0.45;

  // 左側(文字が乗る側)を暗くして、文字を読みやすくする
  col *= mix(0.55, 1.0, smoothstep(0.05, 0.75, vUv.x));
  gl_FragColor = vec4(col, 1.0);
}
`;

export function createBackground({ shared, slideEl, invalidate, toDeck, W, H }) {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: shared.uTime,                         // 共通の時間(main.js が書き換える)
      uMouse: { value: new THREE.Vector2(0.7, 0.5) },
    },
    vertexShader: QUAD_VERT,
    fragmentShader: FRAG,
  });
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));

  // マウスの位置は、少し遅れてついていくようにする
  const target = new THREE.Vector2(0.7, 0.5);
  slideEl.addEventListener('pointermove', (e) => {
    const p = toDeck(e);
    target.set(p.x / W, 1 - p.y / H);   // 画面は下向きが +、UV は上向きが + なので反転
    invalidate();
  });

  return {
    scene, camera, material,
    update(dt) {
      const m = material.uniforms.uMouse.value;
      m.lerp(target, Math.min(1, dt * 4 || 1));
      if (m.distanceTo(target) > 0.002) invalidate();
    },
  };
}
