---
title: Coprocesses, named pipes and process control
description: Two-way pipes with coproc, named pipes (mkfifo), checking and stopping processes (kill -0, pgrep/pkill, timeout), wait -n -p, and the bash 5.x additions (EPOCHSECONDS, EPOCHREALTIME, ${ cmd; }, GLOBSORT, source -p) a senior should know about.
minutes: 15
objectives:
  - Talk to a long-running helper process through a coprocess
  - Use a named pipe to connect unrelated processes
  - Check, time-limit and stop processes from a script without parsing ps
  - Know which bash 5.x features exist and which version added each one
---

## Explain it like I'm 10

This lesson covers a few advanced tools for programs talking to each other and for keeping an eye on running processes: two-way pipes, named pipes, checking whether a process is alive, and some newer bash features.

Think of tin-can telephones. A normal pipe is a one-way tube: you can only speak into one end. A coprocess is a pair of tubes, so you and a helper can talk back and forth. A named pipe is a tube with a label on it, so anyone who knows the label can use it.

Tiny example: mkfifo mytube makes a named pipe; one program writes into it and another reads from it. kill -0 1234 asks "is process 1234 still there?" without hurting it. timeout 5 cmd stops cmd after 5 seconds.

Words to know:
- **coproc**: starts a helper with pipes both to and from it.
- **Named pipe (FIFO)**: a pipe that appears as a file name.
- **kill -0**: checks if a process exists.
- **pgrep / pkill**: find or signal processes by name.
- **timeout**: runs a command with a time limit.
- **EPOCHSECONDS**: a bash variable holding the current time as seconds.

## Coprocesses: a pipe in both directions

A normal pipeline is one-way. `coproc NAME { cmd; }` (bash 4.0+) starts `cmd` in the background with **two** pipes:
bash puts the file descriptors in the array `NAME`: `${NAME[1]}` writes to the coprocess's stdin and `${NAME[0]}`
reads its stdout. `NAME_PID` holds its PID.

```bash run
coproc UPPER { while IFS= read -r line; do printf '%s\n' "${line^^}"; done; }
for word in alpha beta; do
  printf '%s\n' "$word" >&"${UPPER[1]}"     # send a request
  IFS= read -r answer <&"${UPPER[0]}"       # read the reply
  echo "sent $word, got $answer"
done
exec {UPPER[1]}>&-                           # close its stdin: the loop sees EOF and exits
wait "$UPPER_PID"; echo "coprocess exited with $?"
```

Points interviewers probe:
- **Deadlock**: the helper must answer one line per request and must not buffer its output. Many programs fully
  buffer stdout when it is a pipe (not a terminal); use `stdbuf -oL cmd` or a flag like `grep --line-buffered`.
- Only one active coprocess is supported reliably (bash warns if you start a second one).
- Typical uses: keeping one `bc`, `sqlite3` or `openssl` process alive instead of forking it per line.

## Named pipes (FIFOs)

`mkfifo path` creates a pipe that has a name in the filesystem, so two **unrelated** processes can use it. Opening a
FIFO blocks until both a reader and a writer have it open; data never touches the disk.

```bash run
mkfifo jobs.fifo
( for n in 1 2 3; do echo "task $n"; done > jobs.fifo ) &   # writer (in the background)
while IFS= read -r t; do echo "worker got: $t"; done < jobs.fifo
wait
rm -f jobs.fifo
```

Uses: feeding a long-running consumer, a portable substitute for `<( )` in POSIX sh, and a simple job semaphore.
Remove it with a `trap ... EXIT` like any temp file (create it inside `mktemp -d`).

## Is it still running? Stopping it cleanly

```bash run
sleep 30 & pid=$!
kill -0 "$pid" && echo "kill -0: process exists (no signal is sent)"
kill -TERM "$pid"; wait "$pid"; echo "after TERM, wait returned $? (128 + 15)"
kill -0 "$pid" 2>/dev/null || echo "kill -0 now fails: process is gone"
timeout 0.3 sleep 5; echo "timeout exits with $? when the time limit hits"
{ timeout -s KILL 0.3 sleep 5; } 2>/dev/null; echo "with -s KILL: $? (128 + 9)"
```

- `kill -0 PID` sends no signal; it only checks that the process exists and that you may signal it. A PID can be
  reused after the process dies, so it proves existence, not identity.
- `timeout DURATION cmd` (coreutils) sends TERM after the limit and returns **124**; `-k 5s` adds a KILL 5 s later
  if TERM is ignored.
- `pgrep -f pattern` / `pkill -f pattern` find and signal processes by name or command line. They are safer than
  `ps aux | grep x | awk '{print $2}' | xargs kill` (which also matches the grep itself), but still match broadly:
  prefer the PID you started (`$!`), a PID file plus `kill -0`, or a service manager.

