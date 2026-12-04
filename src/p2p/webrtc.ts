import type { P2PMessage } from '../shared/types';
import { acceptManualOffer, applyManualAnswer, createManualOffer } from './manual-sdp';

export type State = 'idle' | 'signaling' | 'connecting' | 'connected-p2p' | 'disconnected' | 'error';
export type PeerMessage =
  | (P2PMessage & { type: 'fragment'; id?: string; ephemeral?: number })
  | { type: 'ping' | 'pong'; id: number }
  | { type: 'pulse'; x: number; y: number }
  | { type: 'draw'; x0: number; y0: number; x1: number; y1: number }
  | { type: 'draw-clear' }
  | { type: 'typing'; active: boolean }
  | { type: 'read'; id: string }
  | { type: 'react'; id: string; emoji: string; active?: boolean }
  | { type: 'file-start'; id: string; sender: string; name: string; mime: string; size: number; total: number; ephemeral?: number; duration?: number }
  | { type: 'file-chunk'; id: string; i: number; data: string }
  | { type: 'file-end'; id: string };

export interface ProofStats {
  wsLabel: string;
  wsClosed: boolean;
  p2pBytes: number;
  p2pPackets: number;
}

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const utf8 = new TextEncoder();
const MAX_CHUNKS = Math.ceil(MAX_FILE_BYTES / 16384) + 1;
const EMOJIS = new Set(['❤️', '👍', '🔥', '✨']);
const unit = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 1;
const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 40;
const isEph = (v: unknown) => v === undefined || (Number.isInteger(v) && (v as number) > 0 && (v as number) <= 60);
const isMediaMime = (m: unknown): m is string =>
  typeof m === 'string' && (m.startsWith('image/') || m.startsWith('video/') || m.startsWith('audio/'));

type Signal =
  | { type: 'join'; room: string }
  | { type: 'ready' | 'full' }
  | { type: 'offer' | 'answer'; sdp: string }
  | { type: 'ice'; candidate: RTCIceCandidateInit };

const iceServers = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];

export class PeerLink {
  private ws: WebSocket | null = null;
  private dc: RTCDataChannel | null = null;
  private pc: RTCPeerConnection | null = null;
  private pendingIceCandidates: RTCIceCandidateInit[] = [];
  private wsLabel = 'Inactive';
  private wsClosed = false;
  private p2pBytes = 0;
  private p2pPackets = 0;

  constructor(
    private readonly onState: (state: State, detail?: string) => void,
    private readonly onMessage: (message: PeerMessage) => void,
    private readonly onProofChange: () => void,
  ) {}

  getProof(): ProofStats {
    return { wsLabel: this.wsLabel, wsClosed: this.wsClosed, p2pBytes: this.p2pBytes, p2pPackets: this.p2pPackets };
  }

  resetProof(): void {
    this.p2pBytes = 0;
    this.p2pPackets = 0;
  }

  closeAll(state: State = 'idle', detail?: string): void {
    const { ws, dc, pc } = this;
    this.ws = this.dc = this.pc = null;
    this.pendingIceCandidates.length = 0;
    this.wsClosed = false;
    this.wsLabel = state === 'signaling' ? 'Ouverture /signal…' : state === 'connecting' ? 'Mode 0-serveur (SDP)' : 'Inactive';
    ws?.close();
    if (dc?.readyState === 'open' && pc) {
      // Laisse SCTP terminer la fermeture du canal avant de couper le transport.
      const timer = setTimeout(() => pc.close(), 1000);
      dc.addEventListener('close', () => {
        clearTimeout(timer);
        pc.close();
      }, { once: true });
      dc.close();
    } else {
      dc?.close();
      pc?.close();
    }
    this.onState(state, detail);
  }

