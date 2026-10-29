# Bash track audit

Auditor: independent pass, 2026-10-27. Checklist: `audit/topics/bash.md` (30 core + 1 added, 14 senior + 4 added,
20 top questions, 16 hands-on + 4 added). Every lesson (47 original + 2 new) was read in full, and every run cell and
solution was executed in Git Bash 5.2.37 (a fresh temp folder, with setup + cell written to `cell.sh`) and compared
with its prose.

## Final scores

| Area | Round 1 (after strengthening the checklist) | Round 2 (final) |
|---|---|---|
| Core (31) | 31 Covered, 0 Partial, 0 Missing = 100% | 31 Covered = **100%** |
| Senior (18) | 13 Covered, 4 Partial, 1 Missing = 72.2% | 18 Covered = **100%** |
| Top-20 (20) | 20 Covered = 100% | 20 Covered = **100%** |
| Hands-on (20) | 18 Covered, 0 Partial, 2 Missing = 90.0% | 20 Covered = **100%** |

Two rounds. Against the author's original checklist, round 1 was core 30/30, senior 13/14 (S14 Partial: `EPOCHSECONDS`
was not taught anywhere and `wait -n -p` was one sentence with no example), top-20 20/20, hands-on 16/16.

Final verify line: `49 lessons, 52 exercises, 52 passed, 0 failed, 0 structural problems, 0 run-cell warnings`

## Per-item grades (final)

Core
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | terminal/shell/kernel, startup files | Covered | 01/01 "Three layers", "Interactive, login, non-interactive" |
| 2 | lookup order, type/command/hash | Covered | 01/02 "The lookup order", "`type`, `command`, `which`" |
| 3 | shebang, source, exec, bash -c | Covered | 01/03 all sections |
| 4 | navigation, pushd/popd, cp/mv/rm | Covered | 02/01 |
| 5 | permissions, umask, special bits | Covered | 02/02 "umask", "Special bits" |
| 6 | globbing and shopt options | Covered | 02/03 |
| 7 | quoting forms | Covered | 03/01 table + "Quote removal" |
| 8 | word splitting, `"$@"` vs `$*` | Covered | 03/02 |
| 9 | variables, export, env | Covered | 03/03 |
| 10 | parameter expansion | Covered | 04/01 |
| 11 | arithmetic | Covered | 04/02 incl. octal trap, `set -e` trap |
| 12 | command substitution, brace/tilde, expansion order | Covered | 04/03 (order corrected, see below) |
| 13 | exit codes | Covered | 05/01 |
| 14 | `[ ]` / `[[ ]]` / `(( ))`, `=~` | Covered | 05/02 |
| 15 | loops | Covered | 05/03 |
| 16 | case, `;&`, `;;&` | Covered | 05/04 |
| 17 | functions, dynamic scope, namerefs | Covered | 06/01 |
| 18 | indexed arrays, mapfile | Covered | 06/02 |
| 19 | associative arrays | Covered | 06/03 |
| 20 | redirection, fd order, exec fds | Covered | 07/01 |
| 21 | here-docs, here-strings | Covered | 07/02 |
| 22 | pipes, pipefail, PIPESTATUS | Covered | 07/03 |
| 23 | subshells, process substitution, lastpipe | Covered | 07/04 |
| 24 | IFS and read | Covered | 08/03 |
| 25 | grep BRE/ERE | Covered | 09/01 |
| 26 | sed | Covered | 09/02 |
| 27 | awk | Covered | 09/03, 09/04 |
| 28 | coreutils filters | Covered | 09/05 |
| 29 | find/xargs | Covered | 09/06 |
| 30 | getopts, long options | Covered | 10/01 |
| 31 (added) | printf, printf -v, %q | Covered | 03/01 "echo vs printf", 04/03 |

Senior
| # | Item | Round 1 | Final | Evidence |
|---|---|---|---|---|
| 1 | job control, wait, wait -n | Covered | Covered | 08/01 |
| 2 | signals, trap, PID 1 | Covered | Covered | 08/02 |
| 3 | strict mode pitfalls | Covered | Covered | 10/02 |
| 4 | debugging, PS4, ERR stack | Covered | Covered | 10/03 |
| 5 | script structure, locks, atomic writes | Covered | Covered | 10/04 |
| 6 | POSIX vs bash, macOS, Git Bash | Covered | Covered | 11/01 |
| 7 | cron, systemd timers | Covered | Covered | 11/02 |
| 8 | SSH quoting and automation | Covered | Covered | 11/03 |
| 9 | log parsing | Covered | Covered | 12/01 |
| 10 | backups and rotation | Covered | Covered | 12/02 |
| 11 | deploy/CI helpers | Covered | Covered | 12/03 |
| 12 | performance | Covered | Covered | 12/04 |
| 13 | security | Covered | Covered | 10/04 "Security checklist", 04/03 "eval" |
| 14 | bash 5.x features | Partial | Covered | 04/03 `${ cmd; }`; new 08/04 "wait -n -p", "Bash 5.x features worth naming" (EPOCHSECONDS/EPOCHREALTIME, @U/@u/@L, patsub_replacement, GLOBSORT, source -p, with versions) |
| 15 (added) | coproc, mkfifo | Partial | Covered | was one list item in 07/04 and one table cell in 11/01; now 08/04 "Coprocesses", "Named pipes" |
| 16 (added) | kill -0, pgrep/pkill, timeout | Partial | Covered | `timeout` was one sentence in 12/03; now 08/04 "Is it still running?" |
| 17 (added) | testing (bats, source guard, injection) | Partial | Covered | bats was a name-drop in 10/03; now 10/05 |
| 18 (added) | JSON with jq | Missing | Covered | only a table row in 09/04; now 10/05 "JSON: use jq" |

