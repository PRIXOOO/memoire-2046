import { PeerLink, type PeerMessage, type State } from './webrtc';
import { markStep, readStory } from '../shared/eroom-meter';

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

byId('p2p').insertAdjacentHTML('beforeend', `
  <form id="connexion" class="pair-form">
    <label for="code-salon" class="code-lbl">Code de salon partagé</label>
    <input id="code-salon" value="2046" maxlength="64" pattern="[a-zA-Z0-9_\\-]+" autocomplete="off" required>
    <div class="actions">
      <button class="btn-primary">Rejoindre</button>
      <button type="button" id="deconnecter" disabled>Déconnecter</button>
    </div>
  </form>
  <div id="direct" class="proof" hidden>
    <span>WebSocket fermée · <strong>0 requête serveur</strong></span>
    <span>Échanges P2P : <strong id="compteur">0</strong></span>
  </div>
  <div class="radar" id="radar-box">
    <canvas id="radar" role="button" tabindex="0" aria-label="Surface d’onde P2P : touchez pour envoyer une onde à l’autre pair"></canvas>
    <span aria-hidden="true">Surface d’onde P2P · touchez pour émettre</span>
    <output id="ondes">0 ↑ · 0 ↓</output>
  </div>
  <form id="fragment">
    <fieldset id="actions" class="fields" disabled>
      <legend>Fragments de mémoire</legend>
      <div class="row2">
        <input id="pseudo" maxlength="40" placeholder="Prénom (facultatif)" aria-label="Pseudo">
        <input id="texte" maxlength="1000" placeholder="Écrire un fragment…" aria-label="Fragment" required>
      </div>
      <div class="actions">
        <button class="btn-primary">Envoyer</button>
        <button type="button" id="share-story">Transmettre ma chronique 2046</button>
        <button type="button" id="ping">Ping P2P</button>
        <output id="latence" aria-live="polite"></output>
      </div>
    </fieldset>
  </form>
  <ul id="messages" role="log" aria-live="polite"></ul>
  <details id="manuel">
    <summary>Mode 0-serveur (Copier/Coller SDP)</summary>
    <p class="mt" style="font-size:13px;margin:0 0 8px">Échangez l’offre puis la réponse sans aucun serveur de signalisation.</p>
    <label for="sdp-distant">SDP reçu</label>
    <textarea id="sdp-distant" rows="2" maxlength="100000"></textarea>
    <div class="actions">
      <button type="button" id="offre">1. Créer offre</button>
      <button type="button" id="reponse">2. Accepter offre</button>
      <button type="button" id="finaliser">3. Appliquer réponse</button>
    </div>
    <label for="sdp-local">SDP à transmettre</label>
    <textarea id="sdp-local" rows="2" readonly></textarea>
    <button type="button" id="copier">Copier le SDP</button>
    <output id="aide" aria-live="polite"></output>
  </details>`);

const state = byId('etat-p2p');
const actions = byId<HTMLFieldSetElement>('actions');
const disconnect = byId<HTMLButtonElement>('deconnecter');
const log = byId('messages');
const latency = byId('latence');
const count = byId('compteur');
const direct = byId('direct');
const help = byId('aide');
const local = byId<HTMLTextAreaElement>('sdp-local');
const remote = byId<HTMLTextAreaElement>('sdp-distant');
const labels: Record<State, string> = {
  idle: 'En attente d’appairage',
  signaling: 'Recherche du pair via /signal…',
  connecting: 'Connexion WebRTC directe…',
  'connected-p2p': 'Serveur débranché — 100% P2P',
  disconnected: 'Pair déconnecté',
  error: 'Échec de connexion',
};
let exchanged = 0;
let pendingPing: number | undefined;

function messagesExchanged() {
  count.textContent = String(++exchanged);
}

// Protection XSS stricte : textContent uniquement.
function record(sender: string, text: string, mine = false) {
  const entry = document.createElement('li');
  if (mine) entry.className = 'me';
  entry.textContent = `${sender} · ${text}`;
  log.append(entry);
}

function send(message: PeerMessage) {
  if (!peer.send(message)) return false;
  messagesExchanged();
  return true;
}

// Surface d'onde P2P : micro-paquet { type: 'pulse', x, y } sur RTCDataChannel uniquement.
const radar = byId<HTMLCanvasElement>('radar');
const rctx = radar.getContext('2d')!;
const waves: { x: number; y: number; t: number; c: string }[] = [];
let sent = 0;
let received = 0;

function drawWaves(now: number) {
  const w = radar.clientWidth, h = radar.clientHeight, d = Math.min(devicePixelRatio || 1, 2);
  if (radar.width !== Math.round(w * d)) { radar.width = Math.round(w * d); radar.height = Math.round(h * d); }
  rctx.setTransform(d, 0, 0, d, 0, 0);
  rctx.clearRect(0, 0, w, h);
  for (let i = waves.length; i--;) {
    const v = waves[i], k = (now - v.t) / 1450;
    if (k >= 1) { waves.splice(i, 1); continue; }
    const alpha = (1 - k) * (1 - k);
    rctx.strokeStyle = rctx.fillStyle = `rgba(${v.c},${alpha.toFixed(3)})`;
    rctx.lineWidth = 1.6;
    for (const r of [k, k * 0.55]) {
      rctx.beginPath();
      rctx.arc(v.x * w, v.y * h, 4 + r * 140, 0, Math.PI * 2);
      rctx.stroke();
    }
    rctx.beginPath();
    rctx.arc(v.x * w, v.y * h, 2.5, 0, Math.PI * 2);
    rctx.fill();
  }
  if (waves.length) requestAnimationFrame(drawWaves);
}

