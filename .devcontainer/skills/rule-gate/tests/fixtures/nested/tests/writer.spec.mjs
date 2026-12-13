// A test that runs git in the folder of a repository nested in the app.

import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { test } from 'node:test'

test('git status runs in the nested repository', () => {
	const status = execFileSync('git', ['status', '--porcelain'], { cwd: 'archive/inner', encoding: 'utf8' })
	assert.equal(status, '')
})
