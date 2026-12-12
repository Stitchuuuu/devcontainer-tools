// Fixture : every declaration below lacks its JSDoc.

function plain() {}
export async function exported() {}
const arrow = (a) => a
const multi = (
	a,
	b,
) => a + b
class Box {
	constructor() {}
	async load() {}
	static #make() {}
}
const notAFunction = compute(() => 1)
const obj = { method() {}, arrow: () => 1 }
;[1, 2].map(function named() {})
