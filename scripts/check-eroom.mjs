import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const dist = new URL('../dist/', import.meta.url);
const origin = 'https://memoire.invalid';
const pages = ['index.html', 'salle-artefact.html', 'transmission.html', 'essentiel.html'];
const MAX_ESSENTIAL_BYTES = Math.round(2.2 * 1024); // Seuil minimal fixé : <= 2.2 Ko gzip
const ko = (bytes) => (bytes / 1024).toFixed(2);

async function measure(page) {
  const html = await readFile(new URL(page, dist));
  const assets = new Set();
  let externalCode = false;

  // Lire les attributs des balises Vite, y compris les liens modulepreload.
  const tags = html.toString('utf8').matchAll(/<!--[\s\S]*?-->|<([a-z][\w:-]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi);
  for (const [, tag, attributeText] of tags) {
    if (!tag) continue;
    const attributes = new Map(
      Array.from(
        attributeText.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g),
        ([, name, double, single, bare]) => [name.toLowerCase(), double ?? single ?? bare ?? ''],
      ),
    );
    const rel = (attributes.get('rel') ?? '').toLowerCase().split(/\s+/);
    const element = tag.toLowerCase();
    externalCode ||= (element === 'script' && attributes.has('src'))
      || (element === 'link' && attributes.has('href')
        && (rel.includes('stylesheet') || rel.includes('modulepreload')
          || (rel.includes('preload') && ['script', 'style'].includes(attributes.get('as')))));

    for (const name of ['src', 'href']) {
      const value = attributes.get(name);
      if (!value) continue;
      const url = new URL(value, origin + '/' + page);
      if (url.origin === origin && url.pathname.startsWith('/assets/')) {
        assets.add(url.pathname + url.search);
      }
    }
  }

  const files = [html, ...await Promise.all(
    [...assets].map((asset) => readFile(new URL('.' + asset, dist))),
  )];
  return {
    page,
    requests: files.length,
    raw: files.reduce((total, file) => total + file.byteLength, 0),
    gzip: files.reduce((total, file) => total + gzipSync(file, { level: 9 }).byteLength, 0),
    externalCode,
  };
}

try {
  const results = await Promise.all(pages.map(measure));
  console.table(results.map((cur, i) => ({
    Page: cur.page,
    Requêtes: cur.requests,
    'Brut (Ko)': ko(cur.raw),
    'Gzip (Ko)': ko(cur.gzip),
    Réduction: i === 0 ? '—' : `-${((1 - cur.gzip / results[i - 1].gzip) * 100).toFixed(2)} %`,
  })));

  for (let i = 1; i < results.length; i++) {
    const current = results[i];
    const previous = results[i - 1];
    const maxAllowed = previous.gzip * (2 / 3);
    const reductionPct = (1 - current.gzip / previous.gzip) * 100;
    if (current.gzip > maxAllowed) {
      throw new Error(
        `${current.page} (${ko(current.gzip)} Ko) ne réduit que de ${reductionPct.toFixed(2)} % vs ${previous.page} (${ko(previous.gzip)} Ko) — minimum exigé : 33,33 % (<= ${ko(maxAllowed)} Ko).`,
      );
    }
  }

  const essential = results.at(-1);
  if (essential.externalCode || essential.requests !== 1 || essential.gzip > MAX_ESSENTIAL_BYTES) {
    throw new Error(
      `essentiel.html (${ko(essential.gzip)} Ko, ${essential.requests} req) doit tenir à <= 2,20 Ko gzip avec 1 seule requête HTTP.`,
    );
  }

  console.log('EROOM validé · réduction >= 1/3 (-33,33 %) à chaque étape · seuil minimal <= 2,2 Ko (1 req).');
} catch (error) {
  console.error('Échec EROOM ·', error.message);
  process.exit(1);
}
