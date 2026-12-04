import { PeerLink, type PeerMessage, type State } from './webrtc';
import { markStep, readStory } from '../shared/eroom-meter';

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const urlRoom = (new URLSearchParams(location.search).get('room') || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
const EMOJIS = ['❤️', '👍', '🔥', '✨'] as const;
const CHUNK_SIZE = 16384;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// Styles messagerie chargés paresseusement (0 octet ajouté au poids EROOM initial de transmission.html).
document.head.insertAdjacentHTML('beforeend', `<style>
.msg-item{position:relative;display:flex;flex-direction:column;align-items:flex-start;max-width:85%;gap:4px;animation:pop .24s ease}
.msg-item.me{align-self:flex-end;align-items:flex-end}
#messages li.msg-item{padding:0;background:none;border:0;border-radius:0;color:inherit}
.bub{padding:10px 14px;border-radius:18px 18px 18px 6px;background:var(--sf2);border:1px solid var(--line);color:var(--fg);font-size:14px;overflow-wrap:anywhere;cursor:pointer}
.msg-item.me .bub{border-radius:18px 18px 6px 18px;background:var(--fg);border-color:transparent;color:#000}
.bub-who{display:block;font-size:11px;opacity:.62;margin-bottom:2px}
.bub-media{display:block;max-width:min(100%,280px);max-height:260px;margin-top:6px;border-radius:12px;object-fit:cover;background:#000}
img.bub-media{cursor:zoom-in}
.prog{margin-top:8px;min-width:170px}
.prog-bar{height:4px;border-radius:99px;background:rgba(128,128,138,.28);overflow:hidden;margin-top:4px}
.prog-bar i{display:block;height:100%;width:0%;border-radius:99px;background:var(--ok);transition:width .12s linear}
.prog-lbl{font:500 11px var(--mono);opacity:.78}
.bub-foot{display:flex;align-items:center;gap:8px;min-height:16px;padding:0 4px}
.rx-row{display:flex;flex-wrap:wrap;gap:4px}
.rx{display:inline-flex;align-items:center;gap:3px;padding:2px 7px;border-radius:99px;background:var(--sf2);border:1px solid var(--line);font-size:11.5px;color:var(--fg)}
.st{font-size:11px;color:var(--mt)}
.st.lu{color:var(--ok);font-weight:600}
.react-bar{position:absolute;top:-34px;left:0;z-index:5;display:flex;gap:2px;padding:3px 6px;border-radius:99px;background:rgba(22,22,27,.94);border:1px solid var(--line2);box-shadow:0 8px 24px rgba(0,0,0,.6);opacity:0;pointer-events:none;transform:translateY(4px);transition:opacity .16s,transform .16s}
.msg-item.me .react-bar{left:auto;right:0}
.msg-item:hover .react-bar,.msg-item:focus-within .react-bar,.msg-item.pick-open .react-bar{opacity:1;pointer-events:auto;transform:none}
.react-bar button{padding:3px 6px!important;border:0!important;background:transparent!important;border-radius:99px;font-size:14px;line-height:1;cursor:pointer;transition:transform .12s}
.react-bar button:hover{transform:scale(1.22);background:rgba(255,255,255,.1)!important}
.typing{display:inline-flex;align-items:center;gap:8px;margin-top:10px;padding:8px 13px;border-radius:16px 16px 16px 5px;background:var(--sf2);border:1px solid var(--line);color:var(--mt);font-size:12.5px}
.typing[hidden]{display:none}
.dots{display:inline-flex;gap:3px}
.dots i{width:5px;height:5px;border-radius:50%;background:var(--ti);animation:typingBounce 1.1s infinite ease-in-out}
.dots i:nth-child(2){animation-delay:.16s}
.dots i:nth-child(3){animation-delay:.32s}
@keyframes typingBounce{0%,80%,100%{transform:translateY(0);opacity:.35}40%{transform:translateY(-4px);opacity:1}}
.file-err{margin:6px 0 0;font-size:12.5px;color:var(--co);min-height:1.2em}
</style>`);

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
      <legend>Envoyer un message ou un média direct</legend>
      <div class="row2">
        <input id="pseudo" maxlength="40" placeholder="Votre prénom (facultatif)" aria-label="Pseudo">
        <input id="texte" maxlength="1000" placeholder="Tapez un message direct…" aria-label="Message" required>
      </div>
      <div class="actions">
        <button class="btn-primary">Envoyer</button>
        <button type="button" id="pick-media">📎 Média</button>
        <input id="media-input" type="file" accept="image/*,video/*" hidden>
        <button type="button" id="share-story">Envoyer mon bilan</button>
        <button type="button" id="ping">Ping P2P</button>
        <output id="latence" aria-live="polite"></output>
      </div>
      <p id="file-err" class="file-err" role="alert"></p>
    </fieldset>
  </form>
  <ul id="messages" role="log" aria-live="polite"></ul>
  <div id="typing" class="typing" hidden aria-live="polite">
    <span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>
    <span>L’autre écran écrit…</span>
  </div>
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
const textInput = byId<HTMLInputElement>('texte');
const mediaBtn = byId<HTMLButtonElement>('pick-media');
const mediaInput = byId<HTMLInputElement>('media-input');
const fileErr = byId('file-err');
const log = byId('messages');
const typingEl = byId('typing');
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

function send(message: PeerMessage) {
  if (!peer.send(message)) return false;
  messagesExchanged();
  return true;
}

/* ---------- Bulles iMessage, Accusés « Lu ✓ », Réactions & Médias (100 % sans innerHTML) ---------- */
interface BubbleRef {
  li: HTMLLIElement;
  bub: HTMLDivElement;
  stEl: HTMLSpanElement | null;
  rxEl: HTMLDivElement;
  localRx: Set<string>;
  remoteRx: Set<string>;
  progBar?: HTMLElement;
  progLbl?: HTMLSpanElement;
  progWrap?: HTMLDivElement;
}
interface IncomingFile {
  sender: string;
  name: string;
  mime: string;
  total: number;
  received: number;
  parts: (Uint8Array<ArrayBuffer> | undefined)[];
  ref: BubbleRef;
}

const bubbles = new Map<string, BubbleRef>();
const incoming = new Map<string, IncomingFile>();
const objectUrls: string[] = [];
const unreadQueue: string[] = [];

function renderReactions(ref: BubbleRef) {
  ref.rxEl.replaceChildren();
  for (const emoji of EMOJIS) {
    const n = (ref.localRx.has(emoji) ? 1 : 0) + (ref.remoteRx.has(emoji) ? 1 : 0);
    if (!n) continue;
    const badge = document.createElement('span');
    badge.className = 'rx';
    badge.textContent = n > 1 ? `${emoji} ${n}` : emoji;
    ref.rxEl.append(badge);
  }
}

function applyReaction(id: string, emoji: string, fromMe: boolean) {
  const ref = bubbles.get(id);
  if (!ref) return;
  const set = fromMe ? ref.localRx : ref.remoteRx;
  if (set.has(emoji)) return;
  set.add(emoji);
  renderReactions(ref);
}

function createBubble(id: string, sender: string, mine: boolean, text?: string): BubbleRef {
  const li = document.createElement('li');
  li.className = mine ? 'msg-item me' : 'msg-item';

  // Barre flottante de 4 réactions
  const bar = document.createElement('div');
  bar.className = 'react-bar';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Réagir au message');
  for (const emoji of EMOJIS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = emoji;
    btn.setAttribute('aria-label', `Réagir ${emoji}`);
    btn.onclick = e => {
      e.stopPropagation();
      li.classList.remove('pick-open');
      if (!bubbles.get(id)?.localRx.has(emoji)) {
        applyReaction(id, emoji, true);
        peer.send({ type: 'react', id, emoji });
      }
    };
    bar.append(btn);
  }

  const bub = document.createElement('div');
  bub.className = 'bub';
  bub.onclick = () => {
    const was = li.classList.contains('pick-open');
    log.querySelectorAll('.pick-open').forEach(el => el.classList.remove('pick-open'));
    if (!was) li.classList.add('pick-open');
  };

  const who = document.createElement('span');
  who.className = 'bub-who';
  who.textContent = sender;
  bub.append(who);

  if (text !== undefined) {
    const body = document.createElement('span');
    body.textContent = text;
    bub.append(body);
  }

  const foot = document.createElement('div');
  foot.className = 'bub-foot';
  const rxEl = document.createElement('div');
  rxEl.className = 'rx-row';
  foot.append(rxEl);

  let stEl: HTMLSpanElement | null = null;
  if (mine) {
    stEl = document.createElement('span');
    stEl.className = 'st';
    stEl.textContent = 'Envoyé';
    foot.append(stEl);
  }

  li.append(bar, bub, foot);
  log.append(li);

  const ref: BubbleRef = { li, bub, stEl, rxEl, localRx: new Set(), remoteRx: new Set() };
  bubbles.set(id, ref);
  return ref;
}

function attachProgress(ref: BubbleRef, label: string) {
  const wrap = document.createElement('div');
  wrap.className = 'prog';
  const lbl = document.createElement('span');
  lbl.className = 'prog-lbl';
  lbl.textContent = label;
  const bar = document.createElement('div');
  bar.className = 'prog-bar';
  const fill = document.createElement('i');
  bar.append(fill);
  wrap.append(lbl, bar);
  ref.bub.append(wrap);
  ref.progWrap = wrap;
  ref.progBar = fill;
  ref.progLbl = lbl;
}

function attachMedia(ref: BubbleRef, blob: Blob, mime: string, name: string) {
  const url = URL.createObjectURL(blob);
  objectUrls.push(url);
  if (mime.startsWith('image/')) {
    const img = document.createElement('img');
    img.className = 'bub-media';
    img.src = url;
    img.alt = name;
    img.onclick = e => { e.stopPropagation(); window.open(url, '_blank', 'noopener'); };
    ref.bub.append(img);
  } else {
    const vid = document.createElement('video');
    vid.className = 'bub-media';
    vid.src = url;
    vid.controls = true;
    vid.playsInline = true;
    vid.preload = 'metadata';
    vid.onclick = e => e.stopPropagation();
    ref.bub.append(vid);
  }
}

function markReadOrQueue(id?: string) {
  if (!id) return;
  if (document.visibilityState === 'visible') {
    peer.send({ type: 'read', id });
  } else if (!unreadQueue.includes(id)) {
    unreadQueue.push(id);
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !unreadQueue.length) return;
  for (const id of unreadQueue.splice(0)) peer.send({ type: 'read', id });
});

