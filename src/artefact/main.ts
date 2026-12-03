import type { SensorReading } from '../shared/types';
import { renderTempChart } from './chart-svg';
import { CoralPulseSimulator, CRITICAL_TEMP_C } from './simulator';

const tempEl = document.getElementById('metric-temp');
const phEl = document.getElementById('metric-ph');
const recoveryEl = document.getElementById('metric-recovery');
const alertEl = document.getElementById('alert-banner');
const alertTitleEl = document.getElementById('alert-title');
const alertDescEl = document.getElementById('alert-desc');
const chartEl = document.getElementById('temp-chart') as SVGSVGElement | null;
const btnHeatwave = document.getElementById('btn-heatwave') as HTMLButtonElement | null;
const btnReset = document.getElementById('btn-reset') as HTMLButtonElement | null;

const simulator = new CoralPulseSimulator();

function updateUI(reading: SensorReading): void {
  if (tempEl) tempEl.textContent = `${reading.tempC.toFixed(2)} °C`;
  if (phEl) phEl.textContent = reading.ph.toFixed(2);
  if (recoveryEl) recoveryEl.textContent = `${reading.reefRecoveryPct.toFixed(2)} %`;

  const isAlert = reading.tempC > CRITICAL_TEMP_C;

  if (alertEl && alertTitleEl && alertDescEl) {
    alertEl.dataset.state = isAlert ? 'alerte' : 'nominal';
    if (isAlert) {
      alertTitleEl.textContent = `Alerte thermique — ${reading.tempC.toFixed(2)} °C (> ${CRITICAL_TEMP_C} °C)`;
      alertDescEl.textContent =
        'Seuil critique de blanchissement dépassé. Activation des micro-courants de refroidissement et mise en veille de l’accrétion minérale.';
    } else {
      alertTitleEl.textContent = 'État nominal — Équilibre récifal stable';
      alertDescEl.textContent =
        'Paramètres thermiques et chimiques dans la plage favorable à la régénération corallienne.';
    }
  }

  if (btnHeatwave && btnReset) {
    btnHeatwave.setAttribute('aria-pressed', String(isAlert));
    btnReset.setAttribute('aria-pressed', String(!isAlert));
  }

  if (chartEl) {
    const temps = simulator.getHistory().map((item) => item.tempC);
    renderTempChart(chartEl, temps, CRITICAL_TEMP_C);
  }
}

btnHeatwave?.addEventListener('click', () => {
  simulator.triggerHeatwave();
});

btnReset?.addEventListener('click', () => {
  simulator.resetNormal();
});

simulator.start(updateUI);
