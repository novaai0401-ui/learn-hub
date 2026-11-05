---
title: Loops
description: for-in over words, globs and arrays, C-style for, while and until, reading lines, break and continue with levels, loop redirection, and seq vs brace ranges.
minutes: 14
objectives:
  - Choose the right loop form for files, numbers, lines and conditions
  - Use break/continue, including break N
  - Redirect input and output of a whole loop
---

## Explain it like I'm 10

Loops repeat work. A "for" loop walks through a list of items; "while" and "until" loops keep going while a condition holds. Reading a file line by line is a very common loop with a right and a wrong way.

Think of a teacher handing out worksheets. "For each student in the list, give one sheet" is a for loop. "While there are sheets left, keep handing them out" is a while loop. "Skip this student" is continue; "stop handing out now" is break.

Tiny example: for fruit in apple pear plum; do echo "$fruit"; done prints three lines. A safe line reader is while IFS= read -r line; do ...; done < file.txt.

You can also send a whole loop's output to a file or pipe at once.

Words to know:
- **for ... in**: repeat for each word in a list.
- **while / until**: repeat while a command succeeds, or until it does.
- **break / continue**: leave the loop, or skip to the next round.
- **read -r**: read one line without treating backslashes specially.
- **seq / brace range**: ways to make number lists like 1 to 5.
- **Redirection**: sending a loop's input or output to a file.

## for ... in

```bash run
for colour in red "dark green" blue; do echo "colour: $colour"; done
arr=(one "two words" three)
for x in "${arr[@]}"; do echo "item: $x"; done
for i in {1..3}; do printf '%s ' "$i"; done; echo
for ((i = 0; i < 10; i += 3)); do printf '%s ' "$i"; done; echo
set -- a b c
for arg; do printf '<%s>' "$arg"; done; echo "   (bare 'for arg' loops over \"\$@\")"
```

## while and until

```bash run
n=1
while (( n <= 64 )); do printf '%s ' "$n"; n=$((n * 2)); done; echo
tries=0
until (( tries >= 3 )); do tries=$((tries + 1)); echo "attempt $tries"; done
```

`until cond` is `while ! cond`. Typical use: `until curl -fs http://localhost:8080/health; do sleep 1; done`.

## Reading lines: the right way

```bash run
printf 'alpha\n  indented line\nback\\slash\nno newline at end' > in.txt
while IFS= read -r line || [[ -n $line ]]; do
  printf '[%s]\n' "$line"
done < in.txt
```

- `IFS=` keeps leading/trailing whitespace. `-r` keeps backslashes.
- `|| [[ -n $line ]]` processes a final line that has no trailing newline (read returns 1 but fills the var).
- The redirection goes after `done`, so the loop runs in the current shell (no pipe, no subshell: variables survive).
  The IFS/read lesson in module 8 goes deeper.

## break, continue, levels

```bash run
for i in 1 2 3 4 5 6; do
  (( i % 2 == 0 )) && continue
  (( i > 4 )) && break
  echo "odd $i"
done
for a in 1 2 3; do
  for b in x y z; do
    [[ $b == y ]] && continue 2      # next iteration of the OUTER loop
    [[ $a == 3 ]] && break 2         # leave both loops
    echo "$a$b"
  done
done
```

## Redirecting and piping a whole loop

```bash run
for i in 3 1 2; do echo "$i"; done | sort -n | tr '\n' ' '; echo
for f in a b; do echo "line for $f"; done > loop.out
wc -l < loop.out
```

One redirection for the whole loop opens the file once, which is faster than `>>` on every iteration.

## Infinite loops and timeouts

```bash
while true; do do_work || break; sleep 5; done
while :; do ...; done                       # ':' is a builtin that returns 0
timeout 30 bash -c 'until nc -z db 5432; do sleep 1; done'   # bounded wait for a port
```

## Exercise

FizzBuzz, interview edition: for 1 to 15, print `Fizz` for multiples of 3, `Buzz` for 5, `FizzBuzz` for both,
otherwise the number, all on one line separated by spaces.

```bash exercise id=fizz
for ((i = 1; i <= 15; i++)); do
  # TODO
  :
done
echo
```

```text expect id=fizz
1 2 Fizz 4 Buzz Fizz 7 8 Fizz Buzz 11 Fizz 13 14 FizzBuzz
```

```bash solution id=fizz
out=()
for ((i = 1; i <= 15; i++)); do
  s=""
  (( i % 3 == 0 )) && s+=Fizz
  (( i % 5 == 0 )) && s+=Buzz
  out+=("${s:-$i}")
done
echo "${out[*]}"
```

## Interview check

**Q: How do you loop over files safely?**
> `for f in ./*.log; do [ -e "$f" ] || continue; ...; done` (or `nullglob`), quoting `"$f"`. For recursive trees, `find ... -print0 | while IFS= read -r -d '' f`. Never `for f in $(ls)`.

**Q: How do you read a file line by line?**
> `while IFS= read -r line; do ...; done < file`. `IFS=` preserves whitespace, `-r` preserves backslashes, and redirecting into `done` avoids the subshell that a pipe would create.

**Q: What does `break 2` do?**
> Exits two enclosing loops. `continue 2` jumps to the next iteration of the second enclosing loop.

**Q: `seq` vs `{1..10}` vs C-style for?**
> Brace ranges are literal and cannot use variables. `seq` is an external command (forks, but handles variables and floats). `for ((i=1; i<=n; i++))` is bash built-in and works with variables: best for numeric loops.

**Q: Why does a counter incremented inside `cat file | while read` reset after the loop?**
> Each part of a pipeline runs in a subshell, so the loop's variables die with it. Redirect instead (`done < file`), use process substitution (`done < <(cmd)`), or `shopt -s lastpipe`.
