---
paths:
  - "apps/mac-studio/**"
  - "plans/mac-studio-*/**"
---

# Mac Studio local models — how Kev wants the work done

- **Full local is the goal** : the local model must also plan, choose
  approaches and debug, close to the cloud models, as automated as possible
  (web UI, automatic claude-ll launches, tracker : any tooling is fair game).
  When it fails at reasoning, propose process fixes (short fresh-context
  steps, external state, runner-enforced budgets, N samples + judge,
  deterministic checks) and measure them in the quality bench against the
  Claude references ; cloud only as a measured comparison, never as the fix.
  *Why* : « plan on Opus, execute locally » was rejected (2026-12-07).
- **Benchmarks go quick → small → full**, each depth containing the one
  before. A multi-hour list is built breadth-first in rounds (Tour 1 = a small
  sample of every axis : each variant, probe, new suite), runs short
  (≤ ~1.5 h) and reorderable while the chain runs ; deeper only on what looks
  promising. Models come in batches (diverse family and size), Kev confirms
  each batch (AskUserQuestion : sizes, RAM, time), each model downloaded at its turn, never every candidate queued
  at once, the run a pausable queue step ; next batch from the previous
  results. *Why* : « faut y aller toujours dans cet ordre » (2026-12-06), « qui
  n'a pas à attendre 60 h pour avoir des résultats » (2026-12-11).
- **Size is not a verdict** (512 GB) : before « too big », check SSD-resident
  tables via mmap (Engram), MoE expert offload, dynamic low-bit quants
  (Unsloth UD), wired-limit raise ; give each candidate a fit verdict with the
  technique and the resident size. *Why* : DeepSeek V4.1 Flash, 510 GB on
  disk, runs at ~274 GB resident (2026-12-01).
