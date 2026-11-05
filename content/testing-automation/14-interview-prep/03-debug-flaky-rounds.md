---
title: Debug this flaky test
description: Five rounds with broken code. Find the cause, fix it, then explain.
minutes: 20
objectives:
  - Diagnose flakes from their signature
  - Fix the cause rather than add a wait
---

## Explain it like I'm 10

This lesson gives you five broken flaky tests to fix, like a debugging interview. In each, you find the cause, fix it, and explain why it happened. Causes include reading data too early, shared accounts, missed responses, dates and race conditions.

It is like a detective game with five mysteries. In each one, something sometimes goes wrong, and you look for clues to find the real cause instead of just trying again.

Tiny example: a test reads the screen right after clicking Save, before the update arrives, so it sometimes sees the old value. The fix is waiting for the new value. Another test fails only on days like 31 January, because adding one month rolls over into March instead of stopping at the end of February.

Words to know:
- Flaky test: a test with random results.
- Debugging: finding and fixing the cause of a problem.
- Shared account: one login used by several tests at once.
- Race condition: a bug that depends on which thing happens first.
- Stale response: an old reply arriving after a newer one.
- Root cause: the real underlying reason.

Say the cause aloud before reading the note. Each round is modelled deterministically, so the "flake" reproduces every time.

## Round 1: read before the update

Passes locally, fails in CI. `expect(await loc.textContent()).toBe("Saved")`. A one-shot read races with the save. **Fix:** `await expect(loc).toHaveText("Saved")`.

## Round 2: the shared account

Two tests share one user. Each deletes all carts in its `beforeEach`. With `fullyParallel` they delete each other's. The failure moves around between runs, and passes with `--workers=1`. That signature means shared state.

```ts run
function simulate(accounts: "shared" | "unique") {
  const carts: Record<string, string[]> = {};
  const key = (w: number) => (accounts === "shared" ? "user" : `user${w}`);
  carts[key(1)] = ["a"];         // worker 1 adds
  carts[key(2)] = [];            // worker 2's setup clears
  return (carts[key(1)] ?? []).length === 1 ? "PASS" : "FAIL";
}
console.log(simulate("shared"), simulate("unique"));
```

## Exercise: round 3, the response you missed

`waitForResponse` is armed after the click, so a fast response is missed and the wait times out. Reorder so the wait is armed first.

```ts exercise id=armed
const seen: string[] = [];
const waiters: ((u: string) => void)[] = [];
const emit = (u: string) => { seen.push(u); waiters.forEach((w) => w(u)); };
const waitForResponse = (u: string) => {
  let hit = false;
  waiters.push((x) => { if (x === u) hit = true; });
  return () => hit;
};
const click = () => emit("/api/save");

click(); // BUG
const done = waitForResponse("/api/save");
console.log(done() ? "PASS" : "FAIL");
```

```text expect id=armed
PASS
```

```ts solution id=armed
const seen: string[] = [];
const waiters: ((u: string) => void)[] = [];
const emit = (u: string) => { seen.push(u); waiters.forEach((w) => w(u)); };
const waitForResponse = (u: string) => {
  let hit = false;
  waiters.push((x) => { if (x === u) hit = true; });
  return () => hit;
};
const click = () => emit("/api/save");

const done = waitForResponse("/api/save");
click();
console.log(done() ? "PASS" : "FAIL");
```

## Exercise: round 4, the month-end failure

A test that adds one month to "today" passes for most of the year, and fails on days like 31 January, because `Date` rolls over into March. Pin the date (done below), then fix `addMonth` so that it clamps to the last day of the target month.

```ts exercise id=monthend
function addMonth(d: Date) {
  const r = new Date(d);
  r.setUTCMonth(r.getUTCMonth() + 1); // BUG: Jan 31 becomes Mar 3
  return r.toISOString().slice(0, 10);
}
console.log(addMonth(new Date("2026-01-31T00:00:00Z")));
console.log(addMonth(new Date("2026-03-15T00:00:00Z")));
```

```text expect id=monthend
2026-02-28
2026-04-15
```

```ts solution id=monthend
function addMonth(d: Date) {
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d.getUTCDate(), last))).toISOString().slice(0, 10);
}
console.log(addMonth(new Date("2026-01-31T00:00:00Z")));
console.log(addMonth(new Date("2026-03-15T00:00:00Z")));
```

## Exercise: round 5, the stale response race

Search for `a`, then `ab`. The `a` response is slower, and overwrites the newer result. This is a *product* bug that a test exposed. Ignore stale responses with a request id.

```ts exercise id=race
let shown = "";
const pending: (() => void)[] = [];
let latest = 0;
function search(q: string) {
  const id = ++latest;
  pending.push(() => { shown = q; }); // BUG: ignores id
}
search("a");
search("ab");
pending[1](); // "ab" arrives first
pending[0](); // "a" arrives late
console.log(shown === "ab" ? "PASS" : `FAIL shown=${shown}`);
```

```text expect id=race
PASS
```

```ts solution id=race
let shown = "";
const pending: (() => void)[] = [];
let latest = 0;
function search(q: string) {
  const id = ++latest;
  pending.push(() => { if (id === latest) shown = q; });
}
search("a");
search("ab");
pending[1](); // "ab" arrives first
pending[0](); // "a" arrives late
console.log(shown === "ab" ? "PASS" : `FAIL shown=${shown}`);
```

## Interview check

**Q: Passes with `--workers=1`, fails in parallel. What's your first thought?**
> Shared state: account, database rows, files or ports.

**Q: Fails only at certain dates or hours?**
> Time dependence or time zones. Freeze the clock and set `TZ`.

**Q: Fails only after another test?**
> Leaked state, so bisect by running pairs, and check for missing resets.

**Q: `sleep(2000)` fixed it. Why is that wrong?**
> It hides the race and adds time, and will fail again under load. Wait for the actual condition.

**Q: How do you reproduce a 1% flake?**
> `--repeat-each=300` (about a 95% chance to see it), under CPU throttling, recording traces on failure.
