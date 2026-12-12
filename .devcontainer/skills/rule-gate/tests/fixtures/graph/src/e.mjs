// A side-effect import, a dynamic one, a re-export over several lines.

import './c.mjs'

export {
	four,
} from '#lib/d'

/** Loads the leaf later */
export const later = () => import('./a.mjs')
