---
title: Gestalt principles
description: How perception groups things, which cues win when they conflict, and how to make visual grouping real for assistive technology.
minutes: 16
objectives:
  - Name each Gestalt principle with a UI use and its origin
  - Predict which grouping cue wins when cues conflict
  - Fix a layout using proximity and spacing tokens
  - Carry visual grouping into semantics, so it survives without vision
---

## Explain it like I'm 10

Gestalt principles describe how our eyes group things automatically. Things close together, looking alike, or inside the same box seem to belong together. Designers use this to show structure without words. The grouping must also exist in the code, so screen reader users get it too.

It is like seating at a party. Guests sitting close together look like friends. Everyone in red shirts looks like a team. A rug under one group makes them look like one circle.

Tiny example: a form has a label 8 pixels above its box and 32 pixels below the previous box. The label clearly belongs to the box below. If the gaps were equal, people would not know which box it labels. In code, a fieldset with a legend groups related fields for screen readers.

Words to know:
- Gestalt: a school of psychology about how we see wholes.
- Proximity: close things seem related.
- Similarity: things that look alike seem related.
- Common region: things inside a shared border seem related.
- Continuity: we follow smooth lines and paths.
- Closure: we fill in gaps to see whole shapes.
- Assistive technology: tools like screen readers that help disabled users.
- Design token: a named design value, like a spacing size.

## Where this comes from

Gestalt psychology began in Germany around 1910 to 1923 with Wertheimer, Koffka and Köhler. Their claim: we perceive
organised wholes before parts. You do not assemble a form from pixels and then decide what belongs together; grouping
happens early and without effort. That is why grouping faults cannot be fixed with a caption. Two later additions matter
in UI: **common region** (Palmer, 1992) and **uniform connectedness** (Palmer and Rock, 1994).

## The principles

| Principle | Statement | UI use | Failure in the wild |
|---|---|---|---|
| Proximity | Near things group | Label close to its input | Label equidistant from two fields |
| Similarity | Alike things group | All links share a colour | Bold text that looks clickable |
| Common region | Things in a boundary group | Cards, table rows | A card around unrelated content |
| Uniform connectedness | Connected things group | Stepper lines, tree lines | A divider that cuts through a group |
| Continuity | Eyes follow lines and curves | Aligned columns, carousels | Misaligned field edges |
| Closure | Mind completes shapes | Icons, a card cut at the edge | Content cut so it seems complete, hiding more |
| Figure-ground | Foreground separates from background | Modal with scrim | Text on a busy photo |
| Common fate | Things moving together group | Selected items dragged together | Unrelated staggered animation |
| Symmetry and Prägnanz | We prefer the simplest, stable reading | Balanced layouts, simple icons | Fussy icons that read as noise |

## When cues conflict

Interviewers push on this, because real layouts mix cues. There is no fixed ranking; strength depends on how large each
cue is. Useful working results:

- **Connection and enclosure are strong.** Uniform connectedness tends to beat proximity and similarity in Palmer and Rock's
  work, and a boundary can override proximity. So a card border can pull apart two items that sit close.
- **Proximity usually beats similarity** at typical UI spacing. Two blue links in different clusters read by cluster.
- **Common fate is strong in the moment.** Motion can regroup a static layout briefly.

Practical result: use the weakest cue that does the job. If spacing groups a form, do not add boxes. Every card and divider adds
visual noise, and "card-in-card" layouts are usually a spacing problem.

## Spacing is meaning

Space inside a group should be clearly smaller than space between groups. The 2:1 test below is a rule of thumb, not a research
constant; it simply makes the difference obvious at a glance.

```html
<style>.f{margin-bottom:24px}.f label{display:block;margin-bottom:4px;font-weight:600}</style>
<div class="f"><label for="n">Name</label><input id="n"></div>
<div class="f"><label for="e">Email</label><input id="e"></div>
```

Try this mentally: set the label gap to 24px, and each label floats between two fields.

