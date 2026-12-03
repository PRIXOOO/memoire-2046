type ManualType = 'offer' | 'answer';

export function waitForIceGatheringComplete(pc: RTCPeerConnection, timeoutMs = 3000): Promise<void> {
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
    const timer = setTimeout(finish, timeoutMs);
    pc.addEventListener('icegatheringstatechange', check);
    check();
  });
}

export function encodeSessionDescription({ type, sdp }: RTCSessionDescriptionInit): string {
  const bytes = new TextEncoder().encode(JSON.stringify({ type, sdp }));
  return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
}

export function decodeSessionDescription(raw: string, expectedType?: ManualType): RTCSessionDescriptionInit {
  let description: RTCSessionDescriptionInit | null;
  try {
    const bytes = Uint8Array.from(atob(raw.trim()), char => char.charCodeAt(0));
    description = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    description = null;
  }

  if ((description?.type !== 'offer' && description?.type !== 'answer') ||
      typeof description.sdp !== 'string' || !/^v=0\r?$/m.test(description.sdp)) {
    throw new Error('Code SDP invalide : collez le bloc Base64 généré par l’autre pair.');
  }
  if (expectedType && description.type !== expectedType) {
    throw new Error(expectedType === 'offer'
      ? 'Ce code contient une réponse. Collez d’abord l’offre de l’autre pair.'
      : 'Ce code contient une offre. Collez la réponse générée par l’autre pair.');
  }
  return { type: description.type, sdp: description.sdp };
}

async function localCode(pc: RTCPeerConnection, description: RTCSessionDescriptionInit): Promise<string> {
  await pc.setLocalDescription(description);
  await waitForIceGatheringComplete(pc);
  if (pc.signalingState === 'closed') throw new DOMException('Session fermée.', 'AbortError');
  if (!pc.localDescription) throw new Error('La description SDP locale est indisponible.');
  return encodeSessionDescription(pc.localDescription);
}

export async function createManualOffer(
  pc: RTCPeerConnection,
  bindChannel: (channel: RTCDataChannel) => void,
): Promise<string> {
  bindChannel(pc.createDataChannel('memoire'));
  return localCode(pc, await pc.createOffer());
}

export async function acceptManualOffer(
  encodedOffer: string,
  createPeer: () => RTCPeerConnection,
): Promise<string> {
  const offer = decodeSessionDescription(encodedOffer, 'offer');
  const pc = createPeer();
  await pc.setRemoteDescription(offer);
  return localCode(pc, await pc.createAnswer());
}

export async function applyManualAnswer(pc: RTCPeerConnection | null, encodedAnswer: string): Promise<void> {
  const answer = decodeSessionDescription(encodedAnswer, 'answer');
  if (pc?.signalingState !== 'have-local-offer') throw new Error('Créez d’abord une offre.');
  await pc.setRemoteDescription(answer);
}
