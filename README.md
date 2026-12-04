<div align="center">
  <img src="docs/assets/banner.svg" width="100%" alt="Mémoire 2046 — Musée des réussites de l’Humanité, La Nuit de l’Info 2026">

  <h2><a href="https://nightfishsoup.tech/">Visiter le site Mémoire 2046 ↗</a></h2>
  <p>
    <strong>Accès direct aux salles du site</strong><br>
    <a href="https://nightfishsoup.tech/">Hall</a> ·
    <a href="https://nightfishsoup.tech/salle-artefact.html">Artefact</a> ·
    <a href="https://nightfishsoup.tech/transmission.html">Transmission</a> ·
    <a href="https://nightfishsoup.tech/essentiel.html">L’Essentiel</a>
  </p>

  <p>
    <a href="#sujet-national"><img alt="Nuit de l’Info 2026" src="https://img.shields.io/badge/Nuit_de_l%E2%80%99Info-2026-111114?style=for-the-badge&amp;labelColor=111114"></a>
    <a href="#mydil--ctrlaltlab"><img alt="myDiL · Jumeau IoT" src="https://img.shields.io/badge/myDiL-Jumeau_IoT-c96a35?style=for-the-badge&amp;labelColor=111114"></a>
    <a href="#axopen--débranchez-le-serveur"><img alt="AXOPEN · 100 % P2P" src="https://img.shields.io/badge/AXOPEN-100%25_P2P-248a3d?style=for-the-badge&amp;labelColor=111114&amp;logo=webrtc&amp;logoColor=white"></a>
    <a href="#eroom"><img alt="EROOM sur main · moins de 2,20 Ko avant arrondi" src="https://img.shields.io/badge/EROOM_%C2%B7_main-%3C_2.20_Ko-248a3d?style=for-the-badge"></a>
  </p>
  <p>
    <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-111114?style=for-the-badge&amp;logo=typescript&amp;logoColor=30d158">
    <img alt="Vite" src="https://img.shields.io/badge/Vite-111114?style=for-the-badge&amp;logo=vite&amp;logoColor=30d158">
    <img alt="WebGL" src="https://img.shields.io/badge/WebGL-111114?style=for-the-badge&amp;logo=webgl&amp;logoColor=e8834a">
    <img alt="WebRTC" src="https://img.shields.io/badge/WebRTC-111114?style=for-the-badge&amp;logo=webrtc&amp;logoColor=30d158">
    <img alt="Web Audio" src="https://img.shields.io/badge/Web_Audio-111114?style=for-the-badge">
    <img alt="Node.js" src="https://img.shields.io/badge/Node.js-111114?style=for-the-badge&amp;logo=nodedotjs&amp;logoColor=30d158">
  </p>

</div>

