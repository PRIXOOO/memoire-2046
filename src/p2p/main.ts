import { PeerLink, type PeerMessage, type State } from './webrtc';

function byId<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

byId('p2p').insertAdjacentHTML('beforeend', `
  <form id="connexion">
    <label for="code-salon">Code du salon</label>
    <input id="code-salon" value="2046" maxlength="64" pattern="[a-zA-Z0-9_\\-]+" size="8" required>
    <button>Rejoindre le salon P2P</button>
    <button type="button" id="deconnecter" disabled>Déconnecter</button>
  </form>
  <div id="direct" hidden>
    <p>WebSocket fermée — vérifiez dans DevTools → Réseau : 0 requête lors des échanges</p>
    <p>Messages échangés en P2P : <output id="compteur">0</output><br>
      Requêtes serveur pendant les échanges : 0</p>
  </div>
  <form id="fragment">
    <fieldset id="actions" disabled>
      <legend>Fragments de mémoire</legend>
      <label>Pseudo (facultatif) <input id="pseudo" maxlength="40" size="12"></label>
      <label>Fragment <input id="texte" maxlength="1000" size="19" required></label>
      <button>Envoyer le fragment</button>
      <button type="button" id="ping">Ping P2P (latence directe)</button>
      <output id="latence" aria-live="polite"></output>
    </fieldset>
  </form>
  <ul id="messages" role="log" aria-live="polite" style="overflow-wrap:anywhere"></ul>
  <details id="manuel">
  <summary>Mode 0-serveur (Copier/Coller SDP)</summary>
  <p>À deux, échangez l’offre puis la réponse. Chaque code se colle dans « SDP reçu ».</p>
  <label for="sdp-distant">SDP reçu</label>
  <textarea id="sdp-distant" rows="2" maxlength="100000"></textarea>
  <button type="button" id="offre">1. Créer offre</button>
  <button type="button" id="reponse">2. Accepter offre &amp; générer réponse</button>
  <button type="button" id="finaliser">3. Appliquer la réponse</button>
  <label for="sdp-local">SDP à transmettre</label>
  <textarea id="sdp-local" rows="2" readonly></textarea>
  <button type="button" id="copier">Copier</button>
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
  idle: '○ En attente',
  signaling: '◌ En cours via /signal · en attente du pair',
  connecting: '◌ Connexion WebRTC en cours',
  'connected-p2p': 'Serveur débranché — 100% P2P',
  disconnected: '○ Pair déconnecté',
  error: '○ Échec de connexion',
};
let exchanged = 0;
let pendingPing: number | undefined;

function messagesExchanged() {
  count.textContent = String(++exchanged);
}

function record(sender: string, text: string) {
  const entry = document.createElement('li');
  entry.textContent = `${sender} · ${text}`;
  log.append(entry);
}

function send(message: PeerMessage) {
  if (!peer.send(message)) return false;
  messagesExchanged();
  return true;
}

const peer = new PeerLink((status, detail) => {
  const connected = status === 'connected-p2p';
  state.textContent = detail ? `${labels[status]} · ${detail}` : labels[status];
  state.style.cssText = connected
    ? 'background:var(--accent);color:white;padding:.25em .6em;border-radius:.35em;box-decoration-break:clone'
    : '';
  actions.disabled = direct.hidden = !connected;
  disconnect.disabled = status === 'idle' || status === 'error';
  if (!connected) {
    pendingPing = undefined;
    latency.textContent = '';
  }
}, message => {
  messagesExchanged();
  if (message.type === 'fragment') record(message.sender, message.payload);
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
  const sender = byId<HTMLInputElement>('pseudo').value.trim() || 'Visiteur';
  if (payload && send({ type: 'fragment', sender, payload, sentAt: Date.now() })) {
    record(sender, payload);
    text.value = '';
  }
};

byId('ping').onclick = () => {
  const id = performance.now();
  if (send({ type: 'ping', id })) {
    pendingPing = id;
    latency.textContent = 'Ping envoyé…';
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
      help.textContent = `${step === 0 ? 'Offre prête' : 'Réponse prête'} — copiez et envoyez à l’autre pair`;
    } else {
      await peer.applyManualAnswer(remote.value);
    }
  } catch (error) {
    if (error instanceof DOMException) {
      if (error.name !== 'AbortError') help.textContent = 'Impossible d’utiliser ce SDP. Vérifiez le code et l’étape.';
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
    help.textContent = 'Code sélectionné. Copiez-le avec Ctrl+C ou ⌘C.';
  }
};
