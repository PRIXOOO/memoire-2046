import { initEroomMeter, isCalm, markStep, readStory } from '../shared/eroom-meter';
import { createReefChart } from './chart-svg';
import { CoralPulseSimulator, CRITICAL_TEMP_C, type LiveTelemetryFrame } from './simulator';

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

const sw = ['sw-cloud', 'sw-core', 'sw-book'].map(id => $<HTMLInputElement>(id));
const strates = ['.s1', '.s2', '.s3'].map(s => document.querySelector<HTMLElement>(s)!);
const [kE, kES, kL, kLS, kS, kSS, verdict, alertEl, alertTitle, alertDesc] =
  ['k-energy', 'k-energy-sub', 'k-life', 'k-life-sub', 'k-sov', 'k-sov-sub', 'verdict', 'alert-banner', 'alert-title', 'alert-desc'].map(id => $(id));
const [teleCard, mTemp, mPh, mRec, subTemp, subPh, tileTemp, coralState, healthFill] =
  ['tele-card', 'metric-temp', 'metric-ph', 'metric-recovery', 'sub-temp', 'sub-ph', 'tile-temp', 'coral-state', 'health-fill'].map(id => $(id));
const coralSvg = document.getElementById('coral-svg') as SVGSVGElement | null;
const chartSvg = document.getElementById('temp-chart') as SVGSVGElement | null;
const reefChart = chartSvg ? createReefChart(chartSvg, $('chart-box'), $('chart-tip'), CRITICAL_TEMP_C) : null;
const btnHeat = $<HTMLButtonElement>('btn-heatwave');
const btnReset = $<HTMLButtonElement>('btn-reset');
const sim = new CoralPulseSimulator();
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const cur = [420.4, 4, 60];
const tgt = [420.4, 4, 60];
let kpiRaf = 0;

function drawMetrics() {
  const k = reduced ? 1 : 0.14;
  let done = true;
  for (let i = 0; i < 3; i++) {
    cur[i] += (tgt[i] - cur[i]) * k;
    if (Math.abs(tgt[i] - cur[i]) < [0.05, 0.08, 0.15][i]) cur[i] = tgt[i];
    else done = false;
  }
  kE.textContent = `${cur[0].toLocaleString('fr-FR', { minimumFractionDigits: cur[0] > 0 && cur[0] < 10 ? 1 : 0, maximumFractionDigits: 1 })} Wh`;
  kE.classList.toggle('hot', tgt[0] > 1);
  kL.textContent = `${Math.round(cur[1])} ans`;
  kS.textContent = `${Math.round(cur[2])} %`;
  kpiRaf = done ? 0 : requestAnimationFrame(drawMetrics);
}

/* ---------- Télémétrie 60 FPS fluide + corail qui blanchit en direct ---------- */
let teleRunning = false;
let teleVisible = true;
let teleRaf = 0;
let teleLast = 0;

function renderTelemetry(f: LiveTelemetryFrame) {
  const { reading: r, series } = f;
  const hot = r.tempC >= CRITICAL_TEMP_C;
  const alertMix = smooth(CRITICAL_TEMP_C - 0.35, CRITICAL_TEMP_C + 0.35, r.tempC);

  mTemp.textContent = `${r.tempC.toFixed(2)} °C`;
  mPh.textContent = r.ph.toFixed(2);
  mRec.textContent = `${r.reefRecoveryPct.toFixed(1)} %`;

  tileTemp.classList.toggle('hot', hot);
  subTemp.textContent = hot ? `+${(r.tempC - CRITICAL_TEMP_C).toFixed(2)} °C au-dessus du seuil` : 'Seuil critique 29.5 °C';
  subPh.textContent = r.ph < 8.03 ? 'Acidification sous stress thermique' : 'Équilibre marin · 8.05–8.20';

  alertEl.dataset.state = hot ? 'alerte' : 'nominal';
  alertTitle.textContent = hot ? `Alerte chaleur · ${r.tempC.toFixed(2)} °C` : 'Récif stable';
  alertDesc.textContent = hot ? 'alerte envoyée sans cloud' : 'mesure locale sans cloud';

  // Blanchissement progressif du micro-corail + barre de santé fluide
  const bleach = clamp((92 - r.reefRecoveryPct) / 26, 0, 1);
  if (coralSvg) {
    coralSvg.style.setProperty('--c1', mixRgb([255, 110, 90], [214, 214, 220], bleach));
    coralSvg.style.setProperty('--c2', mixRgb([48, 209, 88], [198, 198, 206], bleach));
    coralSvg.style.setProperty('--cglow', `rgba(${Math.round(255 - 41 * bleach)},${Math.round(110 + 104 * bleach)},${Math.round(90 + 130 * bleach)},${(0.36 - 0.28 * bleach).toFixed(2)})`);
  }
  healthFill.style.width = `${r.reefRecoveryPct.toFixed(1)}%`;
  healthFill.style.background = mixRgb([48, 209, 88], [214, 214, 220], bleach);
  const bleaching = bleach > 0.35;
  coralState.textContent = bleaching ? 'Blanchissement en cours' : 'Corail sain';
  coralState.classList.toggle('bleach', bleaching);

  reefChart?.update(series, alertMix);
}

function stopTeleLoop() {
  if (teleRaf) { cancelAnimationFrame(teleRaf); teleRaf = 0; }
}

