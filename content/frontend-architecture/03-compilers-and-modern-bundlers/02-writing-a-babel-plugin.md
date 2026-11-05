---
title: Writing a Babel plugin
description: Visitors, paths, scope and state; a real plugin that strips console calls; and a mini traverse with path.replaceWith and path.remove you can write plugins against.
minutes: 15
objectives:
  - Write a Babel plugin with visitors, path methods and plugin options
  - Explain the difference between a node and a path, and why scope tracking matters
  - Implement a traversal that supports enter/exit, replaceWith and remove
---

## Explain it like I'm 10

A Babel plugin is a small object that says, "whenever you see this kind of thing in the code tree, call me". Writing one teaches you how code-changing tools really work.

**Picture it:** a teacher marking essays with a rule: "every time you see the word 'very', cross it out." She walks through every sentence; when she lands on 'very', she acts. A Babel visitor does this for kinds of code, like every function call.

**Tiny example:** a plugin that removes `console.log` calls. Its visitor watches call expressions. When the callee is `console.log`, it calls `path.remove()`. The output has the same code without the logs.

You must check scope: if someone named their own variable `console`, removing calls on it would be wrong.

**Words to know:**
- **Visitor**: an object of functions keyed by node type.
- **Path**: a wrapper around a node, with its parent and helper methods.
- **path.replaceWith / path.remove**: swap the node / delete it.
- **State**: data a plugin keeps while walking one file.
- **Scope**: where a name is defined and visible.
- **Binding**: a name's declaration in a scope.
- **Macro**: a compile-time function that runs during the build.

## Anatomy of a plugin

A plugin is a function receiving the Babel API (with `types` as `t`) and returning a `visitor`:

```js
// babel-plugin-strip-console.js
module.exports = function ({ types: t }) {
  return {
    name: "strip-console",
    visitor: {
      CallExpression(path, state) {
        const callee = path.get("callee");
        if (!callee.isMemberExpression()) return;
        if (!t.isIdentifier(callee.node.object, { name: "console" })) return;
        const method = callee.node.property.name;
        const keep = state.opts.keep ?? ["error", "warn"];
        if (keep.includes(method)) return;
        if (path.parentPath.isExpressionStatement()) path.parentPath.remove();
        else path.replaceWith(t.unaryExpression("void", t.numericLiteral(0)));   // used as a value
      },
    },
  };
};
// babel.config.json: { "plugins": [["./babel-plugin-strip-console", { "keep": ["error"] }]] }
```

Key ideas:

- **Node vs path.** A node is plain AST data. A **path** wraps a node with its position: `parent`, `parentPath`, `key`, `listKey`, `scope`, plus mutation methods (`replaceWith`, `replaceWithMultiple`, `insertBefore`, `remove`, `skip`, `stop`). Mutate through paths so Babel can keep the traversal and scope info consistent and **requeue** new nodes so other plugins visit them.
- **enter/exit.** `Identifier(path) {}` is shorthand for `Identifier: { enter(path) {} }`. Use `exit` when children must be transformed first. Aliases like `Function` match several node types.
- **State.** The second argument holds `opts` (plugin options), `file`, `filename`, and anything you store. `pre()`/`post()` run once per file.
- **Scope.** `path.scope.hasBinding("console")` tells you whether `console` is a local variable that shadows the global. A naive plugin that only matches names breaks code like `function f(console) { console.log(1) }`. `path.scope.generateUidIdentifier("tmp")` creates collision-free names.

Testing plugins: `@babel/core`'s `transformSync(code, { plugins: [plugin] })` plus snapshot tests, or `babel-plugin-tester`.

## A mini traverse

The cell below implements the subset of `@babel/traverse` the plugin above needs: visiting by type with enter/exit, `path.parentPath`, `replaceWith` and `remove` for nodes in lists.

