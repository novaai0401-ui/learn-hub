---
title: Code review practice
description: What to look for, comment craft, PR size, and leading review culture.
minutes: 10
objectives:
  - Prioritise review attention
  - Write comments that lead to action
  - Keep reviews quick
---

## Explain it like I'm 10

Code review is when teammates read a change before it is merged, to catch problems and share knowledge. Good review asks "does this make the code better overall?", not "is it perfect?", and gives clear, kind, specific comments that say how important each one is.

Think of a friend proofreading your essay. Helpful: "this paragraph contradicts your conclusion, must fix". Less helpful: "I'd have used a different word" with no sign that it is optional.

Tiny example: a 50-line change gets reviewed in an hour with useful comments. A 2,000-line change sits for days and gets "looks good to me". Small changes get better reviews.

Words to know:
- **Pull request (PR)**: a proposed change waiting for review.
- **Standard**: the bar for approving, usually "improves the codebase".
- **Severity**: how important a comment is, from blocker to nit.
- **Nit**: a tiny, optional suggestion.
- **Turnaround**: how quickly a reviewer responds.

## Standard

Google's published guidance says to favour approving a change once it definitely improves overall code health, rather than waiting for perfection. Reviews have two failure modes: rubber stamps and endless gatekeeping.

**Order of attention:** design and fit, correctness and edge cases, security and data, tests, naming and complexity, and only then taste. Tools handle formatting.

## Comment craft

- Critique code, not people.
- Say why, and propose an option.
- Label severity: `blocker:`, `nit:`, `question:`, `suggestion:`. These are a house style. The Conventional Comments format is a published variant, with labels such as `issue:` and `nitpick:` and decorations such as `(blocking)`.
- Ask real questions. Praise what is good.
- Move long threads to a short call, and record the outcome.

| Weak | Better |
|---|---|
| "This is wrong." | "blocker: two tabs can both pass this check, then double-charge. An idempotency key would close it." |
| "Why did you do this?" | "question: is this retry safe for non-idempotent POST?" |

## Size and speed

Small PRs get real review. Stacked PRs split large work. Respond within a business day, as slow review encourages big batches.

```typescript run
type Pr = { lines: number; hoursWaiting: number };
const flag = (p: Pr) => [p.lines > 400 ? "split" : "", p.hoursWaiting > 24 ? "stale" : ""].filter(Boolean).join("+") || "ok";
console.log([{ lines: 900, hoursWaiting: 2 }, { lines: 50, hoursWaiting: 30 }, { lines: 80, hoursWaiting: 1 }].map(flag).join(" "));
```

## Exercise: severity triage

Sort comments so that `blocker` comes first, then `question`, then `nit`, keeping the original order within a level.

```typescript exercise id=triage
const comments = ["nit: spacing", "blocker: race", "question: retry?", "blocker: authz"];
function triage(cs: string[]): string[] {
  return cs; // TODO
}
console.log(triage(comments).join(" | "));
```

```text expect id=triage
blocker: race | blocker: authz | question: retry? | nit: spacing
```

```typescript solution id=triage
const comments = ["nit: spacing", "blocker: race", "question: retry?", "blocker: authz"];
const ORDER = ["blocker", "question", "nit"];
const rank = (comment: string) => ORDER.indexOf(comment.split(":")[0]);
function triage(cs: string[]): string[] {
  return [...cs].sort((a, b) => rank(a) - rank(b));
}
console.log(triage(comments).join(" | "));
```

## Interview check

**Q: What do you look at first?**
> Whether the change should exist and fits the design, then correctness and security, then tests, then readability.

**Q: When do you approve an imperfect PR?**
> When it clearly improves health and remaining points are minor; leave nits as non-blocking.

**Q: How do you handle a disagreement?**
> Go to data and principles, talk synchronously, and use the style guide or a tech lead tie-break. Record the decision.

**Q: How do you review a 3000-line PR?**
> Ask to split it. If that's impossible, review design first and walk through with the author.

**Q: How should reviews handle AI-generated code?**
> Same standard, with more scrutiny on invented APIs, shallow tests, and duplicated logic. The author owns it.
