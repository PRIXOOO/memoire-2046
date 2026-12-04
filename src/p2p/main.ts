import { PeerLink, type PeerMessage, type State } from './webrtc';
import { markStep, readStory } from '../shared/eroom-meter';

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const urlRoom = (new URLSearchParams(location.search).get('room') || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
const EMOJIS = ['❤️', '👍', '🔥', '✨'] as const;
const GIFS = [
  'rickroll-roll.gif',
  'rick-roll-deal-with-it.gif',
  'rickroll-rick-roll-gif-rbrpm5f8b7w3vwid.gif',
  'b7fb80122cf46d0e584f3a0768aef282.gif',
  'rick-rolled-rick-astley-dancing-javjb6p0qvmd0xbq.gif',
  'roblox-inspired-rick-roll-vfwdpdq3lh4t8xu2.gif',
] as const;
const CHUNK_SIZE = 16384;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_GIF_SIZE = 20 * 1024 * 1024;
const MAX_AUDIO_SEC = 60;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const fmtBytes = (b: number) => b >= 1048576 ? `${(b / 1048576).toFixed(2)} Mo` : b >= 1024 ? `${(b / 1024).toFixed(1)} Ko` : `${b} o`;
const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Styles messagerie chargés paresseusement (0 octet au chargement initial EROOM de transmission.html).
document.head.insertAdjacentHTML('beforeend', `<style>
#etat-p2p[data-state="signaling"],#etat-p2p[data-state="connecting"]{color:#ffd9bf;border-color:rgba(232,131,74,.45);background:rgba(232,131,74,.1)}
#etat-p2p[data-state="signaling"]::before,#etat-p2p[data-state="connecting"]::before{background:var(--co);opacity:1;animation:pulse 1.5s ease-out infinite}
#etat-p2p[data-state="connected-p2p"]{color:#e3ffeb;border-color:rgba(48,209,88,.65);background:rgba(48,209,88,.16);box-shadow:0 0 36px -8px rgba(48,209,88,.7)}
#etat-p2p[data-state="connected-p2p"]::before{background:var(--ok);opacity:1;box-shadow:0 0 12px var(--ok)}
#etat-p2p[data-state="error"]{color:var(--co);border-color:rgba(232,131,74,.5)}
#etat-p2p[data-state="error"]::before{background:var(--co);opacity:1}
@keyframes pulse{0%{box-shadow:0 0 0 0 rgba(232,131,74,.7)}70%,100%{box-shadow:0 0 0 9px transparent}}
@keyframes breathe{0%,100%{opacity:.55;transform:scale(1)}50%{opacity:1;transform:scale(1.06)}}
@keyframes pop{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.studio[data-state="searching"]{border-color:rgba(232,131,74,.32)}
.studio[data-state="searching"]::before{background:radial-gradient(ellipse at 50% 30%,rgba(232,131,74,.32),transparent 72%);animation:breathe 2.6s ease-in-out infinite}
.studio[data-state="connected"]{border-color:rgba(48,209,88,.48);box-shadow:0 0 54px -22px rgba(48,209,88,.45)}
.studio[data-state="connected"]::before{background:radial-gradient(ellipse at 50% 30%,rgba(48,209,88,.34),transparent 72%)}
#p2p[open]>:not(summary){animation:pop .32s cubic-bezier(.22,1,.36,1)}
.chat-top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding-bottom:14px;border-bottom:1px solid var(--line)}
.chat-id{display:flex;align-items:center;gap:10px;min-width:0}
.room-pill{padding:5px 12px;border-radius:99px;background:rgba(255,255,255,.07);border:1px solid var(--line);font:700 13px var(--mono);letter-spacing:.12em;color:var(--fg)}
.live-dot{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--mt)}
.live-dot i{width:7px;height:7px;border-radius:50%;background:var(--mt);opacity:.5}
.studio[data-state="searching"] .live-dot{color:#ffd9bf}
.studio[data-state="searching"] .live-dot i{background:var(--co);opacity:1;animation:pulse 1.5s infinite}
.studio[data-state="connected"] .live-dot{color:#d7ffe2}
.studio[data-state="connected"] .live-dot i{background:var(--ok);opacity:1;box-shadow:0 0 10px var(--ok)}
.top-tools{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.chip{display:inline-flex;align-items:center;gap:5px;padding:6px 11px;border-radius:99px;border:1px solid var(--line);background:rgba(255,255,255,.04);color:var(--ti);font-size:12px;font-weight:500;text-decoration:none;cursor:pointer;white-space:nowrap;transition:background .18s,border-color .18s,color .18s}
.chip:hover:not(:disabled){background:rgba(255,255,255,.11);border-color:var(--line2);color:var(--fg)}
.chip:disabled{opacity:.38;cursor:default}
.chip.ok{color:var(--ok);border-color:rgba(48,209,88,.45)}
.chip.cut{color:var(--co);border-color:rgba(232,131,74,.35)}
.nick-pop{display:flex;align-items:center;gap:8px;margin-top:10px;padding:8px 12px;border-radius:14px;background:#000;border:1px solid var(--line)}
.nick-pop[hidden]{display:none}
.nick-pop input{flex:1;min-width:0;padding:6px 10px;border-radius:10px;border:1px solid var(--line);background:var(--sf);color:var(--fg);font-size:13px}
.pair-box{display:flex;flex-direction:column;align-items:center;gap:12px;padding:18px 0 20px;border-bottom:1px solid var(--line)}
.pair-box[hidden]{display:none}
.code-lbl{color:var(--mt);font-size:11.5px;letter-spacing:.06em;text-transform:uppercase}
#code-salon{width:min(100%,240px);padding:11px 14px;text-align:center;border:1px solid var(--line2);border-radius:16px;background:#000;color:var(--fg);font:700 1.9rem/1 var(--mono);letter-spacing:.25em;transition:border-color .2s,box-shadow .2s}
#code-salon:focus{outline:none;border-color:var(--ti);box-shadow:0 0 0 4px rgba(223,231,238,.12)}
.proof-box{margin-top:14px;border-radius:16px;border:1px solid var(--line);background:rgba(0,0,0,.55);padding:10px 14px}
.proof-box summary{font-size:12px;font-weight:600;color:var(--ti);cursor:pointer;list-style:none;display:flex;align-items:center;justify-content:space-between}
.proof-box summary::-webkit-details-marker{display:none}
.proof-box summary::after{content:'▾';color:var(--mt);font-size:11px}
.proof-box[open] summary::after{content:'▴'}
.proof-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:10px}
.proof-cell{padding:8px 10px;border-radius:12px;background:var(--sf);border:1px solid var(--line)}
.proof-cell span{display:block;font-size:10.5px;color:var(--mt)}
.proof-cell strong{display:block;margin-top:3px;font:600 12.5px var(--mono);color:var(--fg);font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.proof-cell strong.ok{color:var(--ok)}
.canvas-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:16px 0 8px}
.seg{display:inline-flex;padding:3px;border-radius:99px;background:#000;border:1px solid var(--line)}
.seg button{padding:5px 14px;border:0;border-radius:99px;background:transparent;color:var(--mt);font-size:12px;font-weight:500;cursor:pointer;transition:background .2s,color .2s}
.seg button[aria-pressed="true"]{background:var(--sf2);color:var(--fg)}
.radar{position:relative;height:164px;overflow:hidden;border-radius:20px;border:1px solid var(--line);background:repeating-radial-gradient(circle,transparent 0 38px,rgba(255,255,255,.04) 39px 40px),#000;transition:border-color .4s}
.studio[data-state="connected"] .radar{border-color:rgba(48,209,88,.34)}
.radar.draw-mode{background:radial-gradient(circle at 50% 50%,rgba(255,255,255,.025),#000 72%)}
.radar canvas{position:absolute;inset:0;width:100%;height:100%;cursor:crosshair;touch-action:manipulation}
.radar.draw-mode canvas{touch-action:none}
.radar :is(span,output){position:absolute;top:10px;font-size:11px;color:var(--mt);pointer-events:none}
.radar span{left:14px}
.radar output{right:14px;font-family:var(--mono);font-variant-numeric:tabular-nums;color:var(--ti)}
.chat-feed{margin-top:16px;min-height:260px;max-height:46vh;overflow-y:auto;padding:16px 14px;border-radius:20px;background:#050507;border:1px solid var(--line);display:flex;flex-direction:column;gap:8px;scroll-behavior:smooth}
.empty-feed{margin:auto;max-width:34ch;text-align:center;color:var(--mt);font-size:13.5px;line-height:1.5}
#messages{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}
.msg-item{position:relative;display:flex;flex-direction:column;align-items:flex-start;max-width:74%;gap:2px;animation:pop .24s ease;transition:opacity .45s ease,transform .45s ease}
.msg-item.me{align-self:flex-end;align-items:flex-end}
.msg-item.vanish{opacity:0;transform:scale(.96)}
.bub-wrap{position:relative;display:flex;align-items:center}
.bub{padding:10px 14px;border-radius:18px 18px 18px 6px;background:var(--sf2);border:1px solid var(--line);color:var(--fg);font-size:14px;line-height:1.42;overflow-wrap:anywhere;cursor:pointer}
.msg-item.me .bub{border-radius:18px 18px 6px 18px;background:var(--fg);border-color:transparent;color:#000}
.bub-who{display:block;font-size:11px;opacity:.6;margin-bottom:2px}
.bub-media{display:block;width:min(260px,68vw);max-height:250px;margin-top:6px;border-radius:12px;object-fit:cover;background:#000}
.bub.gif-bub{padding:4px 0;background:transparent;border:0;width:fit-content}
.msg-item.me .bub.gif-bub{background:transparent;color:var(--mt);display:flex;flex-direction:column;align-items:flex-end}
.bub.gif-bub .bub-who{padding:0 4px 2px}
.bub-gif{display:block;width:min(220px,64vw);height:auto;border-radius:14px;background:#000;cursor:zoom-in}
img.bub-media{cursor:zoom-in}
.bub-audio{display:block;width:min(240px,64vw);height:36px;margin-top:6px}
.prog{margin-top:8px;min-width:165px}
.prog-bar{height:4px;border-radius:99px;background:rgba(128,128,138,.28);overflow:hidden;margin-top:4px}
.prog-bar i{display:block;height:100%;width:0%;border-radius:99px;background:var(--ok);transition:width .12s linear}
.prog-lbl{font:500 11px var(--mono);opacity:.78}
.rx-row{position:relative;z-index:2;display:flex;flex-wrap:wrap;gap:4px;margin-top:-10px;padding:0 8px}
.rx-row:empty{display:none}
.bub-meta{display:flex;align-items:center;gap:8px;padding:2px 4px 0}
.bub-meta:empty{display:none}
.rx{display:inline-flex;align-items:center;gap:3px;padding:2px 8px;border-radius:99px;background:#18181e;border:1px solid var(--line2);box-shadow:0 3px 10px rgba(0,0,0,.55);font-size:12px;color:var(--fg);cursor:pointer;transition:background .15s,border-color .15s,transform .12s}
.rx:hover{transform:scale(1.06)}
.rx.mine{border-color:rgba(48,209,88,.55);background:#102918}
.st{font-size:11px;color:var(--mt)}
.st.lu{color:var(--ok);font-weight:600}
.eph-tag{font:600 11px var(--mono);color:var(--co);font-variant-numeric:tabular-nums}
.eph-trace{align-self:center;padding:4px 12px;border-radius:99px;background:rgba(255,255,255,.04);color:var(--mt);font-size:11.5px;transition:opacity 1.8s ease}
.react-slot{position:absolute;top:50%;left:100%;transform:translateY(-50%);padding-left:8px;z-index:6;opacity:0;pointer-events:none;transition:opacity .15s ease}
.msg-item.me .react-slot{left:auto;right:100%;padding-left:0;padding-right:8px}
.bub-wrap:hover .react-slot,.msg-item:focus-within .react-slot,.msg-item.pick-open .react-slot{opacity:1;pointer-events:auto}
.react-bar{display:flex;gap:2px;padding:4px 6px;border-radius:99px;background:rgba(22,22,27,.96);border:1px solid var(--line2);box-shadow:0 8px 24px rgba(0,0,0,.65)}
.react-bar button{padding:4px 6px;border:0;background:transparent;border-radius:99px;font-size:14px;line-height:1;cursor:pointer;transition:transform .12s,background .12s}
.react-bar button:hover{transform:scale(1.22);background:rgba(255,255,255,.1)}
.react-bar button[aria-pressed="true"]{background:rgba(48,209,88,.24)}
@media(max-width:560px){.msg-item{max-width:86%}.react-slot,.msg-item.me .react-slot{top:auto;bottom:6px;left:6px;right:auto;transform:none;padding:0}.msg-item.me .react-slot{left:auto;right:6px}}
.typing{align-self:flex-start;display:inline-flex;align-items:center;gap:8px;padding:8px 13px;border-radius:16px 16px 16px 5px;background:var(--sf2);border:1px solid var(--line);color:var(--mt);font-size:12.5px}
.typing[hidden]{display:none}
.dots{display:inline-flex;gap:3px}
.dots i{width:5px;height:5px;border-radius:50%;background:var(--ti);animation:typingBounce 1.1s infinite ease-in-out}
.dots i:nth-child(2){animation-delay:.16s}
.dots i:nth-child(3){animation-delay:.32s}
@keyframes typingBounce{0%,80%,100%{transform:translateY(0);opacity:.35}40%{transform:translateY(-4px);opacity:1}}
.eph-banner{margin:10px 0 0;padding:6px 12px;border-radius:12px;background:rgba(232,131,74,.12);border:1px solid rgba(232,131,74,.35);color:#ffd8bd;font-size:12px;text-align:center}
.eph-banner[hidden]{display:none}
.composer-wrap{position:relative}
.composer-fs{margin:10px 0 0;padding:0;border:0}
.composer-fs:disabled{opacity:.42}
.ico.gif-btn{width:auto;height:28px;padding:0 9px;border-radius:99px;border:1px solid var(--line2);font:700 10.5px/1 var(--sans);letter-spacing:.04em;color:var(--ti)}
.ico.gif-btn[aria-expanded="true"]{background:var(--fg);border-color:var(--fg);color:#000}
.gif-pop{position:absolute;left:0;bottom:calc(100% + 10px);z-index:30;width:min(100%,340px);padding:12px;border-radius:18px;background:rgba(18,18,22,.92);-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);border:1px solid rgba(255,255,255,.12);box-shadow:0 20px 60px rgba(0,0,0,.78);animation:pop .18s ease}
.gif-pop[hidden]{display:none}
.gif-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;font-size:12px;font-weight:600;color:var(--ti)}
.gif-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.gif-tile{padding:0;border:0;border-radius:12px;overflow:hidden;aspect-ratio:1/1;background:#000;cursor:pointer}
.gif-tile img{display:block;width:100%;height:100%;object-fit:cover;transition:transform .2s ease}
.gif-tile:hover img{transform:scale(1.04)}
@media(max-width:520px){.gif-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
.composer{display:flex;align-items:center;gap:6px;padding:6px 6px 6px 8px;border-radius:999px;background:#000;border:1px solid var(--line2);transition:border-color .2s,box-shadow .2s}
.composer:focus-within{border-color:rgba(223,231,238,.45);box-shadow:0 0 0 3px rgba(223,231,238,.08)}
.composer[hidden]{display:none}
.ico{flex:none;width:34px;height:34px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--mt);display:grid;place-items:center;font-size:15px;cursor:pointer;transition:background .16s,color .16s,transform .14s}
.ico:hover:not(:disabled){background:rgba(255,255,255,.09);color:var(--fg)}
.ico:disabled{cursor:default}
.ico.eph-on{background:rgba(232,131,74,.22);color:var(--co);box-shadow:0 0 14px -2px rgba(232,131,74,.65)}
.ico.send-btn{background:var(--fg);color:#000;font-weight:700;font-size:16px}
.ico.send-btn:hover:not(:disabled){background:#fff;color:#000;transform:scale(1.04)}
.ico.mic-btn{background:rgba(255,255,255,.08);color:var(--fg)}
#texte{flex:1;min-width:0;padding:8px 6px;border:0;background:transparent;color:var(--fg);font-size:14.5px;outline:none}
.rec-bar{display:flex;align-items:center;gap:10px;padding:6px 8px 6px 14px;border-radius:999px;background:rgba(255,69,58,.1);border:1px solid rgba(255,69,58,.42)}
.rec-bar[hidden]{display:none}
.rec-dot{width:9px;height:9px;border-radius:50%;background:var(--er);animation:pulseRed 1s infinite}
@keyframes pulseRed{50%{opacity:.25}}
.rec-time{font:600 13px var(--mono);color:var(--fg);font-variant-numeric:tabular-nums;min-width:38px}
.vu{flex:1;display:flex;align-items:center;justify-content:center;gap:4px;height:24px}
.vu i{width:3px;height:6px;border-radius:99px;background:var(--er);transition:height 80ms ease}
.file-err{margin:6px 0 0;font-size:12px;color:var(--co);min-height:1em;text-align:center}
#manuel{margin-top:16px;padding-top:14px;border-top:1px solid var(--line)}
#manuel summary{color:var(--mt);font-size:12.5px;cursor:pointer}
#manuel summary:hover,#manuel[open] summary{color:var(--fg)}
#manuel[open] summary{margin-bottom:12px}
#manuel label{display:block;color:var(--mt);font-size:12px;margin-top:8px}
#manuel textarea{width:100%;padding:10px 12px;border:1px solid var(--line);border-radius:12px;background:#000;color:var(--fg);font:12px/1.45 var(--mono);resize:vertical;margin:4px 0 10px}
#aide{display:block;margin-top:8px;color:var(--ti);font-size:12.5px}
.qr-modal{position:fixed;inset:0;z-index:80;display:grid;place-items:center;padding:20px;background:rgba(0,0,0,.74);backdrop-filter:blur(16px);animation:pop .2s ease}
.qr-modal[hidden]{display:none}
.qr-card{width:min(100%,330px);padding:26px;border-radius:28px;background:rgba(22,22,27,.94);border:1px solid var(--line2);text-align:center;box-shadow:0 28px 80px rgba(0,0,0,.85)}
.qr-code-txt{margin:4px 0 16px;font:700 1.8rem/1 var(--mono);letter-spacing:.2em;color:var(--fg)}
.qr-box{width:216px;height:216px;margin:0 auto 18px;padding:10px;border-radius:20px;background:#fff;display:grid;place-items:center}
.qr-box svg{width:100%;height:100%;display:block}
@media(max-width:640px){.proof-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style>`);

const savedNick = (() => {
  try { return (localStorage.getItem('m2046_nick') || '').trim().slice(0, 32); } catch { return ''; }
})();
let nickname = savedNick || 'Moi';

byId('p2p').insertAdjacentHTML('beforeend', `
  <div class="chat-top">
    <div class="chat-id">
      <span class="room-pill" id="room-badge">#${urlRoom || '2046'}</span>
      <span class="live-dot" id="mini-status"><i></i><span>En attente</span></span>
    </div>
    <div class="top-tools">
      <button type="button" class="chip" id="btn-qr">QR Code</button>
      <a id="second-tab" class="chip" target="_blank" rel="noopener">2e écran ↗</a>
      <button type="button" class="chip" id="ping" disabled>Ping</button>
      <button type="button" class="chip" id="btn-nick" title="Modifier votre prénom">👤 <span id="nick-val"></span></button>
      <button type="button" class="chip cut" id="deconnecter" hidden>Couper</button>
    </div>
  </div>
  <div class="nick-pop" id="nick-pop" hidden>
    <input id="pseudo" maxlength="32" placeholder="Votre prénom…" aria-label="Votre prénom">
    <button type="button" class="chip ok" id="nick-save">OK</button>
  </div>
  <form id="connexion" class="pair-box">
    <label for="code-salon" class="code-lbl">Code salon partagé (identique sur les 2 écrans)</label>
    <input id="code-salon" value="${urlRoom || '2046'}" maxlength="64" pattern="[a-zA-Z0-9_\\-]+" autocomplete="off" required>
    <div class="actions">
      <button class="btn btn-primary">Se connecter au salon</button>
    </div>
  </form>
  <details id="proof-panel" class="proof-box">
    <summary><span>Preuve directe AXOPEN · 0 Serveur</span></summary>
    <div class="proof-grid">
      <div class="proof-cell"><span>WebSocket signal</span><strong id="p-ws">Inactive</strong></div>
      <div class="proof-cell"><span>Requêtes serveur (P2P)</span><strong id="p-req" class="ok">0</strong></div>
      <div class="proof-cell"><span>Échanges P2P</span><strong id="p-pkts">0</strong></div>
      <div class="proof-cell"><span>Économisé au serveur</span><strong id="p-bytes">0 o</strong></div>
    </div>
  </details>
  <div class="canvas-head">
    <div class="seg" role="group" aria-label="Mode du canvas P2P">
      <button type="button" id="mode-waves" aria-pressed="true">Ondes</button>
      <button type="button" id="mode-draw" aria-pressed="false">Dessin</button>
    </div>
    <button type="button" class="chip" id="draw-clear" hidden>Effacer</button>
  </div>
  <div class="radar" id="radar-box">
    <canvas id="radar" role="img" tabindex="0" aria-label="Surface interactive P2P : ondes ou dessin partagé sans serveur"></canvas>
    <span id="radar-lbl" aria-hidden="true">Cliquez pour envoyer une onde</span>
    <output id="ondes">0 ↑ · 0 ↓</output>
  </div>
  <div class="chat-feed" id="chat-feed">
    <p class="empty-feed" id="empty-feed">Reliez deux écrans avec le même code salon pour discuter, envoyer des médias, des notes vocales ou dessiner en direct — sans serveur.</p>
    <ul id="messages" role="log" aria-live="polite"></ul>
    <div id="typing" class="typing" hidden aria-live="polite">
      <span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>
      <span>L’autre écran écrit…</span>
    </div>
  </div>
  <p id="eph-banner" class="eph-banner" hidden>⏳ Mode éphémère actif : le prochain message disparaîtra 10 s après lecture</p>
  <form id="fragment" class="composer-wrap">
    <div id="gif-pop" class="gif-pop" hidden role="dialog" aria-label="Sélecteur GIF">
      <div class="gif-head">
        <span>GIFs · Sélection 2046</span>
        <button type="button" class="ico" id="gif-close" style="width:26px;height:26px;font-size:12px" aria-label="Fermer le sélecteur GIF">✕</button>
      </div>
      <div id="gif-grid" class="gif-grid"></div>
    </div>
    <fieldset id="actions" class="composer-fs" disabled>
      <div class="composer" id="composer">
        <button type="button" class="ico" id="pick-media" title="Envoyer image ou vidéo (max 10 Mo)" aria-label="Envoyer image ou vidéo">📎</button>
        <input id="media-input" type="file" accept="image/*,video/*" hidden>
        <button type="button" class="ico gif-btn" id="btn-gif" title="Envoyer un GIF en P2P direct" aria-label="Choisir un GIF" aria-expanded="false">GIF</button>
        <button type="button" class="ico" id="btn-eph" title="Mode éphémère 10 s après lecture" aria-label="Mode éphémère 10 secondes" aria-pressed="false">⏳</button>
        <button type="button" class="ico" id="share-story" title="Envoyer mon bilan Mémoire 2046" aria-label="Envoyer mon bilan 2046">✦</button>
        <input id="texte" maxlength="1000" placeholder="Tapez un message…" autocomplete="off" aria-label="Message">
        <button type="button" class="ico mic-btn" id="smart-btn" title="Enregistrer une note vocale P2P" aria-label="Enregistrer une note vocale">🎙️</button>
      </div>
      <div class="rec-bar" id="rec-bar" hidden>
        <span class="rec-dot" aria-hidden="true"></span>
        <span class="rec-time" id="rec-time">0:00</span>
        <div class="vu" id="vu" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
        <button type="button" class="ico" id="rec-cancel" title="Annuler" aria-label="Annuler l’enregistrement">✕</button>
        <button type="button" class="ico send-btn" id="rec-send" title="Envoyer la note vocale" aria-label="Envoyer la note vocale">↑</button>
      </div>
      <p id="file-err" class="file-err" role="alert"></p>
    </fieldset>
  </form>
  <details id="manuel">
    <summary>Mode secours 100 % hors-serveur (si le relais est éteint)</summary>
    <p class="mt" style="font-size:13px;margin:0 0 8px">Copiez-collez ces deux codes entre les deux appareils pour vous relier sans aucun serveur.</p>
    <label for="sdp-distant">Code reçu de l’autre écran</label>
    <textarea id="sdp-distant" rows="2" maxlength="100000"></textarea>
    <div class="actions">
      <button type="button" class="btn" id="offre">1. Créer mon code</button>
      <button type="button" class="btn" id="reponse">2. Répondre au code reçu</button>
      <button type="button" class="btn" id="finaliser">3. Valider la réponse</button>
    </div>
    <label for="sdp-local">Mon code à copier et envoyer</label>
    <textarea id="sdp-local" rows="2" readonly></textarea>
    <button type="button" class="btn" id="copier">Copier le code</button>
    <output id="aide" aria-live="polite"></output>
  </details>
  <div class="qr-modal" id="qr-modal" hidden role="dialog" aria-modal="true" aria-labelledby="qr-title">
    <div class="qr-card">
      <span class="eyebrow" id="qr-title" style="margin-bottom:4px">Scanner pour rejoindre en P2P</span>
      <p class="qr-code-txt" id="qr-code-txt">#2046</p>
      <div class="qr-box" id="qr-box"></div>
      <div class="actions" style="justify-content:center">
        <button type="button" class="btn btn-primary" id="qr-copy">Copier le lien</button>
        <button type="button" class="btn" id="qr-close">Fermer</button>
      </div>
    </div>
  </div>`);

const studio = byId('studio');
const state = byId('etat-p2p');
const miniStatus = byId('mini-status');
const roomBadge = byId('room-badge');
const pairBox = byId<HTMLFormElement>('connexion');
const roomInput = byId<HTMLInputElement>('code-salon');
const secondTab = byId<HTMLAnchorElement>('second-tab');
const pingBtn = byId<HTMLButtonElement>('ping');
const disconnect = byId<HTMLButtonElement>('deconnecter');
const proofPanel = byId<HTMLDetailsElement>('proof-panel');
const pWs = byId('p-ws');
const pPkts = byId('p-pkts');
const pBytes = byId('p-bytes');
const nickVal = byId('nick-val');
const nickPop = byId('nick-pop');
const nickInput = byId<HTMLInputElement>('pseudo');
const chatFeed = byId('chat-feed');
const emptyFeed = byId('empty-feed');
const log = byId('messages');
const typingEl = byId('typing');
const actions = byId<HTMLFieldSetElement>('actions');
const composer = byId('composer');
const textInput = byId<HTMLInputElement>('texte');
const smartBtn = byId<HTMLButtonElement>('smart-btn');
const ephBtn = byId<HTMLButtonElement>('btn-eph');
const ephBanner = byId('eph-banner');
const mediaBtn = byId<HTMLButtonElement>('pick-media');
const mediaInput = byId<HTMLInputElement>('media-input');
const gifBtn = byId<HTMLButtonElement>('btn-gif');
const gifPop = byId('gif-pop');
const gifGrid = byId('gif-grid');
const recBar = byId('rec-bar');
const recTime = byId('rec-time');
const vuBars = Array.from(byId('vu').querySelectorAll('i'));
const fileErr = byId('file-err');
const radarBox = byId('radar-box');
const radar = byId<HTMLCanvasElement>('radar');
const rctx = radar.getContext('2d')!;
const radarLbl = byId('radar-lbl');
const ondesOut = byId('ondes');
const btnModeWaves = byId<HTMLButtonElement>('mode-waves');
const btnModeDraw = byId<HTMLButtonElement>('mode-draw');
const btnDrawClear = byId<HTMLButtonElement>('draw-clear');
const qrModal = byId('qr-modal');
const qrBox = byId('qr-box');
const qrCodeTxt = byId('qr-code-txt');
const qrCopy = byId<HTMLButtonElement>('qr-copy');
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

let pendingPing: number | undefined;
let curStatus: State = 'idle';
let ephemeralMode = false;
let canvasMode: 'waves' | 'draw' = 'waves';

function getRoomCode() {
  return roomInput.value.trim() || '2046';
}
function getRoomUrl() {
  return `${location.origin}${location.pathname}?room=${encodeURIComponent(getRoomCode())}`;
}
function syncRoomUI() {
  const code = getRoomCode();
  roomBadge.textContent = `#${code}`;
  secondTab.href = `./transmission.html?room=${encodeURIComponent(code)}`;
}
roomInput.oninput = syncRoomUI;
syncRoomUI();

/* ---------- Pseudo discret dans l’en-tête (sauvegardé localStorage) ---------- */
nickVal.textContent = nickname;
nickInput.value = nickname === 'Moi' ? '' : nickname;
byId('btn-nick').onclick = () => {
  nickPop.hidden = !nickPop.hidden;
  if (!nickPop.hidden) nickInput.focus();
};
function saveNick() {
  nickname = nickInput.value.trim().slice(0, 32) || 'Moi';
  nickVal.textContent = nickname;
  nickPop.hidden = true;
  try { localStorage.setItem('m2046_nick', nickname); } catch {}
}
byId('nick-save').onclick = saveNick;
nickInput.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); saveNick(); } };

