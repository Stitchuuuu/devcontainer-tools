# DeepSeek V4.1 Flash-1017 sur le Mac Studio — mémoire, installation, essai

État au 30 novembre 2026. Ce document détaille un seul modèle de la sélection
de [modeles.md](modeles.md) : ce qu'il occupe en mémoire, ce qui se réduit,
ce qu'on peut faire tourner à côté, comment l'installer et comment l'essayer
depuis Claude Code. Rien n'a encore tourné sur la machine.

Chaque chiffre porte sa provenance : **lu** (relu à la source),
**calculé** (à partir des fichiers du modèle), **rapporté** (source
secondaire, non relue). Les sources sont en fin de document.

## 1. En bref

- **Il tient en environ 300 Go, pas 432.** Un tiers du modèle est une table
  de consultation (Engram) conçue pour rester hors de la mémoire du GPU.
  Laissée sur le SSD, elle libère environ 120 à 200 Go selon la compression.
  Une mesure publiée sur un M3 Ultra de 512 Go donne un pic de 297 Go.
- **La mémoire de travail des conversations est presque nulle** : environ
  3 Go pour un million de jetons de contexte. C'est son vrai point fort.
- **Il lit les images** (graphiques, captures, documents scannés).
- **Il reste moins bon que GLM-5.3-Flash pour le code** sur la seule mesure
  indépendante : 31,8 % contre 37,4 %.
- **Installation conseillée : Ollama d'abord**, avec le tronc 4 bits
  d'Unsloth et la table en 6 bits lue sur le SSD, importés à la main. Il
  fait tourner le même moteur que llama.cpp, et apporte une adresse unique
  pour plusieurs modèles. Un test de dix minutes confirme les 300 Go
  (section 5). En cas d'échec, llama.cpp lancé à la main reprend les mêmes
  fichiers. oMLX, le plus rapide mesuré, vient en dernier : il est jeune, et
  ce mode a fait planter des Mac jusqu'au 28 novembre.
- **Essai depuis Claude Code** : un dossier de configuration séparé et un
  alias, sans toucher à l'abonnement (section 6).

## 2. Ce qui occupe la mémoire

