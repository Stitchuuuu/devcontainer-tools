// The gate's settings for this folder itself : the kit's own, with the test
// fixtures left out — each of them breaks a rule on purpose.

import kit from './kit/tools/gate/rules.config.mjs'

export default { ...kit, ignore: ['tests/fixtures'] }
