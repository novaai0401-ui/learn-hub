---
title: WCAG 2.2
description: POUR, conformance levels, what 2.2 added, and how audits work.
minutes: 14
objectives:
  - Explain POUR and levels A, AA and AAA
  - List the nine new WCAG 2.2 criteria
  - Plan testing beyond automated scanners
---

## Explain it like I'm 10

WCAG, the Web Content Accessibility Guidelines, is the main standard for making websites usable by disabled people. It is built on four ideas: perceivable, operable, understandable and robust. It has levels A, AA and AAA, and version 2.2 added new checks.

It is like a building code for ramps, lifts, signs and handrails, but for websites. A building must meet a certain level to pass inspection, and most laws ask for the middle level.

Tiny example: an image needs text describing it, which is perceivable. Everything must work with a keyboard, which is operable. Error messages must be clear, which is understandable. Code must work with screen readers, which is robust. WCAG 2.2 added things like minimum target sizes and not hiding the focused item.

Words to know:
- WCAG: the main web accessibility guidelines.
- POUR: perceivable, operable, understandable, robust.
- Success criterion: one testable rule.
- Conformance level: A, AA or AAA, from basic to strictest.
- Audit: a careful check of a site against the rules.
- Assistive technology: tools like screen readers and switches.
- Screen reader: software that reads the screen aloud.

## Structure

WCAG has four principles (**POUR**): perceivable, operable, understandable, robust. Under them sit guidelines, then testable success
criteria at levels A, AA and AAA. AA is the usual legal target. WCAG 2.2 became a W3C Recommendation in October 2023 and
removed 4.1.1 Parsing as obsolete. The current edition is dated 12 December 2024, and the 2023 text is also ISO/IEC 40500:2025. WCAG 3 remains a draft.

Law varies by place: the European Accessibility Act applied from 28 June 2025. In the US, the ADA drives litigation, and the 2024 Title II rule for state and local government names WCAG 2.1 AA, with DOJ moving the first compliance date to April 2027 in an April 2026 interim rule. In India the RPwD Act applies. Laws often cite an older WCAG version, so check counsel rather than memory.

## New in 2.2

| SC | Level | Requirement |
|---|---|---|
| 2.4.11 Focus Not Obscured (Minimum) | AA | Focused item is not entirely hidden by author content such as sticky headers |
| 2.4.12 Focus Not Obscured (Enhanced) | AAA | No part is hidden |
| 2.4.13 Focus Appearance | AAA | Indicator size and contrast minimums |
| 2.5.7 Dragging Movements | AA | A single-pointer alternative to dragging |
| 2.5.8 Target Size (Minimum) | AA | 24 by 24 CSS px, with exceptions |
| 3.2.6 Consistent Help | A | Repeated help mechanisms stay in the same relative order |
| 3.3.7 Redundant Entry | A | Auto-populate or offer for selection what was entered in the process, except if essential, for security, or no longer valid |
| 3.3.8 Accessible Authentication (Minimum) | AA | No cognitive test unless there is an alternative or an assisting mechanism (paste, password managers); object recognition and personal content are excepted |
| 3.3.9 Accessible Authentication (Enhanced) | AAA | Removes the object recognition and personal content exceptions |

## Testing

Automated tools such as axe find a minority of problems: figures vary by method, commonly 30 to 40% of criteria, with vendors reporting more by issue volume. Add keyboard-only passes, screen reader testing
(NVDA with Firefox or Chrome, JAWS, VoiceOver), 200% and 400% zoom, and testing with disabled users. Shift left: lint, axe in CI, Storybook checks.
Overlay widgets do not make a site compliant.

```js run
const sc = [["2.4.11", "AA"], ["2.4.12", "AAA"], ["2.4.13", "AAA"], ["2.5.7", "AA"], ["2.5.8", "AA"], ["3.2.6", "A"], ["3.3.7", "A"], ["3.3.8", "AA"], ["3.3.9", "AAA"]];
const count = {};
for (const [, l] of sc) count[l] = (count[l] ?? 0) + 1;
console.log("A", count.A, "AA", count.AA, "AAA", count.AAA);
```

## Exercise

```js exercise id=levels
// A site targeting AA must meet A and AA criteria. Return ids required from the list.
const list = [["2.4.12", "AAA"], ["2.5.8", "AA"], ["3.2.6", "A"]];
function required(l) {
  return [];
}
console.log(required(list).join(" "));
```

```text expect id=levels
2.5.8 3.2.6
```

```js solution id=levels
const list = [["2.4.12", "AAA"], ["2.5.8", "AA"], ["3.2.6", "A"]];
function required(l) {
  return l.filter(([, v]) => v !== "AAA").map(([id]) => id);
}
console.log(required(list).join(" "));
```

## Interview check

**Q: What does POUR stand for?**

> Perceivable, operable, understandable, robust.

**Q: What did WCAG 2.2 add and remove?**

> Nine criteria on focus, targets, dragging, help, re-entry, and authentication. Removed 4.1.1 Parsing.

**Q: Automated checks say 100. Accessible?**

> No. They cannot judge meaning, order, or task flow. Manual and AT testing is essential.

**Q: How do you make accessibility stick in a team?**

> Definition of done, CI checks, accessible system components, training, AT users in research.

**Q: What does 3.3.8 mean for login?**

> Do not block paste or password managers, and offer an alternative to memory or puzzles. At AA, object-recognition CAPTCHAs remain allowed; 3.3.9 at AAA removes that.