/* ---------- Mise à jour du tableau de preuve « 0 Serveur » ---------- */
function syncProof() {
  const p = peer.getProof();
  pWs.textContent = p.wsLabel;
  pWs.classList.toggle('ok', p.wsClosed);
  pPkts.textContent = String(p.p2pPackets);
  pBytes.textContent = fmtBytes(p.p2pBytes);
}

function scrollFeed() {
  chatFeed.scrollTop = chatFeed.scrollHeight;
}

/* ---------- Bouton intelligent : Micro 🎙️ (vide) ↔ Envoyer ↑ (texte) ---------- */
function syncSmartButton() {
  const hasText = textInput.value.trim().length > 0;
  smartBtn.type = hasText ? 'submit' : 'button';
  smartBtn.textContent = hasText ? '↑' : '🎙️';
  smartBtn.className = hasText ? 'ico send-btn' : 'ico mic-btn';
  smartBtn.title = hasText ? 'Envoyer le message' : 'Enregistrer une note vocale P2P';
  smartBtn.setAttribute('aria-label', hasText ? 'Envoyer le message' : 'Enregistrer une note vocale');
}

/* ---------- Mode Éphémère 10 s ---------- */
function setEphemeral(on: boolean) {
  ephemeralMode = on;
  ephBtn.setAttribute('aria-pressed', String(on));
  ephBtn.classList.toggle('eph-on', on);
  ephBanner.hidden = !on;
}
ephBtn.onclick = () => setEphemeral(!ephemeralMode);

