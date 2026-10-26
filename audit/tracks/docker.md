# Docker track audit

Auditor: independent pass, 2026-10-26. Checklist: `audit/topics/docker.md` (25 core + 2 added, 13 senior + 3 added, 20 top questions, 8 hands-on + 3 added).

## Final scores

| Area | Round 1 (after checklist strengthening) | Round 2 (final) |
|---|---|---|
| Core (27) | 25 Covered, 1 Partial, 1 Missing = 92.6% | 27 Covered, 0 Partial, 0 Missing = **100%** |
| Senior (16) | 11 Covered, 4 Partial, 1 Missing = 68.8% | 16 Covered, 0 Partial, 0 Missing = **100%** |
| Top-20 (20) | 20 Covered = 100% | 20 Covered = **100%** |
| Hands-on (11) | 8 Covered, 0 Partial, 3 Missing = 72.7% | 11 Covered = **100%** |

Two rounds. The round-1 grades were measured against the strengthened checklist. Against the author's original checklist, round 1 was core 25/25, senior 11/13 (S9 and S10 Partial), top-20 20/20 and hands-on 8/8.

Final verify line: `34 lessons, 44 exercises, 44 passed, 0 failed, 0 structural problems, 0 run-cell warnings`

## Per-item grades (final)

Core
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | namespaces/cgroups | Covered | 01/02 "Namespaces", "cgroups" |
| 2 | overlayfs | Covered | 02/01 "overlay2", copy-up/whiteout simulation |
| 3 | containers vs VMs | Covered | 01/03 "Containers vs virtual machines" |
| 4 | OCI, dockerd/containerd/runc | Covered | 01/03 "OCI", "The stack under docker run" |
| 5 | manifests, indexes, digests | Covered | 02/02 "What the registry stores", "Tags are pointers" |
| 6 | FROM/RUN/COPY/ADD | Covered | 03/01 all sections |
| 7 | CMD vs ENTRYPOINT | Covered | 03/02 "combination table", "Exec vs shell form" |
| 8 | ENV vs ARG | Covered | 03/03 "ARG vs ENV" |
| 9 | WORKDIR/USER/EXPOSE | Covered | 03/03 |
| 10 | HEALTHCHECK | Covered | 03/04 |
| 11 | cache rules | Covered | 04/01 |
| 12 | context, .dockerignore | Covered | 04/02 |
| 13 | multi-stage Next.js | Covered | 05/01 |
| 14 | Spring Boot layered jars | Covered | 05/02 |
| 15 | base images, musl | Covered | 05/03 |
| 16 | lifecycle, restart policies | Covered | 06/01 |
| 17 | resource limits | Covered | 06/02 |
| 18 | signals, PID 1 | Covered | 06/03 |
| 19 | network drivers, DNS | Covered | 07/01 |
| 20 | port publishing | Covered | 07/02 |
| 21 | volumes/bind/tmpfs | Covered | 07/03 |
| 22 | Compose services/networks/volumes | Covered | 08/01 |
| 23 | depends_on, profiles, env | Covered | 08/02 |
| 24 | registries, tagging | Covered | 02/03 |
| 25 | debugging | Covered | 10/01 |
| 26 | (added) Compose multi-file merge, include, extends | Covered (R1 Partial: a single sentence in 08/01 "Commands") | 08/03 "Three ways", "Merge rules" |
| 27 | (added) develop.watch | Covered (R1 Missing: only listed as a command) | 08/03 "develop.watch" |

Senior
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | BuildKit, cache/secret/ssh mounts | Covered | 04/03 |
| 2 | registry cache mode=max | Covered | 10/02 "Remote cache" |
| 3 | immutable tags, digest pinning | Covered | 02/03 |
| 4 | OpenShift arbitrary UIDs | Covered | 09/01 |
| 5 | runtime hardening | Covered | 09/02 |
| 6 | scanning, SBOM, signing | Covered | 09/03 |
| 7 | secrets | Covered (R1 Partial on practice: the exercise was a lookup table) | 09/04 "Simulation: what an attacker recovers", 2 new exercises |
| 8 | Podman/Buildah/CRI-O, rootless | Covered | 01/03 |
| 9 | CI builders incl. Kaniko status | Covered (R1 Partial: one table row) | 10/02 "Kaniko status", new interview Q |
| 10 | multi-arch buildx | Covered (R1 Partial: three bullets) | 10/02 "Multi-arch with buildx, in depth" |
| 11 | JVM/Node memory | Covered | 06/02 |
| 12 | K8s graceful shutdown | Covered | 06/03 "The Kubernetes sequence" |
| 13 | diagnosing builds/images/crashloops | Covered | 11/02 |
| 14 | (added) Compose in CI | Covered (R1 Missing) | 08/03 "Compose as a CI test environment" |
| 15 | (added) multi-arch internals | Covered (R1 Partial) | 10/02 multi-arch section |
| 16 | (added) where secrets survive | Covered (R1 Partial) | 09/04 new simulation |

Top-20: all Covered. Evidence: Q1-3 in 01/01-01/03 and 02/01; Q4 03/02; Q5 03/01; Q6 03/03; Q7 04/01; Q8-9 05/01-05/03; Q10 09/01; Q11 07/03; Q12 07/01; Q13 08/02; Q14-15 06/03 and 06/01; Q16 02/02-02/03; Q17 09/04 and 04/03; Q18 09/03; Q19 09/01; Q20 10/02. Each also appears in 11/01.

Hands-on
| # | Task | Exercise |
|---|---|---|
| 1-8 | (author's) | 04/01, 05/01, 03/02 argv-spring, 06/03, 07/02 port-conflicts, 08/02, 09/01, 05/01-05/02 |
| 9 | Compose override merge | 08/03 `compose-ci-merge`, `watch-action` |
| 10 | Secret recovery simulation | 09/04 `secret-variants`, `env-inherit` (replaces the lookup table `secret-channels`) |
| 11 | Multi-arch resolution, strategy cost, Kaniko flag | 10/02 `resolve-platform`, `multiarch-cost` |

## Fact check

I checked every claim on the list against the lesson text. All of them were already correct, so I made no corrections:
- BuildKit is the default builder from Engine 23.0 (04/03). Correct.
- Spring Boot 3.3 `-Djarmode=tools`, and `org.springframework.boot.loader.launch.JarLauncher` from 3.2 (05/02). Correct.
- `server.shutdown=graceful` is the default from Boot 3.4 (06/03). Correct.
- musl TCP DNS fallback in 1.2.4 / Alpine 3.18 (05/03). Correct.
- Docker 20.10+ sets `ip_unprivileged_port_start=0` (09/01). Correct.
- Kaniko archived by Google in 2025 (June 2025) (10/02). Correct.
- Engine 29 uses the containerd image store by default for new installs (02/01). Correct.

One edit was made for accuracy rather than to fix an error. In 10/02 the "mode=max" interview question was replaced by a Kaniko question, so the lesson keeps 5 Q&A. mode=max is still explained in the "Remote cache" section.

## Exercises checked by hand against real Docker behaviour

I worked out each expected output from Docker or kernel semantics, without running the authors' solutions. All of them match, so no solution or expect needed fixing.
1. 03/02 `argv-spring`: `--entrypoint` clears the image CMD, so the argv is `["sh"]`.
2. 03/02 `pid1-who`: shell form gives `/bin/sh -c` as PID 1, including for a shell-form ENTRYPOINT.
3. 03/04 `unhealthy-at`: the first probe runs one interval after start. Three consecutive failures at 50, 60 and 70 s make it unhealthy at 70s.
4. 02/02 `canonical`: implicit `docker.io/library/` and `:latest` are added.
5. 06/01 `exit-codes`: 125/126/127 are Docker's codes and 128+n is a signal (130 = SIGINT). 137 means OOM only if `OOMKilled` is set.
6. 01/02 `oom-first`: the first value over `memory.max` is 530, at index 4.
7. 01/02 `cpu-max`: `--cpus` times a 100000 µs period gives 150000 and 25000.
8. 02/01 `layer-size`: a whiteout does not free lower-layer bytes, so image=1100 and visible=600.
9. 07/02 `port-conflicts`: binding 0.0.0.0:5432 clashes with 127.0.0.1:5432. 127.0.0.2 does not clash with 127.0.0.1, and tcp/8125 does not clash with udp/8125.
10. 04/02 `ignore-eval`: `*.log` matches only at the root and the last matching `!keep.log` wins. A directory pattern excludes its contents.
11. 06/03 `grace-period`: the Kubernetes grace period includes preStop. 5000 + 18000 = 23000, so the next multiple of 5000 is 25000.
12. 06/03 `zombies`: orphans are re-parented to PID 1, which does not reap them without an init process, so there are 3 zombies.
13. 08/03 `compose-ci-merge` (new): mappings merge per key, `command` is replaced, and `!reset` removes `ports`. This matches the Compose merge docs.

## Checklist additions

These are in `audit/topics/docker.md` under "## Auditor additions": core 26-27, senior 14-16 and hands-on 9-11. The sources are the Docker multiple-Compose-files docs, the Docker multi-platform build docs, TechPrep 2026 and Dataquest 2026, together with the author's KodeKloud, Simplilearn and DataCamp sources.

## Run-cell prose check

Every `js run` cell (35 cells in 34 lessons) was run with node, with the lesson's `js setup` prepended as the verifier does. Each output was compared with the prose around it: numbers, ordering, branch taken and "notice" claims. Script: `track-runcells.mjs` in the session scratchpad.

Cells checked: 01/01, 01/02, 01/03, 02/01, 02/02, 02/03, 03/01, 03/02, 03/03, 03/04, 04/01, 04/02, 04/03, 05/01, 05/02, 05/03, 06/01, 06/02, 06/03, 07/01, 07/02, 07/03, 08/01, 08/02, 08/03, 09/01, 09/02, 09/03, 09/04 (2 cells), 10/01, 10/02, 11/01, 11/02, 11/03.

Mismatches fixed:

1. 01/02 `namespaces-and-cgroups`: the prose said the 120 ms burst becomes 320 ms at `--cpus=0.25`. The cell prints 420 ms. The prose now says 420 ms.
2. 10/02 `docker-in-ci`: the caveat called `mode=min` gains "lower bounds", but the cell shows `mode=min` saves nothing (215, the same as no cache). The prose now explains why: only the final stage is cached and it rebuilds after `build` changes. It also says `mode=max` gives 125 vs 215.

Final verify: `34 lessons, 44 exercises, 44 passed, 0 failed, 0 structural problems, 0 run-cell warnings`.
