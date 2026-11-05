---
title: .gitignore and friends
description: Ignore pattern rules, negation and directory traps, check-ignore -v, global and per-repo excludes, untracking files that were already committed, and git clean.
minutes: 12
objectives:
  - Write correct .gitignore patterns including negation
  - Debug ignores with git check-ignore -v
  - Stop tracking a committed file and clean untracked files safely
---

## Explain it like I'm 10

A .gitignore file is a list of things Git should pretend not to see, like build output, log files and secret settings, so they never get saved by accident.

Think of a "do not pack" list for a school trip: no pet hamster, no TV. When you pack quickly by grabbing everything, the list keeps those items out. But if the hamster is already in the bag, writing it on the list does not take it out; you must remove it yourself.

Tiny example: you add "node_modules/" and "*.log" to .gitignore. Now "git status" no longer shows those. But config.env was committed last week, so ignoring it does nothing until you run "git rm --cached config.env" to stop tracking it.

Words to know:
- **Ignore pattern**: a rule like "*.log" that matches file names to hide.
- **Negation**: a rule starting with "!" that un-ignores something.
- **check-ignore -v**: a command that tells you which rule ignored a file.
- **Exclude file**: a private ignore list for one repository or for your computer.
- **Tracked file**: a file Git is already saving in history.
- **git clean**: a command that deletes untracked files from your folder.

## Rules

| Pattern | Matches |
|---|---|
| `*.log` | any `.log` file at any depth |
| `/build` | `build` only at the root of this `.gitignore`'s directory |
| `build/` | directories named `build` anywhere (not a file named build) |
| `docs/*.md` | `.md` directly in `docs/` (a slash in the middle anchors the pattern) |
| `**/temp` | `temp` at any depth; `a/**/b` = zero or more directories |
| `!keep.log` | re-include (negation) |
| `\#file` | a literal leading `#` |

Precedence, lowest to highest: `core.excludesFile` (global, default `~/.config/git/ignore`), `.git/info/exclude`
(local, not shared), `.gitignore` files, deeper directories override shallower ones, and within a file the **last
matching line wins**.

The trap: **you cannot re-include a file if its parent directory is excluded**, because Git never looks inside an
ignored directory. Use `dir/*` + `!dir/keep` instead of `dir/` + `!dir/keep`.

```bash run
git init -q -b main
mkdir -p logs build src
touch app.log logs/keep.log logs/a.log build/out.js src/main.js debug.txt
cat > .gitignore <<'EOF'
*.log
!logs/keep.log
/build/
debug.txt
EOF
git status --short --untracked-files=all
echo "--- why is logs/a.log ignored?"
git check-ignore -v logs/a.log
echo "--- trap: ignoring the directory itself"
printf 'logs/\n!logs/keep.log\n' > .gitignore
git status --short --untracked-files=all | grep -c logs || true
```

`check-ignore -v` prints `source:line:pattern<TAB>path`: the fastest way to answer "why isn't my file showing up?".

## Ignoring does not untrack

`.gitignore` only affects **untracked** files. If `config.local` is already committed, adding it to `.gitignore`
does nothing. Remove it from the index (keeping it on disk), commit, and from then on it is ignored:

```bash run
git init -q -b main
echo secret=1 > config.local; echo code > app.js
git add -A; git commit -qm "oops, committed local config"
echo config.local > .gitignore
git rm -q --cached config.local
git add .gitignore; git commit -qm "stop tracking config.local"
git ls-files
ls config.local
```

If it was a real secret, removing it from the tip is not enough: it is still in history. Rotate the secret, then
rewrite history (filter-repo, module 8) if needed.

For a *tracked* file you want to change locally without committing, there are flags (`update-index
--skip-worktree`), but they are fragile; prefer a template file (`config.example`) plus an ignored local copy.

## git clean

`git clean` deletes untracked files. Always dry-run first: `-n` (list), `-d` (directories too), `-x` (also ignored
files), `-X` (only ignored files), `-f` to actually delete, `-i` interactive.

```bash run
git init -q -b main
echo '*.tmp' > .gitignore; git add .gitignore; git commit -qm init
touch a.tmp new.txt; mkdir junk; touch junk/x
git clean -nd
echo "--- with ignored files too:"
git clean -ndx
```

## Exercise

Ignore everything in `dist/` except `dist/README.md`, and ignore `*.env` files. Given the files created below, print
`git status --short --untracked-files=all`.

```bash exercise id=ignore-negation
git init -q -b main
mkdir dist; touch dist/app.js dist/README.md prod.env main.py
# TODO: write .gitignore
git status --short --untracked-files=all
```

```text expect id=ignore-negation
?? .gitignore
?? dist/README.md
?? main.py
```

```bash solution id=ignore-negation
git init -q -b main
mkdir dist; touch dist/app.js dist/README.md prod.env main.py
printf 'dist/*\n!dist/README.md\n*.env\n' > .gitignore
git status --short --untracked-files=all
```

## Interview check

**Q: You added a file to `.gitignore` but it still shows as modified. Why?**
> It is tracked. Ignore rules only apply to untracked paths. `git rm --cached <file>`, commit, and it stays ignored from then on (other clones will see it deleted on pull).

**Q: Why doesn't `!dir/keep.txt` work after `dir/`?**
> Git does not descend into an excluded directory, so nothing inside can be re-included. Use `dir/*` then `!dir/keep.txt`.

**Q: Where do OS or editor files like `.DS_Store` and `.idea/` belong?**
> In your global excludes file (`core.excludesFile`), not every project's `.gitignore`. Project `.gitignore` holds what the project generates (build output, dependencies, env files).

**Q: How do you find which rule ignores a file?**
> `git check-ignore -v path` shows the file, line and pattern. Add `--no-index` to test paths that are tracked.

**Q: Difference between `git clean -x` and `-X`?**
> `-x` removes untracked files including ignored ones; `-X` removes only ignored files (for example to wipe build output but keep new source files). Always run with `-n` first.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