/* ---------- Bulles iMessage, Accusés « Lu ✓ », Réactions, Médias & Éphémères (0 innerHTML) ---------- */
interface BubbleRef {
  id: string;
  li: HTMLLIElement;
  bub: HTMLDivElement;
  stEl: HTMLSpanElement | null;
  rxEl: HTMLDivElement;
  rxBtns: Map<string, HTMLButtonElement>;
  ephEl: HTMLSpanElement | null;
  ephemeral?: number;
  countdownTimer?: number;
  mediaUrl?: string;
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
  ephemeral?: number;
  duration?: number;
  parts: (Uint8Array<ArrayBuffer> | undefined)[];
  ref: BubbleRef;
}

const bubbles = new Map<string, BubbleRef>();
const incoming = new Map<string, IncomingFile>();
const objectUrls = new Set<string>();
const unreadQueue: string[] = [];

function startEphemeralCountdown(ref: BubbleRef) {
  if (!ref.ephemeral || ref.countdownTimer) return;
  let left = ref.ephemeral;
  if (ref.ephEl) ref.ephEl.textContent = `⏳ ${left} s`;
  ref.countdownTimer = window.setInterval(() => {
    left--;
    if (left > 0) {
      if (ref.ephEl) ref.ephEl.textContent = `⏳ ${left} s`;
      return;
    }
    clearInterval(ref.countdownTimer);
    ref.li.classList.add('vanish');
    window.setTimeout(() => {
      if (ref.mediaUrl) {
        URL.revokeObjectURL(ref.mediaUrl);
        objectUrls.delete(ref.mediaUrl);
      }
      ref.li.remove();
      bubbles.delete(ref.id);
      const trace = document.createElement('li');
      trace.className = 'eph-trace';
      trace.textContent = 'Message éphémère effacé';
      log.append(trace);
      scrollFeed();
      setTimeout(() => { trace.style.opacity = '0'; }, 1200);
      setTimeout(() => trace.remove(), 3100);
    }, reduced ? 0 : 450);
  }, 1000);
}