/* ---------- Indicateur « en train d’écrire » (debounce 1,5 s) ---------- */
let isTyping = false;
let typingSendTimer = 0;
let typingHideTimer = 0;

function stopTyping() {
  clearTimeout(typingSendTimer);
  if (!isTyping) return;
  isTyping = false;
  peer.send({ type: 'typing', active: false });
}

textInput.addEventListener('input', () => {
  if (curStatus !== 'connected-p2p') return;
  if (!textInput.value.trim()) { stopTyping(); return; }
  if (!isTyping) {
    isTyping = true;
    peer.send({ type: 'typing', active: true });
  }
  clearTimeout(typingSendTimer);
  typingSendTimer = window.setTimeout(stopTyping, 1500);
});

/* ---------- Encodage Base64 & transfert fichiers 16 Ko sur RTCDataChannel ---------- */
function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 4096) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 4096));
  }
  return btoa(bin);
}

function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function sendMediaFile(file: File) {
  fileErr.textContent = '';
  if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
    fileErr.textContent = 'Format non pris en charge : choisissez une image ou une vidéo.';
    return;
  }
  if (file.size === 0 || file.size > MAX_FILE_SIZE) {
    fileErr.textContent = 'Fichier trop lourd : limite de 10 Mo en transfert direct P2P.';
    return;
  }
  if (curStatus !== 'connected-p2p') return;

  const sender = byId<HTMLInputElement>('pseudo').value.trim() || 'Moi';
  const id = uid();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const total = Math.max(1, Math.ceil(bytes.byteLength / CHUNK_SIZE));

  const ref = createBubble(id, sender, true, file.name);
  attachMedia(ref, file, file.type, file.name);
  attachProgress(ref, 'Envoi 0 %');
  if (ref.stEl) ref.stEl.textContent = 'Envoi…';

  const started = await peer.sendSafe({
    type: 'file-start', id, sender, name: file.name, mime: file.type, size: bytes.byteLength, total,
  });
  if (!started) {
    if (ref.progLbl) ref.progLbl.textContent = 'Envoi interrompu';
    return;
  }

  for (let i = 0; i < total; i++) {
    const slice = bytes.subarray(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
    const ok = await peer.sendSafe({ type: 'file-chunk', id, i, data: toBase64(slice) });
    if (!ok) {
      if (ref.progLbl) ref.progLbl.textContent = 'Envoi interrompu';
      return;
    }
    const pct = Math.round(((i + 1) / total) * 100);
    if (ref.progBar) ref.progBar.style.width = `${pct}%`;
    if (ref.progLbl) ref.progLbl.textContent = `Envoi ${pct} %`;
    if (i % 16 === 15) await new Promise(r => setTimeout(r, 0));
  }

  await peer.sendSafe({ type: 'file-end', id });
  ref.progWrap?.remove();
  if (ref.stEl && !ref.stEl.classList.contains('lu')) ref.stEl.textContent = 'Envoyé';
  messagesExchanged();
}

