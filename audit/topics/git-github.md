# Git & GitHub track: topic checklist (acceptance test)

Sources consulted:
- Pro Git book and the official Git reference manual (git-scm.com/book, git-scm.com/docs: git-rebase, git-reset, git-bisect, git-worktree, gitattributes, git-sparse-checkout, git-config, gitrevisions, git-push --force-with-lease / --force-if-includes, partial clone docs) (https://git-scm.com/docs)
- GitHub Docs: GitHub Actions (workflow syntax, events, contexts, matrix, caching, artifacts, reusable workflows, composite actions, OIDC, security hardening, environments), rulesets and branch protection, CODEOWNERS, webhooks and signature validation, Dependabot, code scanning, secret scanning push protection, Packages/GHCR, Pages (https://docs.github.com)
- git-filter-repo README (https://github.com/newren/git-filter-repo)
- Toptal, "Top technical Git interview questions" (https://www.toptal.com/git/interview-questions)
- GreatFrontEnd, "Git interview questions for frontend developers" (https://www.greatfrontend.com/blog/git-interview-questions-for-frontend-developers)
- InterviewBit, "Git interview questions" (https://www.interviewbit.com/git-interview-questions/)
- Naveed Kumbhar, "Git architecture & advanced branching interview questions (2026)" (https://interview.naveedkumbhar.com/git/)
- KodeKloud notes, "Security hardening for GitHub Actions" (https://notes.kodekloud.com/docs/GitHub-Actions-Certification/Security-Guide/Security-hardening-for-GitHub-Actions)
- Corgea, "GitHub Actions security checklist" (https://corgea.com/learn/github-actions-security-checklist)

Status legend: Covered = real explanation plus a runnable example or exercise. Paths are `content/git-github/<module>/<lesson>`.
Runnable Git cells execute real `git` in a temp folder; GitHub/Actions behaviour is taught in static YAML plus Python/JS simulations (stated as simplified in the text).

## Core topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Why version control, centralized vs distributed, snapshots vs deltas | 01/01 | Covered |
| 2 | Install, config levels and precedence, identity, includeIf, useful settings | 01/02 | Covered |
| 3 | init, clone, add, commit, status (short format), diff variants, log | 01/03 | Covered |
| 4 | Object model: blobs, hashing `blob <len>\0`, loose objects with zlib | 02/01 | Covered |
| 5 | Trees, commits, Merkle DAG (rebuilt in Python, matching real ids) | 02/02 | Covered |
| 6 | Refs, HEAD, symbolic refs, detached HEAD, packed-refs/reftable, the index and stages | 02/03 | Covered |
| 7 | Annotated vs lightweight tags (objects), packfiles, gc, reachability, SHA-1 vs SHA-256 | 02/04 | Covered |
| 8 | Partial staging (add -p), diff formats/options, rename detection | 03/01 | Covered |
| 9 | .gitignore rules, negation trap, check-ignore, untracking, git clean | 03/02 | Covered |
| 10 | Revision syntax (~ ^ @{u} rev:path), two-dot vs three-dot, log filters, pickaxe | 03/03 | Covered |
| 11 | restore / switch (vs checkout), amend | 03/04 | Covered |
| 12 | Branches as pointers, -d vs -D, --merged, orphan branches | 04/01 | Covered |
| 13 | Fast-forward vs three-way merge, merge base, --no-ff/--ff-only, ort, -X vs -s ours, octopus, squash | 04/02 | Covered |
| 14 | Conflicts: markers, diff3/zdiff3, index stages, --ours/--theirs, abort, rerere | 04/03 | Covered |
| 15 | Rebase, --onto, conflicts mid-rebase, --update-refs, golden rule | 05/01 | Covered |
| 16 | Interactive rebase (todo verbs) via GIT_SEQUENCE_EDITOR, fixup/autosquash, --exec | 05/02 | Covered |
| 17 | Merge vs rebase vs squash trade-offs, GitHub merge buttons | 05/03 | Covered |
| 18 | Cherry-pick, -x, ranges, git cherry | 05/04 | Covered |
| 19 | Revert vs reset (soft/mixed/hard/keep), reverting merges, revert the revert | 05/05 | Covered |
| 20 | Reflog, @{n}, ORIG_HEAD, recovering lost work, fsck | 06/01 | Covered |
| 21 | Stash (internals, -u, --staged, pop vs apply, recovery) | 06/02 | Covered |
| 22 | Bisect manual and automated (`bisect run`, exit codes) | 06/03 | Covered |
| 23 | Blame (-L -w -M -C, ignore-revs), log -L | 06/04 | Covered |
| 24 | Remotes, refspecs, fetch/pull/push, rejected push | 07/01 | Covered |
| 25 | Tracking branches, ahead/behind, @{u} | 07/02 | Covered |
| 26 | Tags and releases, semver, describe, pushing tags | 07/04 | Covered |
| 27 | Branching strategies: Git Flow, GitHub Flow, GitLab Flow, trunk-based, release branches | 09/01 | Covered |
| 28 | GitHub repos, forks, pull requests, code review | 10/01 | Covered |
| 29 | GitHub Actions: workflow anatomy, events, contexts, GITHUB_TOKEN | 11/01 | Covered |
| 30 | Actions jobs, needs, outputs, matrix (JS simulation) | 11/02 | Covered |

## Senior / advanced topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | --force-with-lease, --force-if-includes, server-side protection | 07/03 | Covered |
| 2 | Worktrees | 08/01 | Covered |
| 3 | Submodules vs subtrees (subtree static: too slow for the runner) | 08/02 | Covered |
| 4 | Hooks: pre-commit, commit-msg, core.hooksPath, pre-commit framework, Husky | 08/03 | Covered |
| 5 | .gitattributes, CRLF/LF normalization, renormalize, binary, drivers, export-ignore | 08/04 | Covered |
| 6 | Large files and Git LFS (static), shallow and partial clones, sparse checkout, scalar/maintenance | 08/05 | Covered |
| 7 | Signing commits (SSH signing run for real), vigilant mode | 08/06 | Covered |
| 8 | History rewriting with filter-repo (static), secret-leak procedure | 08/06 | Covered |
| 9 | Commit hygiene, trailers, Conventional Commits, automated semver (Python) | 09/02 | Covered |
| 10 | Branch protection, rulesets, CODEOWNERS (Python resolver) | 10/02 | Covered |
| 11 | Issues/Projects, gh CLI, REST/GraphQL, pagination, GitHub Apps vs PATs, webhooks + HMAC | 10/03 | Covered |
| 12 | Dependabot, dependency review, CodeQL, secret scanning + push protection, Pages, Packages/GHCR, Copilot (static) | 10/04 | Covered |
| 13 | Actions caching (keys, restore-keys, scope) and artifacts | 11/03 | Covered |
| 14 | Secrets, variables, OIDC federation and claims, environments and approvals | 11/04 | Covered |
| 15 | Reusable workflows and composite actions | 11/05 | Covered |
| 16 | Actions security hardening: least privilege, SHA pinning, script injection, pull_request_target, self-hosted runners | 11/06 | Covered |
| 17 | Merge queue, feature flags, stacked PRs | 09/01, 12/04 | Covered |
| 18 | Designing branching + CI/CD for a team | 12/04 | Covered |

## Top 20 interview questions
| # | Question | Lesson | Status |
|---|---|---|---|
| 1 | Git vs SVN / what is distributed VCS | 01/01, 12/01 | Covered |
| 2 | Explain blobs, trees, commits, tags | 02/01, 02/02, 12/01 | Covered |
| 3 | Working tree vs index vs HEAD | 01/03, 02/03 | Covered |
| 4 | fetch vs pull | 07/01 | Covered |
| 5 | merge vs rebase | 05/01, 05/03 | Covered |
| 6 | Fast-forward merge | 04/02 | Covered |
| 7 | Resolving conflicts | 04/03 | Covered |
| 8 | reset soft/mixed/hard | 05/05 | Covered |
| 9 | revert vs reset | 05/05 | Covered |
| 10 | Recover lost commits (reflog) | 06/01 | Covered |
| 11 | stash | 06/02 | Covered |
| 12 | cherry-pick | 05/04 | Covered |
| 13 | interactive rebase / squash commits | 05/02 | Covered |
| 14 | bisect | 06/03 | Covered |
| 15 | detached HEAD | 02/03, 12/01 | Covered |
| 16 | .gitignore not working | 03/02 | Covered |
| 17 | force vs force-with-lease | 07/03 | Covered |
| 18 | Pull requests and code review | 10/01 | Covered |
| 19 | GitHub Actions basics and security | 11/01, 11/06 | Covered |
| 20 | Branching strategy choice | 09/01, 12/04 | Covered |

## Common hands-on tasks
| # | Task | Lesson (exercise / run cell) | Status |
|---|---|---|---|
| 1 | Create a repo with commits, inspect status codes | 01/01 three-commits, 01/03 status-codes | Covered |
| 2 | Compute a blob id by hand and confirm with hash-object | 02/01 blob-id, hash-object | Covered |
| 3 | Build a tree and commit by hand, confirm with write-tree | 02/02 build-commit, write-tree | Covered |
| 4 | Stage part of a file | 03/01 add-patch | Covered |
| 5 | Write .gitignore with negation | 03/02 ignore-negation | Covered |
| 6 | Use ranges and the pickaxe | 03/03 ranges, pickaxe | Covered |
| 7 | Unstage and restore from an old commit | 03/04 restore | Covered |
| 8 | Clean up merged branches | 04/01 branch-cleanup | Covered |
| 9 | Resolve a conflict | 04/03 resolve-theirs | Covered |
| 10 | Rebase and fast-forward; rebase --onto | 05/01 rebase-ff, onto | Covered |
| 11 | Squash WIP commits; autosquash | 05/02 squash-wip, autosquash | Covered |
| 12 | Squash merge | 05/03 squash-merge | Covered |
| 13 | Backport with cherry-pick -x | 05/04 backport | Covered |
| 14 | Squash with reset --soft; revert on shared branch | 05/05 soft-squash, revert | Covered |
| 15 | Recover after reset --hard | 06/01 reflog-recover | Covered |
| 16 | Stash only staged changes | 06/02 stash-staged | Covered |
| 17 | Automated bisect | 06/03 bisect-run | Covered |
| 18 | Blame ignoring whitespace | 06/04 blame-w | Covered |
| 19 | Push/fetch with a bare "server" | 07/01 fetch-vs-pull, 07/02 ahead-behind | Covered |
| 20 | Safe force push | 07/03 lease | Covered |
| 21 | Tag and describe | 07/04 describe | Covered |
| 22 | Worktree, submodule, hook, attributes, sparse checkout, SSH-signed commit | 08/01-08/06 exercises | Covered |
| 23 | Git Flow hotfix double merge | 09/01 gitflow-hotfix | Covered |
| 24 | Compute next semver from commits | 09/02 semver | Covered |
| 25 | Fork setup with upstream remote | 10/01 fork-remotes | Covered |
| 26 | CODEOWNERS resolution | 10/02 codeowners | Covered |
| 27 | Verify a webhook signature | 10/03 webhook | Covered |
| 28 | Detect secrets | 10/04 secret-scan | Covered |
| 29 | Workflow path filters, matrix expansion, cache keys, OIDC trust, reusable outputs, injection hardening | 11/01-11/06 exercises | Covered |
| 30 | "I broke my repo" fixes and pipeline design simulation | 12/01-12/04 exercises | Covered |

## Auditor additions

Added by the independent audit (2026-10-28). Sources checked: GitHub Docs "Control the concurrency of workflows and jobs" (https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency), GitHub Docs "Reusing workflow configurations" (https://docs.github.com/en/actions/reference/workflows-and-actions/reusing-workflow-configurations), Git 2.50 release notes (https://github.blog/open-source/git/highlights-from-git-2-50), Git BreakingChanges (https://git-scm.com/docs/BreakingChanges), git-format-patch / git-range-diff reference (https://git-scm.com/docs/git-format-patch), plus the interview lists above (Toptal, InterviewBit, GreatFrontEnd).

| # | Section | Item | Lesson | Status |
|---|---|---|---|---|
| A1 | Senior | Actions concurrency semantics: one pending run per group, newer arrivals cancel the pending one, cancel-in-progress, `queue: max` | 11/01 "Concurrency, precisely" + exercise concurrency | Covered |
| A2 | Senior | Patch workflow: format-patch, am vs apply | 08/07 + exercise am-patches | Covered |
| A3 | Senior | Reviewing a force-pushed branch with `git range-diff` | 08/07 run cell 2 | Covered |
| A4 | Core | `git grep` over the tree and over any revision | 08/07 + exercise grep-rev | Covered |
| A5 | Core | Merge backend status: ort is the only backend since Git 2.50 | 04/02 | Covered |
| A6 | Hands-on | Apply patches with git am; search history with git grep; predict concurrency cancellations | 08/07 am-patches, grep-rev; 11/01 concurrency | Covered |
