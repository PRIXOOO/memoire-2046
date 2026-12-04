<div align="center">

# Mémoire 2046

**Musée des réussites de l’Humanité (2006–2046) — La Nuit de l’Info 2026 (20e édition)**

*De retour d’un voyage en 2046 déclenché par le prompt d’une obscure IA, revivez comment l’Humanité a rendu la technologie sobre avant que vos souvenirs du futur ne s’effacent.*

[**Visiter la démo en ligne**](https://nightfishsoup.tech) · [**Tester le jumeau IoT**](https://nightfishsoup.tech/salle-artefact.html) · [**Tester le P2P sans serveur**](https://nightfishsoup.tech/transmission.html) · [**Voir L’Essentiel (< 2,2 Ko)**](https://nightfishsoup.tech/essentiel.html)

</div>

---

## Concept & parcours en 4 étapes

**Mémoire 2046** est un musée interactif sobre en 4 salles reliées par transitions natives (`@view-transition`) et navigation clavier (`←` / `→` / `Échap`), conçu pour prouver par l’expérience que la technologie peut rester expressive, humaine et frugale :

1. **Hall (`index.html`)** — Scrollytelling `2006 → 2046`, sculpture 3D WebGL SDF évolutive en 5 états, paysage sonore génératif Web Audio synchronisé au scroll et 3 micro-choix qui personnalisent la suite de la visite.
2. **Artefact (`salle-artefact.html`)** — Jumeau numérique IoT de la bouée **Corail-Pulse 2036** : vue éclatée 3D à 3 couches (IA cloud / capteur local / carnet humain) + télémétrie 60 FPS et micro-corail qui blanchit en direct lors d’une vague de chaleur.
3. **Transmission (`transmission.html`)** — Messagerie pair-à-pair **100 % WebRTC** (texte, réactions, accusés `Lu ✓`, notes vocales, médias/GIFs par chunks de 16 Ko, tableau de dessin partagé, QR code généré en local) avec déconnexion immédiate du serveur après appairage.
4. **L’Essentiel (`essentiel.html`)** — Preuve finale en **1 seule requête HTTP** et **≤ 2,2 Ko gzip** (CSS + JS 100 % inline), affichant les vraies mesures `Performance` en direct et le bilan personnalisé de la visite.

---

## Stack technique (zéro framework lourd)

- **Langages & build :** TypeScript 5.9, Vite 7 (4 entrées multipages), zéro framework front (ni React, ni Three.js, ni bibliothèque de charts ou de QR).
- **Rendu & audio natifs :** WebGL GLSL SDF raymarching (+ fallback Canvas 2D), SVG Catmull-Rom 60 FPS, Web Audio API générative (zéro fichier audio), encodeur QR ISO/IEC 18004 maison (`src/p2p/qr.ts`).
- **Temps réel & sobriété :** `RTCPeerConnection` / `RTCDataChannel` natif, relais WebSocket minimal en mémoire (`server/signal.mjs`, seule dépendance runtime : `ws`), chargement paresseux (`import()`) des modules P2P et télémétrie récif.

---

## Guide de test rapide pour les jurys

### 1. Sujet National (20e édition — Musée des réussites de l’Humanité 2006–2046)
1. Ouvrir [`/`](https://nightfishsoup.tech).
2. Scroller de **2006 à 2046** : observer le morphing 3D (anneau → boîte noire IA → fracture cuivre → capsule Corail-Pulse → deux anneaux face à face) et voter sur les 3 choix (`2026`, `2034`, `2036`).
3. Optionnel : activer le bouton **`🔇 Son coupé`** en bas à droite pour entendre le paysage sonore Web Audio évoluer avec le scroll, et naviguer au clavier avec `←` / `→` / `Échap`.
4. Passer à l’étape 2 : si vous avez choisi la sobriété en 2034, l’IA cloud de la bouée se coupe automatiquement en continuité de votre choix.

### 2. Défi myDiL / Ctrl+Alt+Lab — Jumeau numérique IoT (Corail-Pulse 2036)
1. Ouvrir [`/salle-artefact.html`](https://nightfishsoup.tech/salle-artefact.html).
2. Incliner la vue éclatée 3D à la souris et **couper l’interrupteur `IA Cloud distante`** : la consommation passe instantanément de **420,4 Wh/j à 0,4 Wh/j** (÷ 1 050) tout en conservant le contrôle local.
3. Descendre sur la carte **Santé du récif en direct** (*Jumeau numérique IoT : Boîtier imprimé 3D · Capteur thermique & sonde pH · Microcontrôleur basse conso · Solaire · Télémétrie temps réel simulée*).
4. Cliquer sur **« Tester une vague de chaleur »** :
   - La courbe lissée 60 FPS dépasse le seuil **29,5 °C** et bascule de l’émeraude au cuivre.
   - La pilule passe en **« Alerte chaleur · XX.XX °C · alerte envoyée sans cloud »**.
   - Le micro-corail SVG blanchit en direct (`Corail sain` → `Blanchissement en cours`).
   - Survoler la courbe (souris ou tactile) pour lire la température exacte et l’heure relative.

### 3. Défi AXOPEN — « Débranchez le serveur ! » (100 % P2P)
- **Test A — Salon WebRTC (preuve `ws.close(1000, 'P2P direct')`) :**
  1. Ouvrir [`/transmission.html`](https://nightfishsoup.tech/transmission.html) dans **deux onglets** (ou deux appareils via le bouton **QR Code** généré localement).
  2. Cliquer sur **« Ouvrir la connexion directe (P2P) »** et rejoindre le même code salon.
  3. Dès que `RTCDataChannel` s’ouvre, le client appelle **`ws.close(1000, 'P2P direct')`** (`src/p2p/webrtc.ts`) et affiche le voyant vert **« Serveur débranché — 100% P2P »**.
  4. Ouvrir `F12` → onglet **Réseau**, vider le journal, puis envoyer messages, GIFs, images, notes vocales, traits de dessin partagé et **Ping P2P** : **0 nouvelle requête serveur** et le compteur AXOPEN *« Données économisées au serveur »* s’incrémente en direct.
- **Test B — Mode secours 0-serveur (relais éteint) :**
  1. Ouvrir **« Mode 0-serveur (Copier/Coller SDP) »** dans les deux onglets (`src/p2p/manual-sdp.ts`).
  2. Créer l’offre sur l’onglet A → coller sur B pour générer la réponse → coller la réponse sur A.
  3. Connexion P2P établie avec **0 tentative WebSocket**.

### 4. Défi EROOM — Réduction ≥ 1/3 (-33,33 %) à chaque étape
Vérifiée automatiquement à chaque `npm run build` par [`scripts/check-eroom.mjs`](scripts/check-eroom.mjs) (compression gzip niveau 9, échec bloquant si une étape réduit de moins de `33,33 %` ou si `essentiel.html` dépasse `2,20 Ko` ou `1` requête HTTP) :

| Étape | Page | Requêtes | Brut (Ko) | Gzip (Ko) | Réduction vs étape préc. |
| :---: | :--- | :---: | :---: | :---: | :---: |
| 1 | `index.html` | 4 | 45.26 | **16.86** | — |
| 2 | `salle-artefact.html` | 5 | 24.75 | **10.54** | **-37.47 %** |
| 3 | `transmission.html` | 5 | 14.36 | **6.54** | **-38.03 %** |
| 4 | `essentiel.html` | 1 | 4.63 | **2.19** | **-66.42 %** |

- **Seuil minimal fixé :** `essentiel.html` ≤ **2,20 Ko gzip**, **1 seule requête HTTP** (0 CSS/JS externe).
- Les modules interactifs lourds (`src/artefact/reef.ts`, `src/p2p/main.ts`, `src/p2p/qr.ts`) sont chargés paresseusement via `import()` dynamique uniquement à la demande.

---

## Installation & commandes

> Prérequis : Node.js **20.19+** ou **22.12+**

```bash
npm install
npm run dev          # Serveur de développement Vite (http://localhost:5173)
npm run signal       # Relais WebSocket de signalisation P2P (ws://localhost:3001/signal)
npx tsc --noEmit     # Vérification TypeScript stricte (0 erreur)
npm run build        # Build production + audit EROOM automatique (-1/3 strict)
npm run check:prod   # Vérification production (HTTP, compression, WebSocket)
```
