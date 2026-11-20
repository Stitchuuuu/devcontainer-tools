# Pokopia Native et Recompia : diff Steam Deck, puis Steam Deck face au Mac

État au 20 novembre 2026. Comparaison des deux dernières versions de chaque
projet :

- **Pokopia Native** 1.6.6 → **1.6.7** (sortie le 20/11) ;
- **Recompia** 0.15.1 → **0.15.2** (sortie le 19/11).

Sources lues :

- **Pokopia Native** : les zips source 1.6.6 et 1.6.7, les AppImage et les zips
  Mac, et le site pokopia-native.vercel.app. Le dépôt GitHub de xFractals
  n'existe plus.
- **Recompia** : les paquets Linux x64 0.15.1 et 0.15.2, le paquet macOS arm64
  0.15.2, les notes de release et les issues de github.com/Dittobyte/Recompia.
  C'est l'ancien featureJosh/Recompia, renommé.

Rien n'a été exécuté. Toutes les infos viennent de ces fichiers : le jeu
lui-même n'a pas été testé. Retour à la veille : [NOTES.md](NOTES.md).

---

## 1. Deux projets, deux architectures

| | Pokopia Native 1.6.7 | Recompia 0.15.2 |
|---|---|---|
| Principe Linux | **Recompilation statique** arm64 → x86-64 avec LLVM, par un recompilateur maison sous MIT (nxload, nxanalyze, nxlift). Le résultat est un `game.so` chargé par `dlopen` dans le runtime `nxrt`. | **Recompilation statique** AArch64 → C++ (`nxrecomp`, Python, Capstone, sous GPL-3.0+), compilée chez le joueur avec `zig c++`. Le résultat est le binaire `pkp`, lié à `libpkp_rt.so`. |
| Services Switch (HLE) | Portés de nxnative | `nxrt` maison dans `libpkp_rt.so` (IPC, réseau, SSL…) |
| Rendu | NVN2 rejoué sur Vulkan 1.3, avec un thread de replay dédié | NVN → Vulkan 1.3 |
| Shaders | `ampere-lower` (extrait d'Eden-NS2, GPL-3.0) puis le traducteur Ryujinx et `nxshader`, vers SPIR-V. Les shaders créés en cours de partie (154 en 2.0.1) sont traduits **à la volée**. Liste de pipelines préchauffée au démarrage. | `spirv_harness` (.NET, Ryujinx.Graphics.Shader et un décodeur Ampere) vers SPIR-V : 99 012 blocs rangés dans des `.pack` zstd. Un « premier lancement caché » collecte les shaders créés en jeu, et Play les pré-traduit. |
| Ce qu'on fournit | Son propre dump (`exefs` + `romfs` de la mise à jour, ou un `.nup`), **aucune clé** | Un dump **déchiffré** en `base/` + `updates/`, `.nup` ou `.nx`, **aucune clé**. Le jeu de base seul est refusé. |
| Versions du jeu | **2.0.1** (v655360) et **1.0.5** (v327680) | **2.0.1** seulement (le README dit « 2.0.1a », c'est le même build-id) |
| DLC | Son propre dump de la RomFS du DLC (`import-dlc`, ou « Add my DLC ») | « Add DLC » à partir d'un `.nsp` déchiffré |
| Paquet Linux | Une AppImage de 213 Mo qui embarque Python, .NET et les outils. Au premier lancement, elle se décompresse dans `~/.local/share/pokopia-native/builder/<v>` (environ 1 Go). | Un `.tar.gz` de 148 Mo : launcher Tauri en AppImage plus le runtime. Le premier Set up télécharge Python 3.13 et Zig 0.17 (environ 100 Mo). |
| Build sur le Deck | 30 à 45 min | Lift, compilation et shaders : plusieurs dizaines de minutes ; environ 14 Go libres pendant Set up |
| Mises à jour | Mise à jour en un clic depuis l'app (depuis 1.5.0), avec retour arrière | **Update** remplace les fichiers du launcher (AppImage comprise) et redémarre, puis **Set up again** quand les points d'accroche changent |

Ce que les deux projets partagent :

- **Modtopia**, le chargeur de mods de Dittobyte.
- **Le relais en ligne** : les online rooms de Pokopia Native passent par le
  relais public de Recompia, et la 1.6.3 a ajouté le cross-play (sur Windows).
- **Le code** : aucun recompilateur partagé. Recompia crédite pokopia-native
  (MIT) dans ses licences, et Pokopia Native cite une « Recompia study » pour
  sa ligne de diagnostic perf.

---

## 2. Ce qui change entre les deux dernières versions, côté Steam Deck

### Pokopia Native 1.6.6 → 1.6.7

| Changement | Sur le Deck |
|---|---|
| **Écran partagé sous Linux** (`split.sh`, `splitsave.py`) : empilé, côte à côte ou sur deux écrans. Le joueur 2 peut jouer avec son propre profil, et chaque joueur peut avoir sa sortie audio. | **Desktop Mode seulement.** Gamescope n'affiche qu'une fenêtre, donc en Game Mode l'app grise le choix. Deux jeux prennent 10 à 11 Go de RAM ; la doc juge 16 Go trop juste, et rien n'a été mesuré sur un Deck. |
| **Caches de shaders des pilotes à 4 Go** (`MESA_SHADER_CACHE_MAX_SIZE=4G`, sauf si une valeur est déjà fixée, `play.sh:298`). À 1 Go, Mesa saturait et recompilait des shaders à chaque démarrage. | Moins de saccades : c'est le gain le plus concret. |
| Icônes de boutons Deck qui suivent l'inversion A/B ou ABXY faite dans Steam Input | Oui |
| « One controller only » : ignore les manettes virtuelles et de streaming | Utile quand Steam ajoute une manette virtuelle |
| **Correctif de la sauvegarde dans les Sparkling Skylands** (`hle_fs.c`) | Oui, toutes plateformes |
| Ligne `[perf]` toutes les 5 s dans le log : dit si c'est le GPU ou le CPU qui limite | Diagnostic |
| Fill the screen en 1.0.5 : point d'accroche corrigé | Oui, si tu joues en 1.0.5 |
| Setup allégé : les 127 profils d'autres jeux de nxnative sont retirés (environ 280 Mo) | L'AppImage passe de 250 à 213 Mo |
| Mods de triche marqués `cheat` : Community Achievements cesse alors de partager | Oui |
| Résolutions 5K, 8K ou taille libre ; réglage Brightness | Sans intérêt sur l'écran du Deck |

Côté Mac, **les deux `.app` ont exactement les mêmes CRC en 1.6.6 et 1.6.7** :
l'app est toujours celle de 1.6.2. Les zips diffèrent seulement par le nom du
dossier, trois tests et notes ajoutés, et `nxs2.py` (message clair si Python
est une build Intel lancée sous Rosetta).

### Recompia 0.15.1 → 0.15.2 (« Sloth Hotfix a2 »)

| Changement | Sur le Deck |
|---|---|
| **Cache de shaders Mesa à 4 Go** fixé par le launcher (#815) | Même correctif que Pokopia Native, sorti la veille |
| **Manette dans le launcher sous Linux** : LT et RT changent de jeu, Start lance Play | Utile en Game Mode |
| **HTTPS des mods réparé** quand le jeu part de l'AppImage : le `LD_LIBRARY_PATH` hérité chargeait une vieille libnghttp2 (#819). Exemple touché : Community Achievements. | Oui |
| **Sauvegarde rapide F5 corrigée** : elle ne sauvait que le sac, elle sauve maintenant l'île complète | Oui |
| **Co-op v2 piloté par l'hôte** : l'hôte fait les étapes de quête de tout le groupe (message réseau 24 `QuestFlagAsk`). Sont maintenant partagés : dialogues, scènes, quêtes du DLC, Pokédex, habitats, capacités, emotes, zones et bâtiments. Tous les joueurs doivent avoir la même version. | Oui, toujours expérimental |
| Nouveau launcher : rail de jeux à gauche, canaux Stable / Experimental, choix de version à côté de Play, Zonith intégré | Oui |
| Profileur et rapports de freeze qui fonctionnent sous Linux (#814) | Diagnostic |
| Technique : 1 midhook et 6 entryhooks de plus dans `main.sites` ; 132 points d'entrée « cloud island » ajoutés dans `config.py` ; changement correspondant dans `env.py`. D'où l'obligation de faire **Set up again**. | La build stable contient déjà le code des Cloud Islands, qui ne sont activées que dans `cloud-islands-alpha.1` |

Problème connu : un client 0.15.1 refusé par un hôte 0.15.2 voit « different
mods » au lieu de « another version ».

---

## 3. Pokopia Native face à Recompia sur le Steam Deck

| | Pokopia Native 1.6.7 | Recompia 0.15.2 |
|---|---|---|
| Lancement en Game Mode | « Add to Steam » ; l'app s'ouvre en plein écran et se pilote à la manette | Jeu non-Steam sans option de lancement ; le launcher se pilote à la manette depuis 0.15.2 |
| Réglages par défaut sur Deck | Détection du Deck (`SteamDeck=1` ou carte Jupiter/Galileo) → mode handheld, 1280x720, FXAA | Profil handheld : « Cap 30 » coché, rythme vsync automatique, « vblank lock » possible (par exemple 45 fps à 90 Hz) |
| Performances mesurées | Deck OLED en 1.4.1 : 19,1 ms médian en scène chargée (environ 52 fps). Limité par le CPU : thread du jeu en tête, GPU 13,1 ms. Les optimisations suivantes n'ont pas été remesurées sur un Deck. | README : 26 à 53 fps, mesures de joueurs. Limité par le GPU. Pas de mesure native récente (les 52 fps de moyenne datent de Proton, en 0.11). |
| Anti-aliasing et upscaling | SMAA ou FXAA, upscaler « sharp » | FSR 1, NIS, SMAA. **FSR 3 et DLSS : Windows seulement**, et de toute façon coupés partout (#53). |
| Fréquences | 30 / 40 / 45 / 50 / 60 / 120 / fréquence de l'écran. Au-delà de 60 : pas de gain sur le Deck, et certains rebords ne se grimpent plus. | Cap 30 ou 60, pacing sur la fréquence de l'écran |
| HDR | Expérimental, **jamais testé sur un Deck** | Auto sous gamescope (0.13.5) ; menus invisibles en HDR10 (#736) |
| Saccades de shaders | Traduction à la volée, préchauffage, « Prepare shaders before playing », cache Mesa 4 Go | Pré-traduction au Play, cache Mesa 4 Go ; saccades sous l'eau (#655) |
| Manettes | Steam Input, icônes Deck qui suivent l'inversion, gyro et pavé tactile, remappage | SDL3 : gyro, vibreur, Steam Controller ; pas d'icônes Steam Controller 2 (#504) |
| Écran partagé | **Oui** (Desktop Mode) | Non |
| Jeu en ligne | Link Play par IP (pas de découverte automatique sur le réseau local), code de room ; online rooms via le relais Recompia : code présent sous Linux mais doc « Windows » ; ouverture automatique de port compilée mais non testée | Link Play (relais public, LAN, Tailscale et ZeroTier détectés), **co-op v2** avec quêtes partagées (nouvelle sauvegarde obligatoire), Cloud Islands en alpha |
| Mods | Modtopia (Field of View et Community Achievements fournis) | Modtopia `.pkmod`, mods romfs, éditeur de sauvegarde **PokoHex** intégré |
| Sauvegardes | `~/.local/share/pokopia-native/<v>/save`, profils, dossier synchronisable, import et export | `save/` dans le dossier du jeu, import depuis Eden ou Ryujinx, backups |
| Version 1.0.5 du jeu | Oui | Non |
| Mise en veille et reprise | Ni documentée ni testée | Ni documentée ni testée en natif |
| Stockage | Environ 15 Go de build + environ 1 Go pour l'AppImage ; build possible sur la carte SD | Environ 14 Go pendant Set up, plus `build/` |

**En résumé sur Deck :**

- **Recompia** est le plus avancé en co-op en ligne : quêtes partagées, hôte
  qui fait autorité, Cloud Islands en alpha. Il a aussi PokoHex et HDR sous
  gamescope.
- **Pokopia Native** a l'écran partagé (en Desktop Mode), la prise en charge
  de la 1.0.5 et les meilleures mesures publiées sur Deck OLED.
- Les deux ont reçu le **même correctif du cache Mesa à 4 Go** cette semaine.
  Aucun des deux ne documente la mise en veille.

---

## 4. Steam Deck face au Mac natif

### Pokopia Native (Deck en 1.6.7, app Mac identique à 1.6.2)

| | Linux / Steam Deck | Mac |
|---|---|---|
| Moteur | Recompilé en x86-64, Vulkan | Code arm64 exécuté tel quel dans **nxnative** (`c1df4dd` + correctif Switch 2), NVN → **Metal** |
| Shaders | À la volée, préchauffage | **Tout traduit à l'avance** (4 012 programmes, environ 1 h au premier build). Les shaders créés en jeu ne peuvent pas être traduits à la volée : écran-titre noir au premier lancement, puis **Refresh the graphics** après chaque rebuild. |
| Résolution | 720p à 8K, ou taille libre | Pas de réglage : mode console docked ou handheld, et échelle de rendu si le profil du jeu la permet |
| AA / upscaling | SMAA, FXAA, « sharp » | Pas d'AA ; MetalFX |
| Fréquences | 30 à 120, ou fréquence de l'écran | 30 ou 60 |
| HDR / Fill the screen | Oui (expérimental) | Non |
| Réglages en jeu | F1 et app | F1 / ⌘, (clavier, manette, joueur 1, graphismes) et launcher |
| Manettes | Icônes Deck, gyro, pavé tactile, One controller only | Remappage et joueur 1 ; ni icônes ni gyro documentés |
| Link Play en LAN | Par IP seulement | **Découverte automatique** |
| Online rooms / cross-play Recompia | Code présent, doc « Windows » | Non |
| Écran partagé | Oui (Desktop Mode) | Non |
| Mods (Modtopia) | Oui | **Non** |
| Profils de sauvegarde | Oui | Non (« Bring my save » seulement) |
| DLC | Oui | Oui (l'app est reconditionnée) |
| Prérequis | CPU AVX2+FMA3, Vulkan 1.3, 16 Go de RAM, SteamOS 3.6+ | Apple silicon M1+, 16 Go recommandés (8 Go manque de mémoire graphique), Xcode 27 + Metal toolchain, Python 3.12+, .NET 10, environ 20 Go |
| Ouverture | AppImage (`--appimage-extract-and-run` sans FUSE) | Non signée et **non notarisable** (le hardened runtime interdit de mapper le code du jeu) : « Open Anyway » ou `xattr -dr com.apple.quarantine` |
| Bugs propres | HDR et Fill the screen jamais testés sur Deck | Trackpad bloqué par le rejet de paume |

### Recompia 0.15.2

| | Linux / Steam Deck | macOS arm64 |
|---|---|---|
| Statut | Natif et mûr, avec un mainteneur Linux dédié | Natif Apple silicon, « VERY EXPERIMENTAL » |
| Graphismes | Vulkan 1.3 du système (Mesa RADV) | Vulkan via **MoltenVK** (fourni) → Metal |
| Résolution | Libre, avec upscalers | Rendu à la résolution de la console puis mis à l'échelle (58 à 60 fps sur M3, d'après le changelog 0.12.0) |
| Upscalers | FSR 1, NIS, SMAA | Code présent, effet incertain ; **pas de MetalFX** (aucune trace dans `libpkp_rt.dylib`) |
| Mémoire | — | `guest_segment.py` réserve un segment Mach-O de 72 Gio pour l'espace d'adresses du jeu, avant que l'allocateur de macOS 15+ ne le prenne |
| Launcher | AppImage, manette, Add to Steam, Zonith, cache Mesa 4 Go | Binaire natif non notarisé ; Zonith « pas proposé sur macOS » d'après le README du launcher ; manette dans le launcher non documentée |
| Co-op / mods / PokoHex | Oui | Oui en principe (même runtime) ; Cloud Islands non testé sur Mac |
| Bugs propres | Craquements audio sur ARM64 (#839), reset GPU sur Legion Go S (#405) | Lumières stroboscopiques après le choix de la langue (#770, M2 8 Go), manette 8BitDo Bluetooth non détectée (#728), les deux cinématiques ne se lancent pas |

**Pour le Mac**, les deux projets sont à l'opposé :

- **Pokopia Native** exécute le code arm64 tel quel, sans recompiler, grâce à
  nxnative et Metal. Il traduit tous les shaders à l'avance, mais il n'a ni
  mods ni réglage de résolution.
- **Recompia** recompile tout et passe par MoltenVK. Il garde les mods, le
  co-op et PokoHex, mais reste très expérimental sur Mac et a des bugs propres
  au Mac.

**Sur le Deck**, les deux projets sont natifs Linux et au même niveau de
maturité. Le choix se fait sur les fonctions : co-op en ligne pour Recompia,
écran partagé et version 1.0.5 du jeu pour Pokopia Native.

---

## Incohérences relevées dans les docs

- **Pokopia Native 1.6.7** :
  - `PLAYING-TOGETHER.md` dit l'écran partagé « Windows only », alors que la
    1.6.7 l'apporte sous Linux. Le même fichier et `MAC.md` parlent encore de
    « Linux beta ».
  - `MAC.md` dit à un endroit que la fenêtre de réglages en jeu n'existe pas
    sur Mac, et la décrit quelques lignes plus haut.
- **Recompia 0.15.2** :
  - `launcher/README.md` parle encore de `pkp.exe` sous Proton.
  - Le README dit « 2.0.1a » et `dump_hashes.json` dit « 2.0.1 » : c'est le
    même build.
