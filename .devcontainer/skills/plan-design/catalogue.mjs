// The catalogue of plan pieces, as data : the 26 pieces, the default of each
// one per request type, and the 13 facts that override a default. No logic
// here ; pick.mjs reads it, the templates are named after it.
//
// A cell is 'in', '—' (out), 'if' (decided by a fact), or a short form : the
// piece is written, in that reduced shape.

// The request types, in the column order of every `cells` array below.
export const TYPES = ['bugfix', 'feature', 'app', 'refactor', 'migration', 'research', 'ops', 'docs']

// The short forms a cell can hold instead of 'in'.
export const SHORT_FORMS = ['1 line', '2 lines', 'the one test', 'the question']

// The pieces Kev validates on a picture ; they decide an 'if' on the validation page.
export const VISUAL = [4, 6, 7, 8, 10, 11, 12, 13]

// The pieces that outlive the plan : each is a committed page of the app's
// docs/, and the plan's DESIGN.md only links it.
export const PROMOTED = { 6: 'ARCHITECTURE.md', 7: 'DATA.md', 8: 'FLOWS.md', 14: 'STACK.md', 15: 'WHERE.md' }

// The five phases Kev validates an orchestration in, in order : the first three
// on the plan's validation page, before it starts ; the last two row by row, on
// the questions page. Every piece belongs to one of the first three (`phase`).
export const PHASES = [
	{ id: 'predesign', nameFr: 'Pré-conception' },
	{ id: 'mockups', nameFr: 'Maquettes' },
	{ id: 'flow', nameFr: 'Parcours' },
	{ id: 'final', nameFr: 'Affichage final' },
	{ id: 'test', nameFr: 'Vrai test' },
]

// The piece a bugfix's short forms are written in (the scale guard).
export const BUGFIX_HOME = 2

