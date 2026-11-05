---
title: cron and systemd timers
description: The five cron fields and their operators, the cron environment and its pitfalls (PATH, %, no tty, overlap, timezones, MAILTO), writing cron-safe scripts, and the systemd service + timer alternative with journald, Persistent and RandomizedDelaySec.
minutes: 15
objectives:
  - Read and write crontab schedules
  - Avoid the classic "works in my shell, fails in cron" bugs
  - Replace cron with a systemd timer when you need logging, retries and dependencies
---

## Explain it like I'm 10

cron and systemd timers run commands on a schedule, like every night at 2 a.m. They are how servers do regular chores without a person pressing Enter.

Think of an alarm clock that, instead of ringing, does a chore. You set "minute 0, hour 2, every day" and it runs your backup. But the alarm runs in a bare room: it does not have your usual settings, your PATH, or a screen, so a script that works for you may fail there.

Tiny example: the cron line 0 2 * * * /opt/backup.sh means minute 0, hour 2, any day, any month, any weekday. A systemd timer does the same with two small files and keeps better logs.

Words to know:
- **cron**: a scheduler that runs commands at set times.
- **crontab**: the table of scheduled lines for a user.
- **Five fields**: minute, hour, day of month, month, weekday.
- **cron environment**: the small set of variables cron provides.
- **systemd service / timer**: a unit describing a job and one describing when to run it.
- **journald**: systemd's log store.
- **Overlap**: a new run starting before the last one finished.

Cron and systemd cannot run in this sandbox; schedules and unit files are shown statically, and a small cron matcher
written in bash lets you test schedules.

## crontab syntax

```text
# ┌──── minute (0-59)
# │ ┌──── hour (0-23)
# │ │ ┌──── day of month (1-31)
# │ │ │ ┌──── month (1-12 or jan-dec)
# │ │ │ │ ┌──── day of week (0-7, 0 and 7 = Sunday, or sun-sat)
# │ │ │ │ │
  30 2 * * *     /opt/backup/run.sh            # 02:30 every day
  */15 * * * *   /opt/app/poll.sh              # every 15 minutes
  0 9-17 * * 1-5 /opt/app/report.sh            # on the hour, 9 to 17, Mon-Fri
  0 0 1,15 * *   /opt/app/billing.sh           # 1st and 15th at midnight
  @reboot        /opt/app/start.sh             # also @daily @hourly @weekly @monthly
```

Operators: `*` any, `,` list, `-` range, `/` step. Gotcha: if **both** day-of-month and day-of-week are restricted,
cron runs when **either** matches (`0 0 13 * 5` = every 13th AND every Friday).

Manage with `crontab -e` (edit), `crontab -l` (list), system-wide files in `/etc/cron.d/` (with a user column).

## A cron matcher in bash

```bash run
field_matches() {   # field_matches SPEC VALUE  (supports * , - /)
  local spec=$1 v=$2 part range step lo hi
  IFS=, read -ra parts <<< "$spec"
  for part in "${parts[@]}"; do
    step=1; range=$part
    [[ $part == */* ]] && { range=${part%/*}; step=${part#*/}; }
    if [[ $range == '*' ]]; then lo=0; hi=59
    elif [[ $range == *-* ]]; then lo=${range%-*}; hi=${range#*-}
    else lo=$range; hi=$range; fi
    (( v >= lo && v <= hi && (v - lo) % step == 0 )) && return 0
  done
  return 1
}
cron_matches() {   # cron_matches "m h dom mon dow" MIN HOUR DOM MON DOW
  local m h dom mon dow; read -r m h dom mon dow <<< "$1"
  field_matches "$m" "$2" && field_matches "$h" "$3" && field_matches "$mon" "$5" || return 1
  if [[ $dom != '*' && $dow != '*' ]]; then
    field_matches "$dom" "$4" || field_matches "$dow" "$6"
  else
    field_matches "$dom" "$4" && field_matches "$dow" "$6"
  fi
}
check() { if cron_matches "$1" "${@:2}"; then echo "match    [$1] at ${*:2}"; else echo "no match [$1] at ${*:2}"; fi; }
#     spec               min hour dom mon dow
check "*/15 * * * *"   30 10 5 6 3
check "*/15 * * * *"   31 10 5 6 3
check "0 9-17 * * 1-5" 0 18 5 6 3
check "0 9-17 * * 1-5" 0 9 5 6 1
check "0 0 13 * 5"     0 0 20 6 5     # Friday the 20th: matches via day-of-week
```

(Simplified: no month or weekday names, no `7` for Sunday, and `*` is treated as 0-59 for every field, which is
harmless for matching but means `*/n` always counts from 0. Real cron counts from each field's minimum, e.g. 1 for
day-of-month.)

## Why it works in your shell but not in cron

| Pitfall | Fix |
|---|---|
| Minimal environment: `PATH=/usr/bin:/bin`, no `.bashrc`, no aliases, no virtualenv/nvm | set `PATH=` at the top of the crontab or script; absolute paths |
| `/bin/sh` runs the line, not bash | `SHELL=/bin/bash` in the crontab, or call a bash script |
| `%` is special (newline) in crontab lines | escape as `\%`: `date +\%F` |
| Output is mailed or lost | redirect: `>> /var/log/job.log 2>&1`, set `MAILTO=` |
| Different working directory (`$HOME`) | `cd` explicitly in the script |
| Overlapping runs when a job is slow | `flock -n /var/lock/job.lock job.sh` |
| Server timezone (often UTC) vs yours | `CRON_TZ=` (cronie) or schedule in UTC |
| No tty: prompts hang, `sudo` asks for passwords | make it non-interactive |
| Missed runs while the machine was off | anacron, or systemd `Persistent=true` |

