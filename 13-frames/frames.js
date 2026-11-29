// 連番画像を canvas に描く部品。
// 進み具合を「コマ番号」で受け取り、そのコマ(まだ読めていなければ一番近い読めたコマ)を描く。

/** 先読みの順番: 最初・最後 → 真ん中 → 4分の1 … と、間を埋めていく */
export function fillOrder(n) {
  const order = [0, n - 1];
  const seen = new Set(order);
  for (let step = n - 1; step > 1; step = Math.ceil(step / 2)) {
    for (let i = 0; i < n; i += step) {
      const mid = Math.min(n - 1, i + Math.floor(step / 2));
      if (!seen.has(mid)) { seen.add(mid); order.push(mid); }
    }
  }
  for (let i = 0; i < n; i++) if (!seen.has(i)) order.push(i);
  return order;
}

export function createSequence(canvas, {
  count,                    // コマ数
  url,                      // (番号 0〜) => 画像の URL
  only = null,              // 読むコマを限るとき(動きを減らす設定)の番号の配列
  onProgress = () => {},    // (読めた枚数, 読む枚数)
  fit = () => ({ x: 0.5, y: 0.5, scale: 1 }), // 箱の中での置き方(中心の位置と、短い辺に対する大きさ)
}) {
  const ctx = canvas.getContext('2d');
  const frames = new Array(count).fill(null); // 読めて展開も済んだ画像
  let want = 0;       // 描きたいコマ
  let drawn = -1;     // 今描いてあるコマ(同じなら描き直さない)
  let queued = false;

  // ---------- 先読み ----------
  const targets = only ?? fillOrder(count);
  let loaded = 0;
  const ready = Promise.all(targets.map(async (i) => {
    const img = new Image();
    img.src = url(i);
    try {
      await img.decode();     // 描く前に展開まで済ませる(描くときのカクつきを防ぐ)
      frames[i] = img;
    } catch (e) {
      console.warn('コマを読めませんでした', i, e);
    }
    loaded += 1;
    onProgress(loaded, targets.length);
    if (nearest(want) === i) request(); // 待っていたコマ(か、より近いコマ)が来たら描き直す
  }));

  /** i に一番近い、読めているコマ */
  function nearest(i) {
    if (frames[i]) return i;
    for (let d = 1; d < count; d++) {
      if (frames[i - d]) return i - d;
      if (frames[i + d]) return i + d;
    }
    return -1;
  }

  // ---------- 描く ----------
  function request() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(draw);
  }

  function draw() {
    queued = false;
    const k = nearest(want);
    if (k < 0 || k === drawn) return;
    const img = frames[k];
    const { width: w, height: h } = canvas;
    const { x, y, scale } = fit(w, h);
    const s = Math.min(w, h) * scale;       // 正方形の画像を、短い辺に合わせて置く
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, w * x - s / 2, h * y - s / 2, s, s);
    drawn = k;
  }

  // 大きさは sticky の箱(スクロールでは変わらない)に合わせる
  const resize = () => {
    const dpr = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
    drawn = -1;
    request();
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  return {
    ready,
    count,
    /** 描くコマを決める(小数は丸める) */
    set(i) {
      want = Math.min(count - 1, Math.max(0, Math.round(i)));
      request();
    },
    /** 今、画面に出ているコマ */
    get shown() { return drawn; },
  };
}
