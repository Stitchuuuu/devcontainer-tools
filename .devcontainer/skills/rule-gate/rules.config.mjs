// The gate's settings for this folder itself : the kit's own, with the test
// fixtures left out — each of them breaks a rule on purpose.

import kit from './kit/tools/gate/rules.config.mjs'

// The programs are run by the tests as processes, not imported : a `map` line
// ties them to the tests, which the import graph cannot see.
export default {
	...kit,
	ignore: ['tests/fixtures'],
	// The kit's pages are read for their links ; its code is left to its own tests.
	docRefs: { ...kit.docRefs, folders: ['kit/docs'] },
	tests: { ...kit.tests, map: { kit: ['tests'], 'rule-gate.mjs': ['tests'] } },
}
