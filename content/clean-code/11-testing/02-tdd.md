---
title: TDD in practice
description: Red, green, refactor, a worked kata, and where TDD fits badly.
minutes: 11
objectives:
  - Run the red-green-refactor loop
  - Distinguish TDD styles
  - Give a balanced view of TDD
---

## Explain it like I'm 10

Test-driven development, or TDD, means writing a failing test first, then the smallest code to make it pass, then tidying up. Repeating this small loop grows working code with tests already in place.

Think of a treasure hunt where you write the next clue before hiding the treasure. You know exactly what "found it" looks like before you start digging.

Tiny example: write a test that `fizzbuzz(3)` gives "Fizz". It fails. Add just enough code to return "Fizz" for 3. Next test: 5 gives "Buzz". Little by little the full rule appears.

Words to know:
- **Red, green, refactor**: failing test, passing code, then clean up.
- **Kata**: a small practice problem done again and again to build skill.
- **Classicist (Detroit) style**: test real objects working together.
- **Mockist (London) style**: test one object with fakes for its partners.
- **Limits**: TDD helps less for exploring unknown problems or tuning visual design.

## The loop

1. **Red**: write a small failing test, and see it fail.
2. **Green**: make it pass with the simplest code.
3. **Refactor**: clean with tests green.

Seeing red matters, because it proves the test can fail. The value of TDD is in design feedback: difficult-to-test code shows up immediately.

## Kata in cells

```typescript run
let results: string[] = [];
const check = (name: string, got: unknown, want: unknown) =>
  results.push(`${got === want ? "PASS" : "FAIL"} ${name}`);

// Step 1 green: "" -> 0. Step 2: "3" -> 3. Step 3: "1,2" -> 3. Step 4 negative -> throw
function addCsv(input: string): number {
  if (input === "") return 0;
  const numbers = input.split(",").map(Number);
  const negative = numbers.find((n) => n < 0);
  if (negative !== undefined) throw new Error(`negative: ${negative}`);
  return numbers.reduce((a, b) => a + b, 0);
}
check("empty", addCsv(""), 0);
check("single", addCsv("3"), 3);
check("two", addCsv("1,2"), 3);
try { addCsv("1,-2"); } catch (e) { check("neg", (e as Error).message, "negative: -2"); }
console.log(results.join("\n"));
```

## Styles and limits

- **Inside-out (Detroit, classicist)**: start at domain, use real objects.
- **Outside-in (London, mockist)**: start at the acceptance test and mock collaborators.

TDD fits well with well-understood logic and bug fixes (write the failing test first). It fits poorly with exploration: spike first, throw it away, then test-drive. Evidence from studies is mixed; claim benefit carefully.
The 2014 "Is TDD dead?" conversations between Hansson, Fowler and Beck are worth knowing: the concern is test-induced design damage, where indirection is added only for tests.

## Exercise: drive it out

Make all checks pass: `slugify` lowercases, turns runs of non-alphanumerics into one hyphen, and trims hyphens.

```typescript exercise id=slug
function slugify(s: string): string {
  return s; // TODO
}
console.log(slugify("Hello World"));
console.log(slugify("  Clean -- Code! "));
console.log(slugify("a_b"));
```

```text expect id=slug
hello-world
clean-code
a-b
```

```typescript solution id=slug
function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
console.log(slugify("Hello World"));
console.log(slugify("  Clean -- Code! "));
console.log(slugify("a_b"));
```

## Interview check

**Q: Why write the test first?**
> It proves the test can fail, specifies intent, and gives design feedback.

**Q: When do you skip TDD?**
> During exploration or spikes, and in visuals where judgement decides. Add tests when the design settles.

**Q: London versus Detroit?**
> London works outside-in with mocks. Detroit works inside-out with real objects.

**Q: What is test-induced design damage?**
> Layers of indirection added only for mocks, harming clarity.

**Q: How does TDD apply to a bug?**
> Reproduce it with a failing test, fix, and keep it as a regression test.