function wave(x: number, y: number, color: string) {
  if (waves.length > 40) waves.shift();
  waves.push({ x, y, t: performance.now(), c: color });
  if (waves.length === 1) requestAnimationFrame(drawWaves);
  byId('ondes').textContent = `${sent} ↑ · ${received} ↓`;
}

function emit(x: number, y: number) {
  if (send({ type: 'pulse', x, y })) sent++;
  wave(x, y, '223,231,238');
}
radar.onpointerdown = event => {
  const r = radar.getBoundingClientRect();
  emit(Math.min(1, Math.max(0, (event.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (event.clientY - r.top) / r.height)));
};
radar.onkeydown = event => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  emit(0.2 + Math.random() * 0.6, 0.25 + Math.random() * 0.5);
};

const peer = new PeerLink((status, detail) => {
  const connected = status === 'connected-p2p';
  state.textContent = detail ? `${labels[status]} · ${detail}` : labels[status];
  state.dataset.state = status;
  actions.disabled = direct.hidden = !connected;
  if (connected) markStep('p2p');
  disconnect.disabled = status === 'idle' || status === 'error';
  if (!connected) {
    pendingPing = undefined;
    latency.textContent = '';
  }
}, message => {
  messagesExchanged();
  if (message.type === 'fragment') record(message.sender, message.payload, false);
  if (message.type === 'pulse') {
    received++;
    wave(message.x, message.y, '232,131,74');
  }
  if (message.type === 'ping') send({ type: 'pong', id: message.id });
  if (message.type === 'pong' && message.id === pendingPing) {
    latency.textContent = `${Math.round(performance.now() - pendingPing)} ms`;
    pendingPing = undefined;
  }
});
peer.closeAll();

function resetExchange() {
  count.textContent = '0';
  exchanged = 0;
  log.replaceChildren();
  local.value = help.textContent = '';
}

byId<HTMLFormElement>('connexion').onsubmit = event => {
  event.preventDefault();
  resetExchange();
  try {
    peer.join(byId<HTMLInputElement>('code-salon').value);
  } catch {
    peer.closeAll('error', 'Impossible d’ouvrir la connexion.');
  }
};

disconnect.onclick = () => {
  peer.closeAll();
  resetExchange();
  remote.value = '';
};

byId<HTMLFormElement>('fragment').onsubmit = event => {
  event.preventDefault();
  const text = byId<HTMLInputElement>('texte');
  const payload = text.value.trim();
  const sender = byId<HTMLInputElement>('pseudo').value.trim() || 'Moi';
  if (payload && send({ type: 'fragment', sender, payload, sentAt: Date.now() })) {
    record(sender, payload, true);
    text.value = '';
  }
};

byId('share-story').onclick = () => {
  const story = readStory();
  const sender = byId<HTMLInputElement>('pseudo').value.trim() || 'Moi';
  const payload = story
    ? `Chronique 2046 · ${story.profile} — ${story.epilogue}`
    : 'Chronique 2046 · Liaison humaine directe établie sans serveur central.';
  if (send({ type: 'fragment', sender, payload, sentAt: Date.now() })) {
    record(sender, payload, true);
  }
};

byId('ping').onclick = () => {
  const id = performance.now();
  if (send({ type: 'ping', id })) {
    pendingPing = id;
    latency.textContent = 'Ping…';
  }
};

const steps = ['offre', 'reponse', 'finaliser'].map(id => byId<HTMLButtonElement>(id));
async function manual(step: number) {
  for (const button of steps) button.disabled = true;
  help.textContent = '';
  try {
    if (step < 2) {
      help.textContent = 'Collecte des adresses ICE…';
      const code = await (step === 0 ? peer.createManualOffer() : peer.acceptManualOffer(remote.value));
      resetExchange();
      local.value = code;
      help.textContent = `${step === 0 ? 'Offre prête' : 'Réponse prête'} — copiez et transmettez à l’autre pair.`;
    } else {
      await peer.applyManualAnswer(remote.value);
    }
  } catch (error) {
    if (error instanceof DOMException) {
      if (error.name !== 'AbortError') help.textContent = 'Code SDP inutilisable. Vérifiez l’étape.';
    } else if (error instanceof Error) {
      help.textContent = error.message;
    }
  } finally {
    for (const button of steps) button.disabled = false;
  }
}
steps.forEach((button, step) => { button.onclick = () => void manual(step); });

byId('copier').onclick = async () => {
  if (!local.value) return;
  try {
    await navigator.clipboard.writeText(local.value);
    help.textContent = 'Code copié.';
  } catch {
    local.select();
    help.textContent = 'Code sélectionné. Copiez avec Ctrl+C ou ⌘C.';
  }
};
