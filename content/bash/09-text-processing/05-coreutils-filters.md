---
title: cut, sort, uniq, tr, wc, head, tail, paste
description: The classic filters and their sharp edges - sort keys and numeric/human/version sorts, locale and stability, uniq needing sorted input, tr character sets, cut vs awk for fields, head/tail/tail -f, and paste/column/tee.
minutes: 15
objectives:
  - Sort by keys correctly with -t, -k, -n, -h, -V, -r, -u, -s
  - Count with uniq -c and build top-N pipelines
  - Translate, squeeze and delete characters with tr
---

## Explain it like I'm 10

Linux comes with many small tools that each do one job on text: cut columns, sort lines, remove duplicates, swap characters, count, or show the first or last lines. Chained together, they answer many questions.

Think of a set of kitchen gadgets: a slicer, a sorter, a sieve that removes repeats, a counter. Each is simple, but lined up on the bench they make a meal. Know each gadget's quirks: the sieve only catches repeats sitting next to each other, so you sort first.

Tiny example: lines "b", "a", "b". sort gives a b b. sort | uniq -c gives 1 a and 2 b. wc -l counts 3 lines. tr a-z A-Z makes text uppercase.

Language settings can change how sort orders letters, which surprises people.

Words to know:
- **cut**: picks columns by position or separator.
- **sort**: orders lines; -n for numbers, -k for a chosen column.
- **uniq**: removes adjacent duplicate lines.
- **tr**: replaces or deletes single characters.
- **head / tail**: first or last lines; tail -f follows a growing file.
- **Locale**: language settings that affect sorting and character rules.

## cut

```bash run
line="ada:x:1001:1001:Ada:/home/ada:/bin/zsh"
echo "$line" | cut -d: -f1,7
echo "$line" | cut -d: -f3-
echo "abcdefgh" | cut -c2-4
echo "a  b" | cut -d' ' -f2 | sed 's/^$/(empty: two spaces = an empty field)/'
echo "a  b" | awk '{ print $2 }'
```

`cut` uses **one** single-character delimiter, and each one counts. For whitespace-aligned columns use `awk` or
`tr -s ' '` first.

## sort

| Flag | |
|---|---|
| `-n` | numeric (`10` after `9`) |
| `-h` | human sizes (`1K 2M 3G`) |
| `-V` | version (`1.10` after `1.9`) |
| `-r` | reverse |
| `-u` | unique (by key) |
| `-t c -k2,2` | field separator, key from field 2 **to** 2 |
| `-k2,2n -k1,1` | multiple keys with per-key options |
| `-s` | stable: keep input order for equal keys |
| `-z` | NUL-delimited |

```bash run
printf '10\n9\n100\n' | sort | tr '\n' ' '; echo " <- default: text"
printf '10\n9\n100\n' | sort -n | tr '\n' ' '; echo " <- -n"
printf '1.10\n1.9\n1.2\n' | sort -V | tr '\n' ' '; echo " <- -V"
printf '2G\n512M\n1T\n10K\n' | sort -h | tr '\n' ' '; echo " <- -h"
printf 'bob 30\nada 25\ncy 30\ndee 9\n' | sort -k2,2nr -k1,1
printf 'b,2\na,10\nc,1\n' | sort -t, -k2 -n | tr '\n' ' '; echo " <- -t, -k2 -n"
```

`-k2` alone means "from field 2 to the end of line"; write `-k2,2` to sort by exactly field 2. Locale changes order:
`LC_ALL=C sort` gives byte order and is much faster on big files.

## uniq: only adjacent duplicates

```bash run
printf 'b\na\nb\nb\na\n' | uniq | tr '\n' ' '; echo " <- unsorted: only adjacent dups merged"
printf 'b\na\nb\nb\na\n' | sort | uniq -c
printf 'b\na\nb\nb\nc\n' | sort | uniq -d | tr '\n' ' '; echo " <- -d: only duplicated"
printf 'b\na\nb\nb\nc\n' | sort | uniq -u | tr '\n' ' '; echo " <- -u: only unique"
```