function toggleMyReaction(id: string, emoji: string) {
  const ref = bubbles.get(id);
  if (!ref) return;
  const active = !ref.localRx.has(emoji);
  setReaction(id, emoji, true, active);
  peer.send({ type: 'react', id, emoji, active });
  syncProof();
}

function renderReactions(ref: BubbleRef) {
  ref.rxEl.replaceChildren();
  for (const emoji of EMOJIS) {
    const mine = ref.localRx.has(emoji);
    ref.rxBtns.get(emoji)?.setAttribute('aria-pressed', String(mine));
    const n = (mine ? 1 : 0) + (ref.remoteRx.has(emoji) ? 1 : 0);
    if (!n) continue;
    const badge = document.createElement('button');
    badge.type = 'button';
    badge.className = mine ? 'rx mine' : 'rx';
    badge.textContent = n > 1 ? `${emoji} ${n}` : emoji;
    badge.title = mine ? 'Cliquer pour retirer votre réaction' : 'Cliquer pour réagir aussi';
    badge.onclick = e => { e.stopPropagation(); toggleMyReaction(ref.id, emoji); };
    ref.rxEl.append(badge);
  }
}

function setReaction(id: string, emoji: string, fromMe: boolean, active: boolean) {
  const ref = bubbles.get(id);
  if (!ref) return;
  const set = fromMe ? ref.localRx : ref.remoteRx;
  if (active) set.add(emoji);
  else set.delete(emoji);
  renderReactions(ref);
}

