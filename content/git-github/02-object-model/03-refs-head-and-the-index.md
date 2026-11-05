---
title: Refs, HEAD and the index
description: Branches and tags as refs, HEAD as a symbolic ref, detached HEAD, packed-refs and reftable, and what the index really stores.
minutes: 15
objectives:
  - Explain refs, symbolic refs and detached HEAD
  - Read and write refs with plumbing (rev-parse, update-ref, symbolic-ref)
  - Describe the index file and its stages
---

## Explain it like I'm 10

Commit ids are long and hard to remember, so Git gives them friendly names called refs. A branch is a ref, a tag is a ref, and HEAD is the special name that means "where I am right now". The index is the file that records what your next commit will contain.

Think of bookmarks in a big book. "main" is a bookmark on page 42. HEAD is your finger, usually resting on a bookmark, so when you add a page the bookmark moves forward with you. If you put your finger directly on page 30 without a bookmark, that is "detached HEAD": new pages you add there have no bookmark and can get lost.

Tiny example: HEAD points to main, and main points to commit a1b2. You commit; main moves to c3d4, and HEAD still points to main.

Words to know:
- **Ref**: a name that stores a commit id.
- **Branch**: a ref that moves forward when you commit on it.
- **HEAD**: a pointer to the branch (or commit) you have checked out.
- **Symbolic ref**: a ref that points to another ref instead of an id.
- **Detached HEAD**: HEAD points straight at a commit, not at a branch.
- **packed-refs / reftable**: compact files that store many refs at once.
- **Index**: a list of paths, blob ids and file details for the next commit.

## Refs are names for object ids

Objects have unmemorable ids. **Refs** are human names stored under `.git/refs/`:

| Ref | Example | Moves when |
|---|---|---|
| branch | `refs/heads/main` | you commit on it, merge, reset |
| remote-tracking | `refs/remotes/origin/main` | you `fetch` |
| tag | `refs/tags/v1.0.0` | never (by convention) |
| notes, stash, others | `refs/stash`, `refs/notes/commits` | special commands |

A branch is literally a file with one id in it (or a line in `.git/packed-refs`, or an entry in a **reftable**, the
newer binary ref backend: `git init --ref-format=reftable`, planned as the default for Git 3.0).

## HEAD

`HEAD` is usually a **symbolic ref**: `.git/HEAD` contains `ref: refs/heads/main`. Committing writes the new commit,
then moves the branch HEAD points to. If HEAD contains an id directly, you are in **detached HEAD**: commits you
make are reachable only from HEAD and the reflog, and will be lost (eventually garbage-collected) if you switch away
without creating a branch.

```bash run
git init -q -b main
mk one; mk two
cat .git/HEAD
git symbolic-ref HEAD
git rev-parse --abbrev-ref HEAD
echo "--- refs as plumbing:"
git update-ref refs/heads/experiment HEAD~1        # create a branch by writing a ref
git for-each-ref --format='%(refname)' refs/heads
git log -1 --format=%s experiment
echo "--- detached:"
git switch -q --detach HEAD~1
git symbolic-ref -q HEAD || echo "HEAD is detached at: $(git log -1 --format=%s)"
mk "orphan work"
git switch -q main
git branch --contains HEAD@{1} 2>/dev/null | wc -l | tr -d ' '   # 0 branches contain the detached commit
echo "--- packed refs:"
git pack-refs --all
ls .git/refs/heads | wc -l | tr -d ' '
grep -c 'refs/heads/' .git/packed-refs
```

`HEAD@{1}` means "where HEAD was one move ago" (reflog syntax, module 6). After `pack-refs`, loose ref files move
into `packed-refs`; Git reads both transparently, which is why scripts should use `git rev-parse` / `for-each-ref`
rather than `cat .git/refs/...`.

## The index

`.git/index` is a binary file: a header (`DIRC`, version, entry count), then one entry per **path**, sorted, each with
stat data (ctime, mtime, size, inode...), mode, blob id, flags with a **stage number**, and the path. Extensions
cache tree ids (`TREE`), record conflicts being resolved (`REUC`), and more.

* Stage 0 = normal entry.
* Stages 1, 2, 3 = merge conflict: base, "ours", "theirs" versions of the same path.
* The stat data lets `git status` skip hashing files whose size and mtime have not changed.

```bash run
git init -q -b main
echo a > a.txt; mkdir d; echo b > d/b.txt
git add -A
git ls-files --stage | awk '{print $1, $3, $4}'     # mode, stage, path
head -c 4 .git/index; echo
git commit -qm base
git rm -q --cached a.txt          # remove from index only; file stays on disk
git status --short
```

## Exercise

Create commits `c1`, `c2`, `c3` on `main`. Using only `git update-ref`, create branch `old` pointing at the first
commit (`HEAD~2`). Print every branch name with its tip subject in the format `name: subject`.

```bash exercise id=update-ref
git init -q -b main
# TODO
# git for-each-ref --format='%(refname:short): %(contents:subject)' refs/heads
```

```text expect id=update-ref
main: c3
old: c1
```

```bash solution id=update-ref
git init -q -b main
mk c1; mk c2; mk c3
git update-ref refs/heads/old HEAD~2
git for-each-ref --format='%(refname:short): %(contents:subject)' refs/heads
```

## Interview check

**Q: What is HEAD?**
> A symbolic ref naming the current branch (`ref: refs/heads/main`), or a raw commit id when detached. It determines what `commit` advances and what the working tree is compared against.

**Q: What is detached HEAD and how do you get out of it safely?**
> HEAD points directly at a commit, for example after checking out a tag or a commit id, or during a rebase. To keep work done there, create a branch: `git switch -c rescue`. If you already switched away, find the commit with `git reflog` and branch from it.

**Q: What are stages 1, 2 and 3 in the index?**
> During a conflicted merge a path has up to three index entries: 1 = merge base, 2 = ours (HEAD), 3 = theirs. `git show :1:path` reads them. Resolving and `git add` collapses them to stage 0.

**Q: Why shouldn't scripts read `.git/refs/heads/main` directly?**
> The ref may be packed into `packed-refs`, or the repository may use the reftable backend, or the path may be a worktree's private ref. Use `git rev-parse`, `git for-each-ref`, `git update-ref` and `git symbolic-ref`.

**Q: What does the index cache, and why does it matter for performance?**
> Per-path stat data and blob ids, plus cached tree ids. `status` compares stat data first and only rehashes changed files, and `commit` can reuse cached subtrees. On huge repos, `core.fsmonitor`, `core.untrackedCache` and `index.skipHash`/split index reduce this cost further.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
