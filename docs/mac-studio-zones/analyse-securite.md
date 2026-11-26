# Analyse de sécurité — une démonstration par solution

Ce document accompagne les schémas du [README](README.md). Pour chaque
solution il dit : ce qui protège les données, ce qui pourrait casser cette
protection, comment on le vérifie, et ce qui reste comme risque.

**Statut : conception.** Rien n'a été exécuté sur le Mac Studio. Chaque test
ci-dessous est marqué *à exécuter* : tant qu'il n'a pas tourné sur la machine,
la mesure correspondante est une intention, pas une preuve. Les faits tirés de
sources externes portent leur niveau de confiance (section Sources).

Ce document n'est pas un avis juridique. Les qualifications RGPD et HDS sont à
valider par le DPO.

## 1. Ce qu'on protège, et contre qui

### Les données patients

Tout ce qui suit est traité comme une donnée patient et vit sur le volume
chiffré de la zone médicale :

- les dossiers et le corpus brut, ainsi que leurs dérivés (textes extraits) ;
- l'index vectoriel du RAG : des vecteurs peuvent être en partie reconvertis
  en texte ;
- les poids affinés et adaptateurs issus d'un entraînement sur ces dossiers :
  un modèle peut restituer des fragments de ce qu'il a appris ;
- les journaux de questions et de réponses du serveur médical.

### Un modèle ne lit pas de fichiers

Un modèle reçoit du texte et rend du texte. Ce qui peut lire le disque, c'est
le **programme qui le sert** (avec les droits de son compte) et les **outils**
qu'un agent lui branche. Toute l'analyse porte donc sur deux questions : sous
quel compte et dans quelle cage tourne le serveur d'inférence code, et où
tournent les agents de code.

### Les attaquants considérés

| Id | Attaquant | Ce qu'il a au départ |
| --- | --- | --- |
| T1 | Dev curieux ou malveillant | un accès légitime à la zone code |
| T2 | Poste de dev volé ou infecté | les identifiants d'un dev |
| T3 | Attaquant Internet | rien |
| T4 | Appareil compromis sur le réseau du cabinet | un accès au LAN |
| T5 | Agent de code qui déraille (ou injection dans un prompt) | les outils qu'on lui a donnés |
| T6 | Voleur du Mac | la machine éteinte |
| T7 | Prestataire d'hébergement du VPS | le trafic qui passe par le VPS |

Hors périmètre : un praticien qui exfiltre volontairement ses propres données,
un attaquant étatique, les attaques matérielles sur une machine allumée.

## 2. P0 — le socle, et la référence « tout en local »

Schéma : [p0-socle-tout-local.excalidraw](p0-socle-tout-local.excalidraw).
P0 est à la fois une solution complète (sans devs) et la base obligatoire des
trois autres.

| Mesure | Bloque | Dépend de |
| --- | --- | --- |
| FileVault, pas d'ouverture de session automatique | T6 | réglage macOS |
| Données sur un volume APFS chiffré à part, avec son propre mot de passe, démonté hors usage | T6, et tout attaquant logiciel pendant les heures où il est démonté | discipline ou automatisme de démontage ; mot de passe **non** enregistré dans un trousseau |
| Propriétaire unique du volume = compte médical, droits `700`, « Owners: Enabled » | tout autre compte de la machine | à vérifier après chaque montage |
| Compte praticien standard, compte admin séparé | élévation triviale | réglage macOS |
| Interface web avec login, écoute sur l'adresse LAN uniquement | T4 en partie, T3 | configuration du service |
| Pare-feu sortant (LuLu) : les programmes d'inférence n'appellent pas Internet | fuite par télémétrie ou mise à jour | règles LuLu |
| iCloud Drive et synchronisations coupés sur le compte médical | fuite silencieuse vers le cloud | réglage macOS |
| Sauvegardes chiffrées, hors ligne | T6, rançongiciel | procédure |
| Mac dans un VLAN séparé du Wi-Fi invité et des objets connectés | T4 | routeur |

