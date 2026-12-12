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

	// Rule ids counted and printed at every run, never failing : how a rule the
	// tree already breaks ships before its cleanup. Empty in a new app.
	measured: [],
}
