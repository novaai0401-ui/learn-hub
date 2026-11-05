---
title: Interpreter
description: The 23rd GoF pattern - a grammar as a class hierarchy, sentences as trees, evaluation as a recursive interpret(context) - and the tokenizer and parser you need in front of it.
minutes: 15
objectives:
  - State the interpreter pattern's roles (abstract expression, terminal, nonterminal, context)
  - Build a tokenizer, a recursive-descent parser and an interpreter for a small rule language
  - Say when interpreter is the right tool and when a parser generator or plain data is better
---

## Explain it like I'm 10

Interpreter is a pattern for running a tiny language. You describe the language's rules as classes, turn a sentence into a tree, then evaluate the tree.

**Picture it:** a teacher reading the sum "2 plus 3 times 4". First she splits it into pieces: 2, plus, 3, times, 4. Then she works out the structure: times goes first, so it is 2 plus (3 times 4). Then she solves the tree from the bottom: 12, then 14.

**Tiny example:** a feature-flag rule "plan == 'pro' and seats > 5 or not beta". The tokenizer splits it into pieces, the parser builds a tree with "or" at the top (because "and" binds tighter), and the interpreter checks each user against it, answering true or false. The tree is built once and reused for every user.

Adding a new operation (like "print nicely") means touching every class, which is where visitor helps; adding a new node type is easy here.

**Words to know:**
- **Grammar**: the rules of what sentences are valid.
- **Tokenizer**: splits text into small pieces called tokens.
- **Parser**: builds a tree from tokens following the grammar.
- **AST**: abstract syntax tree, the tree form of a sentence.
- **interpret(context)**: evaluating a node using given values.
- **Expression problem**: the trade-off between adding new types and adding new operations.

## Intent and roles

GoF intent: "Given a language, define a representation for its grammar along with an interpreter that
uses the representation to interpret sentences in the language." Each **grammar rule becomes a
class**, a sentence becomes an **abstract syntax tree (AST)** of those classes, and evaluation is a
recursive `interpret(context)` call down the tree.

| Role | In the example below |
|---|---|
| AbstractExpression | `Expr` with `interpret(ctx)` |
| TerminalExpression (a leaf: no sub-expressions) | `Num`, `Var`, `Str` |
| NonterminalExpression (one class per rule that combines others) | `Compare`, `And`, `Or`, `Not` |
| Context | the variable bindings the sentence is evaluated against |
| Client | builds the tree (by hand or with a parser) and calls `interpret` |

The pattern says **nothing about parsing**. GoF assume the tree already exists. In an interview you
are expected to add the two missing stages yourself:

```text
"plan == 'pro' and seats > 5"
        │ tokenizer (lexer): characters -> tokens
        ▼
[ident plan][op ==][str pro][kw and][ident seats][op >][num 5]
        │ parser (recursive descent, one function per grammar rule)
        ▼
And( Compare(==, Var plan, Str pro), Compare(>, Var seats, Num 5) )      <- the interpreter's AST
        │ interpret(context)
        ▼
true / false
```

Grammar for a feature-flag style rule language (EBNF, lowest precedence first):

```text
or      := and ("or" and)*
and     := unary ("and" unary)*
unary   := "not" unary | compare
compare := primary (("==" | "!=" | ">" | "<" | ">=" | "<=") primary)?
primary := NUMBER | STRING | IDENT | "(" or ")"
```

Each rule becomes one parsing function, and precedence falls out of which function calls which:
`and` binds tighter than `or` because `parseOr` calls `parseAnd` for its operands.

## A complete tokenizer, parser and interpreter