**Failles possibles.** Un volume monté est lisible par `root` : toute
élévation de privilèges sur l'hôte pendant les heures d'usage donne les
données. Un mot de passe de volume enregistré dans le trousseau annule le
démontage. Une sauvegarde non chiffrée contourne tout. Le LAN est le maillon
le moins maîtrisé : un poste du cabinet infecté voit l'interface web.

**Risque résiduel.** Compromission d'un poste du cabinet, ou vol de la machine
allumée et déverrouillée.

## 3. Où tourne l'inférence code — voies A à D

Schéma : [voies-inference-code.excalidraw](voies-inference-code.excalidraw).
Une VM Linux ordinaire n'a pas accès au GPU Apple. Les modèles de code
tournent donc soit sur l'hôte, soit dans une VM particulière, soit ailleurs.

### Voie A — processus natif en cage (socle recommandé)

Le serveur d'inférence code est un programme macOS natif, lancé au démarrage
sous un compte de service dédié, dans un bac à sable (profil Seatbelt, via
`sandbox-exec`). C'est le montage que Docker Model Runner utilise lui-même sur
macOS.

Pour atteindre un fichier patient, un attaquant doit franchir, dans l'ordre :

1. **l'authentification** : sans identifiant de dev, aucun octet n'atteint le
   serveur ;
2. **le serveur d'inférence** : il faut y trouver une faille exécutant du
   code, car il n'offre aucune fonction de lecture de fichiers ;
3. **le bac à sable** : le profil n'autorise en lecture que le dossier des
   modèles publics et les bibliothèques système, un port d'écoute, aucune
   connexion sortante ;
4. **le compte de service** : il n'a aucun droit sur le volume patients ;
5. **le chiffrement** : hors heures d'usage, le volume n'est pas monté.

Les étapes 3 et 4 se franchissent ensemble par une faille du noyau macOS.
L'étape 5 ne se franchit pas par logiciel.

**Failles possibles.**

- Faille du noyau ou du pilote GPU. Le bac à sable doit laisser passer l'accès
  au GPU (`AGXDeviceUserClient`, `IOSurfaceRootUserClient`, service de
  compilation Metal) : cette surface reste exposée au processus en cage.
- Profil de bac à sable trop large, ou élargi « pour que ça marche » lors
  d'un dépannage.
- `sandbox-exec` est marqué obsolète par Apple. Il fonctionne et des produits
  majeurs en dépendent, mais Apple peut le retirer : à revérifier à chaque
  mise à jour majeure de macOS.
- Mémoire GPU partagée entre les deux serveurs d'inférence. Aucune fuite
  connue de ce type n'est documentée ici ; c'est un risque théorique à citer.
- Poids affinés médicaux copiés par erreur dans le dossier des modèles publics.

**Risque résiduel.** Un dev authentifié exploite une faille du serveur
d'inférence **et** une faille du noyau macOS, pendant que le volume est monté.

### Voie B — VM Linux à GPU paravirtualisé

Podman avec libkrun : la VM Linux voit un GPU virtuel, et Vulkan y est traduit
en Metal sur l'hôte. Seul llama.cpp (moteur Vulkan) en profite, pas MLX.

- **Ce qui protège** : une frontière d'hyperviseur autour du serveur
  d'inférence, à condition qu'aucun dossier de l'hôte ne soit monté.
- **Coût** : environ 75 à 80 % de la vitesse native selon l'éditeur, moins
  selon d'autres retours. Non mesuré sur cette machine.
- **Failles possibles** : la pile GPU virtuelle (virtio-gpu, traduction
  Vulkan) est une surface d'attaque récente côté hôte ; un dossier partagé
  ajouté plus tard ; l'hyperviseur lui-même.
- **Risque résiduel** : évasion de VM par la pile GPU virtuelle.

### Voie C — VM macOS

- **Ce qui protège** : hyperviseur, comme B.
- **Coût** : le GPU virtuel d'un invité macOS annonce un profil bridé. Une
  seule source, commerciale, rapporte que MLX y reste rapide et que llama.cpp
  y est très ralenti sans contournement non documenté.
- **Failles possibles** : celles de B, plus une dépendance à des comportements
  qu'Apple ne garantit pas.
- **Verdict** : à ne retenir qu'après un essai chiffré sur la machine.

### Voie D — une deuxième machine pour les données patients

