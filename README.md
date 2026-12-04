Mémoire 2046
Musée numérique des réussites de l’humanité, 2006–2046 — projet de La Nuit de l’Info 2026.
Le musée présente des archives documentées (2006–2026) et des visions fictives (2027–2046) réparties en quatre salles thématiques : océans, santé, énergie et société. Chaque archive réelle est sourcée, chaque vision est clairement identifiée comme fictive.
🌐 Production : https://nightfishsoup.tech 📄 Sujet officiel du musée 2006–2046

Sommaire
Parcours de visite
Défis relevés
Stack technique
Installation locale
Structure du dépôt
Défi EROOM — mesures gzip
Défi AXOPEN — « Débranchez le serveur ! »
Défi Ctrl+Alt+Lab
Déploiement
Accessibilité
Feuille de route

Parcours de visite
Étape
Page
Contenu
1
index.html
Hall : présentation des quatre salles, filtres Tout, Réel 2006–2026 et Vision 2027–2046, sources affichées
2
salle-artefact.html
Artefact Corail-Pulse 2036 : jumeau numérique d’une bouée fictive de suivi des récifs
3
transmission.html
Transmission : échange de fragments en pair-à-pair via WebRTC
4
essentiel.html
L’Essentiel : version ultra-légère, autonome, en une seule requête
Défis relevés
Défi
Où le voir
EROOM — sobriété : poids décroissant à chaque étape
Les 4 pages, jauge dans la navigation, scripts/check-eroom.mjs
Ctrl+Alt+Lab — jumeau numérique
salle-artefact.html, src/artefact/
AXOPEN « Débranchez le serveur ! » — P2P
transmission.html, src/p2p/, server/signal.mjs
Stack technique
TypeScript + Vite 7 : quatre points d’entrée HTML, sans framework.
WebRTC natif (RTCPeerConnection, RTCDataChannel) : aucune bibliothèque tierce.
Node.js + ws : relais de signalisation WebSocket.
uqr : génération de QR codes.
SVG natif pour les graphiques, polices système, CSS partagé inférieur à 2,5 Ko.
Caddy : service statique, compression zstd/gzip et reverse proxy WebSocket.
Installation locale
Prérequis : Node.js 20.19+ ou 22.12+.
git clone https://github.com/PRIXOOO/memoire-2046.git
cd memoire-2046
npm install
npm run dev

Ouvrir http://localhost:5173/. Pour tester le salon P2P, lancer le relais dans un second terminal :
npm run signal   # ws://localhost:3001/signal — variable PORT pour changer de port

Scripts disponibles
Commande
Rôle
npm run dev
Serveur de développement Vite
npm run build
Build de production, puis contrôle des poids EROOM
npm run preview
Prévisualise le build
npm run signal
Lance le relais WebSocket de signalisation
npm run check:prod
Vérifie la production : HTTP 200, compression, marqueur « 2046 », WebSocket
npx tsc --noEmit
Vérification des types
Structure du dépôt
memoire-2046/
├── index.html                # Étape 1 · Hall
├── salle-artefact.html       # Étape 2 · Corail-Pulse 2036
├── transmission.html         # Étape 3 · Transmission P2P
├── essentiel.html            # Étape 4 · L’Essentiel (autonome)
├── src/
│   ├── hall/                 # Logique du hall (filtres, salles)
│   ├── artefact/             # Simulateur, graphique SVG
│   ├── p2p/                  # WebRTC, mode manuel SDP, QR code
│   └── shared/               # Types, données du musée, CSS, jauge EROOM
├── server/signal.mjs         # Relais WebSocket de signalisation
├── scripts/
│   ├── check-eroom.mjs       # Mesure gzip après build
│   └── check-prod.mjs        # Contrôle de la production
├── deploy/Caddyfile          # Modèle de configuration Caddy
├── SPEC-PC2-ARTEFACT.md      # Cahier des charges de l’artefact
├── SPEC-PC3-HALL-EROOM.md    # Cahier des charges du hall et d’EROOM
└── TODO.md                   # Jalons d’équipe

Modèle de données
Les expositions vivent dans src/shared/museum-data.ts :
interface MuseumExhibit {
  id: string;
  year: number;
  era: 'reel' | 'futur';
  room: 'oceans' | 'sante' | 'energie' | 'societe';
  title: string;
  summary: string;
  impact: string;
  source?: string; // obligatoire si era === 'reel'
}

