// B. データで色が変わる地球儀。
// 光と影は Three.js の MeshStandardMaterial に任せ、色を決める部分だけを
// onBeforeCompile でシェーダーに差し込む(書き方の比較の2つ目)。
import * as THREE from 'three';
import { gsap } from 'gsap';
import { geoEquirectangular, geoPath, geoCentroid } from 'd3-geo';
import { feature } from 'topojson-client';

/* ---------- データ: ダイキン工業 2026年3月期 決算短信の地域別売上(百万円) ---------- */
// id は地域の番号。地図の画像(下で作る)の赤の値に、この番号を書き込む
const REGIONS = [
  { id: 1, name: '米国', v: 1786513, prev: 1636043, lat: 39, lon: -98 },
  { id: 2, name: '欧州', v: 857796, prev: 780118, lat: 50, lon: 10 },
  { id: 3, name: '日本', v: 809636, prev: 785044, lat: 36, lon: 138 },
  { id: 4, name: 'アジア・オセアニア', v: 711228, prev: 723433, lat: 10, lon: 110 },
  { id: 5, name: '中国', v: 471917, prev: 494226, lat: 34, lon: 106 },
];
const OTHER = { name: 'その他', v: 377943, prev: 333469 };
const TOTAL = 5015036;
REGIONS.forEach((r) => {
  r.share = r.v / TOTAL;
  r.growth = r.v / r.prev - 1;
});

// 国 → 地域の割り当て(作図のための目安。決算短信の区分と完全には一致しない)
function regionOf(f) {
  const id = String(f.id);
  if (id === '840') return 1;                 // 米国
  if (id === '392') return 3;                 // 日本
  if (id === '156') return 5;                 // 中国
  const [lon, lat] = geoCentroid(f);
  if (lon > -25 && lon < 45 && lat > 34 && lat < 72) return 2;   // 欧州
  if (lon > 65 && lat > -50 && lat < 39) return 4;               // アジア・オセアニア
  return 6;                                   // その他(色を付けない陸地)
}

/* ---------- 差し込む GLSL ---------- */
const VERT_HEAD = /* glsl */ `
varying vec2 vRegionUv;      // 地図の画像を引く位置(フラグメントへ申し送る)
`;
const FRAG_HEAD = /* glsl */ `
uniform sampler2D uRegionTex; // 地域の番号を書いた地図の画像(赤=番号、緑=陸、青=国境)
uniform float uShare[7];      // 地域ごとの構成比(最大を 1 にならした値)。添字が地域の番号
uniform float uGrowth[7];     // 地域ごとの前期比(±15% を ±1 にならした値)
uniform float uMode;          // 0 = 構成比で塗る、1 = 前期比で塗る(途中の値なら混ざる)
uniform float uReveal;        // 0 = 灰色、1 = データの色(スライドに入ったときに 0→1)
uniform float uHover;         // カーソルを合わせた地域の番号(なければ -1)
varying vec2 vRegionUv;
`;
const FRAG_COLOR = /* glsl */ `
  // ---- ここから差し込んだ部分: 地域の番号を読んで、データで色を決める ----
  vec4 reg = texture2D(uRegionTex, vRegionUv);
  int id = int(floor(reg.r * 255.0 / 30.0 + 0.5));   // 赤の値 30, 60, 90… を 1, 2, 3… に戻す
  bool land = reg.g > 0.5;
  bool hasData = id >= 1 && id <= 5;

  // 構成比: 大きいほど明るい青(1色の濃淡)
  vec3 seq = mix(vec3(0.10, 0.20, 0.36), vec3(0.40, 0.85, 1.00), uShare[id]);
  // 前期比: 増えたら青、減ったらオレンジ、0 なら灰色(2色に分かれる)
  float g = uGrowth[id];
  vec3 neutral = vec3(0.55, 0.57, 0.60);
  vec3 div = g >= 0.0 ? mix(neutral, vec3(0.15, 0.55, 1.0), g)
                      : mix(neutral, vec3(1.0, 0.50, 0.15), -g);
  vec3 dataCol = mix(seq, div, uMode);

  vec3 ocean = vec3(0.04, 0.08, 0.15);
  vec3 others = vec3(0.24, 0.27, 0.32);
  vec3 col = ocean;
  if (land) col = hasData ? mix(others, dataCol, uReveal) : others;
  if (hasData && float(id) == uHover) col += 0.18;          // 選んだ地域を明るく
  if (land && reg.b > 0.5) col *= 0.55;                       // 国境の線
  diffuseColor.rgb = col;
  // ---- 差し込みここまで ----
`;

