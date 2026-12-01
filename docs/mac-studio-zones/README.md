# Mac Studio à deux zones — propositions à valider

Un Mac Studio (512 Go de mémoire, donc puce M5 Ultra) dans un cabinet. Deux
usages qui ne doivent jamais se croiser :

- **zone médicale** : le praticien interroge des modèles locaux sur des
  données patients, depuis son poste, sur le réseau du cabinet ;
- **zone code** : trois développeurs utilisent la puissance de la machine pour
  des modèles de code, à distance, sans jamais pouvoir lire une donnée patient.

Ce dossier contient les schémas à valider et l'analyse de sécurité de chaque
proposition. Rien n'est installé à ce stade. Le guide d'installation et
l'annexe AIPD seront écrits pour la proposition retenue.

## Par où commencer

1. Le socle commun, qui est aussi la référence « tout en local » : P0.
2. Les trois propositions d'accès distant : P1, P2, P3.
3. Où tournent les modèles de code (contrainte du GPU) : voies A à D.
4. Ce que deviennent les données médicales : cycle de vie.
5. Comment chaque frontière se démontre : preuves.
6. Le détail, les failles et les tests : [analyse-securite.md](analyse-securite.md).
7. Quels modèles et quel serveur, avec des combinaisons à essayer :
   [modeles.md](modeles.md). Le détail de DeepSeek V4.1 Flash (mémoire,
   installation, essai depuis Claude Code) :
   [deepseek-v4.1-flash.md](deepseek-v4.1-flash.md).
   Les modèles décensurés, classés (général, code) avec leur verdict
   d'installation sur la machine : [modeles-uncensored.md](modeles-uncensored.md).
   L'installation et la gestion d'Ollama sur la machine, avec le journal des
   étapes faites : outil `mac-studio`, dépôt à part.
8. Qui possède quoi, qui détient quelle clé, qui accède à quoi, en S1
   (données sur le Mac) et S2 (analyse seule) : [roles-et-acces.md](roles-et-acces.md).

Chaque schéma existe en trois formes : `.excalidraw` (modifiable, à déposer
sur excalidraw.com ou à ouvrir dans l'extension VS Code), `.svg` et `@2x.png`.

## P0 — socle médical, tout en local

![P0](p0-socle-tout-local@2x.png)

Source : [p0-socle-tout-local.excalidraw](p0-socle-tout-local.excalidraw)

## P1 — API seule (recommandée par défaut)

![P1](p1-api-seule@2x.png)

Source : [p1-api-seule.excalidraw](p1-api-seule.excalidraw)

## P2 — P1 + VM Linux de dev

![P2](p2-vm-de-dev@2x.png)

Source : [p2-vm-de-dev.excalidraw](p2-vm-de-dev.excalidraw)

### Parcours d'une tâche d'agent (P2)

![Tâche d'agent](tache-d-agent@2x.png)

Source : [tache-d-agent.excalidraw](tache-d-agent.excalidraw)

## P3 — passerelle physique

![P3](p3-passerelle-physique@2x.png)

Source : [p3-passerelle-physique.excalidraw](p3-passerelle-physique.excalidraw)

## Où tourne l'inférence code

![Voies](voies-inference-code@2x.png)

Source : [voies-inference-code.excalidraw](voies-inference-code.excalidraw)

## Cycle de vie des données médicales

![Cycle de vie](cycle-de-vie-donnees@2x.png)

Source : [cycle-de-vie-donnees.excalidraw](cycle-de-vie-donnees.excalidraw)

## Preuves

![Preuves](preuves@2x.png)

Source : [preuves.excalidraw](preuves.excalidraw)

## Rôles et accès

Le détail, les contrats et ce qu'il y a à faire pour chaque stack sont dans
[roles-et-acces.md](roles-et-acces.md).

![R0](r0-roles-et-contrats@2x.png)

![R1](r1-donnees-sur-le-mac@2x.png)

![R2](r2-analyse-seule@2x.png)

![R3](r3-acces-admin@2x.png)

![R4](r4-qui-accede-a-quoi@2x.png)

## Comparatif

| | P0 tout local | P1 API seule | P2 + VM de dev | P3 passerelle |
| --- | --- | --- | --- | --- |
| Ce que les devs obtiennent | rien | texte entrant, texte sortant | P1 + un shell dans une VM | P1 (+ espace de travail sur la passerelle) |
| Chemins entrants depuis Internet | 0 | 1 (API) | 2 (API + SSH vers la VM) | 1, qui s'arrête à la passerelle |
| Logiciel d'accès distant sur le Mac | aucun | client de tunnel + proxy | client de tunnel dans la VM | aucun |
| Frontière avec les données | pas de tiers | compte + bac à sable + chiffrement | idem, + hyperviseur pour le shell | idem, + machine et VLAN séparés |
| Changement pour le praticien | aucun | aucun | aucun | aucun |
| Matériel à ajouter | aucun | aucun (VPS existant) | aucun | un mini-PC, un routeur à VLAN |
| Charge d'entretien | faible | moyenne | la plus forte | moyenne, sur deux machines |
| Longueur de l'AIPD | la plus courte | moyenne | la plus longue | moyenne, la plus simple à défendre |

Tous les logiciels cités sont gratuits. Le seul coût possible est le matériel
de P3.

## Recommandation

Cela dépend de ce que les devs veulent faire de la machine.

- **Faire tourner la machine en continu avec une file de tâches d'agents :
  P2 sur la voie A.** Les agents ont besoin d'un endroit où tourner jour et
  nuit avec un shell et des dépôts ; la VM le leur donne et les contient.
- **Seulement appeler des modèles depuis ses propres outils : P1 sur la
  voie A.** C'est la plus petite surface : aucun dev n'a de shell sur la
  machine.
- **Si le DPO exige une séparation matérielle : P3**, la file de tâches
  vivant alors sur la passerelle.

Dans tous les cas le socle P0 s'applique d'abord, et le praticien garde la
priorité sur le GPU.

## Points à trancher

1. P1, P2 ou P3 ?
2. Le risque résiduel de la voie A (faille du noyau macOS exploitée par un dev
   authentifié) est-il acceptable, ou faut-il mesurer la voie B sur la machine ?
3. Qui lance le pipeline médical sur les vraies données : le praticien, ou un
   administrateur local habilité ?
4. Quelles métriques non nominatives ont le droit de remonter vers les devs
   (durée d'un entraînement, taux d'erreur), s'il y en a ?
5. Le réseau du cabinet sait-il isoler le Mac dans un VLAN ?

## Régénérer les schémas

Les schémas sont produits par [generate.mjs](generate.mjs) ; les commandes
sont dans son en-tête.
