---
title: Rapid-fire drill and a grill-me mock round
description: Forty one-line questions to answer in seconds, then a mock interview that drills one topic through five follow-ups, the way a strict senior interviewer does.
minutes: 20
objectives:
  - Answer core facts instantly
  - Survive a chain of follow-ups on one topic
  - Spot and avoid the common wrong answers
---

## Explain it like I'm 10

This lesson trains speed and depth. First come forty quick questions you should answer in a sentence. Then come mock interviews where one topic is chased through five harder follow-ups, the way a strict senior interviewer does.

Think of football practice. Rapid fire is passing drills: short, fast, again and again. The grill-me round is a scrimmage, where the coach keeps changing the situation: "Now the defender is faster. Now it is raining. What do you do?"

Tiny example: "Explain rebase." You answer "replays commits onto a new base". Follow-up: "Are they the same commits?" No, new ids. "Then what happens to a teammate who had the old ones?" Their history diverges, which is why we do not rebase shared branches. Each follow-up goes one layer deeper.

Words to know:
- **Rapid fire**: short questions needing one-line answers.
- **Grill-me round**: one topic, many follow-ups getting harder.
- **Follow-up**: a question that tests whether you understand your last answer.
- **Flaky test**: a test that sometimes passes and sometimes fails without code changes.
- **Common wrong answer**: an answer that sounds right but fails under follow-up.

## Rapid fire (answer before reading)

| # | Question | Answer |
|---|---|---|
| 1 | Command to see where each config value comes from? | `git config --list --show-origin --show-scope` |
| 2 | Object types? | blob, tree, commit, tag |
| 3 | What does a blob store? | content only, no name or mode |
| 4 | Mode of a submodule entry? | `160000` (gitlink) |
| 5 | Unstage a file? | `git restore --staged f` |
| 6 | Discard worktree edits? | `git restore f` |
| 7 | Show staged diff? | `git diff --staged` |
| 8 | `HEAD~2` vs `HEAD^2`? | grandparent vs second parent |
| 9 | Commits in B not in A? | `git log A..B` |
| 10 | PR-style diff? | `git diff A...B` |
| 11 | Find when a string was added? | `git log -S'string'` |
| 12 | Default merge strategy? | `ort` |
| 13 | Keep our side on conflicts only? | `-X ours` |
| 14 | Record merge, ignore their changes? | `-s ours` |
| 15 | Abort a merge? | `git merge --abort` |
| 16 | ours/theirs in rebase? | ours = upstream, theirs = your commit |
| 17 | Move a branch from wrong base? | `git rebase --onto new old branch` |
| 18 | Fold fixups automatically? | `git rebase -i --autosquash` |
| 19 | Test every commit during rebase? | `git rebase -x "cmd"` |
| 20 | Undo last commit, keep changes staged? | `git reset --soft HEAD~` |
| 21 | Undo a pushed merge? | `git revert -m 1 <merge>` |
| 22 | Pre-operation tip after reset/rebase? | `ORIG_HEAD` |
| 23 | Reflog unreachable expiry default? | 30 days |
| 24 | Stash including untracked? | `git stash -u` |
| 25 | Bisect skip exit code? | 125 |
| 26 | Ignore formatting commits in blame? | `--ignore-revs-file .git-blame-ignore-revs` |
| 27 | Ahead/behind counts? | `git rev-list --left-right --count HEAD...@{u}` |
| 28 | Safe force push? | `--force-with-lease --force-if-includes` |
| 29 | Push annotated tags with commits? | `git push --follow-tags` |
| 30 | Second checkout of the same repo? | `git worktree add` |
| 31 | Allow local file submodules? | `-c protocol.file.allow=always` |
| 32 | Share hooks? | `core.hooksPath` / pre-commit / Husky |
| 33 | Deterministic line endings? | `.gitattributes` `* text=auto`, `eol=lf` for scripts |
| 34 | Fix already-committed CRLF? | `git add --renormalize .` |
| 35 | Blobless clone? | `--filter=blob:none` |
| 36 | Limit working tree to dirs? | `git sparse-checkout set a b` |
| 37 | Remove a file from all history? | `git filter-repo --invert-paths --path f` (rotate secrets first) |
| 38 | Webhook signature header? | `X-Hub-Signature-256` (HMAC-SHA256) |
| 39 | Permission for OIDC? | `id-token: write` |
| 40 | Prevent tag-moving supply-chain attacks? | pin actions to full commit SHAs |

## Grill-me round 1: "Explain rebase."

**Interviewer: What does `git rebase main` do?**
> It takes the commits on my branch that are not on main, and replays them one by one on top of main's tip as new commits, then moves my branch to the last one.