function tickTele(now: number) {
  if (!teleRunning || !teleVisible || document.hidden || reduced) { teleRaf = 0; return; }
  const dt = teleLast ? (now - teleLast) / 1000 : 1 / 60;
  teleLast = now;
  renderTelemetry(sim.step(dt, false));
  teleRaf = requestAnimationFrame(tickTele);
}

function ensureTeleLoop() {
  if (!teleRunning || !teleVisible || document.hidden || reduced) { stopTeleLoop(); return; }
  if (!teleRaf) { teleLast = performance.now(); teleRaf = requestAnimationFrame(tickTele); }
}

function syncButtons() {
  btnHeat.setAttribute('aria-pressed', String(sim.isHeatwave));
  btnReset.setAttribute('aria-pressed', String(!sim.isHeatwave));
}

btnHeat.onclick = () => {
  if (!sw[1].checked) return;
  sim.triggerHeatwave();
  syncButtons();
  if (reduced) renderTelemetry(sim.step(0, true));
  else ensureTeleLoop();
};

btnReset.onclick = () => {
  if (!sw[1].checked) return;
  sim.resetNormal();
  syncButtons();
  if (reduced) renderTelemetry(sim.step(0, true));
  else ensureTeleLoop();
};

new IntersectionObserver(([e]) => {
  teleVisible = e.isIntersecting;
  ensureTeleLoop();
}, { threshold: 0.05 }).observe(teleCard);
document.addEventListener('visibilitychange', ensureTeleLoop);

function syncState() {
  const [cloud, core, book] = sw.map(x => x.checked);
  strates.forEach((s, i) => s.classList.toggle('off', !sw[i].checked));

  const any = cloud || core || book;
  const ideal = !cloud && core && book;
  tgt[0] = (cloud ? 420 : 0) + (core ? 0.4 : 0);
  tgt[1] = cloud ? 4 : (core ? 15 : 0) + (book ? 25 : 0);
  tgt[2] = any ? Math.max(0, Math.min(100, (core ? 50 : 0) + (book ? 50 : 0) - (cloud ? 40 : 0))) : 0;

  kES.textContent = !cloud && core ? 'Énergie divisée par 1 050' : cloud ? '99,9 % consommés par l’IA cloud' : 'Capteur éteint';
  kLS.textContent = ideal ? 'Réparable sur place, sans abonnement' : cloud ? 'Dépend d’un serveur externe' : 'Fonctionnement incomplet';
  kSS.textContent = ideal ? 'Les données restent sur place' : cloud ? 'Données envoyées dans un datacenter' : 'Contrôle partiel';

  verdict.innerHTML = ideal
    ? (markStep('artefact'), '<strong>Résultat : 1 000 fois moins d’énergie.</strong> Sans IA cloud, la bouée surveille toujours le récif avec 0,4 Wh par jour.')
    : cloud
      ? '<strong>L’IA cloud est encore active.</strong> Coupez le premier interrupteur pour voir la consommation chuter.'
      : !any
        ? '<strong>Tout est éteint.</strong> Rallumez le capteur local et le carnet humain.'
        : core
          ? '<strong>Il manque le carnet humain</strong> pour partager les relevés entre chercheurs.'
          : '<strong>Il manque le capteur local</strong> pour mesurer l’eau en continu.';

  teleRunning = core;
  teleCard.dataset.off = core ? '0' : '1';
  if (core) {
    renderTelemetry(sim.step(0, reduced));
    syncButtons();
    ensureTeleLoop();
  } else {
    stopTeleLoop();
    alertEl.dataset.state = 'off';
    alertTitle.textContent = 'Capteur éteint';
    alertDesc.textContent = 'rallumez le capteur local';
  }
  btnHeat.disabled = btnReset.disabled = !core;
  kpiRaf ||= requestAnimationFrame(drawMetrics);
}

sw.forEach(el => el.addEventListener('change', syncState));

const vp = $('viewport'), st = $('stack');
if (!reduced) {
  vp.addEventListener('pointermove', e => {
    const r = vp.getBoundingClientRect();
    st.style.setProperty('--rx', `${((e.clientY - r.top) / r.height - 0.5) * -18}deg`);
    st.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 28}deg`);
  });
  vp.addEventListener('pointerleave', () => { st.style.setProperty('--rx', '0deg'); st.style.setProperty('--ry', '0deg'); });
  const onScroll = () => st.style.setProperty('--sep', (0.72 + Math.max(0, Math.min(1, 1 - vp.getBoundingClientRect().top / innerHeight)) * 0.65).toFixed(3));
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

initEroomMeter(15 * 1024);
syncState();

const story = readStory(), note = $('inherited');
const pfx = story ? `Suite de vos choix (${story.profile}) : ` : '';
if (story?.c34 === 'sober' || (!story?.c34 && isCalm())) {
  note.textContent = `${pfx || 'Suite de votre visite : '}nous avons déjà coupé l’IA cloud sur cette bouée.`;
  setTimeout(() => { sw[0].checked = false; note.classList.add('show'); syncState(); }, reduced ? 0 : 600);
} else if (story) {
  note.textContent = pfx + (story.c34 === 'ai'
    ? 'l’IA cloud est active. Coupez le 1er interrupteur pour voir l’économie.'
    : 'testez les interrupteurs pour comparer avec et sans IA cloud.');
  note.classList.add('show');
}
