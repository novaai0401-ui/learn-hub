---
title: Build a flake detector
description: Rerun analysis, history scoring, and pinpointing the suspects.
minutes: 12
objectives:
  - Detect flakiness with reruns
  - Score flakiness from CI history
---

## Explain it like I'm 10

A flake detector finds flaky tests automatically. It reruns tests on the same code and looks at history: if a test both passes and fails on the same commit, it is flaky. It then scores tests by how often that happens.

It is like a teacher noticing a pupil's answer changes every time they are asked the same question. One wrong answer might be a mistake; flipping back and forth means something else is wrong, like a broken calculator.

Tiny example: test X runs 10 times on commit 5. It passes 8 times and fails 2. Mixed results on the same commit mean flaky, with a flake rate of 2 in 10. Test Y fails all 10 times; that is a real failure, not a flake.

Words to know:
- Flake detector: a tool that spots flaky tests.
- Rerun: running a test again on the same code.
- Commit: one saved version of the code.
- History: the record of past runs.
- Flake rate: how often a test flips on unchanged code.
- Seeded fault: a deliberate bug added to test the detector.

## Same commit, mixed result

The definition gives the algorithm: a test that both passed and failed at one commit is flaky. CI history gives this for free, with no reruns needed.

```typescript run
type R = { test: string; sha: string; ok: boolean };
const history: R[] = [
  { test: "login", sha: "a", ok: true }, { test: "login", sha: "a", ok: false },
  { test: "login", sha: "b", ok: true }, { test: "cart", sha: "a", ok: true },
  { test: "cart", sha: "b", ok: false }, { test: "cart", sha: "b", ok: false },
  { test: "pay", sha: "a", ok: true }, { test: "pay", sha: "b", ok: true },
];
const byKey = new Map<string, Set<boolean>>();
for (const r of history) {
  const k = `${r.test}@${r.sha}`;
  byKey.set(k, (byKey.get(k) ?? new Set()).add(r.ok));
}
const flaky = new Set([...byKey].filter(([, s]) => s.size === 2).map(([k]) => k.split("@")[0]));
console.log("flaky:", [...flaky]);
const tests = [...new Set(history.map((r) => r.test))];
console.log("not flaky:", tests.filter((t) => !flaky.has(t)));
```

`cart` failed consistently at commit `b`, so it is a true failure, not flakiness. The distinction is the whole point.

## Rerun simulation with a seeded fault

```typescript run
function rng(s: number) { return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32; }
const r = rng(7);
const flakyTest = () => r() > 0.1;  // fails about 10% of the time
function rerun(test: () => boolean, n: number) {
  let fails = 0;
  for (let i = 0; i < n; i++) if (!test()) fails++;
  return fails;
}
for (const n of [5, 20, 100]) console.log(`${n} runs: ${rerun(flakyTest, n)} failures`);
// Odds of missing a p-flaky test in n clean runs: (1-p)^n
console.log("runs for 95% detection at p=0.01:", Math.ceil(Math.log(0.05) / Math.log(0.99)));
```

A 1% flake needs about 300 reruns to detect with 95% confidence, which is why mining history beats brute force. Other signals: test touches code unrelated to the diff; failure not correlated with changes; infrastructure tags. Commercial and open tools include Develocity, Buildkite Test Engine, Trunk and Datadog.

## Exercise: flake rate

Print the ratio of commits with mixed results to commits seen for each test.

```typescript exercise id=rate
const runs = [["t", "a", 1], ["t", "a", 0], ["t", "b", 1], ["t", "c", 1], ["t", "d", 1], ["t", "d", 0]] as [string, string, number][];
console.log("TODO");
```

```text expect id=rate
t 0.50
```

```typescript solution id=rate
const runs = [["t", "a", 1], ["t", "a", 0], ["t", "b", 1], ["t", "c", 1], ["t", "d", 1], ["t", "d", 0]] as [string, string, number][];
const byCommit = new Map<string, Set<number>>();
for (const [, sha, ok] of runs) byCommit.set(sha, (byCommit.get(sha) ?? new Set()).add(ok));
const mixed = [...byCommit.values()].filter((s) => s.size === 2).length;
console.log(`t ${(mixed / byCommit.size).toFixed(2)}`);
```

## Interview check

**Q: How do you detect flakes automatically?**
> Look for tests with both outcomes at the same commit, plus scheduled reruns.

**Q: How do you tell a flake from a real regression?**
> Real regressions fail consistently from a commit onward; flakes are mixed on one commit.

**Q: How many reruns find a 1% flake?**
> About 300 for 95% confidence, from (1-p)^n.

**Q: Which metric do you track?**
> Per-test flake rate, and the share of pipeline runs blocked by a flake.

**Q: Why seed the simulation?**
> Determinism: a tool that tests flakiness must itself reproduce.
