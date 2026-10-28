# Bash & shell scripting track: topic checklist (acceptance test)

Sources consulted:
- GNU Bash Reference Manual, Edition 5.3 (expansions, quoting, redirections, builtins, `set`, `shopt`, conditional expressions) (https://www.gnu.org/software/bash/manual/bash.html)
- bash-5.3 release announcement, bug-bash list, July 2025 (`${ cmd; }` command substitution, `GLOBSORT`, `source -p`) (https://lists.gnu.org/archive/html/bug-bash/2025-07/msg00005.html)
- POSIX.1-2024 Shell Command Language (https://pubs.opengroup.org/onlinepubs/9799919799/utilities/V3_chap02.html)
- Greg's Wiki: BashPitfalls and BashFAQ (word splitting, `while read`, `set -e`) (https://mywiki.wooledge.org/BashPitfalls, https://mywiki.wooledge.org/BashFAQ/105)
- ShellCheck wiki (SC2086, SC2046, SC2155, SC2164, ...) (https://www.shellcheck.net/wiki/)
- GNU Awk User's Guide (https://www.gnu.org/software/gawk/manual/gawk.html) and GNU sed manual (https://www.gnu.org/software/sed/manual/sed.html)
- techprep.app, "89 Bash Interview Questions and Answers (2026)" (https://www.techprep.app/blog/bash-interview-questions)
- hyring.com, "Top 60 Shell Scripting Interview Questions (2026)" (https://hyring.com/jobseeker-toolkit/interview-questions/technical/shell-scripting)
- golinuxcloud, scenario-based shell scripting interview questions (https://www.golinuxcloud.com/shell-scripting-interview-questions-with-answers/)
- hackr.io, "Top 90 Shell Scripting Interview Questions" (https://hackr.io/blog/shell-scripting-interview-questions-and-answers)

Status legend: Covered = real explanation plus a runnable example or exercise. Paths are `content/bash/<module>/<lesson>`.
Runtime note: cells run in Git Bash (bash 5.2) or Linux bash. chmod on NTFS, terminal signals, cron, systemd and SSH are
taught in static fences plus faithful runnable simulations (mode arithmetic, self-sent signals, schedule matching).

## Core topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Terminal vs shell vs kernel; interactive/login/non-interactive shells; startup files | 01/01 | Covered |
| 2 | Builtins vs externals vs keywords vs aliases vs functions; `type`, `command`, PATH lookup, `hash` | 01/02 | Covered |
| 3 | Running scripts: shebang, `bash script`, `./script`, `source`, `exec`, `bash -c` | 01/03 | Covered |
| 4 | Navigation, paths, `.`/`..`, `cd -`, `pushd`/`popd`, `mkdir -p`, `ls` | 02/01 | Covered |
| 5 | Permissions: rwx, octal/symbolic chmod, umask arithmetic, owners, setuid/setgid/sticky | 02/02 | Covered |
| 6 | Globbing: `*`, `?`, `[...]`, nullglob, dotglob, failglob, extglob, globstar; globs vs regex | 02/03 | Covered |
| 7 | Quoting: single, double, `$'...'`, backslash | 03/01 | Covered |
| 8 | Word splitting and globbing of unquoted expansions; `"$@"` vs `$*` | 03/02 | Covered |
| 9 | Variables, environment, `export`, `env`, `VAR=x cmd`, `readonly`, `declare` | 03/03 | Covered |
| 10 | Parameter expansion: defaults, length, substrings, `#`/`%`, `//`, case, indirection, `@Q` | 04/01 | Covered |
| 11 | Arithmetic: `$(( ))`, `(( ))`, `let`, integers only, bases, floats via awk | 04/02 | Covered |
| 12 | Command substitution, brace and tilde expansion, expansion order | 04/03 | Covered |
| 13 | Exit codes, `$?`, `&&`/`||`, `!`, 0/1/2/126/127/128+n | 05/01 | Covered |
| 14 | `[ ]` vs `[[ ]]` vs `(( ))`, test operators, `=~`, BASH_REMATCH | 05/02 | Covered |
| 15 | Loops: for, C-style for, while, until, break/continue | 05/03 | Covered |
| 16 | `case` statements | 05/04 | Covered |
| 17 | Functions: args, `local`, return vs output, dynamic scope, namerefs | 06/01 | Covered |
| 18 | Indexed arrays, slices, `"${a[@]}"`, `mapfile` | 06/02 | Covered |
| 19 | Associative arrays | 06/03 | Covered |
| 20 | Redirection: `>`, `>>`, `<`, `2>`, `2>&1` order, `&>`, `/dev/null`, noclobber, `exec` fds | 07/01 | Covered |
| 21 | Here-docs (quoted/unquoted, `<<-`) and here-strings | 07/02 | Covered |
| 22 | Pipes, pipeline status, `pipefail`, `PIPESTATUS` | 07/03 | Covered |
| 23 | Process substitution, subshells vs `{ }`, while-read-in-pipe bug, `lastpipe` | 07/04 | Covered |
| 24 | IFS and `read -r`, `read -a`, `-d ''` | 08/03 | Covered |
| 25 | grep with BRE/ERE and common flags | 09/01 | Covered |
| 26 | sed: substitute, addresses, ranges, `-n`, `-i` | 09/02 | Covered |
| 27 | awk: fields, patterns, BEGIN/END, arrays, printf, `-F`, `-v` | 09/03, 09/04 | Covered |
| 28 | cut, sort, uniq, tr, wc, head, tail, paste | 09/05 | Covered |
| 29 | find (tests, `-exec {} +`), xargs (`-0`, `-n`, `-I`) | 09/06 | Covered |
| 30 | getopts and argument parsing, `shift`, long options | 10/01 | Covered |

## Senior topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Job control: `&`, `$!`, `wait`, `wait -n`, jobs/fg/bg, nohup, disown | 08/01 | Covered |
| 2 | Signals and `trap`: EXIT, ERR, INT, TERM, 128+n, SIGKILL, PID 1 in containers | 08/02 | Covered |
| 3 | `set -euo pipefail` and its pitfalls, `inherit_errexit` | 10/02 | Covered |
| 4 | Debugging: `set -x`, `PS4`, `bash -n`, ERR traps, `caller`, ShellCheck | 10/03 | Covered |
| 5 | Script structure: main, usage, stderr logging, `mktemp` + trap, locking | 10/04 | Covered |
| 6 | POSIX sh vs bash, dash, macOS bash 3.2 / BSD tools, Git Bash quirks | 11/01 | Covered |
| 7 | cron syntax and pitfalls; systemd services and timers | 11/02 | Covered |
| 8 | SSH: keys, config, remote commands and quoting, scp/rsync | 11/03 | Covered |
| 9 | Log parsing pipelines | 12/01 | Covered |
| 10 | Backups and rotation, atomic writes | 12/02 | Covered |
| 11 | Deploy/CI helpers: retries with backoff, idempotency, locks, health checks | 12/03 | Covered |
| 12 | Performance: forks, builtins vs externals, `xargs -P`, when to switch languages | 12/04 | Covered |
| 13 | Security: `eval` injection, `--`, untrusted filenames, PATH | 10/04, 13/01 | Covered |
| 14 | Bash 5.x features: `${ cmd; }` (5.3), `wait -n -p`, `EPOCHSECONDS`, `${var@Q}` | 04/03, 04/01, 08/04 | Covered |

## Top 20 asked questions
| # | Question | Source | Lesson |
|---|---|---|---|
| 1 | `$@` vs `$*`? | https://www.techprep.app/blog/bash-interview-questions | 03/02, 13/01 |
| 2 | Single vs double quotes? | https://hyring.com/jobseeker-toolkit/interview-questions/technical/shell-scripting | 03/01 |
| 3 | Why quote variables? What is word splitting? | https://mywiki.wooledge.org/BashPitfalls | 03/02 |
| 4 | `[ ]` vs `[[ ]]`? | https://www.techprep.app/blog/bash-interview-questions | 05/02 |
| 5 | What is `$?`; exit code conventions? | https://hyring.com/jobseeker-toolkit/interview-questions/technical/shell-scripting | 05/01 |
| 6 | Explain `set -euo pipefail`; when does `set -e` not fire? | https://www.golinuxcloud.com/shell-scripting-interview-questions-with-answers/ | 10/02 |
| 7 | What does `2>&1` do; why does order matter? | https://hackr.io/blog/shell-scripting-interview-questions-and-answers | 07/01 |
| 8 | Source vs execute a script? | https://www.techprep.app/blog/bash-interview-questions | 01/03 |
| 9 | Why is my variable empty after `cmd | while read`? | https://mywiki.wooledge.org/BashFAQ/024 | 07/04 |
| 10 | Read a file line by line correctly? | https://mywiki.wooledge.org/BashFAQ/001 | 08/03 |
| 11 | Parse command-line options? | https://hackr.io/blog/shell-scripting-interview-questions-and-answers | 10/01 |
| 12 | Clean up temp files on exit / Ctrl+C? | https://www.golinuxcloud.com/shell-scripting-interview-questions-with-answers/ | 08/02 |
| 13 | How do you debug a shell script? | https://hyring.com/jobseeker-toolkit/interview-questions/technical/shell-scripting | 10/03 |
| 14 | Count unique IPs / top 10 URLs in a log | https://www.golinuxcloud.com/shell-scripting-interview-questions-with-answers/ | 12/01 |
| 15 | grep vs sed vs awk? | https://hyring.com/jobseeker-toolkit/interview-questions/technical/shell-scripting | 09/04 |
| 16 | Environment vs shell variables; `export`? | https://www.techprep.app/blog/bash-interview-questions | 03/03 |
| 17 | Run jobs in the background and wait? | https://www.techprep.app/blog/bash-interview-questions | 08/01 |
| 18 | `find -exec \;` vs `+` vs xargs; filenames with spaces | https://hackr.io/blog/shell-scripting-interview-questions-and-answers | 09/06 |
| 19 | How do function return values work? | https://ad.intervue.io/blog/advanced-bash-interview-questions-to-hire-experienced-candidates | 06/01 |
| 20 | POSIX sh vs bash; portability? | https://www.techprep.app/blog/bash-interview-questions | 11/01 |

## Hands-on tasks
| # | Task | Lesson |
|---|---|---|
| 1 | Compute octal modes and umask results | 02/02 |
| 2 | Bulk-rename files by extension safely | 02/03 |
| 3 | Fix an unquoted script for filenames with spaces | 03/02 |
| 4 | dirname/basename/extension with parameter expansion | 04/01 |
| 5 | Validate input with `[[ =~ ]]` | 05/02 |
| 6 | Word frequency with associative arrays | 06/03 |
| 7 | Capture stdout and stderr separately | 07/01 |
| 8 | Parallel jobs with collected exit codes | 08/01 |
| 9 | Temp-dir cleanup with `trap EXIT` | 08/02 |
| 10 | Parse CSV with `IFS=, read -r` | 08/03 |
| 11 | awk group-by report | 09/04 |
| 12 | getopts CLI with usage | 10/01 |
| 13 | Log parsing: top N and status distribution | 12/01 |
| 14 | Backup rotation keeping last N | 12/02 |
| 15 | Retry with exponential backoff | 12/03 |
| 16 | Debug-this-script round | 13/03 |

## Auditor additions

Added by the independent audit (2026-10-27) after checking the list against the GNU Bash manual (5.3), BashFAQ/BashPitfalls,
the ShellCheck wiki and current interview lists (hyring.com 2026, linuxteck.com 2026 "Linux Shell Scripting Interview Questions",
flowchart-learning-docs bash interview set).

### Core
| # | Topic | Lesson | Status |
|---|---|---|---|
| 31 | `printf` formats, `printf -v`, `%q` vs echo | 03/01, 04/03 | Covered |

### Senior
| # | Topic | Lesson | Status |
|---|---|---|---|
| 15 | Coprocesses (`coproc`) and named pipes (`mkfifo`), buffering deadlocks | 08/04 | Covered |
| 16 | Process control from scripts: `kill -0`, `pgrep`/`pkill`, `timeout` (124, `-k`), PID reuse | 08/04 | Covered |
| 17 | Testing shell code: source guard, dependency injection, bats-core, CI lint (shellcheck/shfmt) | 10/05 | Covered |
| 18 | JSON in shell scripts: jq filters, `--arg`/`--argjson`, why not grep/sed | 10/05 | Covered |

### Hands-on
| # | Task | Lesson |
|---|---|---|
| 17 | Bounded-concurrency fan-out with `wait -n` | 08/01 (run cell), 08/04 (exercise `waitp`) |
| 18 | Two-file join with awk `NR==FNR` | 09/04 (run cell) |
| 19 | Talk to a coprocess / FIFO; time-limit a command | 08/04 (run cells) |
| 20 | Write an assertion helper / mini test harness | 10/05 (exercise `assertstatus`) |
