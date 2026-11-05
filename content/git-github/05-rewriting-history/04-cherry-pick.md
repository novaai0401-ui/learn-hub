---
title: Cherry-pick and backports
description: Applying individual commits elsewhere, -x provenance, ranges, conflicts, -n, cherry-picking merges with -m, and detecting already-applied patches with git cherry.
minutes: 12
objectives:
  - Cherry-pick single commits and ranges onto another branch
  - Use -x for traceable backports and handle conflicts
  - Know when cherry-picking is the wrong tool
---

## Explain it like I'm 10

Cherry-pick copies one chosen commit from somewhere else and applies it to the branch you are on, as a new commit. It is often used to send an important fix to an older release.

Imagine your friend's recipe book has one great cookie recipe. You do not copy the whole book; you copy just that one page into your own book. Your page is a new copy, written in your book, with the same recipe.

Tiny example: a bug fix commit f00d is on main. Version 1.2 is still in use, so you switch to release-1.2 and run "git cherry-pick -x f00d". A new commit appears there with the same change and a note "cherry picked from f00d" so people can trace it.

Where the picture stops working: the copy gets a new id, so Git may later see two commits with the same change; "git cherry" helps spot those.

Words to know:
- **Cherry-pick**: apply the change from one commit as a new commit.
- **Backport**: bring a fix to an older release branch.
- **-x**: add a "cherry picked from" line for provenance.
- **-n**: apply the change without committing yet.
- **-m**: pick which parent to compare against when cherry-picking a merge.
- **git cherry**: list which commits are already applied upstream.

## What it does

`git cherry-pick <commit>` computes that commit's diff against its parent and applies it on HEAD as a **new commit**
(same author and message, new id). The commit is copied, not moved.

Typical use: a bug fixed on `main` must also ship on `release/1.4` (a **backport**), or the reverse (a hotfix on the
release branch that must be **forward-ported** to main).

```bash run
git init -q -b main
mk "v1 base" app.txt
git branch release/1.0
mk "feat: new dashboard" dash.txt
mk "fix: null pointer in login" login.txt
mk "feat: dark mode" theme.txt
fix=$(git log --format=%H --grep='null pointer')
git switch -q release/1.0
git cherry-pick -x "$fix" >/dev/null
git log --format=%s
git log -1 --format=%b | sed 's/[0-9a-f]\{40\}/<id>/'
ls
```

`-x` appends `(cherry picked from commit <id>)` so you can trace backports. `-n` applies without committing (to
combine several picks), `-e` edits the message, `--signoff` adds a Signed-off-by.

## Ranges and conflicts

* `git cherry-pick A..B` picks commits after A up to B (A excluded); `A^..B` includes A.
* On conflict: fix, `git add`, `git cherry-pick --continue`; or `--skip`, `--abort`.
* A **merge commit** needs `-m 1` to choose which parent the diff is against.

```bash run
git init -q -b main
mk base
git switch -q -c feature; mk c1 one.txt; mk c2 two.txt; mk c3 three.txt
git switch -q main
git cherry-pick "feature~2^..feature~1" >/dev/null     # c1 and c2, not c3
git log --format=%s
echo "--- which feature commits are already on main (by patch id)?"
git cherry -v main feature | sed 's/ [0-9a-f]\{40\}//'
```

`git cherry` compares **patch ids** (a hash of the diff), so it recognises a cherry-picked commit even though its id
differs: `-` means an equivalent change is already upstream, `+` means not yet.

## When not to cherry-pick

Cherry-picking duplicates changes: the same fix exists as two commits. Picking many commits between long-lived
branches leads to repeated conflicts and confusing history. If a branch needs most of another, **merge** it. Prefer:
fix on the oldest supported branch and merge forward, or fix on main and cherry-pick only the few backports, with
`-x` and automation (backport bots that open PRs from labels).

## Exercise

Main has `base`, `feat: a`, `fix: b`, `feat: c`. Branch `release` was cut at `base`. Backport only `fix: b` with `-x`.
Print release's history and the last line of the tip's message with the id masked as `<id>`.

```bash exercise id=backport
git init -q -b main
mk base
git branch release
mk "feat: a" a.txt; mk "fix: b" b.txt; mk "feat: c" c.txt
# TODO
```

```text expect id=backport
fix: b
base
(cherry picked from commit <id>)
```

```bash solution id=backport
git init -q -b main
mk base
git branch release
mk "feat: a" a.txt; mk "fix: b" b.txt; mk "feat: c" c.txt
git switch -q release
git cherry-pick -x main~1 >/dev/null
git log --format=%s
git log -1 --format=%B | sed '/^$/d' | tail -1 | sed 's/[0-9a-f]\{40\}/<id>/'
```

## Interview check

**Q: What does cherry-pick do internally?**
> A three-way merge where the base is the commit's parent, "theirs" is the commit and "ours" is HEAD; the result is committed with the original author and message. Hence it can conflict like a merge.

**Q: Why use `-x`?**
> It records the source commit id in the message, so you can trace which fixes were backported and avoid double-applying them.

**Q: How do you cherry-pick a merge commit?**
> `git cherry-pick -m 1 <merge>` applies the diff between the merge and its first parent, i.e. everything that branch brought in.

**Q: How do you check whether a fix is already on a branch even though the id differs?**
> `git cherry -v <upstream> <branch>` (patch-id comparison) or `git log --cherry-pick --right-only A...B`. Grep for `cherry picked from commit` if `-x` was used.

**Q: Cherry-pick vs merge for a release branch?**
> Cherry-pick for a few targeted fixes (backports). Merge when the release branch should receive everything (forward-merging release into main). Heavy cherry-picking between long-lived branches is a smell.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
