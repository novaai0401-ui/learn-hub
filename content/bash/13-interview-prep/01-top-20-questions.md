---
title: The top 20 bash interview questions
description: The questions that come up again and again in shell scripting interviews, answered at senior depth with the follow-ups interviewers use, and runnable proofs for the tricky ones.
minutes: 25
objectives:
  - Answer the 20 most common bash questions crisply and correctly
  - Handle the standard follow-up on each
  - Prove claims with a one-line experiment
---

## Explain it like I'm 10

This lesson collects the twenty bash questions interviewers ask most, with deeper answers and the follow-ups they use to test real understanding. It is a revision sheet for everything in the track.

Think of a driving test. The examiner always checks the same key skills: mirrors, signalling, parking. If you can do those smoothly and explain why, you pass. These twenty questions are bash's mirrors and parking.

Tiny example: "What is the difference between "$@" and "$*"?" A short answer is "one keeps each argument separate, one joins them". A senior answer adds a two-line demo with an argument containing a space.

Each topic links back to concepts you have already met: quoting, exit codes, redirection, pipes, traps, text tools and portability.

Words to know:
- **Follow-up**: a deeper question asked after your first answer.
- **Proof**: a tiny runnable command that shows your answer is true.
- **Senior depth**: explaining why something works and where it breaks, not only what it does.
- **Edge case**: an unusual input, like a file name with spaces, that breaks naive code.

Each answer is the short version you'd say out loud, then the follow-up an interviewer usually asks. Lessons with
the full treatment are in brackets.

## 1. `$@` vs `$*`
`"$@"` expands to each argument as a separate word, exactly as passed; `"$*"` joins them into one word with the first
char of IFS. Unquoted, both split and glob. **Follow-up:** "How do you forward arguments in a wrapper?" `exec cmd "$@"`.
[03/02]

## 2. Single vs double quotes
Single: everything literal. Double: no splitting/globbing, but `$`, backticks and `\` still work. **Follow-up:** put a
`'` inside single quotes: `'It'\''s'`. [03/01]

## 3. Why quote variables?
Unquoted expansions undergo word splitting on IFS and pathname expansion; empty values vanish. **Follow-up:** where
is quoting unnecessary? Assignments, `[[ ]]` left side, `case` word, `$(( ))`. [03/02]

## 4. `[ ]` vs `[[ ]]`
`[` is a POSIX command with normal argument parsing; `[[` is bash syntax with no splitting, `&&`/`||`, patterns and
`=~`. **Follow-up:** `[[ 10 < 9 ]]` is true (string comparison). [05/02]

## 5. `$?` and exit codes
Status of the last command; 0 success, 1 general, 2 usage, 126 not executable, 127 not found, 128+n signal.
**Follow-up:** 137 means SIGKILL, usually OOM. [05/01]

## 6. `set -euo pipefail`
Exit on unhandled failures, error on unset variables, fail pipelines on any failure. **Follow-up:** where `-e` is
ignored (conditions, `&&`/`||` lists, `!`, functions called from those, `local x=$(...)`). [10/02]

## 7. `2>&1` and order
Copies fd 1's current target into fd 2; processed left to right, so `>f 2>&1` sends both to f and `2>&1 >f` sends
only stdout. **Follow-up:** pipe only stderr: `cmd 2>&1 >/dev/null | grep`. [07/01]

## 8. Source vs execute
Executing runs a child process; sourcing runs in the current shell, so variables and `cd` persist. **Follow-up:** an
`exit` in a sourced file closes your shell; use `return`. [01/03]

## 9. Why is my variable empty after `cmd | while read`?
Pipeline parts run in subshells. Fix with `done < <(cmd)`, `done < file`, or `shopt -s lastpipe`. [07/04]

## 10. Read a file line by line
`while IFS= read -r line || [[ -n $line ]]; do ...; done < file`. **Follow-up:** why `IFS=` and `-r`? Whitespace and
backslashes. [08/03]

## 11. Parse options
`getopts ':ab:'` for short options with OPTARG/OPTIND; a `while (( $# )); case $1` loop for long ones. [10/01]

## 12. Cleanup on exit or Ctrl+C
`tmp=$(mktemp -d); trap 'rm -rf -- "$tmp"' EXIT`; INT/TERM handlers that exit with 130/143. **Follow-up:** what about
`kill -9`? Nothing can run; design for idempotent cleanup on the next start. [08/02]

