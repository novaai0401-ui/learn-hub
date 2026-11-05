---
title: How bash finds a command
description: Aliases, keywords, functions, builtins and PATH executables, the lookup order, type/command/hash, and why some commands must be builtins.
minutes: 12
objectives:
  - State the lookup order bash uses for a command name
  - Use type, command and builtin to inspect and bypass that order
  - Explain why cd, export and read cannot be external programs
---

## Explain it like I'm 10

When you type a word like "cd" or "ls", the shell has to decide what that word means. It checks a short list of places in a fixed order and uses the first match it finds.

Think of a school office looking for "Sam". First they check nicknames on the board, then special school words, then people in this room, then the office staff, and finally the phone book of the whole town. Whoever they find first is the "Sam" who answers.

Tiny example: if you make a nickname "ls" that means "ls with colours", typing ls uses your nickname, not the program on disk, because nicknames are checked first.

Some jobs, like changing folder, must be done by the shell itself. A helper program cannot change the shell's folder for it, just as a visitor cannot move your desk for you after they leave.

Words to know:
- **Alias**: a short nickname that expands into a longer command.
- **Keyword**: a word with special grammar meaning, like if or for.
- **Function**: a small named recipe defined inside the shell.
- **Builtin**: a command built into the shell itself.
- **PATH**: the list of folders searched for program files.

## The lookup order

For the first word of a simple command, bash checks, in order:

1. **Alias** (interactive shells only, unless `shopt -s expand_aliases`).
2. **Keyword** (reserved word): `if`, `then`, `for`, `while`, `case`, `[[`, `function`, `time`, `!`, `{`.
3. **Function** defined in this shell.
4. **Builtin**: `cd`, `echo`, `printf`, `read`, `export`, `test`, `[`, `type`, `source`...
5. **Hash table** of PATH lookups already made, then a **PATH search** left to right.
6. Not found: `command_not_found_handle` if defined, else `bash: x: command not found` and status **127**.

A name containing a `/` (`./deploy.sh`, `/usr/bin/env`) skips all of that and is executed directly.

```bash run
greet() { echo "function greet"; }
type -t greet        # function
type -t echo         # builtin
type -t while        # keyword
type -t nosuchthing || echo "not found, type returned $?"

# A function can shadow a builtin. 'builtin' and 'command' bypass it.
echo() { printf 'shadowed: %s\n' "$*"; }
echo hi
builtin echo "real builtin echo"
unset -f echo
echo "back to normal"
```

## `type`, `command`, `which`

| Tool | What it tells you |
|---|---|
| `type name` / `type -a name` | What *bash* will run, including aliases, functions, builtins; `-a` lists every match |
| `command -v name` | POSIX, scriptable: prints the path or name, status 1 if missing. Use it to check dependencies. |
| `command name args` | Runs `name` skipping functions and aliases |
| `which name` | An external program that only searches PATH. It cannot see aliases, functions or builtins. Avoid in scripts. |
| `hash` / `hash -r` | Show or reset bash's cache of PATH lookups (after you install a new binary earlier in PATH) |

```bash run
need() { command -v "$1" >/dev/null 2>&1 || { echo "missing dependency: $1"; return 1; }; }
need awk && echo "awk ok"
need definitely-not-installed-tool
echo "status was $?"
```

`command -v` is the portable dependency check (`which` exits 0 for missing commands on some systems and prints
different messages on others).

## Why some commands must be builtins

An external program runs in a **child process**. A child cannot change its parent's state. So anything that changes
the shell itself has to be a builtin:

- `cd` changes the shell's current directory.
- `export`, `unset`, `local`, `declare`, `readonly` change shell variables.
- `read` assigns variables in the current shell.
- `source` / `.` runs a file in the current shell.
- `exit`, `return`, `set`, `shopt`, `trap`, `ulimit`, `umask`.

`echo`, `printf`, `test`/`[`, `true`, `false`, `kill`, `pwd` are builtins for **speed** (no fork), and also exist as
`/usr/bin/...` programs.

```bash run
mkdir -p sub
# 'cd' in a subshell (the parentheses) cannot affect us:
( cd sub && echo "inside subshell: ${PWD##*/}" )
[[ ${PWD##*/} != sub ]] && echo "after subshell: still in the original directory"
cd sub && echo "after builtin cd: ${PWD##*/}"
```

## Getting help

```bash
help cd            # builtins: bash's own help
help -d read       # one-line description
man bash           # the whole manual; /^ *Parameter Expansion to jump
man 1 printf       # the external printf, a different page from 'help printf'
info coreutils     # GNU's long-form docs
cmd --help         # most GNU tools
tldr tar           # community examples, if installed
```

## Exercise

Write a function `check_deps` that takes command names and prints `ok NAME` or `missing NAME` for each, and finally
returns 1 if anything was missing. Call it with `sort fakecmd42 grep` and print the returned status.

```bash exercise id=deps
check_deps() {
  # TODO
  :
}
check_deps sort fakecmd42 grep
echo "status=$?"
```

```text expect id=deps
ok sort
missing fakecmd42
ok grep
status=1
```

```bash solution id=deps
check_deps() {
  local rc=0 c
  for c in "$@"; do
    if command -v "$c" >/dev/null 2>&1; then echo "ok $c"; else echo "missing $c"; rc=1; fi
  done
  return "$rc"
}
check_deps sort fakecmd42 grep
echo "status=$?"
```

## Interview check

**Q: What is the order bash uses to resolve a command name?**
> Alias, keyword, function, builtin, then the hashed path or a PATH search. Names containing a slash are run directly. Not found gives status 127.

**Q: Why can `cd` not be an external program?**
> An external program runs in a child process, and a child cannot change the parent's working directory. Only the shell process itself can call `chdir()` on itself, so `cd` must be a builtin. Same for `export`, `read`, `source`, `exit`.

**Q: `which` vs `command -v` vs `type`?**
> `which` is an external tool that only searches PATH and behaves differently across systems. `command -v` is POSIX, sees builtins and functions and returns a clean status: use it in scripts. `type` is bash's human-friendly explanation, `type -a` lists every match.

**Q: You installed a new `node` in `/usr/local/bin`, but bash keeps running the old one. Why?**
> Bash cached the earlier PATH lookup in its hash table. `hash -r` (or `hash -d node`) clears it. Also check PATH order and `type -a node`.

**Q: How do you call the real `ls` when there's an alias or function named `ls`?**
> `command ls` (skips functions and aliases), `\ls` (quoting any part disables alias expansion), or the full path `/bin/ls`. `builtin name` does the same for builtins.
