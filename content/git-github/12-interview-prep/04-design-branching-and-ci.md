---
title: "Design question: branching and CI/CD strategy for a team"
description: A full model answer to "design the Git, review and CI/CD setup for a 40-engineer product team", with trade-offs, the actual workflow YAML, rulesets, and a simulation of the pipeline graph under failure.
minutes: 25
objectives:
  - Structure a design answer from requirements to rollout
  - Produce concrete branching, review, CI and release decisions
  - Defend trade-offs under follow-up questions
---

## Explain it like I'm 10

This lesson answers a big design question: "Set up Git, code review and CI/CD for a team of 40 engineers." It shows how to think out loud, choose trade-offs and write the actual configuration.

Think of planning a school sports day for 400 children. You first ask questions (How many fields? Any rain plan?). Then you pick a schedule, assign referees, set rules for who can enter the track, and plan what happens if one event runs late. A design interview follows the same steps.

Tiny example: you choose trunk-based development with short branches, a ruleset on main requiring one review, CODEOWNERS and passing checks, a merge queue, CI that only tests the parts that changed, and a pipeline that builds one artifact and promotes it from staging to production. Then you simulate: if the test job fails, the deploy job never runs.

Words to know:
- **Clarifying questions**: questions asked before designing, about size and constraints.
- **Ruleset**: GitHub rules protecting a branch.
- **Affected-only CI**: testing only the projects a change touches.
- **Build once, promote**: deploy the same built artifact through every environment.
- **Merge queue**: a queue that tests PRs together before merging.
- **Rollout metrics**: numbers like deploy frequency and failure rate used to judge the process.

## The prompt

"You lead a 40-engineer team (5 squads) building a web product (React/Next.js front end, Node services) in a
monorepo on GitHub. Releases today are monthly and painful. Design the branching model, review process and CI/CD."

## 1. Clarify (say these out loud)

Deployment target and frequency goal (daily? on every merge?), regulated or not (audit, approvals), number of
supported versions (one, for SaaS), mobile apps with store releases?, current pain (merge hell, flaky tests, slow
CI, broken main), team skill and test coverage.

## 2. Branching model

* **Trunk-based on `main`**, short-lived branches (under 2 days), squash-merge with Conventional Commit PR titles.
* **Feature flags** for incomplete work; flag owners and expiry.
* **No develop branch.** Release by tagging `main` (`v2025.10.3` or semver via release-please); short-lived
  `release/x.y` branches only if a hotfix must ship without newer main changes, with fixes landing on main first and
  cherry-picked (`-x`).

## 3. Review and protection (ruleset on `main`)

PR required, 1 approval (2 for `/infra/`, `/auth/`), CODEOWNERS per squad directory, dismiss stale approvals,
latest-push approval, required checks, conversation resolution, linear history, block force push and deletion,
**merge queue**, signed commits if compliance needs it. Push rules: max file size, block `.env`. Secret scanning
push protection, Dependabot, CodeQL default setup.

## 4. CI: fast feedback, affected-only

```yaml
name: ci
on:
  pull_request:
  merge_group:
permissions: { contents: read }
concurrency: { group: "ci-${{ github.ref }}", cancel-in-progress: true }
jobs:
  plan:
    runs-on: ubuntu-latest
    outputs: { projects: "${{ steps.affected.outputs.projects }}" }
    steps:
      - uses: actions/checkout@<sha>           # v4, pinned
        with: { fetch-depth: 0, filter: "blob:none" }
      - id: affected
        run: echo "projects=$(npx nx show projects --affected --json)" >> "$GITHUB_OUTPUT"
  lint:
    needs: plan
    runs-on: ubuntu-latest
    steps: [{ uses: "actions/checkout@<sha>" }, { uses: "./.github/actions/setup" }, { run: "npx nx affected -t lint typecheck" }]
  test:
    needs: plan
    if: needs.plan.outputs.projects != '[]'
    strategy:
      fail-fast: false
      matrix: { project: "${{ fromJSON(needs.plan.outputs.projects) }}" }
    runs-on: ubuntu-latest
    steps: [{ uses: "actions/checkout@<sha>" }, { uses: "./.github/actions/setup" }, { run: "npx nx test ${{ matrix.project }}" }]
  e2e:
    needs: [lint, test]
    if: github.event_name == 'merge_group'      # heavy suite only in the merge queue
    runs-on: ubuntu-latest
    steps: [{ run: "npx playwright test --shard=1/1" }]
```

## 5. CD: build once, promote

On push to `main`: build container images once (tag = commit SHA), push to GHCR with provenance attestations,
deploy to **staging** automatically, run smoke tests, then **production** via an environment with required reviewers
(or automatic with progressive delivery: canary + automated rollback on SLO burn). Cloud access through **OIDC**
with `sub` pinned to the environment. Rollback = redeploy the previous image (seconds), not a Git revert under
pressure; fix forward with a revert PR afterwards.

## 6. Metrics and rollout

Track DORA metrics (deployment frequency, lead time, change failure rate, time to restore), CI duration P50/P90,
flaky test rate, PR cycle time. Roll out in phases: protection + CI first, merge queue when merge volume rises, flags
and continuous deploy next; reusable workflows in a central repo so all services share the same pipeline.

## Simulate the pipeline under failure

