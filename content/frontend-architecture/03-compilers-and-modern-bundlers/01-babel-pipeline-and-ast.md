---
title: "Babel: parse, transform, generate"
description: The three phases of Babel, what an ESTree/Babel AST looks like, how presets and plugins are ordered, and a working AST transform plus code generator.
minutes: 15
objectives:
  - Describe Babel's parse, transform and generate phases and the packages behind them
  - Read a Babel AST for a small program
  - Explain plugin and preset ordering
  - Write a transform and a generator over a hand-built AST
---

## Explain it like I'm 10

Babel is a tool that rewrites JavaScript, usually so newer code runs in older browsers. It reads code into a tree, changes the tree, then writes code back out.

**Picture it:** translating a sentence. First you break it into a grammar diagram: subject, verb, object. Then you swap words in the diagram. Then you read the diagram back out as a new sentence. Working on the diagram is much safer than find-and-replace on raw text.

**Tiny example:** `const add = (a, b) => a + b`. Babel parses it into a tree with a variable declaration holding an arrow function. Two transforms change the tree: one swaps the arrow function node for a normal function node, another turns `const` into `var`. The generator prints `var add = function (a, b) { return a + b; }`.

Plugins run before presets; plugins run first to last, presets last to first.

**Words to know:**
- **Parse**: turn code into a tree.
- **Transform**: change the tree.
- **Generate**: print the tree back to code.
- **AST**: abstract syntax tree, the tree form of code.
- **Node**: one item in the AST, like an identifier or function.
- **Plugin**: one transform.
- **Preset**: a bundle of plugins, like `@babel/preset-env`.

## The pipeline

```text
source  --@babel/parser-->  AST  --@babel/traverse + plugins-->  AST'  --@babel/generator-->  code + source map
```

- **Parse** (`@babel/parser`, formerly Babylon): tokens then an AST following **ESTree** with Babel's differences (for example `StringLiteral`/`NumericLiteral` instead of ESTree `Literal`, and a `File > Program` root). Syntax plugins (`jsx`, `typescript`) let it parse non-standard syntax; they do not transform anything.
- **Transform** (`@babel/traverse`): a depth-first walk; plugins register **visitors** keyed by node type and mutate the tree through `path` objects (next lesson).
- **Generate** (`@babel/generator`): prints the AST back to code, with a source map from the original locations stored on nodes (`loc`).

Babel does not understand types and does not type-check. `@babel/preset-typescript` just **deletes** type annotations (like SWC, esbuild and the TS runtime in this site). Type checking is `tsc --noEmit` in a separate CI step.

## Config and ordering

```json
// babel.config.json
{
  "presets": [
    ["@babel/preset-env", { "bugfixes": true }],
    ["@babel/preset-react", { "runtime": "automatic" }],
    "@babel/preset-typescript"
  ],
  "plugins": ["babel-plugin-macros", ["@babel/plugin-proposal-decorators", { "version": "2023-11" }]]
}
```

- **Plugins run before presets.**
- Plugins run **first to last**.
- Presets run **last to first** (so list them "general to specific": `env`, then `react`, then `typescript`, and TypeScript is stripped first).
- All visitors are **merged into one traversal**, so plugins see each node in order rather than each doing a full pass.

`babel.config.json` is project-wide (applies to `node_modules` too if you let it, and is required for monorepos); `.babelrc.json` is file-relative and only applies within its package.

## An AST

`const add = (a, b) => a + b;` parses (simplified, no `loc`) to:

```text
Program
 `- VariableDeclaration kind="const"
     `- VariableDeclarator
         |- id: Identifier "add"
         `- init: ArrowFunctionExpression expression=true
              |- params: [Identifier "a", Identifier "b"]
              `- body: BinaryExpression "+"
                   |- left: Identifier "a"
                   `- right: Identifier "b"
```

Paste code into astexplorer.net (parser `@babel/parser`) to see real ones; every interviewer who asks about Babel plugins expects you to have done this.

## Transform and generate, by hand

```js run
const ast = {
  type: "Program",
  body: [{
    type: "VariableDeclaration", kind: "const",
    declarations: [{
      type: "VariableDeclarator",
      id: { type: "Identifier", name: "add" },
      init: {
        type: "ArrowFunctionExpression", expression: true,
        params: [{ type: "Identifier", name: "a" }, { type: "Identifier", name: "b" }],
        body: { type: "BinaryExpression", operator: "+",
                left: { type: "Identifier", name: "a" }, right: { type: "Identifier", name: "b" } },
      },
    }],
  }],
};

function gen(n) {
  switch (n.type) {
    case "Program": return n.body.map(gen).join("\n");
    case "VariableDeclaration": return `${n.kind} ${n.declarations.map(gen).join(", ")};`;
    case "VariableDeclarator": return n.init ? `${gen(n.id)} = ${gen(n.init)}` : gen(n.id);
    case "Identifier": return n.name;
    case "NumericLiteral": return String(n.value);
    case "BinaryExpression": return `${gen(n.left)} ${n.operator} ${gen(n.right)}`;
    case "ArrowFunctionExpression": return `(${n.params.map(gen).join(", ")}) => ${gen(n.body)}`;
    case "FunctionExpression": return `function (${n.params.map(gen).join(", ")}) ${gen(n.body)}`;
    case "BlockStatement": return `{ ${n.body.map(gen).join(" ")} }`;
    case "ReturnStatement": return `return ${gen(n.argument)};`;
    default: throw new Error("cannot generate " + n.type);
  }
}

