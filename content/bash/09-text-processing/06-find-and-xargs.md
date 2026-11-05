---
title: find and xargs
description: find's tests (-name, -type, -size, -mtime, -newer, -path, -prune) and operators, -exec \; vs -exec {} +, -delete, -print0 with xargs -0, xargs -n -I -P, and safe bulk operations on any filename.
minutes: 15
objectives:
  - Build find expressions with tests, operators and pruning
  - Choose between -exec \;, -exec {} + and xargs
  - Process filenames with spaces and newlines safely, in parallel
---

## Explain it like I'm 10

find walks through folders and lists files that match your tests, such as name, size or age. xargs takes a list and turns it into arguments for another command. Together they handle big batches of files safely.

Think of a librarian. find walks every shelf looking for "books older than a year that are bigger than 2 kg". xargs collects those books into trolleys and wheels each trolley to the repair desk, rather than carrying one book at a time.

Tiny example: find . -name '*.log' -mtime +7 lists logs older than 7 days. Adding -delete removes them. find . -name '*.txt' -print0 | xargs -0 wc -l counts lines safely even when names have spaces.

Words to know:
- **find**: searches a folder tree using tests.
- **Test**: a condition like -name, -type, -size or -mtime.
- **-exec \; vs -exec {} +**: run a command once per file, or once with many files.
- **-prune**: skip a folder entirely.
- **xargs**: builds command lines from input.
- **-print0 / -0**: use NUL separators so any file name is safe.
- **-P**: run several commands in parallel.

## find expressions

`find PATHS EXPRESSION`: walks the tree and evaluates the expression for every entry, left to right, with implicit
`-and` between terms.

| Test | |
|---|---|
| `-name 'glob'` / `-iname` | basename matches (quote the glob!) |
| `-path 'glob'` | whole path matches |
| `-type f` / `d` / `l` | file, directory, symlink |
| `-size +10M` / `-size -100k` | larger / smaller. Sizes are rounded **up** to the unit, so `-size -1k` matches only empty files; use `-size -1024c` for bytes |
| `-mtime -7` / `+30` | modified less than 7 days ago / more than 30 days ago. The age is truncated to whole 24-hour periods, so `+30` really means 31 days or more (`-mmin` for minutes) |
| `-newer ref` | modified after ref |
| `-empty`, `-perm -u+x`, `-user`, `-maxdepth N`, `-mindepth N` | |
| `!` / `-not`, `-o`, `\( \)` | operators |
| `-prune` | do not descend into this directory |

```bash run
mkdir -p proj/{src,node_modules/lib,build} && cd proj
touch src/app.js src/app.test.js src/util.ts node_modules/lib/x.js build/out.js "src/my file.js" README.md
find . -name '*.js' | LC_ALL=C sort
echo ---
find . -path ./node_modules -prune -o -name '*.js' -print | LC_ALL=C sort
echo ---
find src -type f \( -name '*.ts' -o -name '*.test.js' \) | LC_ALL=C sort
echo ---
find . -maxdepth 1 -type f
```

- Quote patterns: `find . -name *.js` lets the **shell** glob first, which breaks when the current directory has
  matching files.
- `-prune -o ... -print`: the explicit `-print` is required, or pruned directories get printed too.

## Acting on results

| Form | Runs |
|---|---|
| `-exec cmd {} \;` | one process **per file** (slow for thousands) |
| `-exec cmd {} +` | as few processes as possible, many files each (like xargs) |
| `-delete` | deletes (implies `-depth`; put it last!) |
| `-print0 \| xargs -0 cmd` | NUL-separated, safe for any name; adds `-P` parallelism |

```bash run
mkdir -p src && printf 'x\n' > "src/my file.js" && printf 'yy\n' > src/a.js && printf 'zzz\n' > src/b.js
find src -name '*.js' -exec echo "one call:" {} \; | LC_ALL=C sort
find src -name '*.js' -exec echo "batched:" {} + | wc -l
find src -name '*.js' -print0 | xargs -0 wc -c | tail -1 | awk '{ print "total bytes:", $1 }'
```

