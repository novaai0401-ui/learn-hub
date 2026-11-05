---
title: IFS and read -r
description: What IFS controls, whitespace vs non-whitespace IFS characters, read's options (-r -a -d -n -p -t -s), reading fields from CSV-like data, NUL-delimited input, and prompting the user.
minutes: 14
objectives:
  - Explain how read splits a line into variables using IFS
  - Read lines, fields, and NUL-delimited records safely
  - Know read's options for prompts, timeouts and single characters
---

## Explain it like I'm 10

read takes one line of input and puts it into variables. IFS is the setting that says which characters separate the pieces of that line.

Think of cutting a sandwich. IFS is where the knife goes. If IFS is a comma, "ham,cheese,bread" becomes three pieces. read is the hand that puts each piece onto a separate plate.

Tiny example: IFS=, read -r name age <<< "Ana,10" sets name to Ana and age to 10. The -r flag stops backslashes being treated as special, which you almost always want.

For file names, which can contain almost any character, the only fully safe separator is the NUL character, a "zero" byte that cannot appear in a name.

Words to know:
- **IFS**: Internal Field Separator, the characters that split fields.
- **read**: reads one line into one or more variables.
- **-r, -a, -d, -p, -t, -s**: options for raw input, array, end character, prompt, time limit and silent typing.
- **Field**: one piece of a split line.
- **NUL**: a zero byte, used as a safe separator between file names.

## IFS

`IFS` (Internal Field Separator, default space-tab-newline) is used by **word splitting** of unquoted expansions, by
`read` to split a line into fields, and by `"$*"` / `"${a[*]}"` for joining (first character).

Two kinds of IFS characters:
- **Whitespace** (space, tab, newline) in IFS: runs collapse, leading/trailing ones are ignored.
- **Non-whitespace** (`,` `:`): each one is a separator, so `a,,b` has an **empty** middle field.

```bash run
IFS=' ' read -r a b c <<< "  one   two  three  "
echo "[$a][$b][$c]"
IFS=, read -r a b c <<< "one,,three"
echo "[$a][$b][$c]"
IFS=: read -r a b <<< "x:y:z:w"
echo "[$a][$b]  <- the last variable gets the rest of the line"
```

## read, option by option

| Option | Meaning |
|---|---|
| `-r` | raw: backslash is not an escape. **Always use it.** |
| `-a arr` | split into an array |
| `-d c` | read until character c instead of newline (`-d ''` = NUL) |
| `-n N` / `-N N` | read N characters |
| `-p prompt` | prompt (to stderr, interactive only) |
| `-s` | silent (passwords) |
| `-t secs` | timeout, returns > 128 on timeout |
| `-u fd` | read from file descriptor fd |

With no variable names, `read` puts the whole line in `REPLY` **without** trimming whitespace.

```bash run
printf 'C:\\temp\\new\n' > p.txt
read line < p.txt;    echo "without -r: $line"
read -r line < p.txt; echo "with -r:    $line"
printf '   padded   \n' > s.txt
read -r line < s.txt;       echo "default IFS trims: [$line]"
IFS= read -r line < s.txt;  echo "IFS= keeps:        [$line]"
read -ra parts <<< "a b  c"; echo "array: ${#parts[@]} parts, last=${parts[-1]}"
```

`IFS= read -r line` sets IFS only for that `read`, the prefix assignment form.

## Parsing delimited data

```bash run
cat > users.csv <<'EOF'
id,name,role
1,Ada Lovelace,admin
2,Linus,dev
3,Grace Hopper,
EOF
{
  read -r _header
  while IFS=, read -r id name role; do
    printf '%s|%-13s|%s\n' "$id" "$name" "${role:-<none>}"
  done
} < users.csv
```

A `{ ...; } < file` group lets you consume the header with one `read` and the rest in the loop, from the same open
file. This handles simple CSV; quoted fields with embedded commas need a real parser (Python's `csv`, `mlr`, or
awk with FPAT).

## NUL-delimited input: the only fully safe filename stream

Filenames can contain newlines; only NUL (`\0`) cannot appear in a path.

```bash run
mkdir d && touch d/plain.txt "d/with space.txt" "d/new
line.txt"
find d -type f -print0 | sort -z | while IFS= read -r -d '' f; do
  printf 'file: %q\n' "$f"
done
mapfile -d '' -t arr < <(find d -type f -print0); echo "mapfile -d '': ${#arr[@]} files"
```

## Interactive prompts (static: no terminal here)

```bash
read -rp "Deploy to prod? [y/N] " answer
[[ ${answer,,} == y ]] || { echo "aborted"; exit 1; }
read -rsp "Password: " pw; echo            # -s: no echo
if read -rt 10 -p "Continue? " ok; then ...; else echo "timed out"; fi
read -rn1 -p "Press any key"                 # one char
[[ -t 0 ]] || { echo "not interactive, refusing to prompt" >&2; exit 1; }   # CI guard
```

## Exercise

Parse `/etc/passwd`-style lines (given below) and print `user uid shell` for users whose UID is at least 1000,
sorted by UID.

```bash exercise id=passwd
data='root:x:0:0:root:/root:/bin/bash
ada:x:1001:1001:Ada:/home/ada:/bin/zsh
daemon:x:1:1::/:/usr/sbin/nologin
bob:x:1000:1000:Bob,,,:/home/bob:/bin/bash'
# TODO: while IFS=: read -r ...
```

```text expect id=passwd
bob 1000 /bin/bash
ada 1001 /bin/zsh
```

```bash solution id=passwd
data='root:x:0:0:root:/root:/bin/bash
ada:x:1001:1001:Ada:/home/ada:/bin/zsh
daemon:x:1:1::/:/usr/sbin/nologin
bob:x:1000:1000:Bob,,,:/home/bob:/bin/bash'
while IFS=: read -r user _ uid _ _ _ shell; do
  (( uid >= 1000 )) && echo "$user $uid $shell"
done <<< "$data" | sort -k2,2n
```

## Interview check

**Q: Why `IFS= read -r line` and not just `read line`?**
> Without `-r`, backslashes are treated as escapes and removed (and a trailing backslash joins lines). Without `IFS=`, leading and trailing whitespace is trimmed. Together they read the line exactly.

**Q: How does IFS treat `a,,b` vs `a  b`?**
> Non-whitespace IFS characters delimit individually, so `a,,b` with IFS=, gives three fields with an empty middle. Whitespace IFS characters collapse, so `a  b` gives two fields.

**Q: What happens to the extra fields when `read` has fewer variables than fields?**
> The last variable receives the remainder of the line, including separators. Use `_` as a throwaway variable for fields you don't need.

**Q: How do you process filenames that may contain newlines?**
> `find ... -print0` piped to `while IFS= read -r -d '' f` or `xargs -0`, or `mapfile -d ''`. NUL is the only byte that cannot be in a path.

**Q: Why does my loop skip the last line of a file?**
> The file has no trailing newline: `read` returns non-zero at EOF even though it filled the variable. Use `while IFS= read -r line || [[ -n $line ]]`.
