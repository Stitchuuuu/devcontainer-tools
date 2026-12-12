// The gate's settings for this folder : the kit's own. The CLI is run by the
// tests as a process, which the import graph cannot see : a `map` line ties it.

import kit from '../rule-gate/kit/tools/gate/rules.config.mjs'

export default {
	...kit,
	tests: { ...kit.tests, map: { 'project-audit.mjs': ['tests'], templates: ['tests'] } },
}
