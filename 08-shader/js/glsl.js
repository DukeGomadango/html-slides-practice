// 何枚ものシェーダーで使い回す GLSL の部品。
// JS の文字列として持っておき、シェーダーの先頭に足して使う。

export const NOISE = /* glsl */ `
// ---- ノイズ(なめらかな乱数) ----
// hash: 座標 → 0〜1 のでたらめな値。同じ座標なら必ず同じ値を返す
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
// バリューノイズ: 格子の4つの角の乱数を、なめらかに混ぜる
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);   // 角の近くでゆっくり変わるようにする曲線
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
// fbm: 細かさの違うノイズを4枚重ねる(雲や煙のようなムラになる)
// 重ねる枚数を増やすほど細かくなるが、そのぶん重くなる
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p *= 2.02;
    a *= 0.5;
  }
  return v;
}
`;

// 画面いっぱい・パネルいっぱいの四角に貼るだけの頂点シェーダー。
// 位置はそのまま変換し、UV(0〜1 の座標)をフラグメントシェーダーへ渡す。
export const QUAD_VERT = /* glsl */ `
varying vec2 vUv;               // varying: 頂点 → フラグメントへの申し送り(途中は自動で補間される)
void main() {
  vUv = uv;                     // uv は Three.js が用意する attribute(頂点ごとの値)
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// ディゾルブ: 2枚の絵を、ノイズのしきい値で虫食いのように入れ替える。
// ページ送り(main.js)と、E のスライドのパネルで同じものを使う。
export const DISSOLVE_FRAG = /* glsl */ `
uniform sampler2D tFrom;        // 前の絵
uniform sampler2D tTo;          // 次の絵
uniform float uProgress;        // 0 = 前の絵だけ、1 = 次の絵だけ
uniform float uEdge;            // 境目の帯の幅
uniform float uAspect;          // 横 ÷ 縦。ノイズの粒を真ん丸にするため
varying vec2 vUv;
${NOISE}
void main() {
  // 1. ピクセルごとに「入れ替わる順番」をノイズで決める(0〜1 にならす)
  float n = clamp((fbm(vUv * vec2(uAspect, 1.0) * 5.0) - 0.15) / 0.7, 0.0, 1.0);
  // 2. しきい値 t を 0 → 1+幅 まで動かす。n が t より小さいピクセルから次の絵になる
  float t = uProgress * (1.0 + uEdge);
  float keep = smoothstep(t - uEdge, t, n);     // 1 = まだ前の絵、0 = もう次の絵
  vec3 col = mix(texture2D(tTo, vUv).rgb, texture2D(tFrom, vUv).rgb, keep);
  // 3. 入れ替わりの境目(keep が 0.5 付近)を光らせる
  float rim = keep * (1.0 - keep) * 4.0;
  col += vec3(1.0, 0.62, 0.25) * rim * 1.2;
  gl_FragColor = vec4(col, 1.0);
}
`;
