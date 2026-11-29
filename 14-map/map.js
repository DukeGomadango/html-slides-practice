// 世界地図(SVG)とカメラ。外からは「進み具合 p(0〜段階数-1)」を渡すだけ(07 の scene.js と同じ入口)。
import * as d3 from 'd3';
import { feature } from 'topojson-client';
import { PLACES } from './places.js';

const LAND_URL = 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/land-50m.json';
const BASE = 1000;                                  // 投影の基準の幅(この座標でカメラを考える)

const clamp01 = (x) => Math.max(0, Math.min(1, x));
// 段階の前後は止め、間だけ動かす(07 と同じ)
const hold = (t) => { const x = clamp01((t - 0.15) / 0.7); return x * x * (3 - 2 * x); };

/**
 * @param {SVGSVGElement} svg
 * @param {HTMLElement} labelLayer
 * @param {{ focus: (string[]|null)[], reduceMotion: boolean }} opts
 *   focus[i] = その段階で寄る地域のキー。null なら世界全体
 */
export function createMap(svg, labelLayer, { focus, reduceMotion }) {
  // 投影: Equal Earth。基準の幅 BASE に地球全体を収める
  const sphere = { type: 'Sphere' };
  const projection = d3.geoEqualEarth().fitWidth(BASE, sphere);
  const geoPath = d3.geoPath(projection);
  const [[sx0, sy0], [sx1, sy1]] = geoPath.bounds(sphere);

  const root = d3.select(svg);
  const world = root.append('g').attr('class', 'world');   // ここに transform を掛ける
  world.append('path').attr('class', 'sphere').attr('d', geoPath(sphere));
  world.append('path').attr('class', 'graticule').attr('d', geoPath(d3.geoGraticule10()));
  const landPath = world.append('path').attr('class', 'land');
  const dotLayer = root.append('g').attr('class', 'dots'); // 点は画面の座標で置く(拡大しても大きさが変わらない)

  const places = PLACES.map((p) => ({ ...p, xy: projection([p.lon, p.lat]) }));
  const dots = dotLayer.selectAll('circle').data(places).join('circle').attr('r', 5);
  const labels = d3.select(labelLayer).selectAll('div').data(places).join('div').attr('class', 'place');

  const ready = d3.json(LAND_URL).then((topo) => {
    landPath.attr('d', geoPath(feature(topo, topo.objects.land)));
  });

  // ---- 画面の大きさから、段階ごとのカメラ [cx, cy, w] を決める ----
  // w = 画面の横幅に映る、基準座標での幅。図の中心は文章と反対側へずらす
  let W = 0, H = 0, views = [], focusPt = [0, 0], bounds = null, fontPx = 13;
  const measureCtx = document.createElement('canvas').getContext('2d');
  const widthCache = new Map();
  const textWidth = (t) => {
    if (!widthCache.has(t)) widthCache.set(t, Math.ceil(measureCtx.measureText(t).width) + 2);
    return widthCache.get(t);
  };
  function layout() {
    W = svg.clientWidth; H = svg.clientHeight;
    root.attr('viewBox', `0 0 ${W} ${H}`);
    const mobile = W <= 768;
    // 図を見せる枠(画面の座標)。横長は右 58%、縦長(スマホ)は上 55%
    const area = mobile
      ? { x: W * 0.04, y: H * 0.08, w: W * 0.92, h: H * 0.47 }
      : { x: W * 0.40, y: H * 0.10, w: W * 0.56, h: H * 0.80 };
    focusPt = [area.x + area.w / 2, area.y + area.h / 2];
    // ラベルを置いてよい枠(図の枠を少し広げたもの)。はみ出すラベルは出さない
    bounds = mobile
      ? { x0: 4, y0: 56, x1: W - 4, y1: area.y + area.h + H * 0.04 }
      : { x0: W * 0.37, y0: 60, x1: W - 8, y1: H - 8 };
    // スマホは国名を省いて短くする。ラベルの幅は canvas の measureText で測る(DOM を読まない)
    for (const d of places) d.label = mobile ? d.name.replace(/\(.+\)$/, '') : d.name;
    fontPx = mobile ? 11 : 13;
    measureCtx.font = `700 ${fontPx}px "Noto Sans JP", sans-serif`;
    widthCache.clear();

    views = focus.map((keys) => {
      let x0, y0, x1, y1, pad;
      if (!keys) { [x0, y0, x1, y1] = [sx0, sy0, sx1, sy1]; pad = 1.0; }
      else {
        const xy = places.filter((p) => keys.includes(p.region)).map((p) => p.xy);
        [x0, x1] = d3.extent(xy, (d) => d[0]);
        [y0, y1] = d3.extent(xy, (d) => d[1]);
        pad = 1.6;                                   // 点の外側にラベルぶんの余白
      }
      const bw = Math.max(x1 - x0, 18) * pad;        // 寄りすぎない(基準座標で最低 18 ≒ 経度 6°)
      const bh = Math.max(y1 - y0, 12) * pad;
      const s = Math.min(area.w / bw, area.h / bh);  // 拡大率(基準座標 → 画面)
      return [(x0 + x1) / 2, (y0 + y1) / 2, W / s];
    });
  }

  // ---- カメラを置く ----
  let current = null;                                // 今のカメラ [cx, cy, w]
  function apply(view, active, labeled) {
    current = view;
    const [cx, cy, w] = view;
    const s = W / w;
    const tx = focusPt[0] - cx * s, ty = focusPt[1] - cy * s;
    world.attr('transform', `translate(${tx},${ty}) scale(${s})`);
    for (const d of places) { d.sx = d.xy[0] * s + tx; d.sy = d.xy[1] * s + ty; }
    dots.attr('cx', (d) => d.sx).attr('cy', (d) => d.sy)
      .classed('on', (d) => active.has(d.region));
    placeLabels(labeled);
  }

  // ラベルの置き場所を決める
  // 1. 画面上で近い点をまとめる: 同じ国なら 36px 以内、国が違っても 14px 以内(点が重なる)なら
  //    1つのラベルにする(「堺・摂津(大阪)」)
  // 2. 決めた側 → 右 → 左 → 上 → 下 の順に試し、枠からはみ出さず、
  //    ほかの点・置いたラベルと重ならない最初の場所に置く。どこもだめなら出さない
  const GAP = 9, MERGE_SAME = 36, MERGE_ANY = 14;
  // g = まとめた点の範囲 { x0, x1, y0, y1, cx, cy }。左右は端の点から、上下は真ん中から
  const boxAt = (g, side) => {
    const w = textWidth(g.text), h = fontPx + 2;   // 当たりは文字の高さだけ(行の余白は含めない)
    if (side === 'r') return [g.x1 + GAP, g.cy - h / 2, w, h];
    if (side === 'l') return [g.x0 - GAP - w, g.cy - h / 2, w, h];
    if (side === 't') return [g.cx - w / 2, g.y0 - GAP + 2 - h, w, h];
    return [g.cx - w / 2, g.y1 + GAP - 2, w, h];
  };
  const hit = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
  const tailOf = (name) => name.match(/\(.+\)$/)?.[0] ?? '';
  // 「A(マレーシア)」「B(マレーシア)」→「A・B(マレーシア)」。国が違えばそのままつなぐ
  const joinNames = (names) => {
    const tails = new Set(names.map(tailOf));
    return tails.size === 1 ? names.map((n) => n.slice(0, n.length - tailOf(n).length)).join('・') + [...tails][0] : names.join('・');
  };
  function placeLabels(labeled) {
    const shown = places.filter((d) => labeled.has(d.region));
    const groups = [];
    for (const d of shown) {
      const g = groups.find((g) => g.members.some((m) => {
        const dist = Math.hypot(m.sx - d.sx, m.sy - d.sy);
        return dist < MERGE_ANY || (dist < MERGE_SAME && tailOf(m.name) === tailOf(d.name));
      }));
      if (g) g.members.push(d);
      else groups.push({ side: d.side, members: [d] });
    }
    for (const g of groups) {
      const xs = g.members.map((d) => d.sx), ys = g.members.map((d) => d.sy);
      Object.assign(g, { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) });
      g.cx = (g.x0 + g.x1) / 2; g.cy = (g.y0 + g.y1) / 2;
    }
    const taken = shown.map((d) => [d.sx - 6, d.sy - 6, 12, 12]);   // 点そのもの
    const inside = (b) => b[0] >= bounds.x0 && b[1] >= bounds.y0 && b[0] + b[2] <= bounds.x1 && b[1] + b[3] <= bounds.y1;
    for (const d of places) d.box = null;
    for (const g of groups) {
      g.text = joinNames(g.members.map((d) => d.label));
      for (const side of [g.side, 'r', 'l', 't', 'b']) {
        const b = boxAt(g, side);
        if (inside(b) && !taken.some((t) => hit(b, t))) {
          g.members[0].box = b; g.members[0].text = g.text; taken.push(b); break;
        }
      }
    }
    // ラベルの要素は、まとめた先頭の点のものを使う
    labels.classed('on', (d) => !!d.box)
      .text((d) => (d.box ? d.text : d.label))
      .style('transform', (d) => (d.box ? `translate(${d.box[0]}px, ${d.box[1]}px)` : null));
  }
  const ALL = new Set(places.map((d) => d.region));
  const NONE = new Set();
  const activeOf = (i) => (focus[i] ? new Set(focus[i]) : ALL);

  // 段階 i → i+1 の間: interpolateZoom で「引いてから寄る」
  let p = 0, interps = [];
  // 図の大きさが 0(読み込み直後や、確認用のペインが隠れているとき)は計算しない。
  // 0 のまま計算すると拡大率が 0 になり、カメラの幅が 0/0 = NaN になる
  const sized = () => svg.clientWidth > 0 && svg.clientHeight > 0;
  function rebuild() {
    if (!sized()) { views = []; return; }
    layout();
    interps = views.slice(0, -1).map((v, i) => d3.interpolateZoom(v, views[i + 1]));
    render();
  }
  function render() {
    if (!views.length) return;
    const last = views.length - 1;
    const i = Math.min(Math.floor(p), last - 1);
    const t = hold(p - i);
    const step = Math.round(p);
    // ラベルは段階の近くでだけ出す(移動中は消す)
    const near = Math.abs(p - step) < 0.2;
    // 点は今の段階の地域を強調。ラベルは地域に寄っている段階だけ(世界全体のときは出さない)
    apply(last === 0 ? views[0] : interps[i](t), activeOf(step), near && focus[step] ? activeOf(step) : NONE);
    labelLayer.classList.toggle('moving', !near);
  }

  // 段階のあいだを自分で動かす(段階でつなぐ版、または外から goTo されたとき)
  let anim = null;
  function goTo(i) {
    if (!views.length || !current) return;
    if (anim) anim.stop();
    const from = current, to = views[i];
    const interp = d3.interpolateZoom(from, to);
    const duration = Math.min(Math.max(interp.duration, 600), 2200);
    labelLayer.classList.add('moving');
    anim = d3.timer((el) => {
      const t = clamp01(el / duration);
      apply(interp(d3.easeCubicInOut(t)), activeOf(i), NONE);
      if (t >= 1) { anim.stop(); anim = null; p = i; render(); }
    });
  }

  rebuild();
  new ResizeObserver(rebuild).observe(svg);       // 画面の回転・ペインの表示切り替えも拾う
  document.fonts?.ready.then(rebuild);              // ラベルの幅はフォントが届いてから測り直す

  return {
    ready,
    count: views.length,
    /** 連続(scrub): 進み具合をそのまま渡す */
    setProgress(x) { if (anim) { anim.stop(); anim = null; } p = x; render(); },
    /** 段階: その段階まで飛ぶ */
    goTo: reduceMotion ? (i) => { p = i; render(); } : goTo,
    /** 動かさずにその段階を描く */
    jumpTo(i) { if (anim) { anim.stop(); anim = null; } p = i; render(); },
  };
}
