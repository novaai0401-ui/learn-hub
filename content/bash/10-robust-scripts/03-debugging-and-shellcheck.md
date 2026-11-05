---
title: Debugging - set -x, PS4, ERR traps and ShellCheck
description: Tracing with set -x and a useful PS4, scoping traces, bash -n syntax checks, ERR traps with line numbers and stack traces via caller/FUNCNAME/BASH_LINENO, BASH_XTRACEFD, and the ShellCheck warnings every reviewer should know.
minutes: 15
objectives:
  - Trace a script with set -x and a PS4 that shows file, line and function
  - Print a stack trace on failure
  - Read and fix the most common ShellCheck findings
---

## Explain it like I'm 10

When a script misbehaves, you need to see what it is really doing. Bash can print each command as it runs, tell you which line failed, and a separate tool called ShellCheck can spot many bugs before you even run the script.

Think of a detective. set -x is like a camera that films every step. A good PS4 labels each frame with the file name, line number and function. An ERR trap is an alarm that goes off at the scene of the problem. ShellCheck is a friend who reads your plan beforehand and says "this bit will go wrong".

Tiny example: bash -x myscript.sh shows lines like + cp a b as they run. bash -n myscript.sh only checks the grammar without running anything.

Words to know:
- **set -x (xtrace)**: prints each command before it runs.
- **PS4**: the prefix printed before each traced line.
- **bash -n**: checks syntax only.
- **ERR trap**: code that runs when a command fails.
- **FUNCNAME, BASH_LINENO, caller**: tell you which function and line you are in, for stack traces.
- **ShellCheck**: a tool that reads scripts and warns about common bugs.

## set -x

`set -x` (xtrace) prints each command **after expansion**, prefixed with `PS4` (default `+ `), to stderr. It shows
what the shell actually ran, which is exactly what you need for quoting bugs.

```bash run
cat > t.sh <<'EOF'
file="my report.txt"
set -x
ls $file
ls "$file"
set +x
echo "tracing off"
EOF
bash t.sh 2>&1 | sed 's/^ls: cannot access/ls: cannot access/'
```

The trace shows `ls my report.txt` (two arguments) vs `ls 'my report.txt'` (one, bash re-quotes it for display).

## A better PS4

```bash run
cat > t2.sh <<'EOF'
PS4='+ ${BASH_SOURCE##*/}:${LINENO}:${FUNCNAME[0]:-main}: '
set -x
greet() { local who=$1; echo "hi $who"; }
greet "Ada"
EOF
bash t2.sh 2>&1
```

Other tracing tools:
- `bash -x script.sh` traces a whole run without editing it; `bash -n script.sh` only **parses** (syntax check).
- `set -v` prints input lines as read (before expansion).
- `exec {BASH_XTRACEFD}>trace.log` sends the trace to a file instead of stderr (bash 4.1+).
- Scope tracing: `set -x; risky_part; set +x`, or `( set -x; risky_part )`.
- Careful: xtrace prints secrets (`curl -H "Authorization: Bearer $TOKEN"`). Turn it off around them.

## ERR trap with a stack trace

```bash run
cat > st.sh <<'EOF'
set -Eeuo pipefail
on_err() {
  local rc=$? i
  echo "ERROR rc=$rc at line ${BASH_LINENO[0]}: $BASH_COMMAND" >&2
  for ((i = 1; i < ${#FUNCNAME[@]}; i++)); do
    echo "  at ${FUNCNAME[i]} (line ${BASH_LINENO[i-1]})" >&2
  done
}
trap on_err ERR
load_config() { grep -q '^port=' config.ini; }
start() { load_config; echo "started"; }
start
EOF
touch config.ini
bash st.sh 2>&1; echo "rc=$?"
```

`-E` makes functions inherit the ERR trap. `BASH_COMMAND` is the failing command, `FUNCNAME`/`BASH_LINENO`/`BASH_SOURCE`
give the stack; `caller N` prints one frame.

## ShellCheck

ShellCheck (`shellcheck script.sh`) is a static analyser for sh/bash. It is not installed in this sandbox, so here
is what it reports on a typical buggy script:

