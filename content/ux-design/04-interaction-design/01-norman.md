---
title: Norman's principles
description: Affordances, signifiers, mapping, constraints, feedback and the conceptual model, plus the two gulfs.
minutes: 12
objectives:
  - Define each Norman principle with a web example
  - Separate affordance from signifier
  - Explain the gulfs of execution and evaluation
---

## Explain it like I'm 10

Don Norman wrote down basic rules for designing things people can use without instructions. Things should show what you can do with them, make the link between controls and results obvious, prevent wrong actions, and give feedback when you act.

It is like a door. A flat plate says "push". A handle says "pull". If a door has a handle but you must push, people get it wrong; that is a bad signifier. And a light switch next to the right lamp is good mapping.

Tiny example: a cooker with four burners in a square but knobs in a line confuses people. Placing knobs in the same square layout as the burners fixes the mapping. A button that changes to "Saved" gives feedback.

Words to know:
- Affordance: what actions an object makes possible.
- Signifier: a visible clue showing what to do.
- Mapping: the link between controls and their effects.
- Constraint: a limit that prevents wrong actions.
- Feedback: a response that shows what happened.
- Conceptual model: the user's understanding of how it works.
- Gulf of execution and evaluation: the gaps in knowing how to act, and knowing what happened.

## The vocabulary

From Don Norman's *The Design of Everyday Things*:

| Principle | Meaning | Web example |
|---|---|---|
| Discoverability | Can I work out what is possible | Visible actions, not hover-only |
| Affordance | A relationship: what the object permits for this user | A `<button>` can be pressed |
| Signifier | A perceivable clue of where to act | Button styling, underlines, a drag handle |
| Mapping | Controls relate to effects | Volume slider moves right for louder |
| Constraints | Limit wrong actions | Disabled dates, an input mask |
| Feedback | Result is communicated | Pressed state, toast, spinner |
| Conceptual model | User's explanation of how it works | Folders, a cart |

Norman added **signifiers** because designers misused affordance. A flat-design link with no underline still
affords clicking, yet it lost its signifier. That is a real bug type.

## Two gulfs and seven stages

**Gulf of execution**: how do I do it? **Gulf of evaluation**: did it work? Norman's seven stages of action are
goal, plan, specify, perform, perceive, interpret, compare. Signifiers and mapping bridge execution, and feedback bridges evaluation.

Errors split into **slips** (right plan, wrong action) and **mistakes** (wrong plan). Slips need better
constraints and undo; mistakes need better conceptual models.

```js run
const cases = [["Clicked Delete next to Save by accident", "slip"], ["Thought Archive removed the file for good", "mistake"]];
const fix = { slip: "constraint or undo", mistake: "clearer conceptual model" };
for (const [c, t] of cases) console.log(`${t}: ${c} -> ${fix[t]}`);
```

The clearest live demo is a fake button. It has the signifier and lacks keyboard affordance. Paste this block into a page and tab through it.

```html
<div onclick="alert('div')" style="display:inline-block;padding:8px 16px;background:#be123c;color:#fff">Div "button"</div>
<button onclick="alert('button')" style="padding:8px 16px">Real button</button>
```

## Exercise

```js exercise id=gulf
// Which gulf does each complaint describe? "execution" or "evaluation".
function gulf(s) {
  return "";
}
console.log(gulf("I can't find how to share"));
console.log(gulf("I clicked save but nothing showed"));
```

```text expect id=gulf
execution
evaluation
```

```js solution id=gulf
function gulf(s) {
  return /nothing showed|did it work/.test(s) ? "evaluation" : "execution";
}
console.log(gulf("I can't find how to share"));
console.log(gulf("I clicked save but nothing showed"));
```

## Interview check

**Q: Affordance versus signifier?**

> Affordance is what is possible; signifier is the perceivable hint. Hidden gestures afford without signifying.

**Q: Slip versus mistake?**

> Slip is execution of a correct plan gone wrong. Mistake is a wrong plan. They need different fixes.

**Q: Example of poor mapping?**

> A stove with four burners and four knobs in a row. On the web, a sort arrow pointing the opposite way from the order.

**Q: How do constraints differ from validation?**

> Constraints prevent an error; validation reports it. Prefer prevention.

**Q: Why does a div button fail?**

> It looks pressable yet has no focus, role or key handling, so the affordance exists only for mouse users.

