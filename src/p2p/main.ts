import { PeerLink, type PeerMessage, type State } from './webrtc';
import { markStep, readStory } from '../shared/eroom-meter';

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const urlRoom = (new URLSearchParams(location.search).get('room') || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);

byId('p2p').insertAdjacentHTML('beforeend', `
  <form id="connexion" class="pair-form">
    <label for="code-salon" class="code-lbl">Code salon (identique sur les 2 écrans)</label>
    <input id="code-salon" value="${urlRoom || '2046'}" maxlength="64" pattern="[a-zA-Z0-9_\\-]+" autocomplete="off" required>
    <div class="actions">
      <button class="btn-primary">Se connecter au salon</button>
      <button type="button" id="deconnecter" disabled>Couper la liaison</button>
    </div>
    <a id="second-tab" class="tab-link" target="_blank" rel="noopener">Ouvrir un 2e écran avec ce code ↗</a>
  </form>
  <div id="direct" class="proof" hidden>
    <span>Serveur coupé · <strong>0 requête envoyée au serveur</strong></span>
    <span>Messages directs : <strong id="compteur">0</strong></span>
  </div>
  <p class="radar-hint" id="radar-hint">Cliquez dans le cadre : une onde apparaît instantanément sur l’autre écran, sans serveur.</p>
  <div class="radar" id="radar-box">
    <canvas id="radar" role="button" tabindex="0" aria-label="Cadre d’ondes P2P : cliquez pour envoyer une onde sur l’autre écran"></canvas>
    <span id="radar-lbl" aria-hidden="true">Cadre d’ondes directes</span>
    <output id="ondes">0 ↑ · 0 ↓</output>
  </div>
  <form id="fragment">
    <fieldset id="actions" class="fields" disabled>
      <legend>Envoyer un message direct</legend>
      <div class="row2">
        <input id="pseudo" maxlength="40" placeholder="Votre prénom (facultatif)" aria-label="Pseudo">
        <input id="texte" maxlength="1000" placeholder="Tapez un message direct…" aria-label="Message" required>
      </div>
      <div class="actions">
        <button class="btn-primary">Envoyer</button>
        <button type="button" id="share-story">Envoyer le bilan de mes choix</button>
        <button type="button" id="ping">Tester la vitesse (Ping P2P)</button>
        <output id="latence" aria-live="polite"></output>
      </div>
    </fieldset>
  </form>
  <ul id="messages" role="log" aria-live="polite"></ul>
  <details id="manuel">
    <summary>Mode secours 100 % hors-serveur (si le relais est éteint)</summary>
    <p class="mt" style="font-size:13px;margin:0 0 8px">Copiez-collez ces deux codes entre les deux appareils pour vous relier sans aucun serveur.</p>
    <label for="sdp-distant">Code reçu de l’autre écran</label>
    <textarea id="sdp-distant" rows="2" maxlength="100000"></textarea>
    <div class="actions">
      <button type="button" id="offre">1. Créer mon code</button>
      <button type="button" id="reponse">2. Répondre au code reçu</button>
      <button type="button" id="finaliser">3. Valider la réponse</button>
    </div>
    <label for="sdp-local">Mon code à copier et envoyer</label>
    <textarea id="sdp-local" rows="2" readonly></textarea>
    <button type="button" id="copier">Copier le code</button>
    <output id="aide" aria-live="polite"></output>
  </details>`);

const studio = byId('studio');
const state = byId('etat-p2p');
const roomInput = byId<HTMLInputElement>('code-salon');
const secondTab = byId<HTMLAnchorElement>('second-tab');
const actions = byId<HTMLFieldSetElement>('actions');
const disconnect = byId<HTMLButtonElement>('deconnecter');
const log = byId('messages');
const latency = byId('latence');
const count = byId('compteur');
const direct = byId('direct');
const radarLbl = byId('radar-lbl');
const help = byId('aide');
const local = byId<HTMLTextAreaElement>('sdp-local');
const remote = byId<HTMLTextAreaElement>('sdp-distant');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const labels: Record<State, string> = {
  idle: 'En attente de connexion',
  signaling: 'En attente du second écran…',
  connecting: 'Connexion directe en cours…',
  'connected-p2p': 'Serveur débranché — 100% P2P',
  disconnected: 'L’autre écran s’est déconnecté',
  error: 'Connexion impossible',
};
let exchanged = 0;
let pendingPing: number | undefined;
let curStatus: State = 'idle';

function syncTabLink() {
  const code = roomInput.value.trim() || '2046';
  secondTab.href = `./transmission.html?room=${encodeURIComponent(code)}`;
}
roomInput.oninput = syncTabLink;
syncTabLink();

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

// Radar d'ondes vivant : sonar AirDrop en attente, onde de choc émeraude à la connexion,
// ondes locales argentées avant connexion, émeraude/cuivre en P2P direct (RTCDataChannel).
const radar = byId<HTMLCanvasElement>('radar');
const rctx = radar.getContext('2d')!;
type Wave = { x: number; y: number; t: number; c: string; dur: number; maxR: number; glow?: boolean };
const waves: Wave[] = [];
let sent = 0;
let received = 0;
let raf = 0;
let lastSonar = 0;

