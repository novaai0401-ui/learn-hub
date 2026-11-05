---
title: Staging precisely and reading diffs
description: Partial staging with add -p, renames with git mv, diff options (stat, word-diff, whitespace, algorithms), and how rename detection actually works.
minutes: 14
objectives:
  - Stage hunks selectively with git add -p (and know that nearby edits merge into one hunk)
  - Read unified diff format and use --stat, --name-status, --word-diff
  - Explain rename detection by similarity
---

## Explain it like I'm 10

A diff shows exactly what changed between two versions, line by line. Staging precisely means choosing only some of your changes for the next commit, even only some lines in one file.

Imagine you tidied your room and also painted a picture. You want two separate photos for your parents: one of the tidy room, one of the painting. Partial staging lets you put just the tidy-room changes in the first commit and the painting in the second.

Tiny example: in app.js you fixed a bug on line 3 and added a debug print on line 20. "git add -p" asks about each chunk; you say yes to line 3 and no to line 20. The diff shows lines starting with minus for removed and plus for added.

Where the picture stops working: Git does not remember that you renamed a file. It notices afterwards that a removed file and a new file look very similar and guesses "rename".

Words to know:
- **Diff**: a listing of the differences between two versions.
- **Hunk**: one block of nearby changed lines in a diff.
- **add -p**: stage changes hunk by hunk, answering yes or no.
- **git mv**: move or rename a file and stage it.
- **Word diff**: a diff that highlights changed words instead of whole lines.
- **Rename detection**: Git comparing contents to guess that a file was renamed.

## Unified diff format

```text
diff --git a/app.txt b/app.txt
index 3b18e51..a3c2b0f 100644
--- a/app.txt
+++ b/app.txt
@@ -1,3 +1,3 @@      <- hunk: old start,count  new start,count
 line one            <- context
-line two            <- removed
+line 2              <- added
 line three
```

## Partial staging

`git add -p` walks each hunk and asks `y/n/s/e/q...` (`s` splits a hunk, `e` edits it). Answers can be piped, which
is how we run it here. Edits closer than about 6 lines (two sets of 3 context lines) merge into **one** hunk; split it with `s`. The point: commit *logical* changes, not "whatever I typed today".

```bash run
git init -q -b main
seq 1 12 > nums.txt; git add nums.txt; git commit -qm base
sed -i 's/^2$/two/; s/^11$/eleven/' nums.txt          # two far-apart edits = two hunks
printf 'y\nn\n' | git add -p nums.txt >/dev/null       # stage the first hunk only
echo "staged:";   git diff --cached -U0 | grep '^[-+][^-+]'
echo "unstaged:"; git diff -U0 | grep '^[-+][^-+]'
```

Related: `git add -N file` (intent to add, so a new file shows in `git diff`), `git restore -p` (discard hunks),
`git commit -p`.

## Useful diff views

```bash run
git init -q -b main
printf 'alpha beta gamma\nkeep\n' > words.txt; git add -A; git commit -qm base
printf 'alpha BETA gamma\nkeep   \n' > words.txt
git diff --stat | tail -1
git diff --word-diff=plain | sed -n '/@@/,$p' | sed 1d
echo "--- ignoring whitespace:"
git diff -w --name-only
git diff --ignore-space-at-eol --word-diff=plain | grep -c '\[-'
```

`--name-status` gives `M/A/D/R100` per file; `--check` flags whitespace errors (useful in hooks);
`diff.algorithm=histogram` gives more readable diffs for moved code; `--color-moved` highlights moved blocks.

## Renames are detected, not recorded

`git mv a b` is just `mv a b && git rm a && git add b`. Git sees a deleted path and an added path with similar
content and *reports* a rename if similarity is at least 50% (`-M50%`). Change a file too much while moving it and
the rename disappears from `log --follow` and `blame`. Advice: move in one commit, edit in the next.

```bash run
git init -q -b main
seq 1 20 > old.txt; git add -A; git commit -qm base
git mv old.txt new.txt
echo 21 >> new.txt; git add new.txt
git diff --cached --name-status -M | sed 's/R[0-9]*/R/'
git diff --cached --name-status --no-renames
```

## Exercise

`list.txt` holds lines 1 to 20 and is committed. Change line `3` to `three` and line `15` to `fifteen`. Stage only
the second change (answer `n` then `y`). Print the staged added lines, then the unstaged added lines (lines starting
with a single `+`).

```bash exercise id=add-patch
git init -q -b main
seq 1 20 > list.txt; git add list.txt; git commit -qm base
# TODO
```

```text expect id=add-patch
+fifteen
+three
```

```bash solution id=add-patch
git init -q -b main
seq 1 20 > list.txt; git add list.txt; git commit -qm base
sed -i 's/^3$/three/; s/^15$/fifteen/' list.txt
printf 'n\ny\n' | git add -p list.txt >/dev/null
git diff --cached | grep '^+[^+]'
git diff | grep '^+[^+]'
```

## Interview check

**Q: Does Git track renames?**
> No. It stores snapshots. Diff, log and blame infer renames by comparing deleted and added files for similarity (default 50%). `git mv` is a convenience, not metadata. Keep moves separate from big edits so detection works.

**Q: How do you commit only part of a file's changes?**
> `git add -p` (or `git commit -p`), splitting hunks with `s` or editing with `e`. GUIs and IDEs do the same thing through the index.

**Q: What does `git add -N` do?**
> Records an intent-to-add entry with no content, so a new file appears in `git diff` and `git add -p` can stage parts of it.

**Q: How do you review a diff that is mostly whitespace churn?**
> `git diff -w` (ignore all whitespace) or `--ignore-space-at-eol`, `--word-diff` for prose, and `--color-moved` for moved code. On GitHub, "Hide whitespace" in the PR view.

**Q: What does `@@ -1,3 +1,3 @@` mean?**
> The hunk covers 3 lines starting at line 1 in the old file and 3 lines starting at line 1 in the new file.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
