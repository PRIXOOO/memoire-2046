import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const dist = new URL('../dist/', import.meta.url);
const origin = 'https://memoire.invalid';
const pages = ['index.html', 'salle-artefact.html', 'transmission.html', 'essentiel.html'];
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
  console.table(results.map(({ page, requests, raw, gzip }) => ({
    Page: page,
    Requêtes: requests,
    'Brut (Ko)': ko(raw),
    'Gzip (Ko)': ko(gzip),
  })));

  for (let i = 1; i < results.length; i++) {
    const current = results[i];
    const previous = results[i - 1];
    if (current.gzip >= previous.gzip) {
      throw new Error(`${current.page} (${current.gzip} o) doit être plus légère que ${previous.page} (${previous.gzip} o).`);
    }
  }

  const essential = results.at(-1);
  if (essential.externalCode || essential.requests !== 1 || essential.gzip >= 3 * 1024) {
    throw new Error('essentiel.html doit tenir sous 3 Ko gzip, avec le document HTML comme unique requête.');
  }

  console.log('EROOM validé · décroissance gzip stricte sur les quatre étapes.');
} catch (error) {
  console.error('Échec EROOM ·', error.message);
  process.exit(1);
}
