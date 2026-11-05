---
title: Deploy and CI helper scripts
description: Retry with exponential backoff and jitter, timeouts, waiting for health checks, atomic symlink releases with rollback, required environment variables, CI-friendly logging and annotations, and the shape of a real deploy script.
minutes: 16
objectives:
  - Write retry, wait-for and timeout helpers
  - Deploy with atomic symlink switches and roll back
  - Make scripts behave well in CI (exit codes, logs, secrets)
---

## Explain it like I'm 10

Deploy and CI scripts are the small helpers that ship code and run checks. They need to retry when the network blips, wait for services to be healthy, switch versions safely, and print logs that CI tools understand.

Think of knocking on a friend's door. If nobody answers, you wait a little, then knock again, waiting a bit longer each time, and give up after a while. That is retry with backoff. Swapping the sign on a shop door from "Old shop" to "New shop" in one move is like the symlink switch.

Tiny example: try a health check; if it fails, wait 1 second, then 2, then 4, plus a small random extra so many servers do not all knock together. Point a "current" shortcut at release 42; to roll back, point it at release 41.

Words to know:
- **Retry**: trying a failed step again.
- **Exponential backoff**: waiting longer after each failure.
- **Jitter**: a little random wait added to spread out retries.
- **Health check**: asking a service "are you ready?".
- **Symlink**: a shortcut file that points to another path.
- **Rollback**: going back to the previous version.
- **CI annotation**: special log lines that a CI system shows as warnings or errors.

## Retry with exponential backoff

```bash run
retry() {   # retry MAX_ATTEMPTS BASE_DELAY cmd...
  local max=$1 delay=$2 attempt=1; shift 2
  until "$@"; do
    local rc=$?
    if (( attempt >= max )); then echo "giving up after $attempt attempts (rc=$rc)" >&2; return "$rc"; fi
    echo "attempt $attempt failed (rc=$rc), retrying in ${delay}s" >&2
    sleep "$delay"
    attempt=$((attempt + 1)); delay=$((delay * 2))
  done
}
# a command that fails twice, then succeeds (state in a file because each call is fresh)
flaky() { local n; n=$(( $(cat count 2>/dev/null || echo 0) + 1 )); echo "$n" > count; (( n >= 3 )); }
retry 5 0 flaky 2>&1 && echo "succeeded on attempt $(cat count)"
rm -f count
retry 2 0 false 2>&1; echo "rc=$?"
```

Production touches:
- **Jitter** so a fleet doesn't retry in lockstep: `sleep $(( delay + RANDOM % delay ))`.
- A **cap** on the delay and on the total time.
- Only retry **retryable** errors (timeouts, 5xx, 429), not 4xx or validation failures.
- `curl --retry 5 --retry-all-errors --fail` already does this for HTTP.

## Waiting for something with a deadline

```bash run
wait_for() {   # wait_for TIMEOUT_SECONDS cmd...
  local deadline=$((SECONDS + $1)); shift
  until "$@"; do
    (( SECONDS >= deadline )) && { echo "timed out waiting for: $*" >&2; return 1; }
    sleep 0.2
  done
}
( sleep 0.5; touch ready.flag ) &
wait_for 5 test -f ready.flag && echo "service is ready"
wait_for 1 test -f never.flag 2>&1; echo "rc=$?"
```

Real usage: `wait_for 60 curl -fsS -o /dev/null http://localhost:8080/health`. `SECONDS` is bash's built-in
seconds-since-start counter. `timeout 30 cmd` (coreutils) kills a single command that hangs (exit 124).

## Atomic releases with a symlink

The Capistrano layout: each release in its own directory, `current` is a symlink, switching is one `rename()`.

```bash
releases=/srv/app/releases; new="$releases/$(date -u +%Y%m%d%H%M%S)-$GIT_SHA"
mkdir -p "$new" && tar -xzf build.tgz -C "$new"
ln -sfn "$new" /srv/app/current.tmp && mv -T /srv/app/current.tmp /srv/app/current   # atomic swap (GNU mv -T)
systemctl reload app
curl -fsS --retry 10 --retry-delay 2 http://localhost:8080/health || rollback
```

Symlinks are not reliable in Git Bash, so here is the same logic with a pointer file (an atomic `mv` of a file is the
same `rename()`):

