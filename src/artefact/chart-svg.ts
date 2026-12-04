const yOf = (t: number) => 150 - ((Math.min(31.5, Math.max(26, t)) - 26) / 5.5) * 136;

export function renderTempChart(svg: SVGSVGElement, values: readonly number[], threshold = 29.5): void {
  const data = values.slice(-30);
  const ty = yOf(threshold);
  const last = data.at(-1) ?? 0;
  const pts = data.map((v, i) => `${(data.length <= 1 ? 317 : 46 + (i / (data.length - 1)) * 542).toFixed(1)},${yOf(v).toFixed(1)}`).join(' ');
  svg.setAttribute('viewBox', '0 0 600 170');
  svg.innerHTML =
    `<line x1="46" y1="${ty.toFixed(1)}" x2="588" y2="${ty.toFixed(1)}" stroke="#e8834a" stroke-dasharray="4 5" opacity=".75"/>` +
    `<text x="50" y="${(ty - 5).toFixed(1)}" fill="#e8834a" font-size="11">Seuil ${threshold.toFixed(1)} °C</text>` +
    '<text x="4" y="20" fill="currentColor" font-size="11" opacity=".65">31.5°</text>' +
    '<text x="4" y="150" fill="currentColor" font-size="11" opacity=".65">26.0°</text>' +
    (pts ? `<polyline fill="none" stroke="${last > threshold ? '#e8834a' : '#dfe7ee'}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${pts}"/>` : '');
}