function createBubble(id: string, sender: string, mine: boolean, text?: string, ephemeral?: number): BubbleRef {
  emptyFeed.hidden = true;
  const li = document.createElement('li');
  li.className = mine ? 'msg-item me' : 'msg-item';

  const bar = document.createElement('div');
  bar.className = 'react-bar';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Réagir au message');
  const rxBtns = new Map<string, HTMLButtonElement>();
  for (const emoji of EMOJIS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = emoji;
    btn.setAttribute('aria-pressed', 'false');
    btn.setAttribute('aria-label', `Réagir ${emoji}`);
    btn.onclick = e => {
      e.stopPropagation();
      li.classList.remove('pick-open');
      toggleMyReaction(id, emoji);
    };
    rxBtns.set(emoji, btn);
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

  const slot = document.createElement('div');
  slot.className = 'react-slot';
  slot.append(bar);

  const wrap = document.createElement('div');
  wrap.className = 'bub-wrap';
  wrap.append(bub, slot);

  const rxEl = document.createElement('div');
  rxEl.className = 'rx-row';

  const meta = document.createElement('div');
  meta.className = 'bub-meta';

  let ephEl: HTMLSpanElement | null = null;
  if (ephemeral) {
    ephEl = document.createElement('span');
    ephEl.className = 'eph-tag';
    ephEl.textContent = `⏳ ${ephemeral} s`;
    meta.append(ephEl);
  }

  let stEl: HTMLSpanElement | null = null;
  if (mine) {
    stEl = document.createElement('span');
    stEl.className = 'st';
    stEl.textContent = 'Envoyé';
    meta.append(stEl);
  }

  li.append(wrap, rxEl, meta);
  log.append(li);
  scrollFeed();

  const ref: BubbleRef = { id, li, bub, stEl, rxEl, rxBtns, ephEl, ephemeral, localRx: new Set(), remoteRx: new Set() };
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
  scrollFeed();
}

function attachMedia(ref: BubbleRef, blob: Blob, mime: string, name: string) {
  const url = URL.createObjectURL(blob);
  objectUrls.add(url);
  ref.mediaUrl = url;
  if (mime.startsWith('image/')) {
    const isGif = mime === 'image/gif';
    if (isGif) ref.bub.classList.add('gif-bub');
    const img = document.createElement('img');
    img.className = isGif ? 'bub-gif' : 'bub-media';
    img.src = url;
    img.alt = name;
    img.onclick = e => { e.stopPropagation(); window.open(url, '_blank', 'noopener'); };
    ref.bub.append(img);
  } else if (mime.startsWith('audio/')) {
    const aud = document.createElement('audio');
    aud.className = 'bub-audio';
    aud.src = url;
    aud.controls = true;
    aud.preload = 'metadata';
    aud.onclick = e => e.stopPropagation();
    ref.bub.append(aud);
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
  scrollFeed();
}

function markReadOrQueue(id?: string) {
  if (!id) return;
  if (document.visibilityState === 'visible') {
    peer.send({ type: 'read', id });
    syncProof();
    const ref = bubbles.get(id);
    if (ref?.ephemeral) startEphemeralCountdown(ref);
  } else if (!unreadQueue.includes(id)) {
    unreadQueue.push(id);
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !unreadQueue.length) return;
  for (const id of unreadQueue.splice(0)) {
    peer.send({ type: 'read', id });
    const ref = bubbles.get(id);
    if (ref?.ephemeral) startEphemeralCountdown(ref);
  }
  syncProof();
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
  syncProof();
}

textInput.addEventListener('input', () => {
  syncSmartButton();
  if (curStatus !== 'connected-p2p') return;
  if (!textInput.value.trim()) { stopTyping(); return; }
  if (!isTyping) {
    isTyping = true;
    peer.send({ type: 'typing', active: true });
    syncProof();
  }
  clearTimeout(typingSendTimer);
  typingSendTimer = window.setTimeout(stopTyping, 1500);
});

/* ---------- Encodage Base64 & transfert fichiers/audio 16 Ko sur RTCDataChannel ---------- */
function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 4096) bin += String.fromCharCode(...bytes.subarray(i, i + 4096));
  return btoa(bin);
}