```typescript run
type Value = number | string | boolean;
type Ctx = Record<string, Value>;

// --- AST: one class per grammar rule (the GoF part) ---
interface Expr { interpret(ctx: Ctx): Value; toString(): string }
class Num implements Expr { constructor(readonly v: number) {} interpret() { return this.v; } toString() { return String(this.v); } }
class Str implements Expr { constructor(readonly v: string) {} interpret() { return this.v; } toString() { return `'${this.v}'`; } }
class Var implements Expr {
  constructor(readonly name: string) {}
  interpret(ctx: Ctx) { if (!(this.name in ctx)) throw new Error(`unknown variable ${this.name}`); return ctx[this.name]; }
  toString() { return this.name; }
}
class Compare implements Expr {
  constructor(readonly op: string, readonly l: Expr, readonly r: Expr) {}
  interpret(ctx: Ctx) {
    const a = this.l.interpret(ctx), b = this.r.interpret(ctx);
    switch (this.op) {
      case "==": return a === b;
      case "!=": return a !== b;
      case ">": return a > b;
      case "<": return a < b;
      case ">=": return a >= b;
      default: return a <= b;
    }
  }
  toString() { return `(${this.l} ${this.op} ${this.r})`; }
}
class And implements Expr { constructor(readonly l: Expr, readonly r: Expr) {} interpret(ctx: Ctx) { return Boolean(this.l.interpret(ctx)) && Boolean(this.r.interpret(ctx)); } toString() { return `(${this.l} and ${this.r})`; } }
class Or implements Expr { constructor(readonly l: Expr, readonly r: Expr) {} interpret(ctx: Ctx) { return Boolean(this.l.interpret(ctx)) || Boolean(this.r.interpret(ctx)); } toString() { return `(${this.l} or ${this.r})`; } }
class Not implements Expr { constructor(readonly e: Expr) {} interpret(ctx: Ctx) { return !this.e.interpret(ctx); } toString() { return `(not ${this.e})`; } }

// --- Tokenizer ---
type Tok = { kind: "num" | "str" | "ident" | "op" | "kw" | "paren" | "eof"; text: string };
function tokenize(src: string): Tok[] {
  const re = /\s*(?:(\d+(?:\.\d+)?)|'([^']*)'|(>=|<=|==|!=|>|<)|([()])|([A-Za-z_]\w*))/y;
  const out: Tok[] = [];
  let pos = 0;
  while (pos < src.length) {
    if (/^\s*$/.test(src.slice(pos))) break;
    re.lastIndex = pos;
    const m = re.exec(src);
    if (!m) throw new Error(`unexpected character at ${pos}: '${src.slice(pos).trim()[0]}'`);
    pos = re.lastIndex;
    if (m[1]) out.push({ kind: "num", text: m[1] });
    else if (m[2] !== undefined) out.push({ kind: "str", text: m[2] });
    else if (m[3]) out.push({ kind: "op", text: m[3] });
    else if (m[4]) out.push({ kind: "paren", text: m[4] });
    else out.push({ kind: ["and", "or", "not"].includes(m[5]) ? "kw" : "ident", text: m[5] });
  }
  out.push({ kind: "eof", text: "" });
  return out;
}

// --- Recursive-descent parser: one method per grammar rule ---
class Parser {
  private i = 0;
  constructor(private toks: Tok[]) {}
  static parse(src: string): Expr {
    const p = new Parser(tokenize(src));
    const e = p.or();
    if (p.peek().kind !== "eof") throw new Error(`unexpected '${p.peek().text}'`);
    return e;
  }
  private peek() { return this.toks[this.i]; }
  private take() { return this.toks[this.i++]; }
  private isKw(k: string) { const t = this.peek(); return t.kind === "kw" && t.text === k; }
  private or(): Expr { let e = this.and(); while (this.isKw("or")) { this.take(); e = new Or(e, this.and()); } return e; }
  private and(): Expr { let e = this.unary(); while (this.isKw("and")) { this.take(); e = new And(e, this.unary()); } return e; }
  private unary(): Expr { if (this.isKw("not")) { this.take(); return new Not(this.unary()); } return this.compare(); }
  private compare(): Expr {
    const l = this.primary();
    if (this.peek().kind === "op") { const op = this.take().text; return new Compare(op, l, this.primary()); }
    return l;
  }
  private primary(): Expr {
    const t = this.take();
    if (t.kind === "num") return new Num(Number(t.text));
    if (t.kind === "str") return new Str(t.text);
    if (t.kind === "ident") return new Var(t.text);
    if (t.kind === "paren" && t.text === "(") {
      const e = this.or();
      const close = this.take();
      if (close.text !== ")") throw new Error("expected )");
      return e;
    }
    throw new Error(`unexpected '${t.text || "end of input"}'`);
  }
}

const rule = Parser.parse("plan == 'pro' and seats > 5 or not beta");
console.log(rule.toString());                                 // shows precedence: and before or
console.log(rule.interpret({ plan: "pro", seats: 8, beta: true }));
console.log(rule.interpret({ plan: "free", seats: 8, beta: true }));
console.log(rule.interpret({ plan: "free", seats: 1, beta: false }));
for (const bad of ["seats >", "plan = 'x'", "(a or b"]) {
  try { Parser.parse(bad); } catch (e) { console.log("parse error:", (e as Error).message); }
}
```

