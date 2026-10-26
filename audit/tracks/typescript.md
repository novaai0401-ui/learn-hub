# TypeScript track audit (finishing pass)

Auditor: independent pass, 2026-10-26. Checklist: `## TypeScript` in `audit/interview-topics.md` (9 hands-on tasks + 4 added).
Earlier history (core/senior/top-20 at 100%) is in `audit/coverage-audit-v1.md` and `audit/coverage-audit.md`.
Local compiler used for every compile-error claim: `npx tsc` 5.9.3, `--strict`, scratch files under the session scratchpad (`typescript-tsc*`).
Cells strip types with Sucrase and run in **sloppy mode** (found during this audit, see run-cell fixes); no type checking.

Final verify line: `41 lessons, 81 exercises, 81 passed, 0 failed, 0 structural problems, 0 run-cell warnings`

## Hands-on score

| Round | Covered | Partial | Missing | Score |
|---|---|---|---|---|
| Round 1 (9 listed + 4 added = 13) | 9 | 2 | 2 | 9/13 = 69.2% |
| Round 2 (after fills, re-graded) | 13 | 0 | 0 | **13/13 = 100%** |

Against the original 9-item list alone, round 1 was 7 Covered, 2 Partial (77.8%).

Added tasks came from WebSearch (3+ sources: type-challenges repo / Total TypeScript DeepPartial workshop, GeeksforGeeks + typescriptcenter UnionToIntersection write-ups, Simplilearn TS interview guide, debounce live-coding prompts) and the existing techinterview.org `getProperty` question.

## Per-task grades (final)

| # | Task | R1 | Final | Evidence |
|---|---|---|---|---|
| 1 | Utility types from scratch (MyPartial, MyPick, MyOmit, MyReturnType, MyAwaited, DeepReadonly) | Partial (MyAwaited static only; MyReturnType only in a run cell) | Covered | 05/05 exercise `partial-update` (MyPartial), run cells MyPick/MyOmit/StrictOmit, **new exercise `my-awaited`** (MyReturnType + recursive thenable-aware MyAwaited, types confirmed with tsc), 09/01 `deep-freeze` (DeepReadonly) |
| 2 | Type guard / assertion function narrowing a union | Covered | Covered | 03/04 `is-product`, `assert-env` |
| 3 | State machine / API response with discriminated unions + exhaustive switch | Covered | Covered | 03/03 `traffic`, `api-result`; 08/02 `cart-reducer` |
| 4 | Generic `fetchJson<T>` and typed event emitter | Partial (emitter checked; `fetchJson`/`getJson` static only) | Covered | 07/03 `typed-emitter`; **new 07/04 exercise `fetch-json`** (guard-validated `fetchJson<T>`, no `as T`) |
| 5 | Type `pipe`/`compose` | Covered | Covered | 09/04 `typed-pipe` |
| 6 | Convert JS module to strict TS (noImplicitAny, null errors) | Covered | Covered | 10/01 `jsdoc-to-ts`, 10/03 `strict-null-fix` |
| 7 | `.d.ts` for untyped lib; module augmentation | Covered | Covered | 06/03 `merged-plugin` (interface merging), `ambient-flags` (`declare` + guard), Express augmentation in 06/03 and 08/03 |
| 8 | Typed validator schema, derive type with infer | Covered | Covered | 07/04 `mini-zod` |
| 9 | Debug a variance error (callback parameter assignability) | Covered | Covered | 04/03 `readonly-cov`, `contra` |
| 10 | (added) Signature-preserving `debounce` (tuple-typed args, `cancel`) | Missing | Covered | **new 07/03 exercise `debounce`** with injected fake clock (deterministic, no sleeps); `@ts-expect-error` on wrong arg order confirmed with tsc |
| 11 | (added) `UnionToIntersection` | Covered | Covered | 09/02 `merge-all` |
| 12 | (added) Generic `getProperty<T, K extends keyof T>` | Covered | Covered | 04/01 `pick`; run cell `prop` |
| 13 | (added) Typed API client from a route map (`Promise<Routes[P]>`) | Missing | Covered | new 07/04 `fetch-json` exercise, `api<P extends keyof Routes>` |

## Example cells against prose (check 2)

92 run cells dumped and read in full. Mismatches fixed:

