import type { SensorReading } from '../shared/types';
import { initEroomMeter, isCalm, markStep, readStory } from '../shared/eroom-meter';
import { renderTempChart } from './chart-svg';
import { CoralPulseSimulator, CRITICAL_TEMP_C } from './simulator';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const swCloud = $<HTMLInputElement>('sw-cloud');
const swCore = $<HTMLInputElement>('sw-core');
const swBook = $<HTMLInputElement>('sw-book');
const strates = [
  document.querySelector<HTMLElement>('.s1')!,
  document.querySelector<HTMLElement>('.s2')!,
  document.querySelector<HTMLElement>('.s3')!,
];
const kEnergy = $('k-energy');
const kEnergySub = $('k-energy-sub');
const kLife = $('k-life');
const kLifeSub = $('k-life-sub');
const kSov = $('k-sov');
const kSovSub = $('k-sov-sub');
const verdict = $('verdict');
const alertEl = $('alert-banner');
const alertTitle = $('alert-title');
const alertDesc = $('alert-desc');
const chart = document.getElementById('temp-chart') as SVGSVGElement | null;
const btnHeat = $<HTMLButtonElement>('btn-heatwave');
const btnReset = $<HTMLButtonElement>('btn-reset');
const simulator = new CoralPulseSimulator();
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Animation fluide des 3 métriques géantes (rAF) ---------- */
const cur = { energy: 420.4, life: 4, sov: 60 };
const target = { energy: 420.4, life: 4, sov: 60 };
let rafId = 0;

function drawMetrics() {
  const k = reduced ? 1 : 0.14;
  cur.energy += (target.energy - cur.energy) * k;
  cur.life += (target.life - cur.life) * k;
  cur.sov += (target.sov - cur.sov) * k;

  const done =
    Math.abs(target.energy - cur.energy) < 0.05 &&
    Math.abs(target.life - cur.life) < 0.08 &&
    Math.abs(target.sov - cur.sov) < 0.15;
  if (done) Object.assign(cur, target);

  kEnergy.textContent = `${cur.energy.toLocaleString('fr-FR', { minimumFractionDigits: cur.energy > 0 && cur.energy < 10 ? 1 : 0, maximumFractionDigits: 1 })} Wh`;
  kEnergy.classList.toggle('hot', target.energy > 1);
  kLife.textContent = `${Math.round(cur.life)} ans`;
  kSov.textContent = `${Math.round(cur.sov)} %`;

  rafId = done ? 0 : requestAnimationFrame(drawMetrics);
}

/* ---------- Télémétrie du capteur bio-frugal ---------- */
function updateTelemetry(r: SensorReading): void {
  $('metric-temp').textContent = `${r.tempC.toFixed(2)} °C`;
  $('metric-ph').textContent = r.ph.toFixed(2);
  $('metric-recovery').textContent = `${r.reefRecoveryPct.toFixed(1)} %`;
  const alert = r.tempC > CRITICAL_TEMP_C;
  alertEl.dataset.state = alert ? 'alerte' : 'nominal';
  alertTitle.textContent = alert ? `Alerte chaleur · ${r.tempC.toFixed(2)} °C` : 'Eau stable';
  alertDesc.textContent = alert ? 'Seuil dépassé · alerte envoyée sans cloud' : 'Analyse locale dans la bouée';
  btnHeat.setAttribute('aria-pressed', String(alert));
  btnReset.setAttribute('aria-pressed', String(!alert));
  if (chart) renderTempChart(chart, simulator.getHistory().map(i => i.tempC), CRITICAL_TEMP_C);
}
btnHeat.onclick = () => { if (swCore.checked) simulator.triggerHeatwave(); };
btnReset.onclick = () => { if (swCore.checked) simulator.resetNormal(); };

