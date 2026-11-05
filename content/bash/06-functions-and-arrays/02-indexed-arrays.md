---
title: Indexed arrays and mapfile
description: Creating, appending, indexing and slicing arrays, "${a[@]}" vs ${a[*]}, sparse arrays and unset, building command lines safely as arrays, and reading lines with mapfile/readarray.
minutes: 15
objectives:
  - Create, iterate, slice and modify arrays with correct quoting
  - Build command lines as arrays instead of strings
  - Load a file into an array with mapfile
---

## Explain it like I'm 10

An array holds a list of values under one name, numbered from zero. It is the safe way to keep items that might contain spaces, like file names.

Think of an egg carton with numbered cups. Cup 0 holds "apple", cup 1 holds "big pear". Each cup keeps its whole item, even if it has spaces. You can add eggs at the end, take one out (leaving an empty cup), or look at a few cups at once.

Tiny example: fruits=(apple "big pear" plum). ${fruits[1]} is big pear. ${#fruits[@]} is 3. "${fruits[@]}" gives all three, each kept whole.

Arrays are also the right way to build up a command and its options before running it.

Words to know:
- **Array**: a list of values stored under one name.
- **Index**: the number of a slot, starting at 0.
- **"${a[@]}"**: every element, each as its own word.
- **${a[\*]}**: every element joined into one string.
- **Sparse array**: an array with gaps after elements are removed.
- **mapfile / readarray**: read lines of a file into an array.

## Basics

```bash run
fruits=(apple "dragon fruit" cherry)
fruits+=(date)                       # append
fruits[10]=kiwi                      # sparse: indices 4-9 do not exist
echo "count=${#fruits[@]}"
echo "first=${fruits[0]} last=${fruits[-1]}"
echo "indices: ${!fruits[*]}"
echo "length of element 1: ${#fruits[1]}"
echo "slice from 1, take 2: ${fruits[*]:1:2}"
unset 'fruits[2]'                    # quote: [2] is a glob otherwise
echo "after unset: ${fruits[*]} (indices ${!fruits[*]})"
```

- `$fruits` alone is `${fruits[0]}`, a frequent bug.
- Arrays are 0-indexed in bash (1-indexed in zsh).
- Negative indices count from the end (bash 4.3+).

## Quoting: `"${a[@]}"` is the one you want

```bash run
a=("one two" three)
printf '<%s> ' "${a[@]}"; echo "  <- \"\${a[@]}\": each element one word"
printf '<%s> ' "${a[*]}"; echo "  <- \"\${a[*]}\": one joined word"
printf '<%s> ' ${a[@]};   echo "  <- unquoted: split again"
joined=$(IFS=,; echo "${a[*]}"); echo "join with comma: $joined"
```

Same rules as `"$@"` and `"$*"`.

## Arrays for command lines

Building a command in a string breaks on spaces and quotes. Build an array:

```bash run
mkdir -p "my dir"; touch "my dir/a b.txt"
cmd="ls my dir"                          # WRONG: no way to keep "my dir" together
ls_args=(-1 -- "my dir")
[[ $1 == -v ]] && ls_args=(-l "${ls_args[@]}")
ls "${ls_args[@]}"
opts=(); verbose=1
(( verbose )) && opts+=(--verbose)
opts+=(--name "Ada Lovelace")
printf '[%s]\n' "${opts[@]}"
```

This is the standard pattern for optional flags in deploy scripts (`helm upgrade "${helm_args[@]}"`).

## Modifying elements

```bash run
files=(a.txt b.txt c.log)
echo "${files[@]%.txt}"             # parameter expansion applies to each element
echo "${files[@]/#/src/}"           # prefix every element
echo "${files[@]^^}"
in_array() { local x; for x in "${@:2}"; do [[ $x == "$1" ]] && return 0; done; return 1; }
in_array c.log "${files[@]}" && echo "c.log is in the array"
```

## Reading into arrays: mapfile

```bash run
printf 'line one\nline two\n\nline four\n' > lines.txt
mapfile -t lines < lines.txt          # -t strips the newline; same as readarray
echo "count=${#lines[@]}"
printf '%d: [%s]\n' 0 "${lines[0]}" 2 "${lines[2]}" 3 "${lines[3]}"
mapfile -t sorted < <(printf '%s\n' c a b | sort)
echo "sorted: ${sorted[*]}"
read -ra words <<< "split   these words"
echo "read -a: ${#words[@]} words"
```

Not `arr=($(cmd))`: that splits on all whitespace and globs each word (SC2207). `mapfile` is bash 4+; on macOS
bash 3.2 use a `while read` loop.

## Exercise

Given a list of hosts with duplicates and a list to exclude, build an array of unique hosts, in original order,
without the excluded ones, then print `N hosts: h1 h2 ...`.

```bash exercise id=hosts
all=(web1 web2 db1 web1 cache1 db1 web3)
exclude=(db1 cache1)
result=()
# TODO
echo "${#result[@]} hosts: ${result[*]}"
```

```text expect id=hosts
3 hosts: web1 web2 web3
```

```bash solution id=hosts
all=(web1 web2 db1 web1 cache1 db1 web3)
exclude=(db1 cache1)
result=()
contains() { local x; for x in "${@:2}"; do [[ $x == "$1" ]] && return 0; done; return 1; }
for h in "${all[@]}"; do
  contains "$h" "${exclude[@]}" && continue
  contains "$h" "${result[@]}" && continue
  result+=("$h")
done
echo "${#result[@]} hosts: ${result[*]}"
```

(An associative array makes the membership test O(1); next lesson.)

## Interview check

**Q: `"${arr[@]}"` vs `"${arr[*]}"`?**
> `[@]` in quotes gives each element as its own word, preserving spaces. `[*]` in quotes joins all elements into one word with the first char of IFS. Unquoted, both are split and globbed.

**Q: How do you get the number of elements and the last element?**
> `${#arr[@]}` and `${arr[-1]}` (bash 4.3+) or `${arr[${#arr[@]}-1]}` for dense arrays. Arrays can be sparse, so the indices are `${!arr[@]}`.

**Q: Why build commands in arrays instead of strings?**
> A string is re-split on whitespace and globbed when expanded, so arguments with spaces or quotes break, and `eval` would be an injection risk. An array keeps each argument intact: `"${cmd[@]}"`.

**Q: Why is `arr=($(cmd))` a bug?**
> The output is split on every whitespace (not just newlines) and each word is glob-expanded. Use `mapfile -t arr < <(cmd)` for lines or `read -ra arr <<< "$s"` for words.

**Q: How do you pass an array to a function?**
> Pass its elements: `f "${arr[@]}"` (the function sees them as `"$@"`), or pass its name and use a nameref `local -n a=$1`. Bash cannot pass arrays by value as a single argument.
