---
title: Playwright from scratch
description: Install, config, first test, and how it runs in CI.
minutes: 13
objectives:
  - Install and configure Playwright Test
  - Explain browsers, contexts and pages
  - Run it in CI with retries and traces
---

## Explain it like I'm 10

Playwright is a tool that controls real web browsers so tests can click, type and check pages like a user. This lesson installs it, writes a first test, explains its main commands, and runs it in CI.

It is like a robot that sits at a computer for you. You tell it "open the shop, click Buy, check the basket says 1", and it does that in Chrome, Firefox and Safari's engine.

Tiny example: a test opens the home page, clicks the link "Sign in", and checks the heading says "Welcome back". The config file sets the base address and which browsers to use, and in CI a failed test is retried, and the retry records a trace you can replay.

Words to know:
- Playwright: a library for automating browsers.
- Browser engine: the core of a browser, like Chromium, Firefox or WebKit.
- Test file: a file of tests.
- Config: the settings file.
- CI: continuous integration, automatic checks on every change.
- Headless: running a browser without showing a window.
- Trace: a recording of a test run for debugging.

## Architecture

Playwright drives browsers over a persistent connection (the Chrome DevTools Protocol for Chromium, patched protocols for Firefox and
WebKit), from Node, *outside* the page. Three layers:

| Object | Cost | Purpose |
|---|---|---|
| Browser | Slow to launch | One per worker |
| BrowserContext | Milliseconds | An isolated incognito-like profile: cookies, storage |
| Page | Cheap | A tab |

Every test gets a fresh context, so isolation is the default. That is why Playwright parallelises well.

## Install

```bash
npm init playwright@latest
# or manually:
npm install -D @playwright/test
npx playwright install --with-deps chromium
```

Pin the package version: each Playwright release is tied to specific browser builds, so the version is what makes the run reproducible.
(1.64.1 at the time of writing, and that is what the lab uses.)

```ts
// playwright.config.ts
import { defineConfig, devices } from "@playwright/test";

const CI = !!process.env.CI;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 2 : 0,
  workers: CI ? 2 : undefined,
  reporter: CI ? "blob" : "list",
  use: { baseURL: "http://localhost:5199", trace: "on-first-retry" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: { command: "npm run dev", url: "http://localhost:5199", reuseExistingServer: !CI },
});
```

* `forbidOnly` stops a stray `test.only` from silently reducing CI to one test.
* `webServer` starts your app and waits for the URL.
* `projects` are named configurations: browsers, devices, setup steps.

## First test

```ts
import { expect, test } from "@playwright/test";

test("loads and adds a todo", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("New todo").fill("Ship it");
  await page.getByRole("button", { name: "Add" }).click();
  await expect(page.getByRole("listitem")).toHaveText(["Write tests", "Ship it"]);
});
```

## Commands

```bash
npx playwright test                       # all
npx playwright test --ui                  # time-travel UI mode
npx playwright test --headed --project=chromium
npx playwright test -g "adds a todo"
npx playwright test --last-failed
npx playwright test --only-changed=origin/main
npx playwright test --repeat-each=20      # hunt flakes
npx playwright codegen localhost:5199     # record a starting point
npx playwright show-report
```

Newer releases also include test agents (planner, generator, healer, via `npx playwright init-agents`). Treat AI-written tests
as a draft, reviewed like any code.

**WebDriver BiDi** is the W3C's two-way successor to classic WebDriver. It gives Selenium the event streaming that CDP-based tools had, so "Selenium has no network events" is a fading argument. Selenium remains the choice for its Grid, for legacy browsers, and for language reach.

```ts run
// Each test gets a fresh context, so state cannot leak.
class Context { cookies = new Map<string, string>(); }
class Browser { newContext() { return new Context(); } }
const browser = new Browser();
const t1 = browser.newContext();
t1.cookies.set("session", "abc");
const t2 = browser.newContext();
console.log(t1.cookies.size);
console.log(t2.cookies.size);
```

## Exercise: resolve the config

Compute the effective settings from `CI`. Print `retries`, `workers` and `reporter` for CI true and for CI false.

```ts exercise id=cfg
const config = (CI: boolean) => ({ retries: 0, workers: "auto", reporter: "list" }); // TODO
for (const ci of [true, false]) {
  const c = config(ci);
  console.log(c.retries, c.workers, c.reporter);
}
```

```text expect id=cfg
2 2 blob
0 auto list
```

```ts solution id=cfg
const config = (CI: boolean) => ({ retries: CI ? 2 : 0, workers: CI ? "2" : "auto", reporter: CI ? "blob" : "list" });
for (const ci of [true, false]) {
  const c = config(ci);
  console.log(c.retries, c.workers, c.reporter);
}
```

## Interview check

**Q: Browser, context, page?**
> A browser is a process. A context is an isolated session in it, cheap to create. A page is a tab. A fresh context per test gives isolation with no browser restart.

**Q: Why pin the Playwright version?**
> Each release pairs with specific browser builds, so an unpinned install changes browsers and rendering, particularly for screenshots.

**Q: How does Playwright differ from Selenium?**
> It uses a persistent browser protocol and includes the runner, auto-waiting, tracing and contexts. Selenium is a W3C WebDriver client over HTTP, broader in languages and legacy browsers, and it needs a separate runner and more explicit waits.

**Q: How do you stop `test.only` from reaching main?**
> `forbidOnly: !!process.env.CI` makes the run fail.

**Q: What can Playwright not do?**
> Native mobile apps. It emulates mobile browsers, and has experimental Android browser support, but native apps need Appium or Maestro. Emulated WebKit is not real Safari on iOS.
