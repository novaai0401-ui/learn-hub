---
title: Postman and Newman
description: Collections, pm scripts, environments, and running collections in CI.
minutes: 10
objectives:
  - Write Postman test scripts
  - Run a collection with Newman
  - Compare with code-first API tests
---

## Explain it like I'm 10

Postman is an app for building and sending API requests by hand, saved in collections. You can add small scripts that check each response. Newman runs those collections from the command line, so they can run in CI.

It is like a recipe book of phone calls to a restaurant: "ask for the menu", "order a pizza", "check the order". Postman is you making the calls. Newman is a helper who makes all of them automatically every night and writes down any problems.

Tiny example: a collection has 3 requests. The first logs in and saves a token in a variable. The next two use it. Scripts check each status is 200. Newman runs them with the "staging" environment and fails the build if a check fails.

Words to know:
- Postman: an app for designing and sending API requests.
- Collection: a saved group of requests.
- pm script: a small JavaScript check inside Postman.
- Environment: a set of variables, like the server address, for one setting.
- Newman: Postman's command-line runner.
- Token: a value that proves you are logged in.

## Basics

A **collection** is an ordered list of requests. An **environment** supplies variables like `{{baseUrl}}`. Each request has pre-request and post-response scripts.

```js
pm.test("status is 201", () => pm.response.to.have.status(201));
pm.test("has id", () => {
  const body = pm.response.json();
  pm.expect(body).to.have.property("id");
  pm.environment.set("userId", body.id); // chain to the next request
});
```

## Newman in CI

```bash
npm install -D newman newman-reporter-htmlextra
npx newman run api.postman_collection.json \
  -e staging.postman_environment.json \
  --iteration-data users.csv \
  --reporters cli,junit \
  --reporter-junit-export reports/newman.xml \
  --bail
```

Secrets go in through `--env-var "token=$TOKEN"`, never in a committed environment file. Postman's own CLI (`postman collection run`) is the vendor alternative, tied to a Postman account; Newman stays local and open source.

**Compared with code-first:** Postman is good for shared exploration and for QA teams. Its JSON diffs poorly in review, and abstraction is limited, so developers usually prefer Supertest or Playwright's `request`.

```ts run
const env: Record<string, string> = { baseUrl: "https://api.test", id: "42" };
const sub = (s: string) => s.replace(/\{\{(\w+)\}\}/g, (_, k) => env[k] ?? `{{${k}}}`);
console.log(sub("{{baseUrl}}/users/{{id}}"));
console.log(sub("{{missing}}"));
```

## Exercise: a mini collection runner

Run requests in order, stopping on the first failure as `--bail` does. Each request sets a variable for the next. Print `name PASS` or `name FAIL`.

```ts exercise id=newman
type R = { name: string; run: (v: Record<string, number>) => boolean };
const col: R[] = [
  { name: "login", run: (v) => { v.token = 1; return true; } },
  { name: "bad", run: () => false },
  { name: "never", run: () => true },
];
const vars: Record<string, number> = {};
// TODO: run in order and bail
```

```text expect id=newman
login PASS
bad FAIL
```

```ts solution id=newman
type R = { name: string; run: (v: Record<string, number>) => boolean };
const col: R[] = [
  { name: "login", run: (v) => { v.token = 1; return true; } },
  { name: "bad", run: () => false },
  { name: "never", run: () => true },
];
const vars: Record<string, number> = {};
for (const r of col) {
  const ok = r.run(vars);
  console.log(`${r.name} ${ok ? "PASS" : "FAIL"}`);
  if (!ok) break;
}
```

## Interview check

**Q: What is Newman?**
> A Node CLI that runs Postman collections, for CI use.

**Q: How do you pass data between requests?**
> Save values with `pm.environment.set` or collection variables in a script, and reference them as `{{var}}` in the next request.

**Q: How do you run data-driven tests?**
> `--iteration-data` with CSV or JSON. Each row is one iteration.

**Q: How do you handle secrets?**
> With `--env-var` from CI secrets, not committed files.

**Q: Why might you prefer code-first tests?**
> They are reviewable, composable, type-checked, and live next to the code.
