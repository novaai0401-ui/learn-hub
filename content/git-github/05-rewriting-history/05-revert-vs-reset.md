---
title: Revert vs reset (soft, mixed, hard)
description: The three reset modes and what each touches, reverting commits and merges safely on shared branches, reverting a revert, and choosing the right undo.
minutes: 16
objectives:
  - Predict what reset --soft, --mixed and --hard change
  - Revert normal commits and merge commits
  - Pick the right undo for local vs shared history
---

## Explain it like I'm 10

There are two big ways to undo a commit. Reset moves your branch pointer backwards, as if later commits never happened on that branch. Revert keeps history and adds a new commit that does the exact opposite of the bad one.

Think of a diary. Reset is tearing out the last pages. Revert is writing a new entry: "Ignore what I said yesterday; here is the correction." Tearing pages is fine in your private diary, but in a shared class diary others may already have read them, so you write a correction instead.

Tiny example: main is A-B-C and C was a mistake. "git reset --hard B" makes main end at B and discards C's changes in your files. "git revert C" makes A-B-C-D where D undoes C.

Words to know:
- **reset --soft**: move the branch; keep changes staged.
- **reset --mixed**: move the branch; keep changes in files but unstaged (the default).
- **reset --hard**: move the branch and overwrite files, losing uncommitted edits.
- **Revert**: a new commit that cancels an earlier one.
- **Shared branch**: a branch others have pulled, where rewriting hurts.
- **Revert a merge (-m)**: undo a merge by choosing which parent is the main line.

## reset moves the branch

`git reset <commit>` moves the **current branch** (not just HEAD) to `<commit>`, then optionally updates the index
and working tree:

| Mode | Branch/HEAD | Index | Working tree | Typical use |
|---|---|---|---|---|
| `--soft` | moved | kept | kept | squash the last N commits into one, redo a commit |
| `--mixed` (default) | moved | reset to commit | kept | unstage; undo commits but keep changes as unstaged edits |
| `--hard` | moved | reset | **reset (uncommitted work lost)** | throw everything away, match a commit exactly |
| `--keep` | moved | reset | kept where safe, refuses otherwise | safer hard reset |

```bash run
git init -q -b main
echo one > notes.txt; git add notes.txt; git commit -qm one
echo two >> notes.txt; git commit -qam two
echo three >> notes.txt; git commit -qam three
for mode in soft mixed hard; do
  git reset -q --$mode HEAD~2
  echo "$mode: commits=$(git rev-list --count HEAD) staged=$(git diff --cached --name-only | wc -l | tr -d ' ') unstaged=$(git diff --name-only | wc -l | tr -d ' ') lines=$(wc -l < notes.txt | tr -d ' ')"
  git reset -q --hard ORIG_HEAD          # back to "three" for the next mode
done
```

* soft: the two commits' changes are still **staged**: `git commit` now creates one combined commit.
* mixed: the changes are in the working tree, unstaged.
* hard: the file is back to one line; the commits are only reachable from the reflog.

`git reset <path>` (with a path) is different: it only copies the path from HEAD into the index (unstage), the same
as `git restore --staged <path>`.

## revert adds an inverse commit

`git revert <commit>` creates a **new** commit that undoes that commit's changes. History is not rewritten, so it is
the right tool on shared branches (`main`, release branches). `git revert --no-commit A B C` stages several
reverts so you can commit them as one; `git revert A..B` reverts a range.

```bash run
git init -q -b main
mk "feat: a" a.txt; mk "feat: b (buggy)" b.txt; mk "feat: c" c.txt
git revert --no-edit HEAD~1 >/dev/null
git log --format=%s
ls
```

## Reverting a merge

A merge has two parents, so you must say which side is the mainline: `git revert -m 1 <merge>` undoes everything the
merged branch brought in. The trap: Git still considers that branch merged. Merging it again later brings in only
**new** commits; to bring the original changes back you must **revert the revert**.

```bash run
git init -q -b main
mk base
git switch -q -c feature; mk "feature work" f.txt; git switch -q main
git merge -q --no-ff --no-edit feature
git revert -m 1 --no-edit HEAD >/dev/null
ls f.txt 2>/dev/null || echo "f.txt removed by the revert"
git merge --no-edit feature 2>&1 | head -1
git revert --no-edit HEAD >/dev/null          # revert the revert (Git 2.43+ titles it Reapply "...")
ls f.txt
git log --format=%s
```

## Choosing an undo

| Situation | Use |
|---|---|
| Unstaged edits in a file | `git restore file` |
| Staged by mistake | `git restore --staged file` |
| Last commit wrong, not pushed | `git commit --amend` or `git reset --soft HEAD~` |
| Several local commits are junk | `git reset --hard <good>` (or `--keep`) |
| A pushed commit on a shared branch is bad | `git revert <commit>` |
| A merged PR must be backed out | `git revert -m 1 <merge>` (GitHub's Revert button opens a PR doing this) |
| "I reset too far" | `git reflog`, then `git reset --hard HEAD@{n}` |

## Exercise

Make commits `one`, `two`, `three`. Combine `two` and `three` into one commit called `two+three` using reset. Print
the history and the content line count of `notes.txt`.

```bash exercise id=soft-squash
git init -q -b main
mk one; mk two; mk three
# TODO
```

```text expect id=soft-squash
two+three
one
3
```

```bash solution id=soft-squash
git init -q -b main
mk one; mk two; mk three
git reset -q --soft HEAD~2
git commit -qm "two+three"
git log --format=%s
wc -l < notes.txt | tr -d ' '
```

A bad commit `feat: broken` is on shared `main` between `feat: ok` and `docs`. Undo it without rewriting history.
Print the history and the list of files.

```bash exercise id=revert
git init -q -b main
mk "feat: ok" ok.txt; mk "feat: broken" broken.txt; mk "docs" README
# TODO
```

```text expect id=revert
Revert "feat: broken"
docs
feat: broken
feat: ok
README
ok.txt
```

```bash solution id=revert
git init -q -b main
mk "feat: ok" ok.txt; mk "feat: broken" broken.txt; mk "docs" README
git revert --no-edit HEAD~1 >/dev/null
git log --format=%s
ls
```

## Interview check

**Q: Difference between reset soft, mixed and hard?**
> All move the branch. Soft keeps index and working tree (changes staged). Mixed resets the index (changes unstaged). Hard resets index and working tree (uncommitted changes lost).

**Q: Revert or reset to undo a pushed commit?**
> Revert. It adds a new commit and keeps history intact for everyone. Reset rewrites the branch and requires a force-push that breaks collaborators.

**Q: You reverted a merged feature; now the fix is ready and you merge the branch again, but the old changes do not come back. Why?**
> The branch's original commits are already ancestors of main, so the new merge only brings commits made after it. Revert the revert commit first, then merge the new work.

**Q: Can you recover from `git reset --hard`?**
> Committed work, yes: the commits are in the reflog (`git reflog`, then `git reset --hard HEAD@{1}`). Uncommitted changes in the working tree, no (unless they were staged: then `git fsck --lost-found` finds the blobs).

**Q: What does `git reset HEAD~ --soft` followed by `git commit` achieve?**
> It squashes: the last commit is undone but its changes stay staged, so the next commit can include them plus more, with a new message. Same idea as `commit --amend`.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
