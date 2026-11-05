---
title: Storybook as a test bed
description: Stories, play functions, the Vitest addon and accessibility.
minutes: 11
objectives:
  - Set up Storybook and write a story
  - Write an interaction test with play
  - Run stories in CI
---

## Explain it like I'm 10

Storybook is a workshop where you show each UI component on its own, in different states, called stories. Those stories can also be tests: play functions click and type, and add-ons run checks like accessibility.

It is like a toy shop display shelf where each toy is shown in every colour and size. Shoppers, designers and testers can all see them. A shop helper can also press every button on each toy to check it works.

Tiny example: a Button has 3 stories: primary, disabled and loading. A play function clicks the primary one and checks an action fires. A smoke test renders all 3 stories and fails if any throws an error.

Words to know:
- Storybook: a tool for building and showing UI components alone.
- Story: one example state of a component.
- Play function: code in a story that interacts with it.
- Addon: a plug-in that adds features to Storybook.
- Vitest addon: runs stories as Vitest tests.
- Smoke test: a quick check that things render at all.

## Setup

```bash
npm create storybook@latest
npx storybook add @storybook/addon-vitest
```

```tsx
// Button.stories.tsx
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { Button } from "./Button";

const meta = { component: Button, args: { onClick: fn() } } satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Primary: Story = { args: { label: "Pay" } };

export const Clicks: Story = {
  args: { label: "Pay" },
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Pay" }));
    await expect(args.onClick).toHaveBeenCalledOnce();
  },
};
```

Each story is a state of a component, written in **Component Story Format**. A story is reusable as a test, so one rendering fixture serves docs, interaction tests, accessibility checks (`@storybook/addon-a11y`) and visual tests (Chromatic).

Storybook 10 (10.6 at the time of writing) is ESM-only. `@storybook/addon-vitest` takes Vitest 4 or 5, with `@vitest/browser-playwright` as a peer dependency. The Vitest addon runs stories in Vitest's **browser mode**, on a real browser. In CI, run the Storybook Vitest project. For non-Vite projects, the older option is `@storybook/test-runner`.

Combine with MSW through `msw-storybook-addon`, where stories declare handlers in `parameters.msw`.

```ts run
// A story is data plus render; a "test" just walks every story.
type Story = { name: string; args: { label: string; disabled?: boolean } };
const stories: Story[] = [{ name: "Primary", args: { label: "Pay" } }, { name: "Disabled", args: { label: "", disabled: true } }];
const render = (a: Story["args"]) => { if (!a.label) throw new Error("button needs a label"); return `<button>${a.label}</button>`; };
for (const s of stories) {
  try { console.log(`PASS ${s.name} ${render(s.args)}`); }
  catch (e) { console.log(`FAIL ${s.name}: ${(e as Error).message}`); }
}
```

## Exercise: smoke-test all stories

Count how many stories render without throwing. Print `passed/total`.

```ts exercise id=stories
const stories = [{ label: "A" }, { label: "" }, { label: "C" }];
const render = (a: { label: string }) => { if (!a.label) throw new Error("x"); return a.label; };
// TODO
```

```text expect id=stories
2/3
```

```ts solution id=stories
const stories = [{ label: "A" }, { label: "" }, { label: "C" }];
const render = (a: { label: string }) => { if (!a.label) throw new Error("x"); return a.label; };
let ok = 0;
for (const s of stories) { try { render(s); ok++; } catch { /* failed */ } }
console.log(`${ok}/${stories.length}`);
```

## Interview check

**Q: Why use Storybook for tests?**
> Stories are ready-made states, so rendering, interaction, accessibility and visual checks reuse them, in a real browser.

**Q: What is a `play` function?**
> Code that runs after a story renders, driving interactions and assertions.

**Q: Storybook test versus RTL?**
> Storybook runs in a real browser and gives a visual debug UI. RTL in jsdom is lighter and faster. Pick per the need, avoid testing everything twice.

**Q: How do you mock APIs in stories?**
> With msw-storybook-addon handlers per story.

**Q: How do you avoid stale stories?**
> Run them all as tests in CI, so a broken story fails the build.
