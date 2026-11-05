---
title: Locators, auto-waiting and web-first assertions
description: Why locators are lazy, what actionability means, and how assertions retry.
minutes: 14
objectives:
  - Write resilient locators
  - Explain actionability checks
  - Use retrying assertions rather than one-shot checks
---

## Explain it like I'm 10

A locator describes how to find something on the page, but does not search until you use it. When you act, Playwright waits until the element is ready, visible, enabled and still. Its assertions also keep re-trying until they pass or time out.

It is like telling a friend "the red door at the end of the hall". They only go and look when you say "knock on it". Before knocking, they wait until the door is visible and nothing is in the way.

Tiny example: a button is disabled for half a second while data loads. A click waits until it is enabled, then clicks. "Expect heading to have text Done" re-checks for up to 5 seconds. Using role and name, like "button, Save", is better than a fragile CSS path.

Words to know:
- Locator: a lazy description of how to find an element.
- Lazy: not doing the work until needed.
- Auto-wait: waiting automatically until an element can be acted on.
- Actionability: the checks that an element is ready, like visible and enabled.
- Web-first assertion: an assertion that retries until true.
- Timeout: the maximum waiting time.

## Locators are lazy

A `Locator` is a *recipe*, not an element handle. It re-resolves against the live DOM at each action, so a re-render between steps does
not produce a stale element, which was the classic Selenium failure.

```ts
const row = page.getByRole("row", { name: "Ada" });
await row.getByRole("button", { name: "Edit" }).click();
await page.getByRole("listitem").filter({ hasText: "Milk" }).getByRole("button").click();
await page.getByTestId("price").first().click(); // avoid .first() unless order is the point
page.locator("css=.card").and(page.getByRole("article"));
page.frameLocator("#checkout").getByLabel("Card number");
```

**Strict mode:** an action on a locator matching several elements throws. This is a feature: it stops you clicking the wrong thing.

Prefer, in order: `getByRole`, `getByLabel`, `getByPlaceholder`, `getByText`, `getByAltText`, `getByTitle`, `getByTestId`. Avoid XPath and
CSS tied to structure such as `div > div:nth-child(3)`. Locators pierce open shadow DOM by default (XPath does not), and closed shadow roots are not reachable.

## Actionability

Before a click, Playwright waits until the element is **attached, visible, stable** (not animating), **enabled** and **receives events**
(not covered by an overlay). `fill` needs **editable**. This removes most `sleep` calls. `force: true` bypasses the checks, and is usually
hiding a real bug, because users cannot click through an overlay either.

## Web-first assertions

```ts
await expect(page.getByRole("alert")).toHaveText("Saved");   // retries, default 5 s
expect(await page.getByRole("alert").textContent()).toBe("Saved"); // BAD, one-shot
await expect.poll(() => api.count()).toBe(3);                // retry any value
await expect(async () => { /* block */ }).toPass();          // retry a block
await expect(page.getByRole("main")).toMatchAriaSnapshot(`
  - heading "Todos" [level=1]
`);
```

The one-shot form is a top cause of flakes: it reads once, immediately. Also, a missing `await` on `expect(locator)` does nothing useful.
The eslint rule `playwright/missing-playwright-await` catches it.

`waitForTimeout` is banned in production suites. `page.waitForLoadState("networkidle")` is discouraged by the docs. Wait for what the user
sees, or for a specific response:

```ts
const res = page.waitForResponse("**/api/todos");  // arm BEFORE the action
await page.getByRole("button", { name: "Add" }).click();
await res;
```

Three more tools: `expect.soft(...)` records a failure and carries on, `test.step("title", fn)` labels a group in reports and traces, and tags (`test("x", { tag: "@smoke" }, fn)`) let you select with `--grep`. Playwright also has experimental component testing (`@playwright/experimental-ct-react`).

## The awkward browser features

These come up in nearly every Playwright interview, because they are where a naive test hangs.

