---
title: Undoing local changes - restore, switch and amend
description: Why checkout was split into switch and restore, discarding and unstaging changes, restoring from any commit, and amending the last commit safely.
minutes: 13
objectives:
  - Use git restore for working tree and index, with --source
  - Use git switch for branches and know the old checkout equivalents
  - Amend the last commit and explain when that is unsafe
---

## Explain it like I'm 10

This lesson is about undoing small local mistakes: throwing away an edit, taking a file out of the staging area, moving to another branch, and fixing the last commit you made.

Git used to have one command, checkout, that did all of these jobs, like one remote control button that both changes the channel and turns off the TV. That was confusing, so Git added two clearer buttons: switch (change branch) and restore (put files back).

Tiny example: you mess up notes.txt. "git restore notes.txt" brings back the last saved version. You staged it by mistake: "git restore --staged notes.txt". You forgot a file in your last commit: add it, then "git commit --amend" rewrites that commit to include it.

Where the picture stops working: amend does not edit the old commit; it makes a new one with a new id, so do not amend a commit others already have.

Words to know:
- **restore**: put a file back to its version in the index or a commit.
- **switch**: move to another branch.
- **Unstage**: remove a change from the index but keep it in the file.
- **Amend**: replace the last commit with a corrected one.

## checkout did too much

`git checkout` both switched branches and overwrote files, so `git checkout name` meant different things depending
on whether `name` was a branch or a file. Git 2.23 split it:

| Goal | New | Old |
|---|---|---|
| switch branch | `git switch dev` | `git checkout dev` |
| create and switch | `git switch -c feat` | `git checkout -b feat` |
| detach at a commit | `git switch --detach v1.0` | `git checkout v1.0` |
| discard worktree changes | `git restore file` | `git checkout -- file` |
| unstage | `git restore --staged file` | `git reset HEAD file` |
| take a file from another commit | `git restore --source=HEAD~2 file` | `git checkout HEAD~2 -- file` |

`restore` defaults: without flags it writes the **working tree from the index**; `--staged` writes the **index from
HEAD**; `--source=<rev>` changes the origin; `-SW` does both index and worktree.

```bash run
git init -q -b main
echo v1 > app.txt; git add -A; git commit -qm v1
echo v2 > app.txt; git commit -qam v2
echo junk > app.txt
git restore app.txt;               cat app.txt          # discard worktree change -> v2
echo staged > app.txt; git add app.txt
git restore --staged app.txt;      git status --short   # unstaged, worktree still "staged"
git restore app.txt
git restore --source=HEAD~1 app.txt; cat app.txt; git status --short   # old version, as a modification
git restore -SW --source=HEAD app.txt; git status --short | wc -l | tr -d ' '
```

`git restore` on unstaged work **deletes it irrecoverably** (it was never stored as an object). The reflog cannot
help. If unsure, `git stash` first.

## switch and uncommitted changes

Switching branches carries uncommitted changes along if they do not conflict with the target branch; otherwise Git
refuses. `git switch -m` tries a merge; `--discard-changes` throws them away.

## Amend

`git commit --amend` replaces the tip commit with a new one (new id) using the current index and, optionally, a new
message. `--no-edit` keeps the message; `--reset-author` refreshes authorship.

```bash run
git init -q -b main
mk "add parser"
echo "forgotten test" > test.txt; git add test.txt
git commit -q --amend --no-edit
git log --format=%s; git show --name-only --format= HEAD | sort
git commit -q --amend -m "feat: add parser with tests"
git log --format=%s
git rev-list --count HEAD
```

Only amend commits **you have not pushed** (or that nobody else has based work on). If you already pushed, amending
forces a `push --force-with-lease`, rewriting what teammates may have fetched.

## Exercise

`config.txt` was committed as `v1`, then committed as `v2`. Now it has an unwanted uncommitted edit, and a new file
`extra.txt` is staged. Unstage `extra.txt`, restore `config.txt` to the version from the **first** commit, and print
`git status --short` and the file content.

```bash exercise id=restore
git init -q -b main
echo v1 > config.txt; git add -A; git commit -qm v1
echo v2 > config.txt; git commit -qam v2
echo bad > config.txt; echo x > extra.txt; git add extra.txt
# TODO
git status --short
cat config.txt
```

```text expect id=restore
 M config.txt
?? extra.txt
v1
```

```bash solution id=restore
git init -q -b main
echo v1 > config.txt; git add -A; git commit -qm v1
echo v2 > config.txt; git commit -qam v2
echo bad > config.txt; echo x > extra.txt; git add extra.txt
git restore --staged extra.txt
git restore --source=HEAD~1 config.txt
git status --short
cat config.txt
```

## Interview check

**Q: Why were `git switch` and `git restore` introduced?**
> `checkout` overloaded two unrelated jobs (moving HEAD and overwriting files), with ambiguous syntax and an easy way to destroy work. `switch` only changes branches; `restore` only changes files, with explicit `--staged`/`--worktree`/`--source`.

**Q: How do you unstage a file?**
> `git restore --staged file` (or the older `git reset file`). The working tree copy is untouched.

**Q: Can you recover changes discarded with `git restore`?**
> Not via Git if they were never staged or committed: no object was written. If they were staged, the blob exists and `git fsck --lost-found` can find dangling blobs. Your editor's local history is the last resort.

**Q: What does `git commit --amend` actually do?**
> Creates a new commit with the tip's parents, the current index as tree, and the given message, then moves the branch to it. The old commit still exists (reachable via reflog) until gc.

**Q: When is amending dangerous?**
> When the commit is already shared. Others' clones still have the old id; you must force-push and they must reconcile. Rule: amend and rebase freely before you push, not after (unless the branch is yours alone and you use `--force-with-lease`).

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
