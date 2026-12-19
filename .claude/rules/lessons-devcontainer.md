---
paths:
  - ".devcontainer/*"
  - ".devcontainer/claude/**"
  - ".devcontainer/scripts/**"
  - "**/release-check.sh"
---

# This workspace's devcontainer — lessons

- **The base-image pin is the `BASE_IMAGE` default in
  `.devcontainer/docker-compose.yml`, not the Dockerfile `ARG`** (compose
  passes it as a build arg and overrides the ARG ; `.env`'s `BASE_IMAGE` is
  the per-developer override). To bump : `grep -rn '<old tag>' .devcontainer/`
  and change every hit ; after the rebuild, `cat /etc/devcontainer-base-version`.
- **A file bind-mounted on its own (`vscode-settings.jsonc` →
  `/workspace/.vscode/settings.json`) is edited in place only :
  `printf '%s\n' "$new" > file`.** The Edit / Write tools, `sed -i` and `mv`
  write a new inode ; the mount keeps the dead one and only a recreate
  re-binds it (VS Code lost every workspace setting once). Check
  `grep -n ':bind' .devcontainer/docker-compose.yml` first ; compare
  `stat -c %i` of source and target before and after.
- **A cache under `.devcontainer/tmp/` lives in the workspace and survives
  the rebuild** : « fresh container » never happens for what reads it.
  Distinguish first boot from the phase (`--create` from on-create), not
  from a file's presence.
- **Never empty the shared VS Code server cache (docker volume `vscode`)** —
  it serves every devcontainer on the machine. Any doc or script driving
  `release-check.sh` says ENTER at both purge prompts, never `purge`, and
  states the cost (steps 5 and 9 SKIP, verdict NOT GREEN, exit 1). An
  instruction in a plan file is an instruction : re-read it before writing a
  procedure.
- **Before any host round-trip for Docker, try dind** : `docker info`
  (`DOCKER_HOST=tcp://dind:2375`). If it answers, build on a throwaway tag,
  check with `docker run`, `docker rmi` the tag. The host script is the
  fallback when the daemon is unreachable.
- Compose commands : always name the service (see the memory
  « never restart the devcontainer »).
