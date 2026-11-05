---
title: Quoting rules
description: Backslash, single quotes, double quotes and ANSI-C $'...' quoting, what each one suppresses, nesting quotes, and printf vs echo.
minutes: 13
objectives:
  - Say exactly which expansions single and double quotes suppress
  - Embed quotes, newlines and tabs correctly
  - Prefer printf over echo for anything non-trivial
---

## Explain it like I'm 10

The shell treats many characters as special: spaces split words, $ fetches values, * matches files. Quoting is how you say "treat this text plainly". Different kinds of quotes switch off different amounts of magic.

Think of passing a note in class. Single quotes are a sealed envelope: nobody changes anything inside. Double quotes are a clear envelope: the words stay together, but the teacher may still fill in blanks like your name. A backslash is a tiny sticker on one letter saying "this one is ordinary".

Tiny example: if NAME is Ana, then 'Hi $NAME' prints Hi $NAME, but "Hi $NAME" prints Hi Ana.

Quotes are not part of the final word; the shell removes them after using them.

Words to know:
- **Single quotes**: keep everything exactly as written.
- **Double quotes**: keep words together but still allow $ values.
- **Backslash**: makes the next character ordinary.
- **ANSI-C quoting ($'...')**: quotes that understand escapes like \n for a new line.
- **Quote removal**: the step where the shell strips quotes out.
- **printf vs echo**: two ways to print; printf behaves the same everywhere, echo does not.

## What quoting is for

Quotes tell the shell which characters are **data** instead of **syntax**. Special characters include space, tab,
newline, `| & ; ( ) < >`, `$`, backticks, `\`, `"`, `'`, `*`, `?`, `[`, `#`, `~`, `=`, `%`.

| Form | Inside it... |
|---|---|
| `\c` | the next character is literal (a backslash-newline is a line continuation) |
| `'...'` | **everything** is literal. No escapes at all; you cannot put a `'` inside. |
| `"..."` | literal except `$` (variables, `$( )`, `$(( ))`), backticks, `\` before `$ " \` backtick and newline, and `!` in interactive shells |
| `$'...'` | ANSI-C escapes: `\n`, `\t`, `\e`, `\x41`, `é` (é, bash 4.2+), `\'` |
| `$"..."` | locale translation (rarely used) |

```bash run
name="Ada"
echo 'single: $name $(echo hi) \n'     # all literal
echo "double: $name $(echo hi) \n"     # variables and $( ) expand; \n stays as \n
echo $'ansi-c: tab[\t] newline[\n] quote[\']'
echo "a \"quoted\" word, a \$dollar, a backslash \\"
```

## Quotes concatenate

A word can mix quoting styles; adjacent pieces join with no space. This is how you put a single quote inside single
quotes: close, add an escaped quote, reopen.

```bash run
echo 'It'\''s fine'        # 'It' + \' + 's fine'
echo "It's" 'fine'
echo $'It\'s fine'
user=bob
echo 'Hello, '"$user"'!'     # literal + expanded + literal
```

## Quote removal

After all expansions, the shell removes the quote characters that were syntax. The program receives the result:

```bash run
args() { echo "$# arg(s):"; for a in "$@"; do echo "  [$a]"; done; }
args "a b" 'c d' e\ f g
args "" ''              # empty strings are real arguments when quoted
args $nothing           # an unquoted empty variable is NO argument at all
```

## echo vs printf

`echo` behaves differently across shells and platforms (`-e`, `-n`, and whether `\n` is interpreted; dash's echo
interprets backslashes by default). `printf` is specified by POSIX and predictable:

```bash run
printf '%s\n' "line one" "line two"     # format reused for each argument
printf '%-8s|%5d|%.2f\n' widget 42 3.14159
printf '%q\n' "it's a \"test\" \$x"       # bash: quote for safe re-use as shell input
var='-n'
echo "$var"          # bash echo treats -n as an option: prints nothing, not even a newline
printf '%s\n' "$var" # always prints the data
```

Rule: `printf '%s\n' "$data"` for data you did not write yourself. Never put data in the format string
(`printf "$data"`): `%` in the data becomes format directives.

## Exercise

Print exactly this line, with the literal `$HOME` (not expanded), the value of `$user`, a single quote, and a tab
between the two parts (use `$'...'` or printf for the tab):

```text
cost: $5 for bob's<TAB>dir=$HOME
```

```bash exercise id=quote
user=bob
# TODO: print: cost: $5 for bob's<TAB>dir=$HOME
```

```text expect id=quote
cost: $5 for bob's	dir=$HOME
```

```bash solution id=quote
user=bob
printf '%s\t%s\n' "cost: \$5 for ${user}'s" 'dir=$HOME'
```

## Interview check

**Q: Single vs double quotes?**
> Single quotes make everything literal, including `$` and backslash; nothing can be escaped inside them. Double quotes prevent word splitting and globbing but still allow `$var`, `$(cmd)`, `$((expr))`, backticks and a few backslash escapes.

**Q: How do you put a single quote inside a single-quoted string?**
> You can't directly. End the quote, add `\'` or `"'"`, and start a new quote: `'It'\''s'`. Or use `$'It\'s'` or double quotes.

**Q: Why is `printf` preferred over `echo`?**
> `echo`'s handling of `-n`, `-e` and backslashes differs between bash, dash, zsh and `/bin/echo`, and it cannot print a string that looks like an option. `printf '%s\n' "$x"` is POSIX-defined and prints any data exactly.

**Q: What is the difference between `""` and an unquoted empty variable as an argument?**
> `""` is one empty argument (`$#` counts it). An unquoted empty or unset variable expands to zero words and disappears, so `[ $x = foo ]` becomes `[ = foo ]`, a syntax error.

**Q: What does `printf '%q'` do?**
> Bash-specific: prints the string escaped so that it can be pasted back into a shell and produce the same single word. Useful when building commands for `ssh` or logging the exact args. `${var@Q}` is the parameter-expansion equivalent.
