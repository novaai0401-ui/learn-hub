---
title: Branches are pointers
description: Creating, listing, renaming and deleting branches, safe vs forced deletes, --merged/--no-merged, start points, and orphan branches.
minutes: 12
objectives:
  - Manage branches with git branch and git switch
  - Explain -d vs -D and --merged
  - Create a branch from any start point, including an orphan branch
---

## Explain it like I'm 10

A branch in Git is not a copy of your files. It is just a sticky note with a commit id written on it, and the note moves forward each time you commit on that branch.

Imagine a choose-your-own-adventure book. A branch is a bookmark called "dragon-path" on page 12. Making a new branch just adds another bookmark; it costs almost nothing. Deleting a branch removes the bookmark, not the pages, though pages no bookmark can reach may later be thrown away.

Tiny example: main points at commit 5. "git branch feature" makes a bookmark also on 5. You commit twice on feature; feature moves to 7 while main stays at 5. "git branch --merged" lists bookmarks whose pages are already included in your current branch, so they are safe to delete.

Words to know:
- **Branch**: a movable name pointing at one commit.
- **Start point**: the commit a new branch begins from.
- **Safe delete (-d)**: delete only if the work is already merged.
- **Forced delete (-D)**: delete even if the work is not merged.
- **Orphan branch**: a branch whose first commit has no parent, a fresh start.

## A branch is a movable name

`refs/heads/feature` holds one commit id. Committing on `feature` writes a new commit whose parent is the old tip
and moves the ref. Nothing else changes. Branching is O(1); the cost of a branch is only the *divergence* you
accumulate and must later integrate.

```bash run
git init -q -b main
mk one; mk two
git branch feature            # create at HEAD, do not switch
git switch -q feature; mk "f work"
git switch -q -c hotfix main~1 # create from a start point and switch
mk "fix"
git branch --format='%(refname:short) -> %(contents:subject)'
echo "--- current:"; git branch --show-current
echo "--- merged into main:"; git switch -q main; git branch --merged | sed 's/^[* ] //'
echo "--- not merged:"; git branch --no-merged | sed 's/^[* ] //'
```

## Deleting and renaming

* `git branch -d name` deletes only if the branch is merged into its upstream or HEAD: safe.
* `git branch -D name` forces: the commits stay in the object database (and the reflog of HEAD) but lose their name.
* `git branch -m old new` renames; `-m new` renames the current branch (e.g. `master` to `main`).
* `git push origin --delete name` deletes on the remote.

```bash run
git init -q -b master
mk base
git branch -m main                       # rename the current branch
git switch -q -c spike; mk "risky"; git switch -q main
git branch -d spike 2>&1 | head -1 | cut -c1-38
git branch -D spike | sed 's/(was .*)/(was <id>)/'
git branch --format='%(refname:short)'
```

## Orphan branches

`git switch --orphan gh-pages` starts a branch with **no parent** and an empty index: a separate root history in the
same repo. Classic for GitHub Pages content or docs branches.

```bash run
git init -q -b main
mk "app code" app.txt
git switch -q --orphan pages
ls | wc -l | tr -d ' '
echo "<h1>site</h1>" > index.html; git add -A; git commit -qm "site"
git rev-list --count pages
git merge-base main pages || echo "no common ancestor"
```

## Exercise

Commit `base` on main and create three branches at it: `a`, `b` and `a-done`. Commit `a1` on `a` only. Back on
main, print the branches already merged into main (sorted, names only), then delete every merged branch except
main with `-d` and print what is left.

```bash exercise id=branch-cleanup
git init -q -b main
# TODO
```

```text expect id=branch-cleanup
a-done
b
main
a
main
```

```bash solution id=branch-cleanup
git init -q -b main
mk base
git branch a; git branch b; git branch a-done
git switch -q a; mk a1; git switch -q main
git branch --format='%(refname:short)' --merged | sort
git branch --format='%(refname:short)' --merged | grep -v '^main$' | xargs git branch -q -d
git branch --format='%(refname:short)'
```

## Interview check

**Q: What happens on disk when you create a branch?**
> A ref is written (`refs/heads/name` or an entry in packed-refs/reftable) containing a commit id, plus a reflog entry. No files are copied.

**Q: `git branch -d` refuses to delete. What does that mean?**
> The branch has commits not reachable from HEAD or its upstream; deleting would orphan them. Merge it, or use `-D` if you really mean to discard (recoverable via reflog for a while).

**Q: How do you list branches that can be safely deleted after a release?**
> `git branch --merged main` (local) or `git branch -r --merged origin/main` (remote-tracking). Note squash-merged branches do not show as merged, because their commits are not ancestors of main.

**Q: What is an orphan branch for?**
> A branch with an independent root commit, for content unrelated to the main history: `gh-pages`, generated docs, or a fresh start without old history.

**Q: Why do long-lived branches hurt?**
> The branch itself is free, but divergence grows: larger, riskier merges, more conflicts, delayed feedback and integration bugs. Hence short-lived branches, trunk-based development and feature flags.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
