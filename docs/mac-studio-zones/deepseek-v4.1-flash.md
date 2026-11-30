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
- **Installation conseillée : oMLX** avec la version MLX 4 bits de
  mlx-community. Ollama ne le propose en local que par des versions de la
  communauté, qui chargent tout en mémoire (414 Go en 4 bits).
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

## 3. Les versions disponibles

| Version | Taille | Serveur | Images | Tables Engram | Remarque |
| --- | --- | --- | --- | --- | --- |
| **mlx-community oQ4e-mtp** (4,5 bits en moyenne) | 432 Go, dont environ 123 Go de tables | oMLX, via mlx-vlm | oui | 4 bits, lisibles depuis le SSD (**rapporté**) | **conseillée** ; contient aussi DSpark |
| MXFP4 d'oMLX | non relevée | oMLX | non précisé | non précisé | version de la mesure à 297 Go |
| ggml-org Q2_K | 335 Go | llama.cpp officiel | oui | 8 bits | 2 bits : perte de qualité probable |
| Unsloth (de 1 à 8 bits) | 233 à 508 Go | **version modifiée** de llama.cpp | non précisé | à part, lisibles depuis le SSD | une version de llama.cpp donne des réponses fausses sans erreur sur certains fichiers : à éviter pour un premier essai |
| DwarfStar (audreyt) | environ 152 Go en mémoire + 189 Go sur le SSD | moteur à part | oui | 8 bits, lues sur le SSD | projet d'une seule personne |

**Ollama.** Sa bibliothèque officielle ne propose ce modèle qu'en version
hébergée chez lui (`:cloud`, `:1017-cloud`). Des comptes de la communauté
publient en revanche des versions locales (**lu** le 30 novembre) :