**Sommaire du README** · [Aperçu](#aperçu) · [Parcours](#parcours) · [Guides jury](#guides-jury) · [EROOM](#eroom) · [Installation](#installation)

## Aperçu

De retour d’un voyage en 2046 déclenché par le prompt d’une obscure IA, revivez comment l’Humanité a rendu la technologie sobre avant que vos souvenirs du futur ne s’effacent.

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="https://nightfishsoup.tech/"><img src="docs/screenshots/hall.png" width="720" alt="Hall du musée avec son anneau 3D et sa frise 2006–2046"></a><br>
      <strong>01 · Hall</strong> · 17.24 Ko gzip · <a href="https://nightfishsoup.tech/">Visiter</a>
    </td>
    <td width="50%" valign="top">
      <a href="https://nightfishsoup.tech/salle-artefact.html"><img src="docs/screenshots/artefact.png" width="720" alt="Télémétrie de Corail-Pulse pendant une vague de chaleur et blanchissement du récif"></a><br>
      <strong>02 · Corail-Pulse</strong> · 10.93 Ko gzip · <a href="https://nightfishsoup.tech/salle-artefact.html">Tester la bouée</a>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="https://nightfishsoup.tech/transmission.html"><img src="docs/screenshots/transmission.png" width="720" alt="Console AXOPEN connectée en mode SDP, volet de preuve et dessin partagé"></a><br>
      <strong>03 · Transmission</strong> · 6.92 Ko gzip · <a href="https://nightfishsoup.tech/transmission.html">Ouvrir le salon</a>
    </td>
    <td width="50%" valign="top">
      <a href="https://nightfishsoup.tech/essentiel.html"><img src="docs/screenshots/essentiel.png" width="720" alt="L’Essentiel avec son en-tête et la courbe EROOM des quatre étapes"></a><br>
      <strong>04 · L’Essentiel</strong> · 2.35 Ko gzip · <a href="https://nightfishsoup.tech/essentiel.html">Lire la synthèse</a>
    </td>
  </tr>
</table>

Captures du build local à 1440 × 900. Les légendes reprennent le gzip de l’audit de build. Les jauges visibles affichent les mesures du navigateur pendant la visite.

## Parcours

Le Hall raconte cinq moments de 2006 à 2046. Corail-Pulse met en scène un arbitrage énergétique. Transmission fait passer les échanges directement d’un navigateur à l’autre. L’Essentiel ramène le parcours à une page autonome.

```mermaid
flowchart LR
    H["Hall · 17.24 Ko"] -->|"−36.62 %"| A["Artefact · 10.93 Ko"]
    A -->|"−36.71 %"| T["Transmission · 6.92 Ko"]
    T -->|"−65.96 %"| E["L’Essentiel · 2.35 Ko"]
    T -.-> S["WebSocket /signal · négociation"]
    S --> O["Ouverture du RTCDataChannel"]
    O --> C["ws.close(1000)"]
    C --> D["Échanges directs entre pairs"]
```

Le parcours propose des transitions natives sur les navigateurs compatibles et les touches **← / →** pour changer de salle. **Échap** mène vers la fin de la frise dans le Hall et permet de couper le cloud sur l’artefact.

## Guides jury

### Sujet National

1. Ouvrir le Hall et parcourir la frise **2006 → 2046**. La sculpture WebGL passe par cinq formes, avec un repli Canvas 2D.
2. À **2026**, **2034** et **2036**, choisir une trajectoire. En 2034, **Réduire l’IA au strict utile** transmet un choix de sobriété à l’artefact.
3. Activer **🔇 Son coupé** pour entendre l’ambiance Web Audio générée dans le navigateur et pilotée par le défilement. [Ouvrir le Hall](https://nightfishsoup.tech/)

> [!TIP]
> Après le choix de sobriété en 2034, ouvrez Corail-Pulse dans le même navigateur. L’interrupteur **IA Cloud distante** passe à l’arrêt à l’ouverture.

### myDiL · Ctrl+Alt+Lab

1. Survoler la vue éclatée de **Corail-Pulse 2036** pour incliner ses trois couches **IA Cloud distante**, **Capteur local sobre** et **Carnet humain**.
2. Avec le capteur allumé, couper **IA Cloud distante**. Le modèle passe de **420,4 à 0,4 Wh/j**.
3. Descendre à **Santé du récif en direct** et cliquer sur **Tester une vague de chaleur**. Au-dessus de **29,5 °C**, la courbe passe au cuivre, la pilule affiche **Alerte chaleur** et le micro-corail indique **Blanchissement en cours**. **Revenir à la normale** réinitialise l’expérience. [Ouvrir Corail-Pulse](https://nightfishsoup.tech/salle-artefact.html)

> [!TIP]
> La télémétrie est une simulation locale. La fiche décrit le boîtier imprimé en 3D, le capteur thermique, la sonde pH, le microcontrôleur basse consommation et l’alimentation solaire. Survolez la courbe pour lire un point.

### AXOPEN · Débranchez le serveur

**Démo jury en quatre étapes**

1. Lancer `npm run dev` et `npm run signal` dans deux terminaux. Ouvrir `http://localhost:5173/transmission.html` dans deux onglets, avec **F12 → Réseau** ouvert dans chacun.
2. Déplier **Ouvrir la connexion directe (P2P)**, entrer le même code (par exemple `2046`) et cliquer sur **Se connecter au salon**. Attendre **Serveur débranché — 100% P2P** et **FERMÉE (code 1000)** dans la preuve AXOPEN des deux côtés.
3. Arrêter réellement le relais avec **Ctrl+C** dans le terminal de `npm run signal`, ou `pm2 stop signal` si la démo utilise PM2. Laisser les onglets ouverts et vider leurs journaux réseau.
4. Envoyer du texte, tracer un dessin et enregistrer une note vocale après avoir autorisé le micro. Vérifier la réception des trois contenus, **0 nouvelle requête HTTP** pendant ces échanges et **aucune réouverture de la WebSocket**. [Ouvrir Transmission en production](https://nightfishsoup.tech/transmission.html)

> [!IMPORTANT]
> L’ouverture du canal déclenche `ws.close(1000, 'P2P direct')`. La preuve affiche le code observé après l’événement de fermeture. Les textes, réactions, accusés **Lu ✓**, dessins, fichiers locaux, vocaux et pings passent sur `RTCDataChannel`. Le sélecteur **GIF** charge les vignettes au premier clic côté expéditeur, puis lit le fichier choisi dans `/gifs/` avant son transfert direct. Le destinataire l’affiche via un objet local, avec **0 requête HTTP pour ce GIF**.

**Invitation QR.** Le bouton **QR Code** charge à la demande l’encodeur maison `src/p2p/qr.ts`. Il construit un SVG local, sans service tiers, pour l’URL d’invitation `transmission.html?room=…`. Cette URL ouvre le panneau P2P avec le code prérempli.

**Mode 0-serveur, relais arrêté.** Ouvrir **Mode secours 100 % hors-serveur (si le relais est éteint)**. A clique sur **1. Créer mon code** et transmet le Base64 à B. B colle le bloc dans **Code reçu de l’autre écran**, clique sur **2. Répondre au code reçu** et renvoie le sien. A colle la réponse et clique sur **3. Valider la réponse**. Le voyant passe au vert avec **0 tentative WebSocket**. Le mode manuel échange le SDP par copier-coller et utilise toujours les serveurs STUN configurés pour ICE.

| Axe | P2P de Mémoire 2046 | Client-serveur classique |
| --- | --- | --- |
| Développement | Signalisation ou SDP manuel, ICE, canal de données et gestion des transferts côté navigateur | Connexion client, API ou relais temps réel, logique de distribution côté serveur |
| Infrastructure | Hébergement web, STUN public et relais de signalisation optionnel | Serveur accessible pendant les échanges, capacité de relais à dimensionner |
| Bande passante | Charge utile échangée directement entre les deux pairs | Le serveur reçoit et retransmet la charge utile s’il sert de relais |
| Stockage | Messages et médias conservés en mémoire pendant la session | Un stockage serveur peut assurer l’historique et la livraison différée |
| Maintenance | Compatibilité navigateur, permissions et connectivité ICE à tester | Exploitation du relais, supervision et gestion des données selon le service |

**Mesure réelle.** Le compteur additionne localement les octets UTF-8 des trames applicatives acceptées à l’envoi ou validées à la réception sur le canal, enveloppe JSON et Base64 compris. Ce total est distinct d’une mesure comparative de bande passante serveur. Il exclut la signalisation et les en-têtes de transport. Les deux compteurs couvrent le même échange, et une trame mise en file à l’envoi peut rester non livrée si la liaison se coupe.

<details>
<summary>Dépendances et limites</summary>

- La page doit être accessible et ICE utilise des serveurs STUN publics. Le relais éphémère ne sert qu’à l’appairage du salon. Le copier-coller SDP permet de s’en passer.
- Sans relais TURN, une combinaison de NAT symétriques ou de filtres réseau peut empêcher la liaison directe, y compris en SDP manuel.
- Les messages et les médias restent en mémoire, sans historique hors ligne ni livraison différée. Le code salon sert à se retrouver et ne vérifie pas l’identité du pair. L’application repose sur la confiance entre les participants et ne fournit pas de modération centralisée.

</details>

### EROOM

Ouvrir L’Essentiel en gardant **Réseau** ouvert pour compter la requête du document. La page embarque ses styles et son JavaScript et présente la courbe sur quatre étapes. [Ouvrir L’Essentiel](https://nightfishsoup.tech/essentiel.html)

| Étape / Page | Requêtes | Brut (Ko) | Gzip (Ko) | Réduction |
| --- | ---: | ---: | ---: | ---: |
| 1 · `index.html` | 4 | 46.33 | **17.24** | — |
| 2 · `salle-artefact.html` | 5 | 25.82 | **10.93** | -36.62 % |
| 3 · `transmission.html` | 5 | 15.43 | **6.92** | -36.71 % |
| 4 · `essentiel.html` | 1 | 4.89 | **2.35** | -65.96 % |

> [!IMPORTANT]
> Cette table est celle du build local avec les modifications applicatives en cours. Les trois baisses dépassent un tiers, mais l’audit sort avec le code **1** parce que L’Essentiel pèse **2 411 octets gzip**. Dans la copie propre de `main` au commit `1b08aae`, le même audit passe avec **2 250 octets** pour L’Essentiel, affichés **2.20 Ko** après arrondi, et une seule requête.

<details>
<summary>Table de référence · build propre de main (1b08aae)</summary>

| Page | Requêtes | Brut (Ko) | Gzip (Ko) | Réduction |
| --- | ---: | ---: | ---: | ---: |
| `index.html` | 4 | 45.26 | 16.86 | — |
| `salle-artefact.html` | 5 | 24.82 | 10.56 | -37.39 % |
| `transmission.html` | 5 | 14.39 | 6.54 | -38.02 % |
| `essentiel.html` | 1 | 4.63 | 2.20 | -66.42 % |

</details>

[`scripts/check-eroom.mjs`](scripts/check-eroom.mjs) chiffre le HTML et les ressources référencées dans le HTML généré, en gzip niveau 9, avec 1 Ko = 1 024 octets. Les modules différés du récif, du salon P2P et du QR se chargent à l’interaction.

Dans la version locale photographiée, `#eroom-meter` affiche le poids encodé du chargement initial et un cumul de session fondé sur les octets réellement transférés (`transferSize`). Une ressource servie depuis le cache avec `transferSize = 0` n’augmente pas le cumul. Les ressources chargées à l’interaction peuvent l’augmenter. L’Essentiel affiche le cumul dans son en-tête et reprend les mesures de parcours de l’onglet lorsqu’elles sont disponibles, via `sessionStorage`.

## Architecture

Vite produit quatre entrées TypeScript sans framework front. WebGL et Web Audio animent le Hall. Le jumeau numérique utilise une simulation locale et du SVG. WebRTC s’appuie sur `RTCPeerConnection`, `RTCDataChannel` et deux serveurs STUN publics. Le relais Node.js maintient les salons en mémoire avec `ws` pour la négociation WebSocket.

| Dossier | Rôle |
| --- | --- |
| [`src/hall/`](src/hall/) | Scrollytelling, sculpture et synthèse sonore |
| [`src/artefact/`](src/artefact/) | Simulation et télémétrie récifale |
| [`src/p2p/`](src/p2p/) | Salon WebRTC, SDP manuel et QR SVG |
| [`src/shared/`](src/shared/) | Données, navigation et jauge EROOM |
| [`server/`](server/) et [`deploy/`](deploy/) | Relais de signalisation et modèle Caddy |
| [`scripts/`](scripts/) et [`docs/`](docs/) | Contrôles de build et de production, visuels de documentation |

## Installation

Prérequis de Vite 7 : Node.js 20.19+ ou 22.12+.

```bash
npm install
npm run dev          # http://localhost:5173
npm run signal       # second terminal, ws://localhost:3001/signal
npx tsc --noEmit
npm run build        # génère dist/ et lance le contrôle EROOM
npm run preview      # prévisualise dist/
npm run check:prod   # contrôle HTTPS, compression et ouverture WebSocket
```

Le contrôle de production a relevé `HTTP 200` en zstd sur les quatre pages et `HTTP 101` pour l’ouverture de `/signal`.
