---
title: A/B testing and shadow traffic
description: Experiments are not canaries. Sticky assignment and sample size, then shadowing with side-effect isolation and response diffing.
minutes: 13
objectives:
  - Distinguish an experiment from a safety rollout
  - Estimate required sample size
  - Compare shadow responses and explain the risks
---

## A/B test

A **canary** asks "is it safe?" and lasts minutes. An **A/B test** asks "is it better?" and lasts days. Users must be stably assigned, so hash a user id with an experiment salt.

A common rule of thumb for 80% power at 5% significance: `n ≈ 16 p(1-p) / d²` per arm, for baseline rate `p` and absolute detectable change `d`. Detecting a change half the size needs four times the users.

```js run
const hash = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const arm = (user, salt) => hash(salt + user) % 100 < 50 ? "A" : "B";
for (const u of ["alice", "bob", "carol"]) console.log(u, arm(u, "exp1"), arm(u, "exp1"));
```

Pitfalls: ending early when it looks significant, changing assignment during the test, novelty effects, and running a test with mismatched arm sizes (a sample ratio mismatch usually means a bug).

## Shadow (dark, mirror) traffic

Copy live requests to the new version and discard its responses. Users are unaffected, so you get real load and real inputs. Istio `mirror` and NGINX `mirror` do this at the proxy.

The danger is **side effects**: a shadow must never charge a card, send an email, or write to shared stores. Stub downstreams or use tenant-scoped sandboxes. It is best suited to reads, and rewrites of a service with identical expected outputs. Normalise timestamps and ids before diffing. It doubles load on any dependency it actually calls.

## Exercise: sample size

```js exercise id=size
function perArm(p, d) {
  return 0; // TODO use the rule of thumb, Math.round
}
console.log(perArm(0.1, 0.01));
console.log(perArm(0.5, 0.05));
```

```text expect id=size
14400
1600
```

```js solution id=size
function perArm(p, d) {
  return Math.round(16 * p * (1 - p) / (d * d));
}
console.log(perArm(0.1, 0.01));
console.log(perArm(0.5, 0.05));
```

## Exercise: shadow diff

```js exercise id=shadow
// Count responses that differ after ignoring the keys in `ignore`.
function diffCount(pairs, ignore) {
  return 0; // TODO
}
const pairs = [
  [{ total: 5, ts: 1 }, { total: 5, ts: 2 }],
  [{ total: 5, ts: 1 }, { total: 6, ts: 1 }],
];
console.log(diffCount(pairs, ["ts"]));
console.log(diffCount(pairs, []));
```

```text expect id=shadow
1
2
```

```js solution id=shadow
function diffCount(pairs, ignore) {
  const norm = o => JSON.stringify(Object.keys(o).filter(k => !ignore.includes(k)).sort().map(k => [k, o[k]]));
  return pairs.filter(([a, b]) => norm(a) !== norm(b)).length;
}
const pairs = [
  [{ total: 5, ts: 1 }, { total: 5, ts: 2 }],
  [{ total: 5, ts: 1 }, { total: 6, ts: 1 }],
];
console.log(diffCount(pairs, ["ts"]));
console.log(diffCount(pairs, []));
```

## Interview check

**Q: A/B test vs canary?**
> Canary measures safety on technical signals, briefly, and promotes automatically. A/B measures user behaviour for days with stable cohorts and statistical design.

**Q: Why hash with a per-experiment salt?**
> It keeps assignment stable within an experiment and independent across experiments, so the same users are not always bucketed together.

**Q: How do you shadow writes safely?**
> Point the shadow at isolated stores, stub external calls, and tag requests. If you cannot isolate side effects, do not shadow that path.

**Q: What does shadow testing miss?**
> Effects on users, such as UX and conversion, and behaviour that depends on state from its own earlier writes.

**Q: Why not peek at a running A/B test?**
> Stopping at the first significant reading inflates false positives. Fix the sample size or use sequential methods.