- **Ce qui protège** : aucune donnée patient sur la machine où les devs ont un
  accès. C'est la seule étanchéité qui ne dépend d'aucun logiciel.
- **Coût** : l'analyse médicale n'a plus les 512 Go, ou il faut deux grosses
  machines.
- **Failles possibles** : l'erreur humaine (copie d'un fichier d'une machine à
  l'autre), le réseau commun.
- **Verdict** : contredit l'objectif d'une machine unique ; à garder comme
  repli si aucun risque résiduel logiciel n'est acceptable.

## 4. P1 — API seule

Schéma : [p1-api-seule.excalidraw](p1-api-seule.excalidraw). Les devs gardent
leur code et leurs agents sur leurs machines. Le Mac n'expose qu'un point
d'accès d'inférence.

| Attaquant | Chemin | Ce qui le bloque |
| --- | --- | --- |
| T1 dev | envoie des requêtes forgées au serveur | voie A, étapes 2 à 5 |
| T2 poste volé | utilise le certificat et la clé du dev | révocation individuelle ; ensuite comme T1 |
| T3 Internet | attaque le VPS, puis le tunnel | certificat client exigé au VPS, **et** clé par dev vérifiée sur le Mac : prendre le VPS ne suffit pas |
| T5 agent | l'agent tourne chez le dev : il n'a aucun outil sur le Mac | par construction |
| T7 hébergeur | lit le trafic au VPS | il voit du code de dev, jamais une donnée patient ; chiffrement de bout en bout possible en option |

**Failles possibles en plus de la voie A.** Le client de tunnel tourne sur
l'hôte : c'est un programme de plus, tenu à jour, sous le compte de service.
Une règle `pf` mal écrite laisse le compte de service joindre l'interface web
médicale. Une clé de dev partagée entre deux personnes rend le journal
inutilisable.

**Risque résiduel.** Celui de la voie A.

## 5. P2 — P1 + VM Linux de dev

Schéma : [p2-vm-de-dev.excalidraw](p2-vm-de-dev.excalidraw). Les devs ont en
plus un shell, dans une VM Linux sans GPU, sans dossier partagé, sans
presse-papiers partagé. Le tunnel SSH se termine dans la VM : l'hôte n'a ni
compte distant ni port exposé.

| Attaquant | Chemin | Ce qui le bloque |
| --- | --- | --- |
| T1 dev | cherche les données depuis son shell | la VM n'a aucun disque de l'hôte ; `pf` lui interdit le LAN et l'hôte, sauf le port d'inférence |
| T1 dev | attaque le serveur d'inférence depuis la VM | voie A |
| T5 agent | un agent autonome dans la VM | mêmes limites que le dev : il ne voit que la VM |
| T3 Internet | attaque SSH | clé par dev, pas de mot de passe |

**Failles possibles en plus de P1.**

- Un shell est une surface bien plus large qu'une API.
- Les règles `pf` sur l'interface de la VM ne survivent pas à un redémarrage
  si elles ne sont pas rechargées, et le nom de l'interface (`bridge100`)
  peut changer. Sans elles, la VM voit le LAN.
- La dérive : un dossier partagé ajouté un jour « pour dépanner ».
- Évasion de l'hyperviseur.

**Risque résiduel.** Règles réseau non rechargées après un redémarrage, ou
évasion de VM ; puis celui de la voie A.

### La file de tâches (usage continu de la machine)

Objectif : que le GPU travaille en permanence. Les devs empilent des tâches
dans la VM ; des agents les exécutent jour et nuit, y compris quand les postes
des devs sont éteints. La file et les agents vivent **dans la VM** : c'est
elle qui leur fournit un shell et des dépôts, et c'est elle qui les contient.

Le GPU est partagé selon trois priorités :

1. le praticien, toujours servi d'abord ;
2. les devs en direct ;
3. la file de tâches, qui occupe tout le reste.

Comme les deux serveurs d'inférence sont séparés, il faut un arbitre, et il
est **tenu par le côté médical** : la commande ne circule que du médical vers
le code, jamais l'inverse. Elle offre deux réglages.

**Arrêter la zone code à tout moment**, sur trois crans :

