// Imports packages only : no edge, and no error.

import fs from 'node:fs'
import { thing } from 'some-package'

/** Whether the file exists */
export const exists = (file) => fs.existsSync(file) && thing !== undefined
