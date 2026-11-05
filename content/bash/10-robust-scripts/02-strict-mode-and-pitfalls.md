---
title: set -euo pipefail and its pitfalls
description: What -e, -u, -o pipefail (and -x, -E, inherit_errexit) do, the many places errexit is ignored, the local x=$(...) and ((i++)) traps, set -u with arrays and optional vars, and when strict mode helps or hurts.
minutes: 18
objectives:
  - Explain each part of set -euo pipefail precisely
  - List the contexts where set -e does not trigger
  - Write strict-mode code that does not die on false alarms
---

## Explain it like I'm 10

By default, bash keeps going even after a command fails. "Strict mode" is a set of switches that make a script stop on errors, complain about unknown variables, and notice failures inside pipes.

Think of a careful baker who stops the moment an egg turns out bad, instead of baking the whole cake anyway. But the rule has odd exceptions: the baker does not stop if the egg was checked as part of a question like "is this egg good?", and some honest steps can look like failures.

Tiny example: with set -e, a line like cp a b that fails ends the script. With set -u, using $nmae (a typo) is an error instead of a silent empty string. But ((count++)) when count is 0 counts as a failure and can stop the script by surprise.

Words to know:
- **set -e (errexit)**: exit when a command fails.
- **set -u (nounset)**: treat unset variables as errors.
- **pipefail**: a pipeline fails if any part fails.
- **set -x**: print each command before running it.
- **inherit_errexit**: carries -e into command substitutions.
- **Where the picture stops working**: -e is not a reliable safety net; many contexts ignore it, so explicit checks still matter.

## The four switches

| Option | Effect |
|---|---|
| `set -e` (errexit) | exit when a command fails, with exceptions below |
| `set -u` (nounset) | expanding an **unset** variable is an error (empty is fine) |
| `set -o pipefail` | a pipeline fails if any element fails (rightmost failure wins) |
| `set -E` (errtrace) | ERR traps are inherited by functions, subshells, command substitutions |
| `shopt -s inherit_errexit` | (bash 4.4+) `$( )` inherits `set -e` |

```bash run
bash -c 'set -e; echo before; false; echo "not reached"'; echo "-e: rc=$?"
bash -c 'set -u; echo "x is ${x}"; echo "not reached"' 2>&1 | sed 's/^.*: x: /-u: x: /'
bash -c 'set -u; echo "default works: ${x:-none}"'
bash -c 'set -eo pipefail; false | true; echo "not reached"'; echo "pipefail: rc=$?"
```

## Where -e does NOT fire

POSIX says errexit is ignored for a failing command that is:

1. the condition of `if`, `while`, `until`, or `elif`
2. any command in a `&&` or `||` list **except the last**
3. negated with `!`
4. any pipeline element but the last (without pipefail)

And bash adds: **the whole body of a function called in one of those contexts** has errexit off.

```bash run
cat > e.sh <<'EOF'
set -e
if false; then :; fi;               echo "1. if condition: survived"
false || true;                      echo "2. || list: survived"
false && echo no;                   echo "2b. 'false && x' as a statement: survived (!)"
! true;                             echo "3. negated: survived"
check() { false; echo "   ...inside check, after false: still running!"; }
if check; then echo "4. check 'succeeded' because its last echo did"; fi
check || echo "unreachable"
echo "end"
EOF
bash e.sh
```

That last case is the big one: `if deploy_step; then` or `deploy_step || rollback` disables `set -e` **inside**
`deploy_step`, so its failures are silently ignored. Check statuses explicitly in functions that matter.

## The classic false failures and hidden failures

