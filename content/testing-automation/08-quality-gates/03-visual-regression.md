---
title: Visual regression testing
description: toHaveScreenshot, pixel diffs from scratch, and fighting visual noise.
minutes: 12
objectives:
  - Use Playwright screenshots with thresholds
  - Implement a pixel differ
  - Eliminate false positives
---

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