export function createGlobe({ slideEl, reduced, invalidate, toDeck, W, H }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1220);
  const camera = new THREE.PerspectiveCamera(32, W / H, 0.1, 100);
  camera.position.set(0, 0, 9);
  // 地球儀を画面の右寄りに見せる(カメラの向きは変えず、写す範囲だけずらす)
  camera.setViewOffset(W, H, -400, 0, W, H);

  scene.add(new THREE.AmbientLight(0xffffff, 2.0));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-4, 3, 6);
  scene.add(sun);

  /* --- 地域の番号を書いた地図の画像(正距円筒図法。球の UV とそのまま合う) --- */
  const TW = 2048, TH = 1024;
  const ids = new Uint8Array(TW * TH);        // ピクセルごとの地域番号(カーソル判定にも使う)
  const canvas = document.createElement('canvas');
  canvas.width = TW; canvas.height = TH;
  const tex = new THREE.CanvasTexture(canvas);
  // 番号を混ぜない: 隣のピクセルと平均すると、別の地域の番号になってしまう
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace;

  const uniforms = {
    uRegionTex: { value: tex },
    uShare: { value: [0, ...REGIONS.map((r) => r.share / REGIONS[0].share), 0] },
    uGrowth: { value: [0, ...REGIONS.map((r) => Math.max(-1, Math.min(1, r.growth / 0.15))), 0] },
    uMode: { value: 0 },
    uReveal: { value: 0 },
    uHover: { value: -1 },
  };

  const material = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    // 頂点シェーダー: UV をフラグメントへ渡す1行を足す
    shader.vertexShader = VERT_HEAD + shader.vertexShader.replace(
      '#include <uv_vertex>',
      '#include <uv_vertex>\n  vRegionUv = uv;',
    );
    // フラグメントシェーダー: 色が決まった直後(color_fragment)に、データの色で上書きする。
    // 光と影の計算はこの後に Three.js のコードがそのまま行う
    shader.fragmentShader = FRAG_HEAD + shader.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\n' + FRAG_COLOR,
    );
  };

  const globe = new THREE.Mesh(new THREE.SphereGeometry(1.95, 96, 64), material);
  globe.rotation.set(0.35, -0.6, 0);
  scene.add(globe);

  fetch('https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json')
    .then((r) => r.json())
    .then((topo) => {
      const countries = feature(topo, topo.objects.countries).features;
      const proj = geoEquirectangular().scale(TW / (2 * Math.PI)).translate([TW / 2, TH / 2]);
      const c2 = canvas.getContext('2d', { willReadFrequently: true });
      const path = geoPath(proj, c2);
      const groups = new Map();
      countries.forEach((f) => {
        const r = regionOf(f);
        if (!groups.has(r)) groups.set(r, []);
        groups.get(r).push(f);
      });
      // 地域ごとに白で塗り、半分以上塗れたピクセルにだけ番号を書く(境目の中間色を作らない)
      const out = new ImageData(TW, TH);
      const fillPass = (draw, write) => {
        c2.clearRect(0, 0, TW, TH);
        draw();
        const a = c2.getImageData(0, 0, TW, TH).data;
        for (let p = 0; p < TW * TH; p++) if (a[p * 4 + 3] >= 128) write(p);
      };
      groups.forEach((fs, r) => {
        fillPass(() => {
          c2.fillStyle = '#fff';
          c2.beginPath(); fs.forEach((f) => path(f)); c2.fill();
        }, (p) => { out.data[p * 4] = r * 30; out.data[p * 4 + 1] = 255; ids[p] = r; });
      });
      fillPass(() => {
        c2.strokeStyle = '#fff'; c2.lineWidth = 2;
        c2.beginPath(); countries.forEach((f) => path(f)); c2.stroke();
      }, (p) => { out.data[p * 4 + 2] = 255; });
      for (let p = 0; p < TW * TH; p++) out.data[p * 4 + 3] = 255;
      c2.putImageData(out, 0, 0);
      tex.needsUpdate = true;
      invalidate();
    });

  /* --- 操作: ドラッグで回す、カーソルで地域を調べる --- */
  const stage = slideEl.querySelector('.stage');
  const tip = slideEl.querySelector('.tip');
  const ray = new THREE.Raycaster();
  const fmt = (v) => `${Math.round(v / 100).toLocaleString('ja-JP')}億円`;
  const pct = (x, sign) => `${sign && x > 0 ? '+' : ''}${(x * 100).toFixed(1)}%`;
  let drag = null;
  let spin = reduced ? 0 : 0.05;              // 自動でゆっくり回る(動きを減らす設定では止める)

  function pick(e) {
    const p = toDeck(e);
    ray.setFromCamera(new THREE.Vector2(p.x / W * 2 - 1, 1 - p.y / H * 2), camera);
    const hit = ray.intersectObject(globe)[0];
    if (!hit) return { p, region: null };
    const x = Math.min(TW - 1, Math.floor(hit.uv.x * TW));
    const y = Math.min(TH - 1, Math.floor((1 - hit.uv.y) * TH));
    return { p, region: REGIONS.find((r) => r.id === ids[y * TW + x]) || null };
  }
  function hover(region, p) {
    uniforms.uHover.value = region ? region.id : -1;
    slideEl.querySelectorAll('[data-region]').forEach((b) => b.classList.toggle('on', region && +b.dataset.region === region.id));
    if (region && p) {
      tip.innerHTML = `<b>${region.name}</b>${fmt(region.v)}<br>構成比 ${pct(region.share)}・前期比 ${pct(region.growth, true)}`;
      tip.style.transform = `translate(${p.x + 24}px, ${p.y + 24}px)`;
      tip.hidden = false;
    } else tip.hidden = true;
    invalidate();
  }
  stage.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, y: e.clientY, ry: globe.rotation.y, rx: globe.rotation.x };
    stage.setPointerCapture(e.pointerId);
    gsap.killTweensOf(globe.rotation);
  });
  stage.addEventListener('pointermove', (e) => {
    if (drag) {
      const s = 0.006;
      globe.rotation.y = drag.ry + (e.clientX - drag.x) * s;
      globe.rotation.x = Math.max(-1, Math.min(1, drag.rx + (e.clientY - drag.y) * s));
      invalidate();
    }
    const { p, region } = pick(e);
    hover(region, p);
  });
  const end = () => { drag = null; };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
  stage.addEventListener('pointerleave', () => hover(null));

  // 地域のボタン: 合わせると、その地域を正面に回す
  function turnTo(r) {
    const lon = r.lon * Math.PI / 180;
    // Three.js の球では経度 0 が +X、東経 90 度が -Z を向く。経度 L を正面(+Z)に回す角度は -L - 90°
    const y = -lon - Math.PI / 2;
    const cur = globe.rotation.y;
    const target = cur + Math.atan2(Math.sin(y - cur), Math.cos(y - cur));   // 近い向きに回る
    const x = r.lat * Math.PI / 180 * 0.8;
    if (reduced) { globe.rotation.set(x, target, 0); invalidate(); return; }
    gsap.to(globe.rotation, { x, y: target, duration: 1.1, ease: 'power2.inOut', overwrite: true, onUpdate: invalidate });
  }
  slideEl.querySelectorAll('[data-region]').forEach((b) => {
    const r = REGIONS.find((x) => x.id === +b.dataset.region);
    b.querySelector('.v').textContent = `${pct(r.share)}`;
    b.querySelector('.g').textContent = pct(r.growth, true);
    b.addEventListener('pointerenter', () => { hover(r); turnTo(r); });
    b.addEventListener('focus', () => { hover(r); turnTo(r); });
    b.addEventListener('click', () => { hover(r); turnTo(r); });
  });
  slideEl.querySelector('.other-v').textContent = `${(OTHER.v / TOTAL * 100).toFixed(1)}%`;

  // 構成比 / 前期比 の切り替え: uniform を GSAP で 0↔1 に動かすだけで、色がなめらかに変わる
  const modeBtns = slideEl.querySelectorAll('[data-mode]');
  modeBtns.forEach((b) => b.addEventListener('click', () => {
    const m = +b.dataset.mode;
    modeBtns.forEach((x) => x.setAttribute('aria-pressed', x === b));
    slideEl.classList.toggle('mode-growth', m === 1);
    if (reduced) { uniforms.uMode.value = m; invalidate(); return; }
    gsap.to(uniforms.uMode, { value: m, duration: 0.8, ease: 'power2.inOut', onUpdate: invalidate });
  }));

  return {
    scene, camera,
    enter() {
      // スライドに入ったら、灰色 → データの色へ
      if (reduced) { uniforms.uReveal.value = 1; return; }
      uniforms.uReveal.value = 0;
      gsap.to(uniforms.uReveal, { value: 1, duration: 1.2, delay: 0.5, ease: 'power2.out' });
    },
    leave() { hover(null); },
    update(dt) {
      if (!drag && !gsap.isTweening(globe.rotation)) globe.rotation.y += spin * dt;
    },
  };
}