// `out` is the fact cited when the type leaves the piece out and no trigger
// speaks ; `outFor` replaces it for one type.
export const PIECES = [
	{
		id: 1,
		slug: 'brief',
		name: 'Brief',
		nameFr: 'En bref',
		phase: 'predesign',
		what: "5 to 10 lines in plain language : the need in Kev's words (quoted), who uses it, what « done » looks like, what it is not",
		tool: 'text',
		cells: ['in', 'in', 'in', 'in', 'in', 'in', 'in', 'in'],
	},
	{
		id: 2,
		slug: 'cause-and-fix',
		name: 'Cause and fix',
		nameFr: 'Cause et correctif',
		phase: 'predesign',
		what: 'the reproduction, the root cause with path:line, the fix, the test that goes red before and green after',
		tool: 'text + the failing test',
		cells: ['in', '—', '—', '—', '—', '—', '—', '—'],
		out: 'not a bugfix : no defect to reproduce',
	},
	{
		id: 3,
		slug: 'what-exists',
		name: 'What exists',
		nameFr: "L'existant",
		phase: 'predesign',
		what: 'the path — role map of the area touched (EXISTING.md)',
		tool: 'Explore sub-agents',
		cells: ['1 line', 'in', '—', 'in', 'in', 'in', 'in', 'in'],
		out: 'a new app : no code exists yet in the area',
	},
	{
		id: 4,
		slug: 'proposals',
		name: 'Proposals compared',
		nameFr: 'Propositions comparées',
		phase: 'predesign',
		what: '2 or 3 ways to do it in one table : what it changes for Kev, cost (files, sessions), risk, what it reuses ; recommended first',
		tool: 'text + one picture per proposal when the difference is visual',
		cells: ['—', 'in', 'in', 'if', 'in', '—', '—', '—'],
	},
	{
		id: 5,
		slug: 'solution',
		name: 'Technical solution, simply',
		nameFr: 'Solution technique, simplement',
		phase: 'predesign',
		what: 'one paragraph a non-specialist reads in 30 s, then the components and what each one does',
		tool: 'text',
		cells: ['2 lines', 'in', 'in', 'in', 'in', 'the question', 'in', '—'],
		out: 'docs only : no technical solution to explain',
	},
	{
		id: 6,
		slug: 'architecture',
		name: 'Architecture diagram',
		nameFr: "Schéma d'architecture",
		phase: 'predesign',
		what: 'the parts, what talks to what, where data sits, with icons',
		tool: 'diagram skill (.excalidraw + SVG)',
		cells: ['—', 'if', 'in', 'in', 'if', '—', 'if', '—'],
	},
	{
		id: 7,
		slug: 'data-model',
		name: 'Data model',
		nameFr: 'Modèle de données',
		phase: 'predesign',
		what: 'entities, fields and types, relations, where each lives (file, IndexedDB, table), who writes it, format version and compatibility rule',
		tool: 'table + diagram skill',
		cells: ['—', 'if', 'in', 'if', 'in', '—', '—', '—'],
	},
	{
		id: 8,
		slug: 'sequence-state',
		name: 'Sequence or state diagram',
		nameFr: "Schéma de séquence ou d'états",
		phase: 'flow',
		what: 'one flow that matters, step by step, or the states of one object and what moves it',
		tool: 'diagram skill',
		cells: ['—', 'if', 'in', 'if', 'in', '—', '—', '—'],
	},
	{
		id: 9,
		slug: 'interfaces',
		name: 'Interfaces',
		nameFr: 'Interfaces',
		phase: 'predesign',
		what: 'what the outside sees : routes, CLI commands and flags, file formats, events, with one example each',
		tool: 'text + examples',
		cells: ['—', 'if', 'in', 'if', 'if', '—', 'if', '—'],
	},
	{
		id: 10,
		slug: 'wireframes',
		name: 'Wireframes',
		nameFr: 'Maquettes filaires',
		phase: 'mockups',
		what: 'layout only, grey boxes, real labels, phone and desktop ; validated before any look',
		tool: 'generated .excalidraw (diagram skill helper) or an HTML wireframe page',
		cells: ['—', 'if', 'in', '—', '—', '—', '—', '—'],
	},
	{
		id: 11,
		slug: 'design-style',
		name: 'Design-style question',
		nameFr: 'Question de style',
		phase: 'mockups',
		what: 'one question with three pictures of the same screen : follow the platform, one style of its own, or reuse an existing theme',
		tool: 'a card on the validation page, pictures from real CSS',
		cells: ['—', '—', 'in', '—', '—', '—', '—', '—'],
		out: 'no new app with a UI : the style in place is kept',
	},
	{
		id: 12,
		slug: 'mockups',
		name: 'Mockups',
		nameFr: 'Maquettes',
		phase: 'mockups',
		what: "the real look : real HTML and CSS on the app's tokens, light and dark, phone and desktop, screenshots",
		tool: 'HTML page + agent-browser screenshots (visual-loop scripts)',
		cells: ['—', 'if', 'in', '—', '—', '—', '—', '—'],
	},
	{
		id: 13,
		slug: 'graph',
		name: 'Graph of numbers',
		nameFr: 'Graphique des chiffres',
		phase: 'predesign',
		what: 'a chart when a number decides : sizes, times, costs, before / after',
		tool: 'dataviz skill (inline SVG)',
		cells: ['if', 'if', 'if', 'if', 'if', 'if', 'if', '—'],
	},
	{
		id: 14,
		slug: 'stack',
		name: 'Stack and stack doc',
		nameFr: 'Stack et doc de stack',
		phase: 'predesign',
		what: 'each piece of the stack with its version (read from the registry), why this one, what it brings ; then docs/STACK.md',
		tool: 'text + diagram skill',
		cells: ['—', 'if', 'in', '—', 'if', '—', 'if', '—'],
	},
	{
		id: 15,
		slug: 'layout-docs',
		name: 'Docs and file layout',
		nameFr: 'Docs et organisation des fichiers',
		phase: 'predesign',
		what: 'the target tree (2 levels) with one line per folder, the doc set and where each page goes — « where is what »',
		tool: 'text ; the tree is checked later by the gate',
		cells: ['—', 'if', 'in', 'in', '—', '—', '—', 'in'],
	},
	{
		id: 16,
		slug: 'test-strategy',
		name: 'Test strategy',
		nameFr: 'Stratégie de tests',
		phase: 'predesign',
		what: 'a table concern → layer → test file ; what is not tested and why ; what runs for this change, what runs for the release',
		tool: 'text',
		cells: ['the one test', 'in', 'in', 'in', 'in', '—', 'in', '—'],
		out: 'no shipped code : nothing to test',
	},
	{
		id: 17,
		slug: 'rule-gate',
		name: 'Rule gate',
		nameFr: 'Garde-fou des règles',
		phase: 'predesign',
		what: 'which rules apply, the gate command, when it runs, the waivers expected',
		tool: 'text ; the rule-gate kit',
		cells: ['in', 'in', 'in', 'in', 'in', '—', 'in', 'in'],
		out: 'a study : no shipped code for a rule to check',
	},
	{
		id: 18,
		slug: 'risks',
		name: 'Risks and unknowns',
		nameFr: 'Risques et inconnues',
		phase: 'predesign',
		what: 'each with likelihood, what it would cost, how we find out early (a spike, a measurement)',
		tool: 'text',
		cells: ['—', 'in', 'in', 'in', 'in', 'in', 'in', '—'],
		out: 'docs only : nothing can break at run time',
		outFor: { bugfix: 'a known cause, fixed in place : the one risk is the regression its test covers' },
	},
	{
		id: 19,
		slug: 'out-of-scope',
		name: 'Out of scope',
		nameFr: 'Hors périmètre',
		phase: 'predesign',
		what: 'what this plan will not do, each with where it goes instead (backlog, later plan)',
		tool: 'text',
		cells: ['in', 'in', 'in', 'in', 'in', 'in', 'in', 'in'],
	},
	{
		id: 20,
		slug: 'acceptance',
		name: 'Acceptance',
		nameFr: "Critères d'acceptation",
		phase: 'predesign',
		what: "the checks that prove it is done, each machine-checkable or marked « Kev's eyes » with the reason",
		tool: 'text → becomes the DoD',
		cells: ['in', 'in', 'in', 'in', 'in', 'in', 'in', 'in'],
	},
	{
		id: 21,
		slug: 'open-questions',
		name: 'Open questions and assumptions',
		nameFr: 'Questions ouvertes et hypothèses',
		phase: 'predesign',
		what: 'what was assumed, what only Kev can decide ; an open question blocks approval or is assigned to a named spike session',
		tool: 'text → cards',
		cells: ['in', 'in', 'in', 'in', 'in', 'in', 'in', 'in'],
	},
	{
		id: 22,
		slug: 'migration-rollback',
		name: 'Migration and rollback',
		nameFr: 'Migration et retour arrière',
		phase: 'predesign',
		what: 'the irreversible steps, the order, the backup, how to go back, what old data becomes',
		tool: 'text + sequence diagram',
		cells: ['—', 'if', '—', 'if', 'in', '—', 'if', '—'],
	},
	{
		id: 23,
		slug: 'sessions-cost',
		name: 'Sessions, models, cost',
		nameFr: 'Sessions, modèles, coût',
		phase: 'predesign',
		what: 'the cut into sessions with tiers, plus an estimate of tokens and of 5 h windows',
		tool: '/prepare-plan',
		cells: ['—', 'if', 'in', 'if', 'in', 'if', '—', '—'],
	},
	{
		id: 24,
		slug: 'host-steps',
		name: 'Host steps and Kev-only checks',
		nameFr: "Étapes sur l'hôte et vérifs de Kev",
		phase: 'predesign',
		what: 'what only Kev can do (push, device test, VPS), batched at the end',
		tool: 'text → HOST-CHECKS.md',
		cells: ['if', 'if', 'if', 'if', 'if', '—', 'in', '—'],
	},
	{
		id: 25,
		slug: 'security',
		name: 'Security and privacy note',
		nameFr: 'Note sécurité et vie privée',
		phase: 'predesign',
		what: 'what data leaves the device, who can read it, what is trusted',
		tool: 'text',
		cells: ['—', 'if', 'if', '—', 'if', '—', 'if', '—'],
	},
	{
		id: 26,
		slug: 'validation-page',
		name: 'Validation page',
		nameFr: 'Page de validation',
		phase: 'predesign',
		what: 'a local page beside the plan : one card per piece with its picture, answers ok / change / question, and the pick table',
		tool: 'the questions-page system',
		cells: ['—', 'in', 'in', 'if', 'in', '—', '—', '—'],
		out: 'a text-only plan : no picture to validate',
		outFor: { bugfix: 'a bugfix fits one screen : no picture to validate' },
	},
]

