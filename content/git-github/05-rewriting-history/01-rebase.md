---
title: Rebase
description: What rebase really does (replaying commits as new commits), rebase --onto, handling conflicts with continue/skip/abort, --update-refs for stacked branches, and the golden rule.
minutes: 16
objectives:
  - Explain rebase as "replay my commits on a new base"
  - Use rebase --onto to transplant a range
  - Resolve conflicts mid-rebase and recover with --abort
---

## Explain it like I'm 10

Rebase takes your commits and replays them one by one on top of a newer starting point, so your work looks as if you began it later. The replayed commits are brand-new commits with new ids.

Imagine you built a Lego tower on an old table. Meanwhile the table got a new layer. Rebase is carefully taking your bricks off and stacking them again, in the same order, on the new top. It looks like the same tower, but every brick has been placed again.

Tiny example: main is A-B-C and your feature started at A with X and Y. After "git rebase main", feature becomes A-B-C-X'-Y'. X' and Y' have the same changes as X and Y but new ids.

The golden rule: do not rebase commits other people already have, because their copies still point at the old ones.

Words to know:
- **Rebase**: replay commits onto a new base.
- **Base**: the commit your branch is built on.
- **--onto**: choose exactly where to replay a chosen range of commits.
- **continue / skip / abort**: go on after fixing a conflict / drop this commit / cancel.
- **Stacked branches**: branches built on top of each other.
- **--update-refs**: move those stacked branch names along during a rebase.

## What rebase does

`git rebase main` (while on `feature`):

1. finds the commits in `main..feature`,
2. checks out `main`'s tip (detached),
3. **replays** each commit as a new commit (same change, same author, new parent, new committer date, new id),
4. moves `feature` to the last new commit.

```text
before:  A---B---M1  main           after:  A---B---M1  main
              \                                       \
               F1---F2  feature                        F1'---F2'  feature
```

The old `F1`, `F2` still exist (reflog, `ORIG_HEAD`) until gc. History becomes linear and `feature` can now
fast-forward into main.

```bash run
git init -q -b main
mk base
git switch -q -c feature; mk f1 f.txt; mk f2 f.txt
old=$(git rev-parse feature)
git switch -q main; mk m1 m.txt
git switch -q feature
git rebase -q main
git log --format=%s
[ "$(git rev-parse feature)" != "$old" ] && echo "feature now points at NEW commits"
git merge-base --is-ancestor main feature && echo "main is an ancestor: ff-merge possible"
git log -1 --format=%s ORIG_HEAD     # where feature was before the rebase
```

## rebase --onto

`git rebase --onto <newbase> <upstream> [<branch>]` takes the commits in `upstream..branch` and replays them on
`newbase`. Classic uses: move a branch that was cut from the wrong branch, or drop a range of commits.

```bash run
git init -q -b main
mk base
git switch -q -c featureA; mk a1; mk a2
git switch -q -c featureB; mk b1 b.txt; mk b2 b.txt     # oops: B was branched from A
git rebase -q --onto main featureA featureB              # keep only B's own commits, on main
git log --format=%s featureB
```

## Conflicts during a rebase

Each replayed commit can conflict. Git stops on that commit; you fix, `git add`, then `git rebase --continue`.
`--skip` drops the current commit, `--abort` restores everything to before the rebase. Remember: during a rebase
**ours = the new base, theirs = your commit**.

```bash run
git init -q -b main
echo "port=80" > app.cfg; git add -A; git commit -qm base
git switch -q -c feature; echo "port=8080" > app.cfg; git commit -qam "use 8080"; mk "docs" README
git switch -q main; echo "port=443" > app.cfg; git commit -qam "use 443"
git switch -q feature
git rebase main >/dev/null 2>&1 || echo "stopped: $(git status --short app.cfg)"
echo "port=8443" > app.cfg; git add app.cfg
git rebase --continue >/dev/null 2>&1
git log --format=%s
cat app.cfg
```

## Stacked branches: --update-refs

If `part2` is built on `part1` and you rebase `part2` onto a new main, `git rebase --update-refs` also moves `part1`
to its rewritten commit (set `rebase.updateRefs=true` to make it default). Without it, `part1` keeps pointing at the
old commits and the stack falls apart.

```bash run
git init -q -b main
mk base
git switch -q -c part1; mk p1 p.txt
git switch -q -c part2; mk p2 p.txt
git switch -q main; mk m1 m.txt
git switch -q part2
git rebase -q --update-refs main
git merge-base --is-ancestor main part1 && echo "part1 moved too"
git log --format=%s part1
```

## The golden rule

**Do not rebase commits that others have based work on** (shared branches like `main`, `release/*`, or a teammate's
branch). Rebasing creates new ids; anyone holding the old ones gets duplicated commits and confusing conflicts.
Rebasing your own unpushed or personal feature branch is fine; if it was pushed, update it with
`git push --force-with-lease`.

## Exercise

`main` has `base` then `m1`. `feature` (branched at `base`) has `f1`, `f2`. Rebase feature onto main, then
fast-forward main to feature. Print main's history, then the number of merge commits on main.

```bash exercise id=rebase-ff
git init -q -b main
mk base
git switch -q -c feature; mk f1 f.txt; mk f2 f.txt
git switch -q main; mk m1 m.txt
# TODO
```

```text expect id=rebase-ff
f2
f1
m1
base
0
```

```bash solution id=rebase-ff
git init -q -b main
mk base
git switch -q -c feature; mk f1 f.txt; mk f2 f.txt
git switch -q main; mk m1 m.txt
git switch -q feature; git rebase -q main
git switch -q main; git merge -q --ff-only feature
git log --format=%s
git rev-list --merges --count main
```

Transplant: `topic` was accidentally branched from `wip` (commits `w1`, `w2`), and has its own `t1`. Move only `t1`
onto `main`. Print topic's history.

```bash exercise id=onto
git init -q -b main
mk base
git switch -q -c wip; mk w1; mk w2
git switch -q -c topic; mk t1 t.txt
# TODO
```

```text expect id=onto
t1
base
```

```bash solution id=onto
git init -q -b main
mk base
git switch -q -c wip; mk w1; mk w2
git switch -q -c topic; mk t1 t.txt
git rebase -q --onto main wip topic
git log --format=%s topic
```

## Interview check

**Q: What does `git rebase main` do, step by step?**
> Computes the commits in `main..HEAD`, detaches at main's tip, cherry-picks each as a new commit (new parent, new id, same author), then moves the branch ref. Old commits remain reachable via `ORIG_HEAD` and the reflog.

**Q: What is the golden rule of rebasing?**
> Never rebase commits that exist outside your repository and that others may have built on. It rewrites ids, causing duplicate commits and painful reconciliation for everyone else.

**Q: When would you use `--onto`?**
> To move a branch to a different base without dragging unrelated commits: `git rebase --onto main old-base topic`. Also to delete a range: `git rebase --onto A B` drops commits after A up to B.

**Q: How do you undo a rebase that went wrong?**
> Mid-rebase: `git rebase --abort`. After it finished: `git reset --hard ORIG_HEAD` (if nothing else moved HEAD since) or find the pre-rebase tip with `git reflog` (`feature@{1}`) and reset to it.

**Q: What does `--update-refs` solve?**
> Stacked branches. Rebasing the top branch also updates every branch ref that pointed at a rewritten commit in the stack, so `part1`, `part2`, `part3` stay consistent.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
