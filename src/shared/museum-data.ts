import type { MuseumExhibit } from './types';

export const MUSEUM_EXHIBITS: MuseumExhibit[] = [
  {
    id: 'accord-paris',
    year: 2015,
    era: 'reel',
    room: 'energie',
    title: 'L’Accord de Paris',
    summary: 'Adopté à la COP21, l’accord fixe un cap commun pour contenir le réchauffement et prévoit des engagements climatiques nationaux.',
    impact: 'Il donne aux pays un cadre commun pour revoir régulièrement leurs engagements, dont ceux liés à l’énergie.',
    source: 'https://unfccc.int/process-and-meetings/the-paris-agreement',
  },
  {
    id: 'vaccin-paludisme',
    year: 2021,
    era: 'reel',
    room: 'sante',
    title: 'Un premier vaccin recommandé contre le paludisme',
    summary: 'L’OMS recommande le vaccin RTS,S pour les enfants dans les zones où la transmission du parasite est modérée à élevée.',
    impact: 'La vaccination apporte un outil de prévention supplémentaire dans les régions les plus touchées.',
    source: 'https://www.who.int/news/item/06-10-2021-who-recommends-groundbreaking-malaria-vaccine-for-children-at-risk',
  },
  {
    id: 'corail-pulse',
    year: 2036,
    era: 'futur',
    room: 'oceans',
    title: 'Corail-Pulse 2036',
    summary: 'Une bouée autonome observe l’eau à proximité de récifs en restauration et signale les variations qui méritent une visite sur place.',
    impact: 'Dans ce scénario, les équipes de terrain consacrent plus de temps aux zones qui montrent des signes de stress.',
  },
  {
    id: 'archives-voisines',
    year: 2042,
    era: 'futur',
    room: 'societe',
    title: 'Les archives voisines',
    summary: 'Habitantes et habitants échangent des fragments de mémoire locale directement d’un appareil à l’autre.',
    impact: 'Dans ce scénario, chaque copie contribue à préserver des témoignages utiles aux générations suivantes.',
  },
];
