# Mémoire 2046

Musée numérique des réussites de l’humanité, créé pour La Nuit de l’Info 2026.

## URL de production

À renseigner après le déploiement. Le modèle `deploy/Caddyfile` sert les fichiers de `/var/www/memoire-2046/dist` et transmet les connexions WebSocket `/signal` au service Node sur le port 3001. Définir `MEMOIRE_DOMAIN` dans l’environnement de Caddy et démarrer le service avec `npm run signal`.

## Sujet 2026

Le musée présente des archives documentées de 2006–2026 et des visions fictives de 2027–2046 dans quatre salles thématiques. La visite passe par le hall, l’artefact Corail-Pulse, la salle Transmission et L’Essentiel. [Sujet officiel du musée 2006–2046](https://www.nuitdelinfo.com/materiel_communication/2026/sujets/LaNuitDeLInfo2026-Sujet-1-Musee-2026.pdf)

## EROOM

Les quatre entrées Vite chargent leur propre code de page. Le build chiffre chaque document et ses assets référencés en octets, puis vérifie la décroissance stricte du poids gzip niveau 9 et le plafond de 3 Ko gzip pour L’Essentiel. Le bandeau du navigateur mesure les octets transférés et décodés sur chaque page, selon le cache et la réponse réellement servie. L’Essentiel récapitule ces mesures dans l’onglet courant.

Pour le rendu au jury, il reste à afficher le cumul de session sur le parcours et à valider la baisse d’au moins un tiers par étape ou l’atteinte du seuil choisi. [Règlement EROOM](https://www.nuitdelinfo.com/defis/01a21de4-098c-77c2-af32-483d7b169aa9)

## Ctrl+Alt+Lab

Corail-Pulse 2036 est une bouée fictive de suivi des récifs. La première version permet de basculer entre un relevé nominal et une alerte. La simulation continue du jumeau numérique figure au jalon suivant. [Défi Ctrl+Alt+Lab](https://www.nuitdelinfo.com/defis/01a21de8-b424-7777-ba0f-f255a4769b1a)

## AXOPEN

La salle Transmission prépare l’échange de fragments d’archives en WebRTC. Le relais WebSocket maintient les membres des salons en mémoire et transmet la signalisation aux autres membres du même salon. Le client WebRTC, le mode manuel par SDP et le canal de données restent à intégrer. [Défi Débranchez le serveur](https://www.nuitdelinfo.com/defis/01a1ef0c-f62a-700e-ba82-d70f0da6c70f)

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
