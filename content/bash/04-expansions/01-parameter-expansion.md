---
title: Parameter expansion
description: Defaults and required values, length, substrings, prefix/suffix removal, search and replace, case conversion, indirection and the @ transformations, all without forking a process.
minutes: 16
objectives:
  - Use the default/alternate/error forms and know what the colon changes
  - Strip prefixes and suffixes to replace basename, dirname and extension tools
  - Replace substrings and change case in pure bash
---

## Explain it like I'm 10

Parameter expansion is a set of small built-in tools for changing a variable's value as you read it: give a default, cut off the front or back, replace words, or change case. Because they are built in, they are fast.

Think of a pencil case with tools you use on a word card: scissors to trim the start, scissors to trim the end, an eraser to swap letters, and a sticker that says "if this card is blank, use this other word".

Tiny example: file=photo.jpg. ${file%.jpg} gives photo. ${file#photo} gives .jpg. ${name:-Guest} gives Guest when name is empty. ${#file} gives 9, its length.

All of these work without starting another program.

Words to know:
- **Parameter**: a variable or argument whose value you read with $.
- **Default value**: what to use when the variable is unset or empty.
- **Prefix / suffix removal**: trimming a matching part off the start or end.
- **Substring**: a slice of the text by position.
- **Indirection**: using one variable's value as the name of another.
- **Fork**: starting a new process; these tools avoid it.

Parameter expansion is bash's built-in string library. It runs inside the shell, so it is much faster than calling
`sed`, `basename` or `cut` in a loop (no fork + exec).

## Defaults, required, alternate

| Form | If `var` is unset or empty | Otherwise |
|---|---|---|
| `${var:-word}` | `word` | `$var` |
| `${var:=word}` | assign `word` to var, then use it | `$var` |
| `${var:?msg}` | print `msg` to stderr, **exit** a non-interactive shell | `$var` |
| `${var:+word}` | empty | `word` |

Without the colon (`${var-word}` etc.) only **unset** triggers, an empty value counts as set.

```bash run
unset port; host=""
echo "port=${port:-8080} host=${host:-localhost} host-no-colon=[${host-localhost}]"
: "${LOG_LEVEL:=info}"; echo "LOG_LEVEL now assigned: $LOG_LEVEL"
flag=1; echo "args: --x ${flag:+--verbose}"
( : "${DB_URL:?DB_URL must be set}" ) 2>&1 | sed 's/^.*DB_URL:/DB_URL:/'
```

`: "${X:=default}"` is the idiom for "set if not set": `:` is the no-op builtin, so only the expansion's side effect
remains.

## Length and substrings

```bash run
s="Hello, World"
echo "length: ${#s}"
echo "from 7: ${s:7}"
echo "7, len 3: ${s:7:3}"
echo "last 5: ${s: -5}"      # the space matters: ${s:-5} is the default form!
echo "drop last 2: ${s:0:-2}"
```

## Removing prefixes and suffixes

`#` removes from the **front**, `%` from the **back**. Single = shortest match, double = longest. The pattern is a
**glob**, not a regex.

```bash run
path="/var/log/nginx/access.log.2.gz"
echo "basename:   ${path##*/}"
echo "dirname:    ${path%/*}"
echo "ext (last): ${path##*.}"
echo "no last ext:${path%.*}"
echo "no exts:    $(f=${path##*/}; echo "${f%%.*}")"
echo "first dir:  $(p=${path#/}; echo "${p%%/*}")"
```

Memory aid: on a US keyboard `#` is left of `$` and `%` is right of it.

## Search and replace

| Form | Replaces |
|---|---|
| `${var/pat/rep}` | first match |
| `${var//pat/rep}` | all matches |
| `${var/#pat/rep}` | match anchored at the start |
| `${var/%pat/rep}` | match anchored at the end |

```bash run
s="a-b-c-d"
echo "${s/-/_}  ${s//-/_}  ${s//-}"
f="report.final.txt"; echo "${f/%.txt/.md}"
url="http://example.com"; echo "${url/#http:/https:}"
messy="  lots   of   space  "; shopt -s extglob; echo "[${messy//+( )/ }]"
```

## Case conversion (bash 4+)

```bash run
w="hello World"
echo "${w^}  ${w^^}  ${w,,}  ${w~~}"
env="Prod"; [[ ${env,,} == prod ]] && echo "case-insensitive match"
```

`^` first char upper, `^^` all upper, `,`/`,,` lower, `~~` toggle. macOS's bash 3.2 does not have these; use `tr`.

## Indirection, names and transformations

```bash run
DB_HOST=db1; key=DB_HOST
echo "indirect: ${!key}"
echo "names starting DB_: ${!DB_*}"
arr=(x y z); echo "indices: ${!arr[*]}"
v="it's \$5"
echo "Q (shell-quoted): ${v@Q}"
declare -i n=5; echo "A (as declaration): ${n@A}"
lower=abc; echo "U: ${lower@U}"
```

`${var@Q}` (bash 4.4+) is the safe way to log a value or build a command for `ssh`. In bash 4.3+ prefer a nameref
(`declare -n`) over `${!name}` for writing through a name.

## Exercise

Given `file=/srv/app/releases/v2.3.1/app-v2.3.1.tar.gz`, print, using only parameter expansion:
the directory, the filename, the filename without `.tar.gz`, the version (`2.3.1`) taken from the parent directory
name, and the filename in upper case.

```bash exercise id=paths
file=/srv/app/releases/v2.3.1/app-v2.3.1.tar.gz
# TODO: five echo lines
```

```text expect id=paths
/srv/app/releases/v2.3.1
app-v2.3.1.tar.gz
app-v2.3.1
2.3.1
APP-V2.3.1.TAR.GZ
```

```bash solution id=paths
file=/srv/app/releases/v2.3.1/app-v2.3.1.tar.gz
dir=${file%/*}
name=${file##*/}
echo "$dir"
echo "$name"
echo "${name%.tar.gz}"
parent=${dir##*/}
echo "${parent#v}"
echo "${name^^}"
```

## Interview check

**Q: `${x:-y}` vs `${x-y}`?**
> Both substitute `y` when `x` is unset. With the colon, an empty `x` also counts as missing. Same distinction for `:=`, `:?`, `:+`.

**Q: How do you get a file's extension and basename without external commands?**
> `${f##*/}` for the basename, `${f%/*}` for the directory, `${f##*.}` for the last extension, `${f%.*}` to drop it. Watch edge cases: a name without a dot returns itself for `${f##*.}`, and dotfiles like `.bashrc`.

**Q: Why is `${s:-5}` not "last five characters"?**
> `:-` is the default-value operator. For a negative offset you need a space or parentheses: `${s: -5}` or `${s:(-5)}`.

**Q: Is the pattern in `${var//pat/rep}` a regex?**
> No, it is a glob pattern (with extglob forms if enabled). For regex use `[[ $s =~ re ]]` with `BASH_REMATCH`, or sed.

**Q: Why does this matter for performance?**
> Each `$(basename "$f")` forks a subshell and execs a program, around a millisecond or more each. In a loop over 100,000 files, parameter expansion is orders of magnitude faster because it stays in-process.
