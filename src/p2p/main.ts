import { initEroomMeter } from '../shared/eroom-meter';

const state = document.getElementById('etat-p2p');
if (state) state.textContent = 'Module WebRTC en préparation. Le salon et le mode manuel seront activés ici.';

initEroomMeter('transmission.html');
