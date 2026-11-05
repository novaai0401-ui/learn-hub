---
title: Style tooling
description: ESLint, Prettier, typescript-eslint, Sonar, Ruff, Checkstyle, and CI design.
minutes: 10
objectives:
  - Split formatter, linter, type checker and analyser roles
  - Configure flat config ESLint
  - Adopt gradually in legacy repos
---

## Explain it like I'm 10

Style tools check and fix code automatically so people do not have to. Each tool has one job: a formatter fixes layout, a linter flags likely mistakes, and a type checker checks types. Adding them to an old project works best gradually.

Think of a car. Tyres, brakes and lights each get their own check. You would not ask the tyre gauge to test the lights.

Tiny example: an old repo has 3,000 lint warnings. Instead of fixing all at once, a ratchet says "the count may never go up". Next week it is 2,950, then 2,800, and it only goes down.

Words to know:
- **Formatter**: fixes how code looks, like Prettier or Black.
- **Linter**: finds suspicious patterns, like ESLint or Ruff.
- **Flat config**: ESLint's newer single-file config format, made the default in version 9.
- **Ratchet**: a rule that the number of problems may only fall.
- **Pre-commit hook / CI check**: running these tools automatically before code is accepted.

## One job each

| Tool | Job | Python | Java |
|---|---|---|---|
| Formatter (Prettier) | layout | Black, Ruff format | google-java-format, Spotless |
| Linter (ESLint) | bug and style patterns | Ruff, Pylint | Checkstyle, PMD, Error Prone |
| Type checker (tsc) | types | mypy, Pyright | javac |
| Analyser (SonarQube) | trends, quality gate, security hot spots | same | same |

ESLint deprecated 67 core formatting rules in v8.53, and the maintained versions now live in ESLint Stylistic (`@stylistic`). Prettier's own docs recommend `eslint-config-prettier`, which only switches off conflicting rules, and advise against `eslint-plugin-prettier`: it paints formatting as red squiggles, runs slower than Prettier directly, and adds a layer that can break. Run `prettier --check .` as its own CI step.

## ESLint versions that matter

| Version | Change |
|---|---|
| v8.53 | formatting rules deprecated |
| v9.0 | flat config (`eslint.config.*`) becomes the default |
| v9.24 | bulk suppressions |
| v10.0 (Feb 2026) | `.eslintrc` and `.eslintignore` removed; config is looked up from each linted file's directory upward; Node 20.19, 22.13 or 24 and later required; `/* eslint-env */` comments are errors |

v9 reached end of life on 2026-08-06. The lookup change is the monorepo trap: packages with their own config now use it even when you run from the root, so pass `--config` if you need the old behaviour.

**How flat config resolves.** The file exports an array. For each linted file, ESLint takes every object whose `files` pattern matches (an object with no `files` matches all), and merges them in order, so **later objects win** rule by rule. An object holding only `ignores` is a global ignore. That is why `eslint-config-prettier` goes last.

```js
// eslint.config.mjs
import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";
import prettier from "eslint-config-prettier";

export default defineConfig(
  { ignores: ["dist/**", "coverage/**"] },
  {
    files: ["**/*.ts", "**/*.tsx"],
    extends: [js.configs.recommended, tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      complexity: ["warn", 10],
      "max-depth": ["warn", 3],
      "@typescript-eslint/no-floating-promises": "error",
    },
  },
  prettier,
);
```

`defineConfig` from `eslint/config` replaces the deprecated `tseslint.config()` helper, and it gives you `extends` without spreading arrays by hand. A config in TypeScript (`eslint.config.ts`) also works but needs extra setup, namely `jiti`.

**Prettier defaults** (3.x): `printWidth` 80, `tabWidth` 2, `semi` true, `singleQuote` false, `trailingComma` `"all"` (changed from `"es5"` in 3.0), `arrowParens` `"always"`, `endOfLine` `"lf"`. Prettier is deliberately low on options. `printWidth` is a target, not a hard limit, and it is not a line-length lint.

Sonar's **"Clean as You Code"** approach gates **new code** only, which suits legacy repos. The built-in Sonar way gate checks new-code conditions such as coverage of at least 80% and duplication of at most 3%; conditions vary by version, so read your server's gate. Biome is a single-binary alternative combining formatter and linter.

## Rollout