| Cran | Effet | Délai visé | Ce qui est rendu au médical |
| --- | --- | --- | --- |
| Pause | le serveur code est gelé sur place | le plus court possible | tout le GPU ; la mémoire reste occupée |
| Déchargement | les modèles de code sont retirés de la mémoire | quelques secondes | GPU et mémoire |
| Coupure | serveur code arrêté, VM suspendue, tunnel fermé | quelques secondes | tout, et plus aucun accès distant |

La pause se déclenche aussi toute seule dès qu'une requête médicale arrive.
Les deux autres crans sont un bouton dans l'interface du praticien.

**Ces délais sont des objectifs, pas des mesures.** Aucun serveur d'inférence
n'offre de pause intégrée, et aucune mesure publiée ne dit en combien de temps
un processus gelé rend le GPU à un autre. La pause est donc à construire (une
porte devant le serveur code, plus le gel du processus) et à chronométrer sur
la machine avant de promettre quoi que ce soit au praticien. Voir
[modeles.md](modeles.md), partie « Serveur d'inférence ».

**Doser la part du code**, par un curseur de 0 à 100 % et des plages horaires
(par exemple 20 % pendant les consultations, 100 % la nuit). macOS n'offre
pas de quota de GPU par programme : la dose est obtenue indirectement, par le
nombre de requêtes que le serveur code traite en parallèle, par des temps de
repos imposés entre deux requêtes, et par la taille des modèles qu'il a le
droit de charger. Le pourcentage affiché sera donc approximatif tant qu'il
n'a pas été étalonné sur la machine.

La mémoire est répartie par budgets fixes (une part réservée au médical,
jamais prêtée), pour qu'un modèle de code ne puisse pas évincer le modèle
médical.

Conséquence pour les devs : une tâche peut être interrompue à tout instant.
La file doit donc reprendre seule une tâche coupée, et les agents doivent
traiter « serveur indisponible » comme une attente, pas comme une erreur.

### Ce que font les agents : commit, push, preuves

Schéma : [tache-d-agent.excalidraw](tache-d-agent.excalidraw). Un agent
clone le dépôt, code, lance les tests, fait ses commits, pousse seul sa
branche et joint ses preuves (sortie des tests, captures, journal de ce qu'il
a fait) à une demande de fusion. Un dev relit le code et les preuves, puis
fusionne à la main.

Pousser tout seul suppose que la VM détienne des identifiants git. C'est le
nouvel objet de valeur de la zone code, et il se protège ainsi :

| Mesure | Ce qu'elle empêche |
| --- | --- |
| Un compte robot par dépôt, jamais l'identifiant personnel d'un dev | qu'un vol d'identifiant ouvre tous les dépôts d'une personne |
| Droit d'écriture limité aux branches `agent/*` | qu'un agent modifie la branche principale |
| Branche principale protégée côté forge, fusion réservée à un humain | qu'un agent détourné publie du code sans relecture |
| Aucun droit de publication (paquets, mises en production) dans la VM | qu'un agent détourné atteigne les utilisateurs finaux |
| Identifiants à durée courte, révocables un par un | qu'une fuite reste exploitable longtemps |
| Sorties Internet de la VM limitées à une liste (forge, dépôts de paquets) | qu'un agent envoie du code ou un identifiant ailleurs |

La barrière finale est la **relecture humaine avant fusion**. Elle n'a de
valeur que si la protection de branche est réglée sur la forge, pas dans la
VM : un agent détourné contrôle tout ce qui est dans la VM.

Les preuves sont produites par l'agent lui-même : elles aident la relecture,
elles ne la remplacent pas. Un agent peut joindre une sortie de test
flatteuse. La preuve qui compte est celle que la forge rejoue de son côté
(intégration continue) sur la branche poussée.

Aucun de ces points ne touche les données patients : le pire cas ici est du
mauvais code poussé sur une branche d'agent, ou un identifiant de robot volé.

**Ce que cela ajoute comme risques.**

- La commande d'arrêt et de dose est le **seul flux qui va du médical vers le
  code**. Elle ne transporte aucune donnée, mais les devs voient quand leur
  débit baisse, donc quand le praticien travaille. À inscrire dans l'AIPD ; à
  remplacer par des plages horaires fixes si ce renseignement est jugé gênant.