Défi EROOM — mesures gzip
Chaque npm run build exécute scripts/check-eroom.mjs, qui mesure le HTML généré et les ressources locales qu’il référence, en gzip niveau 9.
Étape / Page
Requêtes
Poids brut (Ko)
Poids gzip (Ko)
P1 · index.html
4
18.80
7.60
P2 · salle-artefact.html
4
12.44
5.24
P3 · transmission.html
4
7.56
3.69
P4 · essentiel.html
1
2.94
1.36
La décroissance gzip est strictement respectée : index > artefact > transmission > essentiel.
L’Essentiel est autonome (CSS et JS intégrés, une seule requête) et pèse moins de 3 Ko gzip.
La mesure de Transmission couvre le chargement initial : le module P2P se charge à l’ouverture du salon.
En production, Caddy sert les pages en zstd ou gzip selon Accept-Encoding.
Chaque page enregistre sa mesure dans sessionStorage (eroom:<page>) pour alimenter la jauge et le cumul de session.
Défi AXOPEN — « Débranchez le serveur ! »
La salle Transmission établit une liaison directe entre deux navigateurs. Les serveurs STUN publics de Google servent uniquement à découvrir les adresses des pairs. Dès que dataChannel.onopen se déclenche, le client ferme la WebSocket (ws.close(1000, 'P2P direct')) : fragments et pings circulent ensuite uniquement sur le canal de données.
Test 1 — Mode salon
Ouvrir Transmission dans deux onglets ou sur deux appareils, puis déplier Ouvrir le salon P2P.
Saisir le même code dans les deux onglets (par exemple 2046) et cliquer sur Rejoindre le salon P2P.
Vérifier que les deux voyants affichent Serveur débranché — 100% P2P en vert.
Ouvrir F12 → Réseau et vider le journal.
Envoyer des fragments, puis cliquer sur Ping P2P. Vérifier la réception, le temps aller-retour et 0 nouvelle requête serveur.
Si le Wi-Fi du campus isole les appareils ou impose un NAT strict, tester dans deux onglets du même navigateur ou via un partage de connexion 4G.
Test 2 — Mode secours 0-serveur (copier/coller SDP)
Fonctionne avec le relais arrêté (src/p2p/manual-sdp.ts).
Dans les deux onglets, ouvrir Mode 0-serveur (Copier/Coller SDP) et garder l’onglet Réseau ouvert.
Pair A : 1. Créer offre, puis transmettre le bloc Base64 au pair B.
Pair B : coller l’offre, 2. Accepter offre & générer réponse, puis renvoyer le bloc à A.
Pair A : coller la réponse, 3. Appliquer la réponse. Vérifier le voyant vert des deux côtés et 0 tentative WebSocket.
Protocole du relais
Type
Champs
join
room : code de 1 à 64 caractères (alphanumériques, tirets, underscores)
offer, answer
sdp : chaîne renvoyée par WebRTC
ice
candidate : objet RTCIceCandidate.toJSON() ou null
Les salons sont conservés en mémoire ; la taille maximale d’un message est de 64 Ko.
Défi Ctrl+Alt+Lab
Corail-Pulse 2036 est une bouée fictive de suivi des récifs coralliens. Elle observe la température (°C), le pH et le taux de récupération du récif (%), affiche la dernière mesure avec ses unités, et déclenche une alerte textuelle dès le franchissement d’un seuil. Le bouton Simuler un dépassement déclenche l’alerte immédiatement ; un retour à l’état nominal est prévu. Les graphiques sont en SVG natif. Détails dans SPEC-PC2-ARTEFACT.md.
Déploiement
npm run build   # génère dist/

Copier dist/ vers /var/www/memoire-2046/dist.
Utiliser deploy/Caddyfile ; définir MEMOIRE_DOMAIN dans l’environnement de Caddy (par défaut nightfishsoup.tech).
Démarrer le relais avec npm run signal (port 3001, proxifié sur /signal).
Vérifier avec npm run check:prod.
Accessibilité
Lien d’évitement, titres hiérarchisés, navigation au clavier (Tab, Maj+Tab, flèches des boutons radio), focus visible, contraste WCAG AA, alertes compréhensibles sans couleur, respect de prefers-reduced-motion, polices système.
Feuille de route
Le jalon 1 (socle) est terminé. Restent notamment : finalisation du jumeau numérique, mesure du cumul de session pour le jury, enrichissement des salles et tests croisés du P2P. Voir TODO.md.

Les visions 2027–2046 sont des fictions. Les archives 2006–2026 renvoient chacune à leur source.