```js run
const jobs = {
  plan: {}, lint: { needs: ["plan"] }, test: { needs: ["plan"] },
  e2e: { needs: ["lint", "test"] },
  "deploy-staging": { needs: ["e2e"] },
  smoke: { needs: ["deploy-staging"] },
  "deploy-prod": { needs: ["smoke"], approval: true },
  rollback: { needs: ["smoke"], if: "failure()" },
  report: { needs: ["deploy-prod"], if: "always()" },
};

function simulate(outcomes, approved) {
  const res = {};
  const names = Object.keys(jobs);
  while (Object.keys(res).length < names.length) {
    for (const n of names) {
      if (n in res) continue;
      const j = jobs[n];
      const deps = (j.needs || []);
      if (!deps.every(d => d in res)) continue;
      const r = deps.map(d => res[d]);
      const cond = j.if || "success()";
      let run = cond === "always()" ? true : cond === "failure()" ? r.includes("failure") : r.every(x => x === "success");
      if (run && j.approval && !approved) { res[n] = "waiting"; continue; }
      res[n] = run ? (outcomes[n] || "success") : "skipped";
    }
  }
  return names.map(n => `${n}=${res[n]}`).join(" ");
}
console.log("happy path: ", simulate({}, true));
console.log("smoke fails:", simulate({ smoke: "failure" }, true));
console.log("no approval:", simulate({}, false));
```

(In real Actions a job waiting for environment approval stays pending until approved or timed out; `report` here
shows the `always()` job evaluating against a non-success upstream.)

## Exercise

Change the pipeline so a **lint** failure still lets `test` run but blocks `e2e`, and add `notify-failure` that runs
only if `e2e` failed. Using the provided simulator, print the result with `lint` failing, then with `e2e` failing.

```js exercise id=design-sim
function simulate(jobs, outcomes) {
  const res = {};
  const names = Object.keys(jobs);
  while (Object.keys(res).length < names.length) {
    for (const n of names) {
      if (n in res) continue;
      const deps = jobs[n].needs || [];
      if (!deps.every(d => d in res)) continue;
      const r = deps.map(d => res[d]);
      const cond = jobs[n].if || "success()";
      const run = cond === "always()" ? true : cond === "failure()" ? r.includes("failure") : r.every(x => x === "success");
      res[n] = run ? (outcomes[n] || "success") : "skipped";
    }
  }
  return names.map(n => `${n}=${res[n]}`).join(" ");
}

const jobs = {
  plan: {},
  lint: { needs: ["plan"] },
  test: { needs: ["plan"] },
  // TODO: e2e and notify-failure
};
console.log(simulate(jobs, { lint: "failure" }));
console.log(simulate(jobs, { e2e: "failure" }));
```

```text expect id=design-sim
plan=success lint=failure test=success e2e=skipped notify-failure=skipped
plan=success lint=success test=success e2e=failure notify-failure=success
```

```js solution id=design-sim
function simulate(jobs, outcomes) {
  const res = {};
  const names = Object.keys(jobs);
  while (Object.keys(res).length < names.length) {
    for (const n of names) {
      if (n in res) continue;
      const deps = jobs[n].needs || [];
      if (!deps.every(d => d in res)) continue;
      const r = deps.map(d => res[d]);
      const cond = jobs[n].if || "success()";
      const run = cond === "always()" ? true : cond === "failure()" ? r.includes("failure") : r.every(x => x === "success");
      res[n] = run ? (outcomes[n] || "success") : "skipped";
    }
  }
  return names.map(n => `${n}=${res[n]}`).join(" ");
}

const jobs = {
  plan: {},
  lint: { needs: ["plan"] },
  test: { needs: ["plan"] },
  e2e: { needs: ["lint", "test"] },
  "notify-failure": { needs: ["e2e"], if: "failure()" },
};
console.log(simulate(jobs, { lint: "failure" }));
console.log(simulate(jobs, { e2e: "failure" }));
```

Note the first line: `notify-failure` is skipped when lint fails, because its only dependency (`e2e`) was skipped,
not failed. To alert on *any* failure, make it need all jobs and use `if: failure()` (true if any needed job failed).

## Interview check

**Q: Why trunk-based instead of Git Flow here?**
> Monthly painful releases come from batching; trunk-based with flags shrinks batch size, integrates continuously, and makes each deploy small and reversible. One supported version (SaaS) removes Git Flow's main benefit.

**Q: How do you keep CI under 10 minutes in a monorepo?**
> Affected-only builds (Nx/Turborepo graph), remote and dependency caching, test sharding in a matrix, heavy suites only in the merge queue, concurrency cancellation, and larger runners for the critical path.

**Q: How do you handle a production incident caused by the last deploy?**
> Roll back the deployment to the previous image immediately (or turn off the flag), then revert the offending PR on main through the normal pipeline, add a test, and run a blameless review.

**Q: What would you require before merging, and why each?**
> Green required checks (correctness), CODEOWNERS approval (domain knowledge), up-to-date via merge queue (semantic conflicts), resolved conversations (no ignored feedback), linear history (simple revert and bisect).

**Q: How do you make the pipeline secure?**
> SHA-pinned actions with Dependabot updates, read-only default `GITHUB_TOKEN` with per-job grants, OIDC to the cloud pinned to environments, environment approvals for prod, no `pull_request_target` with PR code, CODEOWNERS on `.github/workflows`, secret scanning push protection, provenance attestations on images.
