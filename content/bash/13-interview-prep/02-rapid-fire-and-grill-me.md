---
title: Rapid-fire drill and grill-me round
description: Forty fast questions with one-line answers, then a mock interview that drills into one topic with escalating follow-ups, the way a strict senior interviewer does.
minutes: 20
objectives:
  - Answer common bash facts instantly
  - Survive a chain of follow-ups on one concept
  - Predict output of tricky snippets before running them
---

## Explain it like I'm 10

This lesson is practice in two speeds. First, many quick questions with one-line answers. Then a "grill me" round, where an interviewer keeps asking "why?" about one topic until you reach the edge of what you know.

Think of football training. Rapid fire is quick passing drills: fast, short, many times. The grill round is a one-on-one with a coach who keeps adding a defender until you are truly tested.

Tiny example: rapid fire asks "What does $# mean?" and you answer "the number of arguments". The grill round starts with "Why does rm $file delete the wrong files?" and then digs: "What if the file is named -rf? What if the names come from find? What if a name contains a new line?"

There are also "predict the output" puzzles where you guess what a line prints before running it.

Words to know:
- **Rapid fire**: short questions answered in one line.
- **Grill me**: escalating follow-up questions on one topic.
- **Predict the output**: guessing a command's result before running it.
- **Levels deep**: how many follow-ups in a row you can answer.

## Rapid fire (cover the right column)

| Question | Answer |
|---|---|
| Default IFS? | space, tab, newline |
| `$((08))`? | error: 08 is invalid octal; use `10#08` |
| `${#arr[@]}`? | number of elements |
| `${s: -3}` vs `${s:-3}`? | last 3 chars vs default value 3 |
| `${f%.*}`? | remove the shortest `.ext` suffix |
| `${f##*/}`? | basename |
| Exit code of `true \| false`? | 1 (last command) |
| ...with pipefail? | 1 |
| `false \| true` with pipefail? | 1 |
| Where does `set -e` not apply? | conditions, `&&`/`||` lists (non-final), `!`, functions called there |
| What is `:`? | a builtin no-op that returns 0 |
| `exec >log 2>&1`? | redirect the rest of the script's output |
| Can you trap SIGKILL? | no (nor SIGSTOP) |
| 130? 143? 137? | SIGINT, SIGTERM, SIGKILL (128 + n) |
| `cmd &>/dev/null` in sh? | runs cmd in background, then truncates /dev/null: use `>/dev/null 2>&1` |
| `[[ $a == "b*" ]]`? | literal comparison (quoted pattern) |
| `[[ $a == b* ]]`? | glob match |
| `[[ $s =~ ^[0-9]+$ ]]` captures? | `BASH_REMATCH` |
| `local x=$(false); echo $?` (in a function)? | 0 |
| `read` without `-r`? | eats backslashes |
| `declare -A` needed? | yes, or keys become arithmetic indices |
| Associative array order? | unspecified |
| `mapfile -t`? | strips trailing newlines from each line |
| `$(< file)`? | file contents without `cat` |
| `{1..$n}`? | doesn't expand (brace before parameter) |
| `cd dir` in a function? | changes the caller's cwd (same process) |
| `cd dir` in `$( )`? | does not |
| Max exit status? | 255 (mod 256) |
| `find -delete` position? | last |
| `xargs` default splitting? | whitespace + quote processing: use `-0` |
| `uniq` needs? | sorted (adjacent) input |
| `sort -k2` means? | field 2 to end of line; `-k2,2` exactly |
| `tr abc xyz`? | per-character mapping |
| `sed -i` on macOS? | needs a suffix argument: `-i ''` |
| `getopts` long options? | no |
| `shift` without args? | shifts by 1 |
| `$BASHPID` vs `$$`? | current process vs main shell |
| `wait` with no args returns? | 0 |
| `trap - EXIT`? | removes the trap |
| `ulimit -n`? | max open file descriptors |

## Predict the output

Read each line, predict, then run.

```bash run
x=5; ( x=6 ); echo "1: $x"
x=5; { x=6; }; echo "2: $x"
echo "3: $(echo "$(echo a; echo b)" | wc -l)"
arr=(a "b c" d); echo "4: ${#arr[@]} ${#arr[1]}"
s="hello"; echo "5: ${s^} ${s:1:3} ${s/l/L} ${s//l/L}"
set -- x y z; shift 2; echo "6: $# $1"
v=""; echo "7: [${v:-empty}] [${v-unset}]"
f() { return 7; }; f; echo "8: $?"
i=0; while (( i < 3 )); do ((i++)); done; echo "9: $i"
echo "10: $(( 7 / 2 )) $(( -7 % 3 )) $(( 2 ** 10 ))"
```

