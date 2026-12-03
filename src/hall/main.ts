import * as MuseumData from '../shared/museum-data';
import { initEroomMeter } from '../shared/eroom-meter';

type GenericItem = Record<string, unknown> & {
  id?: unknown;
  year?: unknown;
  date?: unknown;
  title?: unknown;
  name?: unknown;
  summary?: unknown;
  description?: unknown;
  impact?: unknown;
};

function extractItems(): GenericItem[] {
  const mod = MuseumData as Record<string, unknown>;
  for (const key of ['TIMELINE', 'MUSEUM_ITEMS', 'ARTIFACTS', 'EVENTS', 'ITEMS', 'default']) {
    if (Array.isArray(mod[key])) return mod[key] as GenericItem[];
  }
  const firstArray = Object.values(mod).find(Array.isArray);
  return (
    (firstArray as GenericItem[]) ?? [
      { year: 2006, title: 'Web 2.0 & Cloud', summary: 'Centralisation massive et premiers smartphones.' },
      { year: 2026, title: 'Bascule EROOM', summary: 'Contrainte énergétique : chaque octet redevient précieux.' },
      { year: 2046, title: 'Archipel Low-Tech', summary: 'Réseaux locaux résilients et mémoire pérenne.' },
    ]
  );
}

function renderCards(items: GenericItem[], era: string): void {
  const grid = document.getElementById('timeline-grid');
  if (!grid) return;

  const filtered = items.filter((it) => {
    const y = Number(it.year ?? it.date ?? 2026);
    if (era === '2006') return y < 2026;
    if (era === '2026') return y === 2026;
    if (era === '2046') return y > 2026;
    return true;
  });

  grid.innerHTML = filtered
    .map((it, idx) => {
      const year = String(it.year ?? it.date ?? '2026');
      const title = String(it.title ?? it.name ?? `Archive #${idx + 1}`);
      const desc = String(it.summary ?? it.description ?? it.impact ?? '');
      const href = it.id
        ? `./salle-artefact.html?id=${encodeURIComponent(String(it.id))}`
        : './salle-artefact.html';
      return `<article class="card" tabindex="0">
        <span class="tag">${year}</span>
        <h3><a href="${href}">${title}</a></h3>
        <p class="mt">${desc}</p>
      </article>`;
    })
    .join('');
}

function bindKeyboardAndFilters(items: GenericItem[]): void {
  const filterBar = document.getElementById('era-filters');
  filterBar?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-era]');
    if (!btn) return;
    filterBar.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    renderCards(items, btn.dataset.era ?? 'all');
  });

  const grid = document.getElementById('timeline-grid');
  grid?.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const cards = Array.from(grid.querySelectorAll<HTMLElement>('.card'));
    const idx = cards.indexOf(document.activeElement as HTMLElement);
    if (idx === -1) return;
    e.preventDefault();
    const next = e.key === 'ArrowRight' ? (idx + 1) % cards.length : (idx - 1 + cards.length) % cards.length;
    cards[next]?.focus();
  });
}

function init(): void {
  initEroomMeter('body');
  const items = extractItems();
  renderCards(items, 'all');
  bindKeyboardAndFilters(items);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}