---
title: Running scripts - shebang, source, exec
description: What the shebang does, bash script vs ./script vs source, exec, bash -c with positional arguments, and the special parameters $0 $1 $# $$.
minutes: 14
objectives:
  - Explain how the kernel uses the shebang line
  - Choose between running, sourcing and exec-ing a script
  - Use positional parameters and bash -c correctly
---

## Explain it like I'm 10

A script is a file full of commands you could have typed yourself. There are a few ways to run it, and they differ in one big way: does it run in a fresh helper, or right inside your current shell?

Imagine a recipe card. You can hand it to a new cook in another kitchen (a fresh shell). Whatever mess they make stays in their kitchen. Or you can follow the card yourself in your own kitchen (source). Then any change, like moving the salt, stays with you. A third option, exec, is like handing your apron to the new cook and leaving: you are replaced.

Tiny example: a script that sets NAME=Ana. Run it normally, and your shell still has no NAME afterwards. Source it, and NAME is Ana in your shell.

The first line, starting with "#!", tells the computer which program should read the file.

Words to know:
- **Shebang**: the first line "#!" plus a program path, telling the kernel which interpreter to use.
- **source**: run a file's commands inside the current shell.
- **exec**: replace the current shell with another program.
- **Positional parameters**: the arguments given to a script, called $1, $2 and so on.
- **Exit status**: a number a program returns; 0 means success.

## The shebang is read by the kernel

When you run `./deploy.sh`, the kernel's `execve()` looks at the first two bytes. If they are `#!`, it runs the
interpreter named on that line with the script path as an argument:

```text
#!/usr/bin/env bash        ->  kernel runs: /usr/bin/env bash ./deploy.sh arg1 arg2
```

- `#!/bin/bash` is a fixed path. Fine on Linux, but on macOS `/bin/bash` is the ancient 3.2.
- `#!/usr/bin/env bash` searches PATH, so it finds Homebrew's or nix's bash. Most portable choice for bash scripts.
- `#!/bin/sh` means **POSIX sh**, which is `dash` on Debian/Ubuntu. Bash-only syntax (`[[`, arrays) breaks there.
- Without a shebang, the calling shell decides (bash runs it with bash; other callers may use `/bin/sh`).
- `./script` needs the execute bit (`chmod +x`); `bash script` does not, because then bash is the program and the
  script is only a data file it reads.

## Three ways to run a file

| Command | New process? | Can it change my shell's variables / cwd? | Typical use |
|---|---|---|---|
| `bash file.sh` or `./file.sh` | yes, a child | no | normal scripts |
| `source file.sh` or `. file.sh` | no, runs in the current shell | yes | loading config, `venv/bin/activate`, `.env` files |
| `exec ./file.sh` | **replaces** the current process | the old shell is gone | container entrypoints, wrappers |

```bash run
cat > setenv.sh <<'EOF'
APP_ENV=staging
cd /
EOF
bash setenv.sh;  echo "after bash:   APP_ENV='${APP_ENV:-}' cwd_is_root=$([[ $PWD == / ]] && echo yes || echo no)"
source setenv.sh; echo "after source: APP_ENV='${APP_ENV:-}' cwd_is_root=$([[ $PWD == / ]] && echo yes || echo no)"
```

The `bash` run changed variables and the directory inside a child that then exited. `source` ran the same lines in our
own shell.

## exec: replace, don't fork

```bash run
bash -c 'echo "step 1"; exec echo "step 2 (echo replaced the shell)"; echo "never printed"'
```

After `exec cmd` succeeds, nothing later in that shell runs. In a Docker entrypoint, `exec "$@"` at the end makes
the real server PID 1 so it receives `SIGTERM` directly (more in the signals lesson). `exec` with only redirections
(`exec >log 2>&1`) does not replace anything; it rewires the current shell's file descriptors.

## Positional and special parameters

| Name | Meaning |
|---|---|
| `$0` | Script name (or shell name) |
| `$1` ... `$9`, `${10}` | Arguments; braces needed from 10 on |
| `$#` | Number of arguments |
| `"$@"` | All arguments, each as a separate word (almost always what you want) |
| `"$*"` | All arguments joined into one string with the first char of IFS |
| `$?` | Exit status of the last command |
| `$$` | PID of the shell (the *main* shell, even inside a subshell; `$BASHPID` is the current one) |
| `$!` | PID of the last background job |
| `$_` | Last argument of the previous command |

`bash -c 'code' name a b` sets `$0=name`, `$1=a`, `$2=b`. The first argument after the code is `$0`, which trips
everyone up:

```bash run
bash -c 'echo "0=$0 1=$1 2=$2 count=$#"' myname alpha beta
bash -c 'echo "0=$0 1=$1 count=$#"' alpha beta      # alpha became $0!
set -- one "two words" three                        # set positional params in this shell
echo "count=$#  second=$2  tenth=${10:-unset}"
shift; echo "after shift: first=$1 count=$#"
```

## Exit status of a script

A script exits with the status of its last command, or with `exit N` (0 to 255; values wrap modulo 256).

```bash run
printf 'false\n' > s1.sh; bash s1.sh; echo "s1 -> $?"
printf 'exit 300\n' > s2.sh; bash s2.sh; echo "s2 -> $? (300 mod 256)"
```

## Exercise

Write `greet.sh` (a here-doc is fine) that prints `Hello, NAME (N args)` using the first argument or `world` if none
is given, then run it twice: with no arguments and with `Ada Lovelace` as **one** argument.

```bash exercise id=greet
cat > greet.sh <<'EOF'
# TODO: print Hello, NAME (N args)
EOF
bash greet.sh
bash greet.sh "Ada Lovelace"
```

```text expect id=greet
Hello, world (0 args)
Hello, Ada Lovelace (1 args)
```

```bash solution id=greet
cat > greet.sh <<'EOF'
echo "Hello, ${1:-world} ($# args)"
EOF
bash greet.sh
bash greet.sh "Ada Lovelace"
```

## Interview check

**Q: What is the difference between `./script.sh`, `bash script.sh` and `source script.sh`?**
> The first two start a child process; `./` needs the execute bit and uses the shebang, `bash` ignores the shebang and needs only read permission. `source` runs the commands in the current shell, so variable assignments, `cd`, and `exit` affect your shell (an `exit` in a sourced file closes your terminal).

**Q: Why prefer `#!/usr/bin/env bash` over `#!/bin/bash`?**
> It finds bash via PATH, so it works where bash is not at `/bin/bash` (BSDs, nix) or where the system one is old (macOS ships 3.2). The trade-off: you cannot pass more than one argument on the shebang line portably, and PATH decides which bash runs.

**Q: What does `exec "$@"` do at the end of a Docker entrypoint?**
> Replaces the shell with the real command, keeping the same PID. The app becomes PID 1 and receives signals like SIGTERM from `docker stop` directly instead of the shell swallowing them, and no idle shell process is left.

**Q: In `bash -c 'echo $1' foo bar`, what is printed?**
> `bar`. The first argument after the command string becomes `$0` (`foo`), so `$1` is `bar`. Pass a dummy name like `_` or `bash` as `$0`.

**Q: `$$` vs `$BASHPID`?**
> `$$` is the PID of the top-level shell and does not change in subshells; `$BASHPID` is the PID of the process currently running, which differs inside `( )`, pipelines and command substitution.
