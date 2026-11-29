// 「表で見る」: グラフと同じ数字を表にする(色で見分けられない人、正確な数字が欲しい人向け)
import { REGIONS, YEARS, yen, pct } from './chart.js';

export function renderTable(el) {
  const sum = (k) => REGIONS.reduce((a, r) => a + r[k], 0);
  const row = (name, color, a, b) => `<tr>
    <td>${color ? `<span class="swatch" style="background:${color}"></span>` : ''}${name}</td>
    <td>${yen(a)}</td><td>${yen(b)}</td><td>${pct((b / a - 1) * 100)}</td><td>${(b - a >= 0 ? '+' : '−') + yen(Math.abs(b - a))}</td></tr>`;
  el.innerHTML = `<table class="data">
    <thead><tr><th>地域</th><th>${YEARS[0].name}</th><th>${YEARS[1].name}</th><th>前期比</th><th>増減</th></tr></thead>
    <tbody>${REGIONS.map((r) => row(r.name, r.color, r.fy25, r.fy26)).join('')}</tbody>
    <tfoot>${row('地域の合計', null, sum('fy25'), sum('fy26'))}</tfoot>
  </table>`;
}
