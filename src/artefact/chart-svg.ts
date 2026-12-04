const NS = 'http://www.w3.org/2000/svg';
const W = 600, H = 184, X0 = 44, X1 = 584, Y0 = 14, Y1 = 158;
const T_MIN = 26.0, T_MAX = 31.5;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const f1 = (n: number) => n.toFixed(1);
const yOf = (t: number) => Y1 - ((clamp(t, T_MIN, T_MAX) - T_MIN) / (T_MAX - T_MIN)) * (Y1 - Y0);

export function fmtClock(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function mixHex(a: [number, number, number], b: [number, number, number], t: number): string {
  const u = clamp(t, 0, 1);
  const c = (i: number) => Math.round(a[i] + (b[i] - a[i]) * u);
  return `rgb(${c(0)},${c(1)},${c(2)})`;
}

const EMERALD: [number, number, number] = [48, 209, 88];
const COPPER: [number, number, number] = [232, 131, 74];

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
}

function catmullPath(xs: number[], ys: number[]): string {
  const n = xs.length;
  if (!n) return '';
  let d = `M${f1(xs[0])},${f1(ys[0])}`;
  for (let i = 0; i < n - 1; i++) {
    const i0 = Math.max(0, i - 1), i3 = Math.min(n - 1, i + 2);
    const c1x = xs[i] + (xs[i + 1] - xs[i0]) / 6;
    const c1y = ys[i] + (ys[i + 1] - ys[i0]) / 6;
    const c2x = xs[i + 1] - (xs[i3] - xs[i]) / 6;
    const c2y = ys[i + 1] - (ys[i3] - ys[i]) / 6;
    d += `C${f1(c1x)},${f1(c1y)} ${f1(c2x)},${f1(c2y)} ${f1(xs[i + 1])},${f1(ys[i + 1])}`;
  }
  return d;
}