```text
SHELL=/bin/bash
PATH=/usr/local/bin:/usr/bin:/bin
MAILTO=ops@example.com
15 3 * * * flock -n /var/lock/backup.lock /opt/backup/run.sh >> /var/log/backup.log 2>&1
```

## systemd: service + timer

```ini
# /etc/systemd/system/backup.service
[Unit]
Description=Nightly backup
Wants=network-online.target
After=network-online.target

[Service]
Type=oneshot
User=backup
ExecStart=/opt/backup/run.sh
Nice=10
# environment is explicit and reproducible:
Environment=BACKUP_DIR=/srv/backups

# /etc/systemd/system/backup.timer
[Unit]
Description=Run backup nightly

[Timer]
OnCalendar=*-*-* 03:15:00
Persistent=true           # run at boot if the last run was missed
RandomizedDelaySec=10m    # spread load across a fleet

[Install]
WantedBy=timers.target
```

```bash
systemctl daemon-reload
systemctl enable --now backup.timer
systemctl list-timers                   # next/last run
systemctl start backup.service          # run now
journalctl -u backup.service -n 50      # logs, with exit status
systemd-analyze calendar 'Mon..Fri 09:00'   # validate an OnCalendar expression
```

Why teams move from cron to timers: logs in journald, exit status tracking, no overlap (a oneshot service can't start
twice), dependencies, resource limits (`MemoryMax=`, `CPUQuota=`), sandboxing (`ProtectSystem=strict`), and
`Persistent=`. A service can also be a long-running daemon: `Type=simple`, `Restart=on-failure`, and systemd sends
SIGTERM then SIGKILL after `TimeoutStopSec`.

In Kubernetes the equivalent is a `CronJob` with `concurrencyPolicy: Forbid`.

## Exercise

Using `cron_matches` from above (provided again), print the minutes in hour 10 on Monday 2024-06-03 (dom 3, month 6,
dow 1) at which `5-20/5 10 * * 1-5` fires, on one line.

```bash exercise id=cron
field_matches() {
  local spec=$1 v=$2 part range step lo hi
  IFS=, read -ra parts <<< "$spec"
  for part in "${parts[@]}"; do
    step=1; range=$part
    [[ $part == */* ]] && { range=${part%/*}; step=${part#*/}; }
    if [[ $range == '*' ]]; then lo=0; hi=59
    elif [[ $range == *-* ]]; then lo=${range%-*}; hi=${range#*-}
    else lo=$range; hi=$range; fi
    (( v >= lo && v <= hi && (v - lo) % step == 0 )) && return 0
  done
  return 1
}
cron_matches() {
  local m h dom mon dow; read -r m h dom mon dow <<< "$1"
  field_matches "$m" "$2" && field_matches "$h" "$3" && field_matches "$mon" "$5" || return 1
  if [[ $dom != '*' && $dow != '*' ]]; then field_matches "$dom" "$4" || field_matches "$dow" "$6"
  else field_matches "$dom" "$4" && field_matches "$dow" "$6"; fi
}
# TODO: loop over minutes 0..59 and collect matches
```

```text expect id=cron
5 10 15 20
```

```bash solution id=cron
field_matches() {
  local spec=$1 v=$2 part range step lo hi
  IFS=, read -ra parts <<< "$spec"
  for part in "${parts[@]}"; do
    step=1; range=$part
    [[ $part == */* ]] && { range=${part%/*}; step=${part#*/}; }
    if [[ $range == '*' ]]; then lo=0; hi=59
    elif [[ $range == *-* ]]; then lo=${range%-*}; hi=${range#*-}
    else lo=$range; hi=$range; fi
    (( v >= lo && v <= hi && (v - lo) % step == 0 )) && return 0
  done
  return 1
}
cron_matches() {
  local m h dom mon dow; read -r m h dom mon dow <<< "$1"
  field_matches "$m" "$2" && field_matches "$h" "$3" && field_matches "$mon" "$5" || return 1
  if [[ $dom != '*' && $dow != '*' ]]; then field_matches "$dom" "$4" || field_matches "$dow" "$6"
  else field_matches "$dom" "$4" && field_matches "$dow" "$6"; fi
}
hits=()
for ((m = 0; m < 60; m++)); do
  cron_matches "5-20/5 10 * * 1-5" "$m" 10 3 6 1 && hits+=("$m")
done
echo "${hits[*]}"
```

## Interview check

**Q: What does `*/10 2 * * 1-5` mean?**
> Every 10 minutes (0, 10, ..., 50) during the 02:00 hour, Monday to Friday.

**Q: My script works when I run it but not from cron. What do you check?**
> The environment (PATH, missing variables, no profile), the shell (`/bin/sh`), unescaped `%`, working directory, permissions/user, and where output goes: redirect stdout and stderr to a log to see the error. Run it with `env -i PATH=/usr/bin:/bin /bin/sh -c '...'` to reproduce.

**Q: How do you prevent a cron job from overlapping with itself?**
> Wrap it in `flock -n lockfile cmd`, or use a systemd oneshot service triggered by a timer, which cannot run twice concurrently; in Kubernetes, `concurrencyPolicy: Forbid`.

**Q: Why prefer a systemd timer over cron?**
> Logging in the journal with exit statuses, missed-run catch-up (`Persistent=true`), randomized delays, dependencies on network/mounts, resource limits and sandboxing, and an explicit environment. Cron is simpler and universally available.

**Q: What happens with `0 0 13 * 5`?**
> Because both day-of-month and day-of-week are restricted, it runs on every 13th and also every Friday, not only on Friday the 13th.
