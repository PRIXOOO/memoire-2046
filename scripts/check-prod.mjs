import * as zlib from 'node:zlib';
import { WebSocket } from 'ws';

const pages = ['/', '/salle-artefact.html', '/transmission.html', '/essentiel.html'];
const encodings = new Set(['zstd', 'gzip']);
const acceptEncoding = typeof zlib.createZstdDecompress === 'function' ? 'zstd, gzip' : 'gzip';
const pageTimeout = 10_000;
const openTimeout = 4_000;
const closeTimeout = 1_000;

async function checkPage(target, path) {
  const row = { Chemin: path, HTTP: '—', Compression: '—', 'HTML 2046': '—' };
  const errors = [];

  try {
    const response = await fetch(new URL(path, target), {
      headers: { 'accept-encoding': acceptEncoding },
      redirect: 'manual',
      signal: AbortSignal.timeout(pageTimeout),
    });
    const encoding = response.headers.get('content-encoding')?.trim().toLowerCase();
    row.HTTP = response.status;
    row.Compression = encoding || 'absente';
    if (response.status !== 200) errors.push(`HTTP ${response.status}`);
    if (!encodings.has(encoding)) errors.push(`compression ${encoding || 'absente'}`);

    const html = await response.text();
    const hasMarker = html.includes('2046');
    row['HTML 2046'] = hasMarker ? 'oui' : 'non';
    if (!hasMarker) errors.push('2046 absent');
  } catch (error) {
    errors.push(error.cause?.message ?? error.message);
  }

  return {
    ...row,
    WebSocket: '—',
    Résultat: errors.length ? 'ÉCHEC' : 'OK',
    Diagnostic: errors.join(', ') || '—',
  };
}

function checkSignal(url) {
  return new Promise((resolve) => {
    const socket = new WebSocket(url);
    let status = '—';
    let joinSent = false;
    let closeTimer;

    function finish(error) {
      clearTimeout(openTimer);
      clearTimeout(closeTimer);
      resolve({
        Chemin: url.pathname,
        HTTP: status,
        Compression: '—',
        'HTML 2046': '—',
        WebSocket: error ? 'échec' : 'ouverte, join envoyé',
        Résultat: error ? 'ÉCHEC' : 'OK',
        Diagnostic: error || '—',
      });
    }

    const openTimer = setTimeout(() => {
      finish(`Délai d’ouverture dépassé (${openTimeout / 1_000} s)`);
      socket.terminate();
    }, openTimeout);

    socket.once('unexpected-response', (_request, response) => {
      status = response.statusCode;
      finish(`HTTP ${status} ${response.statusMessage ?? ''}`.trim());
      socket.terminate();
    });
    socket.on('error', (error) => finish(error.message));
    socket.once('close', (code) => {
      finish(joinSent ? undefined : `Fermeture WebSocket ${code} avant l’envoi de join`);
    });
    socket.once('open', () => {
      clearTimeout(openTimer);
      status = 101;
      closeTimer = setTimeout(() => {
        finish(joinSent ? undefined : 'Délai dépassé lors de l’envoi de join');
        socket.terminate();
      }, closeTimeout);

      socket.send(JSON.stringify({ type: 'join', room: 'healthcheck' }), (error) => {
        if (error) {
          finish(error.message);
          socket.terminate();
          return;
        }
        joinSent = true;
        socket.close(1000);
      });
    });
  });
}

const argument = process.argv[2] || 'https://nightfishsoup.tech';
let target;
try {
  target = new URL(argument);
  if (target.protocol !== 'https:' || target.username || target.password) {
    throw new Error('Une URL HTTPS sans identifiants est requise.');
  }
} catch (error) {
  console.error(`Cible invalide. ${error.message}`);
  process.exit(1);
}

const signalUrl = new URL('/signal', target);
signalUrl.protocol = 'wss:';

const results = await Promise.all([...pages.map((path) => checkPage(target, path)), checkSignal(signalUrl)]);
console.log(`Vérification de ${target.origin}`);
console.table(results);

const signal = results.at(-1);
if (signal.Résultat !== 'OK') {
  console.error(`${signalUrl.href} · ${signal.Diagnostic}`);
  console.error('Sur le VPS, Caddy (caddy-proxy-caddy-1) doit proxifier /signal* vers 172.17.0.1:3001.');
  console.error('Depuis la racine du dépôt sur le VPS, vérifier « pm2 status signal ».');
  console.error('Si le service est absent, lancer « pm2 start server/signal.mjs --name signal ».');
}

process.exitCode = results.every((result) => result.Résultat === 'OK') ? 0 : 1;
