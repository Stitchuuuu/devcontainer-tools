---
paths:
  - "**/package.json"
  - "**/NEXT-UPDATE.md"
  - "**/CHANGELOG.md"
  - "**/Cargo.toml"
---

# Releases

- **A release is Claude's end to end, up to the push** : bump the version,
  empty `NEXT-UPDATE.md`, release commit, annotated tag with a real
  description (`git tag -a --cleanup=verbatim -F <notes>`), verified. Never ask
  whether to do it ; a prompt or plan saying « propose the tag » is stale text.
- **Kev's part is only the remote gestures** : push the tag (`git push origin
  refs/tags/<tag>` — a plain push does not push tags) and the GitHub Release,
  handed over as one prefilled `releases/new?tag=&title=&body=` link per tag,
  URL-encoded from the annotation, with a word on which keeps « Latest ».
- **The container has no GitHub credential : every push is a host gesture.**
  `gh` is not authenticated and the Dev Containers credential relay answers
  nothing for `github.com`. A `git ls-remote` or `git fetch` on a **public**
  repo succeeds anyway and proves nothing ; the first `git push` fails with
  `could not read Password … terminal prompts disabled`. Before a plan that
  assumes a push from the container, test it — read only the presence of
  the answer, never its value :
  `printf 'protocol=https\nhost=github.com\n\n' | git credential fill`.
  `.git` is bind-mounted, so a local commit is pushable from the Mac at
  once : give the host path (`$HOST_WORKSPACE_PATH`).
  `git push` alone answers `Everything up-to-date` while the tag stays local
  and no run starts.