| Version Ollama | Taille |
| --- | --- |
| `frob/deepseek-v4.1-flash:552b-a8b-1017-q4_K_M` (aussi `:latest`) | 414 Go |
| `frob/deepseek-v4.1-flash:552b-a8b-1017-ud-iq1_M` | 259 Go, en 1 bit : qualité très dégradée |
| `dhiltgen/deepseek-v4.1-flash:763b-a16b-1017-mxfp8` (moteur MLX d'Ollama) | 511 Go, ne tient pas |

Aucune de ces pages ne parle des tables Engram : à 414 Go, tout semble être
chargé en mémoire. Elle tient donc seulement en relevant la limite du GPU,
sans rien à côté. LM Studio ne le propose qu'en version hébergée
(**rapporté**).

**Les autres serveurs sur Mac.** llama.cpp officiel (version ggml-org en
2 bits), la version modifiée d'Unsloth, et DwarfStar, un moteur écrit pour ce
modèle qui lit les tables sur le SSD (voir le tableau ci-dessus). Des outils
plus confidentiels (mlx-serve, rapid-mlx) sont cités dans des sources
secondaires. vLLM et SGLang, qui gèrent officiellement le déport des tables,
ne tournent pas sur Mac.

**Pourquoi oMLX.** C'est la seule voie qui a, à la fois :

- une mesure publiée de ce modèle sur Mac, à 297 Go ;
- une version 4 bits qui garde la lecture d'images et les têtes DSpark ;
- l'interface Anthropic qu'attend Claude Code ;
- plusieurs requêtes traitées ensemble, et un cache des conversations sur le
  SSD : les 33 000 jetons d'instructions de Claude Code ne sont pas relus à
  chaque session ;
- le refus de s'ouvrir au réseau sans clé.

Ses faiblesses : le projet a été créé le 13 février 2026, il a donc un peu
plus de neuf mois. Il est tenu par une seule personne (un compte individuel,
pas une organisation), en est à la version 0.7 et a 432 tickets ouverts. Il
est en revanche très suivi (24 000 étoiles) et mis à jour chaque jour. Pour
comparaison, llama.cpp et Ollama existent depuis 2023, et Ollama est porté par
une entreprise. Enfin, le réglage des tables sur le SSD n'est pas documenté.

**Ce qu'on gagne à descendre sous 4 bits.** Peu : les experts, qui font
l'essentiel du tronc, sont déjà en 4 bits d'origine. Passer à 2 ou 3 bits
fait gagner 50 à 100 Go au prix d'une perte de qualité qu'aucune mesure
publiée ne chiffre.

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

Avec Claude Code, la première requête envoie environ 33 000 jetons
d'instructions. À 1 100 jetons/s, la première réponse arrive au bout d'une
trentaine de secondes ; les suivantes vont plus vite si le serveur garde ce
début en cache. Lire un document de 128 000 jetons prend entre deux et cinq
minutes.

## 5. Installation (sur le Mac Studio)

Toutes les commandes se tapent dans le Terminal du Mac Studio, par le partage
d'écran. Prévoir environ 450 Go libres sur le SSD.

**1. Installer oMLX** (version 0.7.3 ou plus récente, celle de la mesure à
297 Go) :

```
brew tap jundot/omlx https://github.com/jundot/omlx
brew install jundot/omlx/omlx
omlx --version
```

**2. Télécharger le modèle** dans `~/models`. Le plus simple est le
téléchargeur intégré d'oMLX, dans son interface d'administration
(`http://localhost:8000/admin`, une fois le serveur lancé). En ligne de
commande :

```
brew install hf
hf download mlx-community/DeepSeek-V4.1-Flash-1017-oQ4e-mtp --local-dir ~/models/DeepSeek-V4.1-Flash-1017-oQ4e-mtp
```

Le téléchargement fait 432 Go.

**3. Lancer le serveur**, attaché à l'adresse WireGuard du Mac Studio
uniquement, avec une clé :

```
omlx serve --model-dir ~/models --host <IP-WireGuard-du-Mac-Studio> --api-key <clé>
```

Remplacer `<IP-WireGuard-du-Mac-Studio>` par l'adresse du Mac dans le tunnel
(`ifconfig | grep "inet 10."` pour la retrouver) et `<clé>` par une longue
chaîne aléatoire (`openssl rand -hex 32`). oMLX refuse de s'ouvrir au réseau
sans clé. Le port par défaut est 8000.

**4. Vérifier que les tables Engram restent sur le SSD.** Je n'ai pas trouvé
le réglage exact d'oMLX. Une fois le modèle chargé, ouvrir le Moniteur
d'activité, onglet Mémoire : environ 300 Go veut dire que les tables sont sur
le disque, environ 430 Go qu'elles sont en mémoire. Dans le second cas,
chercher le réglage dans l'interface d'administration.

**5. Relever la limite du GPU**, seulement si un autre modèle doit tourner à
côté. Le réglage ne survit pas au redémarrage :

```
sudo sysctl iogpu.wired_limit_mb=471040
```

471 040 Mo font 460 Go et laissent environ 50 Go à macOS. `0` rétablit la
valeur par défaut. Une valeur trop haute peut figer la machine. Pour la
rendre permanente, il faut un LaunchDaemon : `/etc/sysctl.conf` serait ignoré
par les versions récentes de macOS (**rapporté**).

**6. Contrôle depuis le MacBook**, VPN actif :

```
curl -s http://<IP-WireGuard-du-Mac-Studio>:8000/v1/models -H "Authorization: Bearer <clé>"
```

La réponse donne le nom exact du modèle, à reprendre dans la configuration de
Claude Code.

**Plan B, llama.cpp.** La version ggml-org Q2_K (335 Go, images comprises)
tourne avec llama.cpp officiel, qui gère ce modèle depuis le 25 octobre. Son
serveur propose aussi l'interface Anthropic (`/v1/messages`). Écrit en 2 bits,
le modèle y perd probablement en qualité. Je n'ai trouvé aucune mesure de
débit sur Mac.

## 6. L'essayer depuis Claude Code

Claude Code tourne sur le MacBook et parle au serveur du Mac Studio à travers
WireGuard. Anthropic ne prend pas en charge cet usage avec un modèle qui n'est
pas Claude, mais il fonctionne : llama.cpp, oMLX, Ollama et LM Studio
exposent tous l'interface que Claude Code attend.

**Un dossier de configuration séparé**, pour ne pas toucher à la
configuration habituelle ni à l'abonnement. Créer
`~/.claude-deepseek/settings.json` sur le MacBook :

```json
{
  "env": {
    "ANTHROPIC_BASE_URL": "http://<IP-WireGuard-du-Mac-Studio>:8000",
    "ANTHROPIC_AUTH_TOKEN": "<clé>",
    "ANTHROPIC_MODEL": "<nom-du-modèle>",
    "ANTHROPIC_DEFAULT_OPUS_MODEL": "<nom-du-modèle>",
    "ANTHROPIC_DEFAULT_SONNET_MODEL": "<nom-du-modèle>",
    "ANTHROPIC_DEFAULT_HAIKU_MODEL": "<nom-du-modèle>",
    "CLAUDE_CODE_SUBAGENT_MODEL": "<nom-du-modèle>",
    "CLAUDE_CODE_MAX_CONTEXT_TOKENS": "262144",
    "API_TIMEOUT_MS": "1800000",
    "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC": "1",
    "CLAUDE_CODE_ATTRIBUTION_HEADER": "0"
  }
}
```

Puis un alias dans `~/.zshrc` :

```
alias claude-ds='CLAUDE_CONFIG_DIR=$HOME/.claude-deepseek claude'
```

`claude-ds` lance Claude Code sur DeepSeek ; `claude` reste inchangé.

Ce que fait chaque réglage :

| Variable | Pourquoi |
| --- | --- |
| `ANTHROPIC_BASE_URL` | l'adresse du serveur, **sans** `/v1` à la fin (sinon les requêtes partent vers `/v1/v1/messages`) |
| `ANTHROPIC_AUTH_TOKEN` | la clé du serveur. Sans elle, Claude Code continue d'utiliser l'abonnement |
| `ANTHROPIC_MODEL` et les trois `DEFAULT_*` | tous les alias pointent vers DeepSeek ; `HAIKU` sert aussi aux tâches de fond, qui échoueraient sinon |
| `CLAUDE_CODE_SUBAGENT_MODEL` | idem pour les sous-agents |
| `CLAUDE_CODE_MAX_CONTEXT_TOKENS` | la taille de contexte que Claude Code suppose. À aligner sur celle réglée côté serveur |
| `API_TIMEOUT_MS` | 30 minutes avant l'abandon d'une requête, au lieu de 10 : la lecture d'un long contexte peut dépasser 10 minutes |
| `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC` | coupe la télémétrie et les mises à jour automatiques. Toute valeur la coupe, même `0` : supprimer la ligne pour la rétablir |
| `CLAUDE_CODE_ATTRIBUTION_HEADER` | retire l'en-tête de version du début des instructions. Des utilisateurs de llama.cpp rapportent qu'il empêchait le serveur de réutiliser son cache, si bien que tout le contexte était relu à chaque tour |

Si le serveur refuse des requêtes avec `Extra inputs are not permitted`,
ajouter `"CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS": "1"`. S'il rejette les
paramètres de réflexion, ajouter `"CLAUDE_CODE_DISABLE_THINKING": "1"`.

**Un mot sur la sécurité.** Cet essai ouvre le serveur sur le tunnel
WireGuard, avec une clé. Tant qu'aucune donnée patient n'est sur la machine,
c'est sans conséquence. Une fois le médical installé, l'accès des devs passe
par l'architecture retenue dans [analyse-securite.md](analyse-securite.md) et
[roles-et-acces.md](roles-et-acces.md), pas par ce raccourci.

## 7. Essai proposé

Dans l'ordre, chaque étape conditionne la suivante :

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

**Lu par la recherche documentaire, non relu ici**

- Rapport technique (552 Md de paramètres dans le tronc, 196 Md dans les
  tables ; 16 Md actifs par jeton en génération ; 890 octets par jeton de
  contexte) — <https://arxiv.org/html/2609.19969>
- Article Engram (déport de la table, moins de 3 % de perte) —
  <https://arxiv.org/pdf/2601.07372>
- Version MLX conseillée — <https://huggingface.co/mlx-community/DeepSeek-V4.1-Flash-1017-oQ4e-mtp>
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

**Non vérifié, ou introuvable**

- Le réglage d'oMLX qui laisse les tables Engram sur le SSD.
- Le débit sur M5 Ultra 512 Go avec la version oQ4e-mtp (une seule source
  secondaire).
- La perte de débit quand la mémoire libre ne suffit plus à garder les lignes
  utiles des tables.
- La qualité du modèle en français, et sur des documents scannés en
  français.
- La fiabilité des appels d'outils une fois le modèle compressé.
- La persistance de la limite du GPU avec `/etc/sysctl.conf` sur macOS
  récent.
