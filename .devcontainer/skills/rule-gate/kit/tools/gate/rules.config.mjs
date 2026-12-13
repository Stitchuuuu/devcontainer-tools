// The gate's settings for this app : where the source is, and the budgets.
// The app owns this file — change a value here, never in the gate.
//
// gate-ignore-file ts/comment-ratio — a settings file : each comment is the doc of the value below it

export default {
	// Folders holding source. `.` is the whole app ; node_modules, dist, build,
	// coverage and dot-folders are always left out.
	roots: ['.'],

	// Path prefixes no rule looks at : generated code, vendored files, fixtures.
	ignore: [],

	// Folders whose `.md` pages carry the page budget.
	docs: ['docs'],
	pageBudget: { lines: 200, exempt: ['STACK.md', 'STACK.fr.md'] },

	// The lessons file : rule, *Why* and *How to apply*, one line each.
	lessons: { file: 'LESSONS.md', columns: 80 },

	// Body comment lines over code lines ; under `floor` code lines, not judged.
	commentRatio: { max: 0.2, floor: 10 },

	jsdoc: { proseLines: 3, oneLine: 80 },

	// What a component (`.svelte`) gets : Prettier's Svelte plugin, and each rule
	// on its `<script>`. `false` turns one off for components, listed at every run.
	components: {
		format: true,
		'ts/comment-ratio': true,
		'ts/jsdoc-form': true,
		'comments/colour-glyph': true,
		'docs/see-anchor': true,
	},

	// Rule ids counted and printed at every run, never failing : how a rule the
	// tree already breaks ships before its cleanup. Empty in a new app.
	measured: [],

	tests: {
		// A test file sits in the first layer whose folder holds it ; every other
		// one is L1. A layer with no file prints as absent, never as green.
		layers: { L2: ['tests/integration'], L3: ['tests/screens'], L4: ['tests/browser'] },

		// Links the import graph cannot see : a change under the key runs every
		// test under its folders. Example : { 'src/store': ['tests/store'] }.
		map: {},

		// Paths whose change makes a release run the whole suite : the shared
		// model, the stored format, the build config, the dependencies, the gate.
		wide: ['package.json', 'package-lock.json', '.prettierrc', 'tools/gate'],

		// Optional. In a monorepo, only the tags of this app count for « first
		// release » : a prefix such as 'app-'. Absent, any tag reachable from
		// HEAD counts. Example : tagPrefix: 'app-'.
		// tagPrefix: 'app-',
	},

	// The pages whose `path:NN` references and relative links are checked : the
	// app's top-level `.md` files when `top` is true, and every `.md` under
	// `folders`. `skip` holds frozen pages, never checked again.
	docRefs: { top: true, folders: ['docs'], skip: [] },
}
