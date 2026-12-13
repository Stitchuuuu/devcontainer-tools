> English : [comments.md](comments.md)

# Commentaires — les huit sortes

La règle unique derrière tout : **un commentaire gagne sa ligne en épargnant au
lecteur un décodage — ni trop long, ni trop court.** Chaque fonction, méthode et
classe est documentée, un court `//` se place là où une étape ou un pourquoi le
mérite, et il n'y a d'essai nulle part.

## Fichiers

- [tools/gate/comments.mjs](../../../tools/gate/comments.mjs) — le compteur de commentaires et le contrôle JSDoc
- [tools/gate/style-gate.mjs](../../../tools/gate/style-gate.mjs) — les règles, les dérogations, le rapport
- [tools/gate/rules.config.mjs](../../../tools/gate/rules.config.mjs) — les budgets (0.20, 3 lignes, 80 caractères)

## Ce que la gate vérifie

| Id de règle | Ce qu'elle refuse |
|---|---|
| `ts/comment-ratio` | plus de 0.20 ligne de commentaire par ligne de code dans le corps d'un fichier |
| `ts/jsdoc-form` | une fonction, méthode ou classe sans JSDoc ; une JSDoc mal formée ; du markdown dans un commentaire |
| `comments/colour-glyph` | un emoji couleur, ou U+26A0, dans un commentaire |
| `docs/see-anchor` | un `@see` dont la page ou le titre n'existe pas |

**Ce que compte le 0.20.** Les lignes de commentaire dans le CORPS d'un fichier.
L'en-tête `//` du début, chaque JSDoc et les séparateurs `//----` sont exemptés :
cette page les impose, et une règle qui se déclenche sur ce qu'une autre exige est
une règle qu'on déroge. Les fichiers de test sont hors ratio. Une ligne de code
avec un commentaire en fin de ligne compte des deux côtés.

## Jamais, dans aucun fichier

L'historique du changement (`after review 3`, `this used to be`), un identifiant
de tracker (`TODO(F54)`, `B10`), une référence de session ou de plan (`SESSION
10`, `ROLLOUT §Decisions`), la paraphrase des vingt lignes qui suivent, une
bannière en caractères de tracé, une étiquette de titre (`WHAT THIS FILE COVERS`,
`WHAT THIS FILE DOES`), le nom et le chemin du fichier lui-même, un emoji couleur
— un marqueur est en ASCII — ou du **markdown** : pas de `**gras**`, pas de
titres, pas de listes. Les accents graves autour d'un identifiant sont la seule
exception ; l'emphase se fait en MAJUSCULES, comme partout ailleurs sur cette
page.

## Les huit sortes

### 1 · En-tête de fichier — `//` simple, tout en haut

**Jamais `/** */`.** Un commentaire de bloc se lie à la déclaration suivante, qui
en tête de fichier est un `import` — l'éditeur affiche alors l'aperçu du fichier
au survol de cet import.

**La longueur se règle sur ce que coûte l'explication de l'échec silencieux, pas
sur un compte.** La plupart des en-têtes tiennent en quatre lignes. Au-delà de
cinq, chaque ligne de plus doit nommer un échec ou une précondition distincte
plutôt que développer celle du dessus.

```js
// Drives one provider stream under the four guardrails.
//
// Hand-driven `.next()` : `for await` discards the generator's return value,
// which is the result. The `finally` closes the stream, or an aborted run
// leaks the HTTP body.
```

### 2 · JSDoc sur une fonction, méthode ou classe — `/** */`

Chaque fonction, méthode et classe en reçoit une, exportée ou non : ce que c'est,
ce qu'elle prend, ce qu'elle rend. Une classe reçoit la ligne qui la définit. Une
`const` liée à une fonction est une fonction ; un callback passé en argument n'en
est pas une.

```js
/** Holds the dictionary */
export class AbstractDictionary {
	/**
	 * @param {string}   path     Path to json file
	 * @param {string[]} locales  List of locales saved in the file
	 */
	constructor(path, locales) {

	/** Parse the content of the file on disk */
	parse(_text) {

	/**
	 * Translate a string or return original
	 * @param {string} locale
	 * @param {string} str  String to translate
	 * @returns {string}
	 */
	translate(locale, str) {
```

- **Une ligne, `/** x */`, quand une description rapide suffit** — 80 caractères
  au plus, aucune balise. Au-delà, la forme bloc : `/**` seul, prose en ` * `,
  ` */` seul.
