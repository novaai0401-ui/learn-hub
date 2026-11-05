---
title: Arithmetic
description: $(( )) expansion, the (( )) command and its exit status, let, integer-only math, bases, overflow, increments, and doing floating point with awk or bc.
minutes: 12
objectives:
  - Use $(( )) and (( )) and know how their results and exit statuses differ
  - Handle bases, leading zeros and integer division correctly
  - Do floating-point math with awk
---

## Explain it like I'm 10

Bash can do simple maths with whole numbers using double brackets. It cannot handle decimals on its own, so for those you call a helper like awk or bc.

Think of a counting abacus: it is quick and great for whole beads, but you cannot slide half a bead. For fractions you walk to the calculator on the teacher's desk.

Tiny example: $(( 7 + 5 )) gives 12. $(( 7 / 2 )) gives 3, not 3.5, because the leftover is dropped. A number with a leading zero, like 08, is read as base 8 and causes an error, a classic trap with dates.

There is also a form that does maths as a test: (( count > 3 )) succeeds or fails. When the result is zero it "fails", which can stop a strict script by surprise.

Words to know:
- **$(( ))**: maths that turns into a number in your command.
- **(( ))**: maths used as a command that succeeds or fails.
- **Integer**: a whole number with no decimal part.
- **Base**: number system, such as 10, 8 (octal) or 16 (hex).
- **Overflow**: when a number grows too big and wraps around.
- **bc / awk**: helper programs that can do decimal maths.

## Two forms

- `$(( expr ))` is an **expansion**: it is replaced by the result (a string of digits).
- `(( expr ))` is a **command**: it evaluates and returns status 0 if the result is non-zero, 1 if it is zero.

Inside both, variables need no `$`, and C operators work: `+ - * / % **`, `++ --`, `+= -=`, `<< >> & | ^ ~`,
`< <= == != && || !`, ternary `?:`, comma.

```bash run
a=7 b=2
echo "sum=$((a + b)) div=$((a / b)) mod=$((a % b)) pow=$((a ** b))"
echo "neg div truncates toward zero: $(( -7 / 2 ))"
(( a > b )) && echo "a is bigger"
(( c = a * b, c += 1 )); echo "c=$c"
echo "ternary: $(( a > 5 ? 100 : 0 ))"
i=0; ((i++)); ((i += 5)); echo "i=$i"
```

## Integers only

Bash has 64-bit signed integers and nothing else:

```bash run
echo "7/2 = $((7/2))"
echo "max: $(( 2**63 - 1 ))"
echo "wraps: $(( 2**63 ))"
echo "percent, rounded: $(( (37 * 100 + 50) / 412 ))%"
printf 'floats via awk: %.3f\n' "$(awk 'BEGIN { print 7/2 * 1.1 }')"
awk -v a=37 -v b=412 'BEGIN { printf "awk percent: %.1f%%\n", a*100/b }'
```

For money or real ratios, use `awk` (`bc -l` also exists on Linux, but not in Git Bash). Scale to integers (cents,
milliseconds) when you can.

## Bases and the leading-zero trap

```bash run
echo "hex ff=$((16#ff)) bin 1010=$((2#1010)) octal 017=$((017)) 0x1F=$((0x1F))"
month=08
echo "month as typed: $( ( echo $((month + 1)) ) 2>&1 | sed 's/^.*: //')"
echo "force base 10:  $((10#$month + 1))"
printf 'back to hex: %x, padded: %03d\n' 255 7
```

A leading `0` means octal, so `08` and `09` are errors. Dates and times (`date +%m`) bite here: always use `10#$x`.

## The `set -e` trap with `((`

```bash run
count=0
((count++)) ; echo "status of ((count++)) when count was 0: $?"
bash -ec 'n=0; ((n++)); echo "never printed"'; echo "set -e script died with $?"
bash -ec 'n=0; n=$((n+1)); echo "safe form: n=$n"'
```

`((count++))` evaluates to the *old* value, 0, so the command "fails" and `set -e` exits. Use `count=$((count + 1))`
or `((++count))` (which is safe only when the new value is non-zero) or append `|| true`.

## let and declare -i

```bash
let "x = 5 * 3"      # older form, same as (( ))
declare -i total     # every assignment to total is evaluated as arithmetic
total="2 + 3"        # total=5
```

## Exercise

Given durations in seconds, print each as `HH:MM:SS` (zero padded) and then the total, using only bash arithmetic and
`printf`.

```bash exercise id=hms
for s in 59 3661 86399; do
  # TODO: printf "%02d:%02d:%02d\n" ...
  :
done
# TODO: total line
```

```text expect id=hms
00:00:59
01:01:01
23:59:59
total 25:01:59
```

```bash solution id=hms
total=0
for s in 59 3661 86399; do
  printf '%02d:%02d:%02d\n' $((s / 3600)) $((s % 3600 / 60)) $((s % 60))
  total=$((total + s))
done
printf 'total %02d:%02d:%02d\n' $((total / 3600)) $((total % 3600 / 60)) $((total % 60))
```

Check: 59 + 3661 + 86399 = 90119 s = 25 h (90000) + 119 s = 25:01:59.

## Interview check

**Q: `$(( ))` vs `(( ))`?**
> `$(( ))` is replaced by the numeric result and can be used anywhere a word is. `(( ))` is a command whose exit status is 0 when the expression is non-zero and 1 when it is zero, so it fits in `if` and `while`.

**Q: How do you do floating-point math in bash?**
> You don't; bash is integer only. Use `awk 'BEGIN{printf "%.2f", 7/3}'`, `bc -l`, or scale to integers. zsh and ksh93 have floats if you need them natively.

**Q: Why does `$((08 + 1))` fail?**
> A leading zero means octal and 8 is not an octal digit. Force decimal with `$((10#08 + 1))`.

**Q: Why can `((i++))` kill a script with `set -e`?**
> Post-increment returns the old value; when that is 0, `(( ))` returns status 1 and errexit treats it as a failure. Use `i=$((i+1))` or `((i+=1)) || true`.

**Q: What happens on overflow?**
> Bash uses 64-bit signed integers and silently wraps (2**63 becomes the minimum negative value). There is no error.