/* ---------- Mise à jour des strates 3D et des métriques ---------- */
function syncState() {
  const cloud = swCloud.checked, core = swCore.checked, book = swBook.checked;
  strates[0].classList.toggle('off', !cloud);
  strates[1].classList.toggle('off', !core);
  strates[2].classList.toggle('off', !book);

  const any = cloud || core || book;
  target.energy = (cloud ? 420 : 0) + (core ? 0.4 : 0);
  target.life = cloud ? 4 : (core ? 15 : 0) + (book ? 25 : 0);
  target.sov = any ? Math.max(0, Math.min(100, (core ? 50 : 0) + (book ? 50 : 0) - (cloud ? 40 : 0))) : 0;

  kEnergySub.textContent = !cloud && core ? 'Énergie divisée par 1 050' : cloud ? '99,9 % consommés par l’IA cloud' : 'Capteur éteint';
  kLifeSub.textContent = !cloud && core && book ? 'Réparable sur place, sans abonnement' : cloud ? 'Dépend d’un serveur externe' : 'Fonctionnement incomplet';
  kSovSub.textContent = !cloud && core && book ? 'Les données restent sur place' : cloud ? 'Données envoyées dans un datacenter' : 'Contrôle partiel';

  if (!cloud && core && book) {
    verdict.innerHTML = '<strong>Résultat : 1 000 fois moins d’énergie.</strong> Sans IA cloud, la bouée surveille toujours le récif avec 0,4 Wh par jour.';
    markStep('artefact');
  } else if (cloud) {
    verdict.innerHTML = '<strong>L’IA cloud est encore active.</strong> Coupez le premier interrupteur pour voir la consommation chuter.';
  } else if (!any) {
    verdict.innerHTML = '<strong>Tout est éteint.</strong> Rallumez le capteur local et le carnet humain.';
  } else {
    verdict.innerHTML = core
      ? '<strong>Il manque le carnet humain</strong> pour partager les relevés entre chercheurs.'
      : '<strong>Il manque le capteur local</strong> pour mesurer l’eau en continu.';
  }

  if (core) {
    simulator.start(updateTelemetry);
  } else {
    simulator.stop();
    alertEl.dataset.state = 'off';
    alertTitle.textContent = 'Capteur éteint';
    alertDesc.textContent = 'Rallumez « Capteur local sobre » pour relancer les mesures.';
  }
  btnHeat.disabled = btnReset.disabled = !core;

  if (!rafId) rafId = requestAnimationFrame(drawMetrics);
}

[swCloud, swCore, swBook].forEach(el => el.addEventListener('change', syncState));

/* ---------- Parallaxe 3D : souris + écartement Z au scroll ---------- */
const viewport = $('viewport');
const stack = $('stack');
if (!reduced) {
  viewport.addEventListener('pointermove', e => {
    const r = viewport.getBoundingClientRect();
    stack.style.setProperty('--rx', `${(((e.clientY - r.top) / r.height) - 0.5) * -18}deg`);
    stack.style.setProperty('--ry', `${(((e.clientX - r.left) / r.width) - 0.5) * 28}deg`);
  });
  viewport.addEventListener('pointerleave', () => {
    stack.style.setProperty('--rx', '0deg');
    stack.style.setProperty('--ry', '0deg');
  });
  const onScroll = () => {
    const r = viewport.getBoundingClientRect();
    const t = Math.max(0, Math.min(1, 1 - (r.top / window.innerHeight)));
    stack.style.setProperty('--sep', (0.72 + t * 0.65).toFixed(3));
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

initEroomMeter(12 * 1024);
syncState();

/* ---------- Continuité narrative depuis le Hall (m2046_story & m2046_calm) ---------- */
const story = readStory();
const note = $('inherited');
if (story?.c34 === 'sober' || (!story?.c34 && isCalm())) {
  note.textContent = story
    ? `Suite de vos choix (${story.profile}) : nous avons déjà coupé l’IA cloud sur cette bouée.`
    : 'Suite de votre visite : l’IA cloud est déjà coupée sur cette bouée.';
  setTimeout(() => {
    swCloud.checked = false;
    note.classList.add('show');
    syncState();
  }, reduced ? 0 : 600);
} else if (story?.c34 === 'ai') {
  note.textContent = `Suite de vos choix (${story.profile}) : l’IA cloud est active. Coupez le 1er interrupteur pour voir l’économie.`;
  note.classList.add('show');
} else if (story) {
  note.textContent = `Suite de vos choix (${story.profile}) : testez les interrupteurs pour comparer avec et sans IA cloud.`;
  note.classList.add('show');
}