function pushWave(x: number, y: number, c: string, dur = 1450, maxR = 145, glow = false) {
  if (waves.length > 42) waves.shift();
  waves.push({ x, y, t: performance.now(), c, dur, maxR, glow });
  if (!raf) raf = requestAnimationFrame(drawWaves);
}

function drawWaves(now: number) {
  const w = radar.clientWidth, h = radar.clientHeight, d = Math.min(devicePixelRatio || 1, 2);
  if (w > 0 && radar.width !== Math.round(w * d)) { radar.width = Math.round(w * d); radar.height = Math.round(h * d); }
  rctx.setTransform(d, 0, 0, d, 0, 0);
  rctx.clearRect(0, 0, w, h);

  const sonarMode = !reduced && (curStatus === 'signaling' || curStatus === 'connecting' || curStatus === 'idle');
  const period = curStatus === 'idle' ? 2400 : 1200;
  if (sonarMode && now - lastSonar >= period) {
    lastSonar = now;
    waves.push({
      x: 0.5,
      y: 0.5,
      t: now,
      c: curStatus === 'idle' ? '223,231,238' : '232,131,74',
      dur: curStatus === 'idle' ? 2600 : 1900,
      maxR: Math.max(w, h) * 0.42,
    });
  }

  for (let i = waves.length; i--;) {
    const v = waves[i], k = (now - v.t) / v.dur;
    if (k >= 1) { waves.splice(i, 1); continue; }
    const a = (1 - k) * (1 - k);
    const cx = v.x * w, cy = v.y * h;
    if (v.glow) {
      const g = rctx.createRadialGradient(cx, cy, 0, cx, cy, 18 + k * v.maxR * 0.7);
      g.addColorStop(0, `rgba(${v.c},${(a * 0.34).toFixed(3)})`);
      g.addColorStop(1, `rgba(${v.c},0)`);
      rctx.fillStyle = g;
      rctx.beginPath();
      rctx.arc(cx, cy, 18 + k * v.maxR * 0.7, 0, Math.PI * 2);
      rctx.fill();
    }
    rctx.strokeStyle = `rgba(${v.c},${(a * (v.glow ? 0.95 : 0.42)).toFixed(3)})`;
    rctx.lineWidth = v.glow ? 1.8 : 1.1;
    for (const r of v.glow ? [k, k * 0.58] : [k]) {
      rctx.beginPath();
      rctx.arc(cx, cy, 4 + r * v.maxR, 0, Math.PI * 2);
      rctx.stroke();
    }
    if (v.glow) {
      rctx.fillStyle = `rgba(${v.c},${a.toFixed(3)})`;
      rctx.beginPath();
      rctx.arc(cx, cy, 2.8, 0, Math.PI * 2);
      rctx.fill();
    }
  }
  raf = (waves.length || sonarMode) ? requestAnimationFrame(drawWaves) : 0;
}

function updateCounter() {
  byId('ondes').textContent = `${sent} ↑ · ${received} ↓`;
}

function emit(x: number, y: number) {
  if (send({ type: 'pulse', x, y })) {
    sent++;
    updateCounter();
    pushWave(x, y, '48,209,88', 1450, 155, true);
  } else {
    pushWave(x, y, '223,231,238', 1350, 130, true);
    radarLbl.textContent = 'Onde locale — reliez un 2e écran pour la transmettre';
  }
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
  const wasConnected = curStatus === 'connected-p2p';
  curStatus = status;
  const connected = status === 'connected-p2p';
  state.textContent = detail ? `${labels[status]} · ${detail}` : labels[status];
  state.dataset.state = status;
  studio.dataset.state = connected ? 'connected' : (status === 'signaling' || status === 'connecting') ? 'searching' : status === 'error' ? 'error' : 'idle';
  actions.disabled = direct.hidden = !connected;
  if (connected) {
    markStep('p2p');
    radarLbl.textContent = 'Onde directe P2P · vert = vous · cuivre = autre écran';
    if (!wasConnected) pushWave(0.5, 0.5, '48,209,88', 1300, Math.max(radar.clientWidth, 420) * 0.75, true);
  } else if (status === 'signaling' || status === 'connecting') {
    radarLbl.textContent = 'Recherche du 2e écran…';
  } else {
    radarLbl.textContent = 'Cadre d’ondes directes';
  }
  if (!raf && !reduced) raf = requestAnimationFrame(drawWaves);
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
    updateCounter();
    pushWave(message.x, message.y, '232,131,74', 1500, 160, true);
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
    peer.join(roomInput.value);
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
    ? `Mon bilan Mémoire 2046 (${story.profile}) : ${story.epilogue}`
    : 'Message envoyé en direct sans serveur depuis Mémoire 2046.';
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
