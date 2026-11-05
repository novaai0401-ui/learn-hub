---
title: Exit codes, $? and && / ||
description: Why 0 means success, the conventional codes 1, 2, 126, 127 and 128+n, $? and how fast it is overwritten, && / || chains and the a && b || c trap, and negation with !.
minutes: 12
objectives:
  - Read exit statuses and know the conventional values
  - Chain commands with && and || without the if-then-else trap
  - Capture $? before it is overwritten
---

## Explain it like I'm 10

Every command finishes with a number that says how it went. Zero means "all good"; any other number means some kind of problem. Scripts use these numbers to decide what to do next.

Think of a delivery driver who returns with a card. A blank card means "delivered". Any number on it explains what went wrong: 1 for "general problem", 127 for "address not found". There is only one way to succeed but many ways to fail, which is why success is zero.

Tiny example: ls real-folder gives 0. ls missing-folder gives 2. You can join commands: make && echo done prints done only if make returned 0.

The card is replaced by every new command, so read it straight away.

Words to know:
- **Exit code**: the number a command returns when it ends.
- **$?**: the exit code of the last command.
- **&&**: run the next command only if the last one succeeded.
- **||**: run the next command only if the last one failed.
- **!**: flip success into failure and back.
- **128+n**: the code used when a program was stopped by signal number n.

## Truth in the shell

Every command returns an integer 0 to 255. **0 is success (true)**; anything else is failure (false). It is the
opposite of C's booleans because there is one way to succeed and many ways to fail, and the code says which.

| Code | Meaning (convention) |
|---|---|
| 0 | success |
| 1 | general failure (grep: no match) |
| 2 | misuse: bad options or syntax (grep: real error) |
| 126 | found but not executable (permission) |
| 127 | command not found |
| 128 + n | killed by signal n: 130 = SIGINT (Ctrl+C), 137 = SIGKILL (OOM killer!), 143 = SIGTERM |
| 255 | `exit -1` wraps to 255; ssh uses it for connection errors |

```bash run
true;  echo "true -> $?"
false; echo "false -> $?"
printf 'x\n' | grep -q y; echo "grep no match -> $?"
grep -q y /no/such/file 2>/dev/null; echo "grep error -> $?"
no_such_command_xyz 2>/dev/null; echo "not found -> $?"
{ bash -c 'kill -TERM $$'; } 2>/dev/null; echo "killed by TERM -> $? (128+15)"
```

When a container exits with 137, the first suspect is the OOM killer (SIGKILL = 9, 128 + 9).

## `$?` is overwritten by every command

```bash run
false
echo "first read: $?"
echo "second read: $? (that is echo's status now)"
false; rc=$?               # capture immediately
[ "$rc" -ne 0 ] && echo "saved rc=$rc"
```

Better still, test the command directly instead of `$?`: `if cmd; then` rather than `cmd; if [ $? -eq 0 ]`.

## && and ||

`a && b` runs b only if a succeeded. `a || b` runs b only if a failed. They have **equal precedence** and associate
left to right.

```bash run
mkdir -p out && echo "created"
cd /nonexistent 2>/dev/null || echo "cd failed, handled"
# The trap: a && b || c is NOT if/then/else.
true && false || echo "c ran even though a succeeded (because b failed)"
if true; then false; else echo "if/else: never runs"; fi; echo "if/else status: $?"
```

Use `a && b || c` only when b cannot fail (an `echo`). Otherwise write `if`.

## Negation and grouping

```bash run
! grep -q secret <<< "public text" && echo "no secret found"
{ echo "group"; false; } || echo "a group's status is its last command's"
mkdir -p out; [ -d out ] && { echo "out exists"; echo "two commands guarded"; }
```

`!` flips 0 to 1 and non-zero to 0. Note `set -e` ignores commands negated with `!`.

## Setting your own codes

```bash run
validate() {
  [[ $1 =~ ^[0-9]+$ ]] || { echo "not a number: $1" >&2; return 2; }
  (( $1 <= 100 )) || { echo "too big: $1" >&2; return 3; }
  return 0
}
for v in 42 abc 500; do validate "$v" 2>/dev/null; echo "$v -> $?"; done
```

`return` sets a function's status, `exit` ends the script. Document your codes in `usage`.

## Exercise

Write `classify` that runs the command it is given (`"$@"`) with stdout and stderr silenced and prints `ok`,
`not-found`, `signal N` (for codes above 128, N = code - 128), or `failed CODE`.

```bash exercise id=classify
classify() {
  # TODO
  :
}
classify true
classify sh -c 'exit 4'
classify no_such_cmd_123
classify bash -c 'kill -TERM $$'
```

```text expect id=classify
ok
failed 4
not-found
signal 15
```

```bash solution id=classify
classify() {
  { "$@"; } >/dev/null 2>&1     # the group also silences bash's own "Terminated" notice
  local rc=$?
  if (( rc == 0 )); then echo ok
  elif (( rc == 127 )); then echo not-found
  elif (( rc > 128 )); then echo "signal $((rc - 128))"
  else echo "failed $rc"
  fi
}
classify true
classify sh -c 'exit 4'
classify no_such_cmd_123
classify bash -c 'kill -TERM $$'
```

## Interview check

**Q: Why does 0 mean success in the shell?**
> There is one success and many distinct failures; the non-zero value encodes which. `if`, `&&`, `||` and `while` all test status 0 as true.

**Q: Your pod restarts with exit code 137. What happened?**
> 137 = 128 + 9: the process got SIGKILL, typically from the kernel OOM killer when it exceeded its memory limit (check `kubectl describe pod` for OOMKilled), or a forced kill after the termination grace period.

**Q: What is wrong with `cmd1 && cmd2 || cmd3` as if/else?**
> If cmd2 fails, cmd3 also runs. They are just left-associative operators. Use a real `if` unless cmd2 can't fail.

**Q: What's the exit code of a pipeline? Of a function? Of a script?**
> A pipeline: the last command's, unless `pipefail` is set. A function: the `return` value or its last command's. A script: `exit N` or its last command's.

**Q: Why is `cmd; if [ $? -ne 0 ]` discouraged?**
> It is longer, fragile (any command inserted in between overwrites `$?`), and interacts badly with `set -e` (the script exits before the check). Write `if ! cmd; then`.
