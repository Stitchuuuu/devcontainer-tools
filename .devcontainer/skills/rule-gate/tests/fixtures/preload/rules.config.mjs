// The gate settings of the preload fixture : packages whose test script passes node flags the runner has to pass on.
// gate-ignore-file ts/comment-ratio — a settings file : each comment is the doc of the value below it

export default {
	roots: ['.'],
	ignore: [],
	docs: ['docs'],
	pageBudget: { lines: 200, exempt: [] },
	lessons: { file: 'LESSONS.md', columns: 80 },
	commentRatio: { max: 0.2, floor: 10 },
	jsdoc: { proseLines: 3, oneLine: 80 },
	measured: [],
	tests: {
		layers: { L2: ['tests/integration'], L3: ['tests/screens'], L4: ['tests/browser'] },
		map: {},
		wide: ['package.json', 'package-lock.json', 'tools/gate'],
	},
	docRefs: { top: true, folders: ['docs'], skip: [] },
}
