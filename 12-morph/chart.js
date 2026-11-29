// 12-morph の2つの版で共通のグラフ。
// 段階ごとの「形」をレイアウト関数(段階 → 各要素の属性)として持ち、
//   goTo(i, ms)  … D3 の transition で段階 i の形へ動かす(段階版)
//   setP(p)      … 段階 floor(p) と ceil(p) の形を混ぜて置く(連続版)
// のどちらでも描けるようにしている。
import * as d3 from 'd3';

/* ===== データ(単位: 百万円)=====
   出典: ダイキン工業「2026年3月期 決算短信〔日本基準〕(連結)」17〜18ページ、セグメント情報の地域別の売上高。 */
export const REGIONS = [
  { id: 'us',    name: '米国',              short: '米国',   fy25: 1636043, fy26: 1786513, color: '#ffb454' },
  { id: 'eu',    name: '欧州',              short: '欧州',   fy25: 780118,  fy26: 857796,  color: '#5ab0ff' },
  { id: 'jp',    name: '日本',              short: '日本',   fy25: 785044,  fy26: 809636,  color: '#7ee0a4' },
  { id: 'asia',  name: 'アジア・オセアニア', short: 'アジア等', fy25: 723433,  fy26: 711228,  color: '#e98ad0' },
  { id: 'cn',    name: '中国',              short: '中国',   fy25: 494226,  fy26: 471917,  color: '#ff7a6b' },
  { id: 'other', name: 'その他',            short: 'その他', fy25: 333469,  fy26: 377943,  color: '#b7a6ff' },
];
REGIONS.forEach((r) => { r.growth = (r.fy26 / r.fy25 - 1) * 100; });
export const YEARS = [
  { id: 'fy25', name: '2025年3月期', short: '25/3期' },
  { id: 'fy26', name: '2026年3月期', short: '26/3期' },
];
const TOTAL = Object.fromEntries(YEARS.map((y) => [y.id, d3.sum(REGIONS, (r) => r[y.id])]));
export const STAGE_COUNT = 5;
const MONO = '#7d91a3';

// 百万円 → 「1兆7,865億円」(億円未満は四捨五入)
export function yen(v, unit = '億円') {
  const oku = Math.round(v / 100);
  const cho = Math.floor(oku / 10000);
  const rest = oku % 10000;
  if (!cho) return `${oku.toLocaleString('ja-JP')}${unit}`;
  return rest ? `${cho}兆${rest.toLocaleString('ja-JP')}${unit}` : `${cho}兆${unit === '億円' ? '円' : ''}`;
}
export const pct = (g) => `${g >= 0 ? '+' : '−'}${Math.abs(g).toFixed(1)}%`;