```bash
pgrep -f 'node server.js'            # PIDs whose full command line matches
pkill -TERM -f 'node server.js'      # signal them
pkill -0 -f worker && echo running   # existence check by name
```

## wait -n -p: which job finished?

`wait -n` (4.3+) returns when the next job ends; `-p var` (5.1+) stores that job's PID in `var`, so you can map it
back to a task.

```bash run
declare -A name_of=()
for t in build:0 test:3 lint:0; do
  ( sleep 0.1; exit "${t#*:}" ) &
  name_of[$!]=${t%:*}
done
results=()
for _ in 1 2 3; do
  wait -n -p finished; rc=$?
  results+=("${name_of[$finished]} rc=$rc")
done
printf '%s\n' "${results[@]}" | LC_ALL=C sort
```

The finishing order depends on scheduling, so the output is sorted; in a real runner you would log each one as it
arrives and keep a failure count.

## Bash 5.x features worth naming

| Feature | Version | What it gives you |
|---|---|---|
| `EPOCHSECONDS`, `EPOCHREALTIME` | 5.0 | current time without forking `date` (`EPOCHREALTIME` has microseconds) |
| `wait -p VAR`, `wait -n` with PIDs | 5.1 | learn which job finished |
| `${var@U}`, `${var@u}`, `${var@L}`, `${var@K}` | 5.1 | case transforms, key/value listing |
| `shopt -s patsub_replacement` (default on) | 5.2 | `&` in `${var//pat/rep}` means the match |
| `${ cmd; }` and `${| cmd; }` | 5.3 | command substitution in the current shell, no fork |
| `GLOBSORT` | 5.3 | choose how glob results are sorted (`name`, `size`, `mtime`, ...) |
| `source -p PATH file` | 5.3 | search a given path list for the file |

```bash run
start=$EPOCHREALTIME
[[ $EPOCHSECONDS =~ ^[0-9]+$ ]] && echo "EPOCHSECONDS is an integer"
[[ $start == *[.,]* ]] && echo "EPOCHREALTIME has a fractional part"
v="mixed Case"; echo "${v@U} / ${v@u} / ${v@L}"
s="a-b"; echo "patsub_replacement: ${s//-/[&]}"
```

Check the version before relying on these: `(( BASH_VERSINFO[0] > 5 || (BASH_VERSINFO[0] == 5 && BASH_VERSINFO[1] >= 1) ))`.

## Exercise

Start the three tasks below in the background, then use `wait -n -p` in a loop to collect them. Print one line per
task, sorted by name, as `NAME ok` or `NAME failed (RC)`, then `failures=N`.

```bash exercise id=waitp
tasks=(alpha:0 beta:2 gamma:0 delta:1)
# TODO: start ( exit RC ) & for each task, remember name by $!, then wait -n -p
```

```text expect id=waitp
alpha ok
beta failed (2)
delta failed (1)
gamma ok
failures=2
```

```bash solution id=waitp
tasks=(alpha:0 beta:2 gamma:0 delta:1)
declare -A name_of=()
for t in "${tasks[@]}"; do
  ( exit "${t#*:}" ) &
  name_of[$!]=${t%:*}
done
lines=() failures=0
for _ in "${tasks[@]}"; do
  wait -n -p pid; rc=$?
  if (( rc == 0 )); then lines+=("${name_of[$pid]} ok")
  else lines+=("${name_of[$pid]} failed ($rc)"); failures=$((failures + 1)); fi
done
printf '%s\n' "${lines[@]}" | LC_ALL=C sort
echo "failures=$failures"
```

## Interview check

**Q: What is a coprocess and when would you use one?**
> `coproc` starts a background command connected by two pipes, so the script can write requests and read replies from the same long-running process. Use it to avoid forking a tool per line (a persistent `bc` or database client). Watch for output buffering and deadlocks: the helper must flush one reply per request.

**Q: Named pipe vs anonymous pipe?**
> An anonymous pipe (`|`) exists only between a parent's children; a FIFO from `mkfifo` has a path, so unrelated processes can open it. Opens block until both ends are present, and the data stays in memory. Clean up the path with a trap.

**Q: How do you check whether a PID is still alive from a script?**
> `kill -0 "$pid"`: status 0 if the process exists and you may signal it, no signal sent. For your own children, `wait` gives the real exit status. Beware PID reuse; for services, ask the service manager.

**Q: Why not `ps aux | grep myapp | awk '{print $2}' | xargs kill`?**
> It matches the `grep` process itself and any other command line containing the string, and output formats differ between systems. Use the PID you saved, `pgrep`/`pkill` with a precise pattern, or `systemctl stop`.

**Q: How do you put a time limit on a command?**
> `timeout 30 cmd`: TERM after 30 s, exit status 124 on timeout; add `-k 10` to SIGKILL if it ignores TERM. In pure bash you can also poll with `SECONDS` and `kill` a background job, which is what `timeout` saves you from writing.
