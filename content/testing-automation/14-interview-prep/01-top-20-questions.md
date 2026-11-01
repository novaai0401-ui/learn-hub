---
title: Top 20 testing interview questions
description: The questions most often asked, with answers that survive follow-ups.
minutes: 25
objectives:
  - Answer the 20 core questions concisely
  - Anticipate the next follow-up
---

**1. Explain the test pyramid. Do you follow it?**
> Many cheap tests, few expensive ones, because cost rises with scope. For UI I lean to the trophy, with integration tests as the largest band, since component tests with real children and a mocked network find most bugs. *Follow-up: how do you decide?* The lowest level that can see the bug.

**2. Unit, integration or E2E: define them.**
> Unit is one unit in isolation, integration is several real parts, E2E is the whole system through its interface. The boundaries matter less than cost and confidence.

**3. Mock, stub, spy, fake?**
> A stub returns data, a spy records, a mock verifies interactions, a fake is a working lightweight implementation. *Follow-up: when not to mock?* Your own collaborators with semantics, where a fake is sturdier.

**4. What makes React Testing Library different?**
> It tests through the DOM as a user does, not internals, so refactors don't break tests. Queries by role also expose accessibility problems.

**5. `getBy`, `queryBy`, `findBy`?**
> `getBy` throws if absent, `queryBy` returns null for asserting absence, and `findBy` retries and is async.

**6. What is the act warning?**
> State changed outside a tracked update, typically after the test finished. Await the visible result.

**7. fireEvent or user-event?**
> user-event, because it simulates the full sequence and respects disabled states and focus.

**8. Why MSW?**
> It mocks at the network, so real client code runs, and handlers are reusable in tests, dev and Storybook. In MSW 3, watch for `msw/http` imports and `onUnhandledFrame`.

**9. Vitest or Jest?**
> Vitest for Vite or ESM and new work; Jest where its ecosystem (React Native) or a healthy suite justifies staying.

**10. Playwright or Cypress?**
> Playwright runs out of process, with cross-browser including WebKit, multi-tab and free parallelism. Cypress runs in the browser, with excellent DX. Choose Playwright for new work.

**11. How does auto-waiting work?**
> Before actions, Playwright checks visible, stable, enabled and receiving events. Web-first assertions retry to a timeout.

**12. How do you handle auth in E2E?**
> A setup project saves `storageState`. Per-worker accounts if tests mutate. Keep one test for the login UI.

**13. How do you make E2E tests parallel-safe?**
> Isolated contexts, unique data, per-worker accounts or databases, no ordering.

**14. What causes flaky tests and how do you fix them?**
> Timing, shared state, environment, data, and product races. Diagnose with traces and repeat runs, fix the cause, and quarantine with an owner meanwhile.

**15. How do you test Next.js Server Components?**
> Sync ones with RTL, async ones with Playwright, as the docs advise. Extract logic to pure functions.

**16. What is contract testing?**
> Consumers publish expectations, providers verify them in their own CI, and `can-i-deploy` gates release.

**17. How do you test accessibility?**
> axe in Playwright and role queries in unit tests, plus manual keyboard and screen-reader checks, since automation finds only part of it.

**18. How do you do visual regression without noise?**
> Fixed container baselines, masks, frozen time, animations off, component-level focus.

**19. How do you performance test?**
> k6 with open-model scenarios and SLO thresholds, Lighthouse CI for front-end budgets, RUM for reality.

**20. Design a CI pipeline for tests.**
> Fast checks first, sharded E2E with merged blob reports, retries with flake tracking, nightly full matrix, one required gate.

## Self-check

```ts run
const topics = ["pyramid", "doubles", "rtl", "msw", "playwright", "flakes", "next", "pact", "a11y", "ci"];
console.log(`${topics.length} areas to rehearse aloud`);
```

## Exercise: score a mock

Each answer scores 0 to 2. Print the total, then the topics scoring 0.

```ts exercise id=score
const answers: Record<string, number> = { flakes: 2, pact: 0, msw: 1, ci: 0 };
// TODO
```

```text expect id=score
3
pact,ci
```

```ts solution id=score
const answers: Record<string, number> = { flakes: 2, pact: 0, msw: 1, ci: 0 };
console.log(Object.values(answers).reduce((a, b) => a + b, 0));
console.log(Object.keys(answers).filter((k) => answers[k] === 0).join(","));
```

## Interview check

**Q: What is the most common weak answer on flakiness?**
> "Add retries." The strong answer starts from diagnosis, classes of cause, and a measured process.

**Q: What should a senior add to any tool answer?**
> Trade-offs, cost and when not to use it.

**Q: How long should an answer be?**
> About a minute, then invite the follow-up.

**Q: What do you do if you don't know a tool?**
> Say so, then reason from principles and a similar tool.

**Q: How do you show leadership in a testing answer?**
> Mention metrics, ownership, and how you drove adoption.
