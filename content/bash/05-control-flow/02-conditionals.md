---
title: "Conditionals: [ ] vs [[ ]] vs (( ))"
description: test and [ as a command, the bash keyword [[ with pattern and regex matching, arithmetic (( )), file/string/number operators, BASH_REMATCH, and the quoting rules of each.
minutes: 16
objectives:
  - Explain why [ is a command and [[ is syntax, and what that changes
  - Use file, string and numeric operators correctly
  - Match patterns and regexes with [[ ]] and capture groups
---

## Explain it like I'm 10

An "if" in bash does not check a true or false value. It runs a command and looks at whether that command succeeded. There are three common tools for asking questions, each with its own rules.

Think of three different referees. One old referee, [ ], is a separate person who follows strict, old-fashioned rules. A newer one, [[ ]], is part of bash and understands patterns safely. A third, (( )), only judges number questions.

Tiny example: [[ $name == A* ]] asks "does name start with A?". (( age >= 10 )) asks a number question. [ -f notes.txt ] asks "is there a file called notes.txt?".

The newer [[ ]] can also match a regular expression and save the matched parts.

Words to know:
- **test / [ ]**: a command that checks files, strings or numbers.
- **[[ ]]**: bash's safer test with pattern matching.
- **(( ))**: a test for maths comparisons.
- **=~**: match text against a regular expression.
- **BASH_REMATCH**: the array holding parts of the last regex match.
- **Operator**: a symbol or flag like -f, ==, or -lt that names the check.

## `if` tests a command

`if` runs a command and checks its status. `[` is just a command (a builtin, also `/usr/bin/[`) whose last argument
must be `]`. That is why spaces are mandatory: `[ -f x ]` is four words.

```bash run
if grep -q root <<< "user root here"; then echo "if works on any command"; fi
type -t [ ; type -t [[
x=""
[ $x = yes ] 2>&1 | sed 's/^.*: \[/[/'     # unquoted empty var -> "[ = yes ]": error
[ "$x" = yes ] || echo "quoted: just false"
[[ $x = yes ]] || echo "[[ ]]: no splitting, no quoting needed on the left"
```

## The three syntaxes

| | `[ ... ]` / `test` | `[[ ... ]]` | `(( ... ))` |
|---|---|---|---|
| What | POSIX command | bash/ksh/zsh keyword | bash arithmetic command |
| Word splitting / globbing of vars | yes, quote everything | no | no |
| AND / OR | `-a`/`-o` (deprecated) or `[ ] && [ ]` | `&&`, `||`, `( )` | `&&`, `||` |
| String compare | `=` `!=` (`<` must be escaped `\<`) | `==` `!=` `<` `>` | n/a |
| Pattern match | no | `==` with unquoted glob on the right | n/a |
| Regex | no | `=~` | n/a |
| Numbers | `-eq -ne -lt -le -gt -ge` | same | `== != < <= > >=` natural syntax |
| Portable to `sh` | yes | no | no |

## Operators

| Files | |
|---|---|
| `-e f` exists, `-f f` regular file, `-d f` directory, `-L f` symlink | `-s f` size > 0 |
| `-r -w -x f` readable / writable / executable by you | `f1 -nt f2` newer than, `-ot` older |
| **Strings** | |
| `-z s` empty, `-n s` non-empty | `s1 = s2`, `!=`, `<` `>` (byte/locale order) |
| **Numbers** (in `[ ]`/`[[ ]]`) | `-eq -ne -lt -le -gt -ge` |

```bash run
touch data.csv; mkdir -p dir
[[ -f data.csv && ! -s data.csv ]] && echo "data.csv exists and is empty"
[[ -d dir ]] && echo "dir is a directory"
[[ 10 -lt 9 ]] || echo "numeric: 10 is not < 9"
[[ 10 < 9 ]] && echo "string: '10' < '9' is TRUE (character comparison!)"
(( 10 < 9 )) || echo "arithmetic: 10 < 9 is false"
v=abc; [[ -n $v && $v != xyz ]] && echo "non-empty and not xyz"
```

`<` inside `[[ ]]` compares **strings**. Use `-lt` or `(( ))` for numbers: a frequent interview catch.

## Pattern matching: right side unquoted is a glob

```bash run
f="backup-2024.tar.gz"
[[ $f == backup-*.tar.gz ]] && echo "glob match"
[[ $f == "backup-*.tar.gz" ]] || echo "quoted right side is literal: no match"
pat="*.gz"; [[ $f == $pat ]] && echo "unquoted variable on the right is a pattern"
```

## Regex with `=~`

The right side is a POSIX **extended** regex. Put the regex in a variable to avoid quoting headaches; **quoting** the
regex makes it a literal string. Captures land in the `BASH_REMATCH` array.

```bash run
re='^([a-z]+)-v([0-9]+)\.([0-9]+)\.([0-9]+)$'
for tag in api-v1.4.2 web-v10.0.1 bad_tag; do
  if [[ $tag =~ $re ]]; then
    echo "$tag: name=${BASH_REMATCH[1]} major=${BASH_REMATCH[2]} minor=${BASH_REMATCH[3]} patch=${BASH_REMATCH[4]}"
  else
    echo "$tag: no match"
  fi
done
```

No `\d` (that is Perl); use `[0-9]` or `[[:digit:]]`. No lazy quantifiers or lookarounds.

## if / elif / else

```bash run
grade() {
  local n=$1
  if (( n >= 90 )); then echo A
  elif (( n >= 75 )); then echo B
  else echo C
  fi
}
for n in 95 80 12; do echo "$n -> $(grade "$n")"; done
```

## Exercise

Write `check_semver` that prints `valid X.Y.Z` (without a leading `v`) for strings like `1.2.3` or `v10.0.7`, and
`invalid` otherwise. Leading zeros like `01.2.3` are invalid (SemVer forbids them).

```bash exercise id=semver
check_semver() {
  # TODO: [[ =~ ]] with a regex in a variable
  :
}
for s in 1.2.3 v10.0.7 1.2 01.2.3 1.2.3-rc1 v0.0.0; do check_semver "$s"; done
```

```text expect id=semver
valid 1.2.3
valid 10.0.7
invalid
invalid
invalid
valid 0.0.0
```

```bash solution id=semver
check_semver() {
  local n='(0|[1-9][0-9]*)'
  local re="^v?$n\\.$n\\.$n\$"
  if [[ $1 =~ $re ]]; then
    echo "valid ${BASH_REMATCH[1]}.${BASH_REMATCH[2]}.${BASH_REMATCH[3]}"
  else
    echo invalid
  fi
}
for s in 1.2.3 v10.0.7 1.2 01.2.3 1.2.3-rc1 v0.0.0; do check_semver "$s"; done
```

## Interview check

**Q: `[ ]` vs `[[ ]]`?**
> `[` is a command (POSIX), so its arguments undergo word splitting and globbing; you must quote variables and escape `<`. `[[` is bash syntax: no splitting or globbing of variables, `&&`/`||` inside, `==` pattern matching, `=~` regex, `<` string comparison. Use `[[` in bash scripts, `[` in `#!/bin/sh` scripts.

**Q: Why does `[[ 10 < 9 ]]` succeed?**
> `<` in `[[ ]]` is lexicographic string comparison, and "1" sorts before "9". Use `-lt` or `(( 10 < 9 ))`.

**Q: What happens if you quote the regex in `[[ $x =~ "^a.*" ]]`?**
> Quoted parts are matched literally, so it searches for the literal characters `^a.*`. Store the regex in a variable and leave the variable unquoted.

**Q: Why does `[ $x = foo ]` give "unary operator expected"?**
> An empty unquoted `$x` disappears, leaving `[ = foo ]`. Quote it: `[ "$x" = foo ]`, or use `[[ ]]`.

**Q: How do you combine conditions in POSIX sh?**
> `[ "$a" = 1 ] && [ "$b" = 2 ]`. The `-a` and `-o` operators are marked obsolescent by POSIX because they are ambiguous with some operands.
