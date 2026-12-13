> English : [code-style.md](code-style.md)

# Style de code — noms, idiomes, format

Comment le code qu'on écrit se lit et s'exécute : des noms clairs, aucun coût
caché, un seul format. Sur du code existant, on s'aligne sur ce qui l'entoure ;
les idiomes ci-dessous valent pour ce qu'on écrit.

La méta-règle : **la vitesse vaut d'être prise tant que la lisibilité tient.**

## Format

- **Prettier est le formateur, et personne ne formate à la main.** Tabulations,
  pas de `;`, guillemets simples, 120 colonnes : le `.prettierrc` de l'app.
  *Pourquoi* : une dispute de style se règle une fois, dans un fichier, et un
  diff ne montre que ce qui a changé.
- **Corriger le format en le lançant** : `node tools/gate/format.mjs --all --write`.
  *Pourquoi* : une correction à la main revient à la sauvegarde suivante.
- **Un composant est formaté et jugé lui aussi.** Un fichier `.svelte` passe par
  le plugin Svelte de Prettier ; ses blocs `<script>` reçoivent les règles de
  commentaires aux numéros de ligne du composant, son balisage et son `<style>`
  non. Une règle se coupe pour les composants dans `components` de
  `rules.config.mjs`, jamais dans le gate. Un fichier d'une pile que le kit ne
  juge pas (`.vue`, `.astro`, un `.svelte` sans le plugin) est « non mesuré » :
  sortie 2, jamais un succès.
- **Les commentaires ont leur propre page** : [comments.fr.md](comments.fr.md).

## Noms

- **Aucun nom d'une lettre ; un résultat accumulé s'appelle `res`, pas `out`.**
  Une seule lettre ne porte ni type ni intention, et chaque lecture coûte un
  retour à la déclaration. Raccourcir est permis, effacer non : `val` dit
  « valeur », `v` ne dit rien. `q` devient `query`, `k` `key`, `e` `err`. Les
  indices de boucle `i` et `j` restent.

## Idiomes

- **Lecture unique d'une propriété.** Une propriété lue plus d'une fois dans une
  portée est remontée dans une `const` en tête, chaînes profondes (`a.b.c`) et
  `.length` compris. *Pourquoi* : un seul déréférencement, et le nom dit ce que
  c'est.
- **Pas de `if` imbriqué sur la même valeur.** Deux niveaux qui testent une
  variable contre des seuils différents s'aplatissent en une chaîne
  `if / else if`, le plus restrictif d'abord. *Pourquoi* : le branchement devient
  linéaire et l'indentation perd un niveau.
- **`for…in` plutôt que `Object.entries` / `keys` / `values`.** Ces derniers
  allouent un tableau intermédiaire à chaque appel.
- **Pas de `Map` / `Set` par défaut.** Un objet simple et un tableau couvrent la
  recherche, le dédoublonnage et le comptage, et vont plus vite. Avant de prendre
  une `Map` parce que la clé est un objet, chercher un identifiant texte naturel.
  `Map` / `Set` se justifie pour des clés qui ne peuvent pas être du texte, une
  `.size` sans recalcul, ou un parcours dans l'ordre d'insertion avec des
  suppressions fréquentes.

## Config et clients

- **Une valeur ou un client dérivé de l'environnement se construit une fois, à
  l'import, dans le module qui le possède, et s'exporte comme constante.** Les
  appelants l'importent : pas de passage par paramètres, pas de paramètre par
  défaut qui n'existe que pour un test. *Pourquoi* : un paramètre ajouté pour un
  test change le code pour convenir à son test ; voir [tests.fr.md](tests.fr.md).

Vérifié par : [format.mjs](../../../tools/gate/format.mjs) pour la section Format,
[style-gate.mjs](../../../tools/gate/style-gate.mjs) pour les règles de
commentaires ; les puces de noms et d'idiomes sont lues, pas vérifiées.
