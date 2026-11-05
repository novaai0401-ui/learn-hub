---
title: Visual regression testing
description: toHaveScreenshot, pixel diffs from scratch, and fighting visual noise.
minutes: 12
objectives:
  - Use Playwright screenshots with thresholds
  - Implement a pixel differ
  - Eliminate false positives
---

## Explain it like I'm 10

Visual regression testing takes screenshots and compares them with saved ones, pixel by pixel, to catch unwanted changes in how a page looks. Small harmless differences, like dates or animations, cause noise, so you hide or freeze them.

It is like a spot-the-difference puzzle. You compare today's picture with yesterday's. But if a clock in the picture always changes, you cover it with a sticky note so it does not count.

Tiny example: a 100 by 100 screenshot has 10,000 pixels. The threshold allows 1 percent to differ, which is 100 pixels. If 30 pixels differ, it passes. A date in the corner always changes, so that area is masked. If a moved button changes 400 pixels, it fails.

Words to know:
- Visual regression: an unwanted change in appearance.
- Screenshot: a picture of the page.
- Baseline: the saved reference screenshot.
- Pixel diff: counting pixels that differ.
- Threshold: how much difference is allowed.
- Mask: an area excluded from comparison.
- toHaveScreenshot: Playwright's screenshot comparison assertion.

## Playwright

```ts
await expect(page).toHaveScreenshot("home.png", {
  maxDiffPixelRatio: 0.01,
  animations: "disabled",
  mask: [page.getByTestId("clock")],
});
await expect(page.getByRole("dialog")).toHaveScreenshot();
```

```bash
npx playwright test --update-snapshots
```

The first run writes baselines, and later ones compare (using pixelmatch). Baselines depend on the **OS, browser and fonts**, which is why file names contain the platform. Generate them in the same container as CI, for example `mcr.microsoft.com/playwright:v1.64.1-noble`. A Mac baseline will not match Linux CI.

## Noise control

Stop animations, mask dynamic areas, freeze time with `page.clock`, fix data, wait for fonts, use a fixed viewport. Test at component level (Storybook plus Chromatic, or Percy) for less noise than whole pages.

## Pixel diff from scratch

Each pixel is compared per channel, with a threshold, then a ratio decides pass or fail. pixelmatch also uses perceptual colour distance and ignores anti-aliasing.

```ts run
type Img = number[][]; // greyscale
function diff(a: Img, b: Img, threshold = 10) {
  let changed = 0, total = 0;
  for (let y = 0; y < a.length; y++)
    for (let x = 0; x < a[0].length; x++) {
      total++;
      if (Math.abs(a[y][x] - b[y][x]) > threshold) changed++;
    }
  return { changed, ratio: changed / total };
}
const base = [[0, 0, 0], [255, 255, 255], [0, 0, 0]];
const next = [[0, 5, 0], [255, 100, 255], [0, 0, 0]];
console.log(diff(base, next));
```

## Exercise: compare with a mask

Add a mask of `[y,x]` pixels to skip. Print changed count, then `PASS` if the ratio over unmasked pixels is at most `0.1`, else `FAIL`.

```ts exercise id=mask
const a = [[0, 0], [0, 0]];
const b = [[99, 0], [0, 99]];
const mask = new Set(["0,0"]);
// TODO
```

```text expect id=mask
1
FAIL
```

```ts solution id=mask
const a = [[0, 0], [0, 0]];
const b = [[99, 0], [0, 99]];
const mask = new Set(["0,0"]);
let changed = 0, total = 0;
for (let y = 0; y < a.length; y++)
  for (let x = 0; x < a[0].length; x++) {
    if (mask.has(`${y},${x}`)) continue;
    total++;
    if (a[y][x] !== b[y][x]) changed++;
  }
console.log(changed);
console.log(changed / total <= 0.1 ? "PASS" : "FAIL");
```

## Interview check

**Q: Why do visual tests fail in CI but pass locally?**
> Different OS font rendering and browser builds. Generate baselines in the CI container.

**Q: How do you handle dynamic content?**
> Mask it, freeze time, and fix data. Disable animations.

**Q: Where in the pyramid do visual tests go?**
> Component level for design systems, and only a few key pages. They complement rather than replace behaviour tests.

**Q: Self-hosted baselines or a service?**
> In-repo snapshots are free but heavy to maintain. Chromatic or Percy give review UI, cross-browser rendering and approval flow, at a cost.

**Q: How do you review baseline updates?**
> As with code: the image diff is reviewed in the PR, and blanket updates are not allowed.
