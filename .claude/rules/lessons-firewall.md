---
paths:
  - ".devcontainer/firewall/**"
  - "packages/devcontainer-sandbox/bin/init-firewall.sh"
  - "packages/devcontainer-sandbox/bin/compile-policy.py"
  - "packages/devcontainer-cli/templates/devcontainer/firewall/**"
---

# Firewall — lessons

Complements the nested [firewall CLAUDE.md](../../.devcontainer/firewall/CLAUDE.md)
(modes, reading rules). Knowledge : `/opt/devcontainer/base/knowledge/firewall.md`.

- **A firewall source edit is verified only by rebuilding the devcontainer.**
  The runtime config in `/var/run/devcontainer-firewall/` is root-owned and
  written only by `init-firewall.sh` at boot ; editing `domains.txt` /
  `policy.d/*.yaml` mid-session refreshes no daemon (dnsmasq, ipset,
  mitmproxy). `python3 compile-policy.py` as `node` fails on `/var/run/` or
  writes a file nothing re-reads — never claim « tested by recompile ». Read
  `knowledge/firewall.md` (init flow, compile-policy modes) end-to-end before
  editing a firewall source file.
- **A compiled / baked / rendered file that does not reflect its source :
  re-run the generator on the real files, read stderr first.** An hour was
  lost reading setup scripts and asking the user four times for data, when
  `compile-policy.py --config-dir <tree>/firewall --out-policy …` gave the
  answer and an explicit `WARN:` in one call.
- **`init-firewall.sh` : its exit status is the firewall's.** A diagnostic
  dump after `✓ Firewall ready` (`ipset list … | head -30` under
  `pipefail`) once aborted `on-create` with the error trapped into the dump
  file. Guards : `test/manifest.test.sh` § « init-firewall: the exit status
  is the firewall » ; the shell rules ([lessons-shell.md](lessons-shell.md))
  give the general form.
