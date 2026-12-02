# Prompt — récap mensuel des heures

Colle tout ce qui suit dans une session neuve ouverte sur `/workspace`, en remplaçant
`AAAA-MM` par le mois voulu (ex. `2026-12`). Lance-le le 1er ou le 2 du mois suivant :
les transcripts du début de mois sont archivés au bout de ~2 semaines, l'archive est
lue mais autant la solliciter le moins possible.

---

Fais-moi le récap en heures du mois **AAAA-MM**. Trois fichiers dans `notes/heures/` (non
versionné, pas de commit) :

1. `notes/heures/historique-AAAA-MM.md` — tous chantiers ;
2. `notes/heures/historique-devtools-AAAA-MM.md` — l'extrait tooling ;
3. `notes/heures/suivi-AAAA-MM.md` — l'historique « pro », lisible par n'importe qui
   (client, équipe), projets **devtools** (Devcontainer Tools), **Local-LLM** et
   **Symptems**.

Si les fichiers du mois précédent existent dans `notes/heures/`, lis-les d'abord en entier et
reproduis exactement leur format ; ce qui suit fait foi s'ils manquent ou divergent.

## Sources — les deux, toujours

- `~/.claude/projects/*/*.jsonl`, sans les sous-dossiers `subagents/`.
- `~/.claude/archive/projects/<projet>/<session>.tar.gz`, extraits dans un dossier
  vierge du scratchpad ; titres dans `~/.claude/archive/index.tsv` (id, projet, date,
  titre). Sans l'archive, la première moitié d'un mois lu tard disparaît.

Déduplique par id de session. Retiens tout transcript dont au moins un message tombe
dans le mois (fuseau Europe/Paris), en ne gardant que ces messages-là.

**Sessions automatiques, écartées et comptées dans la méthode** : tout projet sous
`-tmp-` (tests e2e du bot : `-tmp-reel-*`, `-tmp-tutor-e2e-*`, `-tmp-practice-e2e-*` ;
sondes `-tmp-claude-*`), `-workspace-apps-cours-kevledev--tmp-navidev-test-claude` et
`-workspace--tmp-barecheck`. Vérifie la liste des projets du mois : un nouveau projet
`-tmp-*` ou `*--tmp-*` est automatique.

## Calcul (script Python dans le scratchpad, rien au jugé)

- Événements : chaque message `user` / `assistant` horodaté.
- Par transcript : écart > 20 min = pause ; 3 min d'amorce au premier événement de
  chaque bloc.
- Grille d'une minute, **union** sur toutes les sessions (pas de somme) ; une minute
  couverte par *k* chantiers vaut 1/k pour chacun. Pour les sous-chantiers devtools, la
  minute se partage entre toutes les étiquettes (chantier ou sous-chantier) actives.
  Donne aussi la somme brute, le pic de sessions simultanées et la borne haute devtools
  (union des seules sessions devtools, sans partage).
- Réel : `1 d = 8 h`, `floor(h/8*4 + 0.5)/4`, `<0.25d` quand c'est 0 ; totaux à une
  décimale.
- **Compact** (lecture « facture ») : par chantier (ou sous-chantier), parcours ses
  jours actifs dans l'ordre et cumule tant que le cumul reste < 2 h et que le jour actif
  suivant est à ≤ 2 jours calendaires ; le groupe prend la date de son **dernier** jour
  et un libellé qui couvre tout le groupe. Heures `max(0.5, ceil(h*2)/2)` ; jours
  `floor(h/4 + 0.5)/2`, `<0.5d` quand c'est 0. Totaux compacts = somme des heures
  arrondies.

## Attribution

Liste chaque session (id court, début–fin, minutes, titre, 3–4 premiers prompts — prends
le texte des `<pasted_content>` et le nom des `<command-name>`, sinon les sessions
lancées par un prompt collé paraissent vides), puis étiquette-la à la main. Aucune
session sans étiquette avant de calculer.

Chantiers : `devtools`, `cours`, `ctr`, `pokopia`, `llm-local`, `convmap`, `un-truc`,
`minidebrid`, `signal`, `comm`, `homelab`, `symptems`, `purrpause`, `ragnarok`,
`divers`, `meta`. N'en crée un que pour un projet réellement nouveau.

- `devtools` : image `devcontainer-sandbox` (agent browser compris), CLI
  `@meitogi/devcontainer-cli`, patchs de l'extension Claude Code, notifier,
  `vscode-notify`, extensions VS Code, outillage du workspace (`wtf`, registre des
  ports). Sous-chantiers `image-cli`, `notify-ext`, `patchs`, `recherche`.
- `llm-local` (projet **Local-LLM** dans le suivi) : le Mac Studio à deux zones (médical / code), ses modèles, son
  installation, `docs/mac-studio-zones/`, toute question sur les LLM locaux.
- `meta` : les sessions de récap comme celle-ci, `/login`.

## Recoupement

`git log` du mois et tags (`git for-each-ref --sort=creatordate refs/tags`) de
`/workspace` et des dépôts sous `packages/`, `extensions/`, `apps/`. Toute version citée
existe en tag ; aucun fait absent des prompts ou de git.

