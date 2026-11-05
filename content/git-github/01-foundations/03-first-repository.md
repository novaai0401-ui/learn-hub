---
title: Your first repository
description: init, clone, the three areas (working tree, index, repository), add, commit, status, diff and log, and the file lifecycle.
minutes: 15
objectives:
  - Describe the working tree, staging area and repository
  - Use add, commit, status, diff and log fluently
  - Read the short status format
---

## Explain it like I'm 10

This lesson makes your first repository and shows the three places your work lives in Git: the files you are editing, a waiting area for the changes you picked, and the permanent history.

Imagine packing a lunchbox. Your kitchen counter is where you make food (working tree). The open lunchbox is where you put the things you have chosen to pack (the index, also called staging area). Closing the lid and putting a dated sticker on it is a commit: that lunch is now saved in history.

Tiny example: you write hello.txt. "git add hello.txt" puts it in the lunchbox. "git commit" closes the lid with the note "add greeting". "git status" tells you what is on the counter versus in the box, "git diff" shows exact changes, and "git log" lists all past lunches.

Words to know:
- **init**: start a brand new, empty repository in a folder.
- **clone**: copy an existing repository, history and all.
- **Working tree**: the real files on your disk you edit.
- **Index / staging area**: the list of changes chosen for the next commit.
- **Commit message**: a short note saying what changed and why.
- **Untracked file**: a file Git sees but has never been told to save.

## The three areas

```text
working tree  --git add-->  index (staging area)  --git commit-->  repository (.git/objects)
     ^                                                                    |
     +----------------------- git restore / git switch -------------------+
```

* **Working tree**: the files you edit.
* **Index**: the *proposed next commit*, a sorted list of (path, mode, blob id). Staging writes to it.
* **Repository**: the object database plus refs, in `.git/`.

`git init` creates `.git/`. `git clone <url>` creates `.git/`, copies all objects, creates remote-tracking branches
(`origin/main`) and checks out the default branch.

## File lifecycle and `status --short`

A path is **untracked**, or tracked and **unmodified / modified / staged**. Short format has two columns:
left = index vs HEAD, right = working tree vs index.

| Code | Meaning |
|---|---|
| `??` | untracked |
| `A ` | added to the index |
| ` M` | modified, not staged |
| `M ` | modified and staged |
| `MM` | staged, then modified again |
| ` D` / `D ` | deleted (unstaged / staged) |
| `R ` | renamed (staged) |

```bash run
git init -q -b main
echo "hello" > a.txt; echo "temp" > b.txt
git status --short
git add a.txt
git status --short
git commit -qm "add a"
echo "more" >> a.txt
git status --short
git add a.txt; echo "again" >> a.txt
git status --short
echo "--- unstaged diff (worktree vs index):"; git diff --name-only
echo "--- staged diff (index vs HEAD):"; git diff --cached --name-only
```

`git diff` = working tree vs index. `git diff --staged` (alias `--cached`) = index vs HEAD.
`git diff HEAD` = working tree vs HEAD. Forgetting this is the classic reason a change "went missing" from a commit:
an older version was staged.

## log

```bash run
git init -q -b main
mk "feat: add login"; mk "fix: typo"; mk "docs: readme" README.md
git log --format='%s'
echo "---"; git log --format='%an | %s' -n 2
echo "---"; git log --format=%s -- README.md
echo "---"; git log --name-only --format=%s -1
```

Useful flags: `--oneline`, `--graph --all`, `-p` (patch), `--stat`, `-n 5`, `--author=`, `--grep=`, `--since=`,
`-- path` (only commits touching a path), `--follow` (follow one file across renames).

## Commit messages

Imperative subject under about 50 characters, blank line, body that explains *why*. Many teams use Conventional
Commits (`feat:`, `fix:`, `chore:`, `feat!:` for breaking) to drive changelogs and semantic versioning.

## Exercise

Create `a.txt` and `b.txt` and commit them as `init`. Then modify and stage `a.txt`, modify `b.txt` without staging,
and create an untracked `c.txt`. Print `git status --short`, then the file names in the staged diff only.

```bash exercise id=status-codes
git init -q -b main
# TODO
```

```text expect id=status-codes
M  a.txt
 M b.txt
?? c.txt
a.txt
```

```bash solution id=status-codes
git init -q -b main
echo 1 > a.txt; echo 1 > b.txt; git add -A; git commit -qm init
echo 2 >> a.txt; git add a.txt
echo 2 >> b.txt
touch c.txt
git status --short
git diff --cached --name-only
```

## Interview check

**Q: What is the staging area for? Why not commit the working tree directly?**
> It lets you craft a commit: stage part of your changes (`git add -p`), review exactly what will be committed (`git diff --staged`), and split work into logical commits. Technically it also caches file stat data, which keeps `status` fast on big trees.

**Q: Difference between `git diff`, `git diff --staged` and `git diff HEAD`?**
> Worktree vs index; index vs HEAD; worktree vs HEAD.

**Q: What does `git commit -a` do, and what does it miss?**
> It stages modifications and deletions of *tracked* files, then commits. It does not add untracked files.

**Q: What does `MM` mean in `git status --short`?**
> The file has staged changes (left M) and further unstaged changes (right M). Committing now records only the staged version.

**Q: What does `git clone` actually do?**
> Initialises `.git`, adds remote `origin` with fetch refspec `+refs/heads/*:refs/remotes/origin/*`, fetches all objects and refs, creates a local branch for the remote's default branch with upstream tracking, and checks it out.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