function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function sendBlobP2P(blob: Blob, name: string, mime: string, duration?: number, maxSize = MAX_FILE_SIZE) {
  fileErr.textContent = '';
  if (blob.size === 0 || blob.size > maxSize) {
    fileErr.textContent = `Fichier trop lourd : limite de ${Math.round(maxSize / 1048576)} Mo en transfert direct P2P.`;
    return;
  }
  if (curStatus !== 'connected-p2p') return;

  const id = uid();
  const eph = ephemeralMode ? 10 : undefined;
  if (eph) setEphemeral(false);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const total = Math.max(1, Math.ceil(bytes.byteLength / CHUNK_SIZE));
  const label = mime === 'image/gif'
    ? undefined
    : mime.startsWith('audio/')
      ? `🎙️ Note vocale · ${fmtTime(duration ?? 0)}`
      : name;

  const ref = createBubble(id, nickname, true, label, eph);
  attachMedia(ref, blob, mime, name);
  attachProgress(ref, 'Envoi 0 %');
  if (ref.stEl) ref.stEl.textContent = 'Envoi…';

  const started = await peer.sendSafe({
    type: 'file-start', id, sender: nickname, name, mime, size: bytes.byteLength, total, ephemeral: eph, duration,
  });
  syncProof();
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
    if (i % 16 === 15) { syncProof(); await new Promise(r => setTimeout(r, 0)); }
  }

  if (!await peer.sendSafe({ type: 'file-end', id })) {
    if (ref.progLbl) ref.progLbl.textContent = 'Envoi interrompu';
    syncProof();
    return;
  }
  ref.progWrap?.remove();
  if (ref.stEl && !ref.stEl.classList.contains('lu')) ref.stEl.textContent = 'Envoyé';
  syncProof();
}

mediaBtn.onclick = () => mediaInput.click();
mediaInput.onchange = () => {
  const file = mediaInput.files?.[0];
  mediaInput.value = '';
  if (!file) return;
  if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
    fileErr.textContent = 'Format non pris en charge : choisissez une image ou une vidéo.';
    return;
  }
  void sendBlobP2P(file, file.name, file.type);
};

/* ---------- Sélecteur GIF 100 % paresseux (chargé au 1er clic, envoyé en P2P direct) ---------- */
let gifsLoaded = false;
function closeGifPop() {
  if (gifPop.hidden) return;
  gifPop.hidden = true;
  gifBtn.setAttribute('aria-expanded', 'false');
}

async function sendLocalGif(filename: string) {
  closeGifPop();
  fileErr.textContent = '';
  if (curStatus !== 'connected-p2p') {
    fileErr.textContent = 'Reliez d’abord un 2e écran pour envoyer un GIF en P2P.';
    return;
  }
  try {
    const res = await fetch(`/gifs/${encodeURIComponent(filename)}`);
    if (!res.ok) throw new Error('HTTP');
    const blob = await res.blob();
    await sendBlobP2P(blob, filename, 'image/gif', undefined, MAX_GIF_SIZE);
  } catch {
    fileErr.textContent = 'Impossible de charger ce GIF local.';
  }
}

gifBtn.onclick = e => {
  e.stopPropagation();
  const opening = gifPop.hidden;
  if (!opening) { closeGifPop(); return; }
  if (!gifsLoaded) {
    gifsLoaded = true;
    for (const file of GIFS) {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'gif-tile';
      tile.setAttribute('aria-label', `Envoyer le GIF ${file.replace(/\.gif$/i, '')}`);
      const img = document.createElement('img');
      img.src = `/gifs/${encodeURIComponent(file)}`;
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      tile.append(img);
      tile.onclick = () => void sendLocalGif(file);
      gifGrid.append(tile);
    }
  }
  gifPop.hidden = false;
  gifBtn.setAttribute('aria-expanded', 'true');
};
byId('gif-close').onclick = closeGifPop;
document.addEventListener('click', e => {
  if (!gifPop.hidden && !gifPop.contains(e.target as Node) && e.target !== gifBtn) closeGifPop();
});

/* ---------- Notes vocales P2P (MediaRecorder + Web Audio AnalyserNode) ---------- */
let recorder: MediaRecorder | null = null;
let pendingMic: object | null = null;
let recStream: MediaStream | null = null;
let recChunks: BlobPart[] = [];
let recStart = 0;
let recTimerId = 0;
let recAudioCtx: AudioContext | null = null;
let recVuRaf = 0;
let recSendOnStop = false;

function cleanupRecorder() {
  clearInterval(recTimerId);
  cancelAnimationFrame(recVuRaf);
  recStream?.getTracks().forEach(t => t.stop());
  recStream = null;
  if (recAudioCtx) { void recAudioCtx.close(); recAudioCtx = null; }
  recorder = null;
  recBar.hidden = true;
  composer.hidden = false;
  syncSmartButton();
}

async function startVoiceNote() {
  fileErr.textContent = '';
  if (curStatus !== 'connected-p2p' || recorder || pendingMic) return;
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    fileErr.textContent = 'Enregistrement vocal indisponible sur ce navigateur.';
    return;
  }
  const request = {};
  pendingMic = request;
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    if (pendingMic === request) {
      pendingMic = null;
      fileErr.textContent = 'Accès au micro refusé ou aucun microphone détecté.';
    }
    return;
  }
  if (pendingMic !== request) {
    stream.getTracks().forEach(track => track.stop());
    return;
  }
  pendingMic = null;
  recStream = stream;

  const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported(t)) || '';
  recChunks = [];
  recSendOnStop = false;
  recorder = mime ? new MediaRecorder(recStream, { mimeType: mime }) : new MediaRecorder(recStream);
  recStart = Date.now();
  recTime.textContent = '0:00';
  composer.hidden = true;
  recBar.hidden = false;

  recorder.ondataavailable = e => { if (e.data.size > 0) recChunks.push(e.data); };
  recorder.onstop = () => {
    const dur = Math.max(1, Math.round((Date.now() - recStart) / 1000));
    const finalMime = (recorder?.mimeType || mime || 'audio/webm').split(';')[0];
    const shouldSend = recSendOnStop && recChunks.length > 0;
    const blob = shouldSend ? new Blob(recChunks, { type: finalMime }) : null;
    cleanupRecorder();
    if (blob) void sendBlobP2P(blob, `note-vocale-${dur}s.${finalMime.includes('mp4') ? 'm4a' : 'webm'}`, finalMime, dur);
  };

  // Visualiseur live léger via Web Audio AnalyserNode
  try {
    recAudioCtx = new AudioContext();
    const analyser = recAudioCtx.createAnalyser();
    analyser.fftSize = 32;
    recAudioCtx.createMediaStreamSource(recStream).connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);
    const animateVu = () => {
      if (!recAudioCtx) return;
      analyser.getByteFrequencyData(data);
      vuBars.forEach((b, i) => {
        const v = data[i + 1] ?? 20;
        b.style.height = `${Math.max(5, Math.min(22, Math.round((v / 255) * 24)))}px`;
      });
      recVuRaf = requestAnimationFrame(animateVu);
    };
    recVuRaf = requestAnimationFrame(animateVu);
  } catch { /* fallback barres statiques */ }

  recorder.start(250);
  recTimerId = window.setInterval(() => {
    const sec = Math.floor((Date.now() - recStart) / 1000);
    recTime.textContent = fmtTime(sec);
    if (sec >= MAX_AUDIO_SEC) { recSendOnStop = true; recorder?.stop(); }
  }, 250);
}

