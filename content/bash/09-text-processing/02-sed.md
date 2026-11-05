---
title: sed, the stream editor
description: The pattern-space model, s/// with flags and delimiters, addresses and ranges, d/p/-n, insert/append/change, capture groups, in-place editing and the GNU vs BSD -i difference, and when to switch to awk.
minutes: 15
objectives:
  - Explain how sed processes input line by line
  - Substitute with groups, flags and alternate delimiters
  - Select lines with addresses and ranges, and edit files in place portably
---

## Explain it like I'm 10

sed is a "stream editor": it reads text one line at a time, changes it according to your rules, and prints the result. It is best known for search and replace.

Think of a conveyor belt of sentence cards. sed stands at the belt with a rule like "wherever you see cat, write dog". Each card is placed on sed's workbench, fixed, and sent on. sed never looks back at earlier cards unless you ask it to keep one in a spare drawer.

Tiny example: echo "I like cats" | sed 's/cat/dog/' prints I like dogs. sed -n '2p' prints only line 2. sed '/^#/d' deletes comment lines.

Editing a file in place works slightly differently on Linux and Mac, a common cause of broken scripts.

Words to know:
- **Pattern space**: sed's workbench holding the current line.
- **s///**: the substitute command, find and replace.
- **Address**: which lines a command applies to, like 2 or /error/.
- **Range**: from one address to another.
- **-n and p**: print only lines you ask for.
- **In-place (-i)**: write changes back to the file.
- **Hold space**: a spare area for keeping text between lines.

## The model

sed reads a line into the **pattern space**, runs the script on it, prints the pattern space (unless `-n`), and
moves on. Commands are `[address]command`.

```bash run
printf 'apple pie\nbanana split\ncherry pie\n' > menu.txt
sed 's/pie/tart/' menu.txt                 # first match per line
echo ---
sed 's/p/P/g' menu.txt | head -1           # g: all matches
sed 's/p/P/2' menu.txt | head -1           # only the 2nd match
sed -n 's/pie/tart/p' menu.txt             # -n + p: print only changed lines
sed 's/PIE/tart/I' menu.txt | tail -1      # I: case-insensitive (GNU)
```

## Delimiters, groups, &

```bash run
echo "/usr/local/bin" | sed 's#/usr/local#/opt#'           # any delimiter avoids escaping /
echo "John Smith" | sed -E 's/([A-Za-z]+) ([A-Za-z]+)/\2, \1/'
echo "price 42" | sed -E 's/[0-9]+/[&]/'                   # & = the whole match
echo "2024-05-01" | sed -E 's/([0-9]{4})-([0-9]{2})-([0-9]{2})/\3.\2.\1/'
echo "a.b.c" | sed 's/\./-/g'                              # escape regex metacharacters
```

## Addresses and ranges

| Address | Selects |
|---|---|
| `3` | line 3 |
| `$` | last line |
| `/re/` | lines matching re |
| `2,4` | lines 2 to 4 |
| `/start/,/end/` | from a match to the next match (inclusive) |
| `1~2` | every 2nd line starting at 1 (GNU) |
| `addr!` | lines NOT matching |

```bash run
seq 1 10 > n.txt
sed -n '3p' n.txt | tr '\n' ' '; echo "  <- 3p"
sed -n '2,4p' n.txt | tr '\n' ' '; echo "  <- 2,4p"
sed -n '$p' n.txt; sed '1,7d' n.txt | tr '\n' ' '; echo "  <- 1,7d"
sed '/^[2468]$/d' n.txt | tr '\n' ' '; echo "  <- delete single even digits"
printf 'a\n[db]\nhost=x\nport=1\n[web]\nport=2\n' > app.ini
sed -n '/^\[db\]/,/^\[/p' app.ini              # an INI section (includes the next header)
sed '/^\[db\]/,/^\[/{/^port=/s/=.*/=5432/}' app.ini | grep port   # edit only inside the section
```

## Other commands

```bash run
printf 'one\ntwo\nthree\n' > t.txt
sed '2i\inserted before two' t.txt | tr '\n' ' '; echo
sed '2a\appended after two' t.txt | tr '\n' ' '; echo
sed '2c\changed' t.txt | tr '\n' ' '; echo
sed -e 's/one/1/' -e 's/three/3/' t.txt | tr '\n' ' '; echo
sed '/^$/d; s/[[:space:]]*$//' <<< $'x  \n\ny' | cat -A | tr '\n' ' '; echo "  <- strip blank lines and trailing spaces"
```

## In-place editing: GNU vs BSD

```bash
sed -i 's/old/new/' file          # GNU (Linux, Git Bash)
sed -i '' 's/old/new/' file       # BSD/macOS: -i takes a REQUIRED suffix argument
sed -i.bak 's/old/new/' file      # works on both: keeps file.bak
perl -pi -e 's/old/new/' file     # another portable option
```

`sed -i` writes a new file and renames it over the original (new inode: breaks hard links, resets ownership if run as
another user).

```bash run
printf 'debug=true\nport=80\n' > conf.ini
sed -i.bak -e 's/^debug=.*/debug=false/' -e 's/^port=.*/port=8080/' conf.ini
cat conf.ini; echo "backup kept: $(cat conf.ini.bak | tr '\n' ' ')"
```

## Hold space (just enough to recognise it)

sed has a second buffer, the **hold space** (`h H g G x`). Classic one-liners: `sed -n '1!G;h;$p'` reverses a file
(like `tac`). Beyond this, use awk: it is easier to read and review.

## Exercise

Turn `KEY=value` lines into `export KEY="value"` lines, skipping comments (`#...`) and blank lines, using a single
`sed -E` invocation.

```bash exercise id=sedenv
cat > .env <<'EOF'
# database
DB_HOST=localhost

DB_PORT=5432
APP_NAME=my app
EOF
# TODO: sed -E ...
```

```text expect id=sedenv
export DB_HOST="localhost"
export DB_PORT="5432"
export APP_NAME="my app"
```

```bash solution id=sedenv
cat > .env <<'EOF'
# database
DB_HOST=localhost

DB_PORT=5432
APP_NAME=my app
EOF
sed -E -e '/^[[:space:]]*(#|$)/d' -e 's/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/export \1="\2"/' .env
```

## Interview check

**Q: How does `sed -n '/foo/p'` differ from `grep foo`?**
> Same output. `-n` disables automatic printing and `p` prints the matching lines. sed is useful when you also need to transform, or select by ranges.

**Q: How do you replace a path containing slashes?**
> Use another delimiter: `s#/old/path#/new/path#`. Any character after `s` becomes the delimiter.

**Q: Why does `sed -i 's/a/b/' file` fail on macOS?**
> BSD sed's `-i` requires a backup suffix argument, so it treats the script as the suffix. Use `sed -i '' ...` on macOS, or `sed -i.bak ...` which works on both, or perl.

**Q: How do you edit only within a block, like one INI section?**
> A range address with a nested block: `sed '/^\[db\]/,/^\[/{ s/^port=.*/port=5432/ }'`.

**Q: When do you stop using sed?**
> When you need fields, arithmetic, state across lines, or multiple conditions. awk handles those readably; sed's hold-space tricks are hard to maintain.