1. Format everything in one commit; add to `.git-blame-ignore-revs`.
2. Baseline existing errors with ESLint bulk suppressions: `eslint --fix --suppress-all` writes `eslint-suppressions.json`, which you commit. New violations fail; old ones stay quiet. Only rules set to `"error"` are suppressed.
3. Run on staged files in pre-commit (fast), and all files in CI (authoritative).
4. As issues get fixed, ESLint exits non-zero until `eslint --prune-suppressions` removes the stale entries, so the baseline can only shrink. That is a built-in ratchet. For a `warn` rule, promote it to error when the count reaches zero, or hold it with `--max-warnings`.
5. Require a reason on inline suppressions: `// eslint-disable-next-line no-console -- CLI output`. ESLint reports unused disable comments by default in flat config.

```typescript run
const baseline: Record<string, number> = { "a.ts": 3, "b.ts": 0 };
const current: Record<string, number> = { "a.ts": 3, "b.ts": 2 };
const fail = Object.keys(current).filter((f) => current[f] > (baseline[f] ?? 0));
console.log(fail.length ? `new issues in ${fail}` : "ok");
```

## Exercise: resolve a flat config

Simulate the merge: apply every config object whose `ext` matches the end of the file name, or which has no `ext`, in order, later rules overriding earlier ones. Real ESLint uses globs; a suffix is the simplification here.

```typescript exercise id=flatconf
type Cfg = { ext?: string; rules: Record<string, string> };
const config: Cfg[] = [
  { rules: { complexity: "warn", "no-unused-vars": "error" } },
  { ext: ".ts", rules: { "no-unused-vars": "off" } },
  { ext: ".test.ts", rules: { complexity: "off" } },
];
function resolve(file: string, configs: Cfg[]): Record<string, string> {
  return {}; // TODO
}
const show = (r: Record<string, string>) => Object.keys(r).sort().map((k) => `${k}=${r[k]}`).join(" ");
for (const file of ["a.js", "a.ts", "a.test.ts"]) console.log(show(resolve(file, config)));
```

```text expect id=flatconf
complexity=warn no-unused-vars=error
complexity=warn no-unused-vars=off
complexity=off no-unused-vars=off
```

```typescript solution id=flatconf
type Cfg = { ext?: string; rules: Record<string, string> };
const config: Cfg[] = [
  { rules: { complexity: "warn", "no-unused-vars": "error" } },
  { ext: ".ts", rules: { "no-unused-vars": "off" } },
  { ext: ".test.ts", rules: { complexity: "off" } },
];
function resolve(file: string, configs: Cfg[]): Record<string, string> {
  const matching = configs.filter((c) => !c.ext || file.endsWith(c.ext));
  return Object.assign({}, ...matching.map((c) => c.rules));
}
const show = (r: Record<string, string>) => Object.keys(r).sort().map((k) => `${k}=${r[k]}`).join(" ");
for (const file of ["a.js", "a.ts", "a.test.ts"]) console.log(show(resolve(file, config)));
```

## Exercise: ratchet

Fail if the total count rose; otherwise lower the baseline. Print `fail` or the new baseline.

```typescript exercise id=ratchet
function ratchet(baseline: number, current: number): string {
  return ""; // TODO
}
console.log(ratchet(10, 12), ratchet(10, 10), ratchet(10, 7));
```

```text expect id=ratchet
fail 10 7
```

```typescript solution id=ratchet
function ratchet(baseline: number, current: number): string {
  return current > baseline ? "fail" : String(Math.min(baseline, current));
}
console.log(ratchet(10, 12), ratchet(10, 10), ratchet(10, 7));
```

## Interview check

**Q: ESLint versus Prettier?**
> Prettier handles layout. ESLint finds code problems. Keep them separate.

**Q: How do you add lint to a legacy repo?**
> Commit a bulk suppressions file, gate new code, and prune as issues get fixed so the baseline only falls.

**Q: Why should `eslint-config-prettier` come last?**
> Flat config merges in order and later objects win, so it must be last to switch off whatever earlier presets enabled.

**Q: What broke for monorepos in ESLint v10?**
> Config lookup starts at each linted file, not the working directory, so nested configs now apply.

**Q: Pre-commit or CI?**
> Both: pre-commit for speed, CI as the source of truth, since hooks can be skipped.

**Q: What is a quality gate?**
> Pass or fail thresholds in analysis, usually on new code: coverage, bugs, duplication.

**Q: What does `no-floating-promises` need?**
> Type information, so typed linting.
