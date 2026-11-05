---
title: Scenario and design questions
description: Open-ended senior questions - design a log-shipping/rotation job, a safe bulk rename, a fleet-wide command runner, a CI entrypoint for a monorepo - with the trade-offs an interviewer listens for, and when the right answer is "not bash".
minutes: 20
objectives:
  - Structure an answer to an open-ended shell design question
  - Cover failure modes, idempotency, concurrency and observability
  - Know when to recommend a different tool
---

## Explain it like I'm 10

Senior interviews often ask open questions like "how would you clean up logs on 300 servers?" There is no single right script. The interviewer wants to hear your plan, the risks you see, and when you would choose a tool other than bash.

Think of planning a class trip. A good plan covers the route, what happens if it rains, who checks the headcount, and when to cancel. A great planner also says "for a trip this big we should hire a bus company", which is like saying "this job needs a real language or a proper tool".

Tiny example: "The disk fills with logs." A good answer: rotate and compress old logs, delete ones older than 14 days, never delete files still being written, run it on a schedule, and alert if the disk stays full.

Words to know:
- **Scenario question**: an open-ended "how would you" problem.
- **Trade-off**: gaining one benefit by giving up another.
- **Fleet**: a large group of servers.
- **Monorepo**: one code repository holding many projects.
- **CI entrypoint**: the main script a CI system runs.
- **Safe bulk operation**: changing many things in a way that can be checked and undone.

## How to answer

1. **Clarify**: inputs, scale, how often, who runs it, what "done" means, what must never happen.
2. **Sketch** the pipeline or steps.
3. **Failure modes**: partial failure, re-runs, concurrent runs, bad input, missing dependencies, signals.
4. **Operability**: logs, exit codes, dry-run, metrics/alerts.
5. **Limits**: when bash stops being the right tool.

## Scenario 1: "Disk on the app servers fills up with logs. Write the cleanup."

What a strong answer covers:
- First ask: can logrotate (`/etc/logrotate.d/app` with `daily`, `rotate 14`, `compress`, `copytruncate` or a
  `postrotate` signal) do it? Usually yes: don't write a script for a solved problem.
- If custom: `find /var/log/app -name '*.log.*' -mtime +14 -delete`, compress older than 1 day with
  `find ... -mtime +1 ! -name '*.gz' -exec gzip {} +`.
- Never delete a file the app still has open (space is not freed until it closes: `lsof +L1` shows it); truncate or
  signal the app to reopen (`SIGHUP`/`USR1`).
- Run from a systemd timer or cron with `flock`, log what was removed, alert on disk usage independently.
- Dry-run flag that prints what would be deleted.

```bash run
mkdir -p logs
for i in 1 2 3 4 5; do printf 'line\n' > "logs/app.log.$i"; done
printf 'live\n' > logs/app.log
cleanup() {   # cleanup DIR KEEP [--dry-run]   keep the KEEP newest rotated files (by rotation number)
  local dir=$1 keep=$2 dry=${3:-} f n
  for f in "$dir"/app.log.*; do
    n=${f##*.}
    [[ $n =~ ^[0-9]+$ ]] || continue
    if (( n > keep )); then
      if [[ $dry == --dry-run ]]; then echo "would delete ${f##*/}"; else rm -f -- "$f"; fi
    fi
  done
}
cleanup logs 3 --dry-run
cleanup logs 3
ls logs | LC_ALL=C sort | tr '\n' ' '; echo
```

## Scenario 2: "Rename 2 million files in S3-synced storage from `IMG_1234.JPG` to `2024/06/img-1234.jpg` by their date."

Listen for:
- Don't loop with `mv` per file from `$(ls)`; stream with `find -print0`, compute the new name in one awk/bash pass,
  and batch.
- **Plan then apply**: generate a mapping file (`old\0new\0`), review a sample, then execute; the mapping doubles as an
  undo log.
- Collisions (two files mapping to the same name): detect with `sort | uniq -d` on targets before moving.
- Idempotent re-runs: skip if the source is gone and the target exists.
- Parallelism with `xargs -0 -P`, but watch the storage's rate limits.
- At this scale, a small Python/Go program using the storage API is often better (no fork per file, proper retries).

## Scenario 3: "Run a command on 300 hosts and report which failed."

- SSH with `BatchMode=yes`, `ConnectTimeout`, pinned host keys, `-n`.
- Bounded parallelism (`xargs -P 20` or `wait -n`), per-host output files, exit codes collected, a summary table,
  and a distinction between ssh failure (255) and command failure.
