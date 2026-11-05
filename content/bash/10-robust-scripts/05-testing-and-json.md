---
title: Testing scripts, and JSON with jq
description: Making scripts testable (source guard, small functions, injected dependencies), bats-core tests, a tiny runnable test harness, ShellCheck and shfmt in CI, and handling JSON with jq instead of grep and sed.
minutes: 15
objectives:
  - Structure a script so its functions can be unit-tested
  - Write bats-core tests and run them in CI
  - Read and build JSON with jq safely, and know when to leave bash
---

## Explain it like I'm 10

Scripts deserve tests too. To test a script you split it into small functions you can call one by one. This lesson also shows jq, the right tool for reading JSON data instead of guessing with grep.

Think of checking a toy robot. You do not only switch it on and hope; you test each arm and leg on its own. A "source guard" is a switch that lets you load the robot's parts without making it walk off the table.

Tiny example: a function add() { echo $(( $1 + $2 )); } can be tested by checking that add 2 3 prints 5. For JSON like {"name":"Ana"}, jq -r .name prints Ana, even if the JSON is spread over many lines.

Words to know:
- **Unit test**: a small check that one piece works.
- **Source guard**: code that only runs main when the script is executed, not sourced.
- **bats-core**: a popular test tool for bash.
- **CI**: an automatic system that runs checks on every change.
- **shfmt**: a tool that formats shell scripts consistently.
- **JSON / jq**: a data format, and the tool for reading it safely.

## Make the script testable first

Three habits make shell code testable:

1. **Everything in functions**, with a source guard at the bottom, so a test can `source` the file without running
   it: `[[ ${BASH_SOURCE[0]} == "$0" ]] && main "$@"`.
2. **Pure functions** where possible: input via arguments or stdin, output on stdout, status as the result.
3. **Inject dependencies** that touch the world (`curl`, `kubectl`, `date`) through a variable or a function you can
   override in the test: `KUBECTL=${KUBECTL:-kubectl}`.

```bash setup
cat > lib.sh <<'EOF'
slugify() { local s=${1,,}; s=${s//[^a-z0-9]/-}; while [[ $s == *--* ]]; do s=${s//--/-}; done; s=${s#-}; printf '%s\n' "${s%-}"; }
NOW=${NOW:-date}                     # injected clock
stamp() { "$NOW" +%Y%m%d; }
main() { echo "release-$(stamp)-$(slugify "$1")"; }
[[ ${BASH_SOURCE[0]} == "$0" ]] && main "$@"
EOF
```

Every cell in this lesson starts with this `lib.sh` (created by a hidden setup step; the first cell prints it):

```bash run
cat lib.sh
echo ---
source lib.sh                         # nothing runs: the guard is false when sourced
echo "sourced: slugify works -> $(slugify '  Hello, World!! v2 ')"
fake_date() { echo 20240501; }        # replace the clock in the test
NOW=fake_date; echo "with fake clock: $(main 'My App')"
```

## A minimal test harness (what bats does for you)

```bash run
source lib.sh
pass=0 fail=0
assert_eq() {   # assert_eq NAME EXPECTED ACTUAL
  if [[ $2 == "$3" ]]; then pass=$((pass + 1)); echo "ok   $1"
  else fail=$((fail + 1)); echo "FAIL $1: expected [$2] got [$3]"; fi
}
assert_eq "lowercases"        "abc"       "$(slugify ABC)"
assert_eq "collapses symbols" "a-b"       "$(slugify 'a  & b')"
assert_eq "trims dashes"      "x"         "$(slugify '--x--')"
assert_eq "keeps digits"      "v1-2-3"    "$(slugify 'v1.2.3')"
echo "$pass passed, $fail failed"
(( fail == 0 ))
```

## bats-core (the real tool)

bats-core is the standard test runner for bash. Each `@test` is a function; `run` captures `$status`, `$output`
and `${lines[@]}` without stopping the test on failure. It is not installed here, so it is shown statically:

```bash
#!/usr/bin/env bats
# test/lib.bats
setup() {
  source "$BATS_TEST_DIRNAME/../lib.sh"
  TMP=$(mktemp -d)
}
teardown() { rm -rf -- "$TMP"; }

@test "slugify collapses punctuation" {
  run slugify 'Hello, World!'
  [ "$status" -eq 0 ]
  [ "$output" = "hello-world" ]
}

@test "main fails without an argument" {
  run bash lib.sh
  [ "$status" -ne 0 ]
}
```

```bash
bats test/                                  # run all .bats files
bats --tap test/ > results.tap              # CI-friendly output
```

