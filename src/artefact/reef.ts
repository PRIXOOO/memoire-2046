import { createReefChart, fmtClock } from './chart-svg';
import { CoralPulseSimulator, CRITICAL_TEMP_C, SAMPLE_INTERVAL_MS, type RenderSnapshot } from './simulator';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const mixRgb = (a: [number, number, number], b: [number, number, number], t: number) => {
  const u = clamp(t, 0, 1);
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * u)},${Math.round(a[1] + (b[1] - a[1]) * u)},${Math.round(a[2] + (b[2] - a[2]) * u)})`;
};

export interface ReefController {
  setActive(active: boolean): void;
  heatwave(): void;
  reset(): void;
}

export function mountReefTelemetry(reduced: boolean): ReefController {
  if (!document.getElementById('reef-css')) {
    document.head.insertAdjacentHTML('beforeend', `<style id="reef-css">
.tele-status{display:inline-flex;align-items:center;gap:5px;margin:0;padding:5px 9px;border-radius:999px;background:rgba(48,209,88,.08);border:1px solid rgba(48,209,88,.28);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);font-size:12px;white-space:nowrap;color:var(--fg);transition:background-color .35s,border-color .35s,color .35s}
.tele-status strong{font-weight:600;font-variant-numeric:tabular-nums}
.tele-status span{color:#c4c4cc}
.tele-status .st-dot{position:relative;flex:none;width:8px;height:8px;border-radius:50%;background:var(--ok);box-shadow:0 0 10px rgba(48,209,88,.7)}
.tele-status .st-dot::after{content:'';position:absolute;inset:-4px;border-radius:50%;border:1.5px solid currentColor;color:var(--ok);animation:stPulse 2.2s ease-out infinite}
.tele-status[data-state="alerte"]{background:rgba(232,131,74,.13);border-color:rgba(232,131,74,.46)}
.tele-status[data-state="alerte"] strong{color:var(--co)}
.tele-status[data-state="alerte"] .st-dot{background:var(--co);box-shadow:0 0 12px rgba(232,131,74,.85)}
.tele-status[data-state="alerte"] .st-dot::after{color:var(--co);animation-duration:1.25s}
.tele-status[data-state="off"]{background:rgba(255,255,255,.04);border-color:rgba(255,255,255,.12);color:var(--mt)}
.tele-status[data-state="off"] .st-dot{background:var(--mt);box-shadow:none}
.tele-status[data-state="off"] .st-dot::after{animation:none;opacity:0}
.tele-ts{font:500 11.5px/1 var(--mono);color:var(--mt);font-variant-numeric:tabular-nums;margin-left:8px}
.tele-note{margin:12px 0 0;font-size:11.5px;line-height:1.45;color:var(--mt);opacity:.78}
.m-tile{display:flex;flex-direction:column;justify-content:space-between;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08);border-radius:16px;padding:14px 16px;transition:border-color .35s}
.m-tile.hot{border-color:rgba(232,131,74,.34)}
.m-lbl{display:block;color:var(--mt);font-size:12px;font-weight:500}
.m-val{display:block;margin-top:4px;font-size:clamp(1.35rem,2.8vw,1.85rem);font-weight:600;letter-spacing:-.03em;font-variant-numeric:tabular-nums;transition:color .3s}
.m-tile.hot .m-val{color:var(--co)}
.m-sub{display:block;margin-top:4px;font-size:11.5px;color:var(--mt)}
.coral-row{display:flex;align-items:center;justify-content:space-between;gap:10px}
.coral-ic{--c1:#ff6e5a;--c2:#30d158;--cglow:rgba(255,110,90,.35);flex:none;width:48px;height:48px;overflow:visible;filter:drop-shadow(0 0 6px var(--cglow))}
.coral-ic path{fill:none;stroke-linecap:round;stroke-linejoin:round}
.coral-sway{transform-origin:24px 42px;animation:coralSway 4.2s ease-in-out infinite}
.coral-badge{display:inline-block;margin-top:4px;font-size:11.5px;font-weight:500;color:var(--ok);transition:color .35s}
.coral-badge.bleach{color:#d6d6dc}
.m-sub,.coral-badge{white-space:nowrap}
.health-bar{height:4px;margin-top:10px;border-radius:99px;background:rgba(255,255,255,.08);overflow:hidden}
.health-bar i{display:block;height:100%;width:93.6%;border-radius:99px;background:var(--ok)}
.chart-box{position:relative;touch-action:pan-y;user-select:none;transition:opacity .35s}
.tele[data-off="1"] .chart-box{opacity:.42}
.tele[data-off="1"] .coral-sway,.tele[data-off="1"] .live-ring{animation-play-state:paused}
#temp-chart{display:block;width:100%;height:auto;color:var(--mt);cursor:crosshair}
.live-ring{transform-origin:0 0;animation:livePulse 2.1s ease-out infinite}
.chart-tip{position:absolute;top:6px;left:8px;z-index:4;pointer-events:none;padding:7px 11px;border-radius:12px;background:rgba(16,16,20,.88);-webkit-backdrop-filter:saturate(180%) blur(16px);backdrop-filter:saturate(180%) blur(16px);border:1px solid rgba(255,255,255,.14);box-shadow:0 10px 28px rgba(0,0,0,.58);font-size:12px;line-height:1.35;white-space:nowrap}
.tip-top{display:flex;align-items:baseline;gap:8px}
.tip-top strong{font-size:13px;font-variant-numeric:tabular-nums}
.tip-top span{color:var(--mt);font-size:11px;font-variant-numeric:tabular-nums}
.tip-st{margin-top:2px;font-size:11px;font-weight:500}
@keyframes stPulse{0%{transform:scale(1);opacity:.7}100%{transform:scale(2.2);opacity:0}}
@keyframes livePulse{0%{transform:scale(1);opacity:.55}100%{transform:scale(2.8);opacity:0}}
@keyframes coralSway{0%,100%{transform:rotate(-2.4deg)}50%{transform:rotate(2.4deg)}}
@media(prefers-reduced-motion:reduce){.tele-status .st-dot::after,.live-ring,.coral-sway{animation:none}}
</style>`);
  }
  const [teleCard, alertEl, alertTitle, alertDesc, mTemp, mPh, mRec, subTemp, subPh, tileTemp, coralState, healthFill, teleTs] = [
    'tele-card', 'alert-banner', 'alert-title', 'alert-desc',
    'metric-temp', 'metric-ph', 'metric-recovery', 'sub-temp', 'sub-ph', 'tile-temp', 'coral-state', 'health-fill', 'tele-ts',
  ].map(id => $(id));
  const coralSvg = document.getElementById('coral-svg') as SVGSVGElement | null;
  const chartSvg = document.getElementById('temp-chart') as SVGSVGElement | null;
  const reefChart = chartSvg ? createReefChart(chartSvg, $('chart-box'), $('chart-tip'), CRITICAL_TEMP_C) : null;
  const btnHeat = $<HTMLButtonElement>('btn-heatwave');
  const btnReset = $<HTMLButtonElement>('btn-reset');
  const sim = new CoralPulseSimulator();

  let running = false;
  let visible = true;
  let raf = 0;
  let sampleTimer = 0;
  let last = 0;

  function syncAlertFromLatest() {
    const r = sim.getHistory().at(-1);
    if (!r) return;
    const hot = r.status === 'alerte';
    if (teleTs) teleTs.textContent = `· Mesure ${fmtClock(r.timestamp)}`;
    alertEl.dataset.state = hot ? 'alerte' : 'nominal';
    alertEl.setAttribute('role', hot ? 'alert' : 'status');
    alertEl.setAttribute('aria-live', hot ? 'assertive' : 'polite');
    alertTitle.textContent = hot ? `Alerte thermique · ${r.tempC.toFixed(2)} °C` : 'Récif stable';
    alertDesc.textContent = hot ? 'relevé plongeur zone Sud (sans cloud)' : 'mesure locale sans cloud';
  }

  function renderFrame(f: RenderSnapshot) {
    const { latest, series, timestamps, displayTemp, displayPh, displayRecovery } = f;
    const hot = latest.status === 'alerte';
    const alertMix = smooth(CRITICAL_TEMP_C - 0.35, CRITICAL_TEMP_C + 0.35, displayTemp);

    mTemp.textContent = `${displayTemp.toFixed(2)} °C`;
    mPh.textContent = displayPh.toFixed(2);
    mRec.textContent = `${displayRecovery.toFixed(1)} %`;

    tileTemp.classList.toggle('hot', hot);
    subTemp.textContent = hot
      ? `+${Math.max(0, latest.tempC - CRITICAL_TEMP_C).toFixed(2)} °C au-dessus du seuil (29,5 °C)`
      : 'Seuil 29,5 °C (+1 °C vs moyenne estivale)';
    subPh.textContent = displayPh < 8.03 ? 'Acidification sous stress thermique' : 'Équilibre marin · 8.05–8.20';

    // Inertie biologique progressive du micro-corail + barre de santé
    const bleach = clamp((92 - displayRecovery) / 26, 0, 1);
    if (coralSvg) {
      coralSvg.style.setProperty('--c1', mixRgb([255, 110, 90], [214, 214, 220], bleach));
      coralSvg.style.setProperty('--c2', mixRgb([48, 209, 88], [198, 198, 206], bleach));
      coralSvg.style.setProperty('--cglow', `rgba(${Math.round(255 - 41 * bleach)},${Math.round(110 + 104 * bleach)},${Math.round(90 + 130 * bleach)},${(0.36 - 0.28 * bleach).toFixed(2)})`);
    }
    healthFill.style.width = `${displayRecovery.toFixed(1)}%`;
    healthFill.style.background = mixRgb([48, 209, 88], [214, 214, 220], bleach);
    const bleaching = bleach > 0.35;
    coralState.textContent = hot ? 'Blanchissement' : 'Corail sain';
    coralState.classList.toggle('bleach', bleaching);

    reefChart?.update(series, timestamps, alertMix);
  }

  function stopAnim() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  function stopSampling() {
    if (sampleTimer) { clearInterval(sampleTimer); sampleTimer = 0; }
  }

  function tick(now: number) {
    if (!running || !visible || document.hidden || reduced) { raf = 0; return; }
    const dt = last ? (now - last) / 1000 : 1 / 60;
    last = now;
    renderFrame(sim.interpolate(dt, false));
    raf = requestAnimationFrame(tick);
  }

  /** Démarre/arrête séparément : 1) l'échantillonnage capteur 2 s (actif même en reduced-motion), 2) le rendu 60 FPS. */
  function syncLoops() {
    const live = running && visible && !document.hidden;
    if (!live) {
      stopSampling();
      stopAnim();
      return;
    }
    if (!sampleTimer) {
      sampleTimer = window.setInterval(() => {
        sim.sample(Date.now());
        syncAlertFromLatest();
        if (reduced) renderFrame(sim.interpolate(0, true));
      }, SAMPLE_INTERVAL_MS);
    }
    if (reduced) {
      stopAnim();
    } else if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  }

  function syncButtons() {
    btnHeat.setAttribute('aria-pressed', String(sim.isHeatwave));
    btnReset.setAttribute('aria-pressed', String(!sim.isHeatwave));
  }

  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    syncLoops();
  }, { threshold: 0.05 }).observe(teleCard);
  document.addEventListener('visibilitychange', syncLoops);

  return {
    setActive(active: boolean) {
      running = active;
      if (active) {
        syncAlertFromLatest();
        renderFrame(sim.interpolate(0, reduced));
        syncButtons();
        syncLoops();
      } else {
        stopSampling();
        stopAnim();
        alertEl.setAttribute('role', 'status');
        alertEl.setAttribute('aria-live', 'polite');
      }
    },
    heatwave() {
      sim.triggerHeatwave();
      syncButtons();
      syncAlertFromLatest();
      renderFrame(sim.interpolate(0, reduced));
      syncLoops();
    },
    reset() {
      sim.resetNormal();
      syncButtons();
      syncAlertFromLatest();
      renderFrame(sim.interpolate(0, reduced));
      syncLoops();
    },
  };
}
