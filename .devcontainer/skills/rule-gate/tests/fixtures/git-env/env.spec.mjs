// What a test inherits from the runner : no variable that points git at a
// repository, so a test running git in its own folder acts on that folder.

import assert from 'node:assert/strict'
import { test } from 'node:test'

test('the runner hands its tests no `GIT_` variable but `GIT_OPTIONAL_LOCKS`', () => {
	const left = Object.keys(process.env).filter((key) => key.startsWith('GIT_'))
	assert.deepEqual(left.sort(), ['GIT_OPTIONAL_LOCKS'])
})
