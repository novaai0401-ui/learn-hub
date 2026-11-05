---
title: Background jobs, wait and job control
description: fork/exec and process groups, running jobs with &, $!, wait and wait -n, collecting exit codes from parallel work, limiting concurrency, and interactive job control (jobs, fg, bg, Ctrl+Z, nohup, disown).
minutes: 15
objectives:
  - Run commands in parallel and collect each exit status
  - Limit concurrency with wait -n
  - Explain fg/bg/Ctrl+Z, nohup and disown
---

## Explain it like I'm 10

You can start a command "in the background" so your script keeps going without waiting for it. Later you can wait for those jobs and check how each one did.

Think of putting three cakes in three ovens at once. You do not stand by one oven; you start all three, then wait by the kitchen until they ping, and check whether each cake came out well.

Tiny example: download a & download b & then wait. Each & starts a job; $! gives the newest job's PID, so you can later ask "how did that one do?" with wait PID. wait -n waits for whichever job finishes next, which lets you keep, say, only 4 ovens busy at a time.

When you use a terminal, you can also pause a job with Ctrl+Z and resume it.

Words to know:
- **Background job (&)**: a command that runs while the shell carries on.
- **PID**: the process ID, a number naming a running program.
- **$!**: the PID of the most recent background job.
- **wait**: pause until background jobs finish and get their status.
- **Concurrency limit**: running at most N jobs at once.
- **Job control**: jobs, fg, bg, nohup and disown for managing jobs from a terminal.

## How the shell runs a command

For an external command bash calls `fork()` (copy itself), the child calls `execve()` (replace itself with the
program), and the parent calls `wait()` to collect the **exit status**. Until the parent waits, a finished child is a
**zombie** (just an entry in the process table). If the parent dies first, the child is **re-parented** to PID 1
(or a subreaper), which reaps it.

`cmd &` skips the wait: the shell continues immediately and stores the child's PID in `$!`.

## Parallel work with wait

```bash run
work() { sleep "$2"; echo "$1 done"; return "$3"; }
work A 0.3 0 > A.out & pa=$!
work B 0.1 3 > B.out & pb=$!
work C 0.2 0 > C.out & pc=$!
wait "$pa"; ra=$?
wait "$pb"; rb=$?
wait "$pc"; rc=$?
echo "statuses: A=$ra B=$rb C=$rc"
cat A.out B.out C.out
```

- `wait PID` returns that job's exit status (127 if it is not a child of this shell).
- Plain `wait` waits for all children and returns 0. It **does not** report failures, a classic bug.
- Write parallel output to separate files (or prefix lines) or it interleaves unpredictably.

## Collecting all statuses in a loop

```bash run
check() { sleep 0.1; [[ $1 != bad* ]]; }
declare -A pid_of=()
for host in web1 bad-db web2; do
  check "$host" & pid_of[$host]=$!
done
failed=0
for host in $(printf '%s\n' "${!pid_of[@]}" | sort); do
  if wait "${pid_of[$host]}"; then echo "$host ok"; else echo "$host FAILED"; failed=1; fi
done
echo "overall: $failed"
```

## Bounded concurrency with wait -n

`wait -n` (bash 4.3+) waits for the **next** job to finish and returns its status. Bash 5.1 adds `-p var` to learn
which PID it was.

```bash run
max=2; running=0; done_count=0
task() { sleep 0.1; echo "$1" >> finished.txt; }
for i in 1 2 3 4 5; do
  if (( running >= max )); then wait -n; running=$((running - 1)); fi
  task "job$i" &
  running=$((running + 1))
done
wait
sort finished.txt | tr '\n' ' '; echo
```

For real fan-out of many items, `xargs -P 8 -n 1` or GNU `parallel` are simpler (see the find/xargs lesson).

## Interactive job control (static: needs a terminal)

```text
$ sleep 100            # running in the foreground
^Z                     # Ctrl+Z: tty sends SIGTSTP, job is stopped
[1]+  Stopped   sleep 100
$ bg                   # resume it in the background (SIGCONT)
$ jobs -l              # list jobs with PIDs
$ fg %1                # bring job 1 back to the foreground
$ kill %1              # signal by job number
$ long_task & disown   # remove from the job table: the shell won't send it SIGHUP on exit
$ nohup long_task > out.log 2>&1 &   # ignore SIGHUP, survive logout
```

Job control (`set -m`) is on in interactive shells and off in scripts. When you close a terminal, the shell sends
**SIGHUP** to its jobs; `nohup`, `disown`, `setsid`, `tmux`/`screen`, or a systemd unit keep things alive. For
anything that matters in production, use a service manager, not `nohup`.

## Exercise

Run `probe` for the three ports in parallel and print, sorted by port, `PORT up` or `PORT down` using each job's exit
status, followed by `down=N`.

```bash exercise id=probe
probe() { sleep 0.1; (( $1 % 2 == 0 )); }   # pretend even ports are up
ports=(8080 8081 9000)
# TODO: start each probe in the background, remember its pid, then wait for each
```

```text expect id=probe
8080 up
8081 down
9000 up
down=1
```

```bash solution id=probe
probe() { sleep 0.1; (( $1 % 2 == 0 )); }
ports=(8080 8081 9000)
pids=()
for p in "${ports[@]}"; do probe "$p" & pids+=($!); done
down=0
for i in "${!ports[@]}"; do
  if wait "${pids[i]}"; then echo "${ports[i]} up"; else echo "${ports[i]} down"; down=$((down + 1)); fi
done
echo "down=$down"
```

## Interview check

**Q: How do you run tasks in parallel and fail if any failed?**
> Start each with `&`, save `$!` per task, then `wait "$pid"` for each and check its status. Plain `wait` with no arguments always returns 0 (when all jobs are done) so it hides failures.

**Q: What's a zombie process and an orphan?**
> A zombie has exited but its parent hasn't called `wait` yet, so its process-table entry and exit status remain. An orphan's parent died; it is re-parented to init/PID 1 (or a subreaper), which reaps it. A container whose PID 1 never reaps accumulates zombies, hence `tini` / `docker run --init`.

**Q: `nohup` vs `disown` vs `setsid`?**
> `nohup` starts a command ignoring SIGHUP and redirects output to nohup.out. `disown` removes an already-running job from the shell's table so the shell won't SIGHUP it on exit. `setsid` starts it in a new session with no controlling terminal. A systemd service is the production answer.

**Q: How do you limit concurrency to N jobs in bash?**
> Count running jobs and call `wait -n` when the count reaches N (bash 4.3+), or use `xargs -P N` / GNU `parallel`, or a semaphore with a FIFO.

**Q: What does Ctrl+Z do?**
> The tty driver sends SIGTSTP to the foreground process group, which stops it; the shell regains the terminal and lists the job. `bg` resumes it in the background with SIGCONT, `fg` in the foreground.
