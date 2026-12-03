# Mémoire 2046

Musée numérique des réussites de l’humanité, créé pour La Nuit de l’Info 2026.

## URL de production

À renseigner après le déploiement. Le modèle `deploy/Caddyfile` sert les fichiers de `/var/www/memoire-2046/dist` et transmet les connexions WebSocket `/signal` au service Node sur le port 3001. Définir `MEMOIRE_DOMAIN` dans l’environnement de Caddy et démarrer le service avec `npm run signal`.

## Sujet 2026

Le musée présente des archives documentées de 2006–2026 et des visions fictives de 2027–2046 dans quatre salles thématiques. La visite passe par le hall, l’artefact Corail-Pulse, la salle Transmission et L’Essentiel. [Sujet officiel du musée 2006–2046](https://www.nuitdelinfo.com/materiel_communication/2026/sujets/LaNuitDeLInfo2026-Sujet-1-Musee-2026.pdf)

## Défi EROOM — Mesures gzip finales

Chaque `npm run build` exécute `scripts/check-eroom.mjs`. Le script mesure le HTML généré et les ressources locales qu’il référence, puis compare les tailles en gzip niveau 9.

| Étape / Page | Requêtes | Poids brut (Ko) | Poids gzip (Ko) |
| --- | ---: | ---: | ---: |
| P1 · `index.html` | 4 | 18.80 | 7.60 |
| P2 · `salle-artefact.html` | 4 | 12.44 | 5.24 |
| P3 · `transmission.html` | 4 | 7.56 | 3.69 |
| P4 · `essentiel.html` | 1 | 2.94 | 1.36 |

La décroissance gzip est stricte dans l’ordre `index.html` > `salle-artefact.html` > `transmission.html` > `essentiel.html`. L’Essentiel est autonome avec une seule requête, du CSS et du JavaScript intégrés au document, et un poids inférieur à 3 Ko gzip.

La mesure de Transmission couvre le chargement initial. Le module P2P se charge à l’ouverture du salon. La jauge du navigateur reflète le poids observé selon le cache et la réponse servie. Le tableau de L’Essentiel affiche les relevés de l’onglet lorsqu’ils sont disponibles.

En production, Caddy sert les quatre pages en `zstd` ou en `gzip` selon l’en-tête `Accept-Encoding`. Les deux encodages ont été vérifiés le 4 décembre 2026.

Pour le rendu au jury, il reste à afficher le cumul de session sur le parcours et à valider la baisse d’au moins un tiers par étape ou l’atteinte du seuil choisi. [Règlement EROOM](https://www.nuitdelinfo.com/defis/01a21de4-098c-77c2-af32-483d7b169aa9)

## Ctrl+Alt+Lab

Corail-Pulse 2036 est une bouée fictive de suivi des récifs. La première version permet de basculer entre un relevé nominal et une alerte. La simulation continue du jumeau numérique figure au jalon suivant. [Défi Ctrl+Alt+Lab](https://www.nuitdelinfo.com/defis/01a21de8-b424-7777-ba0f-f255a4769b1a)

## Défi AXOPEN — « Débranchez le serveur ! »

La salle Transmission utilise les API natives `RTCPeerConnection` et `RTCDataChannel` sans bibliothèque WebRTC tierce. Les deux serveurs STUN publics de Google aident à découvrir les adresses des pairs. En mode salon, le relais WebSocket `server/signal.mjs` conserve les salons en mémoire et sert à la négociation initiale. Dès que `dataChannel.onopen` se déclenche, le client appelle `ws.close(1000, 'P2P direct')` si la WebSocket existe, puis efface sa référence. Les fragments et les pings transitent sur le canal de données entre les pairs. [Défi Débranchez le serveur](https://www.nuitdelinfo.com/defis/01a1ef0c-f62a-700e-ba82-d70f0da6c70f)

### Test 1 — Mode salon rapide

1. Ouvrir Transmission dans deux onglets ou sur deux appareils, puis déplier **Ouvrir le salon P2P**. [Salle Transmission](https://nightfishsoup.tech/transmission.html)
2. Saisir le même code dans les deux onglets, par exemple `2046`, et cliquer sur **Rejoindre le salon P2P** de chaque côté.
3. Vérifier que les deux voyants affichent **Serveur débranché — 100% P2P** en vert.
4. Ouvrir les outils de développement (`F12` → **Réseau**) et vider le journal après le passage au vert.
5. Envoyer plusieurs fragments, puis cliquer sur **Ping P2P (latence directe)**. Vérifier la réception des fragments, l’affichage du temps aller-retour et **0 nouvelle requête serveur** pendant les échanges.

Si le Wi-Fi du campus isole les appareils ou impose un NAT strict, refaire le test dans deux onglets du même navigateur ou sur deux appareils reliés au même partage de connexion 4G.

### Test 2 — Mode secours 0-serveur

Le mode manuel (`src/p2p/manual-sdp.ts`) fonctionne avec le relais `server/signal.mjs` arrêté, en utilisant le même canal de données WebRTC.

1. Dans les deux onglets, déplier **Ouvrir le salon P2P**, puis **Mode 0-serveur (Copier/Coller SDP)**. Garder l’onglet **Réseau** ouvert dès le début pour observer l’absence de tentative WebSocket.
2. Le pair A clique sur **1. Créer offre**, attend **Offre prête**, puis copie et transmet le bloc Base64 au pair B. Le module attend la fin de la collecte ICE (`iceGatheringState === 'complete'`) avec un délai de secours de 3 secondes.
3. Le pair B colle l’offre dans **SDP reçu**, clique sur **2. Accepter offre & générer réponse** et renvoie le bloc Base64 au pair A quand la réponse est prête.
4. Le pair A colle la réponse dans **SDP reçu** et clique sur **3. Appliquer la réponse**. Vérifier le voyant vert **Serveur débranché — 100% P2P** des deux côtés et **0 tentative WebSocket**. Envoyer un fragment et lancer un ping pour confirmer la liaison.

Le relais accepte des messages JSON avec les champs suivants.

| Type | Champs |
| --- | --- |
| `join` | `room`, code de 1 à 64 caractères alphanumériques, tirets ou underscores |
| `offer`, `answer` | `sdp`, chaîne renvoyée par WebRTC |
| `ice` | `candidate`, objet issu de `RTCIceCandidate.toJSON()` ou `null` |

## Installation locale

Node.js 20.19+ ou 22.12+.

```sh
npm install
npm run dev
```

Ouvrir http://localhost:5173/. Lancer `npm run signal` dans un second terminal pour le relais local sur `ws://localhost:3001/signal`. La variable `PORT` permet d’utiliser un autre port.

```sh
npx tsc --noEmit
npm run build
npm run preview
```

La répartition des fichiers et des jalons figure dans [TODO.md](TODO.md).
