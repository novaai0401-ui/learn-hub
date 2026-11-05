---
title: Bisect, manual and automated
description: Binary search through history for the commit that introduced a bug, good/bad/skip, fully automated bisect run with exit codes, --first-parent, custom terms, and a from-scratch simulation.
minutes: 16
objectives:
  - Run a manual bisect with good, bad and skip
  - Automate it with git bisect run and the 0 / 1-127 / 125 exit code contract
  - Explain why bisect needs every commit to build
---

## Explain it like I'm 10

Bisect finds the exact commit that introduced a bug by testing the middle of history again and again, cutting the search in half each time.

It is the "guess my number" game. I think of a number from 1 to 100. You guess 50, I say "lower". Guess 25, "higher". In about seven guesses you find it. Bisect does the same with commits: you tell it one good commit and one bad one, and it keeps picking the middle.

Tiny example: 1,000 commits between "worked last month" and "broken today". Bisect needs only about ten tests. Even better, "git bisect run ./test.sh" runs your test script automatically: exit code 0 means good, most other codes mean bad, and 125 means "cannot test this one, skip it".

Words to know:
- **Binary search**: halving the search space every step.
- **good / bad**: commits marked as working / broken.
- **skip**: a commit that cannot be tested.
- **bisect run**: let a script decide good or bad for each commit.
- **Exit code**: the number a program returns when it finishes.
- **Bisectable history**: history where every commit builds, so testing works.

## Binary search over commits

You know a good commit (tests passed) and a bad one (now). Between them are N commits. `git bisect` checks out
the midpoint, you test and mark `good` or `bad`, and the range halves each step: about `log2(N)` steps, so 1,000
commits need ~10 tests.

```python run
import math

def bisect(commits, is_bad):
    """commits ordered oldest -> newest; commits[0] good, commits[-1] bad."""
    lo, hi, steps = 0, len(commits) - 1, 0
    while hi - lo > 1:
        mid = (lo + hi) // 2
        steps += 1
        if is_bad(commits[mid]): hi = mid
        else: lo = mid
    return commits[hi], steps

commits = [f"c{i}" for i in range(1, 1025)]
culprit = "c700"
found, steps = bisect(commits, lambda c: int(c[1:]) >= int(culprit[1:]))
print(found, steps, "steps; log2 =", math.ceil(math.log2(len(commits) - 1)))
```

Git's real algorithm works on the DAG, not a list: it picks the commit that splits the remaining *candidate set*
most evenly, handling merges.

## Manual bisect

```bash
git bisect start
git bisect bad                 # current commit is broken
git bisect good v2.3.0         # this release was fine
# Git checks out a midpoint; test it, then:
git bisect good | bad | skip   # skip = cannot test this one (does not build)
# ... repeat until "<id> is the first bad commit"
git bisect log > bisect.log    # save the session; git bisect replay bisect.log
git bisect reset               # return to where you started
```

## Automated: git bisect run

Give Git a command; its **exit code** decides: `0` = good, `1`..`127` (except 125) = bad, `125` = skip,
anything else aborts the bisect. A test script that exits non-zero on failure just works.

```bash run
git init -q -b main
echo "total=0" > calc.txt; git add calc.txt; git commit -qm "v1"
for i in 2 3 4 5 6 7 8; do
  if [ $i -eq 6 ]; then echo "BUG" >> calc.txt; else echo "step $i" >> calc.txt; fi
  git commit -qam "v$i"
done
cat > ../test.sh <<'EOF'
#!/bin/sh
! grep -q BUG calc.txt          # exit 0 if good, 1 if bad
EOF
git bisect start HEAD HEAD~7 >/dev/null      # bad, good
git bisect run sh ../test.sh >/dev/null 2>&1
echo "first bad: $(git log -1 --format=%s refs/bisect/bad)"
git bisect reset -q 2>/dev/null || git bisect reset >/dev/null 2>&1
git branch --show-current
```

The script lives *outside* the work tree (`../test.sh`) so checking out old commits cannot change or delete it.

Real-world forms:

```bash
git bisect run npm test -- --testPathPattern=checkout
git bisect run sh -c 'make build || exit 125; ./run-regression.sh'   # unbuildable commits are skipped
git bisect start --first-parent main v1.8.0   # only walk merges into main: "which PR broke it?"
git bisect start --term-old=fast --term-new=slow   # hunt performance regressions with clearer words
```

## Why bisectability matters

Bisect assumes each commit builds and tests meaningfully. "WIP, does not compile" commits force `skip`s and can
leave an ambiguous range. That is an argument for squash merging, or for `git rebase -x "<build>"` before merging.

## Exercise

Build 8 commits `c1`..`c8` appending to `log.txt`; commit `c6` appends the word `ERROR`. Bisect automatically
between `c1` (good) and `c8` (bad) and print the subject of the first bad commit.

```bash exercise id=bisect-run
git init -q -b main
echo c1 > log.txt; git add log.txt; git commit -qm c1
for i in 2 3 4 5 6 7 8; do
  if [ $i -eq 6 ]; then echo ERROR >> log.txt; else echo c$i >> log.txt; fi
  git commit -qam c$i
done
# TODO: git bisect start <bad> <good>; git bisect run ...; print subject of refs/bisect/bad; reset
```

```text expect id=bisect-run
c6
```

```bash solution id=bisect-run
git init -q -b main
echo c1 > log.txt; git add log.txt; git commit -qm c1
for i in 2 3 4 5 6 7 8; do
  if [ $i -eq 6 ]; then echo ERROR >> log.txt; else echo c$i >> log.txt; fi
  git commit -qam c$i
done
git bisect start HEAD HEAD~7 >/dev/null
git bisect run sh -c '! grep -q ERROR log.txt' >/dev/null 2>&1
git log -1 --format=%s refs/bisect/bad
git bisect reset >/dev/null 2>&1
```

## Interview check

**Q: How does `git bisect run` interpret exit codes?**
> 0 = good, 125 = skip (cannot test), 1 to 127 otherwise = bad, and codes 128 and above (or signals) abort the bisect.

**Q: A bug appeared between two releases 2,000 commits apart. How many test runs?**
> About 11 (log2 2000 is about 11), fewer with `--first-parent` on a merge-based history, more if commits must be skipped.

**Q: Why put the bisect test script outside the repository?**
> Bisect checks out old commits; a script inside the tree may not exist or may differ there. Keep it outside, or in a path that is untracked.

**Q: How do you bisect only merge commits on main?**
> `git bisect start --first-parent`, which only considers first-parent commits, so the answer is "this PR merge" rather than a commit inside a branch.

**Q: What if the bug is a performance regression rather than a failure?**
> Use custom terms (`--term-old=fast --term-new=slow`) and a script that times the operation and exits 0 or 1 against a threshold, with 125 for noisy or unbuildable points.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
