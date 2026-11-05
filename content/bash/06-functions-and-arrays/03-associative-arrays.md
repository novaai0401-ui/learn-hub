---
title: Associative arrays
description: declare -A maps, setting and testing keys, iterating keys and values in a deterministic order, counting and grouping, and the bash 4 requirement.
minutes: 12
objectives:
  - Create and use associative arrays (maps)
  - Test key existence correctly and iterate in sorted order
  - Count and group data in pure bash
---

## Explain it like I'm 10

An associative array, or map, stores values under names instead of numbers. You look things up by a word, such as a person's name, rather than by a position.

Think of a class register: next to each name you write a score. You ask "what did Mia get?" and read the answer straight away. The register does not keep names in any special order, so if you want them sorted you sort them yourself.

Tiny example: declare -A score; score[Mia]=9; score[Leo]=7. ${score[Mia]} gives 9. Counting is easy: each time you see a word, add one to its box.

Maps need bash version 4 or newer, which matters on older Macs.

Words to know:
- **Associative array (map)**: values stored under text keys.
- **Key**: the name you look up, like Mia.
- **Value**: what is stored under the key, like 9.
- **declare -A**: the command that creates a map; it is required.
- **Set**: using map keys to remember "have I seen this?".
- **Deterministic order**: a predictable order, which you get by sorting keys.

## Maps need declare -A

```bash run
declare -A port=([http]=80 [https]=443)
port[ssh]=22
port+=([dns]=53 [smtp]=25)
echo "https is ${port[https]}, count ${#port[@]}"
[[ -v port[ssh] ]] && echo "ssh key exists"
[[ -v port[ftp] ]] || echo "ftp key missing"
unset 'port[smtp]'
for k in $(printf '%s\n' "${!port[@]}" | sort); do echo "$k=${port[$k]}"; done
```

- Without `declare -A`, `port[http]=80` creates an **indexed** array where `http` is evaluated arithmetically as 0.
  A silent, nasty bug.
- **Iteration order is unspecified** (hash order, changes between bash versions). Sort the keys when output order
  matters; the loop above sorts.
- Keys with spaces are fine: `m["two words"]=1`. Iterate with `"${!m[@]}"` quoted when they might contain spaces.
- Bash 4.0+. macOS's system bash 3.2 has no associative arrays; install a newer bash or use awk.

## Counting

```bash run
words="the cat and the dog and the bird"
declare -A count=()
for w in $words; do count[$w]=$(( ${count[$w]:-0} + 1 )); done
for w in "${!count[@]}"; do printf '%s %s\n' "${count[$w]}" "$w"; done | sort -k1,1nr -k2,2
```

`(( count[$w]++ ))` also works but trips `set -e` the first time (old value 0).

## Grouping

```bash run
declare -A by_team=()
while IFS=: read -r user team; do
  by_team[$team]+="${by_team[$team]:+,}$user"     # comma only between items
done <<'EOF'
alice:infra
bob:web
carol:infra
dave:data
erin:web
EOF
for t in $(printf '%s\n' "${!by_team[@]}" | sort); do echo "$t: ${by_team[$t]}"; done
```

`${x:+,}` expands to `,` only when `x` is already non-empty: a neat way to join without a trailing separator.

## Maps as sets and lookups

```bash run
declare -A seen=()
dedupe() { local x; for x in "$@"; do [[ -v seen[$x] ]] && continue; seen[$x]=1; printf '%s ' "$x"; done; echo; }
dedupe b a b c a d
declare -A env_url=([dev]=https://dev.example.com [prod]=https://example.com)
env=staging
echo "url: ${env_url[$env]:-unknown env $env}"
```

## Exercise

Count HTTP status codes from the log lines below (status is the 3rd field) and print `code count` lines sorted by
code. Use an associative array and `read`.

```bash exercise id=status
log='GET /a 200
GET /b 404
POST /c 200
GET /d 500
GET /a 200
GET /e 404'
declare -A n=()
# TODO: while read -r ...; done <<< "$log"
```

```text expect id=status
200 3
404 2
500 1
```

```bash solution id=status
log='GET /a 200
GET /b 404
POST /c 200
GET /d 500
GET /a 200
GET /e 404'
declare -A n=()
while read -r _ _ code; do
  n[$code]=$(( ${n[$code]:-0} + 1 ))
done <<< "$log"
for c in "${!n[@]}"; do echo "$c ${n[$c]}"; done | sort -n
```

## Interview check

**Q: What happens if you forget `declare -A`?**
> Bash creates an indexed array; string subscripts are evaluated as arithmetic, so `m[foo]` and `m[bar]` both refer to index 0 (unset variables are 0). Every key overwrites the same element.

**Q: In what order does `for k in "${!m[@]}"` iterate?**
> An unspecified hash order that can change between versions. Pipe the keys through `sort` when order matters.

**Q: How do you test whether a key exists, even with an empty value?**
> `[[ -v m[$key] ]]` (bash 4.3+), or `[[ ${m[$key]+x} ]]`. `[[ -n ${m[$key]} ]]` treats empty values as missing.

**Q: When would you switch from associative arrays to awk?**
> For anything over a few thousand lines: awk's arrays do the same counting/grouping in one process and are far faster than a bash `while read` loop. Also when portability to bash 3.2 matters.

**Q: Can you nest maps?**
> No. Bash has no nested data structures. Fake it with compound keys (`m[$user,$field]`), or use `jq`/Python for structured data.