```bash run
deploy() { mkdir -p "releases/$1"; echo "$1" > "releases/$1/VERSION"; echo "$1" > current.tmp; mv current.tmp current; }
active() { cat "releases/$(cat current)/VERSION"; }
rollback() { local prev; prev=$(ls releases | LC_ALL=C sort | grep -B1 -x "$(cat current)" | head -1); echo "$prev" > current.tmp; mv current.tmp current; }
deploy v1; deploy v2; deploy v3
echo "active: $(active)"
rollback; echo "after rollback: $(active)"
ls releases | tr '\n' ' '; echo "(old releases kept for instant rollback)"
```

## CI-friendly scripts

```bash
: "${DEPLOY_ENV:?must be set}" "${IMAGE_TAG:?must be set}"     # fail fast on missing inputs
[[ -t 1 ]] || export NO_COLOR=1                                  # no ANSI colours in log files
log() { printf '%s [%s] %s\n' "$(date -u +%H:%M:%S)" "${FUNCNAME[1]:-main}" "$*" >&2; }
echo "::group::Build"; make build; echo "::endgroup::"           # GitHub Actions log groups
echo "::error file=app.py,line=10::lint failed"                  # annotations
echo "image=$IMAGE_TAG" >> "$GITHUB_OUTPUT"                      # step outputs
printf '%s' "$TOKEN" | docker login -u ci --password-stdin reg   # secrets via stdin, not argv
```

Exit non-zero on failure (CI only looks at the status), keep logs on stderr, make steps idempotent so re-runs work,
and never `set -x` around secrets.

## Exercise

Write `retry_capped` that retries up to MAX times, doubling the delay from BASE but never above CAP, and prints the
delay sequence it *would* sleep (use `echo` instead of `sleep` so the check is instant) and finally `ok` or `failed`.
The command is `fails_until N` which succeeds on the Nth call.

```bash exercise id=backoff
fails_until() { calls=$((calls + 1)); (( calls >= $1 )); }
retry_capped() {   # retry_capped MAX BASE CAP cmd...
  # TODO
  :
}
calls=0; retry_capped 6 1 5 fails_until 5
calls=0; retry_capped 3 2 10 fails_until 9
```

```text expect id=backoff
sleep 1
sleep 2
sleep 4
sleep 5
ok
sleep 2
sleep 4
failed
```

```bash solution id=backoff
fails_until() { calls=$((calls + 1)); (( calls >= $1 )); }
retry_capped() {
  local max=$1 delay=$2 cap=$3 attempt=1; shift 3
  until "$@"; do
    (( attempt >= max )) && { echo failed; return 1; }
    echo "sleep $delay"
    delay=$((delay * 2)); (( delay > cap )) && delay=$cap
    attempt=$((attempt + 1))
  done
  echo ok
}
calls=0; retry_capped 6 1 5 fails_until 5
calls=0; retry_capped 3 2 10 fails_until 9
```

Trace: the first call fails 4 times (delays 1, 2, 4, then 8 capped to 5) and succeeds on the 5th. The second fails
on attempts 1 and 2 (delays 2, 4) and gives up at attempt 3.

## Interview check

**Q: Write a retry function. What makes it production-grade?**
> A loop with max attempts and exponential backoff; plus jitter, a delay cap and overall deadline, retrying only transient errors, logging each attempt to stderr, and returning the last exit code.

**Q: How do you do zero-downtime file-based deploys?**
> Unpack each release into its own directory, switch a `current` symlink atomically (`ln -sfn` to a temp link, then `mv -T`), reload the service, health-check, and switch back on failure. Keep N old releases.

**Q: How do you wait for a service to be ready in a script?**
> Poll a health endpoint with a deadline: `until curl -fsS url; do (( SECONDS > deadline )) && fail; sleep 1; done`, or `timeout 60 bash -c 'until ...; do sleep 1; done'`.

**Q: How do you pass secrets in CI scripts?**
> Through environment variables or files provided by the CI secret store, fed to tools via stdin or files (`--password-stdin`), never as command-line arguments (visible in `ps` and logs), and with tracing off.

**Q: Why should deploy scripts be idempotent?**
> CI retries, manual re-runs and partial failures mean steps run more than once. Converging state (`apply`, `mkdir -p`, check-then-act) makes re-runs safe and recovery simple.
