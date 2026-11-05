---
title: Mutation testing and AI
description: "Classic mutation from scratch, then LLM-generated realistic mutants as in Meta's ACH."
minutes: 14
objectives:
  - Implement a mutation tester with ast
  - Explain equivalent mutants and mutation score
  - Describe how LLMs change mutation testing
---

## Explain it like I'm 10

Mutation testing checks how good your tests are. It makes small deliberate bugs in your code, called mutants, and sees whether your tests catch them. Classic tools make simple changes; newer work uses AI to make more realistic bugs.

It is like a fire drill. You start a pretend fire to check the alarms go off. Classic drills use the same simple pretend fire every time. AI drills invent fires that look like the ones that really happen in your building.

Tiny example: 10 mutants, such as changing "greater than" to "greater than or equal". Your tests catch 7. The mutation score is 7 out of 10, and the 3 survivors show where tests are missing. Meta's ACH work used AI to write mutants for specific risks, such as privacy bugs, and tests to catch them.

Words to know:
- Mutation testing: adding small bugs to check whether tests catch them.
- Mutant: a version of the code with one small change.
- Killed mutant: one that a test catches.
- Surviving mutant: one no test catches.
- Mutation score: the share of mutants killed.
- ACH: Meta's system that uses AI to generate mutants and tests.

> **Status:** mutation testing is established. LLM mutants are emerging, with evidence mainly from one company.

## Established: mutation testing

Change the code a little (a *mutant*); if tests still pass, the mutant **survived** and your tests have a gap. Mutation score = killed / (total - equivalent). Tools: Stryker (JS and others), PIT (Java), mutmut (Python).

```python run
import ast

SRC = "def is_adult(age):\n    return age >= 18\n"

class Flip(ast.NodeTransformer):
    SWAP = {ast.GtE: ast.Gt, ast.Gt: ast.GtE, ast.Lt: ast.LtE, ast.LtE: ast.Lt}
    def __init__(self):
        self.done = False
    def visit_Compare(self, n):
        t = type(n.ops[0])
        if not self.done and t in self.SWAP:
            n.ops[0] = self.SWAP[t]()
            self.done = True
        return n

def load(tree):
    ns = {}
    exec(compile(tree, "m", "exec"), ns)
    return ns["is_adult"]

def mutant():
    return load(Flip().visit(ast.parse(SRC)))

weak = lambda f: f(30) is True and f(5) is False
strong = lambda f: weak(f) and f(18) is True

print("original passes:", weak(load(ast.parse(SRC))), strong(load(ast.parse(SRC))))
print("mutant killed by weak:", not weak(mutant()))
print("mutant killed by strong:", not strong(mutant()))
```

Both test suites have 100% line coverage of this function, and only one finds the boundary mutant. That is why mutation is a stronger adequacy measure than coverage.

Classic problems: **cost** (many mutants, each needing a test run), **equivalent mutants** (behaviour is unchanged, so they cannot be killed), and **unrealistic mutants** that do not resemble real faults.

## Established at one company, emerging as general practice: LLM mutants

Meta's ACH ("Mutation-Guided LLM-based Test Generation at Meta", Harman et al., 2025) aims mutation at a concern: engineers describe a class of fault (a privacy issue), an LLM writes mutants realistic for this code, an equivalence detector drops the unkillable, and another LLM writes tests to kill the mutant. Reported figures: across 10,795 Android Kotlin classes, 9,095 mutants and 571 privacy-hardening tests; engineers accepted 73% of the tests offered and judged 36% privacy relevant. The equivalence detector scored precision 0.79 and recall 0.47, rising to 0.95 and 0.96 with simple pre-processing. The paper notes that 277 of those 571 tests would have been discarded by a filter based only on line coverage. These come from one company's deployment, on one concern, so treat them as promising evidence rather than a general result.

Mutants also test **evals**: inject a known bad prompt or a planted hallucination and check the eval goes red. If the suite stays green, the suite is weak.

## Exercise: mutation score

```python exercise id=mut
# mutants: list of functions; tests: list of test(f)->bool (True means test passes).
# A mutant is killed if any test fails. Return (killed, survivors' indexes).
def run(mutants, tests):
    return 0, []  # TODO

orig = lambda a, b: a + b
muts = [lambda a, b: a - b, lambda a, b: a * b, lambda a, b: b + a]
tests = [lambda f: f(2, 2) == 4, lambda f: f(0, 0) == 0]
print(run(muts, tests))
tests2 = tests + [lambda f: f(1, 3) == 4]
print(run(muts, tests2))
```
```python solution id=mut
def run(mutants, tests):
    surv = [i for i, m in enumerate(mutants) if all(t(m) for t in tests)]
    return len(mutants) - len(surv), surv

orig = lambda a, b: a + b
muts = [lambda a, b: a - b, lambda a, b: a * b, lambda a, b: b + a]
tests = [lambda f: f(2, 2) == 4, lambda f: f(0, 0) == 0]
print(run(muts, tests))
tests2 = tests + [lambda f: f(1, 3) == 4]
print(run(muts, tests2))
```
```text expect id=mut
(1, [1, 2])
(2, [2])
```

Mutant 2 (`b + a`) is equivalent: no test can kill it. Mutant 1 survives until a better input arrives, since 2*2 = 2+2 and 0*0 = 0+0.

## Interview check

**Q: What is mutation testing?**
> Plant small faults and check that tests catch them. Survivors reveal gaps. It measures whether tests detect, not just execute.

**Q: What is an equivalent mutant?**
> A change with no observable behaviour change. It cannot be killed, so it pollutes the score, and detecting them is undecidable in general.

**Q: How do LLMs improve mutation testing?**
> Realistic, targeted mutants by concern, equivalence filtering, and generating the killing test. Meta's ACH is the known case.

**Q: Coverage or mutation score?**
> Coverage is cheap and finds untested code. Mutation shows test strength. Use mutation on critical modules, or on diffs, for cost reasons.

**Q: How would you apply mutation to an eval suite?**
> Inject known-bad behaviour (a planted fabrication, a broken retriever, a weakened prompt) and require the suite to go red.

