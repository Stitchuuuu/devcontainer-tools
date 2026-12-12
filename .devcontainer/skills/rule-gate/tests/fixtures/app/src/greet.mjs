// Greets whoever is named on the command line.

const GREETING = 'hello'

/**
 * Builds the greeting.
 * @param {string} name
 * @returns {string}
 */
export function greet(name) {
	return `${GREETING} ${name}`
}

process.stdout.write(`${greet(process.argv[2] ?? 'world')}\n`)