Points an interviewer probes here:

- **Parse once, interpret many times.** The AST is built once per rule and evaluated against each
  user. That is the performance argument for the pattern over re-parsing a string every time.
- **Errors belong to stages.** Syntax errors come from the tokenizer and parser, before any user is
  evaluated. Runtime errors (an unknown variable) come from `interpret`. Report them differently.
- **Short-circuiting is a semantic decision.** `And.interpret` evaluates the right side only when
  the left is truthy. That is visible behaviour once expressions can throw or have side effects.
- **Never `eval` user input.** A custom interpreter supports exactly the grammar you wrote. `eval`
  or `new Function` on user rules is a code-injection hole.

## Interpreter vs visitor, and the expression problem

In the GoF interpreter the operation lives **on the node classes** (`interpret`, `toString`). That
makes new node types cheap (add one class) and new operations expensive (edit every class). Once you
need several operations (evaluate, pretty-print, type-check, optimise, compile to SQL), move them
into **visitors** or a discriminated union with one function per operation, as in the iterator and
visitor lesson. The tree stays the same. Only where the operations live changes.

| Choose | When |
|---|---|
| Interpreter (methods on nodes) | small, stable set of operations; grammar grows |
| Visitor / union + functions | stable grammar; operations keep growing (linters, compilers) |
| Plain data (JSON rules such as JSON Logic or a MongoDB query) | non-developers author rules in a UI; no text syntax needed |
| Parser generator (ANTLR, PEG.js/Peggy, Chevrotain) or a parser combinator | real languages with many rules, good error recovery, tooling |

Where you meet it: template engines (Handlebars, Liquid), feature-flag and pricing rule engines,
search query syntax (`status:open author:me`), spreadsheet formulas, `cron` expressions, CSS
selector matching, SQL `WHERE` evaluators in in-memory databases, and regular-expression engines.
Java's `java.util.regex.Pattern` compiles a pattern into a node tree that it then matches with.
Spring's SpEL and the JSP/JSF expression language are interpreters.

**Cost**: one class per rule grows quickly; deep recursion can overflow the stack on huge inputs;
naive tree walking is slower than compiling to closures or bytecode. A common optimisation is to
"compile" the AST once into nested closures (`(ctx) => l(ctx) && r(ctx)`). It keeps the same
structure and removes the per-node dispatch.

## Exercise: a calculator interpreter

Implement `evaluate(src, vars)` for arithmetic with `+ - * /`, parentheses, unary minus, numbers and
variables. Usual precedence applies (`*` and `/` before `+` and `-`, all left-associative). Unknown
variables throw `"unknown variable <name>"`. Division by zero throws `"division by zero"`.

Grammar: `expr := term (("+"|"-") term)*`, `term := factor (("*"|"/") factor)*`,
`factor := "-" factor | NUMBER | IDENT | "(" expr ")"`.