smartBtn.onclick = () => {
  if (smartBtn.type === 'button') void startVoiceNote();
};
byId('rec-cancel').onclick = () => { recSendOnStop = false; recorder?.stop(); };
byId('rec-send').onclick = () => { recSendOnStop = true; recorder?.stop(); };

/* ---------- Canvas P2P Dual-Mode : « Ondes » | « Dessin partagé » ---------- */
type Wave = { x: number; y: number; t: number; c: string; dur: number; maxR: number; glow?: boolean };
type Stroke = { x0: number; y0: number; x1: number; y1: number; c: string };
const waves: Wave[] = [];
const strokes: Stroke[] = [];
const pendingDraw: Stroke[] = [];
let sentWaves = 0;
let recvWaves = 0;
let raf = 0;
let lastSonar = 0;
let drawing = false;
let prevPt: [number, number] | null = null;
let drawFlushRaf = 0;

function syncCanvasSize() {
  const w = radar.clientWidth, h = radar.clientHeight, d = Math.min(devicePixelRatio || 1, 2);
  if (w > 0 && (radar.width !== Math.round(w * d) || radar.height !== Math.round(h * d))) {
    radar.width = Math.round(w * d);
    radar.height = Math.round(h * d);
  }
  rctx.setTransform(d, 0, 0, d, 0, 0);
  return { w, h };
}

function drawStrokeOnCtx(s: Stroke, w: number, h: number) {
  rctx.strokeStyle = s.c;
  rctx.lineWidth = 2.6;
  rctx.lineCap = 'round';
  rctx.shadowColor = s.c;
  rctx.shadowBlur = 8;
  rctx.beginPath();
  rctx.moveTo(s.x0 * w, s.y0 * h);
  rctx.lineTo(s.x1 * w, s.y1 * h);
  rctx.stroke();
  rctx.shadowBlur = 0;
}

function redrawStrokes() {
  const { w, h } = syncCanvasSize();
  rctx.clearRect(0, 0, w, h);
  for (const s of strokes) drawStrokeOnCtx(s, w, h);
}

function setCanvasMode(mode: 'waves' | 'draw') {
  canvasMode = mode;
  btnModeWaves.setAttribute('aria-pressed', String(mode === 'waves'));
  btnModeDraw.setAttribute('aria-pressed', String(mode === 'draw'));
  btnDrawClear.hidden = mode !== 'draw';
  radarBox.classList.toggle('draw-mode', mode === 'draw');
  ondesOut.hidden = mode === 'draw';
  if (mode === 'draw') {
    cancelAnimationFrame(raf);
    raf = 0;
    radarLbl.textContent = curStatus === 'connected-p2p'
      ? 'Dessin partagé P2P · vert = vous · cuivre = autre écran'
      : 'Dessin local — reliez un 2e écran pour dessiner ensemble';
    redrawStrokes();
  } else {
    radarLbl.textContent = curStatus === 'connected-p2p'
      ? 'Onde directe P2P · vert = vous · cuivre = autre écran'
      : 'Cliquez pour envoyer une onde';
    if (!raf) raf = requestAnimationFrame(drawWaves);
  }
}

btnModeWaves.onclick = () => setCanvasMode('waves');
btnModeDraw.onclick = () => setCanvasMode('draw');
btnDrawClear.onclick = () => {
  strokes.length = 0;
  redrawStrokes();
  if (peer.send({ type: 'draw-clear' })) syncProof();
};

function pushWave(x: number, y: number, c: string, dur = 1450, maxR = 145, glow = false) {
  if (waves.length > 42) waves.shift();
  waves.push({ x, y, t: performance.now(), c, dur, maxR, glow });
  if (canvasMode === 'waves' && !raf) raf = requestAnimationFrame(drawWaves);
}

function drawWaves(now: number) {
  if (canvasMode !== 'waves') { raf = 0; return; }
  const { w, h } = syncCanvasSize();
  rctx.clearRect(0, 0, w, h);

  const sonarMode = !reduced && (curStatus === 'signaling' || curStatus === 'connecting' || curStatus === 'idle');
  const period = curStatus === 'idle' ? 2400 : 1200;
  if (sonarMode && now - lastSonar >= period) {
    lastSonar = now;
    waves.push({
      x: 0.5, y: 0.5, t: now,
      c: curStatus === 'idle' ? '223,231,238' : '232,131,74',
      dur: curStatus === 'idle' ? 2600 : 1900,
      maxR: Math.max(w, h) * 0.42,
    });
  }

  for (let i = waves.length; i--;) {
    const v = waves[i], k = Math.max(0, (now - v.t) / v.dur);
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

function flushDrawQueue() {
  drawFlushRaf = 0;
  for (const s of pendingDraw.splice(0)) {
    peer.send({ type: 'draw', x0: s.x0, y0: s.y0, x1: s.x1, y1: s.y1 });
  }
  syncProof();
}

function canvasNorm(e: PointerEvent): [number, number] {
  const r = radar.getBoundingClientRect();
  return [
    Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
    Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
  ];
}

radar.onpointerdown = e => {
  const [x, y] = canvasNorm(e);
  if (canvasMode === 'draw') {
    drawing = true;
    prevPt = [x, y];
    radar.setPointerCapture(e.pointerId);
    return;
  }
  if (peer.send({ type: 'pulse', x, y })) {
    sentWaves++;
    ondesOut.textContent = `${sentWaves} ↑ · ${recvWaves} ↓`;
    pushWave(x, y, '48,209,88', 1450, 155, true);
    syncProof();
  } else {
    pushWave(x, y, '223,231,238', 1350, 130, true);
    radarLbl.textContent = 'Onde locale — reliez un 2e écran pour la transmettre';
  }
};

radar.onpointermove = e => {
  if (!drawing || canvasMode !== 'draw' || !prevPt) return;
  const [x, y] = canvasNorm(e);
  if (Math.hypot(x - prevPt[0], y - prevPt[1]) < 0.004) return;
  const s: Stroke = { x0: prevPt[0], y0: prevPt[1], x1: x, y1: y, c: curStatus === 'connected-p2p' ? '#30d158' : '#dfe7ee' };
  prevPt = [x, y];
  if (strokes.length > 2500) strokes.shift();
  strokes.push(s);
  const { w, h } = syncCanvasSize();
  drawStrokeOnCtx(s, w, h);
  if (curStatus === 'connected-p2p') {
    pendingDraw.push(s);
    if (!drawFlushRaf) drawFlushRaf = requestAnimationFrame(flushDrawQueue);
  }
};
radar.onpointerup = radar.onpointercancel = () => { drawing = false; prevPt = null; };
new ResizeObserver(() => { if (canvasMode === 'draw') redrawStrokes(); }).observe(radar);

/* ---------- Modale QR Code locale (import dynamique de uqr au clic) ---------- */
byId('btn-qr').onclick = async () => {
  const url = getRoomUrl();
  qrCodeTxt.textContent = `#${getRoomCode()}`;
  qrBox.replaceChildren();
  qrModal.hidden = false;
  try {
    const { buildQrSvg } = await import('./qr');
    qrBox.replaceChildren(await buildQrSvg(url));
  } catch {
    qrBox.textContent = 'QR indisponible';
  }
};
const closeQr = () => { qrModal.hidden = true; };
byId('qr-close').onclick = closeQr;
qrModal.onclick = e => { if (e.target === qrModal) closeQr(); };
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (!qrModal.hidden) closeQr();
  if (!gifPop.hidden) closeGifPop();
});
qrCopy.onclick = async () => {
  try {
    await navigator.clipboard.writeText(getRoomUrl());
    qrCopy.textContent = 'Lien copié ✓';
    setTimeout(() => { qrCopy.textContent = 'Copier le lien'; }, 1800);
  } catch { /* noop */ }
};