  private createPeer(state: State): RTCPeerConnection {
    this.closeAll(state);
    const pc = new RTCPeerConnection({ iceServers });
    this.pc = pc;
    pc.onconnectionstatechange = () => {
      if (this.pc !== pc) return;
      if (pc.connectionState === 'failed') this.closeAll('error', 'La liaison directe a échoué.');
      if (pc.connectionState === 'disconnected') this.onState('disconnected');
      if (pc.connectionState === 'connected' && !this.ws && this.dc?.readyState === 'open') {
        this.onState('connected-p2p');
      }
    };
    pc.ondatachannel = ({ channel }) => this.bindChannel(pc, channel);
    return pc;
  }

  private bindChannel(pc: RTCPeerConnection, dc: RTCDataChannel): void {
    if (this.pc !== pc || this.dc || dc.label !== 'memoire') {
      dc.close();
      return;
    }
    this.dc = dc;
    dc.bufferedAmountLowThreshold = 32 * 1024;
    dc.onopen = () => {
      if (this.dc !== dc) return;
      const ws = this.ws;
      this.ws = null;
      this.wsClosed = !ws;
      this.wsLabel = ws ? 'Fermeture de /signal…' : 'Aucune (0-serveur)';
      if (ws) {
        ws.addEventListener('close', ({ code }) => {
          if (this.dc !== dc) return;
          this.wsClosed = true;
          this.wsLabel = `FERMÉE (code ${code})`;
          this.onProofChange();
        }, { once: true });
        ws.close(1000, 'P2P direct');
      }
      this.onState('connected-p2p');
    };
    dc.onclose = () => {
      if (this.dc === dc) this.closeAll('disconnected');
    };
    dc.onerror = () => {
      if (this.dc === dc) this.closeAll('error', 'Erreur du canal P2P.');
    };
    dc.onmessage = ({ data }) => {
      if (this.dc !== dc || typeof data !== 'string' || data.length > 32768) return;
      let m: PeerMessage;
      try {
        m = JSON.parse(data);
      } catch {
        return;
      }
      if (!m || typeof m !== 'object') return;
      let valid = false;
      if ((m.type === 'ping' || m.type === 'pong') && Number.isFinite(m.id)) valid = true;
      else if (m.type === 'pulse' && unit(m.x) && unit(m.y)) valid = true;
      else if (m.type === 'draw' && unit(m.x0) && unit(m.y0) && unit(m.x1) && unit(m.y1)) valid = true;
      else if (m.type === 'draw-clear') valid = true;
      else if (m.type === 'typing' && typeof m.active === 'boolean') valid = true;
      else if (m.type === 'read' && isId(m.id)) valid = true;
      else if (m.type === 'react' && isId(m.id) && EMOJIS.has(m.emoji) && (m.active === undefined || typeof m.active === 'boolean')) valid = true;
      else if (m.type === 'fragment' && typeof m.sender === 'string' &&
        typeof m.payload === 'string' && Number.isFinite(m.sentAt) &&
        (m.id === undefined || isId(m.id)) && isEph(m.ephemeral)) valid = true;
      else if (m.type === 'file-start' && isId(m.id) && typeof m.sender === 'string' &&
        typeof m.name === 'string' && m.name.length <= 255 && isMediaMime(m.mime) &&
        Number.isInteger(m.size) && m.size > 0 && m.size <= MAX_FILE_BYTES &&
        Number.isInteger(m.total) && m.total > 0 && m.total <= MAX_CHUNKS &&
        isEph(m.ephemeral) && (m.duration === undefined || (Number.isFinite(m.duration) && m.duration >= 0 && m.duration <= 65))) valid = true;
      else if (m.type === 'file-chunk' && isId(m.id) && Number.isInteger(m.i) &&
        m.i >= 0 && m.i < MAX_CHUNKS && typeof m.data === 'string' && m.data.length <= 24000) valid = true;
      else if (m.type === 'file-end' && isId(m.id)) valid = true;

      if (!valid) return;
      this.p2pBytes += utf8.encode(data).byteLength;
      this.p2pPackets++;
      this.onMessage(m);
    };
  }

