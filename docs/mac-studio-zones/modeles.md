# Modèles et serveurs — état au 26 novembre 2026, et propositions à tester

Quels modèles ouverts faire tourner sur le Mac Studio (M5 Ultra, 512 Go) pour
les deux usages décrits dans le [README](README.md) : l'analyse médicale en
local, et les agents de code en continu. Ce document propose des combinaisons
et un protocole d'essai ; il ne tranche pas, parce que rien n'a encore tourné
sur la machine.

**À lire avant tout.**

- Les sorties de modèles bougent chaque mois : ce relevé est daté, à refaire
  avant l'achat ou l'installation.
- Presque tous les scores viennent des éditeurs eux-mêmes. Quand une mesure
  indépendante existe, elle est nettement plus basse.
- Chaque fait porte son niveau de confiance en fin de document. Cinq pages
  ont été relues directement ; le reste vient d'une recherche documentaire.
- Les tailles en mémoire sont celles des fichiers. Il faut ajouter la mémoire
  de travail de chaque conversation en cours, non chiffrée ici.

## 1. En bref

- **Code.** Le meilleur modèle qui tient dans la machine avec une licence
  libre est GLM-5.3-Flash (204 Go). Sur la seule mesure indépendante lue, il
  réussit 37 % des tâches là où les meilleurs modèles fermés en réussissent
  65 %. Une file d'agents locale produira donc plus d'échecs et demandera plus
  de relecture qu'avec un modèle en ligne.
- **Médical.** Aucun modèle de la sélection n'a de résultat publié en
  français médical, et toutes les fiches de modèles médicaux excluent l'usage
  clinique autonome. Les grands modèles généralistes font mieux que les
  spécialistes de taille moyenne. Le choix se fera sur un essai avec le
  praticien, pas sur un classement.
- **Serveur.** Aucun banc d'essai publié ne dit quel serveur débite le plus
  sur cette machine avec de gros modèles, et aucun n'offre de pause intégrée.
  À mesurer.

## 2. Ce qui borne le choix

| Contrainte | Conséquence |
| --- | --- |
| 512 Go partagés entre deux serveurs | environ 200 à 300 Go pour le code, le reste pour le médical |
| Par défaut macOS ne laisse qu'environ 75 % de la mémoire au GPU (384 Go) | réglage système à relever pour dépasser, à refaire à chaque démarrage |
| Compression des modèles (4, 6 ou 8 bits) | 4 bits est le compromis courant ; en dessous, la qualité chute sans mesure fiable |
| Licence | exclut ou complique certains modèles pour un usage professionnel |
| Français | seul un modèle de la sélection l'annonce explicitement |

## 3. Usage code

### Sélection