Le modèle d'origine pèse 510,3 Go (**lu**, liste des fichiers). Ses poids
sont déjà compressés par l'éditeur : 4 bits pour les experts, 8 bits pour le
reste. Répartition par partie (**calculé** à partir de l'index des fichiers) :

| Partie | Taille d'origine | Rôle | Réductible ? |
| --- | --- | --- | --- |
| Tronc (couches, experts, attention) | 295,7 Go | le modèle lui-même | peu : les experts sont déjà en 4 bits |
| Tables Engram (couches 1 et 14) | 203,1 Go | consultation de suites de mots, adresses connues à l'avance | **oui** : sur le SSD, ou recompressées en 4 bits (environ 105 Go) |
| Têtes de prédiction anticipée (DSpark) | 7,9 Go | accélèrent la génération | oui, on peut s'en passer au prix de la vitesse |
| Entrée et sortie du vocabulaire | 2,6 Go | | non |
| Lecture d'images | 1,0 Go | encodeur visuel | oui, mais le gain est négligeable |

Le chiffre de 203 Go relevé dans [modeles.md](modeles.md) était donc la taille
d'origine des tables, pas leur taille en 4 bits.

**Les tables Engram.** L'article de DeepSeek les décrit comme faites pour
être lues depuis une mémoire plus lente que celle du GPU : leurs adresses
dépendent uniquement du texte, si bien qu'on peut les charger à l'avance.
L'éditeur mesure moins de 3 % de perte pour une table de 100 milliards de
paramètres déportée (**lu**). Sur un Mac, la mémoire est commune au processeur
et au GPU : déporter la table ne libère de la place que si elle reste **sur
le SSD**, lue à la demande. macOS garde en mémoire les lignes les plus
utilisées tant qu'il y a de la place, et les relâche quand un autre programme
en a besoin.

**La mémoire de travail par conversation** (**calculé** à partir de la
configuration). L'attention combine une fenêtre glissante de 128 jetons et
une mémoire compressée partagée entre couches :

| Contexte | Mémoire de travail (format par défaut) | Format optimisé décrit par DeepSeek |
| --- | --- | --- |
| 32 000 jetons | 0,1 Go | 0,03 Go |
| 128 000 jetons | 0,4 Go | 0,12 Go |
| 1 million de jetons | 3,4 Go | 0,9 Go |

Ces chiffres ne comptent pas les tampons de calcul du serveur, qui
s'ajoutent. Huit conversations à 128 000 jetons tiennent néanmoins dans
quelques gigaoctets. Pour comparaison, la plupart des modèles demandent des
dizaines de gigaoctets pour le même contexte.

## 3. Les voies pour le faire tenir en 300 Go

Tenir en 300 Go demande un serveur qui laisse les tables Engram sur le SSD.
Relevé du 30 novembre 2026 :

| Serveur | Maturité | Tables sur le SSD | Mesuré sur Mac 512 Go | Images | Interface pour Claude Code | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| **llama.cpp officiel** (v1.1.0 du 26 novembre) | depuis 2023, 137 000 étoiles, organisation | **oui** : `--ple` charge la table depuis un fichier à part, lue à la demande (**lu**) | non, aucune mesure trouvée | oui, avec le fichier visuel de ggml-org (compatibilité à vérifier) | oui (`/v1/messages`) | **repli** : mêmes fichiers qu'Ollama, tous les réglages à la main |
| **oMLX** (0.8.4) | 9 mois, un mainteneur principal | oui, réglage à activer : désactivé par défaut sur 512 Go (**lu**) | oui : 297 Go, 38 jetons/s | oui | oui | le plus rapide mesuré ; plantages du Mac dans ce mode corrigés seulement en version de développement |
| Ollama (0.40.19) | depuis 2023, entreprise | **probablement**, par import manuel : il lance en interne le serveur de llama.cpp (version b12734), qui lit les tables à la demande (**lu** dans son code). Les versions toutes prêtes de la communauté chargent tout (414 Go) | non | non vérifié pour l'import | oui, mais **sans clé d'accès** | même moteur que llama.cpp, avec une couche de plus ; à mesurer |
| mlx-vlm (0.7.4 et plus) | depuis 2024, 6 000 étoiles | oui, par défaut (**rapporté**) | 17 jetons/s, mesuré avant l'ajout du déport | oui | oui | lent |
| exo | projet établi | oui, par lecture directe des fichiers (**lu**) | oui : environ 300 Go chargés, 18 jetons/s, pic 339 Go | non précisé | non vérifié | lent |
| DwarfStar (ds4, antirez) | 24 500 étoiles, se dit « bêta » | oui, toujours (**lu**) | non | la version 1017 demande une variante tenue par une seule personne | annoncée | trop jeune |
| gbx_lm (GreenBitAI) | **programme fermé**, licence non précisée | oui | oui : 306 Go, 22,5 jetons/s, jusqu'à 46 avec ses têtes de prédiction | non précisé | oui | **exclu** : un programme fermé n'a pas sa place sur la machine médicale |

**Peut-on supprimer les tables ?** Non. Sans elles, le modèle perd
l'essentiel de ses connaissances factuelles : 36,8 points sur un test de
questions factuelles (PopQA) selon une étude, et seulement 29 à 44 % des
connaissances conservées selon l'article Engram (**rapporté**).

**Les recompresser et tout garder en mémoire ?** C'est possible, mais sans
intérêt ici : environ 400 Go en mémoire, plus que les 300 Go avec les tables
sur le SSD. Pour la qualité, une mesure indique que des tables en 6 bits sont
indiscernables de l'original, alors qu'en 4 bits les réponses s'en écartent
de 7 % de plus (**rapporté**, sur un autre moteur).

**llama.cpp en détail** (**lu** sur ses pages, sauf mention) :

- La version 4 bits d'Unsloth range la table dans un fichier à part. On
  télécharge le tronc sans ce fichier (environ 298 Go), puis une table au
  choix : 111, 135, 161 ou 203 Go, en 4, 5, 6 ou 8 bits.
- **Prendre la table en 6 bits (Q6_K, 161 Go), jamais celle en 8 bits
  (MXFP8).** llama.cpp lit mal cette dernière depuis le 9 novembre : les
  réponses sont fausses, sans aucune erreur affichée. Le correctif est
  proposé depuis le 29 novembre, mais pas encore intégré.
- **Un bug touche le cache des conversations** : quand le serveur réutilise
  le début d'une conversation déjà lue, un jeton de la réponse peut être
  corrompu. C'est exactement ce que fait Claude Code à chaque tour. Le
  ticket est toujours ouvert, mais un utilisateur le dit corrigé depuis la
  version b12375 du 14 novembre, que la v1.1.0 devrait inclure. À tester en
  premier (section 7).
- L'option `--lazy-mode` lit à la demande sur le disque tout bloc de plus de
  4 Go, au lieu de le garder en mémoire. Elle est active par défaut.

**oMLX en détail** (**lu** sur ses pages) :

- **Les 432 « tickets ouverts » sont en fait 235 tickets et 197
  propositions de code.** 9,4 % de ses tickets restent ouverts, contre 6,5 %
  pour llama.cpp et 23 % pour Ollama. Les bugs y sont corrigés vite, souvent
  en quelques jours.
- **Il change très vite** : environ neuf versions par mois, avec des
  régressions d'une version à l'autre. Le mainteneur principal a écrit 61 %
  du code. Aucune entreprise ne le porte.
- **Sur 512 Go, il garde les tables en mémoire par défaut** (432 Go). Il faut
  activer le réglage `deepseek_v41_engram_ssd_offload` du modèle pour les
  laisser sur le SSD.
- **Ce mode a fait planter des Mac** de 256 Go : jusqu'à 12 redémarrages
  forcés en 4 jours pour un utilisateur. Le correctif est dans la version de
  développement 0.8.5.dev1 du 28 novembre, pas encore dans une version
  stable.
- Tout le code propre à DeepSeek V4.1 (une quarantaine de modules) est écrit
  par oMLX, pas par Apple. Le risque est donc dans oMLX lui-même.
- Son interface d'administration affiche la clé d'accès en clair. Il faut une
  session d'administration pour la voir, mais c'est à savoir sur une machine
  médicale.

**Ce que je conseille.** Ollama d'abord, pour trois raisons :

- **Une seule adresse pour plusieurs modèles.** Le client choisit le modèle
  par son nom, et Ollama charge et décharge selon la demande.
- **D'autres moteurs sans rien changer côté client.** Son moteur MLX gère
  déjà d'autres modèles, et son code pour DeepSeek V4.1 sur MLX est en
  préparation.
- **Un seul point d'entrée à protéger** : une passerelle avec clé devant le
  serveur (Caddy, déjà prévu dans [roles-et-acces.md](roles-et-acces.md))
  sert à tous les modèles.

Trois conditions :

- **Le test de la section 5 doit passer** : environ 300 Go en mémoire.
  Sinon, llama.cpp lancé à la main reprend les mêmes fichiers.
- **Une instance d'Ollama par zone, jamais une pour les deux.** Les zones
  médicale et code ont chacune leur serveur, leur compte et leur cage
  ([analyse-securite.md](analyse-securite.md)). Une adresse unique, oui,
  mais à l'intérieur d'une zone.
- **Surveiller le chargement de plusieurs modèles.** Ollama estime la place
  d'un modèle d'après la taille de ses fichiers, tables comprises : environ
  460 Go pour DeepSeek, bien plus que les 300 Go réellement occupés. Il
  pourrait donc décharger un autre modèle en croyant manquer de place
  (déduit de son code, à vérifier lors de l'essai).

oMLX ensuite, dans une version figée et sans mise à jour automatique, une
fois la 0.8.5 publiée en version stable.

## 4. Ce qu'on peut faire avec les 512 Go

Avec les tables sur le SSD, il reste environ 200 Go au total. Il en reste
environ 80 sous la limite que macOS accorde par défaut au GPU (384 Go).

| Combinaison | Mémoire des modèles | Sous la limite par défaut ? | Pour quoi |
| --- | --- | --- | --- |
| DeepSeek seul | environ 300 Go | oui | code, lecture d'images, très longs documents |
| DeepSeek + DeepSeek-OCR-2 (3 Md) + modèles de RAG | environ 320 Go | oui | idem, avec la lecture des scans et la recherche dans un corpus |
| DeepSeek + Mistral Medium 3.5 (médical en français) | environ 380 Go | non, limite à relever vers 460 Go | les deux usages, avec peu de marge pour le cache des tables |
| **Pour comparer** : GLM-5.3-Flash + Mistral Medium 3.5 | environ 325 Go | oui | la combinaison de départ de [modeles.md](modeles.md) |

**Lire un scan : lui, ou DeepSeek-OCR-2 ?** DeepSeek V4.1 Flash lit
lui-même une page scannée, convertie en image (il ne prend pas les PDF
directement). Sa configuration plafonne chaque image à 1 024 jetons (**lu**),
ce qui peut perdre les petits caractères d'une page A4 dense. Sa fiche ne
publie aucun score de lecture de documents, seulement des scores sur des
graphiques et des énigmes visuelles. DeepSeek-OCR-2 (3 Md) est fait pour
transcrire des pages entières, mise en page comprise, et traite un lot de
documents bien plus vite. Le partage proposé : OCR-2 transcrit les lots,
V4.1 Flash lit les quelques pages où il faut comprendre un tableau ou un
graphique. Aucun des deux n'a été mesuré sur des documents en français.

Plus la mémoire libre est faible, plus les tables Engram sont relues sur le
SSD. Aucune mesure ne dit à partir de quand cela ralentit la génération.

**Débits relevés.**

| Machine | Version | Contexte | Lecture du texte (jetons/s) | Génération (jetons/s) | Pic de mémoire | Provenance |
| --- | --- | --- | --- | --- | --- | --- |
| M3 Ultra 80 cœurs, 512 Go | MXFP4, oMLX 0.7.3 | 128 000 | 470 | 38,3 | 297 Go | **lu** |
| M5 Ultra 64 cœurs, 256 Go | 2 bits, oMLX 0.7.4 | 32 000 | 2 435 | 81,4 | 184 Go | rapporté |
| M5 Ultra, 512 Go | oQ4e-mtp | non précisé | environ 1 100 | 54 | non précisé | rapporté |
| M3 Ultra, 512 Go | gbx_lm (exclu, voir section 3) | 3 700 à 31 000 | non précisé | 22,5 (environ 42 avec ses têtes de prédiction) | 306 Go | **lu** |
| M3 Ultra, 512 Go | exo | 16 000 | 204 | 17,9 | 342 Go | **lu** |
| M3 Ultra, 512 Go | llama.cpp modifié (ds4-metal) | 8 000 | non précisé | 37,6 | 278 Go | rapporté |

Avec Claude Code, la première requête envoie environ 33 000 jetons
d'instructions. À 1 100 jetons/s, la première réponse arrive au bout d'une
trentaine de secondes ; les suivantes vont plus vite si le serveur garde ce
début en cache. Lire un document de 128 000 jetons prend entre deux et cinq
minutes.

## 5. Installation (sur le Mac Studio)

Toutes les commandes se tapent dans le Terminal du Mac Studio, par le partage
d'écran. Rien ne demande Homebrew.

**Qui fait quoi.** Ollama est le serveur qu'on installe et qu'on utilise.
Pour les fichiers GGUF, il ne calcule rien lui-même : il lance en coulisse
`llama-server`, le serveur de llama.cpp. C'est pour cela que ce nom apparaît
dans le Moniteur d'activité et dans les journaux d'Ollama. Lancer
`llama-server` à la main (5.4) n'est qu'un repli, si l'import dans Ollama
échoue.

Pour un modèle ordinaire, `ollama pull <modèle>` suffit. DeepSeek V4.1 Flash
demande un import manuel (5.2 et 5.3) : aucune version officielle n'existe en
local chez Ollama, ses fichiers sont découpés, et il faut empêcher Ollama de
charger les tables en mémoire.

Prévoir environ 920 Go libres sur le SSD : 460 Go de fichiers téléchargés
(`/Volumes/Models/sources`), autant pour la copie qu'en fait Ollama
(`/Volumes/Models/ollama`). Les fichiers téléchargés peuvent
être supprimés après l'import, sauf si on veut garder le repli 5.4.

### 5.1 Les outils et l'emplacement des modèles

**Un volume à part pour les modèles, plutôt que le dossier de
l'utilisateur.** Les modèles ne dépendent ainsi d'aucun compte : on peut
changer d'utilisateur, ou faire tourner les serveurs sous des comptes de
service (un par zone), sans rien déplacer. Un volume APFS partage l'espace du
SSD, sans partitionnement ni taille fixe, et s'efface indépendamment du
reste. Il ne doit contenir que des modèles, jamais de données patients.

```
diskutil info / | grep "APFS Container"
```

La réponse donne le conteneur, par exemple `disk3`. Puis, avec ce nom :

```
sudo diskutil apfs addVolume disk3 APFS Models -quota 1200g
sudo diskutil enableOwnership /Volumes/Models
sudo mdutil -i off /Volumes/Models
sudo tmutil addexclusion -p /Volumes/Models
sudo mkdir -p /Volumes/Models/ollama /Volumes/Models/sources
sudo chown -R "$(whoami)" /Volumes/Models/ollama /Volumes/Models/sources
```

- `-quota 1200g` : les modèles ne peuvent pas dépasser 1,2 To, pour ne
  jamais remplir le disque au détriment du système et des futurs volumes
  (patients, machine virtuelle).
- `enableOwnership` : les droits des fichiers comptent sur ce volume
  (macOS les ignore par défaut sur un volume ajouté).
- `mdutil -i off` : Spotlight n'indexe pas des centaines de Go de poids.
- `tmutil addexclusion` : Time Machine ne les sauvegarde pas ; ils se
  retéléchargent.
- `ollama` reçoit les modèles d'Ollama, `sources` les fichiers téléchargés
  à la main.

**Python et l'outil de téléchargement de Hugging Face, par uv.** Le Python
fourni par macOS est en 3.9 ; l'installateur officiel de `hf` demande 3.10 ou
plus et s'arrête sur `Python 3.10+ is required`. uv installe un Python
récent à côté de celui du système, sans droits administrateur :

```
curl -LsSf https://astral.sh/uv/install.sh | sh
uv python install 3.13
uvx hf --help
```

Ouvrir un nouveau Terminal après la première ligne. 3.13 plutôt que 3.14 :
c'est la plus récente qu'acceptent encore certains outils (oMLX : 3.11 à
3.13).

**Ollama.** Télécharger <https://ollama.com/download/Ollama.dmg>, l'ouvrir et
glisser Ollama dans Applications (macOS 14 ou plus récent). Au premier
lancement, accepter qu'elle installe la commande `ollama`. Vérifier :

```
ollama --version
```

Il faut 0.40.19 ou plus.

**Faire tourner Ollama comme un service, pas comme une application.**
L'application lance son serveur avec le dossier par défaut
(`~/.ollama/models`) : `launchctl setenv OLLAMA_MODELS …` n'a pas été pris
en compte lors du premier essai (voir le journal). On lance donc le serveur
d'Ollama par launchd, le gestionnaire de services de macOS, avec ses
réglages écrits dans un fichier. L'application reste installée pour la
commande `ollama`, mais ne s'ouvre plus.

1. Quitter l'application (icône du lama > Quit Ollama) et la retirer de
   l'ouverture de session (Réglages système > Général > Ouverture). Vérifier
   que plus rien ne tourne : `pgrep -l ollama` ne doit rien afficher.
2. Écrire le fichier du service :

```
mkdir -p ~/Library/LaunchAgents ~/.ollama/logs
cat > ~/Library/LaunchAgents/local.ollama.serve.plist <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>local.ollama.serve</string>
  <key>ProgramArguments</key>
  <array>
    <string>/Applications/Ollama.app/Contents/Resources/ollama</string>
    <string>serve</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>OLLAMA_MODELS</key><string>/Volumes/Models/ollama</string>
    <key>OLLAMA_HOST</key><string>127.0.0.1:11434</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$HOME/.ollama/logs/serve.log</string>
  <key>StandardErrorPath</key><string>$HOME/.ollama/logs/serve.log</string>
</dict>
</plist>
EOF
plutil -lint ~/Library/LaunchAgents/local.ollama.serve.plist
```

3. Le démarrer :

```
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/local.ollama.serve.plist
```

4. Vérifier :

```
curl -s http://127.0.0.1:11434/api/version
grep -o 'OLLAMA_MODELS:[^ ]*' ~/.ollama/logs/serve.log | tail -1
```

La première commande renvoie la version, la seconde
`OLLAMA_MODELS:/Volumes/Models/ollama`.

Ce que fait le fichier :

- `ProgramArguments` : le serveur d'Ollama, pris dans l'application.
- `EnvironmentVariables` : le dossier des modèles, et l'écoute sur le Mac
  Studio seul (le tunnel SSH y arrive).
- `RunAtLoad` et `KeepAlive` : démarré à l'ouverture de session, relancé
  s'il s'arrête.
- Journal dans `~/.ollama/logs/serve.log`.

L'application ne s'ouvrant plus, elle ne se met plus à jour seule : la
version reste figée, ce qui est voulu sur cette machine. Pour mettre à jour,
installer la nouvelle application, puis
`launchctl kickstart -k gui/$(id -u)/local.ollama.serve`.

**Gérer le service et être prévenu.** Le script
[scripts/studio.sh](scripts/studio.sh) vérifie tout : le volume `Models`
monté, le service chargé, Ollama qui répond, ses modèles sur le volume, le
port 11434 tenu par le service et pas par un serveur que l'application aurait
lancé elle-même, FileVault actif. Depuis le MacBook, dans `.devcontainer/` :

| Commande | Effet |
| --- | --- |
| `wtf studio status` | toutes les vérifications, `[ok]` ou `[!!]` ligne par ligne |
| `wtf studio restart` | redémarre le serveur d'Ollama, puis vérifie |
| `wtf studio logs` | dernières lignes du journal d'Ollama (`wtf studio logs 200` pour plus) |
| `wtf studio install-check` | installe le script sur le Mac Studio et le lance à chaque ouverture de session : notification « Ollama prêt » si tout va bien, fenêtre d'alerte sinon (détail dans `~/Library/Logs/studio-check.log`) |

**Un menu dans la barre des menus du Mac Studio.** `install-check` écrit
aussi un module pour SwiftBar (gratuit, licence MIT, macOS 12 ou plus
récent), qui affiche « Ollama » avec une coche ou un triangle d'alerte,
rafraîchi chaque minute. Son menu donne le détail des vérifications,
Redémarrer, Arrêter et Démarrer Ollama, le journal (dans Console), le
dossier des modèles et la liste des modèles installés. Installer SwiftBar
une fois : télécharger
<https://github.com/swiftbar/SwiftBar/releases/download/v2.1.1/SwiftBar.v2.1.1.b597.zip>
(v2.1.1, août 2026), décompresser, glisser SwiftBar dans Applications, le
lancer, et choisir le dossier `~/SwiftBar` quand il demande le dossier des
modules.

Le redémarrage arrête le serveur, et launchd en relance un aussitôt
(`KeepAlive`). Il marche donc aussi par SSH, d'où launchd n'est pas
accessible.

**L'application et le service ensemble.** L'application peut rester
installée, et même ouverte comme simple fenêtre de discussion, tant que le
port 11434 est tenu par le service. Si elle démarre son propre serveur, celui-ci
ignore les réglages du service (et range les modèles dans le dossier de
l'utilisateur). `wtf studio status` le détecte : la ligne du port passe en
`[!!]`. Comment l'application se comporte quand le service tourne déjà n'est
pas documenté : à vérifier une fois en l'ouvrant, puis `wtf studio status`.

**Tout démarre sans redémarrer le Mac.** `launchctl bootstrap` lance le
service tout de suite ; la vérification et le menu aussi, quand on les
installe depuis le Terminal du Mac Studio. Par SSH, launchd n'est pas
accessible : `install-check` pose alors les fichiers, et on lance une fois
`~/.local/share/studio/studio.sh notify` dans le Terminal du Mac Studio pour
voir la notification.

**Après un redémarrage, rien ne tourne avant une ouverture de session.** Le
service et la vérification sont des services de session (LaunchAgents) :
ils démarrent quand l'utilisateur ouvre sa session, ce que FileVault impose
de toute façon au démarrage. L'installation définitive en fera des services
système (LaunchDaemons) sous un compte dédié par zone ; avec
`sudo fdesetup authrestart`, un redémarrage planifié déverrouille alors le
disque sans saisie, et les services repartent sans ouverture de session.

### 5.2 Les fichiers du modèle

**Le tronc en 4 bits, sans sa table d'origine en 8 bits** (le fichier
`00008`, 203 Go, que llama.cpp lit mal) :

```
uvx hf download unsloth/DeepSeek-V4.1-Flash-1017-GGUF --include "UD-Q4_K_XL/*" --exclude "*00008-of-00009*" --local-dir /Volumes/Models/sources/ds41
```

**La table en 6 bits** (161 Go) et le petit script qui l'adapte :

```
uvx hf download unsloth/DeepSeek-V4.1-Flash-1017-GGUF --include "engram/*Q6_K*" --include "engram/set_split.py" --local-dir /Volumes/Models/sources/ds41
```

**Mettre la table à la place du fichier `00008`.** Le script corrige son
en-tête (« fichier 8 sur 9 »), puis on la renomme :

```
cd /Volumes/Models/sources/ds41
uv run --python 3.13 python engram/set_split.py engram/DeepSeek-V4.1-Flash-1017-engram-Q6_K.gguf_file 8 9
mv engram/DeepSeek-V4.1-Flash-1017-engram-Q6_K.gguf_file UD-Q4_K_XL/DeepSeek-V4.1-Flash-1017-UD-Q4_K_XL-00008-of-00009.gguf
```

### 5.3 L'import dans Ollama et le test des 300 Go

Créer `/Volumes/Models/sources/ds41/Modelfile` :

```
FROM ./UD-Q4_K_XL/DeepSeek-V4.1-Flash-1017-UD-Q4_K_XL-*.gguf
PARAMETER use_mmap true
PARAMETER num_ctx 131072
PARAMETER temperature 1.0
PARAMETER top_p 1.0
```

- `use_mmap true` empêche Ollama de tout charger en mémoire (section 3,
  piège n° 1).
- `num_ctx 131072` : 128 000 jetons de contexte, largement de quoi
  commencer.
- `temperature` et `top_p` : les réglages conseillés par Unsloth.

Importer :

```
ollama create deepseek-v41-flash -f /Volumes/Models/sources/ds41/Modelfile
```

Si la réponse est `invalid split file idx`, l'en-tête de la table n'a pas
été corrigé (5.2).

**Le test qui tranche** (dix minutes) :

```
ollama run deepseek-v41-flash "Bonjour"
grep -i "disabling mmap" ~/.ollama/logs/serve.log
```

1. La commande `grep` ne doit **rien** afficher. Si elle affiche une ligne,
   Ollama a tout chargé en mémoire.
2. Dans le Moniteur d'activité, onglet Mémoire, le processus `llama-server`
   (lancé par Ollama) doit occuper **environ 300 Go**. Vers 460 Go, la table
   est en mémoire. La table lue sur le SSD apparaît aussi dans la mémoire
   « mise en cache » de macOS : c'est normal, macOS la relâche quand un autre
   programme en a besoin.
3. Le cache des conversations se teste ensuite (section 7, étape 0).

Si les deux premiers points passent, l'installation est faite. La lecture
d'images n'est pas couverte par cet import.

### 5.4 Repli : llama.cpp lancé à la main

Seulement si 5.3 échoue. Mêmes fichiers, sauf que llama.cpp sait charger la
table à part (`--ple`) et peut lire les images.

Récupérer la version précompilée pour Mac sur GitHub. Les versions sont
numérotées (b12859 le 30 novembre) ; en prendre une récente, au moins b12375
pour la correction du bug de cache :

```
mkdir -p ~/llama.cpp
cd ~/llama.cpp
curl -LO https://github.com/ggml-org/llama.cpp/releases/download/b12859/llama-b12859-bin-macos-arm64.tar.gz
tar -xzf llama-b12859-bin-macos-arm64.tar.gz
find ~/llama.cpp -name llama-server
```

La dernière commande donne le chemin de `llama-server`.

Ajouter le fichier de lecture d'images de ggml-org (environ 1 Go ; sa
compatibilité avec les fichiers d'Unsloth n'est pas vérifiée, relancer sans
`--mmproj` si le serveur refuse de démarrer) :

```
uvx hf download ggml-org/DeepSeek-V4.1-Flash-1017-GGUF --include "*mmproj*" --local-dir /Volumes/Models/sources/ds41
```

Lancer le serveur. Il écoute sur le Mac Studio seul, port 11434, à la place
d'Ollama qu'il faut quitter avant : le tunnel `wtf studio tunnel` et
`claude-ll` fonctionnent alors sans changement. `-m` reçoit le premier
fichier du dossier `UD-Q4_K_XL` ; les autres, table comprise, sont trouvés
tout seuls.

```
<chemin-de-llama-server> -m /Volumes/Models/sources/ds41/UD-Q4_K_XL/DeepSeek-V4.1-Flash-1017-UD-Q4_K_XL-00001-of-00009.gguf --mmproj /Volumes/Models/sources/ds41/<fichier-mmproj> --host 127.0.0.1 --port 11434 --alias deepseek-v41-flash -c 131072 --temp 1.0 --top-p 1.0
```

Vérifier la mémoire comme en 5.3 (point 2).

### 5.5 Relever la limite du GPU

Utile seulement si un autre modèle doit tourner à côté. Le réglage ne
survit pas au redémarrage :

```
sudo sysctl iogpu.wired_limit_mb=471040
```

471 040 Mo font 460 Go et laissent environ 50 Go à macOS. `0` rétablit la
valeur par défaut. Une valeur trop haute peut figer la machine. Pour la
rendre permanente, il faut un LaunchDaemon : `/etc/sysctl.conf` serait ignoré
par les versions récentes de macOS (**rapporté**).

### 5.6 oMLX, en dernier essai

Attendre la 0.8.5 en version stable. Installation par son application ou
par Homebrew (`brew install jundot/omlx/omlx` après `brew tap jundot/omlx
https://github.com/jundot/omlx`), puis :

```
uvx hf download mlx-community/DeepSeek-V4.1-Flash-1017-oQ4e-mtp --local-dir /Volumes/Models/sources/DeepSeek-V4.1-Flash-1017-oQ4e-mtp
omlx serve --model-dir /Volumes/Models/sources --host 127.0.0.1 --port 11434
```

Dans l'interface d'administration (`http://localhost:11434/admin`), activer
pour ce modèle le réglage qui laisse les tables sur le SSD
(`deepseek_v41_engram_ssd_offload`), et couper les mises à jour
automatiques. Faire tourner le Mac une nuit entière, avec des pauses entre
les requêtes : c'est au repos que les plantages ont été signalés.

## 6. L'essayer depuis Claude Code

Anthropic ne prend pas en charge Claude Code avec un modèle qui n'est pas
Claude, mais cela fonctionne : Ollama expose l'interface que Claude Code
attend. Ollama ne vérifie aucune clé : il reste sur le Mac Studio seul (son
réglage par défaut), et on y accède par un tunnel SSH. Il faut avoir activé
« Session à distance » dans les Réglages système du Mac Studio.

**Depuis le container de développement (`claude-ll`).** Le pare-feu du
container refuse toute adresse privée, celle du Mac Studio comprise ; il
laisse passer quelques ports du MacBook, dont le 9222, libre. Le tunnel part
donc du MacBook et arrive sur ce port :

1. Sur le MacBook, dans le dossier `.devcontainer/` du projet :
   `wtf studio tunnel`. Le compte et l'adresse du Mac Studio sont lus dans
   `.devcontainer/.env` (`STUDIO_USER`, `STUDIO_IP`). Deux lignes `[+]`
   confirment la connexion et la réponse d'Ollama. Laisser ouvert.
2. Dans un terminal du container : `claude-ll-models` liste les modèles du
   Mac Studio, puis `claude-ll` (DeepSeek) ou `LL_MODEL=<nom> claude-ll`.

`claude-ll` est défini dans `.devcontainer/zshrc.local` (fichier personnel,
non versionné). Il utilise son propre dossier de configuration,
`~/.claude/profiles/ll`, et ne touche ni à `claude` ni à l'abonnement.

**Depuis le MacBook directement (`claude-ds`).** Tunnel vers le port 11434
du MacBook :

```
ssh -N -L 11434:127.0.0.1:11434 <utilisateur>@<adresse-du-Mac-Studio>
```

Puis créer `~/.claude-deepseek/settings.json` :

```json
{
  "env": {
    "ANTHROPIC_BASE_URL": "http://127.0.0.1:11434",
    "ANTHROPIC_AUTH_TOKEN": "ollama",
    "ANTHROPIC_MODEL": "deepseek-v41-flash",
    "ANTHROPIC_DEFAULT_OPUS_MODEL": "deepseek-v41-flash",
    "ANTHROPIC_DEFAULT_SONNET_MODEL": "deepseek-v41-flash",
    "ANTHROPIC_DEFAULT_HAIKU_MODEL": "deepseek-v41-flash",
    "CLAUDE_CODE_SUBAGENT_MODEL": "deepseek-v41-flash",
    "CLAUDE_CODE_MAX_CONTEXT_TOKENS": "131072",
    "API_TIMEOUT_MS": "1800000",
    "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC": "1",
    "CLAUDE_CODE_ATTRIBUTION_HEADER": "0"
  }
}
```

et un alias dans `~/.zshrc` :

```
alias claude-ds='CLAUDE_CONFIG_DIR=$HOME/.claude-deepseek claude'
```

`claude-ll` passe les mêmes réglages, sous forme de variables.

Ce que fait chaque réglage :

| Variable | Pourquoi |
| --- | --- |
| `ANTHROPIC_BASE_URL` | l'adresse du serveur, **sans** `/v1` à la fin (sinon les requêtes partent vers `/v1/v1/messages`) |
| `ANTHROPIC_AUTH_TOKEN` | Ollama l'ignore, mais elle est obligatoire : sans elle, Claude Code continue d'utiliser l'abonnement |
| `ANTHROPIC_MODEL` et les trois `DEFAULT_*` | tous les alias pointent vers DeepSeek ; `HAIKU` sert aussi aux tâches de fond, qui échoueraient sinon |
| `CLAUDE_CODE_SUBAGENT_MODEL` | idem pour les sous-agents |
| `CLAUDE_CODE_MAX_CONTEXT_TOKENS` | la taille de contexte que Claude Code suppose. À aligner sur `num_ctx` du Modelfile |
| `API_TIMEOUT_MS` | 30 minutes avant l'abandon d'une requête, au lieu de 10 : la lecture d'un long contexte peut dépasser 10 minutes |
| `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC` | coupe la télémétrie et les mises à jour automatiques. Toute valeur la coupe, même `0` : supprimer la ligne pour la rétablir |
| `CLAUDE_CODE_ATTRIBUTION_HEADER` | retire l'en-tête de version du début des instructions. Des utilisateurs de llama.cpp rapportent qu'il empêchait le serveur de réutiliser son cache, si bien que tout le contexte était relu à chaque tour |

Si le serveur refuse des requêtes avec `Extra inputs are not permitted`,
ajouter `"CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS": "1"`. S'il rejette les
paramètres de réflexion, ajouter `"CLAUDE_CODE_DISABLE_THINKING": "1"`.

**Un mot sur la sécurité.** Cet essai passe par un tunnel SSH vers un
serveur sans clé, ouvert seulement sur le Mac Studio. Tant qu'aucune donnée patient n'est sur la machine,
c'est sans conséquence. Une fois le médical installé, l'accès des devs passe
par l'architecture retenue dans [analyse-securite.md](analyse-securite.md) et
[roles-et-acces.md](roles-et-acces.md), pas par ce raccourci.

## 7. Essai proposé

Dans l'ordre, chaque étape conditionne la suivante :

0. **Cache des conversations** (llama.cpp). Envoyer trois fois la même
   requête longue (plusieurs milliers de jetons) à température 0 : deux fois
   normalement, la troisième avec `"cache_prompt": false`. Les trois
   réponses doivent être identiques. Sinon, relancer le serveur avec
   `--cache-ram 0` : le bug disparaît, mais chaque tour relit tout le
   contexte, ce qui rend Claude Code beaucoup plus lent.
1. **Mémoire.** Modèle chargé, à vide puis avec une conversation à 128 000
   jetons : relever le pic dans le Moniteur d'activité. Objectif : moins de
   320 Go.
2. **Débit.** Génération et lecture du texte avec une puis quatre requêtes en
   parallèle. À comparer aux mesures de la section 4.
3. **Appels d'outils.** Dans `claude-ds`, demander de lire un fichier,
   d'exécuter les tests, puis de corriger une erreur. Compter les appels
   d'outils mal formés.
4. **Images.** Une capture d'écran, un graphique, un document scanné en
   français.
5. **Code.** Les vingt tâches du protocole de [modeles.md](modeles.md),
   section 7, en parallèle avec GLM-5.3-Flash. C'est cet essai qui tranche
   entre les deux.

## 8. Sources

**Relu directement le 30 novembre 2026**

- Fiche du modèle (licence MIT, multimodal, contexte d'un million de jetons,
  42,3 % annoncés sur Terminal-Bench 4.0) —
  <https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1017>
- Configuration et index des fichiers du même dépôt : tailles par partie,
  architecture, tables Engram (2 × 384 millions de lignes, 8 bits d'origine).
- Guide Unsloth (tailles, tables lisibles sur le SSD, 305 Go minimum en
  4 bits) — <https://unsloth.ai/docs/models/deepseek-v4.1-flash>
- Mesure oMLX sur M3 Ultra 512 Go —
  <https://omlx.ai/benchmarks/performance/eg35cfk7>
- oMLX (installation, lancement, clé, interface Anthropic) —
  <https://github.com/jundot/omlx>
- Étiquettes Ollama : officielles hébergées uniquement —
  <https://ollama.com/library/deepseek-v4.1-flash/tags> ; versions locales de
  la communauté — <https://ollama.com/frob/deepseek-v4.1-flash/tags>,
  <https://ollama.com/dhiltgen/deepseek-v4.1-flash>
- Âge et activité d'oMLX — <https://api.github.com/repos/jundot/omlx>
- Variables d'environnement de Claude Code —
  <https://code.claude.com/docs/en/env-vars>
- Terminal-Bench 4.0 indépendant (31,8 %) —
  <https://www.vals.ai/benchmarks/terminal-bench-4>
- Option `--lazy-mode` de llama.cpp —
  <https://github.com/ggml-org/llama.cpp/blob/master/common/arg.cpp>
- Option `--ple` de llama.cpp
  <https://github.com/ggml-org/llama.cpp/pull/31185> ; bug du cache
  <https://github.com/ggml-org/llama.cpp/issues/30944> ; tables d'Unsloth
  <https://huggingface.co/unsloth/DeepSeek-V4.1-Flash-1017-GGUF/tree/main/engram> ;
  exo <https://github.com/exo-explore/exo/pull/2511> ; DwarfStar
  <https://github.com/antirez/ds4> ; gbx_lm
  <https://huggingface.co/GreenBitAI/DeepSeek-V4.1-Flash-4bit-paged> ;
  Ollama <https://github.com/ollama/ollama/pull/19667>, son code
  <https://github.com/ollama/ollama/blob/main/server/sched.go>,
  <https://github.com/ollama/ollama/blob/main/llm/llama_server.go>, sa
  documentation <https://docs.ollama.com/import>,
  <https://docs.ollama.com/api/anthropic-compatibility> ; plantages oMLX
  <https://github.com/jundot/omlx/issues/4981> ; clé en clair
  <https://github.com/jundot/omlx/issues/929> ; réglage des tables
  <https://github.com/jundot/omlx/blob/main/docs/experimental/MoE_Expert_Offload.md>

**Lu par la recherche documentaire, non relu ici**

- Rapport technique (552 Md de paramètres dans le tronc, 196 Md dans les
  tables ; 16 Md actifs par jeton en génération ; 890 octets par jeton de
  contexte) — <https://arxiv.org/html/2609.19969>
- Article Engram (déport de la table, moins de 3 % de perte) —
  <https://arxiv.org/pdf/2601.07372>
- Version MLX pour oMLX — <https://huggingface.co/mlx-community/DeepSeek-V4.1-Flash-1017-oQ4e-mtp>
- Version ggml-org — <https://huggingface.co/ggml-org/DeepSeek-V4.1-Flash-1017-GGUF>
- Prise en charge par llama.cpp —
  <https://github.com/ggml-org/llama.cpp/pull/31086>
- Version DwarfStar — <https://huggingface.co/audreyt/deepseek-v4.1-flash-1017-gguf>
- Mesure M5 Ultra 256 Go — <https://omlx.ai/benchmarks/performance/s7f8rowv>
- Brancher Claude Code sur un serveur tiers —
  <https://code.claude.com/docs/en/llm-gateway>
- Interface Anthropic de llama.cpp —
  <https://huggingface.co/blog/ggml-org/anthropic-messages-api-in-llamacpp>
- Cache relu à chaque tour —
  <https://github.com/ggml-org/llama.cpp/issues/19794>
- Bug des tables 8 bits
  <https://github.com/ggml-org/llama.cpp/issues/31385> ; suppression des
  tables, étude GateRQ <https://arxiv.org/abs/2610.35985> ; qualité des tables
  recompressées
  <https://huggingface.co/pipenetwork/DeepSeek-V4.1-Flash-MLX-mixed-4_8bit> ;
  comptes de tickets et de versions (API GitHub)

**Non vérifié, ou introuvable**

- Toute mesure de llama.cpp officiel avec ce modèle sur Mac : mémoire réelle,
  débit.
- La mémoire réelle sous Ollama après import manuel (test de la section 5).
- La compatibilité du fichier de lecture d'images de ggml-org avec les
  fichiers d'Unsloth.
- La correction du bug du cache dans la v1.1.0.
- Où activer, dans l'interface d'oMLX, le réglage qui laisse les tables sur
  le SSD.
- Le débit sur M5 Ultra 512 Go avec la version oQ4e-mtp (une seule source
  secondaire).
- La perte de débit quand la mémoire libre ne suffit plus à garder les lignes
  utiles des tables.
- La qualité du modèle en français, et sur des documents scannés en
  français.
- La fiabilité des appels d'outils une fois le modèle compressé.
- La persistance de la limite du GPU avec `/etc/sysctl.conf` sur macOS
  récent.