```js run
const pairs = [{ inner: 4, outer: 24 }, { inner: 16, outer: 16 }];
for (const p of pairs) console.log(`inner ${p.inner} outer ${p.outer}:`, p.inner * 2 <= p.outer ? "groups clearly" : "ambiguous");
```

## Grouping must also exist in the code

Gestalt describes **visual** perception. A blind user gets none of it, and a screen magnifier user sees only a slice, so distant
related items lose their proximity. WCAG 1.3.1 Info and Relationships says relationships shown visually must be programmatically
available. Translate each cue:

| Visual cue | Semantic equivalent |
|---|---|
| Fields grouped by space | `<fieldset>` and `<legend>` |
| Label next to input | `<label for>` |
| Card of related content | `<section>` or `<article>` with a heading |
| Items in a list | `<ul>` and `<li>`, which announce a count |
| Stepper | Ordered list, `aria-current="step"` |
| Error near a field | `aria-describedby` |

```html
<fieldset>
  <legend>Delivery address</legend>
  <label for="city">City</label> <input id="city" autocomplete="address-level2">
  <label for="pin">PIN code</label> <input id="pin" autocomplete="postal-code" inputmode="numeric">
</fieldset>
```

Reading order is a related trap: continuity in a CSS grid can suggest an order the DOM does not have (SC 1.3.2, 2.4.3).

## From principle to tokens

Name spacing by relationship, so grouping is encoded and not re-decided on each screen: `space.inside-group`, `space.between-groups`,
`space.between-sections`. Random one-off margins destroy grouping faster than any other fault. In review, run a squint test, then
ask "what would change if I removed this border?"

## Exercises

```js exercise id=prox
// A group reads clearly when outer spacing is at least twice the inner.
function clear(inner, outer) {
  return false;
}
console.log(clear(8, 24), clear(12, 16));
```

```text expect id=prox
true false
```

```js solution id=prox
function clear(inner, outer) {
  return outer >= inner * 2;
}
console.log(clear(8, 24), clear(12, 16));
```

```js exercise id=groups
// gaps[i] is the vertical gap between item i and item i+1. A gap above t starts a new group.
// Return the size of each perceived group.
function groups(gaps, t) {
  return [];
}
console.log(groups([4, 24, 4, 24, 4], 12).join(" "));
console.log(groups([4, 4, 4, 24, 8], 12).join(" "));
```

```text expect id=groups
2 2 2
4 2
```

```js solution id=groups
function groups(gaps, t) {
  const out = [1];
  for (const g of gaps) {
    if (g > t) out.push(1);
    else out[out.length - 1]++;
  }
  return out;
}
console.log(groups([4, 24, 4, 24, 4], 12).join(" "));
console.log(groups([4, 4, 4, 24, 8], 12).join(" "));
```

## Interview check

**Q: Which Gestalt principle does a form label use, and what breaks it?**

> Proximity. An equal gap above and below makes it ambiguous which field the label names. Keep the label gap well under the field-to-field gap, and tie it in code with `label for`, since proximity means nothing to a screen reader.

**Q: Proximity and similarity conflict. Which wins?**

> It depends on the strength of each cue, though proximity usually overrides similarity at normal UI spacing. Enclosure and connection are stronger still, so a border can split items that sit close together.

**Q: A designer adds borders round everything. What do you say?**

> Use the weakest cue that works. Spacing can often do the grouping alone. Each border adds noise, and nested cards usually signal a spacing or hierarchy problem. I would try removing them and running a squint test.

**Q: Does Gestalt apply to a screen reader user?**

> No, it is visual. WCAG 1.3.1 needs the relationship in code: fieldset and legend, lists, headings. Magnifier users also lose proximity when related items sit far apart, so keep them close and in reading order.

**Q: How does this inform code at scale?**

> Spacing tokens named by relationship, such as inside-group and between-groups, so a team encodes grouping once. One-off margins are how consistency decays.