- **3 lignes de prose au plus, une balise par ligne.** `@param {T} name` seul par
  défaut ; quelques mots de description quand le nom et le type ne le disent pas.
  Une ligne repliée sous une balise est de la prose.
- **Les types ne sont jamais abandonnés** : en `.js` / `.mjs` / `.cjs`,
  `@param {T}`, `@returns {T}` et `@typedef` SONT les types. Un objet en paramètre
  reçoit un `@typedef`, pas une esquisse `{` … `}` dans la description.
- **Raccourcir, jamais retirer.** Un bloc trop long perd de la prose, jamais le
  bloc.
- Une JSDoc ne coûte rien au ratio 0.20 — la règle l'impose et `ts/jsdoc-form` la
  borne. Un raisonnement qui dépasse trois lignes va derrière un `@see`, et un
  `@see` mort fait échouer la gate.

Une propriété d'objet et une const qui n'est pas une fonction prennent `//` :

```js
	// Path to dictionary file
	this.path = path
```

### 3 · `//` en ligne — une étape, ou un pourquoi

Court et précis, là où un lecteur en profite — pas sur chaque ligne. Nommer une
étape suffit ; il peut redire le code quand cela fait lire un passage plus vite.

```js
	// Don't spam IO with stats, cache for 100ms
	const now = Date.now()
	…
	// Reload on change
	if (!this.loadPromise || mtime !== this.loadedMtime) {
```

Ce qu'on coupe, c'est la prose narrative : l'essai de plusieurs lignes qui
justifie un choix, le récit de l'échec, l'historique du changement. Quand le
pourquoi EST non évident — un contournement de bibliothèque, une contrainte
externe — on le dit en une ou deux lignes :

```js
// VIEWS where Buffer.from(bytes) COPIES — a silent per-page duplication of a
// 40 MB batch.
const view = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
```

### 4 · Marqueur d'invariant — `CAREFUL:`, pour ce qu'un futur lecteur casse en voulant bien faire

Réservé à une règle qui ressemble à un choix de style arbitraire et n'en est pas
un. Le marqueur est le mot en ASCII : U+26A0 est dessiné en emoji couleur par
macOS, et `comments/colour-glyph` le refuse comme tout autre.

```js
// CAREFUL: the listener is attached BEFORE the first `await`, and that order IS
// the guarantee : an event fired while the file loads is otherwise lost. Moved
// below the await it still passes every test.
```

### 5 · Scénario par test — une ligne, seulement quand le nom du test ne le porte pas

Le nom du test dit ce qui est vérifié. Ce commentaire dit ce que coûte l'arrêt de
cette garantie. Un test nommé `a row still inside the TTL is believed` n'en reçoit
pas.

```js
	// An API key would reach a table every user of the practice can read.
	test('the API key is nowhere in the row, whatever the config held', async () => {
```

### 6 · Commentaire d'assertion en ligne — ce que cette ligne prouve

```js
		// The flag alone cannot tell « nobody is third-party » from « nobody is
		// saying anything ». This is what distinguishes them.
		assert.equal(view.observedAt, null)
```

### 7 · `@see` — un raisonnement qui a dépassé trois lignes

```js
/**
 * Streams the provider's response.
 * @see docs/history/streaming.md#stream-contract
 */
```

### 8 · `gate-ignore` — une dérogation, et la raison est obligatoire

Un marqueur nu échoue : la raison compte au moins 12 caractères, n'est pas un mot
de remplissage et ne redit pas l'id de la règle. Chaque dérogation s'affiche à
chaque lancement, et celle qui ne déroge plus à rien est signalée périmée.

```js
// gate-ignore-file ts/comment-ratio — a 12-line file whose one comment is the
// undici version constraint that explains its existence
```

`gate-ignore <id> — <raison>` déroge pour la ligne en dessous (pour
`ts/comment-ratio`, le bloc de commentaires en dessous) ; `gate-ignore-file <id>
— <raison>` déroge pour le fichier.

## Par sorte de fichier

Quel en-tête porte un test de chaque couche, ce que dit en haut un fichier de
config ou une migration : cette partie dépend de l'arbre propre à l'app et de sa
pile. Elle s'écrit à la création de l'app, dans une page à côté de celle-ci, en
une soixantaine de lignes. Les blocs `<script>` d'un composant suivent cette
page comme toute source.
