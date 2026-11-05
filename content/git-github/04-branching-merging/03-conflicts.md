---
title: Merge conflicts and resolving them
description: Why conflicts happen, reading conflict markers (merge, diff3, zdiff3), the index stages, --ours/--theirs, abort and continue, rerere, and conflict-avoidance habits.
minutes: 16
objectives:
  - Read conflict markers and the three index stages
  - Resolve with an editor, --ours/--theirs, or a merge tool, then conclude the merge
  - Use merge --abort and rerere
---

## Explain it like I'm 10

A merge conflict happens when two branches changed the same lines in different ways and Git cannot know which you want. Git stops, marks the spot, and asks you to decide.

Think of two classmates editing the same sentence in a shared story. One writes "the cat was black", the other "the cat was orange". The teacher cannot guess, so she circles it and writes both options for you to pick from.

Tiny example: the file shows a block starting with "<<<<<<<", your version, then "=======", their version, then ">>>>>>>". You edit it to the line you want, delete the markers, "git add" the file and continue. If it is a mess, "git merge --abort" puts everything back.

Where the picture stops working: during a rebase, "ours" and "theirs" swap meaning compared with a merge, which surprises many people.

Words to know:
- **Conflict markers**: the <<<, === and >>> lines Git inserts.
- **diff3 / zdiff3**: marker styles that also show the original base text.
- **Index stages**: the base, ours and theirs versions Git keeps during a conflict.
- **--ours / --theirs**: pick one side's whole file.
- **abort / continue**: give up the merge / finish it after resolving.
- **rerere**: Git remembering how you solved a conflict to reuse next time.

## When does a conflict happen?

Only when both sides changed the **same region** of a file relative to the merge base (or one side modified a file
the other deleted, or both added different files at the same path, or renames collide). Different regions of the
same file merge cleanly.

```bash run
git init -q -b main
printf 'title=Shop\ncolor=blue\nfooter=2024\n' > site.cfg; git add -A; git commit -qm base
git switch -q -c design; sed -i 's/color=blue/color=green/' site.cfg; git commit -qam "green"
git switch -q main;      sed -i 's/color=blue/color=red/' site.cfg; git commit -qam "red"
git merge design >/dev/null 2>&1 || echo "merge stopped with a conflict"
git status --short
cat site.cfg
echo "--- index stages for site.cfg:"
git ls-files -u | awk '{print $3, $4}'
echo "base:   $(git show :1:site.cfg | sed -n 2p)"
echo "ours:   $(git show :2:site.cfg | sed -n 2p)"
echo "theirs: $(git show :3:site.cfg | sed -n 2p)"
```

`UU` = both modified. The markers: `<<<<<<< HEAD` (ours), `=======`, `>>>>>>> design` (theirs). With
`merge.conflictStyle=diff3` or `zdiff3` there is also a `||||||| base` section showing the original, which makes
the intent of each side obvious. Most experienced engineers turn on `zdiff3`.

## Resolving

1. Edit the file to the correct content and remove all markers, **or** take one side wholesale:
   `git checkout --ours site.cfg` / `git checkout --theirs site.cfg` (or `git restore --ours/--theirs`).
2. `git add site.cfg` marks it resolved (collapses stages 1-3 into stage 0).
3. `git commit` (or `git merge --continue`) creates the merge commit.

Or bail out: `git merge --abort` restores the pre-merge state (it needs a clean tree before the merge started, so
commit or stash first). Run the tests before committing a resolution: a
textually clean merge can still be semantically broken.

```bash run
git init -q -b main
printf 'color=blue\n' > site.cfg; git add -A; git commit -qm base
git switch -q -c design; echo color=green > site.cfg; git commit -qam green
git switch -q main;      echo color=red > site.cfg;   git commit -qam red
git -c merge.conflictStyle=zdiff3 merge design >/dev/null 2>&1
sed 's/^||||||| .*/||||||| <base id>/' site.cfg        # the base label is a commit id; masked here
echo "--- resolve by hand:"
echo color=purple > site.cfg
git add site.cfg
git commit -q --no-edit
git log -1 --format='%s (%p)' | sed 's/([0-9a-f ]*)/(2 parents)/'
cat site.cfg
```

## Careful with ours and theirs during a rebase

In a **merge**, ours = the branch you are on, theirs = the branch coming in. In a **rebase**, Git is replaying your
commits onto the upstream, so **ours = the upstream (the new base) and theirs = your commit being replayed**. This
inversion is a favourite interview question.

## rerere

With `rerere.enabled=true`, Git records the pre-image of a conflict and your resolution under `.git/rr-cache`.
The next time the identical conflict appears (re-merging, rebasing again), it resolves it for you.

```bash run
git init -q -b main
git config rerere.enabled true
echo v=1 > f; git add -A; git commit -qm base
git switch -q -c a; echo v=a > f; git commit -qam a
git switch -q main; echo v=main > f; git commit -qam main
git merge a >/dev/null 2>&1; echo v=resolved > f; git add f; git commit -q --no-edit 2>/dev/null
git reset -q --hard HEAD~1                       # throw the merge away
git merge a >/dev/null 2>&1
cat f                                            # rerere already applied the old resolution
```

## Avoiding conflicts

Small, short-lived branches; integrate main often; avoid reformatting files in feature PRs (do it in a dedicated
commit, add it to `.git-blame-ignore-revs`); generated files and lockfiles via `.gitattributes merge=` drivers or
regenerate them; agree on formatters so whitespace never conflicts.

## Exercise

Create a conflict on `version.txt` (base `1.0`, branch `next` sets `2.0`, main sets `1.1`). Merge `next` into main
and resolve by taking **theirs** for the whole file. Print the file, then the number of unmerged paths, then the
merge commit's subject.

```bash exercise id=resolve-theirs
git init -q -b main
# TODO
```

```text expect id=resolve-theirs
2.0
0
Merge branch 'next'
```

```bash solution id=resolve-theirs
git init -q -b main
echo 1.0 > version.txt; git add -A; git commit -qm base
git switch -q -c next; echo 2.0 > version.txt; git commit -qam two
git switch -q main; echo 1.1 > version.txt; git commit -qam one-one
git merge next >/dev/null 2>&1
git checkout -q --theirs version.txt
git add version.txt
cat version.txt
git ls-files -u | wc -l | tr -d ' '
git commit -q --no-edit
git log -1 --format=%s
```

## Interview check

**Q: What causes a merge conflict?**
> Both sides changed the same lines (or adjacent lines) relative to the merge base, or structural clashes: modify/delete, add/add, rename/rename. Changes to different regions merge automatically.

**Q: How do you resolve a conflict in a binary file?**
> Pick a side: `git checkout --ours file` or `--theirs file`, then `git add`. Or regenerate it from source. For files that must never be merged, `.gitattributes` with `merge=binary` or a lock-based workflow (LFS locking).

**Q: In a rebase, what do `--ours` and `--theirs` refer to?**
> Reversed from intuition: ours is the branch being rebased onto (upstream), theirs is your commit being replayed.

**Q: The merge was textually clean but the build broke. How?**
> Semantic conflict: e.g. one side renamed a function, the other added a new call to the old name in a different file. Git only merges text. CI on the merge result (merge queues, "require branches to be up to date") catches this.

**Q: What does `zdiff3` add?**
> The base version between `|||||||` and `=======`, with common lines zealously trimmed out of the conflict region. Seeing the base tells you what each side intended to change.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
