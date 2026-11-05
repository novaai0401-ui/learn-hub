---
title: awk in depth
description: Associative arrays for group-by, multiple files and the NR==FNR join, functions (split, sub, gsub, match, substr, sprintf, tolower), user functions, getline caution, range patterns, numeric vs string comparison, and grep vs sed vs awk.
minutes: 18
objectives:
  - Write group-by reports and two-file joins
  - Use awk's string functions and user-defined functions
  - Decide between grep, sed, awk and a real language
---

## Explain it like I'm 10

Once you know awk's basics, its arrays let you group and total data, join two files, and reshape text, all in one small program. This lesson goes deeper and also helps you choose between grep, sed, awk and a real programming language.

Think of a teacher counting votes with a tally sheet. Each time a name is read out, the teacher adds a mark next to it. At the end, the sheet shows totals for every name. awk's arrays are that tally sheet.

Tiny example: lines "red", "blue", "red". awk '{ n[$1]++ } END { for (c in n) print c, n[c] }' prints red 2 and blue 1. Reading a small file first and then a big one lets you join them, like matching student IDs to names.

Words to know:
- **Associative array**: awk's map from keys to values, used for group-by.
- **NR==FNR**: a trick that is true only while reading the first file.
- **split, sub, gsub, substr**: built-in text functions.
- **Range pattern**: lines from one match to another.
- **getline**: reads extra input by hand; easy to misuse.
- **Numeric vs string comparison**: awk decides which by how values look.

## Group-by with arrays

awk arrays are associative (string keys). `for (k in a)` order is unspecified, so sort afterwards (or use gawk's
`PROCINFO["sorted_in"]`).

```bash run
cat > sales.csv <<'EOF'
region,product,qty,price
eu,widget,3,9.99
us,widget,5,9.99
eu,gadget,1,24.50
us,gadget,2,24.50
eu,widget,4,9.99
EOF
awk -F, 'NR > 1 { rev[$1] += $3 * $4; units[$1] += $3 }
         END { for (r in rev) printf "%s units=%d revenue=%.2f\n", r, units[r], rev[r] }' sales.csv | sort
echo ---
awk -F, 'NR > 1 { k = $1 SUBSEP $2; q[k] += $3 }
         END { for (k in q) { split(k, p, SUBSEP); print p[1], p[2], q[k] } }' sales.csv | sort
echo ---
awk -F, 'NR > 1 && !seen[$2]++ { print "first sale of", $2, "in", $1 }' sales.csv
```

`!seen[$0]++` is the famous dedupe idiom: true the first time a key is seen (value 0), false afterwards, preserving
order (unlike `sort -u`).

## Joining two files: NR == FNR

```bash run
printf 'ada,Engineering\nbob,Sales\n' > dept.csv
printf 'ada,120\nbob,80\neve,95\n' > hours.csv
awk -F, 'NR == FNR { dept[$1] = $2; next }
         { print $1, $2, ($1 in dept ? dept[$1] : "UNKNOWN") }' dept.csv hours.csv
```

While reading the first file, `NR == FNR`; store it and `next` (skip remaining rules). Then process the second file
with the lookup table. `(key in arr)` tests membership without creating the key.

## String functions

| Function | Does |
|---|---|
| `length(s)` | length |
| `substr(s, i, n)` | substring, **1-based** |
| `index(s, t)` | position of t in s, 0 if none |
| `split(s, arr, sep)` | split into arr, returns count |
| `sub(re, rep, target)` / `gsub(...)` | replace first / all in place, returns count; `&` = match |
| `match(s, re)` | sets `RSTART`, `RLENGTH` |
| `sprintf(fmt, ...)` | formatted string |
| `tolower` / `toupper` | case |

```bash run
echo "GET /api/v1/users?id=7 HTTP/1.1" | awk '{ split($2, a, "?"); print "path=" a[1], "query=" a[2] }'
echo "a-b-c" | awk '{ n = gsub(/-/, "+"); print $0, "(" n " replacements)" }'
echo "took 1534ms total" | awk 'match($0, /[0-9]+ms/) { print substr($0, RSTART, RLENGTH - 2) + 0 }'
echo "Hello World" | awk '{ print toupper(substr($1, 1, 1)) tolower(substr($2, 1)) , length($0) }'
```

