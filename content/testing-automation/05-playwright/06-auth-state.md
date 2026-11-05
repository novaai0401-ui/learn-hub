---
title: Authentication state
description: Log in once, reuse storageState, and handle roles and parallel accounts.
minutes: 11
objectives:
  - Implement the setup-project auth pattern
  - Choose between shared and per-worker accounts
  - Test multiple roles in one test
---

## Explain it like I'm 10

Logging in through the screen in every test is slow. Instead you log in once, save the browser's login state to a file, and load it in each test. You also handle different user roles and give parallel tests their own accounts.

It is like a wristband at a theme park. You queue once at the entrance, get a band, and then walk straight onto rides instead of queuing at the gate each time.

Tiny example: a setup step logs in as admin and saves cookies to admin.json. All admin tests start already logged in. With 4 workers changing account settings, each worker gets its own account, user 1 to user 4, so they do not overwrite each other.

Words to know:
- Authentication: proving who you are, like logging in.
- storageState: Playwright's saved cookies and local storage.
- Cookie: a small piece of data the browser keeps for a site.
- Role: a type of user, like admin or viewer.
- Setup project: a step that runs before tests to prepare state.
- Per-worker account: a separate login for each parallel worker.

## Do not log in through the UI in every test

Log in once in a **setup project**, save cookies and localStorage to a file, and start every test from that state.

```ts
// tests/auth.setup.ts
import { test as setup, expect } from "@playwright/test";

setup("authenticate", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(process.env.TEST_USER!);
  await page.getByLabel("Password").fill(process.env.TEST_PASSWORD!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("/dashboard");
  await expect(page.getByRole("button", { name: "Account" })).toBeVisible();
  await page.context().storageState({ path: "playwright/.auth/user.json" });
});
```

```ts
projects: [
  { name: "setup", testMatch: /.*\.setup\.ts/ },
  {
    name: "chromium",
    use: { ...devices["Desktop Chrome"], storageState: "playwright/.auth/user.json" },
    dependencies: ["setup"],
  },
],
```

The wait before saving matters: if you save too soon, the cookie has not been set yet.

**Caveats from the docs**

* Add `playwright/.auth` to `.gitignore`. The file can impersonate the account.
* `storageState` covers cookies, localStorage and IndexedDB (with an option), **not sessionStorage**.
* UI mode does not run setup projects by default.
* Expired state must be refreshed.
* To test logged out: `test.use({ storageState: { cookies: [], origins: [] } })`.

## Shared or per-worker?

A single account is fine for read-only tests. If tests change server state (a cart, settings), parallel tests collide. Use one account per
parallel worker through a worker-scoped fixture:

```ts
storageState: ({ workerStorageState }, use) => use(workerStorageState),
workerStorageState: [async ({ browser }, use) => {
  const id = test.info().parallelIndex;
  const file = `playwright/.auth/${id}.json`;
  // log in with account `id`, then save to file
  await use(file);
}, { scope: "worker" }],
```

Faster still: log in by API with the `request` fixture, then save state. Testing the login UI itself remains one dedicated test.

Multi-role tests use one context per role:

```ts
const admin = await browser.newContext({ storageState: "playwright/.auth/admin.json" });
const user = await browser.newContext({ storageState: "playwright/.auth/user.json" });
```

```ts run
// storageState in miniature: serialise a context, restore it elsewhere.
type Ctx = { cookies: Record<string, string>; local: Record<string, string>; session: Record<string, string> };
const live: Ctx = { cookies: { sid: "1" }, local: { theme: "dark" }, session: { step: "2" } };
const save = (c: Ctx) => JSON.stringify({ cookies: c.cookies, local: c.local });
const load = (s: string): Ctx => ({ ...JSON.parse(s), session: {} });
const next = load(save(live));
console.log(next.cookies.sid, next.local.theme, next.session.step);
```

## Exercise: assign accounts

Tests run in parallel, and each worker needs its own account. Give each `parallelIndex` from 0 to 2 an account from the pool, printing `index email`. If
the pool is too small, print `pool too small`.

```ts exercise id=accounts
const pool = ["a@x.test", "b@x.test", "c@x.test"];
function assign(workers: number) {
  // TODO
}
assign(2);
assign(4);
```

```text expect id=accounts
0 a@x.test
1 b@x.test
pool too small
```

```ts solution id=accounts
const pool = ["a@x.test", "b@x.test", "c@x.test"];
function assign(workers: number) {
  if (workers > pool.length) { console.log("pool too small"); return; }
  for (let i = 0; i < workers; i++) console.log(i, pool[i]);
}
assign(2);
assign(4);
```

## Interview check

**Q: How do you avoid logging in before every test?**
> A setup project stores `storageState`, and other projects depend on it. Login UI is tested once separately.

**Q: What does `storageState` not capture?**
> sessionStorage, and anything else outside the context, such as in-memory tokens. Those need custom restore code via `addInitScript`.

**Q: Your auth file got committed. How bad?**
> It holds live session cookies, so rotate those sessions and the test passwords, remove it from history, and gitignore the folder.

**Q: Shared account or per-worker?**
> Shared for read-only. Per-worker for anything mutating, otherwise parallel tests interfere.

**Q: How do you handle MFA or SSO?**
> Use a test tenant with an API login or a TOTP secret held in CI secrets. Don't automate a third-party identity provider's production login page in each test.