## xargs

xargs reads items from stdin and runs a command with them as **arguments**.

```bash run
printf 'a\nb\nc\nd\ne\n' | xargs echo
printf 'a\nb\nc\nd\ne\n' | xargs -n 2 echo
printf 'x\ny\n' | xargs -I{} echo "item {} done"
printf 'one two\n' | xargs printf '[%s]\n'                    # default: splits on blanks AND treats quotes!
printf 'one two\0three\0' | xargs -0 printf '[%s]\n'          # NUL: names kept intact
printf '%s\n' 3 1 2 | xargs -P 3 -I{} sh -c 'sleep 0.{}; echo {}' | sort | tr '\n' ' '; echo "<- -P 3 parallel"
```

- Default xargs splits on whitespace and interprets quotes and backslashes: unsafe for filenames. Use `-0` with
  `-print0`, or `-d '\n'` (GNU).
- `-r` / `--no-run-if-empty` (GNU): don't run the command at all when input is empty (BSD does this by default).
- `-I{}` runs once per line and implies `-L 1`.
- `-P N` runs N in parallel: the simplest parallelism in shell.

## Real-world one-liners

```bash
find /var/log/app -name '*.log' -mtime +14 -delete                      # retention
find . -type f -name '*.sh' -exec shellcheck {} +                        # lint everything
find . -type d -name node_modules -prune -exec rm -rf {} +               # nuke node_modules
find src -name '*.py' -print0 | xargs -0 grep -l 'import requests'       # where is it used
find . -type f -size +100M -exec ls -lh {} + | sort -k5 -h               # big files
git ls-files -z '*.js' | xargs -0 -P 8 -n 50 npx eslint                  # parallel lint in batches
```

## Exercise

In a tree with spaces in names, find all `.log` files larger than 0 bytes **outside** `archive/`, and print the
total number of lines across them. Use `-print0` and `xargs -0 cat`.

```bash exercise id=findlog
mkdir -p logs/archive logs/app
printf 'a\nb\n' > "logs/app/web 1.log"
printf 'c\n' > logs/app/db.log
: > logs/app/empty.log
printf 'old\nold\nold\n' > logs/archive/old.log
# TODO: find ... -print0 | xargs -0 cat | wc -l
```

```text expect id=findlog
3
```

```bash solution id=findlog
mkdir -p logs/archive logs/app
printf 'a\nb\n' > "logs/app/web 1.log"
printf 'c\n' > logs/app/db.log
: > logs/app/empty.log
printf 'old\nold\nold\n' > logs/archive/old.log
find logs -path logs/archive -prune -o -type f -name '*.log' -size +0 -print0 | xargs -0 cat | wc -l
```

## Interview check

**Q: `-exec cmd {} \;` vs `-exec cmd {} +`?**
> `\;` runs cmd once per file. `+` passes as many files as fit in one argument list, so it's far faster and behaves like xargs. Use `+` unless the command takes exactly one file.

**Q: How do you safely process filenames with spaces or newlines from find?**
> `find ... -print0 | xargs -0 cmd`, or `-exec cmd {} +`, or `while IFS= read -r -d '' f` on `-print0` output. Never parse newline-separated find output into a for-loop.

**Q: How do you exclude a directory from find?**
> `find . -path ./node_modules -prune -o -type f -print`. The `-prune` stops descent; the explicit `-print` on the other branch prevents printing the pruned directory itself.

**Q: What's the danger of `find . -delete` placement?**
> Expressions are evaluated left to right and `-delete` is an action: `find . -delete -name '*.tmp'` deletes everything before checking the name. Always put `-delete` last and run with `-print` first.

**Q: How do you run a command over many files in parallel?**
> `find ... -print0 | xargs -0 -P "$(nproc)" -n 20 cmd`, or GNU parallel. Make sure outputs don't interleave (write per-file outputs) and that the command is safe to run concurrently.