```js run
function traverse(root, visitor) {
  function makePath(node, parent, parentPath, key, list) {
    const path = {
      node, parent, parentPath, key, list, removed: false,
      replaceWith(n) { if (list) list[key] = n; else parent[key] = n; path.node = n; },
      remove() { list.splice(key, 1); path.removed = true; },
      isType(t) { return path.node.type === t; },
    };
    return path;
  }
  function visit(path) {
    const v = visitor[path.node.type];
    const enter = typeof v === "function" ? v : v?.enter;
    if (enter) enter(path);
    if (path.removed) return;
    const node = path.node;
    for (const key of Object.keys(node)) {
      const child = node[key];
      if (Array.isArray(child)) {
        for (let i = 0; i < child.length; i++) {
          if (!child[i]?.type) continue;
          const before = child.length;
          visit(makePath(child[i], node, path, i, child));
          if (child.length < before) i--;        // the element was removed: re-check this index
        }
      } else if (child?.type) visit(makePath(child, node, path, key, null));
    }
    v?.exit?.(path);
  }
  visit(makePath(root, null, null, null, null));
}

const id = name => ({ type: "Identifier", name });
const call = (obj, prop, args) => ({ type: "CallExpression",
  callee: { type: "MemberExpression", object: id(obj), property: id(prop) }, arguments: args });
const stmt = expression => ({ type: "ExpressionStatement", expression });
const program = { type: "Program", body: [
  stmt(call("console", "log", [id("a")])),
  stmt(call("console", "error", [id("b")])),
  stmt(call("api", "send", [call("console", "debug", [id("c")])])),
  stmt(call("console", "log", [id("d")])),
] };

const keep = ["error"];
traverse(program, {
  CallExpression(path) {
    const c = path.node.callee;
    if (c.type !== "MemberExpression" || c.object.name !== "console" || keep.includes(c.property.name)) return;
    if (path.parentPath.isType("ExpressionStatement")) path.parentPath.remove();
    else path.replaceWith({ type: "UnaryExpression", operator: "void", argument: { type: "NumericLiteral", value: 0 } });
  },
});
const gen = n => ({
  Program: () => n.body.map(gen).join("\n"),
  ExpressionStatement: () => gen(n.expression) + ";",
  CallExpression: () => `${gen(n.callee)}(${n.arguments.map(gen).join(", ")})`,
  MemberExpression: () => `${gen(n.object)}.${gen(n.property)}`,
  Identifier: () => n.name,
  UnaryExpression: () => `${n.operator} ${gen(n.argument)}`,
  NumericLiteral: () => String(n.value),
}[n.type])();
console.log(gen(program));
```

One subtlety the simulation shows: removing a **statement** while the visitor is inside its child expression. Babel handles this with `path.parentPath.remove()` and marks the subtree as removed so traversal does not continue into it; our mini traverse checks `removed` on the path it is visiting and corrects the list index.

```js exercise id=define
// DefinePlugin-style plugin: replace the MemberExpression `process.env.NODE_ENV`
// (object is MemberExpression process.env, property NODE_ENV) with a StringLiteral
// of opts.env. Use the provided traverse (MemberExpression visitor with `exit` so the
// inner process.env has already been visited) and gen.
function traverse(node, visitor, parent = null, key = null) {
  for (const k of Object.keys(node)) if (node[k]?.type) traverse(node[k], visitor, node, k);
  const v = visitor[node.type];
  v?.exit?.({ node, replaceWith: n => { parent[key] = n; } });
}
const gen = n => n.type === "Identifier" ? n.name
  : n.type === "StringLiteral" ? JSON.stringify(n.value)
  : n.type === "MemberExpression" ? `${gen(n.object)}.${gen(n.property)}`
  : n.type === "BinaryExpression" ? `${gen(n.left)} ${n.operator} ${gen(n.right)}`
  : `{${gen(n.expression)}}`;
const id = name => ({ type: "Identifier", name });
const mem = (o, p) => ({ type: "MemberExpression", object: o, property: id(p) });
const root = { type: "Wrapper", expression: { type: "BinaryExpression", operator: "!==",
  left: mem(mem(id("process"), "env"), "NODE_ENV"), right: { type: "StringLiteral", value: "production" } } };

function definePlugin(opts) {
  return {
    MemberExpression: {
      exit(path) {
        // TODO: if path.node is process.env.NODE_ENV, replace it with { type: "StringLiteral", value: opts.env }
      },
    },
  };
}
console.log(gen(root));
traverse(root, definePlugin({ env: "production" }));
console.log(gen(root));
```

```text expect id=define
{process.env.NODE_ENV !== "production"}
{"production" !== "production"}
```

```js solution id=define
function traverse(node, visitor, parent = null, key = null) {
  for (const k of Object.keys(node)) if (node[k]?.type) traverse(node[k], visitor, node, k);
  const v = visitor[node.type];
  v?.exit?.({ node, replaceWith: n => { parent[key] = n; } });
}
const gen = n => n.type === "Identifier" ? n.name
  : n.type === "StringLiteral" ? JSON.stringify(n.value)
  : n.type === "MemberExpression" ? `${gen(n.object)}.${gen(n.property)}`
  : n.type === "BinaryExpression" ? `${gen(n.left)} ${n.operator} ${gen(n.right)}`
  : `{${gen(n.expression)}}`;
const id = name => ({ type: "Identifier", name });
const mem = (o, p) => ({ type: "MemberExpression", object: o, property: id(p) });
const root = { type: "Wrapper", expression: { type: "BinaryExpression", operator: "!==",
  left: mem(mem(id("process"), "env"), "NODE_ENV"), right: { type: "StringLiteral", value: "production" } } };

function definePlugin(opts) {
  return {
    MemberExpression: {
      exit(path) {
        const n = path.node;
        if (n.property.name === "NODE_ENV" && n.object.type === "MemberExpression"
            && n.object.object.type === "Identifier" && n.object.object.name === "process"
            && n.object.property.name === "env") {
          path.replaceWith({ type: "StringLiteral", value: opts.env });
        }
      },
    },
  };
}
console.log(gen(root));
traverse(root, definePlugin({ env: "production" }));
console.log(gen(root));
```