```bash
#!/bin/bash
for f in $(ls *.log); do      # SC2045: Iterating over ls output is fragile. Use globs.
  rm $f                       # SC2086: Double quote to prevent globbing and word splitting.
done
cd $DIR                       # SC2164: Use 'cd ... || exit' in case cd fails.
local out=$(cmd)              # SC2155: Declare and assign separately to avoid masking return values.
echo $(( $x + 1 ))            # SC2004: $ is unnecessary on arithmetic variables (style)
[ $a = $b ]                   # SC2086 twice (under #!/bin/sh, '==' would also give SC3014)
read line                     # SC2162: read without -r will mangle backslashes.
cat file | grep x             # SC2002: Useless cat.
echo "args: $@"               # SC2145: argument mixes string and array (use $* or separate args)
rm -rf $dir/*                 # SC2115 (use "${dir:?}"/*) and SC2086
```

Most-cited codes: **SC2086** (quote), **SC2046** (quote `$( )`), **SC2155**, **SC2164**, **SC2181** (check exit code
directly, not `$?`), **SC2034** (unused variable), **SC2154** (referenced but not assigned), **SC1090/1091** (can't
follow `source`), **SC2207** (`arr=($(cmd))`).

Use it in CI and the editor:

```bash
shellcheck -x -S warning scripts/*.sh                  # -x follow sources, -S minimum severity
# disable one finding with a reason, on the line above:
# shellcheck disable=SC2086  # word splitting of $FLAGS is intended
```

Pair it with `shfmt -d -i 2 .` for formatting and `bats-core` for tests.

## Exercise

Make `PS4` show `+[LINE] ` (the line number in brackets, then a space) and trace only the loop in this script, so the
captured trace is exactly the four lines shown (no trace line for turning tracing off). (Line numbers count from the first line of `job.sh`.)

```bash exercise id=trace
cat > job.sh <<'EOF'
total=0
for n in 2 3; do
  total=$((total + n))
done
echo "total=$total"
EOF
# TODO: edit job.sh (or re-create it) so the loop is traced with PS4='+[$LINENO] '
bash job.sh 2> trace.txt
cat trace.txt
```

```text expect id=trace
total=5
+[3] for n in 2 3
+[4] total=2
+[3] for n in 2 3
+[4] total=5
```

```bash solution id=trace
cat > job.sh <<'EOF'
total=0
PS4='+[$LINENO] '; set -x
for n in 2 3; do
  total=$((total + n))
done
{ set +x; } 2>/dev/null
echo "total=$total"
EOF
bash job.sh 2> trace.txt
cat trace.txt
```

`{ set +x; } 2>/dev/null` is the idiom for switching tracing off quietly: `set +x` itself is traced (you saw
`+ set +x` in the first cell), but inside the group its trace line goes to /dev/null.

## Interview check

**Q: How do you debug a bash script?**
> `bash -n` for syntax, `bash -x` or `set -x` around the suspect part with an informative `PS4` (file, line, function), an ERR trap printing `$BASH_COMMAND` and the stack, `declare -p var` to inspect values, and ShellCheck before running at all.

**Q: What does `set -x` show that `echo` debugging doesn't?**
> The command after all expansions, with arguments re-quoted, so you can see word-splitting and globbing results, and every command including ones in conditions and pipelines.

**Q: How do you get line numbers in a failure message?**
> `trap 'echo "failed at line $LINENO: $BASH_COMMAND" >&2' ERR` with `set -E` so functions inherit it; `BASH_LINENO` and `FUNCNAME` arrays give the call stack.

**Q: Name three ShellCheck warnings and their fixes.**
> SC2086: quote variables. SC2155: `local x; x=$(cmd)` instead of `local x=$(cmd)`. SC2164: `cd dir || exit`. Also SC2045 (don't loop over `ls`) and SC2162 (`read -r`).

**Q: What is a risk of `set -x` in CI?**
> It prints expanded secrets (tokens in headers, passwords in URLs) into build logs. Disable tracing around secret-handling commands and rely on the CI's secret masking only as a second line of defence.