// ES2015 -> ES5 style transforms (what @babel/plugin-transform-arrow-functions and
// -block-scoping do, minus `this`/`arguments` capture and TDZ checks).
function toES5(n) {
  if (Array.isArray(n)) return n.map(toES5);
  if (!n || typeof n !== "object") return n;
  const out = {};
  for (const [k, v] of Object.entries(n)) out[k] = toES5(v);
  if (out.type === "VariableDeclaration" && out.kind !== "var") out.kind = "var";
  if (out.type === "ArrowFunctionExpression") {
    const body = out.expression ? { type: "BlockStatement", body: [{ type: "ReturnStatement", argument: out.body }] } : out.body;
    return { type: "FunctionExpression", params: out.params, body };
  }
  return out;
}
console.log(gen(ast));
console.log(gen(toES5(ast)));
```

Simplification: real `transform-arrow-functions` must rewrite `this` and `arguments` inside the arrow to captured variables (`var _this = this`), and `transform-block-scoping` renames shadowed bindings and adds closures for `let` in loops. That is why down-levelling increases code size.

```js exercise id=fold
// Implement fold(node): constant-fold BinaryExpressions whose two sides are (after folding)
// NumericLiterals, for operators + - *. Return a new tree; leave everything else alone.
// Use the provided gen() to print.
function gen(n) {
  switch (n.type) {
    case "Identifier": return n.name;
    case "NumericLiteral": return String(n.value);
    case "BinaryExpression": return `(${gen(n.left)} ${n.operator} ${gen(n.right)})`;
  }
}
const num = v => ({ type: "NumericLiteral", value: v });
const id = name => ({ type: "Identifier", name });
const bin = (operator, left, right) => ({ type: "BinaryExpression", operator, left, right });
function fold(node) {
  // TODO
  return node;
}
const expr = bin("+", bin("*", num(60), num(60)), bin("*", id("hours"), bin("-", num(10), num(4))));
console.log(gen(expr));
console.log(gen(fold(expr)));
```

```text expect id=fold
((60 * 60) + (hours * (10 - 4)))
(3600 + (hours * 6))
```

```js solution id=fold
function gen(n) {
  switch (n.type) {
    case "Identifier": return n.name;
    case "NumericLiteral": return String(n.value);
    case "BinaryExpression": return `(${gen(n.left)} ${n.operator} ${gen(n.right)})`;
  }
}
const num = v => ({ type: "NumericLiteral", value: v });
const id = name => ({ type: "Identifier", name });
const bin = (operator, left, right) => ({ type: "BinaryExpression", operator, left, right });
function fold(node) {
  if (node.type !== "BinaryExpression") return node;
  const left = fold(node.left), right = fold(node.right);
  const ops = { "+": (a, b) => a + b, "-": (a, b) => a - b, "*": (a, b) => a * b };
  if (left.type === "NumericLiteral" && right.type === "NumericLiteral" && ops[node.operator])
    return num(ops[node.operator](left.value, right.value));
  return { ...node, left, right };
}
const expr = bin("+", bin("*", num(60), num(60)), bin("*", id("hours"), bin("-", num(10), num(4))));
console.log(gen(expr));
console.log(gen(fold(expr)));
```

Minifiers (Terser, SWC minify, esbuild) do exactly this kind of folding, plus dead-branch removal of `if (process.env.NODE_ENV !== "production")` once `DefinePlugin` has replaced the variable with a string literal.

## Interview check

**Q: What are Babel's three phases?**
> Parse source to an AST with `@babel/parser`, transform it with plugin visitors in a single merged `@babel/traverse` walk, and generate code plus source maps with `@babel/generator`.

**Q: In what order do plugins and presets run?**
> Plugins before presets; plugins first-to-last; presets last-to-first. All visitors are merged into one traversal.

**Q: Does `@babel/preset-typescript` type-check?**
> No. It strips type syntax file by file (so `isolatedModules` semantics apply: no `const enum` across files, re-exported types need `export type`). Run `tsc --noEmit` separately.

**Q: Why does transpiling to ES5 make bundles bigger and slower?**
> Arrows, classes, spread, async/await and generators down-level to helpers, regenerator state machines and extra closures. That is more bytes to parse and often slower code. Target modern browsers via browserslist and ship legacy bundles only where analytics justify it.

**Q: `babel.config.json` vs `.babelrc.json`?**
> `babel.config.json` is project-wide, rooted at the cwd, and can apply to `node_modules` and all packages of a monorepo. `.babelrc.json` is file-relative and only applies to files inside its own package, which surprises people in monorepos.