/* ---------- Liaison WebRTC AXOPEN ---------- */
const peer = new PeerLink((status, detail) => {
  const wasConnected = curStatus === 'connected-p2p';
  curStatus = status;
  const connected = status === 'connected-p2p';
  state.textContent = detail ? `${labels[status]} · ${detail}` : labels[status];
  state.dataset.state = status;
  miniStatus.querySelector('span')!.textContent = connected ? '100 % P2P' : status === 'signaling' || status === 'connecting' ? 'Connexion…' : 'En attente';
  studio.dataset.state = connected ? 'connected' : (status === 'signaling' || status === 'connecting') ? 'searching' : status === 'error' ? 'error' : 'idle';
  actions.disabled = !connected;
  pingBtn.disabled = !connected;
  pairBox.hidden = connected;
  disconnect.hidden = status === 'idle' || status === 'error';
  syncProof();

  if (connected) {
    markStep('p2p');
    proofPanel.open = true;
    if (canvasMode === 'waves') {
      radarLbl.textContent = 'Onde directe P2P · vert = vous · cuivre = autre écran';
      if (!wasConnected) pushWave(0.5, 0.5, '48,209,88', 1300, Math.max(radar.clientWidth, 420) * 0.75, true);
    } else {
      radarLbl.textContent = 'Dessin partagé P2P · vert = vous · cuivre = autre écran';
    }
  } else {
    stopTyping();
    pendingMic = null;
    if (recorder) { recSendOnStop = false; recorder.stop(); }
    typingEl.hidden = true;
    pingBtn.textContent = 'Ping';
    pingBtn.classList.remove('ok');
    pendingPing = undefined;
    if (canvasMode === 'waves') {
      radarLbl.textContent = (status === 'signaling' || status === 'connecting')
        ? 'Recherche du 2e écran…'
        : 'Cliquez pour envoyer une onde';
    }
  }
  if (canvasMode === 'waves' && !raf && !reduced) raf = requestAnimationFrame(drawWaves);
}, message => {
  syncProof();

  if (message.type === 'typing') {
    clearTimeout(typingHideTimer);
    typingEl.hidden = !message.active;
    if (message.active) {
      scrollFeed();
      typingHideTimer = window.setTimeout(() => { typingEl.hidden = true; }, 5000);
    }
    return;
  }
  if (message.type === 'read') {
    const ref = bubbles.get(message.id);
    if (ref?.stEl) { ref.stEl.textContent = 'Lu ✓'; ref.stEl.classList.add('lu'); }
    if (ref?.ephemeral) startEphemeralCountdown(ref);
    return;
  }
  if (message.type === 'react') {
    setReaction(message.id, message.emoji, false, message.active ?? true);
    return;
  }
  if (message.type === 'draw') {
    const s: Stroke = { x0: message.x0, y0: message.y0, x1: message.x1, y1: message.y1, c: '#e8834a' };
    if (strokes.length > 2500) strokes.shift();
    strokes.push(s);
    if (canvasMode !== 'draw') setCanvasMode('draw');
    else { const { w, h } = syncCanvasSize(); drawStrokeOnCtx(s, w, h); }
    return;
  }
  if (message.type === 'draw-clear') {
    strokes.length = 0;
    if (canvasMode === 'draw') redrawStrokes();
    return;
  }
  if (message.type === 'file-start') {
    if (incoming.has(message.id) || incoming.size >= 8) return;
    const label = message.mime === 'image/gif'
      ? undefined
      : message.mime.startsWith('audio/')
        ? `🎙️ Note vocale · ${fmtTime(message.duration ?? 0)}`
        : message.name;
    const ref = createBubble(message.id, message.sender, false, label, message.ephemeral);
    if (message.mime === 'image/gif') ref.bub.classList.add('gif-bub');
    attachProgress(ref, 'Réception 0 %');
    incoming.set(message.id, {
      sender: message.sender,
      name: message.name,
      mime: message.mime,
      total: message.total,
      received: 0,
      ephemeral: message.ephemeral,
      duration: message.duration,
      parts: new Array(message.total),
      ref,
    });
    return;
  }
  if (message.type === 'file-chunk') {
    const f = incoming.get(message.id);
    if (!f || message.i >= f.total || f.parts[message.i]) return;
    try { f.parts[message.i] = fromBase64(message.data); } catch { return; }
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
      markReadOrQueue(message.id);
    }
    return;
  }
  if (message.type === 'fragment') {
    typingEl.hidden = true;
    const id = message.id || uid();
    createBubble(id, message.sender, false, message.payload, message.ephemeral);
    markReadOrQueue(message.id);
    return;
  }
  if (message.type === 'pulse') {
    recvWaves++;
    ondesOut.textContent = `${sentWaves} ↑ · ${recvWaves} ↓`;
    pushWave(message.x, message.y, '232,131,74', 1500, 160, true);
    return;
  }
  if (message.type === 'ping') { peer.send({ type: 'pong', id: message.id }); syncProof(); return; }
  if (message.type === 'pong' && message.id === pendingPing) {
    pingBtn.textContent = `⚡ ${Math.round(performance.now() - pendingPing)} ms`;
    pingBtn.classList.add('ok');
    pendingPing = undefined;
  }
}, syncProof);
peer.closeAll();

function resetExchange() {
  stopTyping();
  closeGifPop();
  pendingMic = null;
  if (recorder) { recSendOnStop = false; recorder.stop(); }
  typingEl.hidden = true;
  fileErr.textContent = '';
  for (const ref of bubbles.values()) clearInterval(ref.countdownTimer);
  bubbles.clear();
  incoming.clear();
  unreadQueue.length = 0;
  strokes.length = 0;
  if (canvasMode === 'draw') redrawStrokes();
  for (const url of objectUrls) URL.revokeObjectURL(url);
  objectUrls.clear();
  log.replaceChildren();
  emptyFeed.hidden = false;
  peer.resetProof();
  syncProof();
  local.value = help.textContent = '';
}

pairBox.onsubmit = event => {
  event.preventDefault();
  resetExchange();
  syncRoomUI();
  try { peer.join(getRoomCode()); }
  catch { peer.closeAll('error', 'Impossible d’ouvrir la connexion.'); }
};

disconnect.onclick = () => {
  peer.closeAll();
  resetExchange();
  remote.value = '';
};

byId<HTMLFormElement>('fragment').onsubmit = event => {
  event.preventDefault();
  const payload = textInput.value.trim();
  if (!payload) return;
  const id = uid();
  const ephemeral = ephemeralMode ? 10 : undefined;
  if (peer.send({ type: 'fragment', id, sender: nickname, payload, sentAt: Date.now(), ephemeral })) {
    stopTyping();
    if (ephemeral) setEphemeral(false);
    createBubble(id, nickname, true, payload, ephemeral);
    textInput.value = '';
    syncSmartButton();
    syncProof();
  }
};

byId('share-story').onclick = () => {
  const story = readStory();
  const payload = story
    ? `Mon bilan Mémoire 2046 (${story.profile}) : ${story.epilogue}`
    : 'Message envoyé en direct sans serveur depuis Mémoire 2046.';
  const id = uid();
  const ephemeral = ephemeralMode ? 10 : undefined;
  if (peer.send({ type: 'fragment', id, sender: nickname, payload, sentAt: Date.now(), ephemeral })) {
    if (ephemeral) setEphemeral(false);
    createBubble(id, nickname, true, payload, ephemeral);
    syncProof();
  }
};

pingBtn.onclick = () => {
  const id = performance.now();
  if (peer.send({ type: 'ping', id })) {
    pendingPing = id;
    pingBtn.textContent = 'Ping…';
    syncProof();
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
