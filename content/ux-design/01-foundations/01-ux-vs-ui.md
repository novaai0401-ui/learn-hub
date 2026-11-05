---
title: UX versus UI
description: What user experience covers, how it differs from user interface, and why a front-end lead owns part of both.
minutes: 12
objectives:
  - Define UX, UI, usability and accessibility without blurring them
  - Use Garrett's five planes to locate a problem
  - Explain the front-end lead's share of UX
---

## Explain it like I'm 10

UI, the user interface, is what you see and touch: buttons, colours, screens. UX, the user experience, is the whole journey: whether the product helps you do what you came for, easily and without stress. A great-looking app can still be a bad experience.

It is like a restaurant. The UI is the menu design, the plates and the tables. The UX is everything: finding the place, getting a seat, ordering, the food, the bill, and whether you want to come back.

Tiny example: a beautiful booking app hides the "cancel" button three screens deep. The UI is pretty, but the UX is poor. Jesse James Garrett splits UX into five layers, from the business goal at the bottom to the visual surface on top.

Words to know:
- UX: user experience, how it feels to use a product from start to finish.
- UI: user interface, the visible parts you interact with.
- Garrett's five planes: strategy, scope, structure, skeleton and surface.
- Strategy: what users need and what the business wants.
- Scope: which features and content are included.
- Front-end lead: the engineer guiding how the interface is built.

> Blocks labelled `html`, `css` and `tsx` in this track are read-only examples. Copy them into a local file or sandbox to try them. `js` cells run directly.

## The distinction

**UX** is everything a person experiences while trying to get something done with your product: whether it
solves their problem, whether they can find it, how fast it feels, what happens when it fails, what the
support call is like. **UI** is the part they touch: screens, controls, type, colour, motion. UI is a subset of UX.
A beautiful checkout that rejects valid addresses has good UI and bad UX. An ugly internal tool that saves
an hour a day can have rough UI and good UX.

Related terms interviewers expect you to keep apart:

| Term | Meaning |
|---|---|
| Usability | ISO 9241-11: effectiveness, efficiency and satisfaction for specified users, goals and context |
| Accessibility | Usable by people with disabilities; a floor, measured against WCAG |
| Interaction design | How the product behaves over time in response to people |
| Information architecture | How content is organised, labelled and found |
| Service design | The whole service, including non-digital staff and processes |

Nielsen's five usability components are learnability, efficiency, memorability, errors, satisfaction.

## Garrett's five planes

Jesse James Garrett's *The Elements of User Experience* stacks decisions from abstract to concrete:

1. **Strategy**: user needs and business objectives
2. **Scope**: features and content requirements
3. **Structure**: interaction design and information architecture
4. **Skeleton**: interface, navigation and information design (wireframes)
5. **Surface**: visual design

The practical use: name the plane a complaint belongs to. "Make the button bigger" is a surface request;
often the real fault sits at structure, because the action is in the wrong place in the flow.

```js run
// Classify feedback by plane. The fix must happen at the plane that caused it, or lower-plane polish is wasted.
const planes = ["strategy", "scope", "structure", "skeleton", "surface"];
const feedback = [
  ["Nobody asked for this feature", "strategy"],
  ["We need bulk export too", "scope"],
  ["I can't work out which step comes next", "structure"],
  ["The filter is hidden under a menu", "skeleton"],
  ["The grey text is hard to read", "surface"],
];
for (const [text, plane] of feedback) console.log(`${planes.indexOf(plane) + 1} ${plane.padEnd(9)} ${text}`);
```

## What a front-end lead owns

Designers specify the intended experience; the shipped experience is what the code does. These UX outcomes
are decided largely in engineering: real latency, loading and error states, focus order, keyboard
behaviour, screen-reader semantics, layout shift, offline behaviour, input validation timing, and the
states a mock never showed. A lead's job is to raise those early, not to redraw screens.

A blunt interview line: *"The mock is a hypothesis about the happy path. I'm responsible for the other eleven states."*

## Exercise

```js exercise id=plane-index
// Return the plane number (1 strategy .. 5 surface) that is the root of each complaint tag.
const map = { "wrong-audience": "strategy", "missing-feature": "scope", "confusing-flow": "structure", "buried-control": "skeleton", "low-contrast": "surface" };
const planes = ["strategy", "scope", "structure", "skeleton", "surface"];
function planeOf(tag) {
  // TODO
  return 0;
}
console.log(["low-contrast", "confusing-flow", "wrong-audience"].map(planeOf).join(","));
```

```text expect id=plane-index
5,3,1
```

```js solution id=plane-index
const map = { "wrong-audience": "strategy", "missing-feature": "scope", "confusing-flow": "structure", "buried-control": "skeleton", "low-contrast": "surface" };
const planes = ["strategy", "scope", "structure", "skeleton", "surface"];
function planeOf(tag) {
  return planes.indexOf(map[tag]) + 1;
}
console.log(["low-contrast", "confusing-flow", "wrong-audience"].map(planeOf).join(","));
```

## Interview check

**Q: What is the difference between UX and UI?**

> UI is the interface surface; UX is the whole experience of reaching a goal, including usefulness, findability, speed, failure handling and support. UI is one contributor.

**Q: Usability versus accessibility?**

> Usability is how effectively, efficiently and satisfyingly specified users reach goals. Accessibility is whether disabled people can use it at all. A product can pass WCAG and still be unusable, and the reverse.

**Q: A stakeholder says "make the button bigger". What do you do?**

> Ask what behaviour they are seeing. Check the data or watch a session. The button may be invisible because of flow or placement, which is a structure problem, and size will not fix it.

**Q: Why should an engineer care about UX?**

> Most of the unspecified experience is decided in code: latency, states, focus, errors. Those decisions get made by default if nobody makes them deliberately.

**Q: Give a case of good UI and bad UX.**

> A polished sign-up with a modal that blocks the page and destroys input on a validation failure. Looks great, loses users.

