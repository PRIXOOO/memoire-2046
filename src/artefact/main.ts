import { initEroomMeter } from '../shared/eroom-meter';
import type { SensorReading } from '../shared/types';

const button = document.querySelector<HTMLButtonElement>('#simuler');
const state = document.getElementById('etat-capteur');
const temperature = document.getElementById('temperature');
const acidity = document.getElementById('acidite');
const recovery = document.getElementById('recuperation');
const temperatureThreshold = 30;

if (button && state && temperature && acidity && recovery) {
  let simulateAlert = false;

  // Deux relevés de démonstration en attendant la simulation continue du jumeau numérique.
  const render = () => {
    const tempC = simulateAlert ? 31.2 : 27.4;
    const reading: SensorReading = {
      timestamp: Date.now(),
      tempC,
      ph: simulateAlert ? 7.9 : 8.1,
      reefRecoveryPct: simulateAlert ? 60 : 64,
      status: tempC >= temperatureThreshold ? 'alerte' : 'nominal',
    };

    temperature.textContent = `${reading.tempC.toLocaleString('fr-FR')} °C`;
    acidity.textContent = reading.ph.toLocaleString('fr-FR');
    recovery.textContent = `${reading.reefRecoveryPct} %`;
    state.textContent = reading.status === 'alerte'
      ? 'Alerte · seuil atteint, inspection du récif recommandée.'
      : 'État nominal · relevé de démonstration.';
    button.textContent = simulateAlert ? 'Revenir au relevé nominal' : 'Simuler un dépassement';
  };

  render();
  button.disabled = false;
  button.addEventListener('click', () => {
    simulateAlert = !simulateAlert;
    render();
  });
}

initEroomMeter('salle-artefact.html');
