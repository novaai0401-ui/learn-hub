---
title: Trunk-based development, GitFlow and PR checks
description: Branching models, why trunk-based development pairs with CI, required status checks, and merge queues that test what will actually land.
minutes: 14
objectives:
  - Compare trunk-based development with GitFlow and release branches
  - Define a sensible set of required PR checks
  - Explain why merge queues exist and simulate one
---

## Explain it like I'm 10

A branching model is how a team organises its Git branches. Gitflow uses many long-lived branches; trunk-based development has everyone merge small changes into one main branch very often, which suits CI best.

Think of a class writing a shared story. In one style, groups go off for weeks and then try to glue their chapters in: lots of clashes. In the other, everyone adds a paragraph or two every day to the same book, so problems show up while they are small.

Tiny example: two PRs both pass their checks alone. PR A renames a function; PR B adds a new call to the old name. Merged together, main breaks: a semantic conflict. A merge queue tests "main plus A plus B" together before landing, catching it.

Words to know:
- **Branching model**: rules for which branches exist and how they merge.
- **Gitflow**: develop, feature, release and hotfix branches.
- **Trunk-based development**: short branches merged into main daily or faster.
- **Required status check**: a test that must pass before merging.
- **Semantic conflict**: changes that merge cleanly as text but break together.
- **Merge queue**: tests pull requests in combination before merging them.

## Branching models

| Model | Shape | Fits | Problems |
|---|---|---|---|
| **GitFlow** | `main`, `develop`, `feature/*`, `release/*`, `hotfix/*` | Versioned products with scheduled releases and several supported versions | Long-lived branches, painful merges, delayed integration; its author (Vincent Driessen) added a 2020 note recommending simpler flows for continuously delivered web apps |
| **GitHub flow** | `main` + short feature branches + PR | Web apps deployed from main | Needs good tests on main |
| **Trunk-based development** | Everyone merges to trunk at least daily; branches live hours to a day or two; incomplete work hidden behind flags | Continuous delivery | Requires feature flags, fast CI and discipline |
| **Release branches (with TBD)** | Cut `release/1.4` from trunk, cherry-pick fixes **from trunk** | Mobile apps, on-prem products | Fixes must land in trunk first or they regress |

The senior point: **branching strategy is an integration-frequency decision**. Trunk-based development is what makes "continuous integration" literally true. GitFlow is not wrong for a desktop product supporting three versions, but for a web front end deployed many times a day it adds merges and no value.

## PR checks

A typical required set for a Next.js repo:

```yaml
# Conceptual branch protection for main
required_status_checks:
  - lint            # eslint + prettier --check
  - typecheck       # tsc --noEmit
  - unit            # jest/vitest, coverage gate on changed lines
  - build           # next build (catches SSR/import errors)
  - e2e-smoke       # Playwright against a preview deployment
  - sca             # dependency vulnerability scan
require_review_from_codeowners: true
require_branch_up_to_date: false   # use a merge queue instead
```

Keep the PR path under ~10 minutes. Long suites (full e2e, performance, visual regression of every page) can run post-merge or nightly, as long as a failure there blocks promotion.

## The semantic conflict and merge queues

Two PRs can each be green against the `main` they branched from, yet break when combined: PR A renames a function, PR B adds a new call to the old name. Git sees no textual conflict. Options:

1. Require branches to be up to date before merging - correct but serialises merges and forces endless rebases.
2. **Merge queue** (GitHub merge queue, GitLab merge trains, Bors/Mergify): each queued PR is tested on top of `main` **plus every PR ahead of it** in the queue; only green combinations land.

