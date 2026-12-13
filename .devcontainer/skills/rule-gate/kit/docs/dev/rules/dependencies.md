> Français : [dependencies.fr.md](dependencies.fr.md)

# Dependencies — before adding one

Three conditions hold before `npm install` (or composer, pip and the rest).

- **No known CVE.** A hard requirement, never relaxed. *Why* : a vulnerable
  package ships its flaw into every build.
- **Latest stable version, queried from the registry** right before editing the
  manifest (`npm view <pkg> version`) : never written from memory. *Why* : memory
  lags by major versions and silently picks an outdated baseline.
- **A trust signal**, any one of : actively maintained (recent commits, issues
  handled), widely adopted (downloads, dependents), mature and stable (a settled
  API, no open CVE), or small enough to audit in a few minutes. *Not maintained is
  not the same as outdated.*
- **No per-platform native binaries**, unless the app already repairs them for both
  sides of a shared mount. *Why* : the wrong platform's binary loads and everything
  using it crashes.
- **After any dependency change, run the gate** : [gate.mjs](../../../tools/gate/gate.mjs)
  (`npm run gate`). A change to `package.json` also makes a release run the whole
  test suite, see [tests.md](tests.md).

Checked by : read, not checked.