## User functions, ranges and gotchas

```bash run
awk 'function human(b,   u, i) {          # extra params = locals (convention: extra spaces)
       split("B KB MB GB", u, " "); i = 1
       while (b >= 1024 && i < 4) { b /= 1024; i++ }
       return sprintf("%.1f%s", b, u[i])
     }
     { print $1, human($1) }' <<< $'512\n2048\n5368709120'
printf 'x\nBEGIN\n1\n2\nEND\ny\n' | awk '/BEGIN/,/END/' | tr '\n' ' '; echo "<- range pattern"
echo "10 9" | awk '{ print ($1 > $2) ? "numeric compare" : "string compare" }'
echo "10 9x" | awk '{ print ($1 > $2) ? "numeric" : "string compare: 9x is not a number" }'
```

Comparison is numeric when both sides look like numbers (from input fields), otherwise string. Force with `$1 + 0`
or `$1 ""`. Avoid `getline` unless you know its return values (1, 0, -1) and check them.

## grep vs sed vs awk vs a real language

| Tool | Reach for it when |
|---|---|
| `grep` | select lines matching a pattern; fastest filter |
| `sed` | substitute or delete lines, simple stream edits, in-place file edits |
| `awk` | fields, arithmetic, grouping, joins, reports, multi-condition logic |
| `jq` | JSON |
| Python/Go | nested data, real CSV with quotes, error handling, tests, more than ~50 lines of awk |

## Exercise

Produce a per-product report from `sales.csv`: product, total quantity, and average unit price with 2 decimals,
sorted by total quantity descending.

```bash exercise id=report
cat > sales.csv <<'EOF'
region,product,qty,price
eu,widget,3,9.99
us,widget,5,10.49
eu,gadget,1,24.50
us,gadget,2,23.00
eu,widget,4,9.50
EOF
# TODO: awk ... | sort ...
```

```text expect id=report
widget 12 9.99
gadget 3 23.75
```

```bash solution id=report
cat > sales.csv <<'EOF'
region,product,qty,price
eu,widget,3,9.99
us,widget,5,10.49
eu,gadget,1,24.50
us,gadget,2,23.00
eu,widget,4,9.50
EOF
awk -F, 'NR > 1 { q[$2] += $3; p[$2] += $4; n[$2]++ }
         END { for (k in q) printf "%s %d %.2f\n", k, q[k], p[k] / n[k] }' sales.csv | sort -k2,2nr
```

Check by hand: widget prices (9.99 + 10.49 + 9.50) / 3 = 29.98 / 3 = 9.9933 -> 9.99; gadget (24.50 + 23.00) / 2 =
23.75. (The average is per sale row, not weighted by quantity.)

## Interview check

**Q: Explain `awk '!seen[$0]++'`.**
> For each line, look up `seen[$0]` (0 the first time), post-increment it, and negate the old value. The pattern is true only on the first occurrence, so it prints unique lines in original order without sorting.

**Q: How do you join two files on a key with awk?**
> `awk 'NR==FNR { a[$1]=$2; next } $1 in a { print $0, a[$1] }' small big`: load the first file into an array while `NR==FNR`, then look up each line of the second.

**Q: Is the order of `for (k in arr)` defined?**
> No, it's implementation-defined. Pipe to `sort`, or in gawk set `PROCINFO["sorted_in"] = "@ind_str_asc"`.

**Q: grep vs sed vs awk?**
> grep filters lines, sed edits streams (substitute/delete/insert), awk is a small language for field-based processing, aggregation and reports. Use the simplest one that fits, and a real language when logic grows.

**Q: Why does awk say `"10" < "9"` sometimes?**
> If either operand is not a numeric string (for example a literal string constant or `9x`), awk compares as strings. Fields that look numeric compare numerically. Force with `+0`.