```bash run
cat > traps.sh <<'EOF'
set -euo pipefail
count=0
((count++)) || true                 # without || true: exits, because the old value 0 is "false"
echo "1. count=$count"
f() { local out=$(false); echo "2. local hid the failure of \$(false)"; }
f
grep -q nothing <<< "text" || echo "3. grep no-match must be guarded"
x=$(false; echo "4. without inherit_errexit the substitution keeps going"); echo "$x"
g() { local out; out=$(false); echo "never"; }
g
echo "unreachable"
EOF
bash traps.sh; echo "5. split 'local out; out=\$(false)' stopped the script inside g: rc=$?"
```

Case 2 vs case 5 is SC2155: `local out=$(cmd)` returns the status of `local` (0), while a separate
`out=$(cmd)` returns cmd's status and errexit fires.

## set -u and arrays / optional variables

```bash run
bash -c 'set -u; arr=(); echo "empty array ok in bash 4.4+: [${arr[@]}] count=${#arr[@]}"'
bash -c 'set -u; echo "optional: ${OPTIONAL_VAR:-}"'
bash -c 'set -u; f() { echo "arg1=${1:-<none>}"; }; f'
```

Bash before 4.4 (including macOS 3.2) treated `"${arr[@]}"` of an empty array as unset under `-u`. Workaround:
`${arr[@]+"${arr[@]}"}`.

## The recommended header

```bash
#!/usr/bin/env bash
set -Eeuo pipefail
shopt -s inherit_errexit 2>/dev/null || true     # bash >= 4.4
trap 'echo "error: line $LINENO: $BASH_COMMAND (exit $?)" >&2' ERR
```

Opinions differ. Greg's Wiki (BashFAQ/105) argues `set -e` is too unpredictable and prefers explicit `|| exit`
handling. A pragmatic senior stance: use strict mode for short glue scripts, plus explicit checks on the commands
that matter, an ERR trap for diagnostics, and tests of the failure paths.

## Exercise

This strict-mode script dies early. Fix the three lines marked FIXME without removing `set -euo pipefail`, so it
prints the expected three lines.

```bash exercise id=strict
cat > s.sh <<'EOF'
set -euo pipefail
n=0
((n++))                                   # FIXME
matches=$(grep -c zzz <<< "abc")          # FIXME (grep -c prints 0 but exits 1)
echo "n=$n matches=$matches"
echo "name=$NAME"                         # FIXME: NAME may be unset, default to anon
echo done
EOF
bash s.sh
```

```text expect id=strict
n=1 matches=0
name=anon
done
```

```bash solution id=strict
cat > s.sh <<'EOF'
set -euo pipefail
n=0
n=$((n + 1))
matches=$(grep -c zzz <<< "abc" || true)
echo "n=$n matches=$matches"
echo "name=${NAME:-anon}"
echo done
EOF
bash s.sh
```

## Interview check

**Q: Explain `set -euo pipefail`.**
> `-e`: exit on an unhandled command failure. `-u`: treat expansion of unset variables as an error. `-o pipefail`: a pipeline's status is the rightmost non-zero status instead of the last command's. Together they turn many silent failures into early exits.

**Q: When does `set -e` not exit on a failure?**
> In `if`/`while`/`until` conditions, in every part of `&&`/`||` lists except the last, after `!`, in non-final pipeline elements (without pipefail), and for everything inside a function that is itself called in one of those contexts. Also `local x=$(cmd)` masks cmd's status.

**Q: Why does `((i++))` kill a strict script?**
> With i=0 the expression's value is 0, so `(( ))` returns 1, which errexit treats as a failure. Use `i=$((i+1))` or `((i+=1)) || true`.

**Q: Does `set -e` apply inside `$( )`?**
> In bash, command substitution doesn't inherit errexit unless `shopt -s inherit_errexit` (4.4+) or POSIX mode. The assignment `x=$(cmd)` still fails if the substitution's final status is non-zero.

**Q: Would you always use strict mode?**
> For most automation scripts yes, as a safety net, but not as the only error handling: it has surprising exceptions, so critical steps get explicit checks, and functions used in conditions must check their own steps. Some teams prefer explicit `|| die` everywhere.
