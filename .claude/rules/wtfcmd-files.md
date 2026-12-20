---
paths:
  - "**/.wtfcmd.yaml"
  - "**/.wtfcmd.yml"
  - "**/.wtfcmd.json*"
---

# `.wtfcmd` files — read by `wtf` before they are called done

- **A `.wtfcmd` file is not done until `wtf` has read it** : after every
  edit, run `wtf --help` in its folder (and the changed command with
  `--help`) and show the output. A YAML parser in Python or Node is not
  proof : `wtf` has its own checks (types, arg order, unique names).
- **The hosts may run an older `wtf`** : a Mac keeps the one it already
  has, and wtf ≤ v1.1.1 parses YAML 1.1 (yaml.v2), where an unquoted `y`,
  `n`, `yes`, `no`, `on`, `off` is a boolean. Quote every such string
  (`name: "yes"`, `name: "n"`) ; the container's v1.3.0 (yaml.v3) accepts
  them unquoted and so cannot catch it. When the project has a test over
  its `.wtfcmd.yaml`, it fails on those tokens.

*Why* : a `- name: n` arg passed every test in the container and broke
`wtf` on the Mac mini (« [25].args[0].name : must be a string or an array
of strings »), after it had been reported as working.