- Le programme qui applique la commande agit sur le serveur code avec des
  droits d'administration : il doit être minimal, sans entrée venant de la
  zone code.
- Des agents autonomes tournent sans surveillance. Un agent détourné par un
  contenu piégé (dépôt, page web) agit avec les droits de la VM : il peut
  abîmer ou divulguer du **code**, pas atteindre une donnée patient. La VM a
  besoin d'Internet (dépôts, paquets) : c'est par là que du code pourrait
  fuir.
- Une machine chargée en continu rend une activité anormale moins visible :
  la revue des journaux du proxy doit porter sur qui et quoi, pas sur le
  volume.
- Un entraînement médical long bloque la file. C'est le comportement voulu,
  mais il faut le dire aux devs.

**Tests à ajouter** (*à exécuter*) :

- lancer une requête médicale pendant que la file tourne à plein, et mesurer
  que le délai de réponse du praticien reste celui d'une machine au repos ;
- appuyer sur chaque cran d'arrêt en pleine charge, et mesurer le délai réel
  avant que le GPU et la mémoire soient rendus ;
- régler le curseur à 25, 50 et 75 %, et relever le débit obtenu de chaque
  côté.

**Limite honnête sur le « 100 % ».** Le taux d'occupation réel dépendra du
serveur d'inférence (traitement de plusieurs requêtes en parallèle) et du
nombre de tâches en attente. Non mesuré.

## 6. P3 — passerelle physique

Schéma : [p3-passerelle-physique.excalidraw](p3-passerelle-physique.excalidraw).
Un mini-PC dédié, dans son propre VLAN, est la seule machine joignable de
l'extérieur. Le routeur n'autorise de la passerelle vers le Mac qu'un port.

| Attaquant | Chemin | Ce qui le bloque |
| --- | --- | --- |
| T3 Internet | doit d'abord prendre la passerelle | puis un seul port vers le Mac, puis la voie A |
| T1 dev | comme P1 | voie A |
| T4 LAN | la passerelle n'est pas dans le VLAN médical | routeur |

**Failles possibles.** Une règle de routeur trop large ; une passerelle mal
tenue à jour ; un routeur grand public incapable de faire des VLAN.

**Risque résiduel.** Celui de la voie A, après compromission préalable d'une
machine séparée. C'est la proposition où le Mac n'exécute aucun logiciel
d'accès distant et n'ouvre aucune connexion vers Internet.

## 7. Par rapport à « tout en local »

| | P0 | Avec accès distant (P1 à P3) |
| --- | --- | --- |
| Surface d'attaque | LAN et accès physique | + un chemin entrant et un serveur de plus sur l'hôte |
| Risque résiduel propre | poste du cabinet compromis | + faille du serveur d'inférence combinée à une faille noyau |
| Entretien | mises à jour macOS | + certificats par dev, revue de journaux, tests mensuels, mises à jour du serveur et du tunnel |
| AIPD | pas de tiers | tiers à décrire, mesures et preuves à tenir à jour |
| Usage de la machine | médical seulement | partagé avec trois devs |
| Évolution du pipeline médical | sur place uniquement | développée à distance sur données synthétiques, installée sur place |
| GPU | tout pour le médical | partagé : un entraînement médical ralentit les devs, et inversement |

**Limites imposées aux devs.** Aucune donnée réelle, donc pas de débogage sur
un cas réel. Pas de shell sur le Mac en P1 et P3. Modèles publics uniquement.
Débit réduit pendant les entraînements médicaux.

**Limites imposées au praticien.** Monter le volume en début de séance.
Respecter des fenêtres d'entraînement. Installer lui-même, ou via un
administrateur local, les nouvelles versions du pipeline.

**Ce que le cloisonnement ne permet pas.** Si un dev doit un jour intervenir
sur les données réelles, il devient sous-traitant avec accès : c'est un autre
régime (contrat, habilitation, question HDS), que cette architecture sert
justement à éviter.

## 8. Les tests

Schéma : [preuves.excalidraw](preuves.excalidraw). Tous *à exécuter* sur la
machine ; les noms (`_llmcode`, `/Volumes/Patients`, ports) sont des exemples
qui seront fixés dans le guide d'installation. À lancer à l'installation,
après chaque mise à jour de macOS, puis chaque mois.