Top-20: all 20 Covered; each answered in 13/01 and taught at depth in the lesson it cites (read in full: 03/02, 03/01,
05/02, 05/01, 10/02, 07/01, 01/03, 07/04, 08/03, 10/01, 08/02, 10/03, 12/01, 09/04, 03/03, 08/01, 09/06, 06/01, 11/01).

Hands-on: tasks 1-16 each have a checked exercise in the lesson named in the checklist (mode, rename, fix, paths,
semver, status, logged, probe, cleanup, passwd, report, getopts, badips, rotate, backoff, dbg1-dbg4). Added 17 and 18
are practised by run cells (08/01, 09/04) plus exercise `waitp`; 19 by the 08/04 run cells; 20 by exercise
`assertstatus` in 10/05.

## Fact and output corrections

1. 03/01: the `$'...'` escape list showed a literal `é` instead of the escape; now `é` (bash 4.2+).
2. 04/03: expansion order. The manual groups tilde expansion with parameter, arithmetic and command substitution in
   one left-to-right pass (it is not a separate step before them). Fixed the list, the cell comment and the interview
   answer, and explained the real rule (tilde expansion applies only to a literal unquoted `~`).
3. 07/03: claimed `grep -m1` avoids the SIGPIPE false alarm because it "reads everything". It exits after the first
   match exactly like `head`; corrected, keeping `awk 'NR==1'` / `sed -n 1p`.
4. 07/04: "`wait $!` can retrieve [process substitution status] in bash 5" -> bash 4.4+.
5. 09/06: `-size -1k` described as "smaller"; sizes round up to the unit, so it matches only empty files. Also
   `-mtime +30` really means 31+ days (truncated 24 h periods). Both explained.
6. 10/03: the ShellCheck sample tagged `[ $a == $b ]` with SC3014 in a `#!/bin/bash` file (SC3014 only applies
   under sh) and `echo "$@" | xargs` with SC2145 (which is about mixing a string with an array). Replaced with
   correct examples (SC2145 on `"args: $@"`, plus SC2115 on `rm -rf $dir/*`).
7. 11/01: "dash supports pipefail from 0.5.11" -> 0.5.13 (per the ShellCheck SC3040 page), with a runtime test.
8. 13/02: rapid-fire `local x=$(false); echo $?` -> 0 is only true inside a function (outside, `local` itself
   errors with status 1); qualified.
9. 03/03: the `env -i` cell ended with `grep -c` on zero matches, so the cell exited 1; guarded with `|| true`.
10. 05/01: the grouping cell tested `[ -d out ]` in a fresh folder where `out` never exists, so the demo printed
    nothing and exited 1; it now creates the directory first.
11. 13/04: the git cell printed CRLF warnings on Windows; set `core.autocrlf false` in the throwaway repo.

Exercises whose expected output was worked out by hand (all matched): kinds, mode, hms (90119 s = 25:01:59),
semver, http, url, status, pipes, passwd, report (widget 29.98/3 = 9.99, gadget 23.75), top3 (the 4, cat 3, a/hat
tie at 2), findlog (2 + 1 lines, archive pruned, empty file skipped), strict, trace (PS4 line numbers 3/4),
cron (5 10 15 20), backoff (1 2 4 8->5), predict (2 1 0 1 2 1), badips, collide, waitp, assertstatus. Also
hand-checked run-cell claims: percentiles (p50 52, p90 1200, p99 3000, mean 462.4), revenue sums (94.43 / 98.95),
`wrapper "a b" c` output, `continue 2`/`break 2` trace, `$(( -7 % 3 ))` = -1.

Run cells executed against prose: all 174 original run cells and all 50 original solutions (every lesson), plus the
new lessons. No other mismatches.

## Checklist additions

Core 31; senior 15-18; hands-on 17-20 (see "Auditor additions" in `audit/topics/bash.md`).

New lessons: `content/bash/08-processes-and-input/04-coproc-fifos-and-process-control.md`,
`content/bash/10-robust-scripts/05-testing-and-json.md` (module.json descriptions updated).


## Follow-up fact checks (2026-10-29)
- 11-portability-and-ops/01-posix-and-platforms.md: "dash supports pipefail from 0.5.13". Confirmed: commit "jobs: Implement pipefail option" (Chris Novakovic, 2024-04-05) lands between tags v0.5.12 and v0.5.13; Debian also backported it as a patch in 0.5.12-7 (Closes: #1071238). Reworded to "dash implemented it in April 2024, first released in 0.5.13". Sources: https://git.kernel.org/pub/scm/utils/dash/dash.git/log/?qt=grep&q=pipefail , https://git.kernel.org/pub/scm/utils/dash/dash.git/refs/tags , https://metadata.ftp-master.debian.org/changelogs/main/d/dash/unstable_changelog