```ts
// iframe: a frameLocator is lazy too
await page.frameLocator("#checkout").getByLabel("Card number").fill("4242");

// Dialogs: Playwright auto-dismisses them unless you listen, so register first
page.once("dialog", (d) => d.accept("yes"));
await page.getByRole("button", { name: "Delete" }).click();

// New tab: arm the wait before the click
const popupPromise = page.waitForEvent("popup");
await page.getByRole("link", { name: "Terms" }).click();
const popup = await popupPromise;
await expect(popup).toHaveTitle(/Terms/);

// Download: same arming rule
const downloadPromise = page.waitForEvent("download");
await page.getByRole("button", { name: "Export" }).click();
const download = await downloadPromise;
await download.saveAs(testInfo.outputPath(download.suggestedFilename()));

// Upload: no native picker is opened
await page.getByLabel("Photo").setInputFiles("fixtures/a.png");
```

The shared rule: any event caused by an action must be armed **before** the action, or a fast event is missed.

## From-scratch: a retrying assertion with actionability

```ts run
type El = { visible: boolean; enabled: boolean; moving: boolean; text: string };
const steps: El[] = [
  { visible: false, enabled: false, moving: false, text: "" },
  { visible: true, enabled: false, moving: true, text: "Pay" },
  { visible: true, enabled: true, moving: true, text: "Pay" },
  { visible: true, enabled: true, moving: false, text: "Pay" },
];
let tick = 0;
const resolve = () => steps[Math.min(tick++, steps.length - 1)];

function click(limit = 10) {
  for (let i = 0; i < limit; i++) {
    const e = resolve();
    if (e.visible && e.enabled && !e.moving) return `clicked on attempt ${i + 1}`;
  }
  throw new Error("timeout");
}
console.log(click());
```

## Exercise: fix the failing test

The test reads text once, while the alert only shows after a save. Rewrite the check as a polling assertion with the `poll` helper.

```ts exercise id=webfirst
let ticks = 0;
const alertText = () => (++ticks < 3 ? "" : "Saved");
function poll(fn: () => string, want: string, tries = 10) {
  for (let i = 0; i < tries; i++) if (fn() === want) return true;
  return false;
}
const ok = alertText() === "Saved"; // BUG: one-shot
console.log(ok ? "PASS" : "FAIL");
```

```text expect id=webfirst
PASS
```

```ts solution id=webfirst
let ticks = 0;
const alertText = () => (++ticks < 3 ? "" : "Saved");
function poll(fn: () => string, want: string, tries = 10) {
  for (let i = 0; i < tries; i++) if (fn() === want) return true;
  return false;
}
const ok = poll(alertText, "Saved");
console.log(ok ? "PASS" : "FAIL");
```

## Exercise: choose a locator

Score selectors: `getByRole` 3, `getByTestId` 2, a CSS selector containing `nth-child` 0, any other 1. Print the best.

```ts exercise id=locscore
const sel = ["div > div:nth-child(3)", ".btn-primary", "getByTestId('pay')", "getByRole('button')"];
// TODO
```

```text expect id=locscore
getByRole('button')
```

```ts solution id=locscore
const sel = ["div > div:nth-child(3)", ".btn-primary", "getByTestId('pay')", "getByRole('button')"];
const score = (s: string) =>
  s.startsWith("getByRole") ? 3 : s.startsWith("getByTestId") ? 2 : s.includes("nth-child") ? 0 : 1;
console.log([...sel].sort((a, b) => score(b) - score(a))[0]);
```

## Interview check

**Q: Locator versus ElementHandle?**
> A locator re-queries at each use, and auto-waits. An element handle points to a fixed node, which may go stale. Handles are discouraged.

**Q: What does Playwright check before a click?**
> Attached, visible, stable, enabled, and that the element receives events at its centre.

**Q: Why is `expect(await loc.textContent())` flaky?**
> It reads once with no retry. `expect(loc).toHaveText()` retries until the timeout.

**Q: What is strict mode?**
> A locator action throws if it matches more than one element, avoiding silently acting on the wrong one.

**Q: When would you use `force: true`?**
> Almost never. If an overlay blocks the click, a user is blocked too. It can be justified for a custom control that genuinely hides its input.