**The top-N idiom**: `... | sort | uniq -c | sort -rn | head -10`.

## tr: characters, not strings

```bash run
echo "Hello World" | tr 'a-z' 'A-Z'
echo "Hello World" | tr '[:upper:]' '[:lower:]'
echo "a    b   c" | tr -s ' '
echo "phone: +1 (555) 010-9999" | tr -cd '0-9'; echo
printf 'a\r\nb\r\n' | tr -d '\r' | od -c | head -1 | tr -s ' '
echo "one two three" | tr ' ' '\n'
```

`tr abc xyz` maps a->x, b->y, c->z; it does not replace the string "abc". `-d` delete, `-s` squeeze, `-c` complement.
`tr -d '\r'` fixes Windows line endings (the cause of `$'\r': command not found`).

## wc, head, tail, paste, column

```bash run
printf 'one two\nthree\n' > w.txt
wc -l < w.txt; wc -w < w.txt; wc -c < w.txt
seq 1 10 | head -3 | tr '\n' ' '; echo
seq 1 10 | tail -3 | tr '\n' ' '; echo
seq 1 10 | tail -n +8 | tr '\n' ' '; echo " <- from line 8"
seq 1 10 | head -n -7 | tr '\n' ' '; echo " <- all but last 7 (GNU)"
paste -d: <(printf 'a\nb\n') <(printf '1\n2\n')
seq 1 6 | paste -sd+                         # join lines with +
echo "sum = $(( $(seq 1 6 | paste -sd+) ))"  # ...and let bash evaluate it
```

- `wc -l` counts **newlines** (a last line without one is not counted). `wc -l < file` prints no filename.
- `tail -f log` follows; `tail -F` also survives log rotation (reopens by name).
- `column -t` aligns whitespace-separated columns for humans.

## Exercise

From the word list, print the 3 most frequent words (case-insensitive) as `count word`, highest first, ties broken
alphabetically.

```bash exercise id=top3
text="The cat and the hat. The cat sat. A hat, a cat, the end"
# TODO: tr ... | sort | uniq -c | sort ... | head -3
```

```text expect id=top3
4 the
3 cat
2 a
```

```bash solution id=top3
text="The cat and the hat. The cat sat. A hat, a cat, the end"
tr '[:upper:]' '[:lower:]' <<< "$text" | tr -cs 'a-z' '\n' | grep -v '^$' |
  sort | uniq -c | sort -k1,1nr -k2,2 | head -3 | awk '{ print $1, $2 }'
```

Counts: the=4, cat=3, a=2, hat=2 (tie with a, broken alphabetically), and=1, sat=1, end=1.

## Interview check

**Q: Why does `uniq` "not work" on my file?**
> It only collapses **adjacent** duplicates. Sort first (`sort | uniq -c`), or use `sort -u`, or `awk '!seen[$0]++'` to keep the original order.

**Q: What does `sort -k2` sort by?**
> From field 2 to the end of the line. Use `-k2,2` for exactly field 2, and add `n` for numeric: `-k2,2n`.

**Q: Why is `sort` slow, and how do you speed it up?**
> Locale-aware collation is expensive. `LC_ALL=C sort` uses byte comparison; also `-S` for buffer size and `--parallel` in GNU sort, and avoid sorting when a hash (awk array) will do.

**Q: `cut -d' '` gives strange results on aligned output. Why?**
> Each space is a delimiter, so multiple spaces create empty fields. Use `awk '{print $2}'` or squeeze first with `tr -s ' '`.

**Q: How do you fix `$'\r': command not found` when running a script?**
> The file has Windows CRLF line endings. Convert with `tr -d '\r' < in > out`, `dos2unix`, `sed -i 's/\r$//'`, and set `.gitattributes` `*.sh text eol=lf`.
