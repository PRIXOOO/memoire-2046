const SVG_NS = 'http://www.w3.org/2000/svg';
const W = 600;
const H = 170;
const PAD = { left: 46, right: 12, top: 14, bottom: 20 };
const MIN_T = 26.0;
const MAX_T = 31.5;

function el<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string>,
  text?: string,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}

function yOf(temp: number): number {
  const clamped = Math.min(MAX_T, Math.max(MIN_T, temp));
  const ratio = (clamped - MIN_T) / (MAX_T - MIN_T);
  return H - PAD.bottom - ratio * (H - PAD.top - PAD.bottom);
}

export function renderTempChart(
  svg: SVGSVGElement,
  values: readonly number[],
  threshold = 29.5,
): void {
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const data = values.slice(-30);
  const innerW = W - PAD.left - PAD.right;
  const thresholdY = yOf(threshold).toFixed(1);
  const last = data[data.length - 1] ?? 0;
  const lineColor = last > threshold ? '#e8834a' : '#dfe7ee';

  const points = data
    .map((v, i) => {
      const x = data.length <= 1 ? PAD.left + innerW / 2 : PAD.left + (i / (data.length - 1)) * innerW;
      return `${x.toFixed(1)},${yOf(v).toFixed(1)}`;
    })
    .join(' ');

  const nodes: SVGElement[] = [
    el('line', {
      x1: String(PAD.left),
      y1: thresholdY,
      x2: String(W - PAD.right),
      y2: thresholdY,
      stroke: '#e8834a',
      'stroke-width': '1',
      'stroke-dasharray': '4 5',
      opacity: '0.75',
    }),
    el('text', { x: String(PAD.left + 4), y: String(Number(thresholdY) - 5), fill: '#e8834a', 'font-size': '11' }, `Seuil ${threshold.toFixed(1)} °C`),
    el('text', { x: '4', y: String(PAD.top + 6), fill: 'currentColor', 'font-size': '11', opacity: '0.65' }, `${MAX_T.toFixed(1)}°`),
    el('text', { x: '4', y: String(H - PAD.bottom), fill: 'currentColor', 'font-size': '11', opacity: '0.65' }, `${MIN_T.toFixed(1)}°`),
  ];

  if (points) {
    nodes.push(el('polyline', { fill: 'none', stroke: lineColor, 'stroke-width': '2', 'stroke-linejoin': 'round', 'stroke-linecap': 'round', points }));
  }

  svg.replaceChildren(...nodes);
}
