---
title: Top 20 testing interview questions
description: The questions most often asked, with answers that survive follow-ups.
minutes: 25
objectives:
  - Answer the 20 core questions concisely
  - Anticipate the next follow-up
---

## Explain it like I'm 10

This lesson is interview practice. It gathers the twenty testing and automation questions asked most often, with answers built to survive follow-up questions, and a way to score yourself.

It is like revising with the questions that come up in every exam. You practise a clear answer, then the harder question that comes after, until you are calm about both.

Tiny example: "How do you deal with flaky tests?" A strong answer: measure flake rate, quarantine with an owner and deadline, find the root cause like timing or shared data, and do not hide flakes with silent retries. Likely follow-up: "What if the team relies on retries?" Then you score each answer 0, 1 or 2, and rehearse the ones that scored 0.

Words to know:
- Follow-up: the harder question after your first answer.
- Flaky test: a test that passes and fails at random.
- Test pyramid: many small tests, fewer big ones.
- Contract test: checking services agree on their messages.
- Mock: a fake stand-in that checks calls.
- Self-check: grading your own practice answers.

**1. Explain the test pyramid. Do you follow it?**
> Many cheap tests, few expensive ones, because cost rises with scope. For UI I lean to the trophy, with integration tests as the largest band, since component tests with real children and a mocked network find most bugs. *Follow-up: how do you decide?* The lowest level that can see the bug.

**2. Unit, integration or E2E: define them.**
> Unit is one unit in isolation, integration is several real parts, E2E is the whole system through its interface. The boundaries matter less than cost and confidence. *Follow-up: is RTL with MSW unit or integration?* Integration: several real components with only the network faked. Say what is real and what is faked rather than arguing over the label.

**3. Mock, stub, spy, fake?**
> A stub returns data, a spy records, a mock verifies interactions, a fake is a working lightweight implementation. *Follow-up: when not to mock?* Your own collaborators with semantics, where a fake is sturdier. *Follow-up: how does a fake stay honest?* Run one shared contract test against both the fake and the real implementation.

**4. What makes React Testing Library different?**
> It tests through the DOM as a user does, not internals, so refactors don't break tests. Queries by role also expose accessibility problems. *Follow-up: when does it fall short?* jsdom has no layout, so overlays, scrolling and real focus need a browser.

**5. `getBy`, `queryBy`, `findBy`?**
> `getBy` throws if absent, `queryBy` returns null for asserting absence, and `findBy` retries and is async. *Follow-up: what if two elements match?* All three fail, and `queryBy` throws rather than returning null. Use the `AllBy` forms or `within`.

**6. What is the act warning?**
> State changed outside a tracked update, typically after the test finished. Await the visible result. *Follow-up: why not wrap it in `act`?* That silences the symptom. The test ended before the behaviour finished, so await what the user sees. *And why does `waitFor` not warn?* RTL turns `IS_REACT_ACT_ENVIRONMENT` off while it polls.

**7. fireEvent or user-event?**
> user-event, because it simulates the full sequence and respects disabled states and focus. *Follow-up: when is fireEvent right?* Events with no user equivalent in jsdom, such as `scroll`. *Fake timers?* Pass `advanceTimers` to `setup`, or it hangs.

**8. Why MSW?**
> It mocks at the network, so real client code runs, and handlers are reusable in tests, dev and Storybook. In MSW 3, watch for `msw/http` imports and `onUnhandledFrame`. *Follow-up: what does it not prove?* That the real API behaves that way, so pair it with generated types or Pact.

**9. Vitest or Jest?**
> Vitest for Vite or ESM and new work; Jest where its ecosystem (React Native) or a healthy suite justifies staying. *Follow-up: would you migrate?* Only on a measured pilot. `vi.mock` factories, fake timers and `clearMocks` defaults all differ.

**10. Playwright or Cypress?**
> Playwright runs out of process, with cross-browser including WebKit, multi-tab and free parallelism. Cypress runs in the browser, with excellent DX. Choose Playwright for new work. *Follow-up: rewrite our Cypress suite?* No. Strangle it: new tests in the new tool, migrate flaky ones when touched.

**11. How does auto-waiting work?**
> Before actions, Playwright checks visible, stable, enabled and receiving events. Web-first assertions retry to a timeout. *Follow-up: what does not auto-wait?* One-shot reads like `textContent()` compared with a plain `expect`, and any event you arm after the action.

**12. How do you handle auth in E2E?**
> A setup project saves `storageState`. Per-worker accounts if tests mutate. Keep one test for the login UI. *Follow-up: what does `storageState` miss?* sessionStorage and in-memory tokens, which need `addInitScript`. The file is a credential: gitignore it.

**13. How do you make E2E tests parallel-safe?**
> Isolated contexts, unique data, per-worker accounts or databases, no ordering. *Follow-up: `workerIndex` or `parallelIndex`?* `parallelIndex` for a per-worker resource, since it is stable across worker restarts and bounded by the worker count.

**14. What causes flaky tests and how do you fix them?**
> Timing, shared state, environment, data, and product races. Diagnose with traces and repeat runs, fix the cause, and quarantine with an owner meanwhile. *Follow-up: retries?* Two at most in CI, with retry-passes reported as flaky. On 200 tests at 0.5% each, only 37% of runs are green without them.

**15. How do you test Next.js Server Components?**
> Sync ones with RTL, async ones with Playwright, as the docs advise. Extract logic to pure functions. *Follow-up: can `page.route` mock its fetch?* No, that fetch runs on the server, so stub at a test backend or point the base URL at a stub.

**16. What is contract testing?**
> Consumers publish expectations, providers verify them in their own CI, and `can-i-deploy` gates release. *Follow-up: a consumer change breaks the provider's build?* Pending pacts prevent that: it is reported, not failing, until first verified. *Versus OpenAPI?* Pact covers real usage; a schema covers the declared shape.

**17. How do you test accessibility?**
> axe in Playwright and role queries in unit tests, plus manual keyboard and screen-reader checks, since automation finds only part of it. *Follow-up: how much?* axe-core states 57% of issues on average, by volume. Contrast needs a real browser, not jsdom.

**18. How do you do visual regression without noise?**
> Fixed container baselines, masks, frozen time, animations off, component-level focus. *Follow-up: why does it pass locally and fail in CI?* Font rendering and browser builds differ by OS, so generate baselines in the CI container.

**19. How do you performance test?**
> k6 with open-model scenarios and SLO thresholds, Lighthouse CI for front-end budgets, RUM for reality. *Follow-up: why open model?* A closed model slows down with the server, which is coordinated omission. *LHCI's default?* The `optimistic` best run, so tighten it for a strict gate.

**20. Design a CI pipeline for tests.**
> Fast checks first, sharded E2E with merged blob reports, retries with flake tracking, nightly full matrix, one required gate. *Follow-up: why a gate job?* Matrix names change, and a skipped required check counts as passing, so one `always()` job evaluates the rest.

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
