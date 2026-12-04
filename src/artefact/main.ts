import type { SensorReading } from '../shared/types';
import { initEroomMeter, isCalm, markStep, readStory } from '../shared/eroom-meter';
import { renderTempChart } from './chart-svg';
import { CoralPulseSimulator, CRITICAL_TEMP_C } from './simulator';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const sw = ['sw-cloud', 'sw-core', 'sw-book'].map(id => $<HTMLInputElement>(id));
const strates = ['.s1', '.s2', '.s3'].map(s => document.querySelector<HTMLElement>(s)!);
const [kE, kES, kL, kLS, kS, kSS, verdict, alertEl, alertTitle, alertDesc] =
  ['k-energy', 'k-energy-sub', 'k-life', 'k-life-sub', 'k-sov', 'k-sov-sub', 'verdict', 'alert-banner', 'alert-title', 'alert-desc'].map(id => $(id));
const chart = document.getElementById('temp-chart') as SVGSVGElement | null;
const btnHeat = $<HTMLButtonElement>('btn-heatwave');
const btnReset = $<HTMLButtonElement>('btn-reset');
const sim = new CoralPulseSimulator();
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const cur = [420.4, 4, 60];
const tgt = [420.4, 4, 60];
let raf = 0;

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
  raf = done ? 0 : requestAnimationFrame(drawMetrics);
}

function updateTelemetry(r: SensorReading) {
  $('metric-temp').textContent = `${r.tempC.toFixed(2)} °C`;
  $('metric-ph').textContent = r.ph.toFixed(2);
  $('metric-recovery').textContent = `${r.reefRecoveryPct.toFixed(1)} %`;
  const a = r.tempC > CRITICAL_TEMP_C;
  alertEl.dataset.state = a ? 'alerte' : 'nominal';
  alertTitle.textContent = a ? `Alerte chaleur · ${r.tempC.toFixed(2)} °C` : 'Eau stable';
  alertDesc.textContent = a ? 'Seuil dépassé · alerte envoyée sans cloud' : 'Analyse locale dans la bouée';
  btnHeat.setAttribute('aria-pressed', String(a));
  btnReset.setAttribute('aria-pressed', String(!a));
  if (chart) renderTempChart(chart, sim.getHistory().map(i => i.tempC), CRITICAL_TEMP_C);
}
btnHeat.onclick = () => { if (sw[1].checked) sim.triggerHeatwave(); };
btnReset.onclick = () => { if (sw[1].checked) sim.resetNormal(); };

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

  if (core) sim.start(updateTelemetry);
  else {
    sim.stop();
    alertEl.dataset.state = 'off';
    alertTitle.textContent = 'Capteur éteint';
    alertDesc.textContent = 'Rallumez « Capteur local sobre » pour relancer les mesures.';
  }
  btnHeat.disabled = btnReset.disabled = !core;
  raf ||= requestAnimationFrame(drawMetrics);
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

initEroomMeter(12 * 1024);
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
