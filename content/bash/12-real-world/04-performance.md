---
title: Shell performance
description: Why forks dominate shell run time, builtins vs external commands, avoiding subshells in loops, one awk instead of many pipes, read loops vs awk, xargs -P parallelism, LC_ALL=C, measuring with time, and when to switch languages.
minutes: 14
objectives:
  - Identify the fork/exec costs in a slow script
  - Replace per-line external commands with builtins or a single awk
  - Parallelise safely and measure before and after
---

## Explain it like I'm 10

Shell scripts are usually slow for one main reason: they start lots of little programs. Each start costs time. Making a script faster mostly means starting fewer programs.

Think of making 1,000 sandwiches. If you walk to the shop for each slice of bread, it takes all day. Buying one big loaf and working at your bench is far faster. Calling an outside program inside a loop is the walk to the shop; using a builtin or one awk program is the big loaf.

Tiny example: a loop that runs echo "$x" | cut -c1 for 10,000 lines starts 20,000 programs. Using ${x:0:1} starts none. Setting LC_ALL=C can make sort and grep much faster too.

Measure with time before and after, so you know the change helped.

Words to know:
- **Fork**: creating a new process, which is costly.
- **Builtin**: a command inside bash, which needs no fork.
- **External command**: a separate program file.
- **Subshell**: a copy of the shell, also costly.
- **xargs -P**: run work in parallel.
- **LC_ALL=C**: use simple byte rules for text, which is faster.
- **time**: measures how long a command takes.

## Where the time goes

Starting a process means `fork()` + `execve()` + dynamic linking: roughly 0.5 to 2 ms on Linux and far more on Git
Bash (Windows has no fork; it is emulated). A builtin or parameter expansion costs microseconds. So the rule is:

> **Count the processes you start per input line.** A loop over 100,000 lines that runs `echo | cut` per line starts
> 200,000 processes.

```bash
time bash -c 'for i in {1..2000}; do x=$(echo "$i" | cut -c1); done'   # thousands of forks: seconds
time bash -c 'for i in {1..2000}; do x=${i:0:1}; done'                 # no forks: milliseconds
```

(Timings vary by machine, so this lesson's checked cells compare outputs and process counts, not times.)

## Same result, fewer processes

```bash run
seq 1 2000 | sed 's/^/user/' > users.txt
# 1. per-line externals: 2 processes per line
slow() { while read -r u; do echo "$u" | tr a-z A-Z; done < users.txt | tail -1; }
# 2. builtin expansion: 0 processes per line
fast() { while read -r u; do echo "${u^^}"; done < users.txt | tail -1; }
# 3. one process for the whole file
best() { tr a-z A-Z < users.txt | tail -1; }
echo "fast: $(fast)  best: $(best)"
echo "slow would start $(( $(wc -l < users.txt) * 2 )) processes; fast starts 0 in the loop; best starts 1"
```

## Common rewrites

| Slow | Fast |
|---|---|
| `$(basename "$f")`, `$(dirname "$f")` | `${f##*/}`, `${f%/*}` |
| `$(echo "$s" \| sed 's/a/b/g')` | `${s//a/b}` |
| `$(expr $a + 1)`, `$(echo "$a+1" \| bc)` | `$((a + 1))` |
| `cat f \| grep x \| awk '{print $2}'` | `awk '/x/ {print $2}' f` |
| `grep ... \| wc -l` | `grep -c ...` |
| `while read l; do echo "$l" \| cut -d, -f2; done < f` | `cut -d, -f2 f` |
| `for f in $(find ...); do cmd "$f"; done` | `find ... -exec cmd {} +` |
| `x=$(printf '%05d' "$n")` | `printf -v x '%05d' "$n"` |
| `while read` over 1M lines | one `awk` program |
| `sort` on huge files | `LC_ALL=C sort -S 50% --parallel=4` |

```bash run
printf '%s\n' "a,1" "b,2" "c,3" > d.csv
total=0; while IFS=, read -r _ n; do total=$((total + n)); done < d.csv; echo "bash loop: $total"
awk -F, '{ t += $2 } END { print "awk: " t }' d.csv
printf -v padded '%05d' 42; echo "printf -v: $padded"
```

## Parallelism

```bash run
work() { sleep 0.2; echo "done $1"; }
export -f work
seq 1 6 | xargs -P 6 -I{} bash -c 'work {}' | sort | tr '\n' ' '; echo
```

Six 0.2 s jobs with `-P 6` take about 0.2 s instead of 1.2 s. Mind CPU count (`nproc`), rate limits on remote APIs,
interleaved output (buffer per job), and failure handling (`xargs` returns 123 if any invocation failed).

## Measuring

```bash
time ./script.sh                         # real (wall), user, sys
TIMEFORMAT='%Rs'; time some_function     # bash's time keyword works on functions and pipelines
bash -x script.sh 2>&1 | wc -l           # rough count of commands executed
strace -f -c -e trace=process ./script.sh   # Linux: count fork/exec/clone
PS4='+ $EPOCHREALTIME ' bash -x script.sh   # bash 5: timestamp every traced command
hyperfine './old.sh' './new.sh'          # proper benchmarking with warmup and stats
```

## When to switch languages

If after removing per-line forks it's still slow, or the logic is complex (nested data, JSON, concurrency, error
handling), rewrite the hot part in awk, or the whole thing in Python/Go. Bash's job is orchestration.

## Exercise

Rewrite the slow loop so it uses **no external commands inside the loop** (only builtins and parameter expansion) but
prints exactly the same lines.

```bash exercise id=perf
files=(/var/log/app/web-01.log /srv/data/db-02.log.gz /tmp/cache-03.tmp)
for f in "${files[@]}"; do
  name=$(basename "$f")
  dir=$(dirname "$f")
  stem=$(echo "$name" | cut -d. -f1)
  upper=$(echo "$stem" | tr a-z A-Z)
  echo "$dir $name $stem $upper"
done
```

```text expect id=perf
/var/log/app web-01.log web-01 WEB-01
/srv/data db-02.log.gz db-02 DB-02
/tmp cache-03.tmp cache-03 CACHE-03
```

```bash solution id=perf
files=(/var/log/app/web-01.log /srv/data/db-02.log.gz /tmp/cache-03.tmp)
for f in "${files[@]}"; do
  name=${f##*/}
  dir=${f%/*}
  stem=${name%%.*}
  upper=${stem^^}
  echo "$dir $name $stem $upper"
done
```

## Interview check

**Q: Why are shell loops slow?**
> Mostly not the loop itself but the processes started inside it: each external command or `$( )` costs a fork and exec (milliseconds). Use builtins and parameter expansion, or move the whole loop into one awk/sed/grep invocation.

**Q: What is a "useless use of cat"?**
> `cat file | cmd` where `cmd file` or `cmd < file` works: an extra process and pipe for nothing. Minor alone, but it also forces a subshell for `while read` loops.

**Q: How do you parallelise a shell job?**
> `xargs -P N`, GNU `parallel`, or background jobs with `wait -n` for a concurrency limit. Collect exit codes and keep outputs separate.

**Q: Why does `LC_ALL=C` speed up sort and grep?**
> Locale-aware collation and multibyte character handling are expensive; the C locale compares bytes. It also makes ordering deterministic across machines.

**Q: How do you find what's slow in a script?**
> `time` around sections, `PS4='+ $EPOCHREALTIME '` with `set -x` to timestamp each command, `strace -c` to count process creation, and benchmarking alternatives with `hyperfine`.
