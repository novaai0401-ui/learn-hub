---
title: Signals and trap
description: The common signals and their defaults, kill, trap on EXIT/ERR/INT/TERM/RETURN, cleanup of temp files, re-raising signals with the right exit code, graceful shutdown, and signals with PID 1 in containers.
minutes: 16
objectives:
  - Name the common signals and which ones can be caught
  - Write reliable cleanup with trap EXIT
  - Handle TERM/INT for graceful shutdown and know the container PID 1 issue
---

## Explain it like I'm 10

A signal is a short message sent to a running program, such as "please stop" or "you were interrupted". trap lets your script decide what to do when a signal arrives, most often to clean up before leaving.

Think of a fire bell at school. When it rings, a good class does not just run; it shuts the windows and leaves the room tidy. trap is the plan you agreed in advance: "when the bell rings, close windows, then go".

Tiny example: tmp=$(mktemp); trap 'rm -f "$tmp"' EXIT. Whether the script ends normally or someone presses Ctrl+C, the temp file is removed.

In containers, the first program has special rules for signals, so a script there must handle stop requests itself.

Words to know:
- **Signal**: a message to a process, like INT (Ctrl+C) or TERM (please stop).
- **kill**: a command that sends a signal, not only one that kills.
- **trap**: sets commands to run when a signal or event happens.
- **EXIT / ERR**: pretend signals for "script ending" and "a command failed".
- **PID 1**: the first process in a container, which ignores some signals by default.

## Signals

A signal is an asynchronous notification from the kernel. Each has a default action (terminate, ignore, stop, core
dump) that a process can override with a handler, except two.

| Signal | # | Typical source | Default | Catchable |
|---|---|---|---|---|
| SIGHUP | 1 | terminal closed; also "reload config" by convention | terminate | yes |
| SIGINT | 2 | Ctrl+C | terminate | yes |
| SIGQUIT | 3 | Ctrl+\ | core dump | yes |
| SIGKILL | 9 | `kill -9`, OOM killer | terminate | **no** |
| SIGTERM | 15 | `kill` default, `docker stop`, Kubernetes | terminate | yes |
| SIGSTOP | 19 | `kill -STOP` | stop | **no** |
| SIGTSTP | 20 | Ctrl+Z | stop | yes |
| SIGCHLD | 17 | a child exited | ignore | yes |
| SIGPIPE | 13 | write to a closed pipe | terminate | yes |
| SIGUSR1/2 | 10/12 | your own protocols | terminate | yes |

(Numbers are Linux x86; use names in scripts.) `kill -l` lists them. A process killed by signal n exits with status
128 + n in the shell.

## trap

`trap 'commands' SIGNALS...` runs the commands when the signal arrives. Pseudo-signals:

| Name | Fires |
|---|---|
| `EXIT` | when the shell exits, for any reason (normal end, `exit`, `set -e`, a handled signal) |
| `ERR` | after a command fails (same conditions as `set -e`) |
| `RETURN` | when a function or sourced file returns |
| `DEBUG` | before every simple command |

```bash run
cat > job.sh <<'EOF'
tmp=$(mktemp -d)
cleanup() { rm -rf "$tmp"; echo "cleanup ran (exit status $1)"; }
trap 'cleanup $?' EXIT
touch "$tmp/work"
echo "working in a temp dir"
exit 3
EOF
bash job.sh; echo "script returned $?"
```

`trap ... EXIT` is the single most important trap: temp files, lock files, background children and "restore the
terminal" all go there. Pass `$?` in so cleanup can log the real status without changing it.

## Catching TERM and INT (simulated by self-signalling)

A terminal is not available here, so the scripts send the signal to themselves with `kill`; the behaviour is
identical to Ctrl+C or `docker stop`.

```bash run
cat > graceful.sh <<'EOF'
stopping=0
on_term() { echo "got SIGTERM, finishing current item"; stopping=1; }
trap on_term TERM
trap 'echo "EXIT trap: cleaning up"' EXIT
for item in 1 2 3 4 5; do
  echo "processing $item"
  [[ $item == 2 ]] && kill -TERM $$      # pretend 'docker stop' arrived here
  (( stopping )) && break
done
echo "stopped cleanly after item $item"
EOF
bash graceful.sh
```

Re-raising: if you want the caller to see "killed by INT" (status 130), reset the trap and kill yourself:

