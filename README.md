<div align="center">

# 🏛️ Mémoire 2046

**Le musée numérique des réussites de l’humanité — 2006 → 2046**

*Archives réelles. Visions fictives. Quatre salles. Zéro gaspillage.*

[![Nuit de l'Info](https://img.shields.io/badge/Nuit_de_l'Info-2026-1f6feb?style=for-the-badge)](https://www.nuitdelinfo.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-7-646cff?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev)
[![WebRTC](https://img.shields.io/badge/WebRTC-100%25_P2P-2ea44f?style=for-the-badge&logo=webrtc&logoColor=white)](#-axopen--débranchez-le-serveur-)

[**🌐 Visiter le musée**](https://nightfishsoup.tech) · [📄 Sujet officiel](https://www.nuitdelinfo.com/materiel_communication/2026/sujets/LaNuitDeLInfo2026-Sujet-1-Musee-2026.pdf) · [🔌 Tester le P2P](https://nightfishsoup.tech/transmission.html)

</div>

---

## ✨ Le projet

Un musée en ligne en **4 étapes**, pensé pour peser le moins possible à chaque pas.

- 📚 **2006–2026** : des archives **documentées**, chacune avec sa source.
- 🔮 **2027–2046** : des visions **fictives**, toujours signalées comme telles.
- 🌊 **4 salles** : océans · santé · énergie · société.

```mermaid
flowchart LR
    A["🏛️ <b>Hall</b><br/>index.html"] --> B["🪸 <b>Artefact</b><br/>Corail-Pulse 2036"]
    B --> C["📡 <b>Transmission</b><br/>P2P WebRTC"]
    C --> D["⚡ <b>L'Essentiel</b><br/>1 requête · 2,1 Ko"]
    style A fill:#1f6feb,color:#fff,stroke:none
    style B fill:#2ea44f,color:#fff,stroke:none
    style C fill:#bf8700,color:#fff,stroke:none
    style D fill:#8250df,color:#fff,stroke:none
```

## 🎯 Trois défis, trois démonstrations

| | Défi | Ce qu'on a construit | Où |
|:-:|---|---|---|
| 🪶 | [**EROOM**](https://www.nuitdelinfo.com/defis/01a21de4-098c-77c2-af32-483d7b169aa9) | Des pages de plus en plus légères, mesurées à chaque build | `scripts/check-eroom.mjs` |
| 🪸 | [**Ctrl+Alt+Lab**](https://www.nuitdelinfo.com/defis/01a21de8-b424-7777-ba0f-f255a4769b1a) | Le jumeau numérique d'une bouée de récif, avec alerte | `src/artefact/` |
| 🔌 | [**AXOPEN**](https://www.nuitdelinfo.com/defis/01a1ef0c-f62a-700e-ba82-d70f0da6c70f) | Un échange direct entre navigateurs, serveur débranché | `src/p2p/` · `server/` |

---

## 🪶 EROOM — la sobriété par la mesure

Chaque `npm run build` mesure le HTML et ses ressources locales en **gzip niveau 9**. Le poids baisse à chaque étape.

```text
P1  index.html          ███████████████  14.94 Ko  (4 requêtes)
P2  salle-artefact.html ██████████░░░░░  9.63 Ko   (4 requêtes)
P3  transmission.html   ██████░░░░░░░░░  6.17 Ko   (4 requêtes)
P4  essentiel.html      ██░░░░░░░░░░░░░  2.08 Ko   (1 requête)
```

<details>
<summary><b>Voir le détail des mesures</b></summary>

| Étape | Page | Requêtes | Brut (Ko) | Gzip (Ko) |
|:-:|---|:-:|--:|--:|
| P1 | `index.html` | 4 | 39.75 | 14.94 |
| P2 | `salle-artefact.html` | 4 | 22.98 | 9.63 |
| P3 | `transmission.html` | 4 | 14.25 | 6.17 |
| P4 | `essentiel.html` | 1 | 4.65 | 2.08 |

- ✅ Décroissance gzip **stricte** : `index` > `artefact` > `transmission` > `essentiel` (environ -35 % à -65 % par étape).
- ✅ L'Essentiel est **autonome** : CSS et JS intégrés, une seule requête, moins de 3 Ko.
- ℹ️ Transmission est mesurée au chargement initial ; le module P2P ne charge qu'à l'ouverture du salon.
- 🗜️ Caddy sert en `zstd` ou `gzip` selon `Accept-Encoding`.
- 🧮 Chaque page stocke sa mesure dans `sessionStorage` (`eroom:<page>`) pour la jauge de navigation.

</details>

---

## 🪸 Ctrl+Alt+Lab — Corail-Pulse 2036

Une bouée **fictive** qui surveille la santé d'un récif corallien.

| Grandeur | Unité |
|---|:-:|
| 🌡️ Température de l'eau | °C |
| 🧪 pH | — |
| 🪸 Récupération du récif | % |

- 📈 Données simulées avec tendance, variations modérées et pics plausibles
- 🔄 Relevés actualisés automatiquement, dernière mesure toujours affichée
- 🚨 Alerte **textuelle** dès le franchissement du seuil (lisible sans couleur)
- 🧪 Bouton **Tester une vague de chaleur** pour déclencher l'alerte à la demande
- 📊 Graphiques en **SVG natif**, aucune bibliothèque de visualisation

---

## 🔌 AXOPEN — « Débranchez le serveur ! »

Deux navigateurs se parlent **directement**. Le serveur n'aide qu'à se présenter, puis il est coupé.

```mermaid
sequenceDiagram
    participant A as 🧑 Pair A
    participant S as 🛰️ Relais WebSocket
    participant B as 🧑 Pair B
    A->>S: join(room 2046)
    B->>S: join(room 2046)
    A->>S: offer (SDP)
    S->>B: offer (SDP)
    B->>S: answer (SDP)
    S->>A: answer (SDP)
    A-->>B: candidats ICE (via le relais)
    Note over A,B: dataChannel.onopen
    A--xS: ws.close(1000, "P2P direct")
    B--xS: ws.close(1000, "P2P direct")
    A<<->>B: 🟢 fragments + pings, 100% P2P
```

- WebRTC **natif** (`RTCPeerConnection`, `RTCDataChannel`), sans bibliothèque tierce
- STUN publics de Google, uniquement pour découvrir les adresses des pairs
- Un **mode secours 0-serveur** (copier/coller de SDP) fonctionne même relais éteint

<details>
<summary><b>🧪 Test 1 : mode salon</b></summary>

1. Ouvrir [Transmission](https://nightfishsoup.tech/transmission.html) dans deux onglets ou sur deux appareils, puis **Ouvrir le salon P2P**.
2. Saisir le même code des deux côtés (ex. `2046`) et **Rejoindre le salon P2P**.
3. Vérifier le voyant vert **Serveur débranché — 100% P2P**.
4. `F12` → **Réseau** → vider le journal.
5. Envoyer des fragments, puis **Ping P2P**. Résultat attendu : réception, latence affichée, **0 nouvelle requête serveur**.

> 💡 Wi-Fi de campus qui isole les appareils ? Tester dans deux onglets du même navigateur, ou via un partage 4G.

</details>

<details>
<summary><b>🧪 Test 2 : mode secours 0-serveur</b></summary>

1. Dans les deux onglets : **Mode 0-serveur (Copier/Coller SDP)**, onglet **Réseau** ouvert.
2. **Pair A** : *1. Créer offre* → envoyer le bloc Base64 au pair B.
3. **Pair B** : coller l'offre → *2. Accepter offre & générer réponse* → renvoyer le bloc à A.
4. **Pair A** : coller la réponse → *3. Appliquer la réponse*.
5. Voyant vert des deux côtés et **0 tentative WebSocket**.

</details>

<details>
<summary><b>📨 Protocole du relais</b></summary>

| Type | Champs |
|---|---|
| `join` | `room` : 1 à 64 caractères (alphanumériques, `-`, `_`) |
| `offer` · `answer` | `sdp` : chaîne WebRTC |
| `ice` | `candidate` : `RTCIceCandidate.toJSON()` ou `null` |

Salons gardés en mémoire · message max **64 Ko**.

</details>

---

## 🚀 Démarrer

> Node.js **20.19+** ou **22.12+**

```sh
git clone https://github.com/PRIXOOO/memoire-2046.git
cd memoire-2046
npm install
npm run dev          # → http://localhost:5173
```

Pour le salon P2P, lancer le relais dans un second terminal :

```sh
npm run signal       # → ws://localhost:3001/signal  (PORT pour changer)
```

| Commande | Rôle |
|---|---|
| `npm run dev` | Serveur de développement |
| `npm run build` | Build + contrôle des poids EROOM |
| `npm run preview` | Prévisualiser le build |
| `npm run signal` | Relais WebSocket |
| `npm run check:prod` | Vérifier la production (HTTP, compression, WebSocket) |
| `npx tsc --noEmit` | Vérifier les types |

## 🌍 Déploiement

```sh
npm run build        # génère dist/
```

1. Copier `dist/` dans `/var/www/memoire-2046/dist`
2. Utiliser [`deploy/Caddyfile`](deploy/Caddyfile) (variable `MEMOIRE_DOMAIN`, défaut `nightfishsoup.tech`)
3. Lancer `npm run signal` (port 3001, proxifié sur `/signal`)
4. Valider avec `npm run check:prod`

## 🗂️ Structure

```text
memoire-2046/
├── index.html · salle-artefact.html · transmission.html · essentiel.html
├── src/
│   ├── hall/          filtres et salles
│   ├── artefact/      simulateur + graphique SVG
│   ├── p2p/           WebRTC, SDP manuel, QR code
│   └── shared/        données du musée, types, CSS, jauge EROOM
├── server/signal.mjs  relais de signalisation
├── scripts/           check-eroom · check-prod
├── deploy/Caddyfile
└── SPEC-*.md · TODO.md
```

<details>
<summary><b>📦 Modèle d'une exposition</b></summary>

```ts
interface MuseumExhibit {
  id: string;
  year: number;
  era: 'reel' | 'futur';
  room: 'oceans' | 'sante' | 'energie' | 'societe';
  title: string;
  summary: string;
  impact: string;
  source?: string;   // obligatoire si era === 'reel'
}
```

</details>

## ♿ Accessibilité

Lien d'évitement · titres hiérarchisés · navigation clavier · focus visible · contrastes soignés · alertes sans dépendance à la couleur · `prefers-reduced-motion` respecté · polices système.

## 🛣️ Feuille de route

- [x] Socle : 4 entrées Vite, contrôle EROOM, relais WebSocket
- [x] Jumeau numérique : simulation continue, seuil 29,5 °C et alerte
- [ ] Cumul de poids de session pour le jury
- [ ] Enrichissement des salles
- [ ] Tests croisés du P2P sur deux navigateurs

Détails dans [`TODO.md`](TODO.md).

---

<div align="center">

*Les visions 2027–2046 sont des fictions. Chaque archive 2006–2026 renvoie à sa source.*

Fait avec ☕ pour **La Nuit de l'Info 2026**

</div>
