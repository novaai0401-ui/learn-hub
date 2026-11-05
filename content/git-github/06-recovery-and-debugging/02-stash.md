---
title: Stash
description: What a stash really is (commits on refs/stash), push with messages and paths, untracked and staged-only stashes, apply vs pop, conflicts, stash branch, and alternatives like worktrees.
minutes: 12
objectives:
  - Stash and restore work, including untracked files
  - Explain the stash's commit structure and recover a dropped stash
  - Know when a WIP commit or a worktree is better
---

## Explain it like I'm 10

Stash puts your unfinished changes in a safe side pocket so your folder becomes clean, then lets you take them back out later. It is handy when you must quickly switch to something else.

Imagine you are building a puzzle on the dining table and dinner is ready. You slide the half-done puzzle onto a tray and put it on the shelf. After dinner you bring the tray back. Inside, Git stores that tray as special commits.

Tiny example: halfway through a feature, a bug report arrives. "git stash push -m 'half login'" cleans your folder. You fix the bug, commit, then "git stash pop" brings your half login back.

Words to know:
- **Stash**: saved, uncommitted changes kept on a special ref.
- **refs/stash**: the ref where stashes live.
- **push -m**: stash with a message to remember what it is.
- **-u (untracked)**: include new files Git is not tracking.
- **apply vs pop**: bring changes back and keep the stash / and delete it.
- **stash branch**: make a new branch from a stash.
- **Worktree**: a second checkout folder, often a better choice than stashing.

## What a stash is

`git stash push` saves your uncommitted changes and resets to a clean HEAD. Internally it creates a commit `W`
(working tree state) whose parents are HEAD and a commit `I` (index state), plus a third parent `U` for untracked
files with `-u`. `refs/stash` points at the newest; older ones live in the stash ref's **reflog** (`stash@{1}`...).

```bash run
git init -q -b main
echo v1 > app.txt; git add app.txt; git commit -qm base
echo "half-done" >> app.txt; echo new > scratch.txt
git stash push -q -u -m "wip: refactor"
echo "clean? $(git status --short | wc -l | tr -d ' ') changes"
git stash list --format='%gd %gs'
git log -1 --format='parents: %p' stash@{0} | awk '{print $1, NF-1}'
git stash pop -q
git status --short
```

## Commands

| Command | Effect |
|---|---|
| `git stash push -m msg [-- paths]` | stash (only those paths if given) |
| `-u` / `--include-untracked`, `-a` / `--all` | also untracked / also ignored files |
| `--staged` (2.35+) | stash only what is staged |
| `--keep-index` | stash, but leave the staged changes in place (test exactly what you will commit) |
| `git stash list`, `show -p stash@{1}` | inspect |
| `git stash apply [stash@{n}]` | reapply, keep the stash |
| `git stash pop` | apply, then drop if it applied cleanly |
| `git stash drop`, `clear` | delete one / all |
| `git stash branch name [stash]` | new branch at the stash's base commit, apply, drop |

`pop` that hits a conflict keeps the stash (so nothing is lost); resolve, then `git stash drop`.

```bash run
git init -q -b main
echo "color=blue" > cfg; git add cfg; git commit -qm base
echo "color=red" > cfg; git stash push -q -m red
echo "color=green" > cfg; git commit -qam green
git stash pop >/dev/null 2>&1 || echo "conflict, stash kept: $(git stash list | wc -l | tr -d ' ')"
git checkout -q --theirs cfg; git restore -q --staged cfg 2>/dev/null; cat cfg
git stash drop -q
```

## Recovering a dropped stash

A dropped or cleared stash is an unreachable commit. `git fsck --unreachable | grep commit` lists candidates;
`git show <id>` to inspect; `git stash apply <id>` to restore.

## Better alternatives

Stashes are easy to forget (they do not show in `git status`) and are not shared. For anything longer than a quick
context switch, commit a `wip:` commit on a branch (amend or fixup later), or use `git worktree add` to work on the
other task in a separate directory without touching your current one (module 8).

## Exercise

You have a staged change to `a.txt` and an unstaged change to `b.txt`. Stash **only the staged** change, print
`git status --short`, then restore it with pop and print the status again.

```bash exercise id=stash-staged
git init -q -b main
echo 1 > a.txt; echo 1 > b.txt; git add -A; git commit -qm base
echo 2 >> a.txt; git add a.txt; echo 2 >> b.txt
# TODO
```

```text expect id=stash-staged
 M b.txt
M  a.txt
 M b.txt
```

```bash solution id=stash-staged
git init -q -b main
echo 1 > a.txt; echo 1 > b.txt; git add -A; git commit -qm base
echo 2 >> a.txt; git add a.txt; echo 2 >> b.txt
git stash push -q --staged
git status --short
git stash pop -q --index
git status --short
```

## Interview check

**Q: What is a stash internally?**
> A merge-like commit on `refs/stash` whose parents are HEAD, a commit of the index, and optionally a commit of untracked files. The list of stashes is the reflog of `refs/stash`.

**Q: Apply vs pop?**
> Both reapply the changes. Pop also drops the stash, but only if it applied without conflicts. Apply keeps it, useful to apply the same stash on several branches.

**Q: Why might `git stash` "lose" a new file?**
> It does not, by default it ignores untracked files: they stay in the working tree. Use `-u` to include them (or `-a` for ignored ones as well).

**Q: How do you stash only some files?**
> `git stash push -- path1 path2` (pathspec), `--staged` for staged changes only, or `-p` to choose hunks.

**Q: How do you get a dropped stash back?**
> Find the unreachable commit with `git fsck --unreachable | grep commit` (or the terminal output, which printed its id on drop), then `git stash apply <id>` or `git branch recovered <id>`.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