After this, a minifier folds `"production" !== "production"` to `false` and removes the dead branch: this is how React's development-only warnings disappear from production bundles.

## Plugin state across a file

The second visitor argument, `state`, is **per file** (a fresh `PluginPass` for every file Babel transforms) and is shared by all of that plugin's visitors. `this` inside a visitor is the same object. Use it, never module-level variables, for anything you collect: module-level state leaks between files and breaks under Babel's caching and parallel workers (babel-loader with `thread-loader`, Jest workers).

```js
module.exports = ({ types: t }) => ({
  name: "auto-import-i18n",
  pre() { this.needsImport = false; },                // once per file, before traversal
  visitor: {
    CallExpression(path, state) {
      if (t.isIdentifier(path.node.callee, { name: "t" }) && !path.scope.hasBinding("t")) state.needsImport = true;
    },
    Program: {
      exit(path, state) {                             // after every other node of the file was visited
        if (!state.needsImport) return;
        path.unshiftContainer("body", t.importDeclaration(
          [t.importSpecifier(t.identifier("t"), t.identifier("t"))], t.stringLiteral("@acme/i18n")));
      },
    },
  },
  post() { /* once per file, after traversal: e.g. report this.file.opts.filename stats */ },
});
```

`state.opts` holds the plugin's options, `state.file` the `File` (with `file.opts.filename` and `file.metadata`, where plugins can leave data for the caller, as `babel-plugin-react-intl` did with extracted messages). `Program.exit` is the idiomatic "end of file" hook for adding imports once.

## Scope and bindings

`path.scope` is the lexical scope of the node. Babel builds it once (scopes for `Program`, functions, blocks, catch clauses, class bodies) and keeps it updated if you mutate through paths:

| API | Returns |
|---|---|
| `scope.hasBinding(name)` / `scope.getBinding(name)` | whether the name is declared in this scope or a parent, and the `Binding` |
| `binding.kind` | `"var"`, `"let"`, `"const"`, `"module"` (import), `"param"`, `"hoisted"` (function declaration), `"local"` |
| `binding.path` | the declaring path (the `VariableDeclarator`, `ImportSpecifier`...) |
| `binding.referencePaths` | every **read** of the binding |
| `binding.constantViolations` | every reassignment (`x = ...`, `x++`); empty means effectively constant |
| `binding.referenced`, `binding.references` | is it used, and how many times |
| `scope.rename(old, new)` | renames the binding and all its references, respecting shadowing |
| `scope.generateUidIdentifier("x")` | `_x`, `_x2`... a name guaranteed not to collide |

Typical uses: removing an unused import (`!binding.referenced`), inlining a constant (`constantViolations.length === 0`, then replace each `referencePath`), and hygienic helpers. The simulation below resolves identifiers the way `getBinding` does, then renames only the references that bind to a given declaration.

```js run
// Program-level scope analysis on a tiny AST: Function nodes create scopes, `declare` lists names,
// `refs` lists identifiers read in that scope (before child scopes), `children` are nested scopes.
const program = {
  name: "Program", declare: ["count", "log"], refs: ["count"],
  children: [
    { name: "function inc", declare: ["step"], refs: ["count", "step"], children: [] },
    { name: "function reset", declare: ["count"], refs: ["count", "log"], children: [   // shadows count
      { name: "arrow", declare: [], refs: ["count", "console"], children: [] },
    ] },
  ],
};
function analyse(scope, parent = null, out = []) {
  const s = { name: scope.name, parent, bindings: new Set(scope.declare) };
  const lookup = n => { for (let c = s; c; c = c.parent) if (c.bindings.has(n)) return c.name; return "global"; };
  for (const r of scope.refs) out.push(`${scope.name}: ${r} -> ${lookup(r)}`);
  for (const child of scope.children) analyse(child, s, out);
  return out;
}
analyse(program).forEach(l => console.log(l));
```

