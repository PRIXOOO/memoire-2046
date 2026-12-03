import type { P2PMessage } from '../shared/types';

export type State = 'idle' | 'signaling' | 'connecting' | 'connected-p2p' | 'disconnected' | 'error';
export type PeerMessage =
  | (P2PMessage & { type: 'fragment' })
  | { type: 'ping' | 'pong'; id: number };

type Signal =
  | { type: 'join'; room: string }
  | { type: 'ready' | 'full' }
  | { type: 'offer' | 'answer'; sdp: string }
  | { type: 'ice'; candidate: RTCIceCandidateInit };

const iceServers = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];

function decodeSdp(encoded: string, type: 'offer' | 'answer'): RTCSessionDescriptionInit {
  try {
    const bytes = Uint8Array.from(atob(encoded.trim()), char => char.charCodeAt(0));
    const description = JSON.parse(new TextDecoder().decode(bytes));
    if (description.type === type && typeof description.sdp === 'string') return description;
  } catch {
    // Une saisie incorrecte peut être corrigée sans fermer la session.
  }
  throw new Error(type === 'offer' ? 'Offre SDP invalide.' : 'Réponse SDP invalide.');
}

function waitForIce(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise(resolve => {
    const finish = () => {
      clearTimeout(timer);
      pc.removeEventListener('icegatheringstatechange', check);
      resolve();
    };
    const check = () => {
      if (pc.iceGatheringState === 'complete') finish();
    };
    const timer = setTimeout(finish, 2500);
    pc.addEventListener('icegatheringstatechange', check);
  });
}

export class PeerLink {
  private ws: WebSocket | null = null;
  private dc: RTCDataChannel | null = null;
  private pc: RTCPeerConnection | null = null;
  private pendingIceCandidates: RTCIceCandidateInit[] = [];

  constructor(
    private readonly onState: (state: State, detail?: string) => void,
    private readonly onMessage: (message: PeerMessage) => void,
  ) {}

  closeAll(state: State = 'idle', detail?: string): void {
    const { ws, dc, pc } = this;
    this.ws = this.dc = this.pc = null;
    this.pendingIceCandidates.length = 0;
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
    dc.onopen = () => {
      if (this.dc !== dc) return;
      this.ws?.close(1000, 'P2P direct');
      this.ws = null;
      this.onState('connected-p2p');
    };
    dc.onclose = () => {
      if (this.dc === dc) this.closeAll('disconnected');
    };
    dc.onerror = () => {
      if (this.dc === dc) this.closeAll('error', 'Erreur du canal P2P.');
    };
    dc.onmessage = ({ data }) => {
      if (this.dc !== dc || typeof data !== 'string' || data.length > 8192) return;
      let message: PeerMessage;
      try {
        message = JSON.parse(data);
      } catch {
        return;
      }
      if (!message) return;
      if ((message.type === 'ping' || message.type === 'pong') && Number.isFinite(message.id)) {
        this.onMessage(message);
      } else if (message.type === 'fragment' && typeof message.sender === 'string' &&
        typeof message.payload === 'string' && Number.isFinite(message.sentAt)) {
        this.onMessage(message);
      }
    };
  }

  send(message: PeerMessage): boolean {
    if (this.dc?.readyState !== 'open' || this.dc.bufferedAmount > 64 * 1024) return false;
    this.dc.send(JSON.stringify(message));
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
    ws.onopen = () => send({ type: 'join', room });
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

  private async manualSdp(pc: RTCPeerConnection, description: RTCSessionDescriptionInit): Promise<string> {
    await pc.setLocalDescription(description);
    await waitForIce(pc);
    if (this.pc !== pc) throw new DOMException('Session fermée', 'AbortError');
    const bytes = new TextEncoder().encode(JSON.stringify(pc.localDescription));
    return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
  }

  async createManualOffer(): Promise<string> {
    const pc = this.createPeer('connecting');
    this.bindChannel(pc, pc.createDataChannel('memoire'));
    return this.manualSdp(pc, await pc.createOffer());
  }

  async acceptManualOffer(encodedOffer: string): Promise<string> {
    const offer = decodeSdp(encodedOffer, 'offer');
    const pc = this.createPeer('connecting');
    await pc.setRemoteDescription(offer);
    return this.manualSdp(pc, await pc.createAnswer());
  }

  async finalizeManualAnswer(encodedAnswer: string): Promise<void> {
    if (this.ws || this.pc?.signalingState !== 'have-local-offer') throw new Error('Créez d’abord une offre.');
    await this.pc.setRemoteDescription(decodeSdp(encodedAnswer, 'answer'));
  }
}
