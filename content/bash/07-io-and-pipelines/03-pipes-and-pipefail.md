---
title: Pipes, pipefail and PIPESTATUS
description: How a pipeline connects processes concurrently, buffering and SIGPIPE, the exit status of a pipeline, set -o pipefail, PIPESTATUS, and tee.
minutes: 13
objectives:
  - Explain what the kernel does for cmd1 | cmd2
  - Get correct failure detection from pipelines
  - Use PIPESTATUS and tee
---

## Explain it like I'm 10

A pipe joins two programs so the output of the first flows straight into the input of the second. All the programs in a pipeline run at the same time.

Think of a line of children passing buckets of water. Each child starts as soon as buckets arrive; nobody waits for the whole job to finish. If the last child stops early, the earlier ones get told "nobody is catching any more" and stop too.

Tiny example: cat log.txt | grep error | wc -l counts error lines. By default, the pipeline's result is only the last command's result, so if cat fails but wc works, the whole thing looks fine. Turning on pipefail fixes that.

Words to know:
- **Pipe (|)**: connects one program's output to the next one's input.
- **Pipeline**: a chain of piped commands.
- **pipefail**: makes the pipeline fail if any command in it fails.
- **PIPESTATUS**: an array of every command's exit code from the last pipeline.
- **SIGPIPE**: the signal a writer gets when the reader has gone away.
- **Buffering**: holding output in chunks before passing it on.

## What a pipe is

`a | b` asks the kernel for a **pipe** (a small in-memory buffer, 64 KiB on Linux), forks both processes, connects
a's stdout to the write end and b's stdin to the read end. They run **at the same time**. When the buffer is full,
`a` blocks; when empty, `b` blocks. When `b` exits early (like `head`), the next write by `a` gets **SIGPIPE** and
`a` dies quietly.

```bash run
seq 1 1000000 | head -3          # seq is killed by SIGPIPE after head exits
echo "PIPESTATUS: ${PIPESTATUS[*]}"
```

`141` = 128 + 13 (SIGPIPE). That status is normal for producer commands and a source of false failures under
`pipefail` (see below).

## A pipeline's status is the last command's

```bash run
false | true;  echo "false | true -> $?"
true | false;  echo "true | false -> $?"
grep nomatch /no/such/file 2>/dev/null | sort; echo "failing grep hidden by sort -> $?"
set -o pipefail
grep nomatch /no/such/file 2>/dev/null | sort; echo "with pipefail -> $?"
false | true; echo "false | true with pipefail -> $?"
set +o pipefail
```

With `pipefail`, the pipeline's status is that of the **rightmost command that failed**, or 0 if all succeeded.
Without it, `curl ... | tar xz` "succeeds" even when the download failed.

## PIPESTATUS

`PIPESTATUS` holds every status of the last pipeline. Read it **immediately**: any command overwrites it.

```bash run
printf 'b\na\n' | grep -q zzz | sort
codes=("${PIPESTATUS[@]}")
echo "statuses: ${codes[*]}"
(exit 2) | (exit 0) | (exit 5); echo "${PIPESTATUS[0]} ${PIPESTATUS[1]} ${PIPESTATUS[2]}"
```

## The SIGPIPE false alarm

```bash run
set -o pipefail
yes | head -1 >/dev/null; echo "yes | head with pipefail -> $? (141: yes got SIGPIPE)"
{ yes || true; } | head -1 >/dev/null; echo "guarded -> $?"
set +o pipefail
```

Under `set -euo pipefail` a pipeline like `cmd | head -1` can kill your script for no real reason when cmd writes
more than the pipe buffer. Guard the producer, or use a consumer that reads all of its input, such as
`awk 'NR==1'` or `sed -n 1p`. Note that `grep -m1` and `sed 1q` do **not** help: they exit after the first line, just
like `head`, so the producer still gets SIGPIPE.

## tee

`tee file` copies stdin to stdout and to the file: log and keep going.

```bash run
printf 'one\ntwo\n' | tee copy.txt | wc -l
cat copy.txt
printf 'three\n' | tee -a copy.txt >/dev/null; wc -l < copy.txt
```

## Stderr in pipes

Only stdout goes through `|`. To pipe both, `cmd 2>&1 | grep` (or `cmd |& grep` in bash).

```bash run
noisy() { echo out; echo err >&2; }
noisy 2>/dev/null | sed 's/^/piped: /'
noisy 2>&1 | sed 's/^/piped: /'
```

## Exercise

Write `safe_count FILE PATTERN` that prints the number of lines matching PATTERN in FILE via `grep | wc -l`, but
returns status 2 (and prints nothing) if the file is unreadable. Use `PIPESTATUS` (grep returns 2 on errors and 1
for "no match", which is not an error).

```bash exercise id=pipes
printf 'error a\nok\nerror b\n' > app.log
safe_count() {
  # TODO
  :
}
safe_count app.log error; echo "rc=$?"
safe_count app.log zzz;   echo "rc=$?"
safe_count missing.log x; echo "rc=$?"
```

```text expect id=pipes
2
rc=0
0
rc=0
rc=2
```

```bash solution id=pipes
printf 'error a\nok\nerror b\n' > app.log
safe_count() {
  local out
  out=$(grep -- "$2" "$1" 2>/dev/null | wc -l; exit "${PIPESTATUS[0]}")
  local rc=$?
  (( rc >= 2 )) && return 2
  echo $((out))
}
safe_count app.log error; echo "rc=$?"
safe_count app.log zzz;   echo "rc=$?"
safe_count missing.log x; echo "rc=$?"
```

`$((out))` normalises `wc` output (BSD `wc` pads with spaces).

## Interview check

**Q: What is the exit status of `cmd1 | cmd2`?**
> The exit status of `cmd2`, unless `set -o pipefail`, in which case it is the status of the last (rightmost) command that failed, or 0.

**Q: Do the commands of a pipeline run sequentially?**
> No, concurrently, each in its own process (in bash, each in a subshell unless `lastpipe` is on for the last one). The pipe buffer provides back-pressure.

**Q: How do you get the status of the first command in a pipeline?**
> `${PIPESTATUS[0]}` right after the pipeline, or `set -o pipefail`. Copy the array immediately since the next command resets it.

**Q: Why might `set -o pipefail` make `producer | head -1` fail?**
> `head` exits after one line; the producer's next write raises SIGPIPE and it exits with 141, which pipefail reports. Guard with `|| true` on the producer, or use a consumer that reads all input.

**Q: How do you pipe stderr but not stdout?**
> `cmd 2>&1 >/dev/null | grep x` (order matters: fd 2 copies the pipe, then fd 1 goes to /dev/null), or swap them with a spare descriptor.