// The facts, each answered yes or no from the request and the exploration.
// `yes` / `no` are the sentence the pick cites when the facts file gives no
// why of its own. A yes brings `pieces` in, a no takes them out ; `gates`
// only go out on a no. `and` is a second fact, asked when the first is yes.
export const TRIGGERS = [
	{
		id: 'stored-data',
		pieces: [7],
		yes: 'stored data or an object is added or changes shape',
		no: 'no stored data or object is added or changes shape',
		and: {
			id: 'data-converted',
			pieces: [22],
			yes: 'existing data must be converted',
			no: 'no existing data must be converted',
		},
	},
	{
		id: 'screen',
		pieces: [10],
		gates: [11],
		yes: 'a screen is added or re-arranged',
		no: 'no screen is added or re-arranged',
		and: { id: 'new-look', pieces: [12], yes: 'the look itself is new', no: 'the look does not change' },
	},
	{
		id: 'exchange',
		pieces: [8],
		yes: 'two or more parts exchange messages, or work is async, or an object has states',
		no: 'one part, no async work, no object with states',
	},
	{ id: 'part-moved', pieces: [6], yes: 'a part is added, removed or moved', no: 'no part is added, removed or moved' },
	{
		id: 'interface',
		pieces: [9],
		yes: 'a route, command, file format or event is added or changes',
		no: 'no route, command, file format or event is added or changes',
	},
	{ id: 'several-ways', pieces: [4], yes: 'more than one viable way', no: 'only one viable way' },
	{ id: 'number-decides', pieces: [13], yes: 'a number decides', no: 'no measurement decides anything here' },
	{
		id: 'new-dependency',
		pieces: [14],
		yes: 'a new dependency or a new runtime',
		no: 'no new dependency, no new runtime',
	},
	{
		id: 'new-folder',
		pieces: [15],
		yes: 'a new folder, or more than about 5 new files',
		no: 'no new folder, 5 new files or fewer',
	},
	{ id: 'irreversible', pieces: [22], yes: 'a step cannot be undone', no: 'every step can be undone' },
	{ id: 'kev-only', pieces: [24], yes: 'only Kev can do or judge a step', no: "no step needs Kev's hands or eyes" },
	{
		id: 'personal-data',
		pieces: [25],
		yes: 'personal data, an account or a network path',
		no: 'no personal data, no account, no network path',
	},
	{ id: 'multi-session', pieces: [23], yes: 'more than one session', no: 'a single session' },
]

/**
 * The default cell of one piece for one type
 * @param {number} id    Piece number, 1 to 26
 * @param {string} type  One of TYPES
 * @returns {string}
 */
export function cell(id, type) {
	return PIECES[id - 1].cells[TYPES.indexOf(type)]
}
