// Fixture : every declaration below carries its JSDoc.

/** A plain function */
function plain() {}

/**
 * An exported one.
 * @param {string} name
 * @returns {Promise<string>}
 */
export async function exported(name) {}

/** An arrow bound to a const */
const arrow = (a) => a

/** A box */
class Box {
	/**
	 * @param {number} size
	 */
	constructor(size) {}

	/** The size, read */
	get size() {}
	set size(value) {}

	/** Loads the box */
	// a note between the doc and the method
	async load() {}
}
