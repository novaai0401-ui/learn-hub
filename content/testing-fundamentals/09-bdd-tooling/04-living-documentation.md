---
title: Living documentation
description: Scenarios as trusted docs, reports, traceability and keeping them readable.
minutes: 8
objectives:
  - Explain living documentation
  - Organise features by capability
---

## What makes docs "living"

Static specs drift. A scenario fails when the system disagrees, so it stays true as long as it runs. Cyrille Martraire's book *Living Documentation* widens this: derive docs from the code and tests. Publish through Cucumber Reports, Serenity BDD (Java, TS), Pickles or Allure, ideally to a place business people visit.

Rules that make it work:

- Organise features by **business capability**, not by sprint or by screen.
- Delete or merge scenarios from old stories; they are a specification, not a history log.
- Keep them in version control, near the code.
- Show pending scenarios explicitly: a report doubles as progress tracking.

It fails if nobody reads it. Ask a product owner to find a rule in it, as a test of your docs.

```typescript run
const results = [
  { feature: "Payments", scenario: "Card accepted", status: "passed" },
  { feature: "Payments", scenario: "Card expired", status: "failed" },
  { feature: "Refunds", scenario: "Within 30 days", status: "pending" },
];
for (const f of [...new Set(results.map((r) => r.feature))]) {
  console.log(`# ${f}`);
  for (const r of results.filter((x) => x.feature === f)) console.log(`- [${r.status}] ${r.scenario}`);
}
```

## Exercise: capability summary

Print percent passed per feature, rounded, sorted by feature.

```typescript exercise id=doc
const rs = [{ f: "Pay", ok: true }, { f: "Pay", ok: false }, { f: "Auth", ok: true }];
console.log("TODO");
```

```text expect id=doc
Auth 100%
Pay 50%
```

```typescript solution id=doc
const rs = [{ f: "Pay", ok: true }, { f: "Pay", ok: false }, { f: "Auth", ok: true }];
for (const f of [...new Set(rs.map((r) => r.f))].sort()) {
  const all = rs.filter((r) => r.f === f);
  console.log(`${f} ${Math.round((all.filter((r) => r.ok).length / all.length) * 100)}%`);
}
```

## Interview check

**Q: What is living documentation?**
> Documentation verified on every build, so that it cannot silently drift.

**Q: How should features be organised?**
> By business capability, not by sprint or UI screen.

**Q: How can you tell it is working?**
> Non-developers use it to answer questions.

**Q: What makes it decay?**
> Scenario bloat, imperative steps, and no owner.

**Q: Which tools publish it?**
> Cucumber HTML reports, Serenity BDD, Allure.