1. **02/02 "Typing `this`"**: the cell's `try/catch` around a detached method call printed nothing (output was `1 2` / `3`) while the code and prose promised "detached call crashed: TypeError". Cause: cells run in sloppy mode, so the object-literal method got `this === globalThis` and silently produced `NaN`. Fixed the cell to use a class (class bodies are always strict), with a comment explaining sloppy vs strict. Re-dumped: output now `1 2` / `detached call crashed: TypeError` / `3`. TS2684 message confirmed with tsc.
2. **03/03 "Destructuring keeps the link (TS 4.6+)"**: the comment claimed the destructured discriminant narrows a `...rest` element, but the code needed casts (it does not narrow rest). Rewrote with a real 4.6 sibling-binding example (`{ ok, payload }`) and kept the 4.4 const-alias case; both compile cast-free under tsc 5.9.3. Output unchanged (`value 1 / failed: nope`).
3. **04/04 prose**: "return types never act as inference sites" contradicted 04/01's own cell (`const nums: number[] = make()` infers `T` from the contextual return type). Reworded: the contextual type is an inference source, lower priority than arguments.

Compile-error claims checked with tsc (scratch `typescript-tsc3/claims.ts`, 19 claims): all matched except
4. **02/04** excess-property comment said TS2353; real code is **TS2561** ("…but 'timeout' does not exist… Did you mean to write 'timeoutMs'?"). Fixed.
5. **05/04** `"12 px"` was claimed to fail `${number}px`; tsc **accepts** it (`"12 "` converts to a number). Comment and the Interview-check answer fixed to use `"12em"`/`"abc"` and to note the whitespace gap.
6. **03/02** guard table said `"key" in x` narrows raw `unknown`; tsc gives TS18046 on `unknown`, it only narrows `object`-typed values. Fixed.

## Hand-checked exercises (check 3)

Worked out by hand from JS/TS semantics and compared with `expect`: `partial-update`, `retry`, `typed-emitter` (argument evaluation order puts handler logs before `2 1 0`), `abortable`, `mini-zod` (key order, optional key stripped, `[]` rejected as object), `merged-plugin`, `ambient-flags` (`typeof` on undeclared global, `?? false`), `traffic`, `cache` (Map insertion-order eviction), `deep-freeze` (relies on the cell's `"use strict"`: frozen-property writes throw only in strict mode; array `push` throws in both), `migration-report` (2/6 rounds to 33), `group-by`; plus the three new exercises `my-awaited`, `debounce` (timer trace 0→100→150→200, cancel, 499/500 boundary), `fetch-json`. **15 checked, 0 wrong.**

## Fact corrections (check 4)

Sources: Visual Studio Magazine (TS 6.0 release, 2026-03-23; TS 7.0 RC, 2026-06), The New Stack (6.0 RC), Node v22.12.0 / v20.19.0 release notes, Microsoft devblog on `NoInfer` (5.4).

- **TS 6.0 defaults** (new callout in 10/02): `strict` on by default, `module` esnext, latest `target`, `types: []`; deprecations of `es5`, `node`/`node10`, `classic`, `baseUrl`, `outFile`, AMD/UMD/System, `esModuleInterop: false`, with `ignoreDeprecations: "6.0"`; 7.0 is the Go-native compiler.
- 03/05: `strict` "umbrella" now notes it is the default since 6.0 (off in 5.x).
- 10/04: `node10` row now "deprecated in TS 6.0, removed in 7.0"; `esModuleInterop` "turn it on in every new project" now notes 6.0 deprecates `false`.
- 07/02: ES5 `extends Error` note now says `target: es5` is deprecated in 6.0.
- 10/04: "Node 22+ can `require()` ESM" corrected to unflagged in Node 20.19+ / 22.12+, and only without top-level `await`.
- Verified unchanged: `satisfies` 4.9, `Awaited` 4.5, key remapping 4.1, variance annotations and `infer X extends` 4.7, `NonNullable` as `T & {}` 4.8, const type params 5.0, standard decorators 5.0, `Symbol.metadata` 5.2, `NoInfer` 5.4, inferred type predicates / `isolatedDeclarations` / JSDoc `@import` 5.5, `erasableSyntaxOnly` 5.8, union cap 100,000, React 18 `FC` without implicit `children`.
