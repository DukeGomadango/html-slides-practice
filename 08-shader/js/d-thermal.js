// D. 温度の流れ: エアコンの吹き出し温度(スライダー)を uniform で渡し、
// 部屋の断面の温度をピクセルごとに計算して色にする。
// 計算で解いた気流ではなく、「冷気は沈み、暖気は浮く」を見せるための模式図。
import * as THREE from 'three';
import { NOISE, QUAD_VERT } from './glsl.js';

const FRAG = /* glsl */ `
uniform float uTime;
uniform float uOutlet;   // 吹き出し温度(℃)。スライダーの値
uniform float uRoom;     // 部屋の温度(℃)
varying vec2 vUv;        // 部屋の断面の中の位置。x は右へ、y は上へ 0〜1
${NOISE}

// 温度(℃)→ 色。16℃ 以下は青、26℃ は灰白、36℃ 以上は赤
vec3 tempColor(float T) {
  float k = clamp((T - 16.0) / 20.0, 0.0, 1.0);
  vec3 cold = vec3(0.12, 0.42, 0.95);
  vec3 mid  = vec3(0.80, 0.82, 0.86);
  vec3 hot  = vec3(0.95, 0.30, 0.18);
  return k < 0.5 ? mix(cold, mid, k * 2.0) : mix(mid, hot, k * 2.0 - 1.0);
}

void main() {
  float x = vUv.x;
  float y = vUv.y;

  // 浮力: 吹き出す空気が部屋より暖かければ +(上がる)、冷たければ -(沈む)
  float b = clamp((uOutlet - uRoom) / 20.0, -1.0, 1.0);

  // 吹き出し口(左の壁の上 y=0.86)から斜め下へ出た風の、中心線の高さ
  float center = 0.86 - 0.28 * x + b * 0.9 * x * x;   // 進むほど浮力で曲がる
  center = clamp(center, 0.05, 0.95);
  float width = 0.035 + 0.2 * x;                       // 風は進むほど広がる

  // 時間とともに右へ流れるノイズで、風の中心線をゆらす
  float n = fbm(vec2(x * 4.0 - uTime * 0.8, y * 4.0)) - 0.5;
  float dy = (y - center + n * 0.12) / width;
  float jet = exp(-dy * dy) * exp(-x * 1.3);           // 風の芯で 1、離れるほど・進むほど 0 へ

  // 冷たい空気は床に、暖かい空気は天井にたまる
  float floorPool = smoothstep(0.35, 0.0, y) * max(-b, 0.0);
  float ceilPool  = smoothstep(0.65, 1.0, y) * max(b, 0.0);
  float pool = (floorPool + ceilPool) * (0.6 + 0.4 * n);

  // 吹き出し温度と部屋の温度を、風の強さ・たまり具合で混ぜる
  float k = clamp(jet + pool * 0.7, 0.0, 1.0);
  float T = mix(uRoom, uOutlet, k);
  vec3 col = tempColor(T);

  // 風の筋: 流れる向きに動く縞を、風の芯の近くにだけ薄く重ねる
  float streak = sin(x * 34.0 - uTime * 5.0 + n * 9.0);
  col += 0.10 * smoothstep(0.55, 1.0, streak) * jet;

  // 床と天井の線
  col = mix(col, vec3(0.06, 0.08, 0.12), smoothstep(0.012, 0.0, y) + smoothstep(0.988, 1.0, y));
  gl_FragColor = vec4(col, 1.0);
}
`;

// パネルの位置と大きさ(1920×1080 の座標、左上基準)。E のスライドでも使うので 16:9 にする
export const PANEL = { x: 800, y: 250, w: 1000, h: 562 };

export function createThermal({ shared, slideEl, invalidate, W, H }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1220);
  const camera = new THREE.OrthographicCamera(0, W, H, 0, -10, 10);

  const uniforms = {
    uTime: shared.uTime,
    uOutlet: { value: 14 },
    uRoom: { value: 26 },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: QUAD_VERT, fragmentShader: FRAG });
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(PANEL.w, PANEL.h), material);
  panel.position.set(PANEL.x + PANEL.w / 2, H - (PANEL.y + PANEL.h / 2), 0);
  scene.add(panel);

  // スライダー → uniform。値を書き換えるだけで、次のコマから色が変わる
  const slider = slideEl.querySelector('input[type=range]');
  const out = slideEl.querySelector('.outlet-v');
  const modeLabel = slideEl.querySelector('.mode-label');
  function set(v) {
    uniforms.uOutlet.value = v;
    slider.value = v;
    out.textContent = `${v}℃`;
    modeLabel.textContent = v < uniforms.uRoom.value - 1 ? '冷房' : v > uniforms.uRoom.value + 1 ? '暖房' : '送風';
    invalidate();
  }
  slider.addEventListener('input', () => set(+slider.value));
  slideEl.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => set(+b.dataset.preset)));
  set(14);

  return { scene, camera, material };
}