```typescript exercise id=calc-interpreter
function evaluate(src: string, vars: Record<string, number> = {}): number {
  return 0; // TODO: tokenize, parse into nodes (or evaluate while parsing), interpret
}
console.log(evaluate("2 + 3 * 4"));
console.log(evaluate("(2 + 3) * 4"));
console.log(evaluate("10 - 4 - 3"));
console.log(evaluate("-x * 2 + y / 4", { x: 3, y: 10 }));
console.log(evaluate("2 * -(1 - 4)"));
try { evaluate("a + 1"); } catch (e) { console.log((e as Error).message); }
try { evaluate("1 / (2 - 2)"); } catch (e) { console.log((e as Error).message); }
```

```text expect id=calc-interpreter
14
20
3
-3.5
6
unknown variable a
division by zero
```

```typescript solution id=calc-interpreter
interface Node { eval(vars: Record<string, number>): number }
const num = (v: number): Node => ({ eval: () => v });
const variable = (name: string): Node => ({
  eval: (vars) => { if (!(name in vars)) throw new Error(`unknown variable ${name}`); return vars[name]; },
});
const neg = (e: Node): Node => ({ eval: (v) => -e.eval(v) });
const bin = (op: string, l: Node, r: Node): Node => ({
  eval: (v) => {
    const a = l.eval(v), b = r.eval(v);
    if (op === "+") return a + b;
    if (op === "-") return a - b;
    if (op === "*") return a * b;
    if (b === 0) throw new Error("division by zero");
    return a / b;
  },
});
function evaluate(src: string, vars: Record<string, number> = {}): number {
  const toks = src.match(/\d+(?:\.\d+)?|[A-Za-z_]\w*|[-+*/()]/g) ?? [];
  let i = 0;
  const peek = () => toks[i];
  const expr = (): Node => {
    let n = term();
    while (peek() === "+" || peek() === "-") { const op = toks[i++]; n = bin(op, n, term()); }
    return n;
  };
  const term = (): Node => {
    let n = factor();
    while (peek() === "*" || peek() === "/") { const op = toks[i++]; n = bin(op, n, factor()); }
    return n;
  };
  const factor = (): Node => {
    const t = toks[i++];
    if (t === "-") return neg(factor());
    if (t === "(") { const n = expr(); if (toks[i++] !== ")") throw new Error("expected )"); return n; }
    if (t !== undefined && /^\d/.test(t)) return num(Number(t));
    if (t !== undefined && /^[A-Za-z_]/.test(t)) return variable(t);
    throw new Error(`unexpected ${t ?? "end of input"}`);
  };
  const tree = expr();
  if (i !== toks.length) throw new Error(`unexpected ${toks[i]}`);
  return tree.eval(vars);
}
console.log(evaluate("2 + 3 * 4"));
console.log(evaluate("(2 + 3) * 4"));
console.log(evaluate("10 - 4 - 3"));
console.log(evaluate("-x * 2 + y / 4", { x: 3, y: 10 }));
console.log(evaluate("2 * -(1 - 4)"));
try { evaluate("a + 1"); } catch (e) { console.log((e as Error).message); }
try { evaluate("1 / (2 - 2)"); } catch (e) { console.log((e as Error).message); }
```

## Exercise: a search-query interpreter

Interpret a GitHub-style filter such as `status:open label:bug -author:bot` against a list of
issues. Each term is `field:value` and matches when the issue's field equals the value. A leading
`-` negates the term. All terms are ANDed. Build one node per term (a terminal expression) and an
`AllOf` nonterminal, then print the ids that match.

