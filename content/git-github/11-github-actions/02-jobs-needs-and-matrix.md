---
title: Jobs, needs, outputs and matrix strategies
description: Job dependency graphs with needs, job outputs, conditional jobs and status functions, matrix include/exclude, fail-fast and max-parallel, and a JavaScript simulation that expands a matrix and schedules the needs graph.
minutes: 18
objectives:
  - Order jobs with needs and pass outputs between them
  - Expand a matrix with include and exclude correctly
  - Predict which jobs run or are skipped after a failure
---

## Explain it like I'm 10

A workflow can have many jobs. "needs" says which jobs must finish first, outputs pass small values between jobs, and a matrix runs the same job many times with different settings.

Think of a cooking class. You must chop before you fry, and fry before you serve: that is "needs". The chopper tells the fryer "there are 4 onions": an output. A matrix is making the same recipe in several kitchens at once, one with a gas stove, one electric.

Tiny example: a matrix with node 18 and 20 on ubuntu and windows makes four jobs. An "exclude" removes windows with node 18, leaving three. With fail-fast on, if one fails the others get cancelled. The deploy job "needs: test", so it waits for all test jobs to pass.

Words to know:
- **needs**: a list of jobs that must finish before this one.
- **Job output**: a value one job publishes for later jobs.
- **if / status functions**: conditions like success(), failure() or always().
- **Matrix**: a set of variables that multiplies into many jobs.
- **include / exclude**: add extra combinations / remove some.
- **fail-fast / max-parallel**: cancel others on failure / limit jobs running at once.

## needs and outputs

```yaml
jobs:
  build:
    runs-on: ubuntu-latest
    outputs:
      version: ${{ steps.v.outputs.version }}
    steps:
      - id: v
        run: echo "version=1.4.${{ github.run_number }}" >> "$GITHUB_OUTPUT"
  test:
    needs: build
    strategy:
      fail-fast: false            # default true: one failing leg cancels the others
      max-parallel: 4
      matrix:
        os: [ubuntu-latest, windows-latest]
        node: [20, 22]
        include:
          - os: ubuntu-latest
            node: 24
            experimental: true    # adds a new combination
          - os: windows-latest
            npm-cache: C:\npm      # adds a key to existing matching combinations
        exclude:
          - os: windows-latest
            node: 20
    runs-on: ${{ matrix.os }}
    continue-on-error: ${{ matrix.experimental == true }}
    steps:
      - run: echo "testing ${{ needs.build.outputs.version }} on node ${{ matrix.node }}"
  deploy:
    needs: [build, test]
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    environment: production
    steps:
      - run: ./deploy.sh ${{ needs.build.outputs.version }}
  report:
    needs: [test]
    if: always()                  # run even if test failed or was cancelled
    runs-on: ubuntu-latest
    steps:
      - run: echo "test result = ${{ needs.test.result }}"
```

Rules:

* A job with `needs` waits for those jobs. If any needed job fails or is skipped, the job is **skipped** unless its
  `if` uses a status function (`always()`, `failure()`, `!cancelled()`).
* Jobs with no dependency relationship run in parallel (subject to runner availability and concurrency limits).
* `needs.<job>.result` is `success`, `failure`, `cancelled` or `skipped`. Outputs of matrix jobs: the last leg to
  write wins, so aggregate via artifacts instead.

## Matrix semantics

1. Take the Cartesian product of the arrays.
2. Remove combinations matching an `exclude` entry (partial match on the listed keys).
3. For each `include` entry: if it can be added to existing combinations **without overwriting an original matrix
   value**, add its extra keys to all of those; otherwise append it as a **new** combination.

A matrix can produce at most 256 jobs per workflow run.

```js run
function expandMatrix({ include = [], exclude = [], ...axes }) {
  let combos = [{}];
  for (const [key, values] of Object.entries(axes)) {
    combos = combos.flatMap(c => values.map(v => ({ ...c, [key]: v })));
  }
  const matchesPartial = (combo, rule) => Object.entries(rule).every(([k, v]) => combo[k] === v);
  combos = combos.filter(c => !exclude.some(rule => matchesPartial(c, rule)));
  const originalKeys = Object.keys(axes);
  for (const inc of include) {
    // can it extend an existing combo without overwriting an original axis value?
    const targets = combos.filter(c => Object.entries(inc).every(([k, v]) => !originalKeys.includes(k) || c[k] === v));
    if (targets.length) targets.forEach(c => Object.assign(c, inc));
    else combos.push({ ...inc });
  }
  return combos;
}

const legs = expandMatrix({
  os: ["ubuntu", "windows"], node: [20, 22],
  include: [{ os: "ubuntu", node: 24, experimental: true }, { os: "windows", cache: "C:/npm" }],
  exclude: [{ os: "windows", node: 20 }],
});
legs.forEach(l => console.log(JSON.stringify(l)));
console.log("legs:", legs.length);
```

## Scheduling the needs graph

