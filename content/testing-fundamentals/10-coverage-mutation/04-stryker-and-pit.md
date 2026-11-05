---
title: Stryker and PIT in production
description: Configuration, states, formulas, performance and where to use mutation testing.
minutes: 11
objectives:
  - Configure Stryker and PIT
  - Calculate mutation score
  - Roll it out cheaply
---

## Explain it like I'm 10

Stryker for JavaScript and PIT for Java are the main real tools for mutation testing. This lesson shows how to set them up, what results they report, how they calculate scores, how to make them fast enough, and where it is worth using them.

It is like moving from a home fire drill to a professional fire inspector who checks every room with special equipment. They are thorough but slow, so you start with the most important rooms.

Tiny example: Stryker reports 80 killed, 10 survived, 5 timed out and 5 with no coverage. Timed-out mutants count as detected, just like killed ones, because the mutant usually caused an endless loop. Those with no coverage were never run by any test. You can make the build fail if the score drops below a set break threshold.

Words to know:
- Stryker: a mutation testing tool for JavaScript and TypeScript.
- PIT: a mutation testing tool for Java.
- Mutant status: killed, survived, timeout, no coverage and so on.
- Mutation score: the share of mutants detected.
- Break threshold: the score below which the build fails.
- Incremental run: only testing mutants in changed code to save time.

## StrykerJS

```bash
npm i -D @stryker-mutator/core @stryker-mutator/vitest-runner @stryker-mutator/typescript-checker
npx stryker run
```

```json
{
  "testRunner": "vitest",
  "mutate": ["src/pricing/**/*.ts", "!src/**/*.test.ts"],
  "checkers": ["typescript"],
  "coverageAnalysis": "perTest",
  "incremental": true,
  "thresholds": { "high": 80, "low": 60, "break": 70 },
  "reporters": ["clear-text", "progress", "html"]
}
```

Defaults worth knowing: `coverageAnalysis` is `perTest`; `incremental` is false; `thresholds` is `{high: 80, low: 60, break: null}`, so a build never fails unless you set `break`. Stryker also targets .NET (Stryker.NET) and Scala (Stryker4s). Stryker works with **mutant schemata**: all mutants compile into one instrumented copy, switched on at runtime, avoiding a rebuild per mutant.

## PIT (Java)

```xml
<plugin>
  <groupId>org.pitest</groupId>
  <artifactId>pitest-maven</artifactId>
  <version><!-- pin a current version --></version>
  <configuration>
    <targetClasses><param>com.acme.pricing.*</param></targetClasses>
    <targetTests><param>com.acme.pricing.*Test</param></targetTests>
    <mutationThreshold>70</mutationThreshold>
  </configuration>
  <dependencies>
    <dependency>
      <groupId>org.pitest</groupId>
      <artifactId>pitest-junit5-plugin</artifactId>
      <version><!-- pin --></version>
    </dependency>
  </dependencies>
</plugin>
```

```bash
mvn test-compile org.pitest:pitest-maven:mutationCoverage
mvn -DwithHistory test-compile org.pitest:pitest-maven:mutationCoverage
```

The JUnit 5 plugin goes on PIT's classpath, under the plugin's `<dependencies>`, not your project's. In Gradle, `junit5PluginVersion` does this. Versions are coupled: `pitest-junit5-plugin` 1.2.3 needs PIT 1.19.4 or later, so upgrade the two together.

PIT mutates **bytecode**, not source, which makes it fast, and it uses coverage to run only relevant tests. `withHistory` speeds up reruns. Python's options are mutmut and Cosmic Ray.

## The official formulas

- Detected = killed + timeout
- Undetected = survived + no coverage
- Covered = detected + survived
- Valid = detected + undetected (runtime and compile errors, and ignored, are excluded)
- **Mutation score** = detected / valid × 100
- **Score of covered code** = detected / covered × 100

```typescript run
const r = { killed: 70, timeout: 5, survived: 15, noCoverage: 10, compileError: 20 };
const detected = r.killed + r.timeout;
const valid = detected + r.survived + r.noCoverage;
const covered = detected + r.survived;
console.log("mutation score", ((detected / valid) * 100).toFixed(1));
console.log("covered score", ((detected / covered) * 100).toFixed(1));
```

## Rollout

Do not run it on everything. Target high-risk modules. Run nightly or on the diff only: Google's practice (Petrović et al., "Practical Mutation Testing at Scale", IEEE TSE) mutates only changed lines, filters likely-irrelevant mutants, caps them per line and per review, and surfaces them in code review rather than as a score. Across 760,000 changes it evaluated almost 17 million mutants and surfaced about 2 million. Filter uninteresting mutants (log messages). Set `break` from your baseline, and then ratchet.

## Exercise: compute both

Compute both scores with one decimal.

```typescript exercise id=score
const s = { killed: 40, timeout: 0, survived: 10, noCoverage: 50, runtimeError: 5 };
console.log("TODO");
```

```text expect id=score
40.0 80.0
```

```typescript solution id=score
const s = { killed: 40, timeout: 0, survived: 10, noCoverage: 50, runtimeError: 5 };
const detected = s.killed + s.timeout;
const valid = detected + s.survived + s.noCoverage;
const covered = detected + s.survived;
console.log(((detected / valid) * 100).toFixed(1), ((detected / covered) * 100).toFixed(1));
```

## Interview check

**Q: Mutation score formula?**
> Detected divided by valid mutants, where detected is killed plus timeout, and invalid mutants are excluded.

**Q: Do timeouts count as killed?**
> They count as detected, since the mutant usually caused an infinite loop.

**Q: How is PIT different from Stryker?**
> PIT mutates JVM bytecode; StrykerJS mutates source with mutant schemata.

**Q: How do you make it affordable?**
> Per-test coverage, incremental or diff-based runs, parallelism, and critical modules only.

**Q: Would you fail a build on mutation score?**
> Only on critical modules from a measured baseline, because equivalent mutants make 100% unreachable.
