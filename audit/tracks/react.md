# React & Redux track audit

Auditor: independent pass, 2026-10-26. Checklist: `audit/topics/react.md` (30 core, 14 senior + 14 added, 20 top questions, 10 hands-on + 6 added). Every lesson in `content/react/` was read in full; grades cite the passage, not headings.

## Final scores

| Area | Round 1 (strengthened checklist) | Round 2 (final) |
|---|---|---|
| Core (30) | 30 Covered, 0 Partial, 0 Missing = 100% | 30 Covered = **100%** |
| Senior (28) | 13 Covered, 13 Partial, 2 Missing = 46.4% | 28 Covered = **100%** |
| Top-20 (20) | 20 Covered = 100% | 20 Covered = **100%** |
| Hands-on (16) | 10 Covered, 2 Partial, 4 Missing = 62.5% | 16 Covered = **100%** |

Against the author's original checklist, round 1 was core 30/30, senior 12/14 (S4 and S13 Partial), top-20 20/20, hands-on 10/10.

Two rounds: round 1 audit and fill, round 2 re-grade of every changed item (all Covered, no third round needed).

Final verify line: `50 lessons, 69 exercises, 69 passed, 0 failed, 0 structural problems, 0 run-cell warnings` (was 46 lessons, 56 exercises).

## Per-item grades (final)

Core
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | JSX compiles to calls | Covered | 02/01 "The transform", "What an element is" |
| 2 | props, state, immutability | Covered | 02/02 all sections |
| 3 | render vs commit | Covered | 02/03 "Three steps", "Why a component renders" |
| 4 | lists, keys, `0 &&` | Covered | 02/04, 02/01 exercise text-of |
| 5 | diff heuristics | Covered | 03/01 "Two heuristics", "A working model" |
| 6 | keys as identity, reset | Covered | 03/02 "The rule", "Ternaries at the same position" |
| 7 | Fiber, lanes | Covered | 03/03 |
| 8 | useState, rules of hooks | Covered | 04/01 |
| 9 | useEffect deps, cleanup, stale closures | Covered | 04/02 |
| 10 | useLayoutEffect, useRef, useId | Covered | 04/03 |
| 11 | useMemo/useCallback/memo | Covered | 04/04 |
| 12 | useReducer, useContext | Covered | 04/05 |
| 13 | custom hooks, debounce, abort | Covered | 05/01 |
| 14 | StrictMode | Covered | 05/02 |
| 15 | useSyncExternalStore, tearing | Covered | 05/03 |
| 16 | controlled vs uncontrolled | Covered | 05/04 |
| 17 | automatic batching | Covered | 06/01 |
| 18 | transitions, deferred values | Covered | 06/02 |
| 19 | error boundaries, portals, Suspense, lazy | Covered | 06/03 |
| 20 | React 19 Actions, use, ref as prop | Covered | 06/04 |
| 21 | RSC concept, Compiler | Covered | 06/05 |
| 22 | lifting state, context pitfalls | Covered | 07/01 |
| 23 | Redux principles, createStore | Covered | 07/02 |
| 24 | middleware, thunk, saga vs thunk | Covered | 07/03 |
| 25 | reselect | Covered | 07/04 |
| 26 | createSlice/Immer, configureStore, createAsyncThunk | Covered | 08/01, 08/02 |
| 27 | entity adapter | Covered | 08/03 |
| 28 | RTK Query vs alternatives | Covered | 08/04 |
| 29 | accessibility | Covered | 09/04 |
| 30 | RTL, Jest/Vitest | Covered | 10/01, 10/02 |