```bash run
cat > reraise.sh <<'EOF'
trap 'echo "caught INT, cleaning"; trap - INT; kill -INT $$' INT
kill -INT $$
echo "not reached"
EOF
{ bash reraise.sh; } 2>/dev/null; echo "status $? (128 + 2)"
```

## Traps and children

- While bash waits for a **foreground** child, it runs the trap only after the child exits. For long children, run
  them in the background and `wait`: `wait` is interrupted by signals, so the trap runs promptly.
- Traps are reset in subshells (except ignored signals), so `trap` inside `$( )` doesn't affect the parent.
- `trap '' INT` ignores a signal (inherited by children); `trap - INT` restores the default.
- `trap -p` prints current traps.

```bash run
cat > forward.sh <<'EOF'
sleep 5 & child=$!
trap 'echo "forwarding TERM to child"; kill -TERM "$child"' TERM
( sleep 0.2; kill -TERM $$ ) &       # someone stops us shortly
wait "$child"; echo "wait returned $? (interrupted by the trap)"
wait "$child"; echo "child exit status $? (128 + 15)"
EOF
bash forward.sh 2>/dev/null
```

## Containers and PID 1

The kernel does not apply default signal actions to PID 1 in a PID namespace: if PID 1 has no handler for SIGTERM, the
signal is **ignored**. A shell entrypoint that runs `java -jar app.jar` as a child receives `docker stop`'s TERM, does
not forward it, and gets SIGKILLed after the grace period (10 s Docker, 30 s Kubernetes by default), giving exit 137.
Fixes:

```dockerfile
ENTRYPOINT ["/entrypoint.sh"]
# entrypoint.sh: do setup, then
exec java -jar /app.jar "$@"        # app becomes PID 1 and handles TERM itself
# or run an init that forwards signals and reaps zombies:
# docker run --init ...   /   ENTRYPOINT ["tini", "--", "/entrypoint.sh"]
```

Also use the exec form of `CMD`/`ENTRYPOINT` (JSON array); the shell form wraps your command in `/bin/sh -c`.

## Exercise

Write a script that creates a temp directory, registers a trap that removes it and prints `removed`, creates a file
inside, then fails a command under `set -e`. After running it, print whether the temp dir still exists. (The
script records its temp path in `path.txt` so you can check.)

```bash exercise id=cleanup
cat > risky.sh <<'EOF'
set -e
tmp=$(mktemp -d)
echo "$tmp" > path.txt
# TODO: trap cleanup on EXIT
touch "$tmp/data"
false                     # simulated failure
echo "unreachable"
EOF
bash risky.sh; echo "rc=$?"
[[ -d $(cat path.txt) ]] && echo "temp dir leaked" || echo "temp dir gone"
```

```text expect id=cleanup
removed
rc=1
temp dir gone
```

```bash solution id=cleanup
cat > risky.sh <<'EOF'
set -e
tmp=$(mktemp -d)
echo "$tmp" > path.txt
trap 'rm -rf "$tmp"; echo removed' EXIT
touch "$tmp/data"
false
echo "unreachable"
EOF
bash risky.sh; echo "rc=$?"
[[ -d $(cat path.txt) ]] && echo "temp dir leaked" || echo "temp dir gone"
```

## Interview check

**Q: How do you make sure temp files are deleted even on Ctrl+C or failure?**
> `tmp=$(mktemp -d)` then `trap 'rm -rf "$tmp"' EXIT` right after. In bash the EXIT trap runs on normal exit, `exit`, `set -e` failures, and after handled signals; add `trap 'exit 130' INT` / `trap 'exit 143' TERM` if you want signals to go through the EXIT path explicitly (some shells such as dash do not run EXIT on signals).

**Q: Which signals can't be caught?**
> SIGKILL and SIGSTOP. Nothing runs on `kill -9`: no traps, no cleanup, which is why it should be the last resort after TERM.

**Q: Why does `docker stop` take 10 seconds and then exit 137 for some images?**
> PID 1 is a shell (or a program) without a TERM handler, so the kernel ignores the signal for PID 1; Docker waits the grace period then sends SIGKILL (128+9 = 137). Use `exec` in the entrypoint, the exec form of CMD, or `--init`/tini, and handle TERM in the app.

**Q: Why might my TERM trap run late?**
> Bash defers traps until the current foreground command finishes. Run the long command in the background and `wait` for it; `wait` returns immediately (status > 128) when a trapped signal arrives.

**Q: What does `trap - SIG` vs `trap '' SIG` do?**
> `trap - SIG` restores the default action. `trap '' SIG` ignores the signal, and the ignore is inherited by child processes.
