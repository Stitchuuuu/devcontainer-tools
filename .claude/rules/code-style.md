---
paths:
  - "**/*.{js,mjs,cjs,ts,mts,cts,tsx,jsx}"
---

# Code style — perf and clarity (code you write)

Perf before modern idioms, as long as it stays readable. On existing code,
« touch only what the request needs » wins : match the style that is there.

- **Single-read property access.** A property read more than once in a scope
  is hoisted to a `const` at its top — deep chains (`a.b.c`) and repeated
  `.length` alike.
- **No nested `if` on the same value.** Two levels testing one variable
  against different thresholds become a flat `if / else if`, most restrictive
  first.
- **Object iteration : `for…in`.** `Object.entries` / `keys` / `values`
  allocate an array on every call ; `for (const k in obj) { const v = obj[k] }`
  allocates nothing.
- **No `Map` / `Set` by default.** For lookup, dedup and counting a plain
  object and an array are enough and faster. A key that happens to be an
  object usually has a natural string id (id, name, uuid, path) : key by that.
  `Map` / `Set` only when the semantics need it — keys that cannot reduce to a
  string, `.size` without recompute, stable insertion order with frequent
  deletions.