function evalCatmull(vals: readonly number[], u: number): number {
  const n = vals.length;
  if (!n) return T_MIN;
  const pos = clamp(u, 0, 1) * (n - 1);
  const i = Math.min(n - 2, Math.floor(pos));
  const t = pos - i;
  const p0 = vals[Math.max(0, i - 1)];
  const p1 = vals[i];
  const p2 = vals[i + 1];
  const p3 = vals[Math.min(n - 1, i + 2)];
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

export interface ReefChartController {
  update(values: readonly number[], timestamps: readonly number[], alertMix: number): void;
}

export function createReefChart(
  svg: SVGSVGElement,
  box: HTMLElement,
  tip: HTMLElement,
  threshold = 29.5,
): ReefChartController {
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.replaceChildren();

  const ty = yOf(threshold);
  const defs = el('defs', {});
  const grad = el('linearGradient', { id: 'rf-fill', x1: 0, y1: 0, x2: 0, y2: 1 });
  const stopTop = el('stop', { offset: '0%', 'stop-color': '#30d158', 'stop-opacity': '.34' });
  const stopBot = el('stop', { offset: '100%', 'stop-color': '#30d158', 'stop-opacity': '0' });
  grad.append(stopTop, stopBot);
  defs.append(grad);
  svg.append(defs);

  // Zone critique translucide au-dessus du seuil 29,5 °C
  svg.append(el('rect', {
    x: X0, y: Y0, width: X1 - X0, height: f1(ty - Y0), rx: 4,
    fill: 'rgba(232,131,74,.08)',
  }));

  // Repères de grille discrets (31.5°, 27.5°, 26.0°)
  for (const t of [31.5, 27.5, 26.0]) {
    const y = f1(yOf(t));
    svg.append(el('line', { x1: X0, y1: y, x2: X1, y2: y, stroke: 'rgba(255,255,255,.06)', 'stroke-width': 1 }));
    const lbl = el('text', { x: 4, y: f1(yOf(t) + 3.5), fill: 'currentColor', 'font-size': 10.5, opacity: '.58' });
    lbl.textContent = `${t.toFixed(1)}°`;
    svg.append(lbl);
  }

  // Ligne de seuil critique pointillée (+1 °C au-dessus de la moyenne estivale)
  svg.append(el('line', {
    x1: X0, y1: f1(ty), x2: X1, y2: f1(ty),
    stroke: '#e8834a', 'stroke-width': 1.1, 'stroke-dasharray': '4 4', opacity: '.82',
  }));
  const thrLbl = el('text', { x: X0 + 6, y: f1(ty - 5), fill: '#e8834a', 'font-size': 10.5, 'font-weight': 600 });
  thrLbl.textContent = `Seuil ${threshold.toFixed(1)} °C (+1 °C estival)`;
  svg.append(thrLbl);

  // Repères horodatés en bas (mis à jour sur l'historique réel)
  const axisNodes = ([
    [X0, 'start'],
    [(X0 + X1) / 2, 'middle'],
    [X1, 'end'],
  ] as const).map(([x, anchor]) => {
    const t = el('text', { x: f1(x), y: H - 5, fill: 'currentColor', 'font-size': 10, opacity: '.48', 'text-anchor': anchor });
    svg.append(t);
    return t;
  });

  // Remplissage, halo doux et courbe lissée
  const area = el('path', { fill: 'url(#rf-fill)' });
  const glow = el('path', { fill: 'none', stroke: '#30d158', 'stroke-width': 6, 'stroke-linecap': 'round', opacity: '.16' });
  const line = el('path', { fill: 'none', stroke: '#30d158', 'stroke-width': 2.2, 'stroke-linecap': 'round' });

  // Point « Live » pulsant au bout droit de la courbe
  const liveG = el('g', { class: 'live-pt' });
  const liveRing = el('circle', { class: 'live-ring', cx: 0, cy: 0, r: 5, fill: '#30d158' });
  const liveDot = el('circle', { cx: 0, cy: 0, r: 3.6, fill: '#30d158', stroke: '#0a0a0d', 'stroke-width': 1.6 });
  liveG.append(liveRing, liveDot);

  // Curseur interactif (style Bourse d'Apple)
  const scrubG = el('g', { opacity: 0, style: 'transition:opacity .14s ease' });
  const scrubLine = el('line', { x1: 0, y1: Y0, x2: 0, y2: Y1, stroke: 'rgba(245,245,247,.36)', 'stroke-width': 1 });
  const scrubHalo = el('circle', { cx: 0, cy: 0, r: 8.5, fill: '#30d158', opacity: '.24' });
  const scrubDot = el('circle', { cx: 0, cy: 0, r: 4, fill: '#f5f5f7', stroke: '#30d158', 'stroke-width': 2 });
  scrubG.append(scrubLine, scrubHalo, scrubDot);

  svg.append(area, glow, line, liveG, scrubG);

  // Tooltip (zéro innerHTML)
  const tipTop = document.createElement('div');
  tipTop.className = 'tip-top';
  const tipTemp = document.createElement('strong');
  const tipTime = document.createElement('span');
  tipTop.append(tipTemp, tipTime);
  const tipState = document.createElement('div');
  tipState.className = 'tip-st';
  tip.replaceChildren(tipTop, tipState);

  let latest: readonly number[] = [];
  let latestTs: readonly number[] = [];
  let hoverU: number | null = null;

  function renderScrub(): void {
    if (hoverU === null || latest.length < 2) {
      scrubG.setAttribute('opacity', '0');
      tip.hidden = true;
      return;
    }
    const u = clamp(hoverU, 0, 1);
    const x = X0 + u * (X1 - X0);
    const val = evalCatmull(latest, u);
    const y = yOf(val);
    const hot = val >= threshold;
    const col = hot ? '#e8834a' : '#30d158';

    scrubLine.setAttribute('x1', f1(x));
    scrubLine.setAttribute('x2', f1(x));
    scrubHalo.setAttribute('cx', f1(x));
    scrubHalo.setAttribute('cy', f1(y));
    scrubHalo.setAttribute('fill', col);
    scrubDot.setAttribute('cx', f1(x));
    scrubDot.setAttribute('cy', f1(y));
    scrubDot.setAttribute('stroke', col);
    scrubG.setAttribute('opacity', '1');

    const idx = Math.round(u * (latestTs.length - 1));
    const ts = latestTs[idx] ?? Date.now();
    tipTemp.textContent = `${val.toFixed(2)} °C`;
    tipTemp.style.color = hot ? '#e8834a' : '#f5f5f7';
    tipTime.textContent = fmtClock(ts);
    tipState.textContent = hot ? '● Seuil dépassé' : '● Sous seuil';
    tipState.style.color = col;

    tip.hidden = false;
    const boxW = box.clientWidth || 300;
    const tipW = tip.offsetWidth || 136;
    const px = (x / W) * boxW;
    tip.style.left = `${Math.round(clamp(px - tipW / 2, 6, boxW - tipW - 6))}px`;
  }

  function onPointer(e: PointerEvent): void {
    const r = svg.getBoundingClientRect();
    if (!r.width) return;
    const sx = ((e.clientX - r.left) / r.width) * W;
    hoverU = clamp((sx - X0) / (X1 - X0), 0, 1);
    renderScrub();
  }

  svg.addEventListener('pointermove', onPointer);
  svg.addEventListener('pointerdown', onPointer);
  svg.addEventListener('pointerleave', () => { hoverU = null; renderScrub(); });
  svg.addEventListener('pointercancel', () => { hoverU = null; renderScrub(); });

  let lastAxisTs = 0;

  return {
    update(values, timestamps, alertMix) {
      latest = values;
      latestTs = timestamps;
      const n = values.length;
      if (n < 2) return;

      const xs = new Array<number>(n);
      const ys = new Array<number>(n);
      for (let i = 0; i < n; i++) {
        xs[i] = X0 + (i / (n - 1)) * (X1 - X0);
        ys[i] = yOf(values[i]);
      }

      const d = catmullPath(xs, ys);
      const col = mixHex(EMERALD, COPPER, alertMix);
      line.setAttribute('d', d);
      line.setAttribute('stroke', col);
      glow.setAttribute('d', d);
      glow.setAttribute('stroke', col);
      area.setAttribute('d', `${d}L${f1(xs[n - 1])},${Y1}L${f1(xs[0])},${Y1}Z`);
      stopTop.setAttribute('stop-color', col);
      stopBot.setAttribute('stop-color', col);

      const lx = f1(xs[n - 1]), ly = f1(ys[n - 1]);
      liveG.setAttribute('transform', `translate(${lx},${ly})`);
      liveRing.setAttribute('fill', col);
      liveDot.setAttribute('fill', col);

      const endTs = timestamps[n - 1] ?? 0;
      if (endTs !== lastAxisTs && timestamps.length >= 3) {
        lastAxisTs = endTs;
        axisNodes[0].textContent = fmtClock(timestamps[0]);
        axisNodes[1].textContent = fmtClock(timestamps[Math.floor((n - 1) / 2)]);
        axisNodes[2].textContent = fmtClock(endTs);
      }

      if (hoverU !== null) renderScrub();
    },
  };
}
