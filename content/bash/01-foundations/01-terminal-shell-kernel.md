---
title: Terminal vs shell vs kernel
description: The three layers you touch when you type a command, the shell's read-expand-execute loop, and interactive vs login vs non-interactive shells.
minutes: 12
objectives:
  - Separate the terminal, the shell and the kernel and say what each one does
  - Describe the shell's read, parse, expand, execute loop
  - Know which startup files run for login, interactive and non-interactive shells
---

## Explain it like I'm 10

When you type a command, three different helpers work together. One shows letters on the screen, one understands what you asked for, and one actually does the work inside the computer. Knowing which is which stops a lot of confusion later.

Picture a restaurant. The menu and table are the terminal: they let you write your order and see what comes back. The waiter is the shell: they read your order, tidy it up, and carry it to the kitchen. The kitchen is the kernel: only the kitchen can really cook. The waiter never cooks, and the table never takes orders.

Tiny example: you type "list my files". The terminal turns your key presses into letters, the shell works out which program means "list", and the kernel starts that program and reads the folder.

Words to know:
- **Terminal**: the window that shows text and sends your key presses along.
- **Shell**: a program that reads your command line and asks for programs to be run.
- **Kernel**: the core of the operating system that runs programs and owns files.
- **Process**: one running copy of a program.
- **Login / interactive shell**: a shell started when you sign in, or one that is talking to a person; each reads different startup files.

## Three layers, three jobs

When you type `ls -l` and press Enter, three different programs are involved:

| Layer | Examples | Its job |
|---|---|---|
| **Terminal** (emulator) | Windows Terminal, iTerm2, GNOME Terminal, the VS Code terminal | Draws characters, turns key presses into bytes, interprets escape codes (colours, cursor moves). Knows nothing about commands. |
| **Shell** | bash, zsh, dash, fish, PowerShell | A normal user-space program. Reads a line, parses it, expands it, then asks the kernel to run programs. |
| **Kernel** | Linux, XNU (macOS), NT | Creates processes (`fork`/`exec`, `CreateProcess`), owns files, pipes, signals, permissions. |

Between the terminal and the shell sits a **TTY / pseudo-terminal (pty)**. The kernel's tty driver is what turns
Ctrl+C into a `SIGINT` sent to the foreground process group. That is why Ctrl+C works even in programs that never read
the keyboard: the terminal sends byte `0x03`, the tty layer converts it to a signal.

> Interview trap: "bash is a terminal" is wrong. You can run bash with no terminal at all (cron, CI, `bash script.sh`
> inside Docker). Then stdin is not a tty, and job control and prompts are off.

## The shell's loop

Every command line goes through the same stages (Bash manual, "Shell Operation"):

1. **Read** input (a line from the terminal, or the next line of a script).
2. **Tokenize** into words and operators (`|`, `&&`, `;`, `>`), honouring quotes.
3. **Parse** into simple commands, pipelines, lists, compound commands.
4. **Expand**: brace, tilde, parameter/variable, arithmetic, command substitution, word splitting, pathname (glob), quote removal.
5. **Redirect**: set up file descriptors.
6. **Execute**: a function, a builtin, or `fork` + `exec` of an external program, then `wait` for it and store the exit status in `$?`.

Almost every surprising bash bug lives in step 4. Most of this track is about it.

```bash run
# The shell can tell you a lot about itself.
echo "bash major version >= 4: $(( BASH_VERSINFO[0] >= 4 ))"
[[ $- == *i* ]] && echo "interactive" || echo "non-interactive (a script)"
shopt -q login_shell && echo "login shell" || echo "not a login shell"
[ -t 0 ] && echo "stdin is a terminal" || echo "stdin is not a terminal"
```

`$-` holds the current option letters; it contains `i` only for interactive shells. `[ -t 0 ]` asks the kernel whether
file descriptor 0 is a terminal. Here the cell runs as a script with no tty, which is the same situation as cron or CI.

