---
title: Patches, range-diff and git grep
description: The email-patch workflow (format-patch and am), comparing two versions of a rebased branch with range-diff, and searching the tree or any revision with git grep.
minutes: 14
objectives:
  - Export commits as patches and apply them with git am, keeping authorship
  - Review a force-pushed branch with git range-diff
  - Search tracked content in the working tree or any commit with git grep
---

## Explain it like I'm 10

This lesson covers three tools. Patches turn commits into text files you can email and apply elsewhere. Range-diff compares two versions of the same set of commits, like before and after a rebase. Git grep searches your code quickly, even in old versions.

Patches are like mailing recipe cards: you write each change on a card, and the receiver glues them into their own book. Range-diff is like comparing draft 1 and draft 2 of an essay, chapter by chapter, to see what you changed between drafts. Git grep is the "find" button for the whole repo.

Tiny example: "git format-patch -3" writes three .patch files; your friend runs "git am *.patch" to get the same commits. After you rebase a branch, "git range-diff old...new" shows that only commit 2 changed. "git grep -n TODO v1.0" finds every TODO in version 1.0.

Words to know:
- **Patch**: a text file describing a change.
- **format-patch / am**: make patch files from commits / apply them as commits.
- **range-diff**: compare two series of commits.
- **git grep**: search tracked files or any revision.

## Patches: format-patch and am

Before pull requests, and still in the Linux kernel and Git itself, changes travel as **email patches**.
`git format-patch <range>` writes one `.patch` file per commit (mbox format: `From`, `Subject: [PATCH n/m]`,
message, diff). `git am` ("apply mailbox") turns them back into **commits**, keeping the author, date and message.
Compare `git apply`, which only changes files and does not commit, and `git diff > x.patch`, which loses all metadata.

```bash
git format-patch origin/main            # one file per commit in origin/main..HEAD
git format-patch -3 --cover-letter -v2  # last 3 commits, a 0/3 cover letter, "[PATCH v2 n/3]"
git send-email *.patch                  # mail them (needs SMTP config)
git am -3 *.patch                       # apply as commits; -3 falls back to a three-way merge
git am --continue | --skip | --abort    # same conflict loop as rebase
git apply --check fix.patch             # dry run of a plain diff
```

```bash run
git init -q -b main
mk base
git switch -q -c feature; mk "feat: a" a.txt; GIT_AUTHOR_NAME=Grace mk "feat: b" b.txt
git format-patch -q -o ../patches main
ls ../patches
git switch -q main; mk "main: other" m.txt
git switch -q -c applied
git am -q ../patches/*.patch
git log --format='%s | author=%an' main..applied
```

The commits on `applied` are new (different parent, different id) but Grace is still the author of `feat: b`.

## range-diff: what changed between two versions of a branch?

After a reviewer comments, the author rebases and force-pushes. A plain `git diff old new` mixes in everything that
landed on main meanwhile. `git range-diff` pairs up the commits of the two versions (by patch similarity) and shows a
**diff of diffs**:

* `1: abc = 1: def` the commit is unchanged (only its id moved),
* `2: ... ! 2: ...` it changed, followed by the difference in message or patch,
* `<` / `>` a commit exists only in the old / only in the new version.

Forms: `git range-diff main old new`, `git range-diff old...new`, or `git range-diff @{u}@{1} @{u}` right after a
fetch. GitHub's "compare" link on a force-push event does something similar; `format-patch --range-diff` attaches
one to a v2 patch series.

```bash run
git init -q -b main
mk base
git switch -q -c feature; mk "feat: a" a.txt; mk "feat: b" b.txt
git branch v1
git switch -q main; mk "main: other" m.txt
git switch -q feature; git rebase -q main
git commit -q --amend -m "feat: b (renamed)"
git range-diff main v1 feature | grep -E '^[0-9]' | sed 's/[0-9a-f]\{7,\}/<id>/g' | tr -s ' '
```

`feat: a` is `=` (identical patch after the rebase), `feat: b` is `!` because its message changed.

## git grep

`git grep` searches **tracked** files (fast, uses the index, skips ignored and untracked files), and it can search any
revision without checking it out.

```bash
git grep -n "TODO"                      # line numbers
git grep -c "useEffect" -- '*.tsx'      # counts per file, with a pathspec
git grep "API_URL" v1.4.0               # search a tag's tree
git grep -e foo --and -e bar            # boolean combinations
git grep -p "return null" -- '*.py'     # show the enclosing function
git grep --untracked "debug"            # include untracked files too
```

```bash run
git init -q -b main
echo "TODO: retry" > net.txt; echo "ok" > ui.txt; git add -A; git commit -qm v1
echo "done" > net.txt; git commit -qam v2
echo "TODO: local only" > scratch.txt              # untracked
echo "--- tracked files now:";       git grep -n TODO || echo "(none)"
echo "--- in the previous commit:";  git grep -n TODO HEAD~1
echo "--- including untracked:";     git grep -n --untracked TODO
```

## Exercise

On `feature` (branched from `main` at `base`) make commits `feat: x` (file `x.txt`) and `feat: y` (file `y.txt`).
Export them as patches, then on a new branch `copy` created from `main` apply them with `git am`. Print the patch
file names, then `copy`'s history (subjects, newest first).

```bash exercise id=am-patches
git init -q -b main
mk base
# TODO
```

```text expect id=am-patches
0001-feat-x.patch
0002-feat-y.patch
feat: y
feat: x
base
```

```bash solution id=am-patches
git init -q -b main
mk base
git switch -q -c feature; mk "feat: x" x.txt; mk "feat: y" y.txt
git format-patch -q -o ../p main
ls ../p
git switch -q -c copy main
git am -q ../p/*.patch
git log --format=%s copy
```

Search with `git grep`: commit `a.txt` containing `password=1` and `b.txt` containing `ok`. Then remove the line
from `a.txt` and commit. Print the files matching `password` in the working tree (or `none`), then in `HEAD~1`.

```bash exercise id=grep-rev
git init -q -b main
# TODO
```

```text expect id=grep-rev
none
HEAD~1:a.txt
```

```bash solution id=grep-rev
git init -q -b main
echo password=1 > a.txt; echo ok > b.txt; git add -A; git commit -qm one
echo clean > a.txt; git commit -qam two
git grep -l password || echo none
git grep -l password HEAD~1
```

## Interview check

**Q: `git am` vs `git apply`?**
> `git am` applies mbox patches produced by `format-patch` as commits, preserving author, date and message, with a rebase-like continue/skip/abort loop (`-3` for three-way fallback). `git apply` applies a plain diff to the working tree (and with `--index` the index) without committing.

**Q: How do you review what changed after a colleague force-pushed their PR?**
> `git range-diff old-tip...new-tip` (or `@{u}@{1} @{u}` after fetching). It matches commits between the two versions and shows only the differences in each patch and message, ignoring changes that came from rebasing onto a newer main.

**Q: What do `=`, `!`, `<` and `>` mean in range-diff output?**
> Unchanged patch; changed patch (details follow); commit only in the old range (dropped); commit only in the new range (added).

**Q: Why use `git grep` instead of `grep -r`?**
> It searches only tracked content (no `node_modules`, build output or `.git`), is faster because it uses the index and can run in parallel, and can search any commit or tag without checking it out (`git grep foo v1.2.0`).

**Q: When would you still use the patch workflow today?**
> Contributing to projects that work by mailing list (Linux, Git, QEMU), moving commits between unrelated repositories without a shared remote, air-gapped environments, or attaching a reviewable series to a ticket. Inside a hosted platform, PRs replace it.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