Senior
| # | Item | Grade (R1 if different) | Evidence |
|---|---|---|---|
| 1 | hook list implementation | Covered | 04/01 "A runtime that works the way React does" |
| 2 | stale closures, fixes | Covered | 04/02 "Stale closures" |
| 3 | re-render causes, cost of memo | Covered | 09/01 |
| 4 | Profiler, virtualization | Covered (R1 Partial: one-line flamegraph mention) | 09/02 "Reading the Profiler flamegraph", exercise profiler-read |
| 5 | context re-renders, selectors, splitting | Covered | 09/03 Fix 1-4, 07/01 "Pitfalls" |
| 6 | tearing | Covered | 05/03 |
| 7 | transition semantics, lanes | Covered | 06/02, 03/03 |
| 8 | state classification | Covered | 08/04 "Classify state first" |
| 9 | normalisation | Covered | 08/03 |
| 10 | saga vs thunk vs listener | Covered | 07/03 table, 07/05 |
| 11 | large-app architecture | Covered | 10/03 |
| 12 | React Compiler | Covered | 06/05, 04/04 |
| 13 | RSC vs SSR, cross-link Next.js | Covered (R1 Partial: plain-text reference, no link) | 06/05 links to five Next.js lessons |
| 14 | fetch race conditions | Covered | 05/01, 11/02 |
| 15 | controlled/uncontrolled `key` reset pattern | Covered (R1 Partial: key reset only in 03/02) | 05/04 "Fully controlled or fully uncontrolled, and the key reset", exercise key-reset |
| 16 | forwardRef in 19, useImperativeHandle, refs vs state | Covered (R1 Partial: one line each) | 04/03 "forwardRef in React 19", "useImperativeHandle", "Refs vs state, precisely", exercise imperative-handle |
| 17 | Profiler flamegraph reading | Covered (R1 Partial) | 09/02 as above |
| 18 | hydration 18/19, hydrateRoot errors | Covered (R1 Partial: 12/02 scenario 6 only) | 06/06 "Hydration", "When the client render does not match", exercise hydration-boundary |
| 19 | `<Activity>` | Covered (R1 Partial: three lines in 03/02) | 06/06 "`<Activity>` (React 19.2)" table, run cell, exercise activity-semantics |
| 20 | useEffectEvent stability | Covered (R1 Partial: stability stated, rules absent) | 06/06 "useEffectEvent: status and rules", 04/02 |
| 21 | `cache()` | Covered (R1 Missing) | 06/06 "cache() (Server Components)", exercise request-cache |
| 22 | form Actions with useFormStatus | Covered (R1 Partial: code only) | 06/04 "Form actions and useActionState" bullets |
| 23 | multiple React copies in micro-frontends | Covered (R1 Partial: one Q&A, one scenario) | 10/03 "Multiple copies of React", 12/02 scenario 8 |
| 24 | class components, lifecycles | Covered (R1 Missing) | 02/05 "The lifecycle, by phase", model, exercise lifecycle-order |
| 25 | getDerivedStateFromError/componentDidCatch | Covered | 06/03 "Error boundaries", 02/05 table and Q&A |
| 26 | synthetic events, delegation at root | Covered (R1 Partial: one Q&A in 01/02) | 02/05 "Synthetic events and delegation", exercise event-dispatch |
| 27 | RTK Query internals | Covered (R1 Partial: tags only, some facts wrong) | 08/05 all sections, three exercises |
| 28 | redux-saga runtime | Covered (R1 Partial: static only) | 07/05 runner, takeLatest cell, two exercises |

Top-20: all Covered in both rounds. Evidence: Q1 02/03; Q2 02/04, 03/01; Q3 03/03; Q4 04/01; Q5 04/02; Q6 04/03; Q7 04/04; Q8 05/02; Q9 06/01; Q10 06/02, 05/01; Q11 06/03; Q12 05/04; Q13 06/04; Q14 06/05; Q15 07/01, 09/03; Q16 07/02; Q17 08/01; Q18 07/04; Q19 07/03, 08/04; Q20 11/02.

Hands-on
| # | Task | Grade (R1 if different) | Evidence |
|---|---|---|---|
| 1 | createElement + keyed reconciler | Covered | 03/01 run cell, count-ops |
| 2 | hooks runtime | Covered | 04/01, 04/02, 11/04 |
| 3 | createStore, combineReducers, applyMiddleware | Covered | 07/02, 07/03 |
| 4 | createSelector | Covered | 07/04 |
| 5 | Immer-like produce | Covered | 08/01 |
| 6 | entity adapter | Covered | 08/03 |
| 7 | useDebounce / useFetch abort | Covered | 05/01 |
| 8 | autocomplete race guard | Covered | 11/02 |
| 9 | todo reducer + tests | Covered | 11/01, 10/02 |
| 10 | infinite scroll + windowing | Covered | 11/03, 09/02 |
| 11 | saga effect runner | Covered (R1 Missing) | 07/05 saga-take-every, saga-poll-cancel |
| 12 | RTK Query lifetime, polling, optimistic | Covered (R1 Partial: tags-refetch only) | 08/05 rtkq-polling, rtkq-keep-unused, rtkq-optimistic |
| 13 | event dispatch and lifecycle order | Covered (R1 Missing) | 02/05 event-dispatch, lifecycle-order |
| 14 | hydration recovery, request cache | Covered (R1 Missing) | 06/06 hydration-boundary, request-cache |
| 15 | imperative handle, key reset | Covered (R1 Partial: quiz only) | 04/03 imperative-handle, 05/04 key-reset |
| 16 | flamegraph reading | Covered (R1 Missing) | 09/02 profiler-read |

## Fact corrections

