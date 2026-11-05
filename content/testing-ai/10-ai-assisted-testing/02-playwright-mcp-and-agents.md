---
title: Playwright MCP and test agents
description: "Accessibility snapshots versus pixels, Playwright's planner, generator and healer, and an MCP-style simulated loop."
minutes: 14
objectives:
  - Explain Playwright MCP's snapshot model
  - Describe the three test agents
  - Decide between MCP and CLI for agents
---

## Explain it like I'm 10

Playwright is a tool that drives a web browser for tests. Playwright MCP lets an AI agent use it, by reading a structured list of what is on the page rather than a picture. Playwright also has helper agents that plan tests, write them, and repair broken ones.

It is like guiding a friend round a building with a floor plan instead of a blurry photo. The plan says "door: Exit, button: Lift", so they know exactly what to press. One helper plans the tour, one writes the directions, and one fixes the directions when a door moves.

Tiny example: the page list says "button, name Sign in, ref e5". The agent clicks e5 by its role and name. Later the healer changes a test, and you review its change to make sure it did not just remove the check.

Words to know:
- Playwright: a library that controls browsers for testing.
- MCP: a standard way to give AI agents tools.
- Accessibility snapshot: a structured list of page elements with their roles and names.
- Role: what kind of element something is, like button or link.
- Planner, generator, healer: agents that plan tests, write them, and repair them.
- Diff: the list of changes made to a file.

> **Status: emerging.** Playwright MCP and test agents ship in real tools, but independent evidence on their results is thin. The deterministic Playwright test is the established part.

## Playwright MCP

```json
{ "mcpServers": { "playwright": { "command": "npx", "args": ["@playwright/mcp@latest"] } } }
```

```bash
claude mcp add playwright npx @playwright/mcp@latest
```

It gives a model browser tools (`browser_navigate`, `browser_snapshot`, `browser_click`, `browser_type`, `browser_fill_form`, `browser_wait_for`, `browser_network_requests`). The important design choice is **the accessibility tree, not pixels**: the model reads a structured snapshot with element refs, so no vision model is needed. Coordinate tools are opt-in with `--caps=vision`.

The README itself notes coding agents increasingly prefer the Playwright CLI with skills, as it spends fewer tokens, while MCP suits loops that need persistent browser state and rich page introspection, such as exploratory work and self-healing.

## Test agents

```bash
npx playwright init-agents --loop=claude      # also vscode, codex, opencode
```

| Agent | Input | Output |
|---|---|---|
| Planner | Request, seed test, optional PRD | Markdown plan in `specs/` |
| Generator | Plan | Tests in `tests/`, checking selectors against the live app |
| Healer | Failing test | Patch, re-run until pass or guardrails stop it |

The docs note a healer may skip a test when it believes the feature is broken. Review that: a skip turns a real bug into green. Regenerate the definitions when you upgrade Playwright.

## The loop, simulated

```python run
PAGE = {"e1": ("textbox", "Email"), "e2": ("textbox", "Password"), "e3": ("button", "Sign in")}

def snapshot():
    return "\n".join(f"- {r} \"{n}\" [ref={i}]" for i, (r, n) in PAGE.items())

STATE = {}

def click(ref):
    if PAGE[ref][1] == "Sign in" and STATE.get("e1"):
        return "navigated: /dashboard"
    return "no change"

def scripted_model(snap, step):
    if step == 0:
        ref = [l.split("ref=")[1][:-1] for l in snap.splitlines() if '"Email"' in l][0]
        return ("type", ref, "a@test.dev")
    ref = [l.split("ref=")[1][:-1] for l in snap.splitlines() if '"Sign in"' in l][0]
    return ("click", ref, None)

print(snapshot())
for step in range(2):
    act, ref, val = scripted_model(snapshot(), step)
    if act == "type":
        STATE[ref] = val
        print("typed into", ref)
    else:
        print(click(ref))
```

Note the output of the agent run should be a **deterministic Playwright test**, committed and run in CI without a model. Using an LLM to explore and author, then running plain code, gets you speed without flakiness or per-run cost.

```ts
import { test, expect } from '@playwright/test';

test('sign in', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Email' }).fill('a@test.dev');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/dashboard/);
});
```

Security: a browsing agent reads untrusted pages, so injection applies. Use test accounts and test environments only, with no real credentials.

## Exercise: ref by role and name

```python exercise id=refs
# Parse lines such as: - button "Sign in" [ref=e3]
# Return the ref for a role and name, or None. If the name is ambiguous (several matches),
# return "ambiguous".
import re

SNAP = '''- textbox "Email" [ref=e1]
- button "Sign in" [ref=e3]
- button "Help" [ref=e4]
- button "Help" [ref=e5]'''

def find(snap, role, name):
    return None  # TODO

print(find(SNAP, "button", "Sign in"))
print(find(SNAP, "button", "Help"))
print(find(SNAP, "link", "Home"))
```
```python solution id=refs
import re

SNAP = '''- textbox "Email" [ref=e1]
- button "Sign in" [ref=e3]
- button "Help" [ref=e4]
- button "Help" [ref=e5]'''

def find(snap, role, name):
    rows = re.findall(r'- (\w+) "([^"]*)" \[ref=(\w+)\]', snap)
    hits = [ref for r, n, ref in rows if r == role and n == name]
    if not hits:
        return None
    return hits[0] if len(hits) == 1 else "ambiguous"

print(find(SNAP, "button", "Sign in"))
print(find(SNAP, "button", "Help"))
print(find(SNAP, "link", "Home"))
```
```text expect id=refs
e3
ambiguous
None
```

## Exercise: review a healer's diff

```python exercise id=heal
# Lines start with + or -. Return "review:skip" if an added line has test.skip or
# test.fixme; else "review:assert" if a removed line has expect(; else "locator-only".
def review(diff):
    return ""  # TODO

print(review("+ test.skip('checkout', async () => {"))
print(review("- await expect(total).toHaveText('$90');\n+ await expect(total).toBeVisible();"))
print(review("- page.getByTestId('buy')\n+ page.getByRole('button', { name: 'Buy' })"))
```
```python solution id=heal
def review(diff):
    lines = diff.splitlines()
    if any(l.startswith("+") and ("test.skip" in l or "test.fixme" in l) for l in lines):
        return "review:skip"
    if any(l.startswith("-") and "expect(" in l for l in lines):
        return "review:assert"
    return "locator-only"

print(review("+ test.skip('checkout', async () => {"))
print(review("- await expect(total).toHaveText('$90');\n+ await expect(total).toBeVisible();"))
print(review("- page.getByTestId('buy')\n+ page.getByRole('button', { name: 'Buy' })"))
```
```text expect id=heal
review:skip
review:assert
locator-only
```

## Interview check

**Q: Why accessibility snapshots rather than screenshots?**
> They are structured, smaller, deterministic and need no vision model. They also encourage accessible selectors. Canvas and purely visual issues still need screenshots.

**Q: Name Playwright's three agents.**
> Planner writes a Markdown plan, generator writes tests and checks selectors live, healer repairs failing tests.

**Q: MCP or CLI for a coding agent?**
> Playwright's README says the CLI is more token efficient for coding agents, and MCP fits loops needing persistent state and introspection.

**Q: Should a model run in your CI tests?**
> Usually not. Use it to author and heal, commit deterministic tests, and run those.

**Q: What is the risk with the healer?**
> A heal may mask a real regression, for example by skipping or re-pointing a test. Heals need review.

