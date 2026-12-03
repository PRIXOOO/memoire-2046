import { WebSocket, WebSocketServer } from 'ws';

const port = Number(process.env.PORT || 3001);
const server = new WebSocketServer({ port, maxPayload: 64 * 1024 });
/** @type {Map<string, Set<WebSocket>>} */
const rooms = new Map();

function readSignal(message) {
  const { type } = message;
  if ((type === 'offer' || type === 'answer') && typeof message.sdp === 'string') {
    return { type, sdp: message.sdp };
  }
  if (type !== 'ice') return;

  const { candidate } = message;
  if (candidate === null) return { type, candidate };
  if (typeof candidate?.candidate !== 'string') return;

  const { sdpMid, sdpMLineIndex, usernameFragment } = candidate;
  return {
    type,
    candidate: {
      candidate: candidate.candidate,
      sdpMid: typeof sdpMid === 'string' ? sdpMid : null,
      sdpMLineIndex: Number.isInteger(sdpMLineIndex) ? sdpMLineIndex : null,
      usernameFragment: typeof usernameFragment === 'string' ? usernameFragment : null,
    },
  };
}

server.on('connection', (socket) => {
  let roomId;
  socket.isAlive = true;
  socket.on('pong', () => { socket.isAlive = true; });

  const leaveRoom = () => {
    const peers = rooms.get(roomId);
    if (!peers) return;
    peers.delete(socket);
    if (peers.size === 0) {
      rooms.delete(roomId);
      return;
    }
    // Prévient le pair restant pour qu'il abandonne la négociation en cours.
    const data = JSON.stringify({ type: 'left' });
    for (const peer of peers) {
      if (peer.readyState === WebSocket.OPEN) peer.send(data);
    }
  };

  const relay = (signal) => {
    const peers = rooms.get(roomId);
    if (!peers) return;
    const data = JSON.stringify(signal);
    for (const peer of peers) {
      if (peer !== socket && peer.readyState === WebSocket.OPEN) peer.send(data);
    }
  };

  socket.on('message', (data, isBinary) => {
    if (isBinary) return;

    let message;
    try {
      message = JSON.parse(data.toString('utf8'));
    } catch {
      return;
    }
    if (!message || typeof message !== 'object') return;

    if (message.type === 'join') {
      const { room } = message;
      if (typeof room !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(room) || room === roomId) return;

      const existing = rooms.get(room);
      if (existing && existing.size >= 2) {
        socket.send(JSON.stringify({ type: 'full' }));
        return;
      }
      leaveRoom();
      roomId = room;
      if (!rooms.has(room)) rooms.set(room, new Set());
      const peers = rooms.get(room);
      const [initiator] = peers;
      peers.add(socket);
      if (initiator?.readyState === WebSocket.OPEN) {
        initiator.send(JSON.stringify({ type: 'ready' }));
      }
      return;
    }

    const signal = readSignal(message);
    if (signal) relay(signal);
  });

  socket.on('close', leaveRoom);
  socket.on('error', () => socket.terminate());
});

// Heartbeat : élimine les connexions semi-ouvertes qui provoqueraient de faux « salon plein ».
const heartbeat = setInterval(() => {
  for (const socket of server.clients) {
    if (!socket.isAlive) {
      socket.terminate();
      continue;
    }
    socket.isAlive = false;
    socket.ping();
  }
}, 30000);
server.on('close', () => clearInterval(heartbeat));

server.on('listening', () => {
  console.log(`Serveur de signalisation WebRTC sur le port ${server.address().port}`);
});