export function createMorph(container) {
  // データ1件 = 「地域 × 年度」で、要素は最初から最後まで同じ rect を使い回す。
  // キーを `地域_年度` にしておくと、並びが変わっても同じ要素が同じデータを持ち続ける。
  const items = REGIONS.flatMap((r) => YEARS.map((y) => ({ key: `${r.id}_${y.id}`, r, year: y.id, v: r[y.id] })));

  const svg = d3.select(container).append('svg')
    .attr('role', 'img')
    .attr('aria-label', 'ダイキン工業の地域別売上(2025年3月期と2026年3月期)。スクロールに合わせて棒グラフ、積み上げ、散布図へ形が変わる');
  const gAxes = svg.append('g').attr('class', 'axes');
  const gMarks = svg.append('g').attr('class', 'marks');
  const gLabels = svg.append('g').attr('class', 'labels').attr('aria-hidden', 'true');

  const rects = gMarks.selectAll('rect').data(items, (d) => d.key).join('rect');
  rects.append('title').text((d) => `${d.r.name} ${YEARS.find((y) => y.id === d.year).name}: ${yen(d.v)}`);
  const names = gLabels.selectAll('text.name').data(REGIONS, (d) => d.id)
    .join('text').attr('class', 'name').attr('dy', '0.35em');
  const totals = gLabels.selectAll('text.total').data(YEARS, (d) => d.id)
    .join('text').attr('class', 'total').attr('text-anchor', 'middle');

  let W = 0, H = 0, layouts = [], axisGroups = {};
  let current = { p: 0 };

  /* ---------- 大きさが決まったら、軸と5つの段階の形を作り直す ---------- */
  function build() {
    const box = container.getBoundingClientRect();
    W = Math.max(280, box.width); H = Math.max(240, box.height);
    const narrow = W < 640;
    const M = { t: narrow ? 40 : 56, r: narrow ? 12 : 24, b: narrow ? 34 : 44, l: narrow ? 52 : 76 };
    const x0 = M.l, x1 = W - M.r, y0 = H - M.b, y1 = M.t;
    svg.attr('viewBox', `0 0 ${W} ${H}`).attr('width', W).attr('height', H);
    const label = (r) => (narrow ? r.short : r.name);

    // 軸(種類が違う軸は補間しない。全部作って、段階ごとに見せる軸を切り替える)
    const xRegion = d3.scaleBand(REGIONS.map((r) => r.id), [x0, x1]).padding(0.28);
    const yBar = d3.scaleLinear([0, 2000000], [y0, y1]);
    const stackRight = x1 - (narrow ? 86 : 170);           // 積み上げの右に地域名を置く余白
    const xYear = d3.scaleBand(YEARS.map((y) => y.id), [x0, stackRight]).padding(0.38);
    const yStack = d3.scaleLinear([0, 5600000], [y0, y1]);
    const xSales = d3.scaleLinear([0, 2000000], [x0, x1 - (narrow ? 50 : 110)]);
    const yGrowth = d3.scaleLinear([-8, 16], [y0, y1]);

    gAxes.selectAll('*').remove();
    const grid = (g) => g.call((s) => s.select('.domain').remove())
      .call((s) => s.selectAll('.tick line').attr('class', 'grid'));
    const yen0 = (v) => (v === 0 ? '0' : yen(v, narrow ? '' : '億'));
    const title = (g, text) => g.append('text').attr('class', 'title').attr('x', x0 - M.l + 4).attr('y', narrow ? 16 : 22).text(text);
    const mk = (name) => gAxes.append('g').attr('class', `ax ${name}`);
    const fewTicks = narrow ? 4 : 5;

    axisGroups = {
      bar: mk('bar'),        // 段階0〜2: 地域の帯 × 売上
      stack: mk('stack'),    // 段階3: 年度の帯 × 売上合計
      scatter: mk('scatter'),// 段階4: 売上 × 伸び率
    };
    // 0〜2
    axisGroups.bar.append('g').attr('transform', `translate(${x0},0)`)
      .call(d3.axisLeft(yBar).ticks(fewTicks).tickSize(-(x1 - x0)).tickFormat(yen0)).call(grid);
    axisGroups.bar.append('g').attr('transform', `translate(0,${y0})`)
      .call(d3.axisBottom(xRegion).tickSize(0).tickPadding(10).tickFormat((id) => label(REGIONS.find((r) => r.id === id))))
      .call((s) => s.select('.domain').remove());
    // 3
    axisGroups.stack.append('g').attr('transform', `translate(${x0},0)`)
      .call(d3.axisLeft(yStack).ticks(fewTicks).tickSize(-(stackRight - x0)).tickFormat(yen0)).call(grid);
    axisGroups.stack.append('g').attr('transform', `translate(0,${y0})`)
      .call(d3.axisBottom(xYear).tickSize(0).tickPadding(10).tickFormat((id) => YEARS.find((y) => y.id === id)[narrow ? 'short' : 'name']))
      .call((s) => s.select('.domain').remove());
    // 4
    axisGroups.scatter.append('g').attr('transform', `translate(${x0},0)`)
      .call(d3.axisLeft(yGrowth).ticks(6).tickSize(-(x1 - x0)).tickFormat((g) => `${g > 0 ? '+' : ''}${g}%`)).call(grid);
    axisGroups.scatter.append('g').attr('transform', `translate(0,${y0})`)
      .call(d3.axisBottom(xSales).ticks(4).tickSize(6).tickFormat(yen0)).call((s) => s.select('.domain').remove());
    axisGroups.scatter.append('line').attr('class', 'zero')
      .attr('x1', x0).attr('x2', x1).attr('y1', yGrowth(0)).attr('y2', yGrowth(0));
    axisGroups.scatter.append('text').attr('class', 'unit').attr('text-anchor', 'end')
      .attr('x', x1).attr('y', y0 - 8).text('売上(2026年3月期)→');

    title(axisGroups.bar, '地域別の売上');
    title(axisGroups.stack, '連結売上の合計(地域別の内訳)');
    title(axisGroups.scatter, '規模(横)と前期比の伸び(縦)');

    /* ---------- 段階ごとの形(レイアウト関数)---------- */
    const bw = xRegion.bandwidth();
    const s = narrow ? 14 : 20; // 散布図の点の大きさ
    const blank = () => ({ rect: {}, name: {}, total: {}, axis: { bar: 0, stack: 0, scatter: 0 } });

    function bars(stage) {
      const L = blank();
      L.axis.bar = 1;
      for (const d of items) {
        const fy26 = d.year === 'fy26';
        const x = xRegion(d.r.id);
        const y = yBar(d.v);
        if (stage < 2) {
          // 段階0・1: 2026年3月期だけ。2025年3月期の rect は同じ場所に透明で重ねておく(次で割れて出てくる)
          const v = d.r.fy26;
          L.rect[d.key] = { x, y: yBar(v), w: bw, h: y0 - yBar(v), rx: 2,
            fill: stage === 0 ? MONO : d.r.color, op: fy26 ? 1 : 0 };
        } else {
          // 段階2: 帯を半分ずつに分けて2期を並べる。前期は薄く
          const half = bw / 2 - 1.5;
          L.rect[d.key] = { x: fy26 ? x + bw / 2 + 1.5 : x, y, w: half, h: y0 - y, rx: 2,
            fill: d.r.color, op: fy26 ? 1 : 0.45 };
        }
      }
      for (const r of REGIONS) L.name[r.id] = { x: xRegion(r.id) + bw / 2, y: yBar(r.fy26) - 14, op: 0 };
      for (const y of YEARS) L.total[y.id] = { x: (x0 + x1) / 2, y: y1, op: 0 };
      return L;
    }

    function stacked() {
      const L = blank();
      L.axis.stack = 1;
      const w = xYear.bandwidth();
      for (const y of YEARS) {
        let acc = 0;
        for (const r of REGIONS) {
          const v = r[y.id];
          const top = yStack(acc + v), bottom = yStack(acc);
          L.rect[`${r.id}_${y.id}`] = { x: xYear(y.id), y: top + 1, w, h: Math.max(0, bottom - top - 2), rx: 0,
            fill: r.color, op: y.id === 'fy26' ? 1 : 0.45 };
          if (y.id === 'fy26') L.name[r.id] = { x: xYear(y.id) + w + 10, y: (top + bottom) / 2, op: 1 };
          acc += v;
        }
        L.total[y.id] = { x: xYear(y.id) + w / 2, y: yStack(TOTAL[y.id]) - 12, op: 1 };
      }
      return L;
    }

    function scatter() {
      const L = blank();
      L.axis.scatter = 1;
      for (const d of items) {
        const cx = xSales(d.r.fy26), cy = yGrowth(d.r.growth);
        // 前期の rect は今期の点に重ねて消す(1地域 = 1点)
        L.rect[d.key] = { x: cx - s / 2, y: cy - s / 2, w: s, h: s, rx: s / 2,
          fill: d.r.color, op: d.year === 'fy26' ? 1 : 0 };
      }
      for (const r of REGIONS) {
        L.name[r.id] = { x: xSales(r.fy26) + s / 2 + 6, y: yGrowth(r.growth), op: 1 };
      }
      for (const y of YEARS) L.total[y.id] = { x: (x0 + x1) / 2, y: y1, op: 0 };
      return L;
    }

    layouts = [bars(0), bars(1), bars(2), stacked(), scatter()];
    names.text((r) => (narrow ? r.short : r.name));
    totals.text((y) => `${narrow ? '' : y.short + ' '}${yen(TOTAL[y.id])}`);
  }

  /* ---------- 形を要素に当てる(transition あり/なし)---------- */
  function apply(L, ms) {
    const t = ms ? d3.transition('morph').duration(ms).ease(d3.easeCubicInOut) : null;
    const s = (sel) => (t ? sel.transition(t) : sel.interrupt('morph'));
    s(rects)
      .attr('x', (d) => L.rect[d.key].x).attr('y', (d) => L.rect[d.key].y)
      .attr('width', (d) => L.rect[d.key].w).attr('height', (d) => L.rect[d.key].h)
      .attr('rx', (d) => L.rect[d.key].rx)
      .attr('fill', (d) => L.rect[d.key].fill).attr('opacity', (d) => L.rect[d.key].op);
    s(names).attr('x', (r) => L.name[r.id].x).attr('y', (r) => L.name[r.id].y).attr('opacity', (r) => L.name[r.id].op);
    s(totals).attr('x', (y) => L.total[y.id].x).attr('y', (y) => L.total[y.id].y).attr('opacity', (y) => L.total[y.id].op);
    for (const [k, g] of Object.entries(axisGroups)) {
      s(g).attr('opacity', L.axis[k]);
      g.style('pointer-events', L.axis[k] > 0.5 ? null : 'none');
    }
  }

  // 2つの形を t(0〜1)で混ぜる。数は直線で、色は d3.interpolate で
  function mix(a, b, t) {
    const out = {};
    for (const k of Object.keys(a)) {
      if (typeof a[k] === 'object') out[k] = mix(a[k], b[k], t);
      else out[k] = a[k] === b[k] ? a[k] : d3.interpolate(a[k], b[k])(t);
    }
    return out;
  }

  /* ---------- 外から使う入口 ---------- */
  function goTo(i, ms = 800) {
    current.p = i;
    apply(layouts[i], ms);
  }

  function setP(p) {
    p = Math.max(0, Math.min(STAGE_COUNT - 1, p));
    current.p = p;
    const i = Math.min(STAGE_COUNT - 2, Math.floor(p));
    const t = p - i;
    const L = mix(layouts[i], layouts[i + 1], t);
    // 軸は途中で補間すると読めないので、境目の前後 30% だけで入れ替える
    const tAxis = Math.max(0, Math.min(1, (t - 0.35) / 0.3));
    for (const k of Object.keys(L.axis)) {
      L.axis[k] = layouts[i].axis[k] + (layouts[i + 1].axis[k] - layouts[i].axis[k]) * tAxis;
    }
    apply(L, 0);
  }

  build();
  apply(layouts[0], 0);

  // 大きさが変わったら作り直して、今の段階をその場で置き直す
  let lastW = W, lastH = H;
  new ResizeObserver(() => {
    const box = container.getBoundingClientRect();
    if (Math.abs(box.width - lastW) < 1 && Math.abs(box.height - lastH) < 1) return;
    build();
    lastW = W; lastH = H;
    if (Number.isInteger(current.p)) apply(layouts[current.p], 0); else setP(current.p);
  }).observe(container);

  return { goTo, setP };
}
