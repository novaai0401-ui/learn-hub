---
title: Build a mutation tester
description: Mutation operators, killed and surviving mutants, score and equivalent mutants.
minutes: 14
objectives:
  - Implement source-level mutation
  - Compute a score
  - Explain equivalent mutants
---

## Explain it like I'm 10

Mutation testing checks whether your tests really catch bugs. It makes small changes to your code, like swapping plus for minus, and runs your tests. If the tests fail, the change was caught. If they still pass, your tests missed something.

It is like a fire drill. You start a pretend fire to see if the alarm goes off. If it stays silent, the alarm needs fixing.

Tiny example: code says "if total greater than 100, free delivery". A mutant changes it to "greater than or equal to 100". If no test tries exactly 100, the mutant survives. Adding that test kills it. Some mutants change nothing a user could ever notice; those are equivalent mutants and cannot be killed.

Words to know:
- Mutation testing: adding small bugs to see if tests catch them.
- Mutant: a copy of the code with one small change.
- Mutation operator: a rule for making changes, like flipping greater to less.
- Killed: a test failed on the mutant.
- Survived: all tests passed on the mutant.
- Mutation score: killed mutants divided by total mutants.
- Equivalent mutant: a change that behaves exactly like the original.

## The idea

If you inject a bug and tests still pass, the tests are weak. A **mutant** is your program with one small change. Tests **kill** it by failing; otherwise it **survives**. [Test design](/learn/clean-code/11-testing/01-test-design) has a tiny version. Here we build a real pipeline.

Two hypotheses support this: the **competent programmer hypothesis** (real faults are small) and the **coupling effect** (tests catching simple faults catch complex ones). Just et al. (FSE 2014; 357 real faults, about 230,000 mutants, five Java programs) found mutant detection correlates with real fault detection independently of coverage. The coupling held for 73% of real faults; 17% were not coupled to mutants at all, so the score is strong evidence, not a guarantee.

```typescript run
const OPS: [RegExp, string, string][] = [
  [/>=/g, ">", "boundary"], [/ > /g, " >= ", "boundary"],
  [/\+/g, "-", "arithmetic"], [/ - /g, " + ", "arithmetic"], [/\*/g, "/", "arithmetic"],
  [/&&/g, "||", "logical"], [/===/g, "!==", "equality"],
  [/\breturn 0\b/g, "return 1", "constant"],
];
function mutants(src: string) {
  const out: { code: string; desc: string }[] = [];
  for (const [re, to, kind] of OPS) {
    for (const m of src.matchAll(re)) {
      const code = src.slice(0, m.index!) + to + src.slice(m.index! + m[0].length);
      const line = src.slice(0, m.index!).split("\n").length;
      out.push({ code, desc: `L${line} ${kind}: ${m[0].trim()} -> ${to.trim()}` });
    }
  }
  return out;
}
const src = `function price(q, unit, member) {
  let total = q * unit;
  if (q >= 10 && member) total = total - 5;
  return total;
}`;
type Test = (f: (q: number, u: number, m: boolean) => number) => boolean;
const weak: Test[] = [(f) => f(1, 10, false) === 10, (f) => f(20, 10, true) === 195];
const strong: Test[] = [...weak, (f) => f(10, 10, true) === 95, (f) => f(10, 10, false) === 100];
function evaluate(tests: Test[]) {
  let killed = 0; const alive: string[] = [];
  const list = mutants(src);
  for (const m of list) {
    const f = new Function(`${m.code}; return price;`)();
    let dead = false;
    for (const t of tests) { if (!t(f)) { dead = true; break; } } // stop on first kill
    dead ? killed++ : alive.push(m.desc);
  }
  console.log(`score ${killed}/${list.length} = ${Math.round((killed / list.length) * 100)}%`, alive);
}
evaluate(weak);
evaluate(strong);
```

Note the surviving mutants name the *exact* missing tests. That is more actionable than a coverage percentage. (In the browser worker `new Function` works; a real tool must also handle infinite loops through timeouts, shown by Stryker's Timeout status.)

## Equivalent mutants

Some mutants behave identically, so no test can kill them. Example: `i < n` to `i != n` in a counting loop. Detecting that is undecidable in general, so a 100% score is often unreachable. Review survivors rather than chasing the number.

```typescript run
const orig = (n: number) => { let c = 0; for (let i = 0; i < n; i++) c++; return c; };
const mut = (n: number) => { let c = 0; for (let i = 0; i !== n; i++) c++; return c; };
console.log([0, 1, 5, 100].every((n) => orig(n) === mut(n)) ? "same on all non-negative n" : "killed");
```

Strictly, `n = -1` makes the mutant loop forever, so that is equivalent only on the domain. Good interview nuance.

## Exercise: add an operator

Add a mutation that swaps `true` and `false`, and count mutants of the source.

```typescript exercise id=mut
const src = "if (a === true) return false;";
const OPS: [RegExp, string][] = [[/===/g, "!=="]]; // TODO add two boolean operators
let count = 0;
for (const [re] of OPS) count += [...src.matchAll(re)].length;
console.log(count);
```

```text expect id=mut
3
```

```typescript solution id=mut
const src = "if (a === true) return false;";
const OPS: [RegExp, string][] = [[/===/g, "!=="], [/\btrue\b/g, "false"], [/\bfalse\b/g, "true"]];
let count = 0;
for (const [re] of OPS) count += [...src.matchAll(re)].length;
console.log(count);
```

## Exercise: kill the survivor

Add one test so the `>=` to `>` mutant dies.

```typescript exercise id=kill
const orig = (n: number) => n >= 18;
const mut = (n: number) => n > 18;
const tests: [number, boolean][] = [[10, false], [30, true]]; // TODO
console.log(tests.some(([n, w]) => mut(n) !== w) ? "killed" : "survived");
```

```text expect id=kill
killed
```

```typescript solution id=kill
const orig = (n: number) => n >= 18;
const mut = (n: number) => n > 18;
const tests: [number, boolean][] = [[10, false], [30, true], [18, true]];
console.log(tests.some(([n, w]) => mut(n) !== w) ? "killed" : "survived");
```

## Interview check

**Q: What is mutation testing?**
> Injecting small faults and checking tests detect them. It measures test strength, not just execution.

**Q: How do you read a surviving mutant?**
> As a missing or weak test, or an equivalent mutant, or dead code.

**Q: What is an equivalent mutant?**
> A change with no observable effect, so it cannot be killed. Detection is undecidable in general.

**Q: Why is it expensive?**
> Mutants times test runtime. Optimise using per-test coverage, incremental runs and parallelism.

**Q: What are the two underlying hypotheses?**
> Competent programmer, and the coupling effect.
