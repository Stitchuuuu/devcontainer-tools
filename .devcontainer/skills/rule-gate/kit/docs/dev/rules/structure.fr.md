> English : [structure.md](structure.md)

# Structure — où vit un fichier

Ce qui va dans quel dossier, et quand un fichier mérite le sien. Une nouvelle app
n'a pas d'arbre à copier : ces règles l'empêchent de faire pousser les fourre-tout
habituels.

- **Un fichier vit avec son sujet**, jamais dans un dossier nommé d'après sa
  convention d'appel : ni `utils/`, ni `helpers/`, ni `classes/`. *Pourquoi* : un
  tel dossier regroupe par forme, et sépare des fichiers qui vont ensemble.
- **Un seul consommateur et moins d'environ 50 lignes de code, ce n'est pas un
  fichier** : on l'inline. *Pourquoi* : un petit module à un seul consommateur
  coûte plus au relecteur que le code qu'il contient, puisqu'il faut l'ouvrir
  pour constater qu'il ne fait rien. Un test n'est pas un consommateur.
- **Un registre garde son fichier**, quelle que soit sa taille. C'est une table
  de déclaration dont l'app se configure (routes, modales), consultée par sujet
  et augmentée d'une entrée par fonctionnalité. Il contient des données, pas de
  logique : le jour où il gagne une fonction au-delà de la table, l'exception
  tombe.
- **Un fichier passe dans un dossier partagé le jour où un second consommateur
  apparaît**, jamais par anticipation. *Pourquoi* : on devine mal le lieu
  partagé avant que le second consommateur montre ce qu'ils ont en commun.
- **Ne jamais exporter pour un test.** Un export dont le seul consommateur est
  son propre test va dans le test de ce qui l'utilise. *Pourquoi* : l'export
  élargit la surface du module pour rien dont le produit se serve.
- **Un nouveau dossier de premier niveau est une décision**, pas un détail
  d'implémentation : on la porte à l'humain. *Pourquoi* : elle change ce que
  chaque lecteur s'attend à trouver à la racine.
- **Importer par un alias stable, pas en remontant par `../`**, quand l'app en
  définit un. *Pourquoi* : une remontée relative casse quand les fichiers
  bougent. Le même dossier garde `./foo`.
- **Pas de fichier de log, pas de logger maison.** stdout est le canal de log,
  stderr le canal d'erreur. *Pourquoi* : où va la sortie est le choix de
  l'hôte, pas celui de l'app.

Vérifié par : lecture, pas de programme.
