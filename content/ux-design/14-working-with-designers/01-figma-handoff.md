---
title: Figma handoff
description: What to read in Figma, Dev Mode, variables, and closing the gap.
minutes: 12
objectives:
  - Read auto layout, variants and variables as code
  - Run a handoff checklist
  - Use design QA
---

## Explain it like I'm 10

Figma is the tool many designers use to create screens. Handoff is when developers take a design and build it. This lesson covers what to read in Figma, its Dev Mode for developers, variables that match design tokens, and how to close gaps between the design and the code.

It is like building a model from a set of plans. You read the measurements, colours and materials. If a measurement is missing or odd, you ask the designer rather than guess. Using the same names for colours in the plan and in your workshop avoids mix-ups.

Tiny example: a button in Figma uses spacing 16 and colour variable "action". In code you use the spacing token 16 and the colour token color-action, not a typed hex code. Auto layout in Figma maps closely to CSS flexbox.

Words to know:
- Figma: a design tool for creating interfaces.
- Handoff: passing a design to developers to build.
- Dev Mode: a Figma view made for developers.
- Variable: a named value in Figma, like a token.
- Auto layout: Figma's way of stacking and spacing elements.
- Flexbox: a CSS layout system for rows and columns.
- Design drift: the build slowly differing from the design.

## Mapping

| Figma | Code |
|---|---|
| Auto layout | Flexbox with gap and padding |
| Fill and hug | `flex: 1` and `fit-content` |
| Component properties | Props |
| Variants | A `variant` union |
| Variables and modes | Tokens and themes |
| Constraints | Responsive behaviour hints |

**Dev Mode** offers inspect and code snippets; ignore generated CSS as production code, and use it to read values. **Code Connect** maps Figma components to real snippets. MCP-based tools can pass design context to coding agents, and they need review like any generated code.

**Handoff checklist**: all states, responsive widths, long text and localisation, empty and error, focus order, accessible names, motion specs, tokens over raw values, analytics events.

**Design QA**: designers review in a preview environment, with Storybook and visual regression to hold the line. Agree tolerance: pixel perfect is less useful than token correct.

```js run
const required = ["default", "hover", "focus", "disabled", "loading", "error"];
const provided = ["default", "hover", "disabled"];
console.log("missing:", required.filter(s => !provided.includes(s)).join(", "));
```

```tsx
// Auto layout: horizontal, gap 8, padding 12/16, hug contents
export default function App() {
  return <div style={{ display: "inline-flex", gap: 8, padding: "12px 16px", border: "1px solid #ccc", borderRadius: 8 }}><span>Icon</span><span>Label</span></div>;
}
```

## Exercise

```js exercise id=raw
// Audit a spec: find raw values not in the token list.
const tokens = new Set(["8px", "16px", "#be123c"]);
function raw(spec) {
  return [];
}
console.log(raw({ padding: "16px", gap: "13px", color: "#be123c", border: "#abc" }).join(" "));
```

```text expect id=raw
gap=13px border=#abc
```

```js solution id=raw
const tokens = new Set(["8px", "16px", "#be123c"]);
function raw(spec) {
  return Object.entries(spec).filter(([, v]) => !tokens.has(v)).map(([k, v]) => `${k}=${v}`);
}
console.log(raw({ padding: "16px", gap: "13px", color: "#be123c", border: "#abc" }).join(" "));
```

## Interview check

**Q: Why not paste Figma's CSS?**

> It reflects one frame at one size, and lacks semantics, states, your components and responsive logic, even when it uses flex.

**Q: Auto layout in code?**

> Flexbox with gap and padding.

**Q: What is usually missing from a handoff?**

> States, long content, focus order, responsive behaviour.

**Q: Design and code drifted. Now what?**

> Tokens as a shared source, audit, and treat code as truth for what exists.

**Q: What is design QA?**

> A designer's review of a built preview before merge.