  send(message: PeerMessage): boolean {
    if (this.dc?.readyState !== 'open' || this.dc.bufferedAmount > 64 * 1024) return false;
    const raw = JSON.stringify(message);
    this.dc.send(raw);
    this.p2pBytes += utf8.encode(raw).byteLength;
    this.p2pPackets++;
    return true;
  }

  async sendSafe(message: PeerMessage): Promise<boolean> {
    const dc = this.dc;
    if (!dc || dc.readyState !== 'open') return false;
    while (dc.bufferedAmount > 64 * 1024) {
      if (this.dc !== dc || dc.readyState !== 'open') return false;
      await new Promise<void>(resolve => {
        const done = () => { clearTimeout(t); dc.removeEventListener('bufferedamountlow', done); resolve(); };
        const t = setTimeout(done, 50);
        dc.addEventListener('bufferedamountlow', done, { once: true });
      });
    }
    if (this.dc !== dc || dc.readyState !== 'open') return false;
    const raw = JSON.stringify(message);
    dc.send(raw);
    this.p2pBytes += utf8.encode(raw).byteLength;
    this.p2pPackets++;
    return true;
  }

  join(room: string): void {
    const pc = this.createPeer('signaling');
    const url = new URL('/signal', location.href);
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    if (url.protocol === 'ws:' && url.port && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
      url.port = '3001';
    }
    const ws = new WebSocket(url);
    this.ws = ws;
    const send = (message: Signal) => {
      if (this.ws === ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
    };
    ws.onopen = () => {
      this.wsLabel = 'Connectée (/signal)';
      send({ type: 'join', room });
    };
    ws.onerror = ws.onclose = () => {
      if (this.ws === ws) this.closeAll('error', 'Signalisation indisponible. Essayez le mode 0-serveur.');
    };
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) send({ type: 'ice', candidate: candidate.toJSON() });
    };

    // Sérialise le SDP et les candidats reçus pendant la négociation.
    let inbox = Promise.resolve();
    ws.onmessage = ({ data }) => {
      inbox = inbox.then(async () => {
        if (this.ws !== ws) return;
        const signal: Signal = JSON.parse(data);
        switch (signal.type) {
          case 'full':
            this.closeAll('error', 'Ce salon a déjà deux pairs. Choisissez un autre code.');
            return;
          case 'ready':
            if (this.dc || pc.signalingState !== 'stable') return;
            this.onState('connecting');
            this.bindChannel(pc, pc.createDataChannel('memoire'));
            await pc.setLocalDescription(await pc.createOffer());
            send({ type: 'offer', sdp: pc.localDescription!.sdp });
            return;
          case 'offer':
          case 'answer':
            this.onState('connecting');
            await pc.setRemoteDescription(signal);
            if (this.pc !== pc) return;
            for (const candidate of this.pendingIceCandidates.splice(0)) await pc.addIceCandidate(candidate);
            if (signal.type === 'offer') {
              await pc.setLocalDescription(await pc.createAnswer());
              send({ type: 'answer', sdp: pc.localDescription!.sdp });
            }
            return;
          case 'ice':
            if (pc.remoteDescription) await pc.addIceCandidate(signal.candidate);
            else this.pendingIceCandidates.push(signal.candidate);
        }
      }).catch(() => {
        if (this.ws === ws) this.closeAll('error', 'La négociation WebRTC a échoué.');
      });
    };
  }

  async createManualOffer(): Promise<string> {
    const pc = this.createPeer('connecting');
    return createManualOffer(pc, channel => this.bindChannel(pc, channel));
  }

  acceptManualOffer(encodedOffer: string): Promise<string> {
    return acceptManualOffer(encodedOffer, () => this.createPeer('connecting'));
  }

  applyManualAnswer(encodedAnswer: string): Promise<void> {
    return applyManualAnswer(this.ws ? null : this.pc, encodedAnswer);
  }
}
