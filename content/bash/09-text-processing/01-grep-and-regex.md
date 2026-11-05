---
title: grep and regular expressions
description: BRE vs ERE, anchors, classes, quantifiers, groups and alternation, backreferences, grep's essential flags (-E -F -i -v -w -x -c -n -o -l -r -A -B -C -m -q), and exit statuses.
minutes: 16
objectives:
  - Write BRE and ERE patterns and know which characters need escaping in each
  - Use grep's flags to count, extract, invert and search recursively
  - Use grep's exit status in conditions
---

## Explain it like I'm 10

grep searches text for lines that match a pattern. The pattern language is called a regular expression, a compact way to describe text like "a word that starts with a capital letter".

Think of a highlighter and a set of stencils. You slide the stencil down every line of a book and keep only the lines where it fits. Simple stencils match exact words; clever ones say "any digit, three times".

Tiny example: grep error log.txt shows lines with "error". grep -c error counts them. grep -E '^[0-9]{3}$' finds lines that are exactly three digits. grep -q is silent and just reports yes or no through its exit code.

grep's exit code is 0 for "found", 1 for "not found" and 2 for "something broke".

Words to know:
- **Regular expression (regex)**: a pattern language for text.
- **BRE / ERE**: basic and extended regex styles.
- **Anchor**: ^ for start of line, $ for end of line.
- **Character class**: a set like [0-9] meaning any digit.
- **Quantifier**: how many times, like \* or {3}.
- **Backreference**: matching the same text a group matched earlier.

## Regex essentials (POSIX)

| Syntax | Meaning |
|---|---|
| `.` | any one character |
| `^` `$` | start / end of line |
| `[abc]` `[^abc]` `[a-z]` | character class, negated, range |
| `[[:digit:]]` `[[:alpha:]]` `[[:space:]]` `[[:upper:]]` | POSIX classes (locale aware) |
| `*` | zero or more of the previous item |
| `+` `?` `{n,m}` | one or more, optional, between n and m (ERE; in BRE write `\+ \? \{n,m\}`) |
| `( )` `|` | group, alternation (ERE; BRE `\( \) \|`) |
| `\1` | backreference to group 1 |
| `\b` `\<` `\>` `\w` | word boundary / word chars (GNU extensions) |

- **BRE** (basic): `grep`, `sed` default. `+ ? | ( ) { }` are literal unless backslashed (GNU).
- **ERE** (extended): `grep -E`, `sed -E`, `awk`, `[[ =~ ]]`. Those characters are operators.
- **PCRE** (`grep -P`: `\d`, lookarounds, lazy `*?`) is GNU-only and missing on macOS. Avoid in portable scripts.

```bash setup
cat > app.log <<'EOF'
2024-05-01 10:00:01 INFO  user=ada action=login ip=10.0.0.5
2024-05-01 10:00:07 ERROR user=bob action=pay ip=10.0.0.9 code=502
2024-05-01 10:01:13 WARN  user=ada action=pay ip=10.0.0.5 slow=1200ms
2024-05-01 10:02:00 ERROR user=eve action=login ip=192.168.1.20 code=401
2024-05-01 10:03:30 INFO  user=bob action=logout ip=10.0.0.9
EOF
```

Every cell in this lesson starts with this `app.log` (created by a hidden setup step):

```text
cat > app.log <<'EOF'
2024-05-01 10:00:01 INFO  user=ada action=login ip=10.0.0.5
2024-05-01 10:00:07 ERROR user=bob action=pay ip=10.0.0.9 code=502
2024-05-01 10:01:13 WARN  user=ada action=pay ip=10.0.0.5 slow=1200ms
2024-05-01 10:02:00 ERROR user=eve action=login ip=192.168.1.20 code=401
2024-05-01 10:03:30 INFO  user=bob action=logout ip=10.0.0.9
EOF
```

```bash run
grep ERROR app.log | cut -c1-40
echo "count: $(grep -c ERROR app.log)"
grep -n 'WARN\|ERROR' app.log | cut -d' ' -f1-3          # BRE alternation needs \|
grep -nE 'WARN|ERROR' app.log | cut -d' ' -f1-3          # ERE does not
grep -v -e INFO -e WARN app.log | wc -l
grep -oE 'ip=[0-9]+(\.[0-9]+){3}' app.log | sort -u
grep -oE 'code=[0-9]{3}' app.log
grep -iw 'error' app.log | wc -l                         # -i case, -w whole word
```

