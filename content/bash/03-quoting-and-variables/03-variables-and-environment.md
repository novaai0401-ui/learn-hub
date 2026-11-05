---
title: Variables, export and the environment
description: Assignment syntax, shell variables vs environment variables, export and inheritance, VAR=x cmd, env, readonly, declare attributes, and why a child can never change its parent's variables.
minutes: 14
objectives:
  - Assign and reference variables without the classic syntax errors
  - Explain the difference between a shell variable and an environment variable
  - Use export, env, readonly and declare correctly
---

## Explain it like I'm 10

A variable is a named box that holds text. Some boxes stay private to your shell; others are "exported" so that programs you start get a copy.

Think of a family. Your private notes stay in your room. Things you export are like lunch packed into your child's bag when they leave for school: they get a copy. But the child cannot reach back home and change your notes. A child process can never change its parent's variables.

Tiny example: COLOR=red is private. export COLOR makes child programs see red. If a child sets COLOR=blue, you still have red afterwards. Writing COLOR=green mycmd gives green to just that one command.

Words to know:
- **Variable**: a named value, set with NAME=value and no spaces around "=".
- **Environment variable**: an exported variable copied into child programs.
- **export**: marks a variable to be passed to children.
- **Child process**: a program started by your shell.
- **readonly / declare**: ways to give a variable rules, like "cannot change" or "is a number".
- **Unset vs empty**: no box at all, versus a box holding nothing.

## Assignment

```bash run
name=Ada            # no spaces around =
greeting="Hello, $name"
echo "$greeting"
name = Ada 2>/dev/null || echo "'name = Ada' ran a command called name: status $?"
count=3; count+=1; echo "string append: $count"   # += on a plain var concatenates!
declare -i n=3; n+=1; echo "integer var: $n"
echo "${name}_suffix vs $name_suffix (empty: no variable called name_suffix)"
```

- `name = Ada` means "run the command `name` with args `=` and `Ada`".
- `$name_suffix` reads a variable called `name_suffix`; braces delimit: `${name}_suffix`.
- Names: letters, digits, underscore, not starting with a digit. Convention: `UPPER_CASE` for exported/environment
  variables, `lower_case` for locals, so you never clobber `PATH`, `HOME`, `USER`, `IFS`.

## Shell variables vs environment variables

Every process has an **environment**: a list of `NAME=value` strings copied to children at `exec` time. A bash
variable is *local to the shell* until you `export` it; then it is copied into the environment of every child.

```bash run
plain=one
export shared=two
bash -c 'echo "child sees plain=[${plain:-}] shared=[${shared:-}]"'
shared=changed      # still exported; the new value goes to future children
bash -c 'echo "child sees shared=[$shared]"'
bash -c 'shared=from-child'; echo "parent still has shared=[$shared]"
```

The environment is **copied downwards only**. A child can never change a variable in its parent. Ways around it:
the child prints a value and the parent captures it (`x=$(child)`), or you `source` the file instead of running it.

## Per-command environment

`VAR=value command` sets the variable only in that command's environment:

```bash run
show() { echo "TZ=[${TZ:-}] LC_ALL=[${LC_ALL:-}]"; }
TZ=UTC LC_ALL=C bash -c 'echo "in child: TZ=$TZ LC_ALL=$LC_ALL"'
echo "after: TZ=[${TZ:-}]"
printf '%s\n' banana Apple cherry | LC_ALL=C sort     # byte order: uppercase first
env -i A=1 B=2 "$(command -v env)" | grep -c -E '^(HOME|PATH|USER)=' || true   # 0: none of our env survived (grep -c exits 1 on zero matches)
```

`env -i cmd` starts with an empty environment (Git Bash's runtime re-adds a few Windows variables like `SYSTEMROOT`) (good for reproducible tests); `env` alone prints the environment,
`printenv NAME` prints one variable, `export -p` shows exported shell variables.

> Trap: `VAR=x echo $VAR` prints the *old* value. `$VAR` is expanded by the current shell before the temporary
> assignment applies to `echo`.

## Attributes with declare

| Command | Effect |
|---|---|
| `readonly X=1` / `declare -r X=1` | cannot be changed or unset |
| `declare -i n` | integer: assignments are evaluated arithmetically |
| `declare -l s` / `-u` | force lower / upper case on assignment |
| `declare -x X` | same as `export X` |
| `declare -a` / `-A` | indexed / associative array |
| `declare -n ref=name` | nameref (alias to another variable) |
| `declare -p X` | print the variable and its attributes, re-usable as code |
| `unset X` | remove a variable (`unset -f fn` removes a function) |

```bash run
readonly VERSION=1.4
( VERSION=2 ) 2>&1 | sed 's/^.*VERSION/VERSION/'
declare -u shout="quiet words"; echo "$shout"
declare -i total="2*21"; echo "$total"
declare -p shout total
```

## Unset vs empty

```bash run
unset a; b=""
[[ -v a ]] && echo "a set" || echo "a unset"
[[ -v b ]] && echo "b set (empty)" || echo "b unset"
echo "a=${a-default-if-unset} b=${b-default-if-unset}"
echo "a=${a:-default-if-unset-or-empty} b=${b:-default-if-unset-or-empty}"
```

The colon in `${x:-y}` means "or empty". Next module covers all the forms.

## Exercise

Write a function `with_env` that runs a command with `APP_MODE=test` in its environment only. Show that a child
sees it and the current shell does not.

```bash exercise id=envonly
with_env() {
  # TODO: run "$@" with APP_MODE=test for that command only
  :
}
with_env bash -c 'echo "child: $APP_MODE"'
echo "parent: ${APP_MODE:-unset}"
```

```text expect id=envonly
child: test
parent: unset
```

```bash solution id=envonly
with_env() {
  APP_MODE=test "$@"
}
with_env bash -c 'echo "child: $APP_MODE"'
echo "parent: ${APP_MODE:-unset}"
```

## Interview check

**Q: What is the difference between a shell variable and an environment variable?**
> A shell variable exists only inside the shell process. An environment variable is part of the process environment block that `exec` passes to children. `export` marks a shell variable to be copied into children's environments.

**Q: Can a script set a variable in the shell that called it?**
> Not if it runs as a child process. Either source it (`. ./script`), or have it print the value (or `KEY=value` lines) for the parent to capture or `eval` carefully.

**Q: What does `FOO=bar cmd` do, and why does `FOO=bar echo $FOO` not print bar?**
> It puts `FOO=bar` in the environment of `cmd` only. `$FOO` in the same line is expanded by the current shell before the command runs, using the current (old) value.

**Q: Why lowercase variable names in scripts?**
> Uppercase is the convention for environment and shell-special variables (`PATH`, `HOME`, `IFS`, `RANDOM`, `SECONDS`). Overwriting one by accident (`PATH=./bin`) breaks the script in confusing ways.

**Q: How do you tell an unset variable from an empty one?**
> `[[ -v name ]]` (bash 4.2+), or `${name+x}` which expands to `x` only if set. `${name-default}` substitutes only when unset; `${name:-default}` also when empty.