mediaBtn.onclick = () => mediaInput.click();
mediaInput.onchange = () => {
  const file = mediaInput.files?.[0];
  mediaInput.value = '';
  if (file) void sendMediaFile(file);
};

/* ---------- Radar d'ondes vivant ---------- */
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

/* ---------- Liaison WebRTC AXOPEN ---------- */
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
  } else {
    stopTyping();
    typingEl.hidden = true;
    radarLbl.textContent = (status === 'signaling' || status === 'connecting')
      ? 'Recherche du 2e écran…'
      : 'Cadre d’ondes directes';
  }
  if (!raf && !reduced) raf = requestAnimationFrame(drawWaves);
  disconnect.disabled = status === 'idle' || status === 'error';
  if (!connected) {
    pendingPing = undefined;
    latency.textContent = '';
  }
}, message => {
  if (message.type === 'typing') {
    clearTimeout(typingHideTimer);
    typingEl.hidden = !message.active;
    if (message.active) typingHideTimer = window.setTimeout(() => { typingEl.hidden = true; }, 5000);
    return;
  }
  if (message.type === 'read') {
    const ref = bubbles.get(message.id);
    if (ref?.stEl) { ref.stEl.textContent = 'Lu ✓'; ref.stEl.classList.add('lu'); }
    return;
  }
  if (message.type === 'react') {
    applyReaction(message.id, message.emoji, false);
    return;
  }
  if (message.type === 'file-start') {
    if (incoming.has(message.id) || incoming.size >= 8) return;
    const ref = createBubble(message.id, message.sender, false, message.name);
    attachProgress(ref, 'Réception 0 %');
    incoming.set(message.id, {
      sender: message.sender,
      name: message.name,
      mime: message.mime,
      total: message.total,
      received: 0,
      parts: new Array(message.total),
      ref,
    });
    return;
  }
  if (message.type === 'file-chunk') {
    const f = incoming.get(message.id);
    if (!f || message.i >= f.total || f.parts[message.i]) return;
    try {
      f.parts[message.i] = fromBase64(message.data);
    } catch { return; }
    f.received++;
    const pct = Math.round((f.received / f.total) * 100);
    if (f.ref.progBar) f.ref.progBar.style.width = `${pct}%`;
    if (f.ref.progLbl) f.ref.progLbl.textContent = `Réception ${pct} %`;
    return;
  }
  if (message.type === 'file-end') {
    const f = incoming.get(message.id);
    if (!f) return;
    incoming.delete(message.id);
    f.ref.progWrap?.remove();
    if (f.received === f.total && f.parts.every(Boolean)) {
      const blob = new Blob(f.parts as Uint8Array<ArrayBuffer>[], { type: f.mime });
      attachMedia(f.ref, blob, f.mime, f.name);
      messagesExchanged();
      markReadOrQueue(message.id);
    }
    return;
  }

  messagesExchanged();
  if (message.type === 'fragment') {
    typingEl.hidden = true;
    const id = message.id || uid();
    createBubble(id, message.sender, false, message.payload);
    markReadOrQueue(message.id);
  }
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
  stopTyping();
  typingEl.hidden = true;
  fileErr.textContent = '';
  count.textContent = '0';
  exchanged = 0;
  bubbles.clear();
  incoming.clear();
  unreadQueue.length = 0;
  for (const url of objectUrls.splice(0)) URL.revokeObjectURL(url);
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
  const payload = textInput.value.trim();
  const sender = byId<HTMLInputElement>('pseudo').value.trim() || 'Moi';
  const id = uid();
  if (payload && send({ type: 'fragment', id, sender, payload, sentAt: Date.now() })) {
    stopTyping();
    createBubble(id, sender, true, payload);
    textInput.value = '';
  }
};

byId('share-story').onclick = () => {
  const story = readStory();
  const sender = byId<HTMLInputElement>('pseudo').value.trim() || 'Moi';
  const payload = story
    ? `Mon bilan Mémoire 2046 (${story.profile}) : ${story.epilogue}`
    : 'Message envoyé en direct sans serveur depuis Mémoire 2046.';
  const id = uid();
  if (send({ type: 'fragment', id, sender, payload, sentAt: Date.now() })) {
    createBubble(id, sender, true, payload);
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
