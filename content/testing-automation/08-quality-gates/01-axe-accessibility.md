---
title: Automated accessibility testing with axe
description: axe in Playwright and in unit tests, and what automation cannot find.
minutes: 11
objectives:
  - Add axe to Playwright
  - Interpret violations by impact
  - State the limits of automated checks
---

## Explain it like I'm 10

Accessibility means people with disabilities can use your app, for example with a screen reader or keyboard only. axe is a tool that scans pages for common problems automatically. It finds many issues, but not all; some need a person to check.

It is like a building inspector's checklist: is there a ramp, are signs readable? A machine can check that every image has a description, but not whether the description makes sense.

Tiny example: axe scans a page and finds an image with no alt text and a button with no name. Both fail. It cannot tell that the alt text "image 1" is useless, or that the order of tabbing through the page is confusing.

Words to know:
- Accessibility: making apps usable by people with disabilities.
- axe: an automated accessibility testing engine.
- Screen reader: software that reads the screen aloud.
- Alt text: a text description of an image.
- WCAG: the main guidelines for web accessibility.
- Rule: one automated check, like "images must have alt text".
- Manual testing: a person checking things automation cannot.

## Setup

```bash
npm install -D @axe-core/playwright
```

```ts
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("home has no WCAG A/AA violations", async ({ page }) => {
  await page.goto("/");
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .exclude("#third-party-widget")
    .analyze();
  expect(results.violations).toEqual([]);
});
```

Unit level: `vitest-axe` or `jest-axe` on rendered components. But jsdom has no layout, so **colour contrast cannot be checked there**. Run it in a real browser.

Scan each significant state (open modal, error state), not just page load. On a legacy app, start with a baseline of known issues, and fail only on new ones.

## The limits

axe reports rule violations it can detect reliably. It cannot judge whether alt text is meaningful, whether focus order makes sense, or whether a screen reader flow works. The axe-core README states that it finds on average 57% of WCAG issues automatically. That figure counts issues by volume, not WCAG success criteria; the criteria it can fully decide are far fewer. It also returns `incomplete` results, where it cannot be sure and a person must review. So you still need keyboard-only checks and manual screen-reader passes.

```ts run
type V = { id: string; impact: "minor" | "moderate" | "serious" | "critical"; nodes: number };
const rank = { minor: 1, moderate: 2, serious: 3, critical: 4 };
const report: V[] = [
  { id: "color-contrast", impact: "serious", nodes: 3 },
  { id: "region", impact: "moderate", nodes: 1 },
  { id: "button-name", impact: "critical", nodes: 1 },
];
const blocking = report.filter((v) => rank[v.impact] >= rank.serious).sort((a, b) => rank[b.impact] - rank[a.impact]);
console.log(blocking.map((v) => `${v.impact}: ${v.id} (${v.nodes})`).join("\n"));
```

## Exercise: a mini rule

Over simple elements, flag `img` without `alt` as `image-alt`, and `button` with empty text and no `aria-label` as `button-name`. Print `index rule`. An `alt=""` is valid (decorative).

```ts exercise id=axerule
type E = { tag: string; alt?: string; text?: string; ariaLabel?: string };
const els: E[] = [{ tag: "img" }, { tag: "img", alt: "" }, { tag: "button", text: "" }, { tag: "button", ariaLabel: "Close" }];
// TODO
```

```text expect id=axerule
0 image-alt
2 button-name
```

```ts solution id=axerule
type E = { tag: string; alt?: string; text?: string; ariaLabel?: string };
const els: E[] = [{ tag: "img" }, { tag: "img", alt: "" }, { tag: "button", text: "" }, { tag: "button", ariaLabel: "Close" }];
els.forEach((e, i) => {
  if (e.tag === "img" && e.alt === undefined) console.log(i, "image-alt");
  if (e.tag === "button" && !e.text && !e.ariaLabel) console.log(i, "button-name");
});
```

## Interview check

**Q: If axe passes, is the page accessible?**
> No. It finds a subset of issues. Meaning, focus order and screen-reader experience need manual testing.

**Q: Why run axe in a browser rather than jsdom?**
> Contrast and visibility need layout and computed rendering.

**Q: How do you add axe to a legacy app?**
> Baseline existing violations, fail on new ones, and burn the baseline down by severity.

**Q: What is an empty `alt`?**
> A statement that the image is decorative, so screen readers skip it. Missing `alt` is the violation.

**Q: When do you scan?**
> Per state, such as dialogs open and errors shown, as well as on load, because content changes the result.
