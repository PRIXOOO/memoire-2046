export type MuseumRoom = 'oceans' | 'sante' | 'energie' | 'societe';
export type MuseumEra = 'reel' | 'futur';

export interface MuseumExhibit {
  id: string;
  year: number;
  era: MuseumEra;
  room: MuseumRoom;
  title: string;
  summary: string; // 2 phrases max
  impact: string;  // 1 phrase
  source?: string; // obligatoire si era === 'reel', absent si 'futur'
}

export const MUSEUM_EXHIBITS: MuseumExhibit[] = [
  // ---------- RÉEL (2006–2026) ----------
  {
    id: 'reel-paris-2015',
    year: 2015,
    era: 'reel',
    room: 'societe',
    title: "L'Accord de Paris sur le climat",
    summary:
      "Le 12 décembre 2015, 195 Parties adoptent à la COP21 un accord climatique universel. Il est entré en vigueur le 4 novembre 2016.",
    impact:
      "Il a fixé un cadre commun où tous les pays s'engagent à réduire leurs émissions.",
    source: 'https://unfccc.int/process-and-meetings/the-paris-agreement',
  },
  {
    id: 'reel-gbf-2022',
    year: 2022,
    era: 'reel',
    room: 'oceans',
    title: 'Le Cadre mondial de la biodiversité de Kunming-Montréal',
    summary:
      "Adopté le 19 décembre 2022 à la COP15, il fixe 23 cibles pour 2030. Parmi elles figure la protection de 30 % des zones terrestres, côtières et marines.",
    impact:
      "Il donne aux États un objectif chiffré commun pour enrayer la perte de biodiversité, y compris en mer.",
    source:
      'https://www.unep.org/fr/publications/report/cadre-mondial-de-la-biodiversite-de-kunming-montreal',
  },
  {
    id: 'reel-r21-2023',
    year: 2023,
    era: 'reel',
    room: 'sante',
    title: 'Un deuxième vaccin contre le paludisme : R21/Matrix-M',
    summary:
      "Le 2 octobre 2023, l'OMS recommande le vaccin R21/Matrix-M pour les enfants. C'est le deuxième vaccin antipaludique recommandé, après RTS,S en 2021.",
    impact:
      "Il ouvre la voie à une vaccination de masse des enfants dans les zones les plus touchées.",
    source:
      'https://www.who.int/news/item/02-10-2023-who-recommends-r21-matrix-m-vaccine-for-malaria-prevention-in-updated-advice-on-immunization',
  },
  {
    id: 'reel-bbnj-2023',
    year: 2023,
    era: 'reel',
    room: 'oceans',
    title: 'Le Traité sur la haute mer (BBNJ)',
    summary:
      "Adopté sous l'égide de l'ONU le 19 juin 2023, ce traité juridiquement contraignant protège la biodiversité marine en haute mer. Il est entré en vigueur le 17 janvier 2026.",
    impact:
      "Il crée un cadre légal pour protéger les eaux situées hors des juridictions nationales.",
    source: 'https://www.un.org/fr/node/239111',
  },
  {
    id: 'reel-renouvelables-2025',
    year: 2025,
    era: 'reel',
    room: 'energie',
    title: 'Les renouvelables dépassent le charbon',
    summary:
      "Selon le think tank Ember, les renouvelables ont dépassé le charbon dans la production mondiale d'électricité en 2025. Le solaire a couvert à lui seul les trois quarts de la hausse de la demande.",
    impact:
      "L'électricité mondiale a connu un basculement historique en faveur des sources renouvelables.",
    source:
      'https://www.theangryoptimist.org/p/renewable-electricity-overtook-coal-as-the-worlds-largest-power-source-in-2025',
  },

  // ---------- FUTUR (2027–2046), prospective ----------
  {
    id: 'futur-oceans-2033',
    year: 2033,
    era: 'futur',
    room: 'oceans',
    title: 'Des sanctuaires marins surveillés en continu',
    summary:
      "Des réseaux de capteurs et de drones sous-marins pourraient surveiller en temps réel les grandes zones protégées de haute mer. Ils pourraient détecter la pêche illégale et alerter les autorités en quelques minutes.",
    impact:
      "La protection des océans pourrait devenir réellement contrôlable, et pas seulement déclarée.",
  },
  {
    id: 'futur-sante-2038',
    year: 2038,
    era: 'futur',
    room: 'sante',
    title: 'Des vaccins ARNm sur mesure en quelques semaines',
    summary:
      "Des plateformes de production décentralisées pourraient permettre de concevoir un vaccin adapté à un nouvel agent pathogène en quelques semaines. Elles seraient installées dans plusieurs régions du monde.",
    impact:
      "Les futures épidémies pourraient être contenues avant de devenir des pandémies.",
  },
  {
    id: 'futur-energie-2041',
    year: 2041,
    era: 'futur',
    room: 'energie',
    title: 'Un réseau électrique mondial majoritairement renouvelable',
    summary:
      "Le solaire, l'éolien et le stockage à grande échelle pourraient fournir la majorité de l'électricité mondiale. Des interconnexions entre continents pourraient lisser les variations de production.",
    impact:
      "L'accès à une électricité propre et abordable pourrait devenir la norme plutôt que l'exception.",
  },
  {
    id: 'futur-societe-2044',
    year: 2044,
    era: 'futur',
    room: 'societe',
    title: 'Une éducation personnalisée accessible à tous',
    summary:
      "Des tuteurs numériques, utilisables hors ligne sur du matériel peu coûteux, pourraient adapter l'enseignement au rythme de chaque élève. Ils seraient disponibles dans les langues locales.",
    impact:
      "L'accès à un enseignement de qualité pourrait cesser de dépendre du lieu de naissance.",
  },
  {
    id: 'futur-sante-2046',
    year: 2046,
    era: 'futur',
    room: 'sante',
    title: 'Un diagnostic précoce à portée de smartphone',
    summary:
      "Des dispositifs portables bon marché pourraient dépister plusieurs maladies fréquentes avant l'apparition des symptômes. Ils s'appuieraient sur des analyses de données respectueuses de la vie privée.",
    impact:
      "Le dépistage précoce pourrait devenir accessible même dans les régions éloignées des hôpitaux.",
  },
];

// Garde-fou : vérifie les contraintes du sujet au chargement (dev uniquement)
if ((import.meta as ImportMeta & { env: { DEV: boolean } }).env.DEV) {
  const reel = MUSEUM_EXHIBITS.filter((e) => e.era === 'reel');
  const futur = MUSEUM_EXHIBITS.filter((e) => e.era === 'futur');
  console.assert(MUSEUM_EXHIBITS.length === 10, 'Il faut exactement 10 fiches');
  console.assert(reel.length === 5 && futur.length === 5, '5 réelles + 5 futures');
  console.assert(
    reel.every((e) => e.year >= 2006 && e.year <= 2026 && !!e.source),
    'Réel : 2006–2026 avec source'
  );
  console.assert(
    futur.every((e) => e.year >= 2027 && e.year <= 2046 && !e.source),
    'Futur : 2027–2046 sans source'
  );
  console.assert(
    new Set(MUSEUM_EXHIBITS.map((e) => e.room)).size === 4,
    'Les 4 salles doivent être représentées'
  );
}