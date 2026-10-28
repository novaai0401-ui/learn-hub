# Audit: git-github track

Independent audit, 2026-10-27 to 2026-10-28. I read all 50 lessons in full (49 original plus 1 added). I ran the run cells of 26 lessons in Git Bash, Python and Node and compared their output with the prose around them. Git used: 2.52.0.windows.1.

## Score table

| Category | Round 1 (C / P / M) | Round 1 % | Round 2 (C / P / M) | Round 2 % |
|---|---|---|---|---|
| Core (30 + 2 added) | 30 / 1 / 1 | 93.8% | 32 / 0 / 0 | 100% |
| Senior (18 + 3 added) | 18 / 1 / 2 | 85.7% | 21 / 0 / 0 | 100% |
| Top-20 questions | 20 / 0 / 0 | 100% | 20 / 0 / 0 | 100% |
| Hands-on (30 + 1 added) | 30 / 0 / 1 | 96.8% | 31 / 0 / 0 | 100% |

There were 2 loop rounds. Round 1 graded the checklist after the auditor additions and found the gaps. Round 2 filled them and re-graded.

## Per-item grades (final)

Every item in `audit/topics/git-github.md` is graded **Covered**. The evidence for each one is the lesson in its Lesson column, which I read in full. The notes below cover the items where I checked the passage against follow-up depth:

| Item | Evidence |
|---|---|
| Core 4-5 object model | 02/01, 02/02: Python ids match real `git hash-object` / `write-tree` / `commit` (hand-checked: blob ce0136..., tree b0240f..., commit f86864...) |
| Core 13 merges / ort | 04/02 "Merge base edge cases" and "Strategies" sections; Git 2.50 note added |
| Core 14 conflicts | 04/03: stages 1-3, zdiff3, rerere run cell |
| Core 19 reset/revert | 05/05: the mode table plus a run cell that prints soft, mixed and hard effects |
| Core 29 Actions anatomy | 11/01 anatomy, events table, GITHUB_TOKEN recursion rule |
| Senior 1 force-with-lease | 07/03: two real cells show the lease rejection and the `--force-if-includes` rejection after a background fetch |
| Senior 14 OIDC | 11/04: the `sub` formats, the claims list, trust-policy simulation, wildcard pitfall |
| Senior 15 reusable workflows | 11/05: limits now match the docs, plus permissions, env and secrets inherit |
| Senior 16 hardening | 11/06: SHA pinning, injection, pwn request, self-hosted runners, linter |
| A1 concurrency | 11/01 "Concurrency, precisely": a JS simulation and the `concurrency` exercise |
| A2-A4 patches/range-diff/grep | New lesson 08/07 |
| A5 ort only backend | 04/02 |
| Top-20 | 12/01 has all 20 answers, and each links back to the lesson with the depth (per the checklist column) |

## Fact corrections

1. **11/05 reusable workflow limits.** The old text was unverified ("10 levels", "50 unique per run"). It now matches GitHub Docs exactly: up to ten levels of connected workflows, and at most 50 unique reusable workflows called **from a single workflow file**, nested ones included. The old limits (4 levels, 20 workflows) are noted.
2. **11/01 concurrency.** The interview answer implied that a deploy group "queues" runs. By default only one run can be pending, and a newer run cancels the pending one. I added `queue: max` (up to 100 pending, and it cannot be combined with `cancel-in-progress`) and corrected the answer.
3. **04/02 ort.** Git 2.50 removed the `recursive` backend, so `-s recursive` now runs ort. This was added to the prose and to the interview answer.
4. **02/04 Git 3.0.** There is no release date yet. The planned changes are SHA-256 as the default, reftable as the default ref backend, and `main` as the default initial branch. Existing SHA-1 repositories keep working.
5. **02/04 packfiles.** The run cell's output lists `pack-*.rev`. The prose now explains the reverse index (written by default since Git 2.41).
6. **05/05 revert the revert.** Since Git 2.43, the cell's output titles the commit `Reapply "..."`. A comment was added.

These were verified as correct and left unchanged: switch/restore (2.23), ort default (2.34), SHA-1DC (2.13), `--force-if-includes` (2.30), stash `--staged` (2.35), SSH signing (2.34), cone mode default (2.37), file-protocol submodule block (2.38.1), `git config get/set` (2.46), GITHUB_TOKEN events not triggering runs except `workflow_dispatch`/`repository_dispatch`, matrix 256-job cap, required reviewers (up to 6, one approval needed), OIDC `sub` formats, Evaluate mode needing Enterprise, and the webhook HMAC test vector.

## Expected outputs checked by hand (19)

blob-id, hash-object, build-commit, write-tree (against real Git), branch-cleanup, resolve-theirs, no-ff, rebase-ff, squash-wip, revert, stash-staged, blame-w, ahead-behind, lease, describe, matrix (2x3 - 1 + 1 = 6, order ubuntu x3, macos x2, windows), semver, and concurrency (traced the default and cancel cases step by step). All were correct; none needed fixing.

## Run cells checked against prose

I checked 01/01, 01/03, 02/01, 02/02, 02/03, 02/04, 03/01, 03/03, 03/04, 04/02, 04/03, 05/01, 05/05, 06/01, 06/02, 07/01, 07/03, 08/07, 11/01, 11/02 and 12/03. Two fixes came out of it (corrections 5 and 6). Everything else matched the prose.

## Checklist additions

These are listed under "## Auditor additions" in `audit/topics/git-github.md`, rows A1 to A6: concurrency semantics, format-patch/am, range-diff, git grep, ort as the only backend, and the hands-on tasks for them.

## Verify

See the final line in the reply (`npm run verify:content -- git-github --run-cells`).
