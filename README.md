# Traduction temps réel — Majlis & séminaires → Français

Sous-titrage en direct, façon prompteur, d'un orateur qui parle **gujarati khoja, ourdou, hindi ou arabe** :
la traduction française s'affiche à l'écran au fur et à mesure qu'il parle.

![Prompteur pendant une séance](docs/captures/1-prompteur.png)

---

## Sommaire

1. [Ce qu'il faut avant de commencer](#1-ce-quil-faut-avant-de-commencer)
2. [Installation](#2-installation)
3. [Lancer l'application](#3-lancer-lapplication)
4. [Utiliser l'écran prompteur](#4-utiliser-lécran-prompteur)
5. [Le panneau de commandes](#5-le-panneau-de-commandes)
6. [Les réglages](#6-les-réglages)
7. [Choisir son moteur](#7-choisir-son-moteur)
8. [Déroulé conseillé d'un majlis](#8-déroulé-conseillé-dun-majlis)
9. [Dépannage](#9-dépannage)
10. [Pour les développeurs](#10-pour-les-développeurs)

---

## 1. Ce qu'il faut avant de commencer

| Élément | Détail |
|---|---|
| **Ordinateur** | Windows, macOS ou Linux |
| **Node.js 20 ou plus récent** | À télécharger sur [nodejs.org](https://nodejs.org) (version « LTS »). Vérifier dans un terminal : `node -v` |
| **Navigateur** | Chrome ou Edge, à jour |
| **Une clé API**, au moins | OpenAI ([platform.openai.com/api-keys](https://platform.openai.com/api-keys)), avec des crédits sur le compte, et/ou Google Gemini ([aistudio.google.com/apikey](https://aistudio.google.com/apikey)) |
| **Un micro** | Le micro de l'ordinateur suffit pour tester. En séance, le mieux est une sortie de la table de mixage, branchée par une carte son USB |
| **Internet** | Une connexion stable : le son est envoyé en continu au fournisseur |

> 💡 Une clé OpenAI donne accès à deux moteurs (OpenAI Translate et OpenAI Realtime), une clé Gemini au troisième.
> Les moteurs sans clé apparaissent grisés avec la mention « clé manquante ».

---

## 2. Installation

À faire **une seule fois**.

1. **Récupérer le projet** : télécharger le ZIP depuis [GitHub](https://github.com/cha-hine/realtime-traduction-v2) (bouton *Code → Download ZIP*) et le décompresser, ou :
   ```bash
   git clone https://github.com/cha-hine/realtime-traduction-v2.git
   cd realtime-traduction-v2
   ```
2. **Installer les dépendances** : ouvrir un terminal dans le dossier du projet et taper :
   ```bash
   npm install
   ```
3. **Créer le fichier de configuration** `.env` en copiant le modèle :
   ```bash
   cp .env.example .env        # macOS / Linux / Git Bash
   copy .env.example .env      # Invite de commandes Windows
   ```
4. **Coller ses clés** : ouvrir `.env` avec un éditeur de texte (Bloc-notes suffit) et remplacer les valeurs d'exemple :
   ```ini
   OPENAI_API_KEY=sk-...votre clé...
   GEMINI_API_KEY=...votre clé...
   PORT=3000
   ```
   Si vous n'avez qu'une clé, laissez l'autre ligne telle quelle ou supprimez-la.

> 🔒 Le fichier `.env` reste sur votre ordinateur : il est exclu de Git, et les clés ne sont jamais envoyées au navigateur.
> Ne le partagez pas.

### Options du fichier `.env`

| Variable | Rôle | Valeur par défaut |
|---|---|---|
| `OPENAI_API_KEY` | Clé OpenAI | — |
| `GEMINI_API_KEY` | Clé Gemini | — |
| `PORT` | Port de la page web | `3000` |
| `HOST` | `127.0.0.1` = accessible uniquement depuis cet ordinateur ; `0.0.0.0` = aussi depuis le réseau local | `0.0.0.0` |
| `OPENAI_REALTIME_MODEL` | Modèle OpenAI Realtime | `gpt-realtime-2.1` |
| `OPENAI_TRANSLATE_MODEL` | Modèle OpenAI Translate | `gpt-realtime-translate` |
| `GEMINI_MODEL` | Modèle Gemini Live | `gemini-3.8-live` |
| `GEMINI_RESPONSE_MODALITY` | `AUDIO` pour les modèles Gemini « native audio », `TEXT` sinon | selon le modèle |

---

## 3. Lancer l'application

À chaque utilisation :

```bash
npm start
```

Le terminal affiche l'adresse du serveur. **Laissez ce terminal ouvert** pendant toute la séance : le fermer arrête la traduction.

Ouvrez ensuite dans Chrome ou Edge :

- **http://localhost:3000/prompteur.html**, l'écran prompteur, à utiliser en séance (décrit ci-dessous) ;
- http://localhost:3000, une page simple avec les mêmes réglages et les sous-titres dans une liste, pratique pour tester.

À la première séance, le navigateur demande l'accès au micro : cliquez sur **Autoriser**.

> Le micro ne fonctionne que sur `localhost` ou en HTTPS. Depuis un autre appareil du réseau (`http://192.168.x.x:3000`),
> le navigateur refusera le micro : lancez la traduction depuis l'ordinateur qui a le micro.

---

## 4. Utiliser l'écran prompteur

L'écran est fait pour être projeté ou diffusé (OBS, vidéoprojecteur…). Quand le panneau de commandes est masqué,
il ne reste que des boutons ronds discrets en haut à droite.

![Écran prompteur, commandes masquées](docs/captures/1-prompteur.png)

| N° | Élément | Rôle |
|---|---|---|
| **1** | ⚙ | Ouvre le panneau de commandes (section 5). |
| **2** | 🎤 / ⏹ | **Démarre** la traduction (vert) ou l'**arrête** (rouge). Même effet que les boutons du panneau. |
| **3** | ⏩ 1.2 | Vitesse de défilement actuelle. Elle se change avec les flèches **←** / **→** du clavier ou un **pointeur de diapo** (PageUp / PageDown). |
| **4** | ● | Niveau du micro : gris = silence, vert = bon niveau, jaune = fort, rouge = trop fort. |
| **✂** | Couper | Force la fin de la phrase en cours (voir **✂ Couper** en section 5). Raccourci : touche **C**. |
| **5** | Zone diapo | Emplacement réservé à la diapo ou au support de l'orateur, à remplir par incrustation dans votre logiciel de diffusion. |
| **6** | Zone webcam | Emplacement réservé à l'image de l'orateur, également par incrustation. |
| **7** | Traduction | Les phrases traduites. La phrase en cours s'écrit **mot à mot** (en gris), puis passe en blanc une fois terminée. Le texte remonte tout seul. |

**Défilement.** Le texte monte doucement jusqu'à ce que l'avant-dernière phrase atteigne le haut de la zone,
pour qu'on ait toujours la phrase précédente et la phrase en cours à l'écran. Si l'orateur parle vite et que la dernière
phrase sort par le bas, le défilement accélère pour la rattraper (option « Rattrapage auto »).

Variante en **mode beige**, mise en page **inversée** et traduction **en pleine hauteur** :

![Mode beige, mise en page inversée](docs/captures/4-variante.png)

### Mise en page Studio (diapo + caméra + traduction, pour un mélangeur ATEM)

⚙ → **Mise en page → Studio** (ou ouvrir `http://localhost:3000/prompteur.html?layout=studio`) affiche la scène de
`layout-aksis.jpeg` : diapo en haut à gauche, caméra à droite, bandeau de traduction en bas, fins cadres gris, fond noir, sans étiquettes.

Prévu pour **plusieurs appareils** : ce PC est la **source de fond** de l'ATEM (Preview, puis Program) : cadres et bandeau de
traduction. La diapo (autre PC) s'incruste dans son cadre par une key **DVE**, et la caméra par une key **Pattern**
(le DVE n'est utilisable qu'une fois). La page **http://localhost:3000/atem.html** (lien « Réglages ATEM » dans le panneau)
donne, pour votre mélangeur (Production Studio 4K, Constellation HD, Mini Extreme ISO), les valeurs à saisir : Size, X, Y pour la
diapo, position et fenêtre pour la caméra, et l'ordre des couches.
---

## 5. Le panneau de commandes

Cliquez sur **⚙** pour l'ouvrir. Il se superpose à droite de l'écran.

![Panneau de commandes](docs/captures/2-commandes.png)

| N° | Bouton | Rôle |
|---|---|---|
| **1** | ✕ Masquer | Referme le panneau. Seuls les boutons ronds restent visibles. |
| **2** | Statut | Pastille d'état : grise = arrêté, orange = connexion ou reconnexion en cours, verte = traduction active, rouge = erreur. Le texte au-dessus (« Prêt à démarrer », « Traduction active — … ») donne le détail ; pendant une séance OpenAI, « Renouvellement dans ~X min » indique quand la session sera renouvelée (sans coupure). |
| **3** | 🎤 Démarrer | Ouvre le micro et se connecte au moteur choisi. |
| **4** | ⏹ Arrêter | Termine la séance. **L'historique est automatiquement téléchargé** dans un fichier `traduction-<date>.txt`. |
| **✂** | Couper | *OpenAI Realtime et Gemini.* Quand l'orateur enchaîne sans pause, coupe le son ~0,35 s pour forcer la fin de la phrase : la traduction de ce qui précède part tout de suite. Les mots prononcés pendant la coupure sont perdus. Raccourci : touche **C**. |
| **5** | Mode noir / Mode beige | Fond noir (par défaut, idéal en projection) ou fond beige (plus doux à l'écran). |
| **6** | ⇄ Inverser | Échange les côtés : traduction à gauche, diapo à droite (et inversement). |
| **7** | A− / A+ | Taille du texte traduit (de 1 à 8 rem, la valeur s'affiche à gauche). |
| **8** | Largeur | Part de l'écran occupée par la colonne traduction : 30 %, 50 %, 70 % ou 100 %. |
| **9** | Hauteur | 50 % : la traduction partage la colonne avec la zone webcam. 100 % : elle prend toute la hauteur. |

Tous ces choix sont **mémorisés dans le navigateur** et retrouvés à la prochaine ouverture.

---

## 6. Les réglages

Sous les boutons, le panneau contient les réglages de traduction. Seuls les réglages **utiles au moteur choisi** sont
affichés : par exemple, OpenAI Translate n'accepte ni instructions ni découpage, ces blocs disparaissent donc, et Gemini n'a pas de choix de mode.

![Réglages](docs/captures/3-reglages.png)

### Moteur de traduction

| N° | Réglage | Rôle |
|---|---|---|
| **1** | Fournisseur | Le moteur de traduction (voir [section 7](#7-choisir-son-moteur)). |
| **2** | Langue parlée | Gujarati (Khoja), Ourdou, Hindi, Arabe, ou Automatique si l'orateur change de langue. |
| **3** | ↻ Appliquer maintenant | Apparaît (avec la mention « modifié ») quand on change un réglage **pendant** une séance. Un clic ouvre une nouvelle session avec les nouveaux réglages **avant** de fermer l'ancienne : la traduction n'est pas coupée. |
| **4** | Instructions de traduction | Cliquer pour déplier. Texte libre donné au moteur : contexte du majlis, nom de l'orateur, thème, termes arabes à garder tels quels (« Imam », « Ahl al-Bayt »…), style souhaité. Le badge indique « Par défaut » ou « Personnalisées ». Le bouton **Rétablir le texte par défaut** efface vos modifications. |

> ✍️ Les instructions par défaut sont déjà adaptées aux majlis. Pour une séance particulière, ajoutez simplement
> quelques lignes au début, par exemple : *« Majlis du 10 Mouharram, orateur : Maulana X, thème : la patience. »*

### Découpage des phrases (VAD)

Le moteur doit savoir quand une phrase est finie pour la traduire. La mention à droite du titre indique si un
changement s'applique **en direct** ou **au démarrage** de la session suivante.

| N° | Réglage | Rôle |
|---|---|---|
| **5** | Mode | **Sémantique** : le moteur attend la fin logique de la phrase. Traduction plus juste, recommandé. **Silence** : une phrase se termine après un court silence. Plus rapide, mais une phrase peut être coupée au milieu. |
| **6** | Silence (ms) | *Mode Silence et Gemini.* Durée de silence qui termine une phrase. Plus bas = plus réactif, mais plus de phrases coupées. 400 à 600 ms est un bon point de départ. |
| **7** | Préfixe (ms) | *Mode Silence et Gemini.* Son conservé juste avant le début détecté de la parole, pour ne pas perdre la première syllabe. |
| **M** | Coupe max (s) | *OpenAI Realtime.* Si l'orateur parle sans pause, la phrase est coupée au plus tard après cette durée (8 s par défaut, de 3 à 15 s, 0 = jamais). Dans les 3 dernières secondes, la coupe se fait au premier creux de voix pour ne pas trancher un mot. |
| **R** | Réactivité | *Mode Sémantique et Gemini.* Rapidité avec laquelle le moteur considère la phrase finie : Faible (attend plus, phrases plus longues), Moyenne, Élevée (par défaut), Auto. |

![Réactivité en mode sémantique](docs/captures/3b-reactivite.png)

### Micro et traitement audio

| N° | Réglage | Rôle |
|---|---|---|
| **8** | Microphone | Choix de l'entrée audio. **Rafraîchir** relit la liste après avoir branché un nouveau micro ou une carte son. Changer de micro pendant la séance se fait sans coupure. |
| **9** | Filtrage du navigateur | Annulation d'écho, réduction de bruit et gain automatique du navigateur. **À décocher si le son vient de la table de mixage**, car il est déjà propre et le filtrage le dégraderait. À laisser coché avec le micro de l'ordinateur. |
| **10** | Réduction bruit OpenAI | Filtrage appliqué par OpenAI : Aucune, Micro proche (micro-cravate, micro à main) ou Micro éloigné (micro d'ambiance, micro de l'ordinateur). |

### Prompteur et statistiques

| N° | Réglage | Rôle |
|---|---|---|
| **11** | Vitesse défilement | Vitesse à laquelle le texte remonte, de 0 (immobile) à 6. Même réglage que les flèches ← / → du clavier. |
| **12** | Rattrapage auto | Accélère le défilement quand la dernière phrase est sortie de l'écran par le bas. |
| **13** | Statistiques | Nombre de **phrases** traduites, phrases par **minute**, **latence** (délai entre la fin de la phrase et le début de sa traduction, OpenAI Realtime uniquement), voyant **parole** (vert quand le moteur entend quelqu'un parler, pour les moteurs qui le signalent) et barre de **niveau du micro**. |
| **14** | Historique complet | Toutes les phrases de la séance avec leur heure. **Exporter (TXT)** les télécharge à tout moment. |

---

## 7. Choisir son moteur

| Moteur | Instructions perso | Découpage | Réactivité | Coût indicatif |
|---|---|---|---|---|
| **OpenAI Translate** | ❌ | automatique | ⚡⚡ le plus rapide : traduit en continu, sans attendre la fin des phrases | ≈ 2 $/h |
| **OpenAI Realtime 2.1** *(recommandé)* | ✅ | Sémantique ou Silence, modifiable en direct | ⚡ une traduction par phrase | au volume (tokens) |
| **Gemini Live** | ✅ | Réactivité, silence et préfixe, appliqués au démarrage | ⚡ rapide | au volume (tokens) |

- **OpenAI Realtime 2.1** donne le meilleur résultat pour un majlis : il suit vos instructions (vocabulaire religieux,
  noms propres) et s'appuie sur les phrases précédentes pour garder la cohérence.
- **OpenAI Translate** est le plus rapide et le moins cher, mais il détecte la langue tout seul et ne peut pas être guidé.
- **Gemini Live** est une alternative si vous n'avez pas de clé OpenAI, ou si OpenAI est saturé.

**Séances longues.** Les sessions OpenAI sont limitées à 60 minutes : l'application en ouvre automatiquement une nouvelle
toutes les 55 minutes, sans coupure. Gemini reprend de lui-même sa session quand Google la renouvelle.
En cas de coupure Internet, l'application se reconnecte toute seule (pastille orange) et réessaie jusqu'à 8 fois.

---

## 8. Déroulé conseillé d'un majlis

**Avant (15 min avant le début)**
1. Brancher la sortie de la table de mixage sur l'ordinateur, lancer `npm start` et ouvrir le prompteur.
2. ⚙ → choisir le **Fournisseur**, la **Langue parlée** et le **Microphone**, et décocher **Filtrage du navigateur** si le son vient de la table.
3. Compléter les **Instructions** (orateur, thème).
4. Faire un essai : **Démarrer**, parler, vérifier que le voyant de niveau bouge et que le texte apparaît, puis **Arrêter**.
5. Régler la taille du texte, la largeur et le thème selon l'écran de projection, puis **✕ Masquer**.

**Pendant**
- Démarrer avec le bouton rond 🎤 au début du discours.
- Ajuster la vitesse de défilement avec les flèches ou le pointeur de diapo si besoin.
- Un réglage modifié en cours de route s'applique avec **↻ Appliquer maintenant**.

**Après**
- ⏹ Arrêter : le fichier `.txt` de la séance est téléchargé automatiquement (dossier *Téléchargements*).

---

## 9. Dépannage

| Problème | Solution |
|---|---|
| **« Serveur injoignable »** | Le terminal avec `npm start` a été fermé ou a planté : le relancer. |
| **Moteur grisé « clé manquante »** | Ajouter la clé correspondante dans `.env`, puis arrêter (Ctrl+C) et relancer `npm start`. |
| **Le micro n'est pas proposé / accès refusé** | Ouvrir la page via `localhost` (pas une adresse IP), autoriser le micro dans le navigateur (icône 🔒 à gauche de l'adresse), puis cliquer **Rafraîchir**. |
| **Le voyant de niveau reste gris** | Mauvais micro sélectionné, ou son coupé sur la table / la carte son. Vérifier aussi le micro dans les paramètres son de Windows. |
| **Le texte n'apparaît pas alors que le niveau bouge** | Vérifier la **Langue parlée**. En mode Silence, essayer un silence plus long. Regarder les messages d'erreur en bas à droite. |
| **« Limite de requêtes atteinte »** | Le compte n'a plus de crédits ou dépasse son quota : recharger le compte chez le fournisseur ou changer de moteur. |
| **Phrases coupées au milieu** | Passer le découpage en mode **Sémantique**, ou augmenter **Silence (ms)**. |
| **Gros blocs de traduction quand l'orateur parle vite** | Baisser **Coupe max (s)** (5 à 6 s), utiliser le bouton **✂ Couper** aux bons moments, ou passer à **OpenAI Translate**, qui traduit en continu. |
| **Traduction trop lente à apparaître** | Réactivité **Élevée**, ou essayer **OpenAI Translate**. |
| **Erreur de modèle Gemini** | Le nom du modèle a changé chez Google : modifier `GEMINI_MODEL` dans `.env` (voir la liste des modèles Live de Google). |
| **Port déjà utilisé** (`EADDRINUSE`) | Une autre copie tourne déjà, ou changer `PORT` dans `.env`. |

Pour plus de détails : touche **F12** dans le navigateur, onglet **Console**.

---

## 10. Pour les développeurs

```bash
npm run dev    # redémarre le serveur à chaque modification
npm test       # tests (node --test, sans dépendance)
```

Tests d'affichage sans micro : ouvrir `prompteur.html?debug`, puis dans la console :
```js
const id = transcript.begin(); transcript.set(id, "Phrase de test"); transcript.finalize(id);
```

Refaire les captures du README après un changement d'interface (serveur lancé, Edge ou Chrome installé) :
```bash
node docs/capture.mjs      # écrit dans docs/captures/
```

### Architecture

```
server/
  index.js     Express : pages, /api/config, /session/openai (échange SDP WebRTC)
  openai.js    sessions gpt-realtime-2.1 et gpt-realtime-translate
  gemini.js    relais WebSocket /gemini ⇄ Gemini Live (reprise de session automatique)
  prompt.js    instructions par défaut selon la langue
  settings.js  validation des réglages reçus du navigateur (voir js/shared/reglages.js)
public/
  prompteur.html, index.html, styles.css
  js/main.js              interface : panneau, statut, toasts, export
  js/seance.js            Séance : démarrage, reconnexion, renouvellement sans coupure
  js/reglages.js          réglages mémorisés et effet de chaque changement
  js/shared/              code commun navigateur/serveur (validation, VAD OpenAI)
  js/audio.js             micro unique + niveau + PCM 16 kHz (Gemini)
  js/pcm-worklet.js       conversion audio pour Gemini
  js/transcript.js        segments, découpage en phrases, prompteur, historique
  js/defilement.js        règles de défilement du prompteur
  js/providers/openai.js  OpenAI (WebRTC)
  js/providers/gemini.js  Gemini (WebSocket)
test/                     tests unitaires
docs/capture.mjs          refait les captures d'écran de ce README
docs/captures/            captures d'écran de ce README
```

Vocabulaire du projet : [GLOSSARY.md](GLOSSARY.md).

### Sécurité

- Les clés API restent sur le serveur, jamais envoyées au navigateur.
- Les appels venant d'un autre site web sont refusés (vérification de l'origine).
- `HOST=127.0.0.1` dans `.env` interdit tout accès depuis le réseau local.
