---
title: Word splitting - the number one bash bug
description: How unquoted $var and $(cmd) are split on IFS and then globbed, why "$@" is the only correct way to forward arguments, and how to fix scripts that break on spaces.
minutes: 15
objectives:
  - Predict the argument list produced by an unquoted expansion
  - Explain "$@" vs "$*" vs $@ vs $*
  - Fix a script that breaks on filenames with spaces or glob characters
---

## Explain it like I'm 10

When you use a variable without quotes, bash chops its value into separate words at spaces and then also treats each piece as a file pattern. This is the most common cause of broken shell scripts.

Imagine writing "New York" on a luggage tag. If the porter cuts the tag at every space, you now have two bags called "New" and "York". Putting quotes around the value is like laminating the tag so it cannot be cut.

Tiny example: file="my notes.txt". Running rm $file tries to delete "my" and "notes.txt". Running rm "$file" deletes the one file you meant.

To pass along all of a script's arguments safely, there is one special form, "$@", which keeps each argument whole.

Words to know:
- **Word splitting**: cutting an unquoted value into pieces.
- **IFS**: the set of characters used as cut points, normally space, tab and newline.
- **Glob step**: after splitting, each piece may be matched against file names.
- **"$@"**: all arguments, each kept as its own word.
- **"$\*"**: all arguments glued into one word.

## Split + glob

After parameter expansion, command substitution and arithmetic, bash does two more things to **unquoted** results:

1. **Word splitting** on characters in `IFS` (default: space, tab, newline). Runs of IFS whitespace collapse;
   leading and trailing whitespace vanish.
2. **Pathname expansion**: every resulting word containing `*`, `?` or `[` is treated as a glob.

Double quotes stop both. That is the entire rule. ShellCheck reports the violation as **SC2086**.

```bash run
mkdir w && cd w && touch a.txt b.txt
args() { printf '  [%s]\n' "$@"; echo "  ($# args)"; }
v="  hello    big   world  "
echo "unquoted:"; args $v
echo "quoted:";   args "$v"
star="*.txt"
echo "unquoted glob:"; args $star
echo "quoted glob:";   args "$star"
```

## The classic breakage

```bash run
mkdir f && cd f
touch "my report.txt" notes.txt
for f in $(ls); do echo "got: $f"; done      # WRONG: splits "my report.txt"
echo ---
for f in *; do echo "got: $f"; done          # RIGHT: globs produce whole names
echo ---
file="my report.txt"
cat $file 2>&1 | sed 's/^.*cat: /cat: /'     # cat sees two files: my, report.txt
cat "$file" && echo "(quoted works, empty file)"
```

The rules that follow:
- Quote every expansion: `"$var"`, `"$(cmd)"`, `"${arr[@]}"`.
- Iterate files with globs or `find -print0`, never `$(ls)` or `$(find ...)`.
- Store lists in **arrays**, not in space-separated strings.

## `"$@"` vs `"$*"` vs unquoted

| Form | Result for args `a b` and `c` |
|---|---|
| `"$@"` | 2 words: `a b`, `c` (exactly as passed) |
| `"$*"` | 1 word: `a b c` (joined by first char of IFS) |
| `$@` / `$*` | split and globbed: 3 words `a`, `b`, `c` |

```bash run
show() { printf '[%s] ' "$@"; echo "($#)"; }
wrapper() {
  show "$@"
  show "$*"
  show $@
  local IFS=,; show "$*"
}
wrapper "a b" c
```

A wrapper that forwards arguments must use `"$@"`: `exec java -jar app.jar "$@"`.

## When you *want* splitting

Sometimes you have a deliberate list in a string (flags from config). Split it explicitly into an array with
`read -ra` and a chosen IFS, so globbing does not happen:

```bash run
opts="-v --color=auto --max 3"
read -ra parts <<< "$opts"
printf '<%s>\n' "${parts[@]}"
csv="red,green,light blue"
IFS=, read -ra colours <<< "$csv"
printf '<%s>\n' "${colours[@]}"
```

## Places where quoting is not needed (but harmless)

- Right side of an assignment: `x=$y` does not split (`x=$(cmd)` too).
- Inside `[[ ... ]]` on the left side: `[[ $x == foo ]]` (the right side is a pattern unless quoted!).
- `case $x in`.
- Inside `$(( ))`.

When in doubt, quote. `local x=$(cmd)` and `export x=$y` are fine in bash, but quoting them costs nothing.

## Exercise

This backup loop breaks for names with spaces. Fix it so it copies every `.conf` file into `backup/`, then prints the
backup directory listing.

```bash exercise id=fix
mkdir cfg backup
touch "cfg/my app.conf" cfg/db.conf
for f in $(ls cfg/*.conf); do
  cp $f backup/ 2>/dev/null
done
LC_ALL=C ls backup
```

```text expect id=fix
db.conf
my app.conf
```

```bash solution id=fix
mkdir cfg backup
touch "cfg/my app.conf" cfg/db.conf
for f in cfg/*.conf; do
  cp -- "$f" backup/
done
LC_ALL=C ls backup
```

## Interview check

**Q: What exactly happens to an unquoted `$var`?**
> Its value is split into words on IFS characters, and each word that contains glob characters is replaced by matching filenames. Empty results disappear entirely. Quoting prevents both steps.

**Q: `"$@"` vs `"$*"`?**
> `"$@"` expands to each positional parameter as a separate word, preserving spaces and empties. `"$*"` joins them into a single word separated by the first character of IFS. Unquoted, both are split and globbed. Use `"$@"` to forward arguments; `"$*"` for building a single message string.

**Q: Why is `for f in $(ls)` wrong?**
> Command substitution output is split on whitespace and globbed, so names with spaces split and names with `*` expand. Also `ls` output is for humans. Use `for f in *` or `find ... -print0 | while IFS= read -r -d '' f`.

**Q: Is `x=$y` safe without quotes?**
> Yes, assignments do not undergo word splitting or globbing. But `x=$y` inside `local`/`export` used to be unsafe in some shells (dash), and quoting is harmless, so many teams just quote.

**Q: How would you catch these bugs automatically?**
> ShellCheck: SC2086 (double-quote to prevent globbing and word splitting), SC2045 (iterating over ls output), SC2068 (unquoted `$@`). Run it in CI and in the editor.
