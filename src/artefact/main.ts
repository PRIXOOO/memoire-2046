import { initEroomMeter, isCalm, markStep, readStory } from '../shared/eroom-meter';
import type { ReefController } from './reef';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const sw = ['sw-cloud', 'sw-core', 'sw-book'].map(id => $<HTMLInputElement>(id));
const strates = ['.s1', '.s2', '.s3'].map(s => document.querySelector<HTMLElement>(s)!);
const [kE, kES, kL, kLS, kS, kSS, verdict, alertEl, alertTitle, alertDesc, teleCard] =
  ['k-energy', 'k-energy-sub', 'k-life', 'k-life-sub', 'k-sov', 'k-sov-sub', 'verdict', 'alert-banner', 'alert-title', 'alert-desc', 'tele-card'].map(id => $(id));
const btnHeat = $<HTMLButtonElement>('btn-heatwave');
const btnReset = $<HTMLButtonElement>('btn-reset');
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

/* ---------- Chargement paresseux du moteur 60 FPS « Santé du récif » ---------- */
let reefProm: Promise<ReefController> | null = null;
let reefCtrl: ReefController | null = null;

function loadReef(): Promise<ReefController> {
  if (!reefProm) {
    reefProm = import('./reef').then(m => {
      reefCtrl = m.mountReefTelemetry(reduced);
      reefCtrl.setActive(sw[1].checked);
      return reefCtrl;
    });
  }
  return reefProm;
}

const teleObs = new IntersectionObserver(([e]) => {
  if (e.isIntersecting) {
    teleObs.disconnect();
    void loadReef();
  }
}, { rootMargin: '240px' });
teleObs.observe(teleCard);

btnHeat.onclick = () => { if (sw[1].checked) void loadReef().then(r => r.heatwave()); };
btnReset.onclick = () => { if (sw[1].checked) void loadReef().then(r => r.reset()); };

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

  teleCard.dataset.off = core ? '0' : '1';
  if (core) {
    reefCtrl?.setActive(true);
  } else {
    reefCtrl?.setActive(false);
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

initEroomMeter(14 * 1024);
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
