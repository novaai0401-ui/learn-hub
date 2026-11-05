---
title: Debug this script
description: Realistic broken scripts of the kind interviewers hand you - find every bug, explain why it happens, and fix it. Each exercise is a script with several planted bugs.
minutes: 25
objectives:
  - Spot quoting, subshell, exit-status and parsing bugs by reading
  - Explain the root cause, not just the fix
  - Fix scripts so they handle hostile inputs
---

## Explain it like I'm 10

In many interviews you are handed a broken script and asked to find and fix every bug. This lesson gives you realistic broken scripts, each with several planted mistakes.

Think of a "spot the difference" puzzle in a comic. The picture looks fine at first, but there are five small things wrong. You learn to look in the usual hiding places: missing quotes, a pipe that hides a failure, a loop in a copy of the shell, a cleanup that never runs.

Tiny example: a counter script reads lines in a pipe into a while loop and adds to count, but prints 0 at the end. The bug: the loop ran in a subshell, so the count was lost. The fix: feed the loop with a redirect instead of a pipe.

ShellCheck is a good first step, but you also need to explain why each bug happens.

Words to know:
- **Bug**: a mistake that makes code behave wrongly.
- **Planted bug**: a mistake added on purpose for practice.
- **ShellCheck**: a tool that warns about common shell mistakes.
- **Root cause**: the real reason a bug happens, not just its symptom.

How to approach a "debug this" question in an interview:

1. Read it top to bottom once, out loud, saying what each line is *meant* to do.
2. Hunt in this order: **quoting**, **subshells** (pipes, `$( )`), **exit status** handling, **parsing**
   (`read`, `ls`, `for in $(...)`), **portability** (shebang vs syntax), **edge cases** (empty input, spaces,
   leading dashes, missing files, concurrent runs).
3. Mention ShellCheck: "I'd run it through ShellCheck first; it would flag lines 3, 5 and 9."
4. Fix, then test with a nasty input (a filename with spaces, an empty file).

## Warm-up: what does ShellCheck say?

```bash run
cat > buggy.sh <<'EOF'
#!/bin/sh
dir=$1
count=0
for f in $(ls $dir/*.log); do
  if [ $(wc -l < $f) -gt 100 ]; then
    count=$((count+1))
  fi
done
echo "big files: $count"
EOF
mkdir -p "my logs"
seq 1 150 > "my logs/a b.log"; seq 1 5 > "my logs/c.log"
bash buggy.sh "my logs" 2>&1 | sed -E 's/^.*(ls|wc): /\1: /' | sort -u
```

Bugs: unquoted `$dir` and `$f` (SC2086), iterating over `ls` output (SC2045), the result: names with spaces break and
the big file is not counted. Fixed version:

```bash run
cat > fixed.sh <<'EOF'
#!/bin/sh
dir=$1
count=0
for f in "$dir"/*.log; do
  [ -e "$f" ] || continue
  if [ "$(wc -l < "$f")" -gt 100 ]; then
    count=$((count + 1))
  fi
done
echo "big files: $count"
EOF
mkdir -p "my logs"; seq 1 150 > "my logs/a b.log"; seq 1 5 > "my logs/c.log"
bash fixed.sh "my logs"
```

## Exercise 1: the counter that never counts

The script should print how many users have a `/bin/bash` shell and list them comma-separated. Find and fix the bugs
(there are three: one subshell, one parsing, one formatting).

```bash exercise id=dbg1
cat > users.txt <<'EOF'
root:x:0:0:root:/root:/bin/bash
svc:x:998:998::/srv:/usr/sbin/nologin
ada:x:1001:1001:Ada L:/home/ada:/bin/bash
EOF
n=0; names=""
cat users.txt | while read line; do
  shell=$(echo $line | cut -d: -f7)
  user=$(echo $line | cut -d: -f1)
  if [ "$shell" = /bin/bash ]; then
    n=$((n + 1)); names="$names,$user"
  fi
done
echo "$n users: $names"
```

```text expect id=dbg1
2 users: root,ada
```

```bash solution id=dbg1
cat > users.txt <<'EOF'
root:x:0:0:root:/root:/bin/bash
svc:x:998:998::/srv:/usr/sbin/nologin
ada:x:1001:1001:Ada L:/home/ada:/bin/bash
EOF
n=0; names=""
while IFS=: read -r user _ _ _ _ _ shell; do
  if [[ $shell == /bin/bash ]]; then
    n=$((n + 1)); names+="${names:+,}$user"
  fi
done < users.txt
echo "$n users: $names"
```

Root causes: the pipe ran the loop in a subshell (n stayed 0); `echo $line | cut` per line is slow and the unquoted
`$line` would mangle fields with spaces or globs; the leading comma came from always prepending `,`.

## Exercise 2: the deploy that "succeeds"

This is supposed to fail with status 1 when the build fails, without printing "deployed". It prints "deployed" and
exits 0. Fix it while keeping `set -e`. (`build` simulates a failing step inside a function.)