| Modèle | Taille (4 bits) | Licence | Mesure indépendante (Terminal-Bench 4.0) | Remarque |
| --- | --- | --- | --- | --- |
| **GLM-5.3-Flash** (Z.ai) | 204 Go | MIT | 37,4 % | meilleur modèle qui tient avec une licence libre ; demande 256 Go ou plus |
| **Qwen3.8-Flash-Next** | 112 Go | communautaire Qwen, accès sur demande | non mesuré | rapide ; l'éditeur le dit « préversion expérimentale » |
| **MiniMax M3.1 Flash** | 248 Go | communautaire MiniMax | 25,3 % | usage commercial soumis à déclaration ; moins bon que GLM à l'indépendant |
| **DeepSeek V4.1 Flash-1017** | 432 Go, dont environ 123 Go de tables Engram ; environ 300 Go en mémoire si elles restent sur le SSD (pic de 297 Go mesuré sur M3 Ultra) | MIT | 31,8 % (42,3 % annoncés par l'éditeur) | lit les images ; mémoire de travail presque nulle même à un million de jetons ; moins bon que GLM à l'indépendant ; détail dans [deepseek-v4.1-flash.md](deepseek-v4.1-flash.md) |
| **Qwen3.8-27B** | environ 17 Go (estimation) | Apache 2.0 | non mesuré | petit, licence la plus simple, bon pour les sous-tâches |
| **Ripple-65B Preview** | environ 40 Go (estimation) | Apache 2.0 | non mesuré | sorti le 4 novembre, scores annoncés par l'éditeur seulement |

Pour situer : sur ce même banc, Claude Fable 5.2 et Opus 5.5 sont à 65,2 %.
Les modèles ouverts qui s'en approchent (Kimi K3.1 Pro, 63,6 %) pèsent plus
d'un téraoctet et ne tiennent pas. Qwen 4 Max (48,5 %) n'est pas distribué.

Pour la complétion pendant la frappe, Qwen2.5-Coder 7B reste le choix par
défaut.

### Propositions

| | C1 — Qualité | C2 — Débit | C3 — Léger |
| --- | --- | --- | --- |
| Agents | GLM-5.3-Flash | Qwen3.8-Flash-Next | Qwen3.8-27B, plusieurs en parallèle |
| Sous-tâches | Qwen3.8-27B | Qwen3.8-27B | le même |
| Complétion | Qwen2.5-Coder 7B | Qwen2.5-Coder 7B | Qwen2.5-Coder 7B |
| Mémoire des fichiers | environ 226 Go | environ 134 Go | environ 22 Go |
| Débit rapporté | environ 31 jetons/s pour une requête ; gagne peu en parallèle | 60 à 85 jetons/s en boucle d'agent | 139 jetons/s cumulés à 8 requêtes (mesure communautaire, 8 bits) |
| Licence | libre | à relire, avec restrictions | libre |
| Pour qui | tâches difficiles, peu nombreuses | beaucoup de tâches moyennes | laisser presque toute la machine au médical |

**GLM-5.3-Flash sous charge.** Deux sources secondaires se contredisent sur
son débit pour une seule requête sur M5 Ultra : environ 31 jetons/s pour
l'une, 76 pour l'autre (réglages non précisés). La seconde donne aussi 71
jetons/s cumulés à 2 requêtes et 92 à 4 : le débit total ne monte que
d'environ 20 % en passant de 1 à 4 requêtes, quand Qwen3.8-27B le multiplie
par trois sur la même plage. Chaque agent supplémentaire ralentit donc presque
d'autant les autres. C1 convient à un ou deux agents à la fois ; pour
beaucoup de tâches en parallèle, C2 ou C3 débitent plus. Aucune de ces valeurs
n'a été relue à la source ni mesurée sur la machine.

Point d'attention sur C1 : la version pour Mac de GLM-5.3-Flash ne fonctionne
pas avec la bibliothèque MLX standard, et son modèle de dialogue embarqué est
plus ancien que le correctif de l'éditeur sur les appels d'outils. À vérifier
en premier.

### Outils d'agent

- **OpenCode** : très actif, c'est le choix par défaut pour les modèles
  locaux.
- **mini-swe-agent** : l'outil utilisé par les bancs d'essai ; adapté à des
  ouvriers de file sans interface.
- **Claude Code branché sur un serveur local** : les éditeurs publient leurs
  scores avec lui, donc les modèles y sont réglés. Non pris en charge par
  Anthropic, et son démarrage consomme environ 33 000 jetons.

## 4. Usage médical

### Sélection

| Modèle | Taille (4 bits) | Licence | Mesures indépendantes (en anglais) | Remarque |
| --- | --- | --- | --- | --- |
| **Baichuan-M3-235B** (médical) | 142 Go | Apache 2.0 | MedQA 88,9 ; MedXpertQA 40,9 | meilleur de la comparaison ; évalué en anglais et chinois ; pas de version MLX trouvée |
| **gpt-oss-120b** (généraliste) | environ 65 Go | Apache 2.0 | MedQA 89,0 ; MedXpertQA 35,3 | aucune clause médicale dans la fiche |
| **Mistral Medium 3.5 128B** (généraliste, lit les images) | 78 Go | MIT modifiée, exception pour les grandes entreprises | aucune | le seul à annoncer le français |
| **Ling-3.0-flash-Santé** (médical) | 80 Go | MIT | aucune (éditeur : MedQA 94,2) | scores non reproduits |
| **MedGemma 27B** (médical) | 16 Go | conditions Google HAI-DEF | MedQA 83,3 ; MedXpertQA 25,2 | dépassé par les grands modèles |
| **Gemma 4 31B** (généraliste, lit les images) | environ 18 Go (estimation) | Apache 2.0 | aucune | léger, plus de 35 langues |

### Trois réserves qui pèsent plus que le classement

1. **Usage clinique exclu par les fiches.** Baichuan : « pour la recherche et
   la référence uniquement ; ne remplace pas un diagnostic ou un traitement
   professionnel ». Ling-Santé : ne doit pas « diagnostiquer, prescrire, trier
   ou décider d'un traitement de façon autonome ». MedGemma : ses sorties ne
   sont pas destinées à orienter directement un diagnostic ou une prise en
   charge. Le praticien reste le décideur, et cela doit être écrit.
2. **Aucun score en français.** Un jeu d'examens médicaux français existe
   (MediQAl, 32 603 questions), sans résultat publié pour ces modèles.
3. **Les scores sont fragiles.** Une étude montre une chute de 82 % à 51 % de
   bonnes réponses quand on retire les choix proposés, les modèles médicaux
   spécialisés perdant le plus.

### Les modèles d'accompagnement

| Besoin | Proposition | Limite |
| --- | --- | --- |
| Recherche dans le corpus (RAG) | Qwen3-Embedding-8B + Qwen3-Reranker-4B (Apache 2.0), ou BGE-M3 (MIT) | aucun banc d'essai médical français trouvé |
| Dictée | Cohere Transcribe (Apache 2.0, français pris en charge) | pas d'horodatage ni de séparation des locuteurs |
| Lecture de documents scannés | dots.ocr ou LightOnOCR-2 | l'écriture manuscrite est très mal lue en local : ne pas s'y fier pour une ordonnance manuscrite |
| Imagerie et résultats de laboratoire | MedGemma 1.5 4B | conditions d'usage restrictives ; non évalué sur plusieurs images |

### RAG ou entraînement ?

Commencer par le RAG : il ne modifie pas le modèle, se corrige en changeant
les documents, et une revue de la littérature le recommande pour répondre à
partir de textes de référence. L'entraînement se justifie plus tard, pour une
tâche étroite avec des exemples annotés. Sur cette machine il se limite à des
adaptateurs légers (LoRA) ; réentraîner entièrement un grand modèle est hors
de portée. Aucune vitesse d'entraînement mesurée sur M5 Ultra n'a été trouvée.

### Propositions

| | M1 — Meilleur score | M2 — Français d'abord | M3 — Léger |
| --- | --- | --- | --- |
| Modèle | Baichuan-M3-235B | Mistral Medium 3.5 128B | gpt-oss-120b |
| Mémoire des fichiers | 142 Go | 78 Go | environ 65 Go |
| Force | meilleur à l'indépendant | français annoncé, lit les images | licence la plus simple, bon score |
| Faiblesse | français inconnu ; serveur llama.cpp imposé | aucun score médical | français inconnu |

Les trois s'accompagnent des mêmes modèles de RAG, de dictée et de lecture de
documents (une vingtaine de Go au total).

## 5. Serveur d'inférence

| Serveur | Traite plusieurs requêtes ensemble | Interfaces | À savoir |
| --- | --- | --- | --- |
| **llama.cpp** (`llama-server`) | oui, par défaut | OpenAI et Anthropic | un précédent rapporté de fonctionnement en bac à sable avec GPU |
| **oMLX** | oui | OpenAI et Anthropic | Apache 2.0, cache des conversations sur disque ; seul banc d'essai en parallèle lu sur M5 Ultra |
| **mlx-lm** | oui | OpenAI | plantages du système signalés avec de longs textes en parallèle, non corrigés |
| **Ollama** | annoncé récemment sur Mac | OpenAI et Anthropic | nature exacte du traitement parallèle non précisée |
| **LM Studio** | oui | OpenAI | application propriétaire |

Proposition : essayer `llama-server` en premier pour les deux serveurs (deux
interfaces, précédent en bac à sable), et oMLX en concurrent pour le débit.

Trois faits qui touchent directement l'architecture :

- **Aucun serveur n'offre de pause ni de vidage de file.** La pause décrite
  dans [analyse-securite.md](analyse-securite.md) est à construire : une porte
  devant le serveur, plus le gel du processus.
- **Aucune mesure publiée** ne dit en combien de temps un processus gelé rend
  le GPU à l'autre, ni comment deux processus se partagent le GPU. macOS
  n'offre pas de priorité GPU entre programmes.
- **Consommation** : 385 W au maximum selon Apple, soit au plus environ
  3 400 kWh par an à pleine charge permanente.

## 6. Combinaisons pour la machine entière

| Combinaison | Fichiers de modèles | Tient sous la limite par défaut (384 Go) ? | Commentaire |
| --- | --- | --- | --- |
| M3 + C1 | environ 310 Go | oui, avec peu de marge | qualité code maximale, médical léger |
| M2 + C1 | environ 325 Go | oui, juste | idem, français côté médical |
| M1 + C2 | environ 295 Go | oui | médical le mieux noté, code rapide |
| M1 + C1 | environ 390 Go | non, limite à relever | les deux plus gros ; marge faible pour les conversations |
| M1 + C3 | environ 185 Go | oui, largement | priorité nette au médical |

**Point de départ proposé : M2 + C1**, puis M1 + C2 en comparaison. Ce choix
est une hypothèse de travail, à confirmer ou renverser par les essais.

## 7. Protocole d'essai

Tout se déroule sur la machine, zone par zone. Les seuils sont des
propositions, à ajuster avec le praticien et les devs.

### Code

1. **Jeu d'essai.** Vingt tâches réelles déjà résolues dans vos dépôts, dont
   le correctif est connu et couvert par des tests.
2. **Déroulé.** Chaque candidat (C1, C2, C3) traite chaque tâche trois fois,
   avec le même outil d'agent.
3. **Mesures.** Part des tâches dont les tests passent sans aide ; part des
   appels d'outils mal formés ; durée par tâche ; jetons par seconde cumulés à
   1, 2, 4 et 8 requêtes ; vitesse de lecture d'un long texte.
4. **Seuil proposé.** Retenir un modèle s'il réussit au moins une tâche sur
   deux sans aide. En dessous, la file produit plus de relecture que de
   travail utile.
5. **Premier contrôle sur C1.** Vérifier que les appels d'outils de
   GLM-5.3-Flash fonctionnent avec le serveur retenu avant tout le reste.

### Médical

1. **Jeu d'essai.** Cinquante cas en français, anonymisés ou fictifs,
   préparés par le praticien avec la réponse attendue : résumés de comptes
   rendus, questions sur un dossier, lecture de résultats.
2. **Déroulé.** Chaque candidat (M1, M2, M3) répond, avec et sans RAG. Le
   praticien note à l'aveugle.
3. **Mesures.** Faits inventés ; omissions importantes ; qualité du français ;
   exactitude des passages cités ; temps de réponse.
4. **Contrôle objectif.** Un extrait du jeu d'examens français MediQAl, avec
   et sans les choix proposés.
5. **Seuil proposé.** Aucun fait inventé sur les résumés. Un modèle qui
   invente est écarté, quel que soit son score par ailleurs.

### Machine

1. **Pause.** En pleine charge côté code, mesurer le délai avant que le
   médical retrouve son débit normal, pour chacun des trois crans d'arrêt.
2. **Priorité.** Temps de réponse du praticien, file pleine contre machine au
   repos.
3. **Dose.** Débit obtenu de chaque côté aux réglages 25, 50 et 75 %.
4. **Endurance.** Vingt-quatre heures à pleine charge : température, baisse de
   débit, plantage.
5. **Bac à sable.** Le serveur retenu démarre et utilise le GPU sous son
   profil restreint.

## 8. Points réglementaires à remettre au DPO

Faits relevés par une recherche documentaire ; les textes officiels n'ont pas
pu être ouverts depuis cet environnement. Les liens sont donnés pour
vérification. Ceci n'est pas un avis juridique.

- **Règlement européen sur l'IA.** Le règlement (UE) 2026/1744 reporterait au
  2 août 2028 les obligations « haut risque » pour l'IA intégrée à un
  dispositif médical — <https://eur-lex.europa.eu/eli/reg/2026/1744/oj>
- **Dispositif médical.** Selon le guide MDCG 2019-11 (révision de juin 2025),
  un logiciel qui fournit une information servant à une décision diagnostique
  ou thérapeutique relève au moins de la classe IIa. C'est la finalité
  déclarée qui compte —
  <https://health.ec.europa.eu/document/download/b45335c5-1679-4c71-a91c-fc7a4d37f12b_en>
- **HAS.** Guide « Premières clefs d'usage de l'IA générative en santé »
  (30 octobre 2025) —
  <https://www.has-sante.fr/jcms/p_3703115/fr/premieres-clefs-d-usage-de-l-ia-generative-en-sante>
- **HAS et CNIL.** Projet de guide sur l'IA en contexte de soins, en
  consultation au printemps 2026, version finale non confirmée —
  <https://www.cnil.fr/sites/default/files/2026-03/guide_has_cnil_recommandations_ia.pdf>
- **Code de déontologie médicale.** Le décret n° 2026-691 du 27 juillet 2026
  ajouterait un article imposant des précautions de sécurité des soins et de
  confidentialité lors de l'usage d'une IA —
  <https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000054541620>

La question à poser au DPO : quelle finalité est déclarée pour l'outil
médical (aide à la rédaction et à la recherche documentaire, ou aide à la
décision) ? Elle détermine si le logiciel est un dispositif médical.

## 9. Sources et niveau de confiance

**Relu directement le 26 novembre 2026**

- GLM-5.3-Flash : licence MIT, 320 milliards de paramètres dont 18 actifs —
  <https://huggingface.co/zai-org/GLM-5.3-Flash>
- Sa version pour Mac : 204 Go, bibliothèque `mlx-vlm` obligatoire, 256 Go
  ou plus — <https://huggingface.co/mlx-community/GLM-5.3-Flash-4bit>
- Terminal-Bench 4.0 indépendant, mis à jour le 19 novembre —
  <https://www.vals.ai/benchmarks/terminal-bench-4>
- Baichuan-M3-235B : licence, base, mention d'usage —
  <https://huggingface.co/baichuan-inc/Baichuan-M3-235B>
- Comparaison médicale indépendante (article MedPsy, tableaux 2, 6, 7, 9) —
  <https://arxiv.org/html/2611.02011v1>

**Rapporté par la recherche documentaire, non relu ici**

- Fiches des autres modèles de code :
  <https://huggingface.co/Qwen/Qwen3.8-Flash-Next>,
  <https://huggingface.co/MiniMaxAI/MiniMax-M3.1-Flash>,
  <https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1017>,
  <https://huggingface.co/Qwen/Qwen3.8-27B>
- Fiches des autres modèles médicaux :
  <https://huggingface.co/inclusionAI/Ling-3.0-flash-Sante-fp8>,
  <https://huggingface.co/openai/gpt-oss-120b>,
  <https://huggingface.co/mistralai/Mistral-Medium-3.5-128B>,
  <https://huggingface.co/google/medgemma-27b-it>,
  <https://huggingface.co/google/gemma-4-31B-it>
- Fragilité des scores médicaux — <https://arxiv.org/abs/2611.00460>
- Jeu d'examens français MediQAl — <https://arxiv.org/abs/2507.20917>
- Lecture de documents français — <https://arxiv.org/abs/2602.11960>
- RAG ou entraînement — <https://pmc.ncbi.nlm.nih.gov/articles/PMC13585368/>
- Serveurs : <https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md>,
  <https://github.com/jundot/omlx>,
  <https://github.com/ml-explore/mlx-lm/issues/1666>
- Débit en parallèle sur M5 Ultra —
  <https://github.com/jundot/omlx/discussions/4953>
- Consommation — <https://support.apple.com/en-us/102027>
- Outils d'agent — <https://github.com/sst/opencode/releases>

**Non vérifié, ou introuvable**

- Toute performance en français médical des modèles cités.
- Les tailles marquées « estimation ».
- Les débits en jetons par seconde (sources secondaires ou communautaires).
- Le texte exact des licences communautaires Qwen et MiniMax, et le seuil de
  l'exception de la licence Mistral.
- Le fonctionnement de Baichuan-M3 et de Ling-Santé sur Mac.
- La fiabilité des appels d'outils une fois les modèles compressés.
- Tout banc d'essai en parallèle sur un M5 Ultra 512 Go avec un gros modèle.
- Les textes réglementaires officiels.