Answers: 1: 5 (subshell). 2: 6. 3: 2 (two lines). 4: 3 3. 5: Hello ell heLlo heLLo. 6: 1 z. 7: [empty] [] (set
but empty). 8: 7. 9: 3. 10: 3 -1 1024 (remainder takes the sign of the dividend).

## Grill me: quoting, five levels deep

**Interviewer:** Why does this delete the wrong files? `rm $file`
> `$file` is unquoted, so the value is split on whitespace and each piece globbed. A file called `my *.txt` becomes `my` plus every `.txt` file.

**Interviewer:** You add quotes: `rm "$file"`. The file is named `-rf`. What now?
> rm parses it as options. Use `rm -- "$file"` or `rm "./$file"`. `--` ends option parsing.

**Interviewer:** The names come from `find`. You write `for f in $(find . -name '*.tmp'); do rm -- "$f"; done`.
> The command substitution is unquoted, so names are split on spaces/newlines before the loop sees them. Quoting it would make one giant word. Use `find . -name '*.tmp' -exec rm -- {} +` or `-print0 | xargs -0 rm --`.

**Interviewer:** A filename contains a newline. Does `find ... | while read -r f` work?
> No, a newline in the name splits it into two records. Only NUL-delimited streams are safe: `find -print0 | while IFS= read -r -d '' f`.

**Interviewer:** You must run `rm` on a remote host over ssh for that name.
> ssh re-parses the joined arguments on the remote side, so quote for the remote shell: `ssh host "rm -- $(printf %q "$f")"`, or send the list NUL-delimited on stdin to a remote `xargs -0 rm --`.

## Grill me: set -e, five levels deep

**Interviewer:** What does `set -e` do?
> Exits the shell when a simple command, pipeline or list returns non-zero, unless it's in a context where failure is expected.

**Interviewer:** Name those contexts.
> `if`/`while`/`until` conditions, non-final commands of `&&`/`||` lists, commands negated with `!`, non-final pipeline commands (without pipefail).

**Interviewer:** `deploy || rollback`. A command inside `deploy` fails halfway. What happens?
> `set -e` is disabled for the entire body of `deploy` because it's on the left of `||`. The failing command is ignored, `deploy` continues, and probably returns 0, so `rollback` never runs. Each critical step in `deploy` needs explicit `|| return`.

**Interviewer:** You see `local out=$(curl -fsS "$url")`. Problem?
> `local` returns 0 and masks curl's failure. `local out; out=$(curl -fsS "$url")` lets errexit or an explicit check see it.

**Interviewer:** Would you still use `set -e`?
> Yes, as a safety net with `-u` and `pipefail`, an ERR trap for diagnostics, explicit checks on important steps, and tests for failure paths. I wouldn't rely on it as the only error handling.

## Exercise

Predict, then verify: print the number of arguments `count` receives for each call, one per line.

```bash exercise id=predict
count() { echo $#; }
v="a b"; e=""; g="*.none"
# TODO: call count with: $v   "$v"   $e   "$e"   "$v" $e "$e"   $g
```

```text expect id=predict
2
1
0
1
2
1
```

```bash solution id=predict
count() { echo $#; }
v="a b"; e=""; g="*.none"
count $v
count "$v"
count $e
count "$e"
count "$v" $e "$e"
count $g
```

`$g` is unquoted, so it is globbed; nothing matches `*.none`, so (without nullglob) the literal word stays: 1 argument.

## Interview check

**Q: What is printed by `x=1; echo $x > >(cat); x=2`?**
> `1`: the expansion happens before the redirection's process runs; the process substitution receives "1".

**Q: `echo "$(echo "a"; echo "b")"` prints how many lines?**
> Two. Only trailing newlines are removed; inner ones are kept inside double quotes.

**Q: How many processes does `a | b | c` start in bash?**
> Three, each a forked subshell that execs the command (a builtin or function in a pipeline still runs in a subshell).

**Q: What does `exit` inside `$( )` do?**
> Ends only the command-substitution subshell; its status becomes the substitution's status.

**Q: What is `$_` after `mkdir -p /tmp/x/y`?**
> `/tmp/x/y`, the last argument of the previous command, handy for `mkdir -p dir && cd "$_"`.