```js run
function runWorkflow(jobs, outcome) {
  const result = {};
  const order = [];
  let wave = 0;
  while (Object.keys(result).length < Object.keys(jobs).length) {
    const ready = Object.entries(jobs).filter(([name, j]) =>
      !(name in result) && (j.needs || []).every(n => n in result));
    if (!ready.length) throw new Error("cycle in needs");
    wave++;
    for (const [name, j] of ready) {
      const deps = (j.needs || []).map(n => result[n]);
      const depsOk = deps.every(r => r === "success");
      const cond = j.if || "success()";
      let run;
      if (cond === "always()") run = true;
      else if (cond === "failure()") run = deps.some(r => r === "failure");
      else run = depsOk;
      result[name] = run ? (outcome[name] || "success") : "skipped";
      order.push(`wave ${wave}: ${name} -> ${result[name]}`);
    }
  }
  return order;
}

const jobs = {
  lint: {}, build: {},
  test: { needs: ["build"] },
  e2e: { needs: ["build"] },
  deploy: { needs: ["lint", "test", "e2e"] },
  notify: { needs: ["deploy"], if: "always()" },
  rollback: { needs: ["deploy"], if: "failure()" },
};
runWorkflow(jobs, { e2e: "failure" }).forEach(l => console.log(l));
```

`deploy` is skipped (a dependency failed), `notify` still runs (`always()`), and `rollback` does not run: its
dependency was *skipped*, not failed. A classic gotcha; write `if: failure()` on a job that needs the job that can
actually fail, or check `needs.*.result` explicitly.

## Exercise

Use `expandMatrix` to build: `python: ["3.11", "3.12", "3.13"]`, `os: ["ubuntu", "macos"]`, excluding macOS with
3.11, and including one extra combination `{ os: "windows", python: "3.13" }`. Print the number of legs and the
`os` values of all legs joined with commas.

```js exercise id=matrix
function expandMatrix({ include = [], exclude = [], ...axes }) {
  let combos = [{}];
  for (const [key, values] of Object.entries(axes)) {
    combos = combos.flatMap(c => values.map(v => ({ ...c, [key]: v })));
  }
  const matchesPartial = (combo, rule) => Object.entries(rule).every(([k, v]) => combo[k] === v);
  combos = combos.filter(c => !exclude.some(rule => matchesPartial(c, rule)));
  const originalKeys = Object.keys(axes);
  for (const inc of include) {
    const targets = combos.filter(c => Object.entries(inc).every(([k, v]) => !originalKeys.includes(k) || c[k] === v));
    if (targets.length) targets.forEach(c => Object.assign(c, inc));
    else combos.push({ ...inc });
  }
  return combos;
}

// TODO: const legs = expandMatrix({...});
// console.log(legs.length); console.log(legs.map(l => l.os).join(","));
```

```text expect id=matrix
6
ubuntu,ubuntu,ubuntu,macos,macos,windows
```

```js solution id=matrix
function expandMatrix({ include = [], exclude = [], ...axes }) {
  let combos = [{}];
  for (const [key, values] of Object.entries(axes)) {
    combos = combos.flatMap(c => values.map(v => ({ ...c, [key]: v })));
  }
  const matchesPartial = (combo, rule) => Object.entries(rule).every(([k, v]) => combo[k] === v);
  combos = combos.filter(c => !exclude.some(rule => matchesPartial(c, rule)));
  const originalKeys = Object.keys(axes);
  for (const inc of include) {
    const targets = combos.filter(c => Object.entries(inc).every(([k, v]) => !originalKeys.includes(k) || c[k] === v));
    if (targets.length) targets.forEach(c => Object.assign(c, inc));
    else combos.push({ ...inc });
  }
  return combos;
}

const legs = expandMatrix({
  os: ["ubuntu", "macos"], python: ["3.11", "3.12", "3.13"],
  exclude: [{ os: "macos", python: "3.11" }],
  include: [{ os: "windows", python: "3.13" }],
});
console.log(legs.length);
console.log(legs.map(l => l.os).join(","));
```

Note the axis order: the product iterates the first key outermost, so declare `os` first to get this order.

## Interview check

**Q: How do `include` and `exclude` interact in a matrix?**
> Exclusions are applied to the Cartesian product first. Then each include either adds extra keys to every existing combination it matches without overwriting original values, or, if it cannot, becomes a new combination.

**Q: One matrix leg fails; what happens to the others?**
> With the default `fail-fast: true`, in-progress and queued legs are cancelled. Set `fail-fast: false` to see all results; use `continue-on-error` for experimental legs.

**Q: A job needs a failed job. Does it run?**
> No, it is skipped, unless its `if` contains a status function like `always()` or `failure()`. Jobs downstream of a skipped job are skipped too.

**Q: How do you pass a value from one job to another?**
> Step output to `$GITHUB_OUTPUT`, declared as a job `outputs:` entry, read with `needs.<job>.outputs.<name>`. Files go through artifacts.

**Q: How do you build a dynamic matrix?**
> A first job computes JSON (e.g. changed packages in a monorepo) and outputs it; the matrix uses `${{ fromJSON(needs.plan.outputs.packages) }}`. That is how monorepos test only affected projects.
