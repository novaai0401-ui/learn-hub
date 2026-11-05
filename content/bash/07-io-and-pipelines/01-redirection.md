---
title: Redirection and file descriptors
description: stdin/stdout/stderr as file descriptors 0/1/2, > >> < 2> &> and >|, why 2>&1 order matters, /dev/null, noclobber, opening extra descriptors with exec, and capturing stdout and stderr separately.
minutes: 16
objectives:
  - Model redirections as assignments to a file descriptor table
  - Get 2>&1 ordering right every time
  - Open, use and close custom descriptors with exec
---

## Explain it like I'm 10

Every program has three standard channels: one for input, one for normal output, and one for error messages. Redirection lets you plug those channels into files instead of the screen.

Think of a kitchen with three hatches: number 0 is where ingredients come in, number 1 is where plates go out, number 2 is where complaints go. You can point hatch 1 at a box (a file) and hatch 2 at the bin. "2>&1" means "send complaints wherever plates are going right now", so the order you write things matters.

Tiny example: ls > list.txt saves the list. ls missing 2> errors.txt saves only the error. cmd > out.txt 2>&1 saves both. Sending output to /dev/null throws it away.

Words to know:
- **File descriptor**: a numbered channel a program reads or writes.
- **stdin, stdout, stderr**: channels 0, 1 and 2.
- **> and >>**: write to a file, replacing it or adding to the end.
- **<**: read input from a file.
- **2>&1**: copy where channel 1 points into channel 2.
- **/dev/null**: a special file that swallows anything written to it.
- **noclobber**: a setting that stops > overwriting existing files.

## The fd table

Every process has a table of open **file descriptors**. By convention:

| fd | name | default |
|---|---|---|
| 0 | stdin | terminal keyboard |
| 1 | stdout | terminal |
| 2 | stderr | terminal |

A redirection edits that table **before** the command runs, processed **left to right**:

| Syntax | Meaning |
|---|---|
| `> f` / `1> f` | fd 1 = open f for writing (truncate) |
| `>> f` | fd 1 = open f for appending |
| `< f` | fd 0 = open f for reading |
| `2> f` | fd 2 = f |
| `2>&1` | fd 2 = **a copy of whatever fd 1 is right now** |
| `&> f` (bash) | same as `> f 2>&1` |
| `|&` (bash) | same as `2>&1 |` |
| `>| f` | truncate even if `noclobber` is set |
| `n<&-` / `n>&-` | close fd n |

## 2>&1 order

`2>&1` copies; it is not a permanent link. So:

```bash run
noisy() { echo "to stdout"; echo "to stderr" >&2; }
noisy > both.txt 2>&1        # fd1 = file, then fd2 = copy of fd1 (the file)
echo "file A:"; cat both.txt
noisy 2>&1 > only-out.txt    # fd2 = copy of fd1 (the pipe/terminal), then fd1 = file
echo "file B:"; cat only-out.txt
```

In the second line "to stderr" still went to the original stdout (this cell's output), because fd 2 was copied
*before* fd 1 was pointed at the file. Think "assignments, left to right": `2>&1 >f` is `fd2=fd1; fd1=f`.

## /dev/null and silencing

```bash run
noisy() { echo "out"; echo "err" >&2; }
noisy 2>/dev/null                # keep stdout, drop stderr (noisy >/dev/null would do the reverse)
noisy &>/dev/null; echo "all silenced, status $?"
grep -q root <<< "root:x:0" && echo "grep -q: no output, just status"
```

`/dev/null` discards writes and gives EOF on reads (`cmd < /dev/null` stops a command from waiting on stdin, useful
for ssh in loops).

## Capturing stdout and stderr separately

```bash run
noisy() { echo "data line"; echo "warning: careful" >&2; return 3; }
out=$(noisy 2>err.txt); rc=$?
err=$(<err.txt)                  # $(<file) reads a file without cat
echo "out=[$out] err=[$err] rc=$rc"
# Swap stdout and stderr, using fd 3 as a temporary:
{ noisy 3>&1 1>&2 2>&3 3>&-; } 2>/dev/null | sed 's/^/via pipe (was stderr): /'
```

The swap: `3>&1` saves stdout in fd 3, `1>&2` points stdout at stderr, `2>&3` points stderr at the saved stdout,
`3>&-` closes the temporary.

## noclobber

```bash run
echo first > f.txt
set -o noclobber
( echo second > f.txt ) 2>&1 | sed 's/^.*: f.txt/f.txt/'
echo forced >| f.txt; cat f.txt
set +o noclobber
```

## exec with only redirections

`exec` with no command applies redirections to the **current shell**, permanently:

```bash run
exec 3> report.txt              # open fd 3 for writing
echo "header" >&3
for i in 1 2; do echo "row $i" >&3; done
exec 3>&-                       # close it
cat report.txt
exec 4< report.txt; read -r first <&4; exec 4<&-
echo "first line via fd 4: $first"
```

Classic script header to log everything while still seeing it:

```bash
exec > >(tee -a /var/log/deploy.log) 2>&1     # all later output goes to the log and the terminal
```

## Exercise

Write `run_logged` that runs its command, appends stdout lines prefixed `OUT: ` and stderr lines prefixed `ERR: ` to
`run.log` (order within each stream preserved, stdout first then stderr is fine), and returns the command's status.

```bash exercise id=logged
job() { echo "starting"; echo "disk low" >&2; echo "done"; return 4; }
run_logged() {
  # TODO
  :
}
run_logged job; echo "status=$?"
cat run.log
```

```text expect id=logged
status=4
OUT: starting
OUT: done
ERR: disk low
```

```bash solution id=logged
job() { echo "starting"; echo "disk low" >&2; echo "done"; return 4; }
run_logged() {
  local rc
  "$@" >out.tmp 2>err.tmp
  rc=$?
  sed 's/^/OUT: /' out.tmp >> run.log
  sed 's/^/ERR: /' err.tmp >> run.log
  rm -f out.tmp err.tmp
  return "$rc"
}
run_logged job; echo "status=$?"
cat run.log
```

## Interview check

**Q: What is the difference between `cmd > f 2>&1` and `cmd 2>&1 > f`?**
> Redirections are processed left to right and `2>&1` copies fd 1's current target. In the first, fd 1 is the file, then fd 2 copies it: both go to the file. In the second, fd 2 copies the terminal, then fd 1 is changed to the file: only stdout goes to the file.

**Q: What does `&>` do, and is it portable?**
> Redirects both stdout and stderr to a file; bash/zsh only. In POSIX sh write `> f 2>&1`. In sh, `cmd &> f` actually means "run cmd in the background, then truncate f".

**Q: How do you discard only errors?**
> `cmd 2>/dev/null`. And to discard everything, `cmd >/dev/null 2>&1`.

**Q: What does `exec 3>file` do?**
> Opens `file` on fd 3 in the current shell for the rest of the script; later `echo x >&3` writes to it without reopening. Close with `exec 3>&-`. Useful for log files, locks (`flock 9`), and swapping streams.

**Q: Why is `cat file | cmd` called a useless use of cat?**
> `cmd < file` (or `cmd file`) does the same without an extra process and pipe, and lets the command seek the file. It matters in loops and large files, and with `while read` it avoids a subshell.