```js run
// Each PR has the set of symbols it removes and the set it uses.
const main = new Set(["formatPrice", "fetchCart"]);
const prs = [
  { id: "A", removes: ["formatPrice"], adds: ["formatMoney"], uses: ["formatMoney"] },
  { id: "B", removes: [], adds: [], uses: ["formatPrice"] },
  { id: "C", removes: [], adds: ["applyCoupon"], uses: ["fetchCart"] },
];
const apply = (base, pr) => { const s = new Set(base); pr.removes.forEach(x => s.delete(x)); pr.adds.forEach(x => s.add(x)); return s; };
const green = (base, pr) => pr.uses.every(u => apply(base, pr).has(u));

console.log("Tested in isolation against main:");
prs.forEach(pr => console.log(`  ${pr.id}: ${green(main, pr) ? "green" : "red"}`));

console.log("Merge queue:");
let tip = main;
for (const pr of prs) {
  if (green(tip, pr)) { tip = apply(tip, pr); console.log(`  ${pr.id}: merged`); }
  else console.log(`  ${pr.id}: ejected (fails on top of queue)`);
}
```

Simplification: a real queue tests several candidates speculatively in parallel (A, A+B, A+B+C) and ejects the first failing one, then re-tests the remainder.

## Exercise: can this PR merge?

`canMerge(pr, rules)` returns `"mergeable"` or `"blocked: <reasons>"` with reasons joined by `", "` in this order: missing checks (each as `check <name> not passed`, in rules order), `needs <n> more approval(s)`, `codeowner approval missing`.

```js exercise id=branch-protection
function canMerge(pr, rules) {
  // TODO
  return "mergeable";
}
const rules = { requiredChecks: ["lint", "unit", "build"], approvals: 2, codeowners: true };
console.log(canMerge({ checks: { lint: "success", unit: "success", build: "success" }, approvals: ["ana", "raj"], codeownerApproved: true }, rules));
console.log(canMerge({ checks: { lint: "success", unit: "failure" }, approvals: ["ana"], codeownerApproved: false }, rules));
console.log(canMerge({ checks: { lint: "success", unit: "success", build: "success" }, approvals: ["ana"], codeownerApproved: true }, rules));
```

```text expect id=branch-protection
mergeable
blocked: check unit not passed, check build not passed, needs 1 more approval(s), codeowner approval missing
blocked: needs 1 more approval(s)
```

```js solution id=branch-protection
function canMerge(pr, rules) {
  const reasons = [];
  for (const c of rules.requiredChecks) if (pr.checks[c] !== "success") reasons.push(`check ${c} not passed`);
  const missing = rules.approvals - pr.approvals.length;
  if (missing > 0) reasons.push(`needs ${missing} more approval(s)`);
  if (rules.codeowners && !pr.codeownerApproved) reasons.push("codeowner approval missing");
  return reasons.length ? `blocked: ${reasons.join(", ")}` : "mergeable";
}
const rules = { requiredChecks: ["lint", "unit", "build"], approvals: 2, codeowners: true };
console.log(canMerge({ checks: { lint: "success", unit: "success", build: "success" }, approvals: ["ana", "raj"], codeownerApproved: true }, rules));
console.log(canMerge({ checks: { lint: "success", unit: "failure" }, approvals: ["ana"], codeownerApproved: false }, rules));
console.log(canMerge({ checks: { lint: "success", unit: "success", build: "success" }, approvals: ["ana"], codeownerApproved: true }, rules));
```

## Interview check

**Q: Trunk-based development or GitFlow for a Next.js app deployed daily?**
> Trunk-based. GitFlow's develop and release branches delay integration and add merge work without benefit when you deploy continuously. Hide unfinished features behind flags instead of branches.

**Q: How do you ship a hotfix with trunk-based development?**
> Fix on trunk first, then deploy trunk (or cherry-pick the fix onto the release branch if production runs a release branch). Fixing only the release branch causes the bug to reappear in the next release.

**Q: Two green PRs broke main after both merged. What happened and how do you prevent it?**
> A semantic conflict: each was tested against an older main. Use a merge queue or merge train that tests each PR on top of the current main plus the PRs ahead of it.

**Q: What belongs on the PR path vs post-merge?**
> Fast, high-signal checks on the PR (lint, types, unit, build, smoke e2e, security scans). Slow or broad suites post-merge or nightly, but their failures must block promotion to production.

**Q: Why not just require branches to be up to date?**
> It is correct but serialises merging: every merge invalidates everyone else's check runs, creating a rebase treadmill on busy repos. A merge queue gives the same guarantee with batching.