```bash exercise id=dbg2
cat > deploy.sh <<'EOF'
set -e
build() {
  echo "compiling"
  false                       # the compiler fails
  echo "packaging"
}
build && echo "deployed"
EOF
bash deploy.sh; echo "rc=$?"
```

```text expect id=dbg2
compiling
rc=1
```

```bash solution id=dbg2
cat > deploy.sh <<'EOF'
set -e
build() {
  echo "compiling"
  false || return 1           # explicit: set -e is off inside a function used with &&
  echo "packaging"
}
build
echo "deployed"
EOF
bash deploy.sh; echo "rc=$?"
```

Two fixes are shown: an explicit `|| return` in the function (robust anywhere), and calling `build` as a plain
statement so errexit applies. Either alone would work here; the explicit check survives future refactors.

## Exercise 3: the config loader

`load_config` should read `KEY=VALUE` lines (values may contain `=` and spaces, lines may be comments) into an
associative array and print the keys sorted with their values. The buggy version is below. Fix it.

```bash exercise id=dbg3
cat > app.conf <<'EOF'
# app settings
name = My App
db_url=postgres://u:p@h/db?sslmode=require

timeout=30
EOF
declare -a conf
while read line; do
  key=${line%=*}
  val=${line#*=}
  conf[$key]=$val
done < app.conf
for k in ${!conf[@]}; do echo "$k=${conf[$k]}"; done
```

```text expect id=dbg3
db_url=postgres://u:p@h/db?sslmode=require
name=My App
timeout=30
```

```bash solution id=dbg3
cat > app.conf <<'EOF'
# app settings
name = My App
db_url=postgres://u:p@h/db?sslmode=require

timeout=30
EOF
declare -A conf=()
while IFS= read -r line || [[ -n $line ]]; do
  [[ $line =~ ^[[:space:]]*(#|$) ]] && continue
  key=${line%%=*}; val=${line#*=}
  key=${key//[[:space:]]/}                       # trim spaces around the key
  val=${val#"${val%%[![:space:]]*}"}             # trim leading spaces of the value
  conf[$key]=$val
done < app.conf
for k in $(printf '%s\n' "${!conf[@]}" | LC_ALL=C sort); do echo "$k=${conf[$k]}"; done
```

Bugs: `declare -a` (indexed, so every key collapsed to index 0); `${line%=*}` removes from the **last** `=` (wrong
for values containing `=`; need `%%`); no `-r`/`IFS=`; comments and blank lines not skipped; spaces around `=`
not trimmed; unordered, unquoted key iteration.

## Exercise 4: the cleanup that leaks

The script must always remove its temp dir and propagate the failing status (3) of `work`. Currently it leaks the
directory and returns 0.

```bash exercise id=dbg4
cat > job.sh <<'EOF'
tmp=$(mktemp -d)
echo "$tmp" > where.txt
work() { touch "$tmp/partial"; return 3; }
work
status=$?
[ $status -eq 0 ] && rm -rf $tmp
exit
EOF
bash job.sh; echo "rc=$?"
[[ -d $(cat where.txt) ]] && echo "leaked" || echo "cleaned"
```

```text expect id=dbg4
rc=3
cleaned
```

```bash solution id=dbg4
cat > job.sh <<'EOF'
tmp=$(mktemp -d)
echo "$tmp" > where.txt
trap 'rm -rf -- "$tmp"' EXIT
work() { touch "$tmp/partial"; return 3; }
work
exit $?
EOF
bash job.sh; echo "rc=$?"
[[ -d $(cat where.txt) ]] && echo "leaked" || echo "cleaned"
```

Bugs: cleanup only on success (use `trap ... EXIT`), unquoted `$tmp` in `rm -rf`, and a bare `exit` returns the
status of the last command (the `[ ]` test, here 1, or 0 after `rm`), not the job's: exit with the saved status.

## Interview check

**Q: First three things you check in a broken script?**
> Quoting of every expansion, whether variables are set in a subshell (pipes, `$( )`), and how exit statuses flow (`set -e` contexts, `local x=$(...)`, bare `exit`). Then I'd run ShellCheck and `bash -x`.

**Q: A script works in your terminal but not in CI. Causes?**
> Different shell (`sh` vs bash), missing environment/PATH, no tty (prompts, `read`), different tool versions (BSD vs GNU), CRLF endings, working directory, and permission/exec bit.

**Q: How do you test a script against nasty inputs?**
> Create fixtures with spaces, newlines, leading dashes, glob characters, empty files and missing files; run under `set -u`; use bats-core tests in CI.

**Q: Why is `[ $x -eq 0 ]` fragile?**
> Unquoted: an empty `x` gives `[ -eq 0 ]`, a syntax error (status 2). A non-numeric value errors too. Quote it, validate numbers, or use `(( x == 0 ))`.

**Q: What does a bare `exit` return?**
> The status of the last command executed, which is often a test or an echo, not the status you care about. Exit explicitly with a saved status.