```typescript exercise id=query-interpreter
type Issue = { id: number; status: string; label: string; author: string };
interface Matcher { matches(i: Issue): boolean }
function compile(query: string): Matcher {
  return { matches: () => true }; // TODO: one node per term, combined with AllOf
}
const issues: Issue[] = [
  { id: 1, status: "open", label: "bug", author: "ada" },
  { id: 2, status: "open", label: "bug", author: "bot" },
  { id: 3, status: "closed", label: "bug", author: "ada" },
  { id: 4, status: "open", label: "docs", author: "bo" },
];
for (const q of ["status:open label:bug -author:bot", "-status:closed", "label:docs author:ada", ""]) {
  const m = compile(q);
  console.log(JSON.stringify(q), issues.filter((i) => m.matches(i)).map((i) => i.id).join(",") || "none");
}
```

```text expect id=query-interpreter
"status:open label:bug -author:bot" 1
"-status:closed" 1,2,4
"label:docs author:ada" none
"" 1,2,3,4
```

```typescript solution id=query-interpreter
type Issue = { id: number; status: string; label: string; author: string };
interface Matcher { matches(i: Issue): boolean }
class FieldEquals implements Matcher {
  constructor(private field: keyof Issue, private value: string) {}
  matches(i: Issue) { return String(i[this.field]) === this.value; }
}
class Negate implements Matcher { constructor(private inner: Matcher) {} matches(i: Issue) { return !this.inner.matches(i); } }
class AllOf implements Matcher { constructor(private parts: Matcher[]) {} matches(i: Issue) { return this.parts.every((p) => p.matches(i)); } }
function compile(query: string): Matcher {
  const terms = query.split(/\s+/).filter(Boolean).map((raw): Matcher => {
    const negated = raw.startsWith("-");
    const [field, value] = (negated ? raw.slice(1) : raw).split(":");
    const node = new FieldEquals(field as keyof Issue, value);
    return negated ? new Negate(node) : node;
  });
  return new AllOf(terms);
}
const issues: Issue[] = [
  { id: 1, status: "open", label: "bug", author: "ada" },
  { id: 2, status: "open", label: "bug", author: "bot" },
  { id: 3, status: "closed", label: "bug", author: "ada" },
  { id: 4, status: "open", label: "docs", author: "bo" },
];
for (const q of ["status:open label:bug -author:bot", "-status:closed", "label:docs author:ada", ""]) {
  const m = compile(q);
  console.log(JSON.stringify(q), issues.filter((i) => m.matches(i)).map((i) => i.id).join(",") || "none");
}
```

## Interview check

**Q: What is the interpreter pattern?**
> A grammar represented as a class per rule: terminal expressions for leaves, nonterminal
> expressions that combine sub-expressions. A sentence becomes an AST of these objects, and
> `interpret(context)` evaluates it recursively. Parsing is outside the pattern; you add a tokenizer
> and a parser (usually recursive descent) to build the tree.

**Q: How does a recursive-descent parser encode operator precedence?**
> One function per precedence level. Lower-precedence rules call higher-precedence ones for their
> operands (`parseOr` calls `parseAnd`, which calls `parseUnary`), so tighter operators are grouped
> deeper in the tree. Left-associativity comes from looping (`while (next is "-")`) rather than
> recursing on the right.

**Q: Interpreter vs visitor?**
> Interpreter puts the operation on the nodes, so adding node types is easy and adding operations
> touches every class. Visitor moves operations out into separate objects, so operations are easy and
> node types are hard. Many real systems start as interpreter and move to visitors once they need
> evaluate, print, validate and optimise over the same tree.

**Q: When would you not hand-write an interpreter?**
> For a large or evolving grammar, or one that needs good error recovery and editor tooling: use a
> parser generator or a combinator library. When non-developers author rules in a UI, store the rules
> as structured data (JSON Logic style) and skip text parsing entirely. Never use `eval` on user
> input.

**Q: How do you make a tree-walking interpreter faster?**
> Parse once and cache the AST per rule. Compile the tree into nested closures to remove per-node
> dispatch. Constant-fold literal sub-trees. Short-circuit boolean operators. For hot paths, compile
> to the host language or to bytecode. Measure before doing any of this, because most rule engines
> are dominated by data access, not evaluation.
