---
title: Subshells, grouping and process substitution
description: ( ) subshells vs { } groups, what creates a subshell implicitly, the while-read-in-a-pipe bug and its fixes (redirection, process substitution, lastpipe), and <( ) / >( ) for commands that need files.
minutes: 15
objectives:
  - Know when code runs in a subshell and what that means for variables
  - Fix the "variable empty after the loop" bug three ways
  - Use process substitution with diff, comm, paste and tee
---

## Explain it like I'm 10

Sometimes bash runs commands in a copy of itself, called a subshell. Changes made in the copy, such as setting a variable, disappear when the copy ends. Knowing when copies happen explains some confusing bugs.

Think of doing homework on a photocopy of your notebook. You can scribble freely, but when you throw the copy away, your real notebook is unchanged. Round brackets ( ) make a photocopy; curly braces { } just group work in the real notebook.

Tiny example: count=0; echo hi | while read x; do count=1; done; echo $count prints 0, because the loop ran in a copy. Feeding the loop with a redirect instead keeps it in your shell.

Process substitution, <( cmd ), lets a command that wants a file name read another command's output instead.

Words to know:
- **Subshell**: a copy of the shell that runs commands separately.
- **( ) vs { }**: group in a copy, or group in the current shell.
- **lastpipe**: a setting that runs the last pipe stage in the current shell.
- **Process substitution**: <( ) or >( ), which look like file names but connect to commands.

## ( ) vs { }

| | `( list )` | `{ list; }` |
|---|---|---|
| Process | **subshell** (a fork) | current shell |
| Variable changes, `cd`, `set` | lost when it ends | persist |
| `exit` | exits only the subshell | exits the script |
| Syntax | no spaces needed | spaces after `{`, and `;` or newline before `}` |

```bash run
x=1
( x=2; cd /; echo "in subshell x=$x" ); echo "after ( ): x=$x"
{ x=3; echo "in group x=$x"; }; echo "after { }: x=$x"
( exit 4 ); echo "subshell exit only ended the subshell: $?"
{ echo a; echo b; } | tr '\n' ' '; echo "(a group can be piped or redirected as one unit)"
```

Subshells are great for isolation: `(cd build && make)`, `(set +e; risky)`, `(umask 077; touch secret)`.

## What else runs in a subshell

- `$(command substitution)`
- Every part of a **pipeline** (by default)
- Background jobs `cmd &`
- `( )` explicitly
- Process substitution `<( )`

`$BASHPID` tells you which process you are in; `$$` does not change:

```bash run
[[ $$ == "$BASHPID" ]] && echo "main shell: \$\$ equals \$BASHPID"
( [[ $$ != "$BASHPID" ]] && echo "subshell: \$\$ stays the parent's pid, \$BASHPID differs" )
```

## The pipe-into-while bug

```bash run
printf 'a\nb\nc\n' > items.txt
count=0
cat items.txt | while read -r line; do count=$((count + 1)); done
echo "piped: count=$count (the loop ran in a subshell)"

count=0
while read -r line; do count=$((count + 1)); done < items.txt
echo "redirect: count=$count"

count=0
while read -r line; do count=$((count + 1)); done < <(grep -v b items.txt)
echo "process substitution: count=$count"

shopt -s lastpipe            # bash 4.2+: last pipeline part runs in the current shell
count=0                      # (only when job control is off, i.e. in scripts)
grep . items.txt | while read -r line; do count=$((count + 1)); done
echo "lastpipe: count=$count"
```

## Process substitution

`<(cmd)` runs cmd and expands to a **filename** (`/dev/fd/63` or a named pipe) you can read from; `>(cmd)` gives one
you can write to. Use it where a command insists on file arguments:

```bash run
printf 'b\na\nc\n' > one.txt; printf 'c\nb\nd\n' > two.txt
diff <(sort one.txt) <(sort two.txt) | grep '^[<>]'
echo "common lines: $(comm -12 <(sort one.txt) <(sort two.txt) | tr '\n' ' ')"
paste -d, <(printf '1\n2\n') <(printf 'x\ny\n')
echo "it is a filename: $(echo <(true) | sed 's/[0-9][0-9]*$/N/')"
```

Writing side:

```bash
# Log everything to a file AND keep stdout:
exec > >(tee -a deploy.log) 2>&1
# Compress while also computing a checksum, reading the data once:
tar cf - data/ | tee >(sha256sum > data.tar.sha256) | gzip > data.tar.gz
```

Process substitution is bash/zsh/ksh, not POSIX sh. Its exit status is not checked by `set -e`; `wait $!` can retrieve
it (bash 4.4+, since `$!` is set to the process substitution's PID).

## Exercise

Total the sizes in this "du-like" output into a variable `total` using a while-read loop in the **current** shell
(not a pipe), and print `files=N total=T`.

```bash exercise id=sum
gen() { printf '%s\n' "120 a.log" "30 b.log" "850 c.log"; }
files=0 total=0
# TODO: while read -r size name; do ...; done < <(gen)
echo "files=$files total=$total"
```

```text expect id=sum
files=3 total=1000
```

```bash solution id=sum
gen() { printf '%s\n' "120 a.log" "30 b.log" "850 c.log"; }
files=0 total=0
while read -r size name; do
  files=$((files + 1))
  total=$((total + size))
done < <(gen)
echo "files=$files total=$total"
```

## Interview check

**Q: Why is my counter 0 after `cmd | while read line; do ((n++)); done`?**
> Each pipeline element runs in a subshell; the loop incremented a copy. Use `while ...; done < <(cmd)`, `done < file`, or `shopt -s lastpipe` (scripts only), or print the result from inside the subshell.

**Q: `( )` vs `{ }`?**
> Parentheses fork a subshell: state changes don't leak, `exit` only exits it. Braces group in the current shell: changes persist, it can be redirected or piped as a unit, and needs `;` before `}`.

**Q: What does `<(cmd)` expand to?**
> A path such as `/dev/fd/63` connected to cmd's stdout through a pipe. Programs read it like a file, but it is not seekable.

**Q: Name the things that create subshells.**
> `( )`, `$( )` and backticks, pipeline elements, `&` background jobs, process substitution, and coprocesses.

**Q: When is a subshell desirable?**
> To scope `cd`, `set` options, `umask`, `IFS` or traps temporarily, to run something in parallel, or to make sure an `exit` in sourced code doesn't kill the caller.