A CI job for shell code usually runs: `shellcheck -x scripts/*.sh`, `shfmt -d -i 2 scripts/`, then `bats test/`, in a
container with pinned versions.

## JSON: use jq, not grep and sed

JSON is not line-oriented: keys move, whitespace changes, strings contain escaped quotes. `grep '"id"'` or
`sed 's/.*"name": "\(.*\)".*/\1/'` breaks on the next API change. `jq` parses it properly. (jq is not available in
this sandbox; the commands below are the real syntax, jq 1.7.)

```bash
curl -fsS "$API/users" | jq -r '.[] | select(.active) | .email'          # filter + raw strings
jq -r '.items[] | [.name, .status] | @tsv' pods.json |
  while IFS=$'\t' read -r name status; do echo "$name: $status"; done    # into a bash loop
count=$(jq '.items | length' pods.json)
jq -e '.ready == true' status.json >/dev/null || die "not ready"         # -e: exit status from the result
# BUILD JSON safely: never paste variables into a JSON string by hand
jq -n --arg name "$name" --argjson replicas "$n" '{name: $name, replicas: $replicas}'
jq --arg v "$version" '.version = $v' package.json > package.json.tmp && mv package.json.tmp package.json
```

Why `--arg` matters: `echo "{\"name\": \"$name\"}"` produces broken or injected JSON as soon as `$name` contains a
quote, backslash or newline. `--arg` always produces a correctly escaped JSON string; `--argjson` passes a number or
object.

The same escaping problem in pure bash, shown with a value that contains a quote:

```bash run
name='Ada "the first" Lovelace'
naive="{\"name\": \"$name\"}"
echo "naive:   $naive   <- invalid JSON: the inner quotes end the string"
json_escape() { local s=$1; s=${s//\\/\\\\}; s=${s//\"/\\\"}; s=${s//$'\n'/\\n}; s=${s//$'\t'/\\t}; printf '%s' "$s"; }
echo "escaped: {\"name\": \"$(json_escape "$name")\"}"
```

`json_escape` handles the common characters only (not other control characters or invalid UTF-8): one more reason to
use `jq --arg` or a real language for JSON.

## Exercise

Write `assert_status NAME EXPECTED cmd...` that runs a command, compares its exit status with EXPECTED and prints
`ok NAME` or `FAIL NAME (got N)`. Use it on the three calls below, then print the summary.

```bash exercise id=assertstatus
pass=0 fail=0
assert_status() {
  # TODO
  :
}
assert_status "true succeeds" 0 true
assert_status "grep no match is 1" 1 grep -q zzz /dev/null
assert_status "wrong expectation" 0 false
echo "pass=$pass fail=$fail"
```

```text expect id=assertstatus
ok true succeeds
ok grep no match is 1
FAIL wrong expectation (got 1)
pass=2 fail=1
```

```bash solution id=assertstatus
pass=0 fail=0
assert_status() {
  local name=$1 want=$2 rc; shift 2
  "$@" >/dev/null 2>&1; rc=$?
  if (( rc == want )); then pass=$((pass + 1)); echo "ok $name"
  else fail=$((fail + 1)); echo "FAIL $name (got $rc)"; fi
}
assert_status "true succeeds" 0 true
assert_status "grep no match is 1" 1 grep -q zzz /dev/null
assert_status "wrong expectation" 0 false
echo "pass=$pass fail=$fail"
```

## Interview check

**Q: How do you unit-test a bash script?**
> Put the logic in functions, add a `[[ ${BASH_SOURCE[0]} == "$0" ]] && main "$@"` guard so tests can source the file, inject external dependencies (clock, network, kubectl) so tests can replace them, and write bats-core tests using `run` to check `$status` and `$output`. Run ShellCheck, shfmt and bats in CI.

**Q: What does bats' `run` do?**
> Runs the command in a subshell, captures its exit status in `$status` and its combined output in `$output` and `${lines[@]}`, and does not fail the test by itself, so you can assert on failures.

**Q: Why not parse JSON with grep, sed or awk?**
> JSON is not line-based: key order, whitespace and escaping change freely, and strings can contain the delimiters you split on. Use `jq` (or Python) which parses it, and `jq -r` to get raw strings for the shell.

**Q: How do you build JSON from shell variables safely?**
> `jq -n --arg k "$v" '{key: $k}'`, with `--argjson` for numbers or objects. String-pasting breaks on quotes, backslashes and newlines and allows injection.

**Q: When do you stop testing a bash script and rewrite it?**
> When the tests mostly mock external commands, the logic has nested data or many branches, or it needs real error handling. Move the logic to Python/Go and keep bash as a thin wrapper.