1. 01/02 version table: fragments credited to 16.0. `<Fragment>`/`<>` arrived in 16.2 (Nov 2017); fixed.
2. 04/03: "React 18 removed the old SSR warning" for `useLayoutEffect`. React 18 still warned; React 19 removed it. Fixed.
3. 04/03 `useId` format (hedged "changed in 19.x"): now exact per the React changelog: `:r1:` in 18 and 19.0, `«r1»` in 19.1, `_r_1_` in 19.2 (`_R_` prefix for server-generated ids), plus `identifierPrefix`.
4. 06/03: "Since React 17 an uncaught render error unmounts the whole root". This behaviour dates from React 16; fixed.
5. 06/05 compiler lint rules (hedged "current releases"): first shipped in `eslint-plugin-react-hooks` 6.1.1 as the opt-in `recommended-latest` preset; 7.0.0 (Oct 2025) enabled them in `recommended`. Source: the plugin CHANGELOG.
6. 08/04 RTK Query invalidation: "after a mutation succeeds… refetches those with subscribers" was incomplete. Invalidation fires on fulfilled **and rejected-with-value** mutations (middleware matcher), unsubscribed invalidated entries are **removed**, and `invalidationBehavior` defaults to `"delayed"`. Fixed in prose, the interview answer and the rapid-fire table (12/01).
7. 08/04 simplification note said unsubscribed invalidated entries are "marked for removal on their own timer". Wrong: the middleware dispatches `removeQueryResult` immediately. Fixed; the model was already correct.
8. 08/04: "TanStack Query … richer features like infinite queries". Outdated: RTK Query has had `infiniteQuery` since RTK 2.6. Fixed in the comparison table and the interview answer.
9. 05/01 race-fetch exercise and solution waited with `setTimeout(r, 60)`, a fixed sleep. They now await their own request promises.
10. Next.js cross-links: three plain-text references (01/02, 06/05, 12/03) now link to specific lessons under `/learn/nextjs/...`. The new lesson 06/06 also links to the caching lessons.

RTK Query facts in the new 08/05 were checked against the docs (`keepUnusedDataFor` 60 s default with endpoint override, `refetchOnMountOrArgChange` default false, `setupListeners` requirement, `updateQueryData` existing-entry-only, `upsertQueryData` replace, invalidate-instead-of-undo advice, `overrideExisting` false/true/"throw") and the middleware source (lowest polling interval among subscribers, `skipPollingIfUnfocused` OR across polling subscribers).

## Expected outputs checked by hand

I derived each expected output from how the real system behaves, then compared it with the `expect` block. All matched, and no solution encoded wrong behaviour.
- 03/01 keyed diff run cell (`setProp ul class=x, move li#a, setProp li#a title=A, move li#b, insert li#e, remove li#c`) and count-ops (`move 2` for c,a,b; `insert 1, move 1` for b,c,a,z), using the `lastPlacedIndex` rule
- 06/01 batching run cell (1 render; flushSync 1 then total 2, because the first microtask flush absorbs "B") and batch-renders (`1 {"a":3,"b":2}`, `1`, `2`)
- 06/02 interruption log (discard "r" at 1/3; commits for "rea" at t6 and "reac" at t11)
- 03/03 next-lanes, 03/02 kept-or-reset, 04/02 deps-changed (NaN equal, 0/-0 differ), 04/04 memo-compare, 07/03 mw-order (onion order), 07/04 memo-total (23, 2 computations), 04/05 cart-reducer, 08/02 request-id and the thunk lifecycle cell (abort gives "Aborted"), 08/04 tags-refetch, 09/02 window maths and variable-window, 11/02 autocomplete timeline and lru, 11/03 cursor vs offset and focus-trap, 11/04 mini runtime log, 12/01 true-false truth table
- New exercises: lifecycle-order, event-dispatch, imperative-handle, key-reset, hydration-boundary, activity-semantics, request-cache (4 calls), saga-take-every, saga-poll-cancel (ticks at 50/1100/2150, cancel at 2500), rtkq-polling, rtkq-keep-unused (105, 8, 7, kept), rtkq-optimistic, profiler-read (12.4/11.0/0.0)

## Run-cell output vs prose

All run cells of all 50 lessons were executed from a scratchpad script (`tsx`, console.log formatted as the app does), and each printed output was compared with what the surrounding text claims. That covers every changed lesson plus well over 15 others. **No mismatches found.** Spot examples: 01/01 "third update writes nothing" (2 writes total), 04/04 "3 computes", 07/01 "Logo renders, Text does not", 12/02 "nested update limit (50)", 11/01 blank edit deletes and toggleAll marks all done.

## Checklist additions

These are recorded under "## Auditor additions" in `audit/topics/react.md`: senior items 15-28, hands-on items 11-16, and the extra sources. React Native is excluded per the brief.

## New and changed lessons

- New: 02/05 class components, lifecycles and synthetic events; 06/06 hydration, Activity, useEffectEvent and cache; 07/05 redux-saga effect runner; 08/05 RTK Query internals
- Extended: 04/03 (forwardRef in 19, useImperativeHandle, refs vs state, exercise), 05/04 (key reset pattern, exercise), 06/04 (useFormStatus details), 09/02 (flamegraph reading, exercise), 10/03 (multiple React copies)