## Fichiers 1 et 2 — historiques

En-tête « Source » (nombre de transcripts, courants / archivés, comptés), bloc
d'activité (un `■` par jour actif), **deux tableaux** en blocs de code — « Historique
compact » puis « Historique réel » —, lignes `JJ/MM/AAAA  chantier  X.Xh  Yd  libellé`
triées du plus récent au plus ancien puis par heures décroissantes. Puis les totaux par
chantier en deux colonnes (réel, compact), le sous-total « Dont devtools » (fichier 1),
« Ce qui change par rapport au mois précédent » (fichier 1), « Releases du mois » tiré
des tags (fichier 2), le détail par jour (jours sans session regroupés sur une ligne) et
la méthode de calcul.

## Fichier 3 — suivi

Écrit pour quelqu'un qui ne connaît pas les projets : phrase de présentation par projet,
tableau « En résumé » (temps en `h min`, jours de 8 h en demi-journées), un paragraphe
par projet sur ce qui a été livré, puis un seul tableau `Date | Projet | Ce qui a été
fait | Temps`, et « Comment le temps est compté » avec le temps mesuré hors arrondis.

**Lignes du tableau, regroupées à la journée** : pars des lignes **compactes** des
trois projets (après les retraits ci-dessous). Par projet, dans l'ordre des dates,
cumule les lignes tant que le total reste sous 8 h ; la ligne qui fait atteindre ou
dépasser 8 h ferme le groupe. Le reste en fin de mois forme une dernière ligne. Chaque
groupe devient **une** ligne : date `JJ/MM → JJ/MM` (premier et dernier jour), libellé
qui énumère ce qui a été fait, temps `X h (Y j)` avec `Y` en demi-journées au plus
proche (`floor(h/4 + 0.5)/2`, minimum `0,5 j`). Tableau trié par date de fin. Aucune
ligne ne reste en minutes ou en une ou deux heures isolées.

Règles fixées par Kev :

- Langage courant : ni noms de sessions, de branches, de rollouts ni de sous-chantiers ;
  « livraison » plutôt que « PR » (garde le numéro de PR quand il est sûr) ;
  « Extension Claude Code », jamais « extension IA » ; « tokens », jamais « jetons ».
- Retire : tout ce qui touche à ragnarok, les lignes d'étude ou de recherche (« Étude »,
  « point d'avancement » sans livrable), les bilans d'heures eux-mêmes, et toute ligne
  hors des trois projets.
- **Symptems** tourne dans son propre devcontainer : ses transcripts ne sont pas ici.
  Cherche `notes/heures/historique-symptems-AAAA-MM.md` (ou demande à Kev de le coller : il le
  produit là-bas avec le prompt générique d'historique) ; s'il manque, laisse la section
  et la ligne du résumé « à compléter » et dis-le, sans rien inventer. Toutes ses lignes
  comptent pour Symptems, y compris son chantier `devcontainer` (l'environnement de
  Symptems) ; seules ses lignes `meta` (bilans d'heures) sont retirées. Les
  environnements sont mesurés séparément : le suivi le précise.

## Fichier 3 — section « Récap Discord »

À la fin du suivi, avant « Comment le temps est compté », un bloc à coller tel quel
dans un post Discord, **sans heures ni jours** :

`````
````
> **Activité <mois en lettres> AAAA**
> ■■■■■■■■■■■■■■■■■
```
30/11          local-llm   DeepSeek V4.1 Flash, Ollama, accès distant
26/11 → 27/11  local-llm   Mac Studio 2 zones : recherche et
                           propositions d'isolation, analyse sécurité
02/11          devtools    Notifications via l'extension VS Code Notify
```
````
`````

- Un `■` par jour actif sur les trois projets.
- Lignes plus fines que le tableau du suivi : un groupe par sujet, date simple ou
  période `JJ/MM → JJ/MM`, du plus récent au plus ancien ; projet en minuscules
  (`devtools`, `local-llm`, `symptems`) ; libellé de ~45 caractères, continué sous la
  colonne s'il faut. Sous 2 000 caractères (limite d'un message Discord).
- Chaque libellé dit la nature du travail : **Fix** quand c'en est un, **Update** avec
  ce que la mise à jour apporte (pas seulement les numéros de version), **recherche et
  propositions** pour une étude sans livrable, et ce qui est nouveau plutôt qu'une
  capacité qui existait déjà (« via l'extension VS Code Notify », pas
  « notifications depuis le container »). Un outil interne se décrit par ce qu'il
  permet (« chaque projet ses ports, plusieurs en parallèle sans collision »), pas par
  son nom (« registre des ports »).
- Mêmes retraits que le tableau du suivi.

## Réponse finale

Tableau des totaux (réel / compact) par chantier, les trois fichiers en liens, le récap
Discord recopié, les
choix d'étiquetage discutables (sessions limites, nouveaux chantiers) à faire
confirmer, et ce qui manque (Symptems, archive incomplète).
