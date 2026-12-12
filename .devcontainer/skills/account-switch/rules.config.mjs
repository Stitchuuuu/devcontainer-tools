// The gate's settings for this folder : the kit's own.

import kit from '../rule-gate/kit/tools/gate/rules.config.mjs'

// The program is run by the tests as a process, not imported : a `map` line
// ties it to the tests, which the import graph cannot see.
export default {
	...kit,
	tests: { ...kit.tests, map: { 'account-switch.mjs': ['tests'] } },
}
