# Tuyauterie Pro 3D

Application **PWA mobile et APK Android** dédiée à la **tuyauterie industrielle** (normes européennes **EN 10220 / ISO 4200 / EN 10253**).  
Conçue pour une utilisation **100 % hors-ligne sur chantier** : développement de piquages, calcul de baïonnettes 2D/3D, visualisation 3D interactive et abaque des diamètres DN 10 à DN 1000.

---

## Fonctionnalités

### 1. Développement de piquage (gueule de loup)
- **Types pris en charge** : piquage droit ($90^\circ$), oblique ($15^\circ$ à $90^\circ$) et excentré ($d$ mm avec détection de débordement géométrique).
- **Choix atelier** :
  - Fibre tracée sur le piquage : `Ø Intérieur (ajusté)`, `Fibre neutre` ou `Ø Extérieur`.
  - Pose sur le collecteur : `Posé (Ø ext. collecteur)` ou `Pénétrant (Ø int. collecteur)`.
- **Relevé par génératrices** : `8`, `12`, `16`, `24` ou `36` divisions avec longueur d'arc, profondeur d'**entaille depuis le bout droit** et hauteur depuis la base.
- **Développé 2D & Gabarit 1:1** :
  - Bascule entre le gabarit à enrouler sur le **Tube Piquage** et le tracé d'ouverture **Trou Collecteur**.
  - Export **SVG échelle 1:1** (en millimètres avec règle témoin) et **Impression 1:1** (via navigateur ou boîte d'impression native Android).

### 2. Calcul de baïonnette (2D, 3D déportée & coudes bout à bout)
- **Quatre modes de calcul** :
  - *Angle des coudes imposé* ($\beta$, raccourcis `30°`, `45°`, `60°`, `90°` ou angle libre) avec manchette.
  - *Avancement longitudinal imposé* ($A$ en mm) avec calcul de l'angle $\beta$ et manchette.
  - *2 coudes bout à bout parallèles (1 seule soudure, sans tube)* : calcule directement l'angle $\beta$ à partir du déport $D$ quand il n'y a pas la place d'intercaler une manchette.
  - *Coude coupé + Coude 90° vertical bout à bout (1 seule soudure)* : deux orientations au choix — **Coude coupé ($\beta$) horizontal → Coude $90^\circ$ vertical** (par angle $\beta$ ou déport latéral $\Delta Y$), ou **Coude $90^\circ$ vertical → Coude coupé ($\beta$) pivoté 3D**.
- **Traçage coupe d'un coude 90° du commerce** : calcul automatique des longueurs d'arc **Extrados**, **Axe neutre** et **Intrados** (en mm) pour couper un coude $90^\circ$ à l'angle $\beta$.
- **Déports** :
  - **2D** : déport horizontal $\Delta Y$ ($\Delta Z = 0$).
  - **3D dans l'espace** : $\Delta Y$ + $\Delta Z$ avec calcul automatique du déport vrai $D = \sqrt{\Delta Y^2 + \Delta Z^2}$ et de l'angle de roulis $\gamma$.
- **Coudes & Soudure** : rayons **EN 10253** (`2D`, `3D`, `5D` ou rayon libre en mm) et prise en compte du jeu de soudure par joint.
- **Cotes de débit atelier** : longueur de **manchette à couper**, encombrement d'un coude ($k$), entraxe incliné ($E$), alerte si déport insuffisant et schéma 2D coté.

### 3. Vue 3D interactive (Three.js hors-ligne)
- Modélisation temps réel du collecteur, de la coupe exacte du piquage en gueule de loup et des baïonnettes avec bagues de soudure et guides d'axes.
- Navigation tactile (1 doigt : rotation, 2 doigts : zoom / déplacement) et souris.
- Vues prédéfinies (`Iso`, `Face`, `Dessus`, `Côté`) et options `Transparence`, `Filaire`, `Axes`.

### 4. Abaque des diamètres EN / ISO
- Gamme complète **DN 10 à DN 1000** : équivalent pouces, $\varnothing$ extérieur, séries d'épaisseurs (`Fine`, `Standard`, `Forte`), $\varnothing$ intérieur, circonférence, masse linéique acier (kg/m) et rayons de cintrage `2D / 3D / 5D`.
- Recherche instantanée par DN ou diamètre et boutons d'envoi direct vers **Collecteur**, **Piquage** ou **Baïonnette**.

---

## Structure du projet

```text
tuyauterie-pro/
├── index.html                        # Interface responsive mobile/desktop (PWA)
├── styles.css                        # Thème atelier sombre & mise en page responsive + impression 1:1
├── manifest.json                     # Manifeste PWA Android
├── sw.js                             # Service Worker (réseau d'abord + cache hors-ligne)
├── serve.ps1                         # Serveur HTTP local PowerShell (sans Node.js ni Python)
├── icons/                            # Icônes SVG et PNG (192x192, 512x512)
├── vendor/                           # Three.js r128 + OrbitControls embarqués localement
├── js/
│   ├── abaque-en.js                  # Base EN 10220 / EN 10253 (DN 10 à DN 1000)
│   ├── piping-math.js                # Moteur géométrique piquage, baïonnette et export SVG 1:1
│   ├── pattern2d.js                  # Rendu SVG 2D (développé piquage, trou collecteur, baïonnette)
│   ├── viewer3d.js                   # Scène 3D Three.js + maillages paramétriques
│   └── app.js                        # État, persistance localStorage et pont AndroidBridge
├── android-apk/                      # Wrapper Android Kotlin + WebViewAssetLoader
│   ├── build.gradle.kts
│   ├── settings.gradle.kts
│   └── app/
│       ├── build.gradle.kts
│       └── src/main/
│           ├── AndroidManifest.xml
│           ├── java/com/tuyauterie/pro3d/MainActivity.kt
│           └── res/                  # Thème sombre, icônes et FileProvider pour export SVG
└── .github/workflows/
    └── build-apk.yml                 # Workflow GitHub Actions de compilation automatique de l'APK
```

---

## Lancer l'application en local (Windows)

Aucune dépendance externe (`node`, `python`, `npm`) n'est requise :

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\serve.ps1 -Port 8765
```

Ouvre ensuite `http://localhost:8765/` dans un navigateur moderne (Chrome, Edge, Firefox).

---

## Installer sur Android

### Option A — Télécharger l'APK compilé via GitHub Actions (sans rien installer sur le PC)

1. Crée un dépôt sur **GitHub** (public ou privé) et envoie tout le contenu du dossier `tuyauterie-pro` sur la branche `main` *(en veillant à inclure `.github/workflows/build-apk.yml`)*.
2. Ouvre l'onglet **Actions** du dépôt GitHub → sélectionne le workflow **Build Android APK**.
3. À la fin du build (~2 min), télécharge l'artefact **`TuyauteriePro3D-APK`** qui contient **`TuyauteriePro3D.apk`**.
   - *Astuce* : en créant un tag Git `v1.0.0` (ou une Release), `TuyauteriePro3D.apk` est publié directement dans l'onglet **Releases** pour être téléchargé directement depuis le téléphone.
4. Ouvre `TuyauteriePro3D.apk` sur ton téléphone Android et autorise l'installation depuis cette source.

### Option B — Compiler l'APK en local (si Android SDK + JDK 17 + Gradle sont installés)

Copie les fichiers web dans `android-apk/app/src/main/assets/www/` puis compile :

```bash
mkdir -p android-apk/app/src/main/assets/www
cp index.html styles.css manifest.json sw.js android-apk/app/src/main/assets/www/
cp -r icons js vendor android-apk/app/src/main/assets/www/
cd android-apk
gradle assembleDebug
```

L'APK généré se trouve dans `android-apk/app/build/outputs/apk/debug/app-debug.apk`.

### Option C — Installer comme PWA depuis Chrome Android

Héberge les fichiers web sur un hébergement HTTPS (GitHub Pages, Netlify, etc.), ouvre l'URL dans **Chrome Android**, puis appuie sur **Installer** (ou menu `⋮` → *Ajouter à l'écran d'accueil*).
