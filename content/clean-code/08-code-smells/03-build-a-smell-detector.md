---
title: Build a smell detector
description: Tokens and syntax trees rather than regex, by writing a nesting and function length detector.
minutes: 12
objectives:
  - Explain why linters use an AST
  - Build a brace-based nesting scanner
  - Sketch a real ESLint custom rule
---

## Regex hits a wall

A regex sees `"{"` inside a string as a brace. Real tools parse source into an **AST** and visit nodes. ESLint uses this design: a rule registers visitors for node types.

```typescript
// A real ESLint rule (flat config plugin shape)
export const noBooleanParam = {
  meta: { type: "suggestion", schema: [], messages: { flag: "Boolean default suggests a flag argument." } },
  create(context) {
    return {
      "FunctionDeclaration > AssignmentPattern"(node) {
        if (typeof node.right.value === "boolean") context.report({ node, messageId: "flag" });
      },
    };
  },
};
```

## A small scanner

Strip strings first, then track brace depth.

```typescript run
const stripStrings = (src: string) => src.replace(/"[^"]*"|'[^']*'|`[^`]*`/g, '""');
function maxDepth(src: string) {
  let depth = 0, max = 0;
  for (const ch of stripStrings(src)) {
    if (ch === "{") max = Math.max(max, ++depth);
    if (ch === "}") depth--;
  }
  return max;
}
console.log(maxDepth('function f() { if (a) { for (;;) { log("{{{{"); } } }'));
```

The answer is 3 rather than 7: strings were removed.

## Exercise: function report

For each top-level `function name`, print `name:lines:depth`. `lines` is the count of source lines the function spans. `depth` is max brace depth inside it, counting the function body as 1.

```typescript exercise id=report
const code = `function small() {
  return 1;
}
function nested(a) {
  if (a) {
    while (a) {
      a--;
    }
  }
}`;
function report(src: string): string[] {
  return []; // TODO
}
console.log(report(code).join(" "));
```

```text expect id=report
small:3:1 nested:7:3
```

```typescript solution id=report
const code = `function small() {
  return 1;
}
function nested(a) {
  if (a) {
    while (a) {
      a--;
    }
  }
}`;
function report(src: string): string[] {
  const out: string[] = [];
  let name = "", start = 0, depth = 0, max = 0;
  src.split("\n").forEach((line, i) => {
    const m = depth === 0 ? line.match(/function\s+(\w+)/) : null;
    if (m) { name = m[1]; start = i; max = 0; }
    for (const ch of line) {
      if (ch === "{") max = Math.max(max, ++depth);
      if (ch === "}") {
        depth--;
        if (depth === 0) out.push(`${name}:${i - start + 1}:${max}`);
      }
    }
  });
  return out;
}
console.log(report(code).join(" "));
```

## Exercise: Python AST detector

Python ships a parser. This one is runnable and exact: list functions with more than two parameters.

```python exercise id=pyast
import ast
source = """
def ok(a, b): pass
def too_many(a, b, c): pass
"""
# TODO: walk ast.parse(source), print names with > 2 args
print("")
```

```text expect id=pyast
too_many
```

```python solution id=pyast
import ast
source = """
def ok(a, b): pass
def too_many(a, b, c): pass
"""
for node in ast.walk(ast.parse(source)):
    if isinstance(node, ast.FunctionDef) and len(node.args.args) > 2:
        print(node.name)
```

Note the detector is deliberately simple: `node.args.args` misses keyword-only parameters and `ast.FunctionDef` misses `async def`. A real rule would handle `kwonlyargs` and `ast.AsyncFunctionDef`.

## Interview check

**Q: Why do linters use ASTs?**
> Structure is explicit, so strings and comments cannot confuse them, and rules can reason about scope.

**Q: How does an ESLint rule work?**
> `create` returns visitors keyed by node type or selector, and they call `context.report`.

**Q: When is a custom lint rule worth it?**
> When a mistake recurs in review and is mechanically detectable. Codify review comments into rules.

**Q: Type-aware lint rules cost what?**
> They need the TypeScript program, so they run slower. Usually fine in CI, sometimes limited in editors.

**Q: Why not fail the build on every smell?**
> False positives train people to suppress. Gate high-precision rules; report the rest.
