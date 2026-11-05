---
title: Blame and line history
description: git blame with -L, -w, -M and -C, ignoring formatting commits with .git-blame-ignore-revs, log -L for a function's history, and using blame well in code review.
minutes: 12
objectives:
  - Find who last changed a line and why
  - Look through formatting commits and moved code
  - Trace a function or range over time with log -L
---

## Explain it like I'm 10

Blame shows, for each line of a file, which commit last changed it, who made it and when. It is for understanding why code is the way it is, not for pointing fingers.

Think of a shared class poster where each sticker has a tiny name tag and date. If you wonder "why is this sticker here?", you read its tag and ask that person, or read the note they left.

Tiny example: line 12 of price.js says "discount = 0.1". "git blame -L 10,15 price.js" shows that commit 9ab3 by Raj changed it in March, with the message "reduce discount after audit". Now you know why.

Words to know:
- **Blame**: show the last commit that touched each line.
- **-L**: look only at a range of lines or a function.
- **-w**: ignore whitespace-only changes.
- **-M / -C**: follow lines moved inside a file / copied from other files.
- **.git-blame-ignore-revs**: a list of formatting-only commits to skip over.
- **log -L**: show the full change history of a range of lines or a function.

## blame

`git blame file` annotates each line with the last commit that changed it. It answers "which commit, which PR,
which reasoning", not "whose fault": treat it as archaeology.

```bash run
git init -q -b main
printf 'def total(a, b):\n    return a + b\n' > calc.py; git add calc.py; git commit -qm "add total"
GIT_AUTHOR_NAME=Bob git commit -q --allow-empty -m "noop"
sed -i 's/return a + b/return round(a + b, 2)/' calc.py; GIT_AUTHOR_NAME=Bob git commit -qam "round totals"
git blame --line-porcelain calc.py | awk '/^author /{a=substr($0,8)} /^summary /{s=substr($0,9)} /^\t/{print a " | " s " |" substr($0,2)}'
echo "--- only line 2:"
git blame -L 2,2 --porcelain calc.py | sed -n 's/^summary //p'
```

## Options that matter

| Option | Effect |
|---|---|
| `-L 10,20` / `-L :funcname` | a line range or a function |
| `-w` | ignore whitespace-only changes |
| `-M` | detect lines moved within the file |
| `-C` (`-C -C -C`) | detect lines moved or copied from other files (in the same commit, or any commit) |
| `--ignore-rev <id>` / `--ignore-revs-file .git-blame-ignore-revs` | skip formatting commits |
| `<rev> -- file` | blame as of an older revision (step past a commit: `git blame <id>^ -- file`) |

`.git-blame-ignore-revs` lists commit ids of mass reformatting (Prettier, Black). Configure it once with
`git config blame.ignoreRevsFile .git-blame-ignore-revs`; GitHub's blame view honours the file automatically.

```bash run
git init -q -b main
printf 'x=1\ny=2\n' > a.py; git add a.py; git commit -qm "logic"
printf 'x = 1\ny = 2\n' > a.py; git commit -qam "style: format"
git blame --porcelain a.py | sed -n 's/^summary //p' | sort -u
git rev-parse HEAD > .git-blame-ignore-revs
git blame --ignore-revs-file .git-blame-ignore-revs --porcelain a.py | sed -n 's/^summary //p' | sort -u
```

## log -L: a function's life story

`git log -L :total:calc.py` shows every commit that changed the `total` function, with the diff restricted to it.
`git log -L 5,12:file` does the same for a line range. Combined with the pickaxe (`-S`) it answers most "why is
this code like this?" questions without asking anyone.

```bash run
git init -q -b main
printf 'def f():\n    return 1\n\ndef g():\n    return 2\n' > m.py; git add m.py; git commit -qm "add f and g"
sed -i 's/return 2/return 3/' m.py; git commit -qam "change g"
sed -i 's/return 1/return 10/' m.py; git commit -qam "change f"
git log -L :g:m.py --format=%s | grep -E '^(add|change)'
```

## Exercise

`server.cfg` got `port=80` in `initial config`, then a whitespace-only reformat in `style: reformat`
(`port = 80`), then `timeout=5` added in `add timeout`. Print, for each line, the commit summary that blame reports
**while ignoring whitespace changes** (one per line, in file order).

```bash exercise id=blame-w
git init -q -b main
echo "port=80" > server.cfg; git add server.cfg; git commit -qm "initial config"
echo "port =80" > server.cfg; git commit -qam "style: reformat"
echo "timeout=5" >> server.cfg; git commit -qam "add timeout"
# TODO: git blame -w --porcelain ... | extract summaries
```

```text expect id=blame-w
initial config
add timeout
```

```bash solution id=blame-w
git init -q -b main
echo "port=80" > server.cfg; git add server.cfg; git commit -qm "initial config"
echo "port =80" > server.cfg; git commit -qam "style: reformat"
echo "timeout=5" >> server.cfg; git commit -qam "add timeout"
git blame -w --line-porcelain server.cfg | sed -n 's/^summary //p'
```

## Interview check

**Q: How do you keep a big reformat from ruining blame?**
> Do it in its own commit, add that commit's id to `.git-blame-ignore-revs`, and set `blame.ignoreRevsFile`. GitHub uses the file automatically.

**Q: Blame shows a refactor commit that only moved the function. How do you see the original author?**
> `git blame -M` for moves within the file, `-C` (repeat up to three times) for moves and copies across files, or blame the parent: `git blame <refactor>^ -- oldpath`.

**Q: How do you find every change to one function?**
> `git log -L :functionName:path/to/file` (uses the language's funcname regex, configurable through `.gitattributes` diff drivers).

**Q: What is `--porcelain` for?**
> Stable, machine-readable output (commit id, author, summary and filename per group); `--line-porcelain` repeats the headers for every line. Use it in scripts instead of parsing human output.

**Q: Is blame useful in code review culture?**
> As context (link the PR, read the reasoning), yes. As a way to assign fault, no; healthy teams treat bugs as process gaps and fix the tests or review checklist.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
