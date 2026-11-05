---
title: Why version control, and why Git won
description: What problem version control solves, centralized vs distributed systems, and the snapshot model that makes Git different from SVN.
minutes: 12
objectives:
  - Explain what version control gives a team beyond "backups"
  - Contrast centralized (SVN, Perforce) and distributed (Git, Mercurial) systems
  - Describe Git's snapshot model versus delta-based storage
---

## Explain it like I'm 10

Version control is a tool that remembers every saved version of a project, who changed what, and why. Without it, people email files around and end up with names like "final-v3-really-final", and nobody knows which copy is right.

Picture a class writing one storybook together. Instead of passing one notebook around, every student gets a full copy of the whole book plus its full history, and a librarian helps everyone combine their pages later. That is a distributed system like Git. The older way was one notebook kept at the teacher's desk that everyone had to visit: a centralized system.

Tiny example: Mia writes chapter 1 on Monday and Leo fixes a typo on Tuesday. Git keeps both moments as photos of the whole book, so you can go back to Monday's book at any time.

Words to know:
- **Repository**: the folder plus its entire saved history.
- **Commit**: one saved photo of the whole project at a moment.
- **Centralized**: one main server holds the history; you must reach it to save.
- **Distributed**: every person has a complete copy of the history.
- **Snapshot**: a full picture of all files, rather than a list of edits.
- **Delta**: just the difference between two versions.

## The problem

Without version control a team shares files by copying them: `report-final-v3-REALLY-final.docx`. You lose
**history** (what changed, when, by whom, why), **parallel work** (two people editing safely, then combining),
**reproducibility** (exactly which source built release 2.4.1?) and **undo** at any granularity.

A version control system (VCS) records a sequence of *versions* of a whole project, with metadata (author, time,
message, parent version), and gives you tools to compare, branch, merge and restore them.

## Three generations

| Generation | Examples | Model |
|---|---|---|
| Local | RCS, SCCS | One file at a time, locks, one machine |
| Centralized | CVS, Subversion, Perforce | One server holds history; clients check out a working copy; commit needs the network |
| Distributed | Git, Mercurial, Fossil | Every clone is a **full repository** with all history; commits are local; you exchange commits with peers |

Git was written by Linus Torvalds in April 2005 for Linux kernel development after the BitKeeper licence was
withdrawn. Its goals: speed, a simple data model, strong support for non-linear development (thousands of parallel
branches), fully distributed, and able to handle a project the size of the kernel. GitHub, GitLab, Bitbucket and
Azure DevOps are hosting services built on top of it.

## Snapshots, not deltas

SVN and many older systems store a file's **changes** (deltas) per revision. Git stores a **snapshot** of the whole
tree at every commit: each commit points at a complete picture of every file. Unchanged files are not copied; the
commit points at the same stored object again (content addressing, next module). Deltas still exist, but only as a
*storage optimisation* inside packfiles, invisible to the model.

Consequences interviewers like:

* Branching is creating a tiny file (a pointer). It is O(1), so branches are cheap and short-lived.
* Diffs are *computed* on demand by comparing two snapshots; they are not stored.
* Almost every operation is local, so `log`, `diff`, `blame` and `commit` are fast and work offline.
* Integrity: every object is named by a hash of its content, so corruption or tampering is detectable.

```bash run
git init -q -b main
echo "v1" > app.txt; echo "readme" > README
git add -A; git commit -qm "first snapshot"
echo "v2" > app.txt
git commit -qam "change app only"
echo "commits:"; git log --format=%s
echo "files in the latest snapshot:"; git ls-tree --name-only HEAD
echo "files changed by the last commit:"; git diff --name-only HEAD~1 HEAD
echo "README object shared by both snapshots:"
[ "$(git rev-parse HEAD:README)" = "$(git rev-parse HEAD~1:README)" ] && echo yes
```

The second commit is a *full* snapshot (two files), yet only `app.txt` differs; `README` is literally the same object.

## Exercise

Create a repository with three commits named `one`, `two`, `three` (each changing `notes.txt`), then print the
number of commits and the subjects oldest first.

```bash exercise id=three-commits
git init -q -b main
# TODO: three commits, then:
# git rev-list --count HEAD
# git log --reverse --format=%s
```

```text expect id=three-commits
3
one
two
three
```

```bash solution id=three-commits
git init -q -b main
for m in one two three; do echo "$m" >> notes.txt; git add notes.txt; git commit -qm "$m"; done
git rev-list --count HEAD
git log --reverse --format=%s
```

## Interview check

**Q: What is the core difference between centralized and distributed version control?**
> In a centralized VCS the server holds the only full history and clients hold a working copy, so committing, logging and branching need the server. In a DVCS every clone is a complete repository: commits are local, history is replicated, and collaboration is exchanging commits between repositories. The "central" server in Git (GitHub) is a convention, not a requirement.

**Q: Does Git store diffs?**
> Not in its model. Each commit points at a full tree snapshot; identical content is stored once because objects are content-addressed. Packfiles delta-compress objects for space, but that is an implementation detail, and delta bases are chosen by similarity, not by history order.

**Q: Why are Git branches cheap compared to SVN branches?**
> A Git branch is a ref, a file containing one commit id. Creating it copies nothing. In SVN a branch is a server-side copy of a directory: cheap to store, but heavyweight in workflow, and merge tracking came late.

**Q: What guarantees integrity in Git?**
> Every object id is a cryptographic hash of its type, size and content, and commits include the ids of their tree and parents. Changing any byte changes every id above it, like a Merkle tree, so history cannot be altered silently.

**Q: Name downsides of Git's model.**
> Large binary files bloat every clone (hence LFS); the full history is cloned by default (mitigated by shallow and partial clones); the UX has sharp edges (reset modes, detached HEAD); and there is no native file locking for unmergeable assets.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
