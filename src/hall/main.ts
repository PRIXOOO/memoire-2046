import { initEroomMeter } from '../shared/eroom-meter';
import { MUSEUM_EXHIBITS } from '../shared/museum-data';
import type { MuseumExhibit } from '../shared/types';

const filters = document.querySelector<HTMLFieldSetElement>('#filtres');
const gallery = document.getElementById('objets');
const results = document.getElementById('resultats');
const rooms: Record<MuseumExhibit['room'], string> = {
  oceans: 'Océans',
  sante: 'Santé',
  energie: 'Énergie',
  societe: 'Société',
};

function createCard(exhibit: MuseumExhibit): HTMLElement {
  const card = document.createElement('article');
  card.className = 'panel';
  card.id = exhibit.id;

  const title = document.createElement('h3');
  title.textContent = exhibit.title;
  const label = document.createElement('p');
  const era = exhibit.era === 'reel' ? 'Archive réelle' : 'Vision fictive';
  label.textContent = `${era} · ${exhibit.year} · ${rooms[exhibit.room]}`;
  const summary = document.createElement('p');
  summary.textContent = exhibit.summary;
  const impact = document.createElement('p');
  impact.textContent = exhibit.impact;
  card.append(title, label, summary, impact);

  if (exhibit.source) {
    const source = document.createElement('a');
    source.href = exhibit.source;
    source.textContent = `Source · ${exhibit.title}`;
    card.append(source);
  }

  return card;
}

if (filters && gallery && results) {
  const render = () => {
    const era = filters.querySelector<HTMLInputElement>('input:checked')?.value ?? 'tout';
    const exhibits = MUSEUM_EXHIBITS.filter((exhibit) => era === 'tout' || exhibit.era === era);
    gallery.replaceChildren(...exhibits.map(createCard));
    results.textContent = exhibits.length === 1 ? '1 objet' : `${exhibits.length} objets`;
  };

  render();
  filters.hidden = false;
  filters.addEventListener('change', render);
}

initEroomMeter('index.html');
