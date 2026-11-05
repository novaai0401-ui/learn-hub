---
title: awk basics
description: The pattern { action } model, records and fields ($0, $1, NF, NR, FNR), -F and FS/OFS, BEGIN and END, comparisons and regex patterns, printf, and passing shell variables with -v.
minutes: 15
objectives:
  - Read awk programs as pattern { action } rules
  - Use fields, NF, NR, FS and OFS correctly
  - Pass shell values in with -v instead of quoting tricks
---

## Explain it like I'm 10

awk is a small language for text that comes in rows and columns, like a log or a CSV file. Each line is a row, and each word on it is a numbered column.

Think of a teacher with a pile of report cards. For every card, the teacher looks for a rule ("score above 8") and, if it matches, does an action ("read out the name"). There can also be a "before the pile" step, like saying hello, and an "after the pile" step, like announcing the total.

Tiny example: with lines "Ana 9" and "Leo 6", awk '$2 > 8 { print $1 }' prints Ana. awk '{ sum += $2 } END { print sum }' prints 15.

Words to know:
- **Record**: one line of input, called $0.
- **Field**: one column, called $1, $2 and so on.
- **NF / NR**: number of fields on this line, and line number so far.
- **FS / OFS (-F)**: the input and output column separators.
- **BEGIN / END**: blocks that run before and after all lines.
- **-v**: passes a shell variable into awk safely.

## The model

awk reads input **record by record** (lines by default), splits each into **fields**, and for each rule
`pattern { action }` runs the action when the pattern is true. Missing pattern = every line; missing action = print
the line.

```bash setup
cat > procs.txt <<'EOF'
USER   PID  CPU  MEM  CMD
root   1    0.0  0.1  init
ada    412  12.5 3.2  python
bob    977  45.0 10.1 java
ada    1001 2.1  0.4  bash
EOF
```

Every cell in this lesson starts with `procs.txt` already created by a hidden setup step (shown in the first cell).

```bash run
cat > procs.txt <<'EOF'
USER   PID  CPU  MEM  CMD
root   1    0.0  0.1  init
ada    412  12.5 3.2  python
bob    977  45.0 10.1 java
ada    1001 2.1  0.4  bash
EOF
awk '{ print $1, $5 }' procs.txt                 # fields, OFS (space) between
echo ---
awk 'NR > 1 && $3 > 10 { print $5 " uses " $3 "% CPU" }' procs.txt
echo ---
awk '$1 == "ada"' procs.txt                      # pattern only: print matching lines
echo ---
awk '/java|python/ { print NR ": " $NF }' procs.txt   # regex pattern; $NF = last field
```

## Built-in variables

| Var | Meaning |
|---|---|
| `$0` | whole record; `$1`..`$NF` fields |
| `NF` | number of fields in this record |
| `NR` | record number across all input |
| `FNR` | record number in the current file |
| `FS` / `-F` | input field separator (default: runs of whitespace, leading ones ignored) |
| `OFS` | output field separator (used by `print a, b` and when you modify a field) |
| `RS` / `ORS` | record separators (default newline) |
| `FILENAME` | current file |

```bash run
echo "a:b:c" | awk -F: '{ print NF, $2 }'
echo "a:b:c" | awk -F: -v OFS=- '{ $1 = $1; print }'       # assigning a field rebuilds $0 with OFS
echo "a,b,,d" | awk -F, '{ print NF " fields, third=[" $3 "]" }'
printf 'x y\n' > f1; printf 'p\nq\n' > f2
awk '{ print FILENAME, FNR, NR }' f1 f2
```

## BEGIN and END

`BEGIN` runs before any input (set FS, print headers); `END` after all input (totals).

```bash run
awk 'BEGIN { FS = ":"; print "--header--" } { print $1 } END { print NR " lines" }' <<< $'a:1\nb:2'
awk 'NR > 1 { cpu[$1] += $3 } END { for (u in cpu) print u, cpu[u] }' procs.txt | sort
awk 'NR > 1 { n++; sum += $4 } END { printf "avg mem %.2f over %d procs\n", sum / n, n }' procs.txt
awk 'BEGIN { printf "%5.1f|%-6s|%03d\n", 3.14159, "ab", 7 }'
```

Variables need no declaration: they start as `""` / 0. `printf` doesn't add a newline; `print` does.

## Shell variables: use -v

```bash run
limit=5
awk -v lim="$limit" 'NR > 1 && $3 > lim { print $5 }' procs.txt
# DON'T splice shell variables into the program text: quoting breaks and it is code injection.
user="ada"
awk -v u="$user" '$1 == u { c++ } END { print u " has " c " procs" }' procs.txt
```

(`ENVIRON["NAME"]` reads exported variables without escape processing.)

## Exercise

From `procs.txt`, print the command with the highest CPU and its value as `top: CMD (CPU)`, skipping the header,
in one awk program.

```bash exercise id=topcpu
cat > procs.txt <<'EOF'
USER   PID  CPU  MEM  CMD
root   1    0.0  0.1  init
ada    412  12.5 3.2  python
bob    977  45.0 10.1 java
ada    1001 2.1  0.4  bash
EOF
# TODO: awk ...
```

```text expect id=topcpu
top: java (45.0)
```

```bash solution id=topcpu
cat > procs.txt <<'EOF'
USER   PID  CPU  MEM  CMD
root   1    0.0  0.1  init
ada    412  12.5 3.2  python
bob    977  45.0 10.1 java
ada    1001 2.1  0.4  bash
EOF
awk 'NR > 1 && (best == "" || $3 + 0 > max) { max = $3 + 0; best = $5; raw = $3 } END { print "top: " best " (" raw ")" }' procs.txt
```

## Interview check

**Q: What is `NR` vs `FNR`?**
> `NR` counts records across all input files; `FNR` restarts at 1 for each file. `NR == FNR` is true only while reading the first file, the basis of the two-file join idiom.

**Q: How do you change the output separator, and why does `$1=$1` matter?**
> Set `OFS` (`-v OFS=,`). awk only rebuilds `$0` with OFS when a field is assigned, so `{$1=$1; print}` forces it.

**Q: How do you pass a shell variable into awk?**
> `awk -v name="$value" '...'`. Never interpolate into the program string: quotes break it and it allows code injection. Note `-v` processes backslash escapes; use `ENVIRON` for raw values.

**Q: What's the default field splitting?**
> Runs of spaces and tabs, ignoring leading and trailing whitespace. A single-character `-F,` splits on each comma (empty fields are kept); a longer FS is a regex.

**Q: What do `BEGIN` and `END` do?**
> `BEGIN` runs before reading input (initialise, set FS, header). `END` runs after the last record (totals, reports). In `END`, `$0` and `NF` keep the last record's values in most awks.