## 13. Debugging
`bash -n`, `set -x` with a rich `PS4`, ERR trap with `$BASH_COMMAND` and line numbers, ShellCheck. [10/03]

## 14. Top 10 IPs in a log
`awk '{print $1}' log | sort | uniq -c | sort -rn | head`. **Follow-up:** do it in one pass for a 50 GB file: awk
hash, `LC_ALL=C`. [12/01]

## 15. grep vs sed vs awk
Filter lines / edit streams / process fields and aggregate. [09/04]

## 16. Environment vs shell variables, `export`
Exported variables are copied into children's environments; children can't modify the parent. [03/03]

## 17. Background jobs and waiting
`cmd & pid=$!; wait "$pid"` for each status; `wait -n` for a concurrency limit; plain `wait` hides failures. [08/01]

## 18. `find -exec \;` vs `+` vs xargs
Per file / batched / batched from stdin with `-P`; use `-print0 | xargs -0` for unsafe names. [09/06]

## 19. Function return values
`return` gives a 0-255 status; data goes to stdout (`$(f)`), `printf -v`, or a nameref. [06/01]

## 20. POSIX sh vs bash
`/bin/sh` may be dash or ash; avoid `[[`, arrays, `(( ))`, `<( )`, `${x,,}` in sh scripts, or use
`#!/usr/bin/env bash`. [11/01]

## Prove it: a few one-line experiments

```bash run
set -- "a b" c
printf '<%s>' "$@"; echo "  (\"\$@\": $# words)"
printf '<%s>' "$*"; echo "  (\"\$*\": 1 word)"
f() { echo "to stdout"; echo "to stderr" >&2; }
f > o1 2>&1; f 2>/dev/null > o2; echo "both->file: $(wc -l < o1) lines; stderr dropped: $(wc -l < o2) line"
n=0; printf 'x\ny\n' | while read -r _; do n=$((n + 1)); done; echo "after pipe-while: n=$n"
n=0; while read -r _; do n=$((n + 1)); done < <(printf 'x\ny\n'); echo "after process substitution: n=$n"
[[ 10 < 9 ]] && echo "[[ 10 < 9 ]] is true: string comparison"
bash -c 'set -e; f() { false; echo "  -e ignored inside f when called from ||"; }; f || true'
```

## Exercise

Prove question 17's trap: start three background jobs with statuses 0, 3 and 0 and show that a plain `wait`
returns 0. Then start the same three jobs again and collect each job's status properly, printed in start order.

```bash exercise id=waittrap
# TODO: batch 1: ( exit N ) & three times, then plain wait
# TODO: batch 2: same jobs, remember each $!, wait per pid
```

```text expect id=waittrap
plain wait: 0
statuses: 0 3 0
```

```bash solution id=waittrap
( exit 0 ) & ( exit 3 ) & ( exit 0 ) &
wait; echo "plain wait: $?"
pids=()
for code in 0 3 0; do ( exit "$code" ) & pids+=($!); done
r=()
for p in "${pids[@]}"; do wait "$p"; r+=($?); done
echo "statuses: ${r[*]}"
```

Why two batches: after a plain `wait`, bash may discard the saved statuses of the children it reaped, and a later
`wait PID` then fails with "pid N is not a child of this shell" (status 127). Wait per PID from the start.

## Interview check

**Q: In one sentence each, what are `$#`, `$0`, `$$`, `$!`, `$?`, `$_`?**
> Number of positional args; script or shell name; PID of the main shell; PID of the last background job; status of the last command; last argument of the previous command.

**Q: Which is the bash "number one bug" and the tool that catches it?**
> Unquoted expansions (word splitting and globbing), caught by ShellCheck's SC2086.

**Q: How do you check if a command exists?**
> `command -v name >/dev/null 2>&1`, not `which`.

**Q: How do you check if a variable is set vs empty?**
> `[[ -v name ]]` or `${name+x}` for set; `[[ -z ${name:-} ]]` for unset-or-empty.

**Q: How do you get the directory a script lives in?**
> `dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)`. `$0` is wrong when the script is sourced, and `pwd` alone is the caller's directory.