- Timeouts per host (`timeout 60 ssh ...`), retries for connection errors only.
- At 300 hosts, use Ansible (`ansible all -m shell -a cmd -f 20`), pssh, or the orchestration you already have
  (SSM, Salt). The interviewer wants to hear that.

```bash run
fake_ssh() { case $1 in h3) return 255 ;; h5) echo "disk full"; return 1 ;; *) echo "ok" ;; esac; }
export -f fake_ssh
mkdir -p out
printf '%s\n' h1 h2 h3 h4 h5 | xargs -P 5 -I{} bash -c 'fake_ssh "$1" > "out/$1" 2>&1; echo $? > "out/$1.rc"' _ {}
for h in h1 h2 h3 h4 h5; do
  rc=$(cat "out/$h.rc")
  case $rc in 0) s=ok ;; 255) s="UNREACHABLE" ;; *) s="FAILED($rc): $(cat "out/$h")" ;; esac
  echo "$h $s"
done
```

## Scenario 4: "Design the CI entrypoint for a monorepo."

- One `ci.sh` with subcommands (`lint`, `test`, `build`, `deploy`) via `case`, `set -Eeuo pipefail`, an ERR trap that
  prints the failing command.
- Only build what changed: `git diff --name-only "$BASE"...HEAD | awk -F/ '{print $1"/"$2}' | sort -u`.
- Deterministic: pinned tool versions (a container image), `LC_ALL=C`, no reliance on developer dotfiles.
- Secrets via env/stdin; tracing off around them.
- Fast feedback: parallel per-package jobs, caching keyed on lockfile hashes.
- Locally runnable the same way CI runs it.

```bash run
git init -q -b main repo && cd repo && git config core.autocrlf false
mkdir -p services/api services/web libs/common
echo a > services/api/main.go; echo b > services/web/app.js; echo c > libs/common/util.go
git add . && git commit -q -m "initial"
echo change >> services/api/main.go; echo change >> libs/common/util.go
git add . && git commit -q -m "touch api and common"
git diff --name-only HEAD~1...HEAD | awk -F/ 'NF >= 3 { print $1 "/" $2 }' | LC_ALL=C sort -u
```

## Exercise

Implement the collision check from scenario 2: given `old new` pairs, print each target that more than one source
maps to, followed by its sources, sorted. Print `no collisions` if there are none.

```bash exercise id=collide
mapping='IMG_1.JPG 2024/06/img-1.jpg
IMG_2.JPG 2024/06/img-2.jpg
img_2.jpg 2024/06/img-2.jpg
IMG_3.JPG 2024/07/img-3.jpg
IMG_3.jpeg 2024/07/img-3.jpg'
# TODO: awk ... | sort
```

```text expect id=collide
2024/06/img-2.jpg <- IMG_2.JPG img_2.jpg
2024/07/img-3.jpg <- IMG_3.JPG IMG_3.jpeg
```

```bash solution id=collide
mapping='IMG_1.JPG 2024/06/img-1.jpg
IMG_2.JPG 2024/06/img-2.jpg
img_2.jpg 2024/06/img-2.jpg
IMG_3.JPG 2024/07/img-3.jpg
IMG_3.jpeg 2024/07/img-3.jpg'
out=$(awk '{ n[$2]++; src[$2] = src[$2] " " $1 }
           END { for (t in n) if (n[t] > 1) print t " <-" src[t] }' <<< "$mapping" | LC_ALL=C sort)
echo "${out:-no collisions}"
```

## Interview check

**Q: When would you say "don't use bash for this"?**
> When the task needs structured data (JSON/YAML beyond a `jq` one-liner), complex error handling and retries, concurrency with shared state, unit-testable business logic, Windows support, or high per-item throughput. Then Python or Go, called from a thin shell wrapper if needed.

**Q: How do you make a destructive script safe to run?**
> Dry-run by default or a `--dry-run` flag, validate inputs (non-empty, expected paths), confirm in interactive mode, log every action, keep an undo log or backup, lock against concurrent runs, and make it idempotent.

**Q: Why might deleting a log file not free disk space?**
> A process still has it open; the inode lives until the last descriptor closes. Find it with `lsof +L1`, then restart or signal the process to reopen logs, or truncate (`: > file`) instead of deleting.

**Q: How do you run something on many hosts reliably?**
> Bounded parallel SSH with timeouts and non-interactive options, per-host output and status, retries only for connection errors, and a summary; at scale, Ansible or the platform's run-command service.

**Q: How do you make CI scripts reproducible?**
> Pinned tool versions in a container, explicit environment (`LC_ALL=C`, `TZ=UTC`), no dependency on local dotfiles, strict mode, deterministic ordering, and the same entrypoint locally and in CI.
