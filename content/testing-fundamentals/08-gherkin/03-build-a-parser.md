---
title: Build a Gherkin parser
description: A line-oriented parser for Feature, Background, Scenario, Outline, tags, tables and doc strings.
minutes: 15
objectives:
  - Parse Gherkin line by line
  - Expand outlines to pickles
---

## Explain it like I'm 10

A parser reads text and turns it into a structure a program can use. This lesson builds a simple Gherkin parser that reads line by line and recognises features, background steps, scenarios, outlines, tags, tables and doc strings.

It is like a school office sorting a pile of letters. They read each line: "this line starts with Feature, so a new folder"; "this starts with Given, so add it to the current scenario"; "this line starts with a bar, so it belongs to a table".

Tiny example: three lines, "Feature: Cart", "Scenario: empty", "Given an empty cart", become one feature holding one scenario holding one step. A line starting with a hash is a comment and is ignored. A bar written with a backslash before it inside a table is kept as text, not a column break.

Words to know:
- Parser: code that turns text into a structure.
- Line-oriented: reading one line at a time.
- Keyword: a word like Feature or Given with special meaning.
- Data table: rows of values written with bars.
- Doc string: a block of multi-line text inside a step.
- Scenario Outline: a template scenario filled from an Examples table.
- Escape: marking a character to be read as plain text.

## Design

Real Gherkin compiles text into an AST, then into **pickles**: flat, executable scenarios with Background prepended and outlines expanded. We do the same. Gherkin is line oriented, so a loop over lines with a current-target pointer suffices. Ours skips `Rule` and error reporting, which the real parser handles.

```typescript run
type Step = { keyword: string; text: string; table?: string[][]; doc?: string };
type Scenario = { name: string; tags: string[]; steps: Step[]; examples?: string[][] };
type Feature = { name: string; background: Step[]; scenarios: Scenario[] };

function parse(src: string): Feature {
  const f: Feature = { name: "", background: [], scenarios: [] };
  let steps: Step[] = f.background, tags: string[] = [], inExamples = false, doc: string[] | null = null;
  let cur: Scenario | undefined;
  for (const raw of src.split("\n")) {
    const line = raw.trim();
    if (doc) {
      if (line === '"""') { steps[steps.length - 1].doc = doc.join("\n"); doc = null; } else doc.push(line);
      continue;
    }
    if (!line || line.startsWith("#")) continue;
    if (line === '"""') { doc = []; continue; }
    if (line.startsWith("@")) { tags = line.split(/\s+/); continue; }
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^Feature:\s*(.*)/))) f.name = m[1];
    else if (line.startsWith("Background:")) steps = f.background;
    else if ((m = line.match(/^(?:Scenario Outline|Scenario Template|Scenario|Example):\s*(.*)/))) {
      cur = { name: m[1], tags, steps: [] }; tags = []; inExamples = false;
      steps = cur.steps; f.scenarios.push(cur);
    } else if (/^(Examples|Scenarios):/.test(line)) { inExamples = true; cur!.examples = []; }
    else if (line.startsWith("|")) {
      const cells = line.slice(1, -1).split("|").map((c) => c.trim());
      if (inExamples) cur!.examples!.push(cells);
      else { const s = steps[steps.length - 1]; (s.table ??= []).push(cells); }
    } else if ((m = line.match(/^(Given|When|Then|And|But|\*)\s+(.*)/))) steps.push({ keyword: m[1], text: m[2] });
    else throw new Error(`cannot parse: ${line}`);
  }
  return f;
}
function pickles(f: Feature) {
  return f.scenarios.flatMap((s) => {
    if (!s.examples) return [{ name: s.name, tags: s.tags, steps: [...f.background, ...s.steps] }];
    const [head, ...rows] = s.examples;
    return rows.map((r, i) => ({
      name: `${s.name} #${i + 1}`, tags: s.tags,
      steps: [...f.background, ...s.steps].map((st) => ({
        ...st, text: st.text.replace(/<(\w+)>/g, (_, k) => r[head.indexOf(k)]),
      })),
    }));
  });
}
const src = `
Feature: ATM
  Background:
    Given balance 100
  @smoke
  Scenario: ok
    When I withdraw 30
    Then balance is 70
  Scenario Outline: many
    When I withdraw <a>
    Then balance is <b>
    Examples:
      | a | b |
      | 1 | 99 |
      | 2 | 98 |
  Scenario: data
    Given rows
      | x | y |
    Then text
      """
      hello
      """
`;
for (const p of pickles(parse(src))) {
  console.log(`${p.name} [${p.tags.join()}]: ${p.steps.map((s) => s.text).join(" | ")}`);
}
console.log(JSON.stringify(parse(src).scenarios[2].steps.map((s) => s.table ?? s.doc)));
```

## Real parser

`@cucumber/gherkin` produces the AST; `@cucumber/messages` carries it. Real features: `Rule`, language files, column-aligned doc string indentation, and errors with line numbers.

## Exercise: comments and escaped pipes

Split a table row, honouring `\|`.

```typescript exercise id=cells
function cells(line: string): string[] {
  return line.slice(1, -1).split("|").map((c) => c.trim()); // TODO: handle \|
}
console.log(JSON.stringify(cells("| a\\|b | c |")));
```

```text expect id=cells
["a|b","c"]
```

```typescript solution id=cells
function cells(line: string): string[] {
  return line.slice(1, -1).split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
}
console.log(JSON.stringify(cells("| a\\|b | c |")));
```

## Interview check

**Q: What is a pickle?**
> A compiled, flattened scenario: Background steps prepended, outline rows expanded, ready to execute.

**Q: Why does Background run per scenario?**
> Because it is copied into each pickle.

**Q: Why are Scenario Outlines simple text substitution?**
> `<a>` is replaced before step matching. So step definitions see ordinary text.

**Q: How would you report syntax errors?**
> Track line numbers and fail with the expected keywords, as the real parser does.

**Q: What did this parser leave out?**
> `Rule`, languages, doc string indentation, multiple Examples blocks and error recovery.
