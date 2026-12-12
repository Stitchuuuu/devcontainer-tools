// Imports the leaf ; a commented import and one in a string are not edges.

import { one } from './a.mjs'
// import { ghost } from './ghost.mjs'
const text = "import { ghost } from './ghost.mjs'"

/** Two, through the leaf */
export const two = () => one() + one() + text.length * 0
