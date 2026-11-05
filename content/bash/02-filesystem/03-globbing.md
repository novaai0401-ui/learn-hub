---
title: Globbing (pathname expansion)
description: How *, ? and [...] are expanded by the shell, what happens when nothing matches, nullglob/failglob/dotglob/globstar/extglob, and globs vs regular expressions.
minutes: 14
objectives:
  - Predict what a glob expands to, including the no-match case
  - Use shopt options to make globbing safe in scripts
  - Tell glob patterns and regular expressions apart
---

## Explain it like I'm 10

Globbing lets you name many files with one short pattern, such as "every file ending in .txt". The important surprise is that the shell turns the pattern into a list of names before the program even starts.

Imagine a teacher who says "everyone whose name starts with J, stand up". The teacher, not the students, works out who that is, then calls their names one by one. The program you run only ever hears the list of names.

Tiny example: a folder has a.txt, b.txt and c.jpg. Typing ls *.txt becomes ls a.txt b.txt. If no file matches, bash normally passes the pattern itself, "*.txt", which can surprise you.

Globs look a bit like regular expressions but are a different, simpler language.

Words to know:
- **Glob**: a filename pattern using *, ? and [ ].
- **\* and ?**: any run of characters, and exactly one character.
- **[abc]**: one character from a set.
- **nullglob / failglob**: settings for what happens when nothing matches.
- **globstar**: lets ** match through many folder levels.
- **Regular expression**: a separate, more powerful text-matching language.

## The shell expands globs, not the program

`rm *.log` does not pass `*.log` to `rm`. Bash replaces the word with the sorted list of matching names, then runs
`rm a.log b.log`. The program never knows a glob existed.

| Pattern | Matches |
|---|---|
| `*` | any string, including empty, **but not a leading `.`** and never `/` |
| `?` | exactly one character |
| `[abc]`, `[a-z]`, `[[:digit:]]` | one character from the set |
| `[!abc]` or `[^abc]` | one character not in the set |

```bash run
mkdir g && cd g     # work in an empty dir
touch app.log db.log notes.txt .hidden.log report-1.csv report-22.csv
echo *.log                 # .hidden.log is not matched
echo report-?.csv          # one char
echo report-[0-9][0-9].csv
echo [!a]*.log
echo .*.log                # explicit leading dot
```

## The no-match trap

If a glob matches **nothing**, bash leaves the word **as is**:

```bash run
mkdir g && cd g
for f in *.json; do
  echo "processing '$f'"          # runs once with the literal string *.json
done
shopt -s nullglob                  # no match -> the word disappears
for f in *.json; do echo "never runs"; done
echo "nullglob array size: $(arr=(*.json); echo ${#arr[@]})"
shopt -u nullglob
```

Options (`shopt -s name`):

| Option | Effect |
|---|---|
| `nullglob` | unmatched glob expands to nothing (careful: `ls *.x` then becomes plain `ls`) |
| `failglob` | unmatched glob is an error, the command is not run |
| `dotglob` | `*` also matches dotfiles (never `.` and `..`) |
| `nocaseglob` | case-insensitive matching |
| `globstar` | `**` matches across directories (bash 4+) |
| `extglob` | extended patterns, below |

A portable guard without shopt: `for f in *.json; do [ -e "$f" ] || continue; ...; done`.

## globstar and extglob

```bash run
mkdir g && cd g
mkdir -p src/a/b && touch src/x.sh src/a/y.sh src/a/b/z.sh src/a/b/readme.md
shopt -s globstar
printf '%s\n' src/**/*.sh            # recursive
shopt -s extglob
touch keep.txt drop.tmp drop.bak report-7.csv report-x.csv
echo !(*.tmp|*.bak|*.csv|src)  # everything except those patterns
echo *.@(tmp|bak)                     # exactly one of
echo report-+([0-9]).csv              # one or more digits
```

extglob forms: `?(p)` zero or one, `*(p)` zero or more, `+(p)` one or more, `@(p|q)` exactly one, `!(p)` anything except.

## Globs are not regexes

| | Glob | Regex (grep, `[[ =~ ]]`) |
|---|---|---|
| any string | `*` | `.*` |
| one char | `?` | `.` |
| anchored | always the whole name | needs `^...$` |
| used by | filenames, `case`, `[[ $x == pat ]]`, `${var#pat}` | grep, sed, awk, `=~` |

`*` in a regex means "zero or more of the previous thing", a completely different meaning.

## Quoting disables globbing

```bash run
mkdir g && cd g
touch 'a*b' aXb x.log
echo a*b            # glob: matches both
echo "a*b"          # literal
pat='*.log'
echo $pat           # unquoted variable IS globbed (surprise!)
echo "$pat"
```

Unquoted variables undergo pathname expansion. This is half of "the #1 bash bug" (next module).

## Exercise

Rename every `.jpeg` file in the current directory to `.jpg`, handling spaces in names and the no-match case, then
list the results sorted. Starter files are created for you.

```bash exercise id=rename
mkdir pics && cd pics
touch "holiday 1.jpeg" "holiday 2.jpeg" cat.jpeg keep.png
# TODO: rename *.jpeg -> *.jpg safely
LC_ALL=C ls
```

```text expect id=rename
cat.jpg
holiday 1.jpg
holiday 2.jpg
keep.png
```

```bash solution id=rename
mkdir pics && cd pics
touch "holiday 1.jpeg" "holiday 2.jpeg" cat.jpeg keep.png
shopt -s nullglob
for f in *.jpeg; do
  mv -- "$f" "${f%.jpeg}.jpg"
done
LC_ALL=C ls
```

`--` ends option parsing, so a file named `-rf.jpeg` is not taken as options. `${f%.jpeg}` strips the suffix.

## Interview check

**Q: Who expands `*.txt`, the shell or `ls`?**
> The shell, before `ls` runs. `ls` receives the list of names. That is why `ls` in a directory with 200,000 files can fail with "Argument list too long": the expanded list exceeds the kernel's ARG_MAX.

**Q: What happens with `for f in *.csv` when there are no CSV files?**
> By default the loop runs once with the literal `*.csv`. Fix with `shopt -s nullglob`, or check `[ -e "$f" ] || continue`.

**Q: Does `*` match dotfiles?**
> No, a leading dot must be matched explicitly, unless `dotglob` is set. `.` and `..` are never matched by `*` even with dotglob.

**Q: How do you match recursively without `find`?**
> `shopt -s globstar` then `**/*.sh`. Bash 4+ only (not macOS's bash 3.2), and it follows the same dotfile rules.

**Q: Why is `rm $files` dangerous even when `$files` came from your own code?**
> Unquoted expansion is split on whitespace and each piece is glob-expanded. A name with a space becomes two args, a name with `*` matches other files. Quote it, use an array, and add `--`.