## Interactive, login, non-interactive

| Kind | How you get it | Startup files bash reads |
|---|---|---|
| Interactive login | ssh into a box, `bash -l`, macOS Terminal (by default) | `/etc/profile`, then the first of `~/.bash_profile`, `~/.bash_login`, `~/.profile` |
| Interactive non-login | opening a new terminal tab on most Linux desktops, typing `bash` | `~/.bashrc` |
| Non-interactive | `bash script.sh`, cron, CI steps, `ssh host cmd` | none, except the file named in `$BASH_ENV` |

The usual convention: put environment (`PATH`, `EDITOR`) in `~/.profile` or `~/.bash_profile`, aliases and prompt in
`~/.bashrc`, and make `~/.bash_profile` source `~/.bashrc`:

```bash
# ~/.bash_profile
[ -f ~/.bashrc ] && . ~/.bashrc
```

> Why "my alias works in the terminal but not in my script": aliases live in `~/.bashrc` and are not expanded in
> non-interactive shells anyway (`shopt expand_aliases` is off). Use functions in scripts.

## Which shell am I running?

```bash run
echo "BASH_VERSION is set: ${BASH_VERSION:+yes}"
# $SHELL is your LOGIN shell from the user database, not the shell running this code.
# $0 is the name the current shell or script was started as.
# The reliable check from inside a script is a bash-only variable:
if [ -n "${BASH_VERSION:-}" ]; then echo "running in bash"; else echo "not bash"; fi
```

`$SHELL` is a classic interview gotcha: it says what `/etc/passwd` lists as your login shell. Start `zsh` and then
`bash` inside it, and `$SHELL` still says zsh (or whatever your account uses).

## Exercise

Bash classifies every name. Print the kind of `if`, `cd` and `printf` using `type -t`, one per line in the form
`name: kind`.

```bash exercise id=kinds
for name in if cd printf; do
  # TODO: print "name: kind" using type -t
  :
done
```

```text expect id=kinds
if: keyword
cd: builtin
printf: builtin
```

```bash solution id=kinds
for name in if cd printf; do
  echo "$name: $(type -t "$name")"
done
```

`printf` is both a builtin and `/usr/bin/printf`; `type -t` reports the one bash would actually run, the builtin.

## Interview check

**Q: What is the difference between a terminal and a shell?**
> The terminal is a program that displays text and turns keys into bytes; the shell is a command interpreter that reads those bytes, parses and expands them, and asks the kernel to start processes. A pty connects them. You can run a shell without any terminal (scripts, cron, CI).

**Q: What happens, step by step, when you type `ls *.txt` and press Enter?**
> The shell reads the line, splits it into the words `ls` and `*.txt`, expands the glob into matching filenames (or leaves it literal if nothing matches), looks `ls` up (alias, function, builtin, then PATH), forks a child, the child execs `/usr/bin/ls` with the expanded arguments, the parent waits and stores the exit code in `$?`. `ls` never sees the `*`.

**Q: Which startup file runs for `ssh host` vs `ssh host 'cmd'`?**
> `ssh host` gives an interactive login shell, so `/etc/profile` and `~/.bash_profile` (or `.profile`). `ssh host cmd` is non-interactive and non-login, so in principle none; in practice bash detects it was started by sshd and reads `~/.bashrc`, which is why many `.bashrc` files start with a "return if not interactive" guard.

**Q: Why does `$SHELL` not tell you which shell you are in?**
> It is your login shell from the account database, set at login. Starting another shell does not change it. Check `$BASH_VERSION`, `$ZSH_VERSION`, or `ps -p $$` instead.

**Q: Who turns Ctrl+C into a signal?**
> The kernel's tty line discipline. The terminal sends the byte 0x03, the tty driver sees the configured `intr` character (`stty -a`) and sends SIGINT to the whole foreground process group. The shell itself is not in that path.
