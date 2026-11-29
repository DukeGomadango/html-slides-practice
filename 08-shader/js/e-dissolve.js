// E. ディゾルブ: ページ送りで使っているシェーダー(glsl.js の DISSOLVE_FRAG)を、
// スライダーで止めながら見られるようにしたもの。
// 混ぜる2枚の絵は、A の背景と D の温度の流れ。同じマテリアルを別の四角に貼り、絵(レンダーターゲット)に描く。
import * as THREE from 'three';
import { gsap } from 'gsap';
import { QUAD_VERT, DISSOLVE_FRAG } from './glsl.js';
import { PANEL } from './d-thermal.js';

export function createDissolve({ renderer, slideEl, sources, reduced, settings, invalidate, W, H }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1220);
  const camera = new THREE.OrthographicCamera(0, W, H, 0, -10, 10);

  // 絵を描くための小さなシーン: 画面いっぱいの四角に、A・D のマテリアルを貼る
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const makeQuad = (material) => {
    const s = new THREE.Scene();
    s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));
    return s;
  };
  const srcA = makeQuad(sources[0].material);   // A. ゆらぐ背景
  const srcB = makeQuad(sources[3].material);   // D. 温度の流れ
  const rtA = new THREE.WebGLRenderTarget(1, 1);
  const rtB = new THREE.WebGLRenderTarget(1, 1);

  const uniforms = {
    tFrom: { value: rtA.texture },
    tTo: { value: rtB.texture },
    uProgress: { value: 0.45 },
    uEdge: { value: 0.12 },
    uAspect: { value: PANEL.w / PANEL.h },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: QUAD_VERT, fragmentShader: DISSOLVE_FRAG });
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(PANEL.w, PANEL.h), material);
  panel.position.set(PANEL.x + PANEL.w / 2, H - (PANEL.y + PANEL.h / 2), 0);
  scene.add(panel);

  /* --- 操作 --- */
  const prog = slideEl.querySelector('[name=progress]');
  const edge = slideEl.querySelector('[name=edge]');
  const progV = slideEl.querySelector('.progress-v');
  const edgeV = slideEl.querySelector('.edge-v');
  const sync = () => {
    progV.textContent = uniforms.uProgress.value.toFixed(2);
    edgeV.textContent = uniforms.uEdge.value.toFixed(2);
    prog.value = uniforms.uProgress.value;
    invalidate();
  };
  prog.addEventListener('input', () => { gsap.killTweensOf(uniforms.uProgress); uniforms.uProgress.value = +prog.value; sync(); });
  edge.addEventListener('input', () => { uniforms.uEdge.value = +edge.value; sync(); });
  slideEl.querySelector('[data-act=play]').addEventListener('click', () => {
    const to = uniforms.uProgress.value < 0.5 ? 1 : 0;
    if (reduced) { uniforms.uProgress.value = to; sync(); return; }
    gsap.to(uniforms.uProgress, { value: to, duration: 1.4, ease: 'power1.inOut', overwrite: true, onUpdate: sync });
  });
  const toggle = slideEl.querySelector('[name=use-dissolve]');
  toggle.checked = settings.dissolve && !reduced;
  toggle.disabled = reduced;   // 動きを減らす設定のときは、ページ送りは常に即時
  toggle.addEventListener('change', () => { settings.dissolve = toggle.checked; });
  sync();

  return {
    scene, camera,
    resize() {
      // パネルの大きさぶんだけの解像度で描く
      const pr = renderer.getPixelRatio();
      rtA.setSize(Math.round(PANEL.w * pr), Math.round(PANEL.h * pr));
      rtB.setSize(Math.round(PANEL.w * pr), Math.round(PANEL.h * pr));
    },
    update() {
      // 毎コマ、混ぜる前の2枚を描き直す(どちらも動いているため)
      renderer.setRenderTarget(rtA);
      renderer.render(srcA, quadCam);
      renderer.setRenderTarget(rtB);
      renderer.render(srcB, quadCam);
    },
  };
}
