---
title: Worktrees
description: Several working directories on one repository, typical uses (hotfix while mid-feature, reviewing a PR, parallel AI agents), rules and pitfalls, and cleanup.
minutes: 10
objectives:
  - Add, list, and remove worktrees
  - Explain what is shared and what is per-worktree
  - Choose worktrees over stash or a second clone
---

## Explain it like I'm 10

A worktree is an extra folder that shows a different branch of the same repository, so you can work on two things at once without stashing or cloning again.

Imagine one big toy box (the repository) and two play mats (folders). On one mat you build a castle (your feature). On the other you quickly fix a broken car (a hotfix). Both mats use toys from the same box, so nothing is copied twice.

Tiny example: you are mid-feature in ~/app. "git worktree add ../app-hotfix main" makes a second folder on main. You fix the bug there, commit, push, then "git worktree remove ../app-hotfix". Your feature folder was never touched. This is also how several AI agents can work on separate branches at the same time.

Words to know:
- **Worktree**: an extra working folder attached to one repository.
- **Main worktree**: the original folder with the .git directory.
- **Linked worktree**: an added folder that shares the same history.
- **Branch lock**: one branch can be checked out in only one worktree at a time.
- **prune**: clean up records of worktree folders that were deleted.

## One repository, many checkouts

`git worktree add <path> <branch>` creates another working directory attached to the **same** `.git` object
database and refs. Each worktree has its own HEAD, index and working files; objects, branches, tags, config and
stashes are shared. A branch can be checked out in only one worktree at a time.

Uses: fix a production bug without stashing your half-finished feature; run a long test suite on one branch while
coding on another; review a PR locally; give each parallel coding agent its own directory.

```bash run
git init -q -b main app; cd app
echo v1 > app.txt; git add app.txt; git commit -qm base
git switch -q -c feature; echo "half-done" >> app.txt          # uncommitted feature work
git worktree add -q -b hotfix ../app-hotfix main
cd ../app-hotfix
echo "fix" > fix.txt; git add fix.txt; git commit -qm "fix: prod bug"
cd ../app
git status --short                                              # feature work untouched
git log -1 --format=%s hotfix                                   # the hotfix commit is visible here (shared refs)
git worktree list --porcelain | grep -c '^worktree '
git switch -q hotfix 2>/dev/null || echo "hotfix is already checked out in another worktree"
git worktree remove ../app-hotfix
git worktree list --porcelain | grep -c '^worktree '
```

## Rules and pitfalls

* `.git` in a linked worktree is a *file* pointing to `<main>/.git/worktrees/<name>`.
* Deleting the directory by hand leaves stale metadata: `git worktree prune`. `git worktree lock` protects
  worktrees on removable drives.
* Per-worktree config needs `extensions.worktreeConfig=true` and `git config --worktree`.
* Each worktree needs its own `node_modules`/build output; that disk cost is the main downside.
* `git worktree add --detach ../review origin/pr-branch` for a throwaway review checkout.

## Exercise

In repo `r` (commit `base` on main), add a worktree at `../r-docs` on a **new** branch `docs`, commit `docs: readme`
there, then from `r` print the subject of `docs`'s tip and the number of worktrees.

```bash exercise id=worktree
git init -q -b main r; cd r
echo base > f; git add f; git commit -qm base
# TODO
```

```text expect id=worktree
docs: readme
2
```

```bash solution id=worktree
git init -q -b main r; cd r
echo base > f; git add f; git commit -qm base
git worktree add -q -b docs ../r-docs
(cd ../r-docs && echo readme > README && git add README && git commit -qm "docs: readme")
git log -1 --format=%s docs
git worktree list --porcelain | grep -c '^worktree '
```

## Interview check

**Q: Worktree vs a second clone?**
> A worktree shares objects and refs, so it is instant, uses little disk for history, and branches/commits are immediately visible in both. A second clone duplicates everything and needs push/fetch to share.

**Q: Worktree vs stash for an urgent fix?**
> Stash forces you to put work away and restore it later (and can conflict). A worktree leaves your current directory untouched, including build state and running dev servers.

**Q: Why can't the same branch be checked out in two worktrees?**
> Committing in one would move the branch under the other's feet, leaving its index and files inconsistent with HEAD. Git refuses (unless forced).

**Q: How do you clean up a worktree whose folder you deleted?**
> `git worktree prune` removes the stale administrative entry; `git worktree remove` is the normal way.

**Q: What is shared between worktrees?**
> Object database, refs (branches, tags, remote-tracking), most config, hooks, stashes. Per-worktree: HEAD, index, working files, some refs like `refs/bisect` and per-worktree config.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