## Flags worth knowing by heart

| Flag | |
|---|---|
| `-E` / `-F` | ERE / fixed string (no regex at all: fastest, safest for user input) |
| `-i` `-w` `-x` | ignore case, whole word, whole line |
| `-v` | invert |
| `-c` `-l` `-L` | count lines, list matching files, list non-matching files |
| `-n` `-H` `-h` | line numbers, with / without filename |
| `-o` | print only the matched part (one per line) |
| `-r` / `-R` | recursive (`-R` follows symlinks); `--include='*.py'`, `--exclude-dir=node_modules` |
| `-A n` `-B n` `-C n` | lines of context after / before / around |
| `-m n` | stop after n matches |
| `-q` | quiet: exit status only |
| `-e pat` | pattern (repeatable; also for patterns starting with `-`) |
| `-f file` | patterns from a file |

```bash run
mkdir -p src/lib && printf 'TODO: fix\nok\n' > src/a.py && printf 'x\n# TODO later\n' > src/lib/b.py && printf 'TODO\n' > src/c.txt
grep -rn --include='*.py' TODO src | LC_ALL=C sort
grep -rl TODO src | LC_ALL=C sort
grep -A1 'code=502' app.log | cut -c1-30
grep -F 'ip=10.0.0.5' app.log | wc -l        # the dots are literal with -F
```

## Exit status: 0 match, 1 no match, 2 error

```bash run
if grep -q 'user=eve' app.log; then echo "eve seen"; fi
grep -q nobody app.log; echo "no match -> $?"
grep -q x /missing 2>/dev/null; echo "error -> $?"
```

Under `set -e`, a `grep` that finds nothing **exits your script**. Write `grep ... || true`, or put it in an `if`.

## Backreferences and anchors

```bash run
printf 'hello\nbook\nabba\nlevel\n' | grep -E '(.)\1'       # doubled letter
printf 'abc\n  abc\nabc  \n' | grep -c '^abc$'              # exact line
printf 'cat\ncatalog\nbobcat\n' | grep -w cat
```

## Exercise

From `app.log` (recreated below), print the unique users who had an `ERROR`, sorted, one per line, using `grep -o`
(no awk).

```bash exercise id=errusers
cat > app.log <<'EOF'
2024-05-01 10:00:01 INFO  user=ada action=login
2024-05-01 10:00:07 ERROR user=bob action=pay code=502
2024-05-01 10:02:00 ERROR user=eve action=login code=401
2024-05-01 10:04:00 ERROR user=bob action=pay code=500
EOF
# TODO
```

```text expect id=errusers
bob
eve
```

```bash solution id=errusers
cat > app.log <<'EOF'
2024-05-01 10:00:01 INFO  user=ada action=login
2024-05-01 10:00:07 ERROR user=bob action=pay code=502
2024-05-01 10:02:00 ERROR user=eve action=login code=401
2024-05-01 10:04:00 ERROR user=bob action=pay code=500
EOF
grep ERROR app.log | grep -oE 'user=[a-z]+' | cut -d= -f2 | sort -u
```

## Interview check

**Q: BRE vs ERE?**
> In basic regex, `+ ? | ( ) { }` are literal and need a backslash to become operators (a GNU extension for `\+ \? \|`). In extended regex (`grep -E`, `sed -E`, awk) they are operators by default. `*`, `.`, `[ ]`, `^`, `$` work the same in both.

**Q: How do you search for a string that contains regex characters, like an IP or `a.b*c`?**
> `grep -F` treats the pattern as a fixed string. Add `-e` or `--` if it starts with a dash.

**Q: What are grep's exit codes, and why do they matter with `set -e`?**
> 0 match, 1 no match, 2 error. "No match" is non-zero, so under `set -e` a grep with no results kills the script unless it's in a condition or followed by `|| true`.

**Q: How do you find which files contain a string recursively, excluding node_modules?**
> `grep -rl --exclude-dir=node_modules 'string' .` (or `rg`/ripgrep, which respects .gitignore and is much faster).

**Q: Why doesn't `grep '\d+'` work?**
> `\d` is Perl syntax. POSIX uses `[0-9]` or `[[:digit:]]`, and `+` needs ERE (`-E`) or `\+` in GNU BRE. `grep -P '\d+'` works with GNU grep only.
