const name = 'x'
const page = `
	// inside a template : text, not a comment
	${name ? `nested // ${name}` : '// string'}
	/* still text */
`
// a real one
const after = 1