`count` inside `reset` and its arrow resolves to `reset`'s own declaration, not the program's; `console` has no binding (a global). A plugin that renamed `count` by name would corrupt `reset`.

```js exercise id=rename-binding
// Implement rename(scope, from, to): rename the binding `from` declared in THIS scope (the root) and every
// reference that resolves to it, but not shadowed declarations in child scopes or references resolving to
// them. Scopes look like the program above. Return the list "<scopeName>: <name>" of all refs after renaming,
// in the same traversal order as analyse() (own refs first, then children depth-first).
function rename(scope, from, to) {
  // TODO
  return [];
}
const prog = {
  name: "Program", declare: ["user"], refs: ["user"],
  children: [
    { name: "f", declare: [], refs: ["user"], children: [
      { name: "g", declare: ["user"], refs: ["user"], children: [] },
    ] },
    { name: "h", declare: ["other"], refs: ["user", "other"], children: [] },
  ],
};
console.log(rename(prog, "user", "_user").join(" | "));
```

```text expect id=rename-binding
Program: _user | f: _user | g: user | h: _user | h: other
```

```js solution id=rename-binding
function rename(scope, from, to) {
  const out = [];
  const walk = (s, shadowed) => {
    const nowShadowed = shadowed || (s !== scope && s.declare.includes(from));
    for (const r of s.refs) out.push(`${s.name}: ${r === from && !nowShadowed ? to : r}`);
    for (const c of s.children) walk(c, nowShadowed);
  };
  walk(scope, false);
  return out;
}
const prog = {
  name: "Program", declare: ["user"], refs: ["user"],
  children: [
    { name: "f", declare: [], refs: ["user"], children: [
      { name: "g", declare: ["user"], refs: ["user"], children: [] },
    ] },
    { name: "h", declare: ["other"], refs: ["user", "other"], children: [] },
  ],
};
console.log(rename(prog, "user", "_user").join(" | "));
```

This is what `path.scope.rename("user", "_user")` guarantees, and why plugins should never rename by string matching.

## Macros

`babel-plugin-macros` is one plugin that, when it sees an import whose source ends in `.macro` (or `/macro`), loads that module at **compile time** and hands it the reference paths of the imported names:

```js
// my-env.macro.js
const { createMacro, MacroError } = require("babel-plugin-macros");
module.exports = createMacro(({ references, babel, state, config }) => {
  const t = babel.types;
  for (const ref of references.env ?? []) {           // every use of the imported `env`
    const call = ref.parentPath;
    if (!call.isCallExpression()) throw new MacroError("env must be called: env('NAME')");
    const name = call.node.arguments[0].value;
    call.replaceWith(t.stringLiteral(process.env[name] ?? ""));
  }
});
// app code:  import { env } from "./my-env.macro";  const api = env("API_URL");
// output:    const api = "https://api.acme.com";      (the import itself is removed)
```

Macros versus plugins: a macro is **explicit at the call site** (you can see in the file that compile-time code runs), needs no per-project Babel config beyond `babel-plugin-macros` itself (which is why CRA, Gatsby and others shipped it), and only touches the bindings it imported, so it cannot surprise other files. Plugins see every node of every file and suit cross-cutting transforms. Examples: `graphql.macro`, `twin.macro`, `preval.macro`. SWC and esbuild do not run Babel macros; moving to SWC means replacing them (SWC Wasm plugins, or a build-time codegen step).

## Interview check

**Q: What is the difference between a node and a path in Babel?**
> A node is the raw AST object. A path is a wrapper describing the node's location (parent, key, container), its scope, and offering safe mutation methods that keep traversal consistent and requeue new nodes for other plugins.

**Q: How would you write a plugin that removes `console.log` but not `console.error`?**
> Visit `CallExpression`, check the callee is a `MemberExpression` on the global `console` (and that `console` has no local binding via `path.scope.hasBinding`), compare the method against an allow list from `state.opts`, and remove the parent `ExpressionStatement` or replace the call with `void 0` where it is used as a value.

**Q: When do you use `exit` instead of `enter`?**
> When the transform depends on children already being transformed, such as folding an expression after its operands were folded, or wrapping a function after its body was rewritten.

**Q: Why does scope matter for plugins?**
> Identifiers can be shadowed. Renaming or replacing by name alone breaks code with local variables of the same name. Use `path.scope.getBinding`, `hasBinding` and `generateUidIdentifier` to stay correct and hygienic.

**Q: What are Babel macros and when would you prefer them to a plugin?**
> `babel-plugin-macros` lets an import (`import graphql from "graphql.macro"`) run compile-time code at the call site only, explicitly opted into per file. They avoid global config changes, which suits tools like CRA that hid the Babel config.