**Follow-up: "Replays" how, exactly?**
> Each commit is cherry-picked: a three-way merge with the original parent as base, the new base as ours and the commit as theirs, then committed with the same author and message but a new committer date, parent and id.

**Follow-up: What happens to the old commits?**
> Nothing immediately. They are unreferenced but stay in the object database, reachable from the reflog and `ORIG_HEAD`, until reflog expiry (30 days for unreachable) and gc pruning.

**Follow-up: A teammate had branched from your old commits. What do they see after you force-push?**
> Their branch contains the old ids; when they pull they get your new copies too, so the same changes appear twice and conflict. They should `git rebase --onto origin/feature <old-base>` or `git pull --rebase`, which skips commits whose patch is already upstream.

**Follow-up: How do you prevent that class of problem on a team?**
> Rebase only private branches; protect shared branches against force pushes with rulesets; use `--force-with-lease --force-if-includes` on your own PR branches; prefer squash or merge commits on the server.

## Grill-me round 2: "Your CI is slow and flaky."

**Interviewer: The PR pipeline takes 40 minutes. Where do you start?**
> Measure: per-job and per-step durations from the run logs or the API, queue time vs run time, cache hit rates.

**Follow-up: Dependencies take 8 minutes to install.**
> Cache the package manager cache with a lockfile-hash key and restore-keys; check the key is not run-specific; use `npm ci` rather than install; consider a prebuilt container image.

**Follow-up: Tests take 25 minutes.**
> Shard tests across a matrix (by timing data), run only affected projects in a monorepo (dynamic matrix from changed paths), move slow end-to-end tests to the merge queue or nightly, and use larger runners where it pays.

**Follow-up: Tests are flaky.**
> Quarantine known-flaky tests with an owner and deadline, record failure rates, fix root causes (time, ordering, shared state, network), avoid blind retries that hide problems.

**Follow-up: How do you keep main green with 50 merges a day?**
> A merge queue with required checks on `merge_group`, so each PR is tested on top of everything ahead of it; plus `concurrency` to cancel superseded runs.

## Common wrong answers to avoid

* "Git stores diffs." No: snapshots; deltas are a pack-level detail.
* "`git pull` is the same as fetch." No: it integrates.
* "Revert removes the commit." No: it adds an inverse commit.
* "Hooks enforce our policy." No: they are bypassable; enforce on the server.
* "`.gitignore` will hide my committed secret." No: untrack it, rotate it, rewrite history.
* "`pull_request_target` is just `pull_request` with secrets, so it is better." It is dangerous with untrusted code.

## Exercise

A teammate's branch `theirs` was built on your old commits `o1`, `o2`; you rewrote those as `n1`, `n2` (same changes,
new ids) on `main`. Move only their own commit `t1` onto the new `main`, so it does not duplicate `o1`/`o2`. Print
`theirs`'s history.

```bash exercise id=onto-after-rewrite
git init -q -b main
echo base > f; git add f; git commit -qm base
git switch -q -c old; echo o1 > o1.txt; git add o1.txt; git commit -qm o1; echo o2 > o2.txt; git add o2.txt; git commit -qm o2
git switch -q -c theirs; echo t1 > t1.txt; git add t1.txt; git commit -qm t1
git switch -q main; echo o1 > o1.txt; git add o1.txt; git commit -qm n1; echo o2 > o2.txt; git add o2.txt; git commit -qm n2
# TODO: rebase theirs onto main, dropping old's commits
git log --format=%s theirs
```

```text expect id=onto-after-rewrite
t1
n2
n1
base
```

```bash solution id=onto-after-rewrite
git init -q -b main
echo base > f; git add f; git commit -qm base
git switch -q -c old; echo o1 > o1.txt; git add o1.txt; git commit -qm o1; echo o2 > o2.txt; git add o2.txt; git commit -qm o2
git switch -q -c theirs; echo t1 > t1.txt; git add t1.txt; git commit -qm t1
git switch -q main; echo o1 > o1.txt; git add o1.txt; git commit -qm n1; echo o2 > o2.txt; git add o2.txt; git commit -qm n2
git rebase -q --onto main old theirs
git log --format=%s theirs
```

## Interview check

**Q: Rapid: what is `@{-1}`?**
> The previously checked-out branch; `git switch -` uses it.

**Q: Rapid: what does `git rerere` need to be useful?**
> `rerere.enabled=true` before the first resolution, so it can record pre-image and resolution.

**Q: Rapid: what does `git gc` prune by default?**
> Unreachable loose objects older than two weeks (`gc.pruneExpire`), after reflog expiry.

**Q: Rapid: which GitHub event runs for merge queues?**
> `merge_group`; required checks must also run on it.

**Q: Rapid: where must CODEOWNERS live?**
> `.github/CODEOWNERS`, the repository root, or `docs/CODEOWNERS`, on the base branch of the PR.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
