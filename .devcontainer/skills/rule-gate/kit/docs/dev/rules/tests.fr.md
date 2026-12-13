> English : [tests.md](tests.md)

# Tests — quoi écrire, et ce que la gate lance

Les tests livrent avec la fonctionnalité, sur la couche la plus basse qui atteint
le sujet.

- **Écrire des tests qui échouent si la fonctionnalité casse**, pas des tests qui
  exécutent des chemins de code. *Pourquoi* : un test qui ne peut pas passer au
  rouge ne prouve rien. Vérifier la charge utile autant que le genre du résultat :
  un test qui contrôle seulement qu'une intention a été lue comme `search` ne voit
  pas son argument perdu.
- **Les tests suivent le code, jamais l'inverse.** On choisit une conception sur
  ses mérites ; le coût de réécrire ses tests n'est jamais un argument, et on ne
  taille jamais le code pour qu'il soit plus facile à tester. *Exception* : un
  changement qui sert aussi le produit, comme un attribut ARIA ou un libellé.
- **Ne jamais exporter pour un test** : voir [structure.fr.md](structure.fr.md).
- **Remplacer une dépendance au niveau du module, jamais par un paramètre.**
  *Pourquoi* : un paramètre qui n'existe que pour un test est du code taillé pour
  son test. Un double n'est pas plus riche que la vraie chose, et un test reste
  sur le vrai type.
- **Les fichiers de test sont exemptés du budget de commentaires**, et portent
  l'en-tête que demandent les règles de commentaires : [comments.fr.md](comments.fr.md).
  Cette exemption n'autorise pas le récit de revue.

## Comment la gate délimite les tests

Un fichier de test est `*.test.*` ou `*.spec.*` par son seul nom (un utilitaire ou
une fixture sous `tests/` est du source), lancé par `node:test` et classé en
couches L1 à L4 selon son dossier (`layers` dans
[rules.config.mjs](../../../tools/gate/rules.config.mjs)) ; une couche sans
fichier s'affiche comme absente, jamais comme verte.

- **Sur un changement** (`gate --base <ref>`, ou le hook pre-commit sur
  `--staged`), seuls les tests que le changement atteint tournent : les fichiers
  de test modifiés, les tests qui importent un fichier modifié (directement ou
  par d'autres, via le graphe d'imports), et les tests qu'une ligne `map` lie à
  un chemin modifié. Le lancement affiche ce qu'il a choisi et ce qu'il a laissé.
- **La suite complète tourne** sur `--all`, et sur `--release <ref>` quand le
  changement touche un chemin `wide` : les dépendances, le fichier de format, la
  gate elle-même.
- **La première release** est une release sans tag atteignable depuis `HEAD` ;
  dans un monorepo, régler `tests.tagPrefix` (`'app-'`) pour que seuls les tags de
  cette app comptent.
- **Un lancement où aucun test n'a tourné est un échec**, jamais un succès.
- **Un fichier qui ne charge pas sous un `package.json` avec un `pretest`** est
  nommé avec lui (`--json` ajoute `pretest: { dir, script }`) : le lanceur ne
  lance jamais le script, le fichier compte quand même comme échoué.
- **Les `--import` et `--require` / `-r` d'un package** dans son script `test`
  sont passés aux fichiers qui en dépendent, résolus depuis son dossier (`--json`
  les liste dans `selection.nodeFlags`) ; ses autres options de node ne le sont pas.

Vérifié par : [run-tests.mjs](../../../tools/gate/run-tests.mjs), que
[gate.mjs](../../../tools/gate/gate.mjs) appelle en dernier ; les quatre premières
puces sont lues, pas vérifiées.