| # | Ce qu'on démontre | Test | Résultat attendu |
| --- | --- | --- | --- |
| 1 | Sans identifiant, pas d'accès | depuis l'extérieur : `curl https://<point-d-accès>/v1/models` sans certificat | refus avant toute réponse du serveur |
| 2 | Aucun port ouvert sur la box | depuis l'extérieur : `nmap -Pn <adresse publique du cabinet>` | aucun port ouvert |
| 3 | Le compte de service ne lit pas les données | `sudo -u _llmcode ls /Volumes/Patients` | `Permission denied` |
| 4 | Les droits du volume sont appliqués | `diskutil info /Volumes/Patients` | `Owners: Enabled`, volume chiffré |
| 5 | Le bac à sable refuse hors du dossier modèles | lancer le même profil sur `cat /etc/hosts` | refus |
| 6 | Le serveur code ne voit que des modèles publics | `curl http://127.0.0.1:<port>/v1/models` | liste identique au dossier public |
| 7 | La zone code ne joint pas le médical | sous `_llmcode` (et depuis la VM en P2) : `curl -m 5 http://<ip-lan>:<port-médical>/` | échec de connexion |
| 8 | Le volume est démonté hors usage | relevé nocturne : `mount` | `/Volumes/Patients` absent |
| 9 | Rien d'inattendu n'écoute | `sudo lsof -nP -iTCP -sTCP:LISTEN` | uniquement les services prévus |
| 10 | La VM n'a aucun partage (P2) | dans la VM : `mount` ; sur l'hôte : configuration de la VM | aucun système de fichiers de l'hôte |

Le test 3 n'a de valeur que si le test 4 passe : sur un volume monté sans
gestion des propriétaires, tous les comptes lisent tout.

Chaque sortie de test est horodatée et conservée ; c'est la trace à joindre à
l'AIPD.

## 9. Sources et niveau de confiance

Relevé le 2026-11-26.

**Lu sur la source primaire**

- Mac Studio : 512 Go uniquement avec M5 Ultra (le M5 Max plafonne à 128 Go) —
  <https://www.apple.com/mac-studio/specs/>
- Docker Model Runner : sur macOS les moteurs ne tournent pas dans un
  conteneur et sont isolés par seatbelt / `sandbox-exec` —
  <https://docs.docker.com/ai/model-runner/>

**Rapporté par une recherche documentaire, non relu ici**

- Conteneurs Linux d'Apple sans accès GPU —
  <https://github.com/apple/container/discussions/62>
- Podman + libkrun, 75-80 % de la vitesse native —
  <https://developers.redhat.com/articles/2025/06/05/how-we-improved-ai-inference-macos-podman-containers>,
  <https://ramalama.ai/docs/misc/MACOS_INSTALL/>
- Accès Metal sous bac à sable : autorisations IOKit nécessaires —
  <https://github.com/anthropics/sandbox-runtime/issues/560>
- Profil prêt à l'emploi pour `llama-server` en bac à sable —
  <https://github.com/aldur/sandboxed-ai>
- GPU dans un invité macOS (source unique, commerciale) —
  <https://github.com/trycua/cua/blob/main/blog/gpu-passthrough-macos-vms.md>
- Filtrage `pf` du trafic d'une VM sur `bridge100`, et ses limites —
  <https://github.com/andreasmuenster/macvm>
- Chiffrement par volume APFS —
  <https://support.apple.com/guide/security/volume-encryption-with-filevault-sec4c6dc1b6e/web>
- LuLu, pare-feu sortant libre et gratuit —
  <https://github.com/objective-see/LuLu>

**Non vérifié, à établir sur la machine**

- Un service de démarrage combinant compte dédié et `sandbox-exec` avec accès
  Metal : montage standard, mais non essayé.
- Qu'un volume APFS verrouillé soit illisible même pour `root` : compréhension
  courante, sans source Apple explicite trouvée.
- Que LuLu filtre bien les services de démarrage sans interface.
- Les performances réelles des voies B et C sur un M5 Ultra.
