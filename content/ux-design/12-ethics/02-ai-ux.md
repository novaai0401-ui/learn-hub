---
title: Designing AI features
description: Uncertainty, trust calibration, human control and review of AI-generated UI.
minutes: 13
objectives:
  - Design for probabilistic output and calibrated trust
  - Keep people in control of consequential actions
  - Review AI-generated UI against a real standard
---

## Explain it like I'm 10

AI features can be wrong and sound sure of themselves. Designing them means showing uncertainty, helping people trust them the right amount, keeping humans in control, and making streamed answers accessible. Interfaces drafted by AI also need careful review.

It is like a new helper in a library. They are often right but sometimes guess. A good helper says "I think it is on shelf 3, but please check", lets you choose, and never takes your books home without asking.

Tiny example: an AI drafts an email reply. Show "Draft, please review" and an Edit button, not a Send button that sends at once. For a streaming answer, announce it to screen readers when done, not word by word. Low-autonomy features suggest; high-autonomy ones act, so they need more checks and an undo.

Words to know:
- AI feature: a product feature powered by an AI model.
- Uncertainty: not being sure the answer is right.
- Trust calibration: helping users trust AI as much as it deserves.
- Human control: users can review, change or stop AI actions.
- Autonomy: how much the AI does without asking.
- Streaming: showing an answer word by word as it is generated.
- Hallucination: an AI stating something false as fact.

## What changes

A classic control is deterministic: same input, same result. An AI feature can be wrong in new ways, and confidently. Design for three
risks. **Overtrust** (automation bias): people accept wrong output. **Undertrust**: they abandon something useful after one bad result. **Opacity**:
they cannot tell why it answered as it did.

The aim is **calibrated trust**, not maximum trust. Microsoft's *Guidelines for Human-AI Interaction* (Amershi and colleagues, CHI 2019) and
Google's *People + AI Guidebook* are the standard references.

| Need | Pattern |
|---|---|
| Set expectations | Say what it can and cannot do, at the point of use |
| Show the source | Citations a person can open and check |
| Allow correction | Edit, retry, thumbs with a reason |
| Control action | Preview and confirm before anything irreversible |
| Handle failure | A manual path always remains |
| Show latency | Stream tokens, with a stop button |
| Respect data | State what is stored, and offer a real opt-out |

Stating a percentage is usually a poor way to show confidence: most people misread it, and models are often poorly calibrated. Prefer citations
and clear "I'm not sure" states.

## Scale of autonomy

Raise the stakes, and lower the autonomy: **suggest**, **draft for review**, **act with undo**, **act alone**. Sending money or deleting data
should never sit at the last level without explicit consent. Treat text the model read from a page as untrusted, since prompt injection turns
a helpful action into an attacker's action.

## Streaming accessibly

A live region that re-announces each token is unusable with a screen reader. Announce status ("Generating", then "Response ready"), then let the
person read. Honour reduced motion for typing effects, and keep focus stable.

```js run
const level = risk => ["suggest", "draft for review", "act with undo", "confirm every action"][risk];
for (const [task, risk] of [["autocomplete", 0], ["email reply", 1], ["archive mail", 2], ["pay invoice", 3]]) console.log(task.padEnd(13), level(risk));
```

## Reviewing AI-generated UI

Generated UI looks finished and is often thin: `div` buttons, no focus states, invented tokens, missing empty and error states. Apply the same gate as
human code: design tokens only, system components, axe plus a keyboard pass, and the full state checklist. WCAG does not change because a model wrote the markup.

## Exercise

```js exercise id=gate
// Require approval when an action is irreversible, or the source content is untrusted and the action writes.
function needsApproval(a) {
  return false;
}
console.log(needsApproval({ reversible: false, writes: true, trusted: true }));
console.log(needsApproval({ reversible: true, writes: true, trusted: false }));
console.log(needsApproval({ reversible: true, writes: false, trusted: false }));
```

```text expect id=gate
true
true
false
```

```js solution id=gate
function needsApproval(a) {
  return !a.reversible || (a.writes && !a.trusted);
}
console.log(needsApproval({ reversible: false, writes: true, trusted: true }));
console.log(needsApproval({ reversible: true, writes: true, trusted: false }));
console.log(needsApproval({ reversible: true, writes: false, trusted: false }));
```

## Interview check

**Q: How do you design for a model that is sometimes wrong?**

> Aim for calibrated trust: set expectations, show sources, make correction easy, and keep a manual path. Scale autonomy down as stakes rise.

**Q: Show a confidence percentage?**

> Usually not. People misread it and it is often uncalibrated. Citations and explicit uncertainty states work better.

**Q: How do you measure an AI feature?**

> Task success and time, the acceptance and edit rate of suggestions, correction rate, and guardrails such as harmful output and trust drop-off. Raw usage alone can hide overtrust.

**Q: What breaks when you stream text?**

> Live regions spam screen readers and motion can distract. Announce state changes only, offer stop, and keep focus stable.

**Q: Engineers paste AI-generated components. Your policy?**

> Same bar as any code: tokens, system components, states, axe and keyboard tests in CI, with human review.
