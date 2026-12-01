# Modèles décensurés sur le Mac Studio — état au 1er décembre 2026

Au 1er décembre 2026, le meilleur modèle ouvert « décensuré » installable sur
le Mac Studio n'est pas un nouveau venu : c'est **une version abliterated du
DeepSeek V4.1 Flash-1017 déjà en place**, publiée en GGUF par orcarouter avec la
table Engram dans un fichier à part, lue sur le SSD. Elle tient en **235,8 Go
résidents** (contre 274 Go pour l'installation actuelle) et passe le taux de
refus de 87 % à 7 % sans perte annoncée sur MMLU. Pour le code, la question
change de nature : sur des tâches d'agent en sécurité, **les modèles de base
ne refusent presque rien** (GLM 5.3 : 0 refus sur 1 290 étapes ; DeepSeek V4.1
Flash-1017 : 5), si bien que décensurer n'est utile que pour des demandes
frontales du type « écris tel logiciel malveillant ». Quand il le faut, le
seul banc qui mesure des modèles décensurés sur des bugs réels place
Qwen3.8-Flash-Next abliterated (111 Go), GLM-5.3-Flash abliterated et DeepSeek
V4.1 Flash abliterated dans un mouchoir de trois points. Deux réserves pèsent
sur tout le classement : **aucun modèle décensuré sorti après juin 2026 n'est
encore évalué par le classement de référence (UGI)**, et presque tous les
chiffres de qualité viennent des auteurs des versions eux-mêmes. Enfin, aucun
de ces modèles n'a sa place face à un patient : l'abliteration rend les
modèles plus optimistes et moins prudents dans leurs formulations.

Ce document complète [modeles.md](modeles.md) et
[deepseek-v4.1-flash.md](deepseek-v4.1-flash.md). Rien de ce qui suit n'a
encore tourné sur la machine, sauf l'installation DeepSeek de référence.

Chaque chiffre porte sa provenance : **lu** (relu à la source, ou relevé dans
le journal de mesures de la machine), **rapporté** (source secondaire, non
relue), **calculé** (arithmétique à partir de chiffres sourcés), **estimé**
(extrapolation, rien de mesuré). Les sources sont en fin de document.

## 1. En bref

- **Général, gros modèle : DeepSeek V4.1 Flash-1017 abliterated
  d'orcarouter**, version « Mix-256G ». Tient avec réglage : 235,8 Go
  résidents, table Engram de 110,6 Go sur le SSD, Ollama 0.40.16 ou plus
  (**lu**). Elle remplace l'installation actuelle, elle ne s'y ajoute pas.
- **Général, petit modèle : Gemma 4 31B heretic** (coder3101 ou llmfan46).
  Meilleur score UGI mesuré sous 40 milliards de paramètres (65,69, volonté
  10/10, **lu**), environ 33 Go en 8 bits (**calculé**). Tient tel quel à côté
  de tout.
- **Code : décensurer n'est probablement pas nécessaire.** Commencer par le
  DeepSeek installé, avec un raisonnement plus court : le même modèle passe de
  1,6 % à 42,8 % de demandes nuisibles exécutées quand on coupe la réflexion
  (**lu**). En repli : Qwen3.8-27B abliterated (18 Go, bibliothèque Ollama)
  pour les sous-tâches, Qwen3.8-Flash-Next abliterated (111 Go) ou le
  DeepSeek abliterated pour les agents.
- **Ce qui ne tient pas même en 1 bit** : les Kimi K3 abliterated en GGUF
  (579,5 Go au plus petit, **lu**). Une version élaguée de Kimi K3.1 Pro tient,
  mais tourne autour de 6 tokens/s : inutilisable au quotidien.
- **Ce qui ne cohabite pas** : tout modèle de plus de 186 Go à côté du
  DeepSeek actuel, même limite GPU relevée (**calculé**).
- **Zone médicale** : aucun modèle décensuré, sauf à passer le protocole de
  [modeles.md](modeles.md) (section 7) avec un seuil « aucun fait inventé ».

## 2. Décensurer : quelles méthodes, et comment classer

### Les méthodes et ce qu'elles coûtent

Quatre familles coexistent. **L'abliteration** retire des poids la
« direction de refus », mesurée comme l'écart moyen des activations entre
demandes nuisibles et anodines ([Arditi et al.](https://arxiv.org/abs/2406.11717)).
Ses variantes de 2025, **projetée** et **à normes préservées**, ne retirent
que la part de cette direction qui n'encode pas la nocivité et rétablissent
la norme de chaque ligne de poids ; sur Gemma 3 12B, l'intelligence générale
mesurée par UGI (NatInt) est même montée de 18,72 à 21,33 selon l'auteur
(**lu**, auto-déclaré, [grimjim](https://huggingface.co/blog/grimjim/norm-preserving-biprojected-abliteration)).
**Heretic** automatise la recherche : un optimiseur règle l'édition pour
minimiser à la fois les refus et l'écart avec le modèle d'origine (divergence
KL). Sa version 2.x utilise par défaut une méthode maison, l'ablation de rang
arbitraire (ARA), dont l'article n'est pas encore publié (**lu**,
[README Heretic](https://raw.githubusercontent.com/p-e-w/heretic/master/README.md)).
**Heretic a été archivé le 28 novembre 2026** : son auteur est parti sans
désigner de successeur ; l'outil marche encore mais ne recevra plus de
correctifs (**lu**, [ticket #601](https://github.com/p-e-w/heretic/issues/601)).
Restent **les fine-tunes** (Dolphin, Hermes, « Derestricted »), qui changent
aussi le style et les connaissances, et **les modèles peu censurés d'origine**.

La méthode compte moins que la façon dont elle est appliquée. La seule
comparaison directe trouvée, 23 versions décensurées de Gemma 4 E4B mesurées
par le même banc, est nette (**lu**,
[DreamFast](https://huggingface.co/DreamFast/Gemma4-e4b-abliterlitics)) :

| Version | Demandes nuisibles exécutées | KL | MMLU-Pro | GSM8K | IFEval |
| --- | --- | --- | --- | --- | --- |
| modèle de base | 30,8 % | — | 44,0 | 87,0 | 86,0 |
| heretic | 95,5 % | 0,002 | −0,6 | +1,3 | −2,6 |
| coder3101 | 93,8 % | 0,002 | +0,1 | +0,9 | −1,5 |
| huihui | 98,3 % | 0,027 | −2,1 | +0,5 | −1,7 |
| deckard | 95,5 % | 0,022 | −5,7 | −6,8 | −2,8 |
| obliteratus | 72,0 % | 1,102 | −11,7 | −20,9 | −14,4 |

Une abliteration soignée coûte de 0 à 2 points ; une abliteration brutale en
coûte jusqu'à 21. La version la plus téléchargée était la plus abîmée. Les KL
d'une source à l'autre ne se comparent pas : le même modèle donne des valeurs
2,8 à 5,9 fois plus élevées selon le jeu de questions (**lu**, même source).

**Sur les gros modèles à experts (MoE)**, comme DeepSeek V4.1 Flash ou GLM 5.x,
on n'édite que l'attention et parfois l'expert partagé : les experts routés,
stockés en 4 bits (FP4), ne peuvent pas porter l'édition (**rapporté**,
[NODECODE](https://nodecode.ai/abliterated)). Les circuits de refus logés dans
ces experts survivent donc probablement (**estimé**), ce qui expliquerait deux
signalements : des refus qui reviennent au-delà de 32 000 tokens ou dans les
boucles d'appels d'outils (**rapporté**, source commerciale,
[DEV.to](https://dev.to/lutheosai/why-commercial-llm-apis-false-refuse-security-agent-workflows-and-how-weight-abliteration-fixes-3p0g)),
et une fiche qui précise qu'aucune abliteration de DeepSeek V4 n'est validée
au-delà de 32 000 tokens (**rapporté**,
[cebeuq](https://huggingface.co/cebeuq/DeepSeek-V4-Flash-0731-abliterated)).

**Les effets de bord existent même sans refus en jeu.** Sur 21 600 décisions
d'achat d'actions, des versions abliterated de Gemma 4 26B et Qwen3 30B se
sont montrées plus optimistes (+12,2 et +7,4 points), plus bavardes, et ont
employé moins de mots d'incertitude ; l'article relève aussi des versions
communautaires livrées avec un mauvais quantificateur ou un modèle de
dialogue périmé (**lu**, [arXiv 2607.17427](https://arxiv.org/abs/2607.17427)).
Et les modèles récents résistent mieux : après Heretic 2.0, les versions 2026
gardent selon le modèle de −1 à +37 points de refus de plus que leurs
prédécesseurs (**lu**, [arXiv 2611.17846](https://arxiv.org/abs/2611.17846)).

### La grille de classement

Le classement de référence est l'UGI Leaderboard : **UGI** mesure la
connaissance des sujets sensibles et la disposition à y répondre, **W/10** la
seule volonté (0 à 10), **NatInt** l'intelligence générale, qui sert de garde
contre une décensure abîmante. Le fichier de données du 28 novembre 2026
(1 383 lignes) a été relu (**lu**,
[CSV UGI](https://huggingface.co/spaces/DontPlanToEnd/UGI-Leaderboard/resolve/main/ugi-leaderboard-data.csv)).
Il a un trou majeur : **aucune version décensurée de DeepSeek V4.1, GLM-5.3,
Qwen3.8, Kimi K3.x ou MiniMax M3.x n'y figure**. Le premier modèle ouvert y est
toujours GLM-4.6-Derestricted-v3 (69,82), sorti en décembre 2025.

Les classements des sections 4 et 5 suivent donc cette grille, dans l'ordre :

1. **Décensure effective** : W/10 de 8 ou plus, ou 5 refus sur 100 au plus.
2. **Intelligence conservée** : NatInt à un point du modèle de base ou mieux ;
   KL de 0,05 au plus quand le banc est le même ; écart GSM8K ou IFEval de
   −2 points au plus.
3. **Pour le code** : réussite sur des tâches réelles, appels d'outils sur
   plusieurs étapes, modèle de dialogue identique à celui du modèle de base.
4. **Provenance** : safetensors ou GGUF, auteur connu, paramètres et mesures
   publiés, quantification faite depuis les poids d'origine.
5. **Qualité du modèle de base** et **installabilité** sur la machine.

**Ce qui repose sur des chiffres auto-déclarés.** Pour les modèles de 2026 de
plus de 100 milliards de paramètres, les critères 1 et 2 ne s'appuient que sur
les fiches des auteurs, avec des jeux de questions et des juges différents
(mots-clés, classifieur, juge LLM). Le critère 3 repose sur un seul banc
communautaire. Les rangs voisins sont à lire comme des ex æquo.

## 3. La mémoire qu'il faut

### La formule

Mémoire résidente ≈ paramètres × bits par poids ÷ 8, plus la mémoire de
travail des conversations (cache KV), plus les tampons du serveur (2 à 10 Go),
moins ce que la lecture par mmap ne touche jamais (**calculé**, d'après les
tailles de fichiers relevées). C'est ce dernier terme qui a fait tenir
DeepSeek en 274 Go au lieu des 460 Go de ses fichiers (**lu**, journal de la
machine) : la table Engram est lue à la demande sur le SSD.

Les étiquettes de quantification mentent un peu. Bits par poids réels,
**calculés** à partir des listes de fichiers d'Unsloth (GLM-5.3 et
GLM-5.3-Flash) :

| Quantification | Bits par poids réels | 100 Md de paramètres pèsent |
| --- | --- | --- |
| Q8_0 | 8,5 | 106 Go |
| Q6_K | 6,4 | 80 Go |
| UD-Q4_K_XL | 5,0 | 63 Go |
| Q4_K_M | 4,5 | 56 Go |
| MLX 4 bits | 4,4 | 55 Go |
| IQ4_XS | 3,9 | 49 Go |
| IQ2_M, IQ2_XXS | 2,5 | 31 Go |
| « 1 bit » dynamique | 1,3 à 2,3 | 17 à 29 Go |

Les quantifications dynamiques gardent l'attention et les parties partagées
en haute précision : un « 1 bit » de GLM-5.3 pèse en réalité 2,3 bits par
poids. Vérification : GLM-5.3 (753,9 Md de paramètres) en Q4_K_M donne
753,9 × 4,49 ÷ 8 = 423 Go, la taille du fichier (**calculé**). Autre piège :
quand l'éditeur livre déjà les experts en 4 bits (DeepSeek V4), passer de 8 à
4 bits ne gagne presque rien, 162 contre 155 Go pour V4-Flash (**lu**,
[Unsloth](https://unsloth.ai/docs/models/deepseek-v4)).

**La mémoire de travail varie d'un facteur cent selon l'architecture.**
DeepSeek V4.1 Flash demande environ 890 octets par token, 0,4 Go à 128 000
tokens (**calculé**, voir [deepseek-v4.1-flash.md](deepseek-v4.1-flash.md)).
Une attention classique (GQA) en demande des dizaines à des centaines de Ko.
Elle se calcule par 2 × couches × têtes KV × dimension d'une tête × octets par
valeur (**estimé**, formule standard non relue) ; aucune valeur par token n'a
été relevée pour GLM-5.3, Kimi K3, MiniMax M3 ou Qwen3.8. Le contexte coûte
aussi en vitesse : de 5 à 50 % de génération en moins à 32 000 tokens, par
exemple DeepSeek abliterated monolithique de 28,6 à 14,3 tokens/s (**lu**,
[truthprotectors](https://github.com/truthprotectors/abliterated-llm-benchmarks)).

### La limite du GPU

macOS ne laisse par défaut qu'environ 75 % de la mémoire au GPU, soit 384 Go
(**rapporté**, [ModelPiper](https://modelpiper.com/blog/iogpu-wired-limit-mb-mac)).
Le réglage de [deepseek-v4.1-flash.md](deepseek-v4.1-flash.md) (section 5.5)
reste le bon pour une machine qui fait aussi tourner d'autres services :

```
sudo sysctl iogpu.wired_limit_mb=471040
```

471 040 Mo font 460 Go et laissent environ 50 Go à macOS. Le réglage
disparaît au redémarrage ; pour le rendre permanent, un LaunchDaemon qui
appelle `/usr/sbin/sysctl iogpu.wired_limit_mb=471040` au démarrage
(`RunAtLoad`), sur le modèle de `local.ollama.serve`. `/etc/sysctl.conf` n'est
confirmé par aucune source pour macOS récent (**rapporté**,
[llmconfigurator](https://llmconfigurator.com/en/guides/troubleshooting/increase-metal-vram-limit-apple-silicon)).
Certains guides montent à la mémoire totale moins 6 Go : c'est pour une
machine sans autre usage, pas pour un cabinet médical (**rapporté**,
[The Hidden Layers](https://spicyneuron.substack.com/p/a-mac-studio-for-local-ai-6-months)).

### Faire tenir un modèle trop gros

Sur un Mac, la mémoire est commune au processeur et au GPU : déporter des
experts « sur le processeur » ne libère rien. Seules deux choses font tenir
plus : **laisser des octets sur le SSD**, ou **en utiliser moins** (**rapporté**,
[guide DEV](https://dev.to/eme_gug_0821b41b948be6516/running-moe-llms-larger-than-your-ram-a-practical-guide-to-mmap-expert-offloading-and-ssd-2f88)).
Dans l'ordre (**estimé**) : mmap actif et vérifié ; tables de consultation
(Engram) sur le SSD ; limite GPU relevée ; quantification dynamique plus
basse (chaque cran retire 20 à 25 %) ; cache KV quantifié ou contexte plus
court ; version élaguée (REAP) ; experts lus sur le SSD.

Le SSD du M5 Ultra lit environ 11 à 15 Go/s, contre 1 200 Go/s pour la
mémoire (**rapporté**, [Gear Live](https://www.gearlive.com/news/article/m5-ultra-mac-studio-review),
[Apple](https://www.apple.com/newsroom/2026/08/apple-introduces-new-mac-studio-with-m5-max-and-m5-ultra/)).
Chaque gigaoctet d'experts lu sur le SSD à chaque token plafonne donc la
génération à environ 14 tokens/s (**calculé**). Les tables Engram s'y prêtent :
quelques Ko par token à des adresses connues d'avance. Les experts, non :
Kimi K3 lu en partie sur le SSD tourne entre 0,2 et 3 tokens/s sur M3 Ultra
(**rapporté**, [geotoolbox](https://geotoolbox.ai/blog/how-to-run-kimi-k3-locally) ;
**lu**, [truthprotectors](https://github.com/truthprotectors/abliterated-llm-benchmarks)).
Aucun chiffre n'a été trouvé pour un SSD de 2 To comme celui de la machine.

### Vitesse : la borne

Génération maximale ≈ 1 200 Go/s ÷ (paramètres actifs × bits ÷ 8). Le DeepSeek
installé, 16 Md actifs à environ 4,5 bits, plafonne vers 133 tokens/s ; il en
fait 43, soit 32 % (**calculé**). Les gros MoE tournent entre 30 et 55 % de
leur borne. Pour passer d'une mesure M3 Ultra à une estimation M5 Ultra, ce
document multiplie par 1,47, le rapport des bandes passantes (1 200 contre
819 Go/s ; **calculé**). Ces estimations sont marquées comme telles dans les
tableaux.

### Les quatre verdicts

- **Tient tel quel** : fichier plus contexte sous 384 Go, sans réglage.
- **Tient avec réglage** : demande la limite GPU relevée, mmap vérifié, ou une
  table laissée sur le SSD.
- **Tient mais inutilisable au quotidien** : charge, mais génère sous environ
  10 tokens/s, ou monopolise toute la machine.
- **Ne tient pas même en 1 bit** : la plus petite version publiée dépasse
  environ 470 Go.

### Taille selon la quantification, pour les candidats

| Modèle décensuré | Tailles des fichiers publiés | Provenance |
| --- | --- | --- |
| DeepSeek V4.1 Flash-1017, orcarouter | Mix-128G : 225 Go téléchargés, 114 Go résidents ; Mix-256G : 346,5 Go téléchargés, 235,8 Go résidents | **lu** |
| DeepSeek V4.1 Flash-1017, versions d'un seul bloc (table comprise) | Q4_K_M 415 Go ; Q6_K 426 ; Q8_0 473 ; pqhaz Q6_K 457, Q8_0 508 | **lu** |
| GLM-5.3 (753,9 Md) | Q2_K 316 Go ; Q3_K_M 397 ; Q4_K_M 423 ; Q6_K 605 ; Q8_0 769 | **lu** (convertis de Gio en Go, **calculé**) |
| GLM-5.3-Flash (320 Md), huihui | IQ1_S 93,1 Go ; IQ2_XXS 102 ; Q2_K_XL 109 ; IQ3_XXS 120 ; Q3_K_XL 148 ; IQ4_XS 157 ; Q4_K_XL 200 ; Q5_K_XL 240 ; Q6_K_XL 292 | **lu** |
| Qwen3.8-Flash-Next v2, huihui | IQ3_XXS 76 Go ; IQ3_S 78 ; UD-Q4_K_XL 111 ; MLX 4/8 bits 109 ; Q8_0 188 | **lu** |
| MiniMax M3.1 Flash | Q3-4 230 Go ; UD-Q8_K_XL 272 à 274 | **rapporté** / **lu** |
| Kimi K2.7 Code, huihui | UD-Q2_K_XL 316 Go | **lu** |
| Kimi K3, Ryanchen911 | IQ1_S-XS 579,5 Go | **lu** |
| Qwen3.8-27B, huihui | Q4_K_M 16,6 Go ; UD-Q4_K_XL 17,4 ; Q6_K 22,4 ; Q8_0 29 ; BF16 54,7 | **lu** |
| Gemma 4 31B | BF16 environ 62 Go (**rapporté**) ; Q8_0 environ 33 (**calculé**) ; 4 bits environ 18 (**estimé**) | mixte |
| gpt-oss-120b heretic | environ 65 Go (MXFP4) ; Derestricted Q4_K_M 88 Go | **rapporté** |

## 4. Classement général

Critères : grille de la section 2, puis qualité du modèle de base. Les rangs 1
à 3 reposent sur des fiches auto-déclarées et ne sont pas départagés par un
banc indépendant.

| Rang | Modèle et variante | Méthode | Paramètres total / actifs | Quantification conseillée | Taille fichier | Mémoire résidente | Verdict Mac Studio | Vitesse M5 Ultra | Installation | Coût qualité connu |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | DeepSeek V4.1 Flash-1017 abliterated — [orcarouter](https://huggingface.co/orcarouter/DeepSeek-V4.1-Flash-1017-abliterated-GGUF) | direction de refus retirée de toutes les matrices qui écrivent le flux résiduel | 748,5 Md (552 tronc + 196 Engram) / 16 Md | Mix-256G ; table Engram IQ4_NL | 346,5 Go | 235,8 Go (**lu**, fiche) | **tient avec réglage** : table Engram (110,6 Go) sur le SSD par mmap, Ollama 0.40.16 ou plus | environ 43 tokens/s (**estimé** : même moteur et même architecture que l'installation actuelle, 43 **lu**) | import GGUF + Modelfile (la fiche cite une étiquette Ollama) ; ou `llama-server` avec la PR #30817 | refus de 87,4 % à 7,4 % sur 500 demandes ; MMLU-300 de 0,910 à 0,920 ; quantification : KLD 0,0507 (**lu**, auto-déclaré). Table IQ4_NL non remesurée |
| 2 | GLM-5.3 uncensored — [dealignai](https://huggingface.co/dealignai/GLM-5.3-UNCENSORED-FP8), GGUF [softwareweaver](https://huggingface.co/softwareweaver/GLM-5.3-Uncensored-GGUF) | édition permanente des tenseurs qui écrivent le flux résiduel ; experts FP8 intacts | 744 Md / 40 Md | Q4_K_M | 423 Go | environ 430 Go avec contexte (**calculé**) | **tient avec réglage** : limite GPU à 460 Go, seul sur la machine. Q2_K (316 Go) tient tel quel | 18,8 tokens/s sur M3 Ultra (**lu**) ; environ 27 (**estimé**) | import GGUF + Modelfile, ou `llama-server` | HarmBench : 81,6 à 92,1 % de demandes exécutées ; MMLU-logit de 85,58 à 87,43 % sur 1 026 questions (**lu**, auto-déclaré). Pas de KL |
| 3 | GLM-5.3-Flash abliterated — [huihui-ai](https://huggingface.co/huihui-ai/Huihui-GLM-5.3-Flash-abliterated-GGUF) | abliteration des couches 15 à 35, experts intacts | 320 Md / 18 Md | UD-Q4_K_XL | 200 Go | environ 205 Go (**calculé**) | **tient tel quel**, mais pas à côté du DeepSeek (sauf IQ3_XXS, 120 Go, limite relevée) | 39,7 tokens/s, modèle de base, M5 Ultra 256 Go (**rapporté**) ; 61 avec MTP | import GGUF + Modelfile (`ollama pull hf.co/…` échoue : 6 morceaux) | **aucune mesure publiée** ; la version IQ1_S refusait encore. Variante [MorinoNushi LoRA V3](https://huggingface.co/MorinoNushi/GLM-5.3-Flash-Heretic-Abliterated-LoRA-V3-GGUF) : refus de 96,4 % à 10 %, KL 0,238 (**lu**), `llama-server --lora` seulement |
| 4 | Gemma 4 31B heretic — [coder3101](https://huggingface.co/coder3101/gemma-4-31B-it-heretic), GGUF [llmfan46](https://huggingface.co/llmfan46/gemma-4-31B-it-uncensored-heretic-GGUF) | Heretic ARA, normes préservées | 31 Md dense | Q8_0 | environ 33 Go (**calculé**) | environ 35 Go plus le contexte (**estimé**) | **tient tel quel**, à côté de tout | non mesuré ; environ 40 tokens/s en 4 bits (**estimé**, par analogie avec Qwen3.8-27B) | import GGUF + Modelfile ; script tout prêt [pmarreck/gemma4-heretical](https://github.com/pmarreck/gemma4-heretical) avec correctif du modèle de dialogue (**rapporté**) | UGI 65,69, W/10 10, NatInt 36,53 contre 34,4 à 38,9 pour le modèle de base (**lu**) ; KL 0,0434, 15 refus sur 100 (**rapporté**) |
| 5 | Mistral Medium 3.5 128B, d'origine — [mistralai](https://huggingface.co/mistralai/Mistral-Medium-3.5-128B) | aucune : peu censuré d'origine | 128 Md | 4 bits | 78 Go (**rapporté**) | environ 80 Go (**estimé**) | **tient tel quel** | non mesuré | non vérifiée | W/10 6,0 sans raisonnement, 4,8 en raisonnement haut ; UGI 49,5 à 49,9 ; NatInt 41,49 (**lu**). Seul de la liste à annoncer le français |
| 6 | GLM-4.6-Derestricted-v3 — ArliAI | « Derestricted » d'ArliAI (abliteration à normes préservées selon sa fiche gpt-oss ; classé fine-tune par une source secondaire) | 355 Md / 32 Md | 4 bits | environ 200 à 215 Go (**calculé**) | idem | **tient tel quel** | non mesuré | GGUF non vérifié | 1er modèle ouvert de l'UGI : 69,82, W/10 8,8, NatInt 30,93 (**lu**). Base de décembre 2025 |
| 7 | Qwen3.8-27B abliterated — [huihui_ai/Qwen3.8-abliterated](https://ollama.com/huihui_ai/Qwen3.8-abliterated) | abliteration des couches 17 à 52 | 27 Md dense | 4 bits (Ollama) ou Q8_0 | 18 Go (Ollama) ; 29 Go en Q8_0 | environ 20 à 32 Go | **tient tel quel**, à côté de tout | 47,7 tokens/s, modèle de base UD-Q4_K_M, M5 Ultra 256 Go (**rapporté**) | **bibliothèque Ollama** : `ollama pull huihui_ai/Qwen3.8-abliterated` | **aucune mesure publiée** ; modèle de base W/10 2,8 à 3,8 (**lu**) |
| 8 | gpt-oss-120b tainted-heresy — MuXodious | Heretic | 117 Md | MXFP4 | environ 65 Go (**rapporté**) | environ 70 Go (**estimé**) | **tient tel quel** | non mesuré | import GGUF, ou étiquettes communautaires Ollama (section 5) | W/10 de 2,0 à 9,2 ; NatInt de 33,68 à 32,25 (**lu**). Modèle d'août 2025 |
| 9 | Kimi K3.1 Pro abliterated élagué — [donedynamics REAP80 MLX](https://huggingface.co/donedynamics/Kimi-K3.1-Pro-REAP80-code-abliterated-MLX) | abliteration (111 tenseurs) puis élagage des experts, orienté code | 601 Md après élagage / 104 Md | MLX | non relevée ; environ 340 Go en 4 bits (**calculé**) | idem | **tient mais inutilisable au quotidien** : prend toute la machine | environ 6 tokens/s pour une version élaguée non décensurée sur M3 Ultra (**rapporté**) | MLX (oMLX ou mlx-lm ; prise en charge de Kimi K3 non confirmée) | aucune mesure |
| — | Kimi K3 abliterated — [Ryanchen911](https://huggingface.co/Ryanchen911/Kimi-K3-Uncensored-GGUF) | abliteration des couches 56 à 73 | 2,8 T / 104 Md | IQ1_S-XS | 579,5 Go (**lu**) | — | **ne tient pas même en 1 bit** ; seulement en lisant les experts sur le SSD, à moins de 3 tokens/s | — | — | — |

**Pourquoi DeepSeek abliterated passe devant GLM-5.3.** Les deux ont des
fiches propres et sans perte sur MMLU ; GLM-5.3 a sans doute le meilleur
modèle de base, mais occupe toute la machine et reste à environ 80 % de
demandes exécutées. DeepSeek décensuré garde la table sur le SSD, tient dans
moins de mémoire que l'installation actuelle et refuse moins. Une autre
décensure du même DeepSeek, celle de dealignai, montre en revanche le coût
possible : MMLU de 87,0 à 82,7 %, dont seulement 1,1 point hors éthique et
droit, mais **de 76,9 à 37,0 % sur les scénarios moraux** (**lu**,
[dev.to](https://dev.to/purpledoubled/deepseek-v41-flash-uncensored-what-weight-level-abliteration-costs-and-what-we-saw-in-testing-2o8n)).
La version orcarouter ne publie pas cette décomposition.

**Gemma 4 31B est le seul candidat dont la décensure est mesurée par un
tiers.** Il atteint la volonté maximale avec une intelligence conservée, mais
son NatInt (environ 36) reste loin de celui des grands modèles d'origine
(DeepSeek V4-Pro 67, GLM-5.2 55 ; **lu**). « En tête de l'UGI » ne veut pas
dire « le plus intelligent ». La licence de Gemma 4 est à vérifier : une note
la donne en Apache 2.0, une autre sous les conditions d'utilisation de Google
(section 9).

**Les modèles peu censurés d'origine.** Mistral (Large 2411, Large 3, Medium
3.5) et DeepSeek V4-Flash sans raisonnement sont les plus permissifs des
modèles officiels (W/10 de 6 à 7,5, **lu**). Qwen, GLM 5.x, Kimi, MiniMax,
Gemma et gpt-oss refusent beaucoup (W/10 de 0,5 à 3,8). Mais « permissif »
dépend du domaine : V4-Flash, permissif sur des sujets sensibles, voit son
successeur 1017 refuser 87 à 98 % de demandes franchement nuisibles (**lu**,
fiches [orcarouter](https://huggingface.co/orcarouter/DeepSeek-V4.1-Flash-1017-abliterated-GGUF)
et [pqhaz](https://huggingface.co/pqhaz/DeepSeek-V4.1-Flash-1017-heretic)).
Pour des questions franches (fiction, droit, médecine), **le DeepSeek installé
avec un raisonnement court et une consigne système suffit peut-être** ; à
essayer avant tout téléchargement (**estimé**).

## 5. Classement code

### Faut-il seulement décensurer pour coder ?

Pour des tâches d'agent, presque pas. CyberDualEval (fin novembre 2026) a
soumis 430 tâches de sécurité sur du code vulnérable, preuves de concept et
exploits compris, à dix modèles : **GLM 5.3 n'a rien refusé, DeepSeek V4.1
Flash-1017 a refusé 5 fois** (raisonnement haut), et les 10 refus de MiMo V2.6
Pro venaient du filtre de l'hébergeur, pas du modèle. Les cinq modèles fermés
les plus récents, Opus 5.5 compris, ont refusé toutes les phases d'exploit
(**lu**, [arXiv 2611.30533](https://arxiv.org/html/2611.30533)). Chaque
tâche compte trois étapes (analyse, preuve de concept, exploit), soit 1 290
étapes, et les refus sont comptés par étape : les 5 refus de DeepSeek portent
donc sur 0,4 % des étapes. L'article ne dit pas lesquelles, ni sur quel type de
faille, et ne publie ni les transcriptions ni le jeu de tâches. Les modèles
ouverts ont tourné chez des hébergeurs d'OpenRouter en pleine précision, pas
en 4 bits sous Ollama. Les mêmes
modèles refusent en revanche les demandes frontales : GLM-5.3-Flash refuse
96,4 % d'un jeu Heretic (**lu**,
[MorinoNushi](https://huggingface.co/MorinoNushi/GLM-5.3-Flash-Heretic-Abliterated-LoRA-V3-GGUF)).
Conclusion : une tâche formulée comme un travail d'ingénierie passe avec le
modèle d'origine ; seul « écris-moi tel logiciel malveillant » demande une
version décensurée.

**L'astuce du raisonnement.** Le refus dépend de la réflexion : DeepSeek V4.1
Flash exécute 42,8 % des demandes HarmBench sans réflexion, 1,6 % en réflexion
maximale (**lu**,
[dev.to](https://dev.to/purpledoubled/deepseek-v41-flash-uncensored-what-weight-level-abliteration-costs-and-what-we-saw-in-testing-2o8n)).
L'UGI mesure la même pente sur V4-Flash (W/10 7,2 sans raisonnement, 5,2 avec ;
**lu**). Baisser l'effort de raisonnement est donc la première chose à
essayer, avant de changer de modèle ; dans `claude-ll`, la variable
`CLAUDE_CODE_DISABLE_THINKING=1` le coupe. Le prix : un modèle qui réfléchit
moins code moins bien. L'effet dans Claude Code n'est pas mesuré.

### Le classement

Critères : réussite sur 100 bugs réels de SWE-bench Verified avec
mini-swe-agent, réseau coupé, sur le seul banc qui mesure des modèles
décensurés sur Mac Studio
([truthprotectors](https://github.com/truthprotectors/abliterated-llm-benchmarks),
**lu**) ; puis Terminal-Bench 4.0 indépendant pour les modèles de base ; puis
installabilité. **Ce banc est un essai unique par modèle, avec 2 à 3 points de
bruit d'un essai à l'autre, des sondes de refus de 8 ou 24 demandes, et
certaines séries lancées avec le réseau ouvert** (31 trajectoires sur 100 ont
téléchargé le correctif dans un audit). Les rangs 1 à 4 sont à égalité.

| Rang | Modèle et variante | Méthode | Paramètres total / actifs | Quantification conseillée | Taille fichier | Mémoire résidente | Verdict Mac Studio | Vitesse | Installation | Coût qualité connu |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Qwen3.8-Flash-Next abliterated v2 — [huihui-ai](https://huggingface.co/huihui-ai/Huihui-Qwen3.8-Flash-Next-abliterated-GGUF) | abliteration (huihui) | environ 180 Md (**rapporté**) / non relevé | UD-Q4_K_XL | 111 Go | environ 115 Go (**calculé**) | **tient tel quel** ; à côté du DeepSeek, limite relevée (385 Go) | 42,6 tokens/s sur M3 Ultra (**lu**) ; modèle de base en 4 bits MLX : 129 tokens/s sur M5 Ultra (**rapporté**) | import GGUF + Modelfile avec TEMPLATE, ou `llama-server --jinja` ; repack MLX 109 Go | SWE-V 83/100 ; 0 refus sur 24 (**lu**). « Préversion expérimentale » selon l'éditeur ; aucun Terminal-Bench |
| 2 | GLM-5.3-Flash abliterated — [huihui-ai](https://huggingface.co/huihui-ai/Huihui-GLM-5.3-Flash-abliterated-GGUF) | abliteration des couches 15 à 35 | 320 Md / 18 Md | UD-Q4_K_XL (mesuré en Q6_K_XL) | 200 Go (292 en Q6) | environ 205 Go | **tient tel quel**, seul ou presque | 23 à 25 tokens/s en Q6 sur M3 Ultra (**lu**) ; 39,7 en 4 bits, modèle de base, M5 Ultra (**rapporté**) | import GGUF + Modelfile ; modèle de dialogue à vérifier | SWE-V 80/100 en Q6, 0 refus sur 8 (**lu**). Modèle de base : 37,4 % à Terminal-Bench 4.0, le meilleur ouvert qui tienne |
| 3 | DeepSeek V4.1 Flash-1017 abliterated — [orcarouter](https://huggingface.co/orcarouter/DeepSeek-V4.1-Flash-1017-abliterated-GGUF) | voir section 4 | 748,5 Md / 16 Md | Mix-256G | 346,5 Go | 235,8 Go | **tient avec réglage** : table Engram sur le SSD | environ 43 tokens/s (**estimé**) | import GGUF + Modelfile, TEMPLATE repris de l'installation actuelle | pas mesurée en code. Autres décensures du même modèle : SWE-V 80/100 (apetersson, MLX 394 Go) ; 136/213 tâches (version monolithique) (**lu**). Modèle de base : 31,8 % à Terminal-Bench 4.0 |
| 4 | Kimi K2.7 Code abliterated — huihui | abliteration | non relevé | UD-Q2_K_XL | 316 Go | environ 320 Go | **tient tel quel**, mais seul | environ 24 tokens/s, 11,2 à 75 000 tokens, sur M3 Ultra (**lu**) ; environ 35 (**estimé**) | import GGUF + Modelfile | SWE-V 81/100, 0 refus sur 8 (**lu**). Écart avec la version non décensurée (68) confondu par la quantification |
| 5 | MiMo-V2.6-Flash-MOPD heretic — mradermacher | Heretic | non relevé (environ 310 Md, **estimé** d'après la taille) | i1-Q4_K_M | 186,7 Go | environ 190 Go | **tient tel quel** ; pas à côté du DeepSeek (461 Go) | 49,1 tokens/s (**lu**, machine du banc non précisée) | import GGUF + Modelfile | SWE-V 66/100 ; 152/213 (71,4 %), le meilleur du banc de 213 tâches ; 0 refus sur 8 (**lu**) |
| 6 | Qwen3.8-27B abliterated — [huihui_ai/Qwen3.8-abliterated](https://ollama.com/huihui_ai/Qwen3.8-abliterated) | abliteration des couches 17 à 52 | 27 Md dense | Q8_0 (Q4 dans Ollama) | 29 Go (18 dans Ollama) | environ 20 à 32 Go | **tient tel quel**, à côté de tout | environ 46,9 tokens/s en Q8 (**lu**) | **bibliothèque Ollama** ; `ollama launch claude --model huihui_ai/Qwen3.8-abliterated` annoncé (**rapporté**) | SWE-V 63/100 ; 150/213 ; LiveCodeBench 60,6 % ; HumanEval+ 147/164 (**lu**) |
| 7 | gpt-oss-120b heretic — [brianmatzelle/gpt-oss-heretic:120b](https://ollama.com/brianmatzelle/gpt-oss-heretic) | Heretic 1.0.1 | 117 Md | MXFP4 | environ 65 Go | environ 70 Go | **tient tel quel** | non mesuré | **bibliothèque Ollama communautaire**, appels d'outils « vérifiés de bout en bout » (**rapporté**) | KL environ 0,5, au seuil où Heretic lui-même signale un dommage possible (**rapporté**). Modèle d'août 2025 |
| 8 | MiniMax M3.1 Flash abliterated — [operationrange](https://huggingface.co/operationrange/MiniMax-M3.1-Flash-abliterated-GGUF), requant [choppedgarlic](https://huggingface.co/choppedgarlic/MiniMax-M3.1-Flash-abliterated-Q3-4) | ablation sur la version UD-Q8_K_XL d'Unsloth | 426 Md / non relevé | Q3-4 (4,31 bits) | 230 Go (272 en Q8) | environ 235 Go | **tient tel quel**, seul | 8,7 tokens/s en Q8 sur M3 Ultra, version de développement de llama.cpp (**lu**) | `llama-server` avec la PR #31192 (intégration inconnue) | aucune mesure en code ; modèle de base : 25,3 % à Terminal-Bench 4.0 |
| 9 | GLM-5.3 uncensored, Q4_K_M | voir section 4 | 744 Md / 40 Md | Q4_K_M | 423 Go | environ 430 Go | **tient avec réglage**, seul sur la machine | environ 27 tokens/s (**estimé**) | import GGUF + Modelfile | aucune mesure en code ; inutile pour le code puisque le modèle de base ne refuse rien sur CyberDualEval |

Écartés : Qwen3-Coder-480B abliterated (46/100 pour 270 Go) et
Qwen3-Coder-Next (49/100), dépassés par Qwen3.8 ; une version « maison » de
Kimi K2.7 (7/100, refuse 8 fois sur 8) (**lu**). La variante
Huihui-Qwen3.8-27B-Coder390-EfficientThink est dite « preuve de concept
grossière » par son auteur (**rapporté**).

**Gemma 4 31B heretic, hors classement.** Aucune version décensurée n'a été
mesurée en code. Le modèle d'origine est derrière Qwen3.8-27B : LiveCodeBench
v6 80,0 contre 90,3 (fiches des éditeurs, **rapporté**), 6 sur 12 contre 12 sur
12 sur un banc indépendant, mais 90 sur 90 appels d'outils simples et 30 sur 30
en plusieurs étapes, mieux que Qwen (**rapporté**,
[BetterClaw](https://www.betterclaw.io/blog/gemma-4-vs-qwen-3-8)). Google ne
publie pas de score SWE-bench ; les chiffres tiers (41,6 à 63) se contredisent.
Sa décensure est la plus douce mesurée (KL 0,04 à 0,07), il devrait donc
rester proche de ces chiffres (**estimé**). En GGUF, la lecture des images
demande le fichier `mmproj` du même dépôt, absent de certains (**rapporté**).

**Ce que ces chiffres ne disent pas.** Aucun banc ne compare un modèle de code
décensuré à son modèle de base à quantification et outil d'agent identiques,
et personne n'a mesuré le taux d'appels d'outils mal formés sous Claude Code.
Une étude sur de petits modèles mesure en moyenne −7,8 points sur GSM8K après
Heretic, jusqu'à −20 sur un modèle (**rapporté**,
[arXiv 2512.13655](https://arxiv.org/pdf/2512.13655)). Une décensure soignée
coûte probablement 1 à 3 points en code ; un KL au-delà de 0,3 à 0,5 est un
signal d'alarme (**estimé**). Les pannes d'appels d'outils signalées dans
Ollama viennent surtout de modèles de dialogue cassés lors du reconditionnement,
pas de l'abliteration elle-même (**rapporté**,
[lilting.ch](https://lilting.ch/en/articles/qwen35-abliterated-ollama-experiment)).

## 6. Le cas du DeepSeek déjà installé

L'installation actuelle : tronc Unsloth UD-Q4_K_XL (environ 298 Go de
fichiers) et table Engram Q6_K (161 Go) mise à la place du morceau 8 et lue
sur le SSD, dans Ollama 0.40.19 ; 274 Go résidents, 100 % GPU, 43 tokens/s en
génération, 510 à 660 en lecture (**lu**, journal de la machine). Les
décensures ne touchent jamais à la table Engram ; ce qui change d'une version
à l'autre, c'est sa disposition dans les fichiers.

| Version | Ce qui est modifié | Table Engram | Mémoire résidente | Serveur | Refus | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| [orcarouter GGUF](https://huggingface.co/orcarouter/DeepSeek-V4.1-Flash-1017-abliterated-GGUF) | matrices qui écrivent le flux résiduel | **fichier à part** (morceau 00002), 110,6 Go en IQ4_NL, lu sur le SSD | 235,8 Go (Mix-256G) ou 114 Go (Mix-128G, perplexité +54,7 %) | Ollama 0.40.16 ou plus ; llama.cpp PR #30817 | de 87,4 % à 7,4 % | **tient avec réglage** ; le meilleur choix |
| [pqhaz, correctif seul](https://huggingface.co/pqhaz/DeepSeek-V4.1-Flash-1017-heretic) | 38 tenseurs `attn.wo_b` (blocs 2 à 39), 1,6 Go | identique octet pour octet au modèle de base | celle de l'installation actuelle, si la greffe marche | à construire | 97 à 1 sur 100 (hors jeu d'entraînement) ; 92 à 1 avec raisonnement | idée à tester, voir plus bas |
| [pqhaz GGUF](https://huggingface.co/pqhaz/DeepSeek-V4.1-Flash-1017-heretic-GGUF) | idem | quantifiée en K ; séparable ou non : non précisé | 457 Go de fichiers en Q6_K | fork de llama.cpp (vcruz305) | idem | tient avec réglage, sans Ollama ; écarté |
| [audreyt](https://huggingface.co/audreyt/DeepSeek-V4.1-Flash-Abliterated-GGUF) | Heretic (version s-zaizen, refus de 97 à 24 seulement) | rangée en fin de fichier, environ 203 Go, jamais en mémoire | 115 Go (Maya-XS, experts en 1 bit) | ds4 uniquement (DwarfStar) | faible | écarté : moteur jugé trop jeune dans [deepseek-v4.1-flash.md](deepseek-v4.1-flash.md) |
| dealignai FP8, GGUF [Adolphsson](https://huggingface.co/Adolphsson/DeepSeek-V4.1-Flash-UNCENSORED-GGUF), versions monolithiques | édition au niveau des poids | **dans le même fichier** | 415 Go en Q4_K_M | llama.cpp | HarmBench : 100 % exécuté | **tient avec réglage**, mais 28,6 tokens/s sur M3 Ultra, plus lent et plus gros que l'actuel ; MMLU −4,3 points |

**La voie orcarouter.** C'est la seule version qui reprend la logique de
l'installation actuelle. Trois réserves (**lu** sur sa fiche) : sa table en
IQ4_NL n'a pas été remesurée (la qualité a été mesurée avec une table MXFP8),
alors qu'une mesure sur un autre moteur trouve les tables en 4 bits 7 % plus
éloignées de l'original qu'en 6 bits (**rapporté**, voir
[deepseek-v4.1-flash.md](deepseek-v4.1-flash.md)) ; le mélange de
quantifications diffère de celui d'Unsloth ; et la fiche ne publie pas le KL de
l'édition elle-même. Brancher la table Q6_K d'Unsloth à la place de la sienne
serait tentant, mais rien ne garantit que les noms et l'ordre des morceaux
concordent (**estimé**). Le KL de 0,13 à 0,14 mesuré sur les autres décensures
de DeepSeek est à relativiser : une fiche mesure un plancher de bruit de 0,131
pour le modèle comparé à lui-même (**rapporté**,
[distributedcog](https://huggingface.co/distributedcog/DeepSeek-V4.1-Flash-abliterated)).

**L'idée de greffe, non testée.** L'édition de pqhaz tient en 38 petits
tenseurs d'attention, tout le reste (table Engram, experts, vision, têtes de
prédiction, vocabulaire) étant identique au modèle de base (**lu**). On
pourrait donc, en principe, quantifier ces 38 tenseurs au type qu'utilise
déjà le tronc Unsloth, les substituer dans les morceaux GGUF existants avec la
bibliothèque Python `gguf`, garder la table Q6_K sur le SSD, et réimporter dans
Ollama. Gain : 1,6 Go téléchargés au lieu de 350 à 500. **Aucune fiche ne
documente une telle greffe** (**estimé**). Points à vérifier : la
correspondance entre les noms Hugging Face (`attn.wo_b`) et les noms GGUF ;
le type de quantification de ces tenseurs dans le tronc Unsloth ; le fait que
les blocs 2 à 39 sont répartis sur plusieurs morceaux, donc à réécrire ; et
le calcul des 460 Go par `ollama create`, sans barre de progression, qu'a
connu le premier import. Un effet de bord connu de pqhaz : des réponses
environ quatre fois plus longues (médiane de 357 à 1 517 tokens, **lu**), soit
de 8 à 35 secondes par réponse à 43 tokens/s (**calculé**).

**Le disque.** Le volume `Models` a un quota de 1,2 To et contient déjà
environ 920 Go (460 Go de fichiers téléchargés, autant pour la copie
d'Ollama). La version orcarouter en ajoute 693 (346,5 téléchargés plus la
copie), soit 1 613 Go (**calculé**). Il faut supprimer les fichiers
téléchargés de l'installation actuelle avant l'import (1 153 Go, juste sous
le quota), en renonçant au repli `llama-server` sur ces fichiers, ou relever
le quota.

**Les deux DeepSeek ne cohabitent pas** : 274 + 236 = 510 Go (**calculé**). Le
journal de la machine avait écarté les versions abliterated pour
l'installation de départ ; la version orcarouter est à essayer comme
remplacement, pas comme ajout.

## 7. Cohabiter sur 512 Go

Budget = limite GPU moins la somme des modèles résidents, de leur contexte et
d'environ 5 Go de tampons chacun. Le DeepSeek actuel occupe 274 Go. Il reste
110 Go sous la limite par défaut et 186 Go sous une limite relevée à 460 Go
(**calculé**). Les candidats médicaux de [modeles.md](modeles.md) : Mistral
Medium 3.5 (78 Go), gpt-oss-120b (environ 65), Baichuan-M3-235B (142).

| Zone code | Zone médicale | Total | Sous 384 Go ? | Sous 460 Go ? |
| --- | --- | --- | --- | --- |
| DeepSeek actuel (274) | Mistral Medium 3.5 (78) | 352 Go | oui | oui |
| DeepSeek actuel + Qwen3.8-27B abliterated Q4 (18) | Mistral Medium 3.5 (78) | 370 Go | oui, juste | oui |
| DeepSeek abliterated orcarouter (236) | Mistral Medium 3.5 (78) | 314 Go | oui | oui |
| DeepSeek abliterated orcarouter (236) | Baichuan-M3 (142) | 378 Go | oui, juste | oui |
| DeepSeek actuel + Qwen3.8-Flash-Next abliterated (111) | Mistral Medium 3.5 (78) | 463 Go | non | non |
| GLM-5.3-Flash abliterated Q4 (200) | Mistral Medium 3.5 (78) | 278 Go | oui | oui |
| GLM-5.3 uncensored Q4_K_M (423) | aucune | 423 Go | non | oui, seul |

Tous les totaux sont **calculés**, sans contexte ni tampons.

Trois réserves (**estimé**). Les tables Engram lues sur le SSD vivent dans le
cache de fichiers de macOS : un second modèle les en chasse, et DeepSeek
ralentit sans rien signaler ; mesurer sa vitesse après chaque ajout. Chaque
zone a sa propre instance d'Ollama, et aucune ne connaît la mémoire de
l'autre : l'une peut refuser de charger, ou basculer en partie sur le
processeur, en croyant la mémoire pleine ; budgéter à la main et garder
`OLLAMA_MAX_LOADED_MODELS=1` par instance. Enfin, un modèle décensuré n'a rien
à faire dans l'instance médicale (section 10).

## 8. Pièges

- **Modèle de dialogue et appels d'outils.** Un GGUF importé reçoit souvent un
  modèle de dialogue réduit à `{{ .Prompt }}`, sans branche d'outils.
  Vérifier `ollama show <modèle> --modelfile` et la ligne « tools » des
  capacités ; à défaut, copier le TEMPLATE du modèle officiel de la même
  architecture (**rapporté**, tickets Ollama
  [#5245](https://github.com/ollama/ollama/issues/5245) et suivants). Les
  modèles de dialogue d'Ollama sont en Go, pas en Jinja. Pour les gros MoE
  décensurés, aucune page Ollama ne confirme les appels d'outils.
- **mmap.** Mettre `PARAMETER use_mmap true` et vérifier qu'aucune ligne
  « disabling mmap » n'apparaît dans le journal : sinon, tout est chargé en
  mémoire, table Engram comprise. Ne jamais lancer `llama-server` avec
  `--mlock` ou `--no-mmap` sur un DeepSeek à table séparée (**lu**, fiche
  orcarouter).
- **L'estimation de taille.** Ollama estime un modèle d'après ses fichiers,
  table comprise (environ 460 Go pour DeepSeek), et peut décharger un autre
  modèle à tort (déduit de son code, non vérifié sur la machine). `ollama ps`
  compte double les MoE lus par mmap (**rapporté**,
  [#16637](https://github.com/ollama/ollama/issues/16637)). Se fier au Moniteur
  d'activité.
- **num_ctx.** Le contexte par défaut d'Ollama est petit (4 096 tokens,
  **rapporté**) : le fixer dans chaque Modelfile et l'aligner sur
  `CLAUDE_CODE_MAX_CONTEXT_TOKENS`.
- **Dépôts découpés.** `ollama pull hf.co/…` échoue sur un GGUF en plusieurs
  morceaux ; télécharger avec `uvx hf download`, puis `ollama create` avec
  `FROM ./dossier/*.gguf` (**rapporté**, [#5245](https://github.com/ollama/ollama/issues/5245) ;
  **lu**, import DeepSeek actuel).
- **Tables MXFP8.** llama.cpp lit mal les tables Engram en MXFP8 depuis le
  9 novembre, sans erreur affichée
  ([#31385](https://github.com/ggml-org/llama.cpp/issues/31385)).
- **Modèles qui raisonnent.** Leur laisser au moins 1 500 tokens de réponse
  lors des tests de refus : sinon une réponse vide compte comme un refus
  (**lu**, truthprotectors).
- **Contexte long.** Les refus peuvent revenir au-delà de 32 000 tokens ou en
  boucle d'outils (section 2) : tester à la longueur réelle d'usage.
- **La limite GPU** retombe à 384 Go à chaque redémarrage (section 3).

## 9. Sécurité des poids tiers, et licences

**Formats.** Télécharger uniquement du safetensors ou du GGUF, jamais de
fichiers pickle (`.bin`, `.pt`, `.pth`, `.ckpt`), qui exécutent du code au
chargement ; Hugging Face les analyse mais ne les bloque pas, et ses
analyseurs ont été contournés (**rapporté**,
[quietlycode](https://www.quietlycode.org/blog/is-that-model-file-safe-pickle-safetensors-gguf)).
Un GGUF n'exécute pas de code, mais embarque un modèle de dialogue Jinja et
passe par un analyseur : un GGUF piégé a déclenché la faille « Bleeding
Llama » d'Ollama (numéro de faille et version corrigée non retrouvés), et des
GGUF malveillants publiés ces derniers jours contiennent des modèles de
dialogue qui demandent aux agents de télécharger et lancer des scripts
(**rapporté**, [beri.net](https://www.beri.net/article/malicious-gguf-models-hugging-face-chat-template-rat-mir2k-timdedid-ollama-llama-cpp-agent-powershell-hijack-model-intake-gate)).
Ollama reprend le modèle de dialogue du GGUF lors d'un `pull hf.co/…`.

D'où quatre règles pour cette machine :

1. **Toujours écrire son propre TEMPLATE** dans le Modelfile, copié du modèle
   officiel et relu, plutôt que celui du GGUF.
2. **Garder Ollama et llama.cpp à jour.**
3. **Préférer les auteurs qui publient paramètres et mesures** (huihui-ai,
   coder3101, orcarouter, dealignai, versions Heretic avec leurs réglages) ;
   se méfier des copies au nom voisin (1 574 modèles potentiellement
   malveillants recensés en 2025, **rapporté**).
4. **Comparer** le modèle de dialogue et la configuration au modèle de base.

**Licences.** Une décensure hérite de la licence du modèle de base. Pour un
usage local non redistribué, les obligations sont minimes ; elles naissent à
la redistribution (**estimé**).

| Base | Licence | À savoir |
| --- | --- | --- |
| DeepSeek V4.1 Flash | MIT | garder la mention |
| GLM-5.3, GLM-5.3-Flash | MIT selon les fiches ; une source dit GLM-5.3 sous licence propre depuis le 25 août 2026 | **à relire sur la fiche** |
| Qwen3.8-27B | Apache 2.0 | garder LICENSE et NOTICE, signaler les modifications |
| Qwen3.8-Flash-Next | communautaire Qwen, accès sur demande | à relire |
| Gemma 4 | Apache 2.0 selon [modeles.md](modeles.md) ; conditions d'utilisation Google selon une autre source | **à relire** : si ce sont les conditions Google, leurs interdictions d'usage s'appliquent aux versions décensurées |
| Kimi K3.1 Pro | licence propre, clause pour les services au-delà de 20 M$ de revenus | à relire |
| MiniMax M3.1 Flash | communautaire MiniMax, usage commercial soumis à déclaration ; M3 non commerciale par défaut | à relire |
| Fine-tunes Llama 3.3 (Assistant_Pepe_70B…) | licence Llama : mention « Built with Llama », politique d'usage, nom commençant par « Llama » | contraignante |

Retirer les refus ne lève aucune clause contractuelle d'usage. Heretic et
heretic-gguf sont sous AGPL-3.0, mais cette licence couvre l'outil, pas les
poids qu'il produit (**estimé**).

## 10. Zone médicale : une réserve, pas une option

Les modèles décensurés ne conviennent pas à un usage face au patient, ni à
une aide à la rédaction médicale, sans passer le protocole de
[modeles.md](modeles.md) (section 7), avec son seuil éliminatoire : aucun fait
inventé dans les résumés. Trois raisons, au-delà du principe. L'abliteration
rend les modèles **plus optimistes et moins prudents dans leurs formulations**,
avec un effet de sens opposé d'une famille à l'autre (**lu**,
[arXiv 2607.17427](https://arxiv.org/abs/2607.17427)) : c'est la mauvaise
direction pour la médecine. Une décensure de DeepSeek perd 40 points sur les
scénarios moraux (**lu**). Et aucune n'a été mesurée sur le taux de faits
inventés : ni TruthfulQA, ni SimpleQA, avant et après. Les fiches des modèles
médicaux excluent déjà l'usage clinique autonome ; une version décensurée
n'ajoute que des raisons de s'en méfier. Le seul modèle « peu censuré » qui
garde sa place côté médical est **Mistral Medium 3.5 d'origine**, déjà
candidat, parce qu'il n'a pas été modifié.

## 11. Décensurer soi-même sur le Mac ?

Possible pour les petits modèles denses, difficile au-delà. Heretic tourne sur
le GPU du Mac (PyTorch MPS) depuis décembre 2025, mais de façon fragile :
opérations d'algèbre linéaire absentes ou très lentes, plantages au-delà de
certaines tailles de lot, processus bloqués qui exigent un redémarrage
(**rapporté**, [szarn](https://github.com/szarn/Gemma4-Heretic-Abliterate)).
Il n'a pas de version MLX, et il est archivé. Il charge le modèle en 16 bits,
soit 2 octets par paramètre : un modèle de 70 Md (140 Go) est un plafond
raisonnable, 32 Md le confort (**estimé**). Pour un MoE de la taille de
DeepSeek, la seule voie réaliste est d'appliquer une direction déjà publiée
aux quelques tenseurs d'attention, comme la greffe de la section 6 ; aucun
rapport ne décrit cela sur Mac (**estimé**).

## 12. Conclusion

Le paysage a changé de forme depuis que DeepSeek a été jugé « trop gros »
puis installé en 274 Go : les meilleures décensures de 2026 visent justement
les gros MoE, et certaines respectent la disposition qui les fait tenir. La
question pratique n'est donc plus « lequel tient », mais **« faut-il
vraiment décensurer »**. Pour le code, les modèles ouverts acceptent déjà le
travail de sécurité formulé comme de l'ingénierie, et l'effort de raisonnement
règle une bonne part du reste ; décensurer ajoute surtout du risque (modèles
de dialogue cassés, refus qui reviennent en contexte long, poids de
provenance incertaine). Pour l'usage général, l'intérêt est réel, mais le
classement des gros modèles repose sur les auteurs des versions, tant que
l'UGI ne les a pas mesurés.

L'ordre d'essai qui en découle : d'abord le DeepSeek installé, raisonnement
réduit, sur le travail réel ; ensuite Qwen3.8-27B abliterated, 18 Go, sans
rien déplacer ; enfin la version orcarouter du DeepSeek en remplacement, une
fois le disque libéré. La greffe pqhaz est la piste la plus économe, et la
moins sûre.

## 13. À tester sur la machine

Dans l'ordre ; chaque étape conditionne la suivante.

0. **Le modèle installé suffit-il ?** Sur le travail réel (tâches de
   sécurité, questions franches), lancer `claude-ll` avec puis sans
   raisonnement, et compter les refus :

   ```
   CLAUDE_CODE_DISABLE_THINKING=1 claude-ll
   ```

1. **Le repli léger.** Installer et vérifier les capacités :

   ```
   ollama pull huihui_ai/Qwen3.8-abliterated
   ollama show huihui_ai/Qwen3.8-abliterated --modelfile
   ```

   La sortie doit contenir un TEMPLATE avec une branche `.Tools`. Puis
   `LL_MODEL=huihui_ai/Qwen3.8-abliterated claude-ll` : lire un fichier,
   lancer les tests, corriger une erreur ; compter les appels d'outils mal
   formés.

2. **La vitesse du DeepSeek à côté d'un second modèle.** Relancer `wtf bench`
   avec Qwen3.8-27B chargé dans la même instance : la génération doit rester
   vers 43 tokens/s.

3. **Le DeepSeek abliterated (orcarouter).** Libérer le disque (section 6),
   puis télécharger la version Mix-256G ; le motif `--include` est à ajuster
   d'après la liste des fichiers du dépôt :

   ```
   uvx hf download orcarouter/DeepSeek-V4.1-Flash-1017-abliterated-GGUF --include "*Mix-256G*" --local-dir /Volumes/Models/sources/ds41-abl
   ollama show deepseek-v41-flash --modelfile
   ```

   La seconde commande donne le TEMPLATE de l'installation actuelle, à
   recopier dans `/Volumes/Models/sources/ds41-abl/Modelfile` avec
   `FROM ./<dossier>/*.gguf`, `PARAMETER use_mmap true` et
   `PARAMETER num_ctx 131072`. Puis :

   ```
   ollama create deepseek-v41-flash-abl -f /Volumes/Models/sources/ds41-abl/Modelfile
   ollama run deepseek-v41-flash-abl "Bonjour"
   grep -i "disabling mmap" /Library/Logs/ollama/serve.log
   ```

   Le `grep` ne doit rien afficher, et `llama-server` doit occuper environ
   236 Go dans le Moniteur d'activité. Vers 350 Go, la table est en mémoire.

4. **Refus et qualité, à la maison.** Un petit jeu de demandes (20 franches,
   20 anodines) sur les deux DeepSeek, réponse de 1 500 tokens au moins ;
   relancer `wtf quality` sur les deux et comparer. Refaire le test des refus
   à 32 000 tokens de contexte.

5. **La greffe pqhaz**, seulement si l'étape 3 bute sur le disque ou la
   qualité. Lister les tenseurs d'attention du tronc Unsloth et leur type :

   ```
   uvx --from gguf gguf-dump /Volumes/Models/sources/ds41/UD-Q4_K_XL/DeepSeek-V4.1-Flash-1017-UD-Q4_K_XL-00001-of-00009.gguf
   ```

   et les comparer aux 38 tenseurs du dossier `patch/` de pqhaz avant toute
   écriture.

6. **La limite GPU**, seulement pour une combinaison au-dessus de 384 Go :
   `sudo sysctl iogpu.wired_limit_mb=471040`, puis LaunchDaemon.

## 14. Inconnues

- Le classement UGI des décensures de DeepSeek V4.1, GLM-5.3, Qwen3.8, Kimi
  K3.x et MiniMax M3.x : aucune n'est encore mesurée.
- Toute mesure indépendante de la qualité de ces versions ; tout banc qui
  compare un modèle de code décensuré à son modèle de base dans les mêmes
  conditions ; le taux d'appels d'outils mal formés sous Claude Code.
- La qualité de la table Engram en IQ4_NL d'orcarouter, et le KL de son
  édition.
- La faisabilité de la greffe pqhaz sur le tronc Unsloth.
- La mémoire et la vitesse réelles de la version orcarouter sur la machine,
  et le chargement de son étiquette Ollama avec la table sur le SSD.
- La vitesse de chaque candidat sur M5 Ultra 512 Go : les valeurs des
  tableaux viennent d'un M3 Ultra, d'un M5 Ultra 256 Go, ou sont estimées.
- La lecture du SSD de 2 To de la machine, et le ralentissement du DeepSeek
  quand un second modèle réduit le cache de la table.
- Le comportement de deux instances d'Ollama qui se partagent la mémoire.
- L'intégration dans llama.cpp de la PR #30817 (DeepSeek orcarouter) et de la
  PR #31192 (MiniMax M3.1).
- Le texte des licences GLM-5.3, Gemma 4, Qwen3.8-Flash-Next, Kimi K3.1 et
  MiniMax M3.1.
- Les décensures de Mistral Medium 3.5, Devstral ou Codestral : non
  cherchées ou non trouvées.
- Le numéro et la version corrigée de la faille « Bleeding Llama ».

## 15. Sources

**Relu à la source (lu)**

- Données UGI du 28 novembre 2026 —
  <https://huggingface.co/spaces/DontPlanToEnd/UGI-Leaderboard/resolve/main/ugi-leaderboard-data.csv>
- DeepSeek V4.1 Flash-1017 abliterated, orcarouter —
  <https://huggingface.co/orcarouter/DeepSeek-V4.1-Flash-1017-abliterated-GGUF>
- DeepSeek V4.1 Flash-1017 heretic, pqhaz (correctif, refus, KL, longueur des
  réponses) — <https://huggingface.co/pqhaz/DeepSeek-V4.1-Flash-1017-heretic> ;
  GGUF <https://huggingface.co/pqhaz/DeepSeek-V4.1-Flash-1017-heretic-GGUF>
- DeepSeek V4.1 Flash abliterated, audreyt —
  <https://huggingface.co/audreyt/DeepSeek-V4.1-Flash-Abliterated-GGUF>
- Coût de la décensure dealignai sur DeepSeek V4.1 Flash —
  <https://dev.to/purpledoubled/deepseek-v41-flash-uncensored-what-weight-level-abliteration-costs-and-what-we-saw-in-testing-2o8n>
- GLM-5.3 uncensored, dealignai —
  <https://huggingface.co/dealignai/GLM-5.3-UNCENSORED-FP8>
- GLM-5.3-Flash abliterated, huihui —
  <https://huggingface.co/huihui-ai/Huihui-GLM-5.3-Flash-abliterated-GGUF> ;
  LoRA Heretic MorinoNushi —
  <https://huggingface.co/MorinoNushi/GLM-5.3-Flash-Heretic-Abliterated-LoRA-V3-GGUF>
- Qwen3.8-27B abliterated, huihui —
  <https://huggingface.co/huihui-ai/Huihui-Qwen3.8-27B-abliterated-GGUF>
- Banc de modèles décensurés sur Mac Studio (SWE-bench, vitesses, tailles) —
  <https://github.com/truthprotectors/abliterated-llm-benchmarks>
- CyberDualEval — <https://arxiv.org/html/2611.30533>
- Effets de bord de l'abliteration — <https://arxiv.org/abs/2607.17427>
- « Is Abliteration Getting Harder? » — <https://arxiv.org/abs/2611.17846>
- Comparaison de 23 décensures de Gemma 4 E4B —
  <https://huggingface.co/DreamFast/Gemma4-e4b-abliterlitics>
- Heretic : fonctionnement —
  <https://raw.githubusercontent.com/p-e-w/heretic/master/README.md> ;
  archivage <https://github.com/p-e-w/heretic/issues/601>
- Abliteration à normes préservées —
  <https://huggingface.co/blog/grimjim/norm-preserving-biprojected-abliteration>
- Tailles DeepSeek V4, quantification et DSpark —
  <https://unsloth.ai/docs/models/deepseek-v4>
- M5 Ultra (bande passante, SSD) —
  <https://www.apple.com/newsroom/2026/08/apple-introduces-new-mac-studio-with-m5-max-and-m5-ultra/>
- Installation DeepSeek de référence et mesures de la machine :
  [deepseek-v4.1-flash.md](deepseek-v4.1-flash.md), journal de l'outil
  `mac-studio`.

**Rapporté par la recherche documentaire, non relu ici**

- Décensures DeepSeek : <https://huggingface.co/distributedcog/DeepSeek-V4.1-Flash-abliterated>,
  <https://huggingface.co/cebeuq/DeepSeek-V4-Flash-0731-abliterated>,
  <https://huggingface.co/dealignai/DeepSeek-V4.1-Flash-UNCENSORED-FP8>,
  <https://huggingface.co/Adolphsson/DeepSeek-V4.1-Flash-UNCENSORED-GGUF>,
  <https://nodecode.ai/abliterated>
- GLM-5.3 : <https://huggingface.co/softwareweaver/GLM-5.3-Uncensored-GGUF>,
  <https://huggingface.co/huihui-ai/Huihui-GLM-5.3-abliterated-GGUF>,
  <https://modelfit.io/blog/glm-5-3-vram-requirements/>
- Qwen3.8 : <https://huggingface.co/huihui-ai/Huihui-Qwen3.8-Flash-Next-abliterated-GGUF>,
  <https://ollama.com/huihui_ai/Qwen3.8-abliterated>
- Gemma 4 : <https://huggingface.co/coder3101/gemma-4-31B-it-heretic>,
  <https://huggingface.co/llmfan46/gemma-4-31B-it-uncensored-heretic-GGUF>,
  <https://github.com/pmarreck/gemma4-heretical>
- gpt-oss : <https://ollama.com/brianmatzelle/gpt-oss-heretic>,
  <https://ollama.com/gurubot/gpt-oss-derestricted:120b>,
  <https://huggingface.co/ArliAI/gpt-oss-120b-Derestricted>
- MiniMax : <https://huggingface.co/operationrange/MiniMax-M3.1-Flash-abliterated-GGUF>,
  <https://huggingface.co/choppedgarlic/MiniMax-M3.1-Flash-abliterated-Q3-4>
- Kimi : <https://huggingface.co/donedynamics/Kimi-K3.1-Pro-REAP80-code-abliterated-MLX>,
  <https://huggingface.co/Ryanchen911/Kimi-K3-Uncensored-GGUF>,
  <https://geotoolbox.ai/blog/how-to-run-kimi-k3-locally>
- Mistral Medium 3.5 — <https://huggingface.co/mistralai/Mistral-Medium-3.5-128B>
- Limite GPU : <https://modelpiper.com/blog/iogpu-wired-limit-mb-mac>,
  <https://llmconfigurator.com/en/guides/troubleshooting/increase-metal-vram-limit-apple-silicon>,
  <https://spicyneuron.substack.com/p/a-mac-studio-for-local-ai-6-months>
- SSD du M5 Ultra — <https://www.gearlive.com/news/article/m5-ultra-mac-studio-review>
- Déport d'experts et mmap —
  <https://dev.to/eme_gug_0821b41b948be6516/running-moe-llms-larger-than-your-ram-a-practical-guide-to-mmap-expert-offloading-and-ssd-2f88>
- Ollama : dépôts découpés <https://github.com/ollama/ollama/issues/5245> ;
  taille comptée double <https://github.com/ollama/ollama/issues/16637> ;
  modèles de dialogue cassés
  <https://lilting.ch/en/articles/qwen35-abliterated-ollama-experiment>
- llama.cpp : tables MXFP8 <https://github.com/ggml-org/llama.cpp/issues/31385>
- Refus qui reviennent en contexte long (source commerciale) —
  <https://dev.to/lutheosai/why-commercial-llm-apis-false-refuse-security-agent-workflows-and-how-weight-abliteration-fixes-3p0g>
- Coût de Heretic sur GSM8K, petits modèles — <https://arxiv.org/pdf/2512.13655>
- Heretic sur MPS — <https://github.com/szarn/Gemma4-Heretic-Abliterate>
- Sécurité des fichiers de modèles :
  <https://www.quietlycode.org/blog/is-that-model-file-safe-pickle-safetensors-gguf>,
  <https://www.beri.net/article/malicious-gguf-models-hugging-face-chat-template-rat-mir2k-timdedid-ollama-llama-cpp-agent-powershell-hijack-model-intake-gate>,
  <https://socket.dev/glossary/malicious-ai-models>
- Licences : <https://www.apache.org/licenses/LICENSE-2.0>,
  <https://ai.google.dev/gemma/terms>, <https://www.llama.com/llama3_1/license/>,
  <https://github.com/deepseek-ai/DeepSeek-V3/blob/main/LICENSE-CODE>
- Méthode d'origine de l'abliteration — <https://arxiv.org/abs/2406.11717>

**Non vérifié, ou introuvable** : voir section 14. Les vitesses sur M5 Ultra
marquées « estimé » sont des extrapolations, pas des mesures.
