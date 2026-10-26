# React & Redux: topic checklist (acceptance test)

Track id: `react`. Runtime: `typescript` (Web Worker, no DOM). Real React taught in static `tsx` fences; mechanisms modelled in runnable TS.

Sources consulted (Oct 2026):
- react.dev docs and blog (React 19, 19.2, React Compiler v1.0, 7 Oct 2025): https://react.dev/blog/2025/10/07/react-compiler-1 , https://react.dev/reference/react
- GreatFrontEnd, 100+ React interview questions (2026): https://www.greatfrontend.com/blog/100-react-interview-questions-straight-from-ex-interviewers
- GreatFrontEnd, Senior Redux interview questions: https://www.greatfrontend.com/blog/senior-redux-developer-interview-questions-advanced-topics-and-answers
- GreatFrontEnd, Frontend LLD / machine coding: https://www.greatfrontend.com/blog/frontend-lld-react-machine-coding-questions
- Interview Kickstart, Advanced React for senior engineers (2026): https://www.interviewkickstart.com/interview-questions/advanced-reactjs-interview-questions
- techinterview.org, React rendering deep dive: https://www.techinterview.org/post/3233474938/react-rendering-deep-dive-interview/
- techinterview.org, Autocomplete with debouncing: https://www.techinterview.org/post/3233474941/machine-coding-autocomplete-debouncing/
- Scrimba, React 19 what's new: https://scrimba.com/articles/react-19-whats-new-for-developers/
- Redux / RTK docs: https://redux.js.org , https://redux-toolkit.js.org

## Core topics
| # | Topic | Lesson |
|---|---|---|
| 1 | JSX compiles to createElement / jsx() calls; elements are plain objects | 02/01 |
| 2 | Components, props (read-only), state, immutability | 02/02 |
| 3 | Render phase vs commit phase; what triggers a render | 02/03 |
| 4 | Lists, keys, conditional rendering pitfalls (`0 &&`) | 02/04 |
| 5 | Virtual DOM diff heuristics (type change, keyed children) | 03/01 |
| 6 | Keys as identity: state preservation and reset via key | 03/02 |
| 7 | Fiber, lanes, interruptible rendering (concept) | 03/03 |
| 8 | useState, functional updates, implementing hooks; rules of hooks | 04/01 |
| 9 | useEffect: deps via Object.is, cleanup, stale closures | 04/02 |
| 10 | useLayoutEffect, useRef, useId | 04/03 |
| 11 | useMemo / useCallback / React.memo: when they help | 04/04 |
| 12 | useReducer and useContext | 04/05 |
| 13 | Custom hooks: useDebounce, useFetch with AbortController | 05/01 |
| 14 | StrictMode double invocation | 05/02 |
| 15 | useSyncExternalStore and tearing | 05/03 |
| 16 | Controlled vs uncontrolled forms | 05/04 |
| 17 | Automatic batching (React 18) | 06/01 |
| 18 | useTransition / useDeferredValue | 06/02 |
| 19 | Error boundaries, portals, Suspense, lazy | 06/03 |
| 20 | React 19: Actions, useActionState, useOptimistic, use, ref as prop | 06/04 |
| 21 | Server Components (concept), React Compiler | 06/05 |
| 22 | Lifting state, context pitfalls | 07/01 |
| 23 | Redux principles, createStore, combineReducers | 07/02 |
| 24 | Middleware: thunk, logger; saga vs thunk | 07/03 |
| 25 | Memoized selectors (reselect) | 07/04 |
| 26 | RTK createSlice/Immer, configureStore, createAsyncThunk | 08/01, 08/02 |
| 27 | createEntityAdapter, normalization | 08/03 |
| 28 | RTK Query, React Query, Zustand, Jotai comparison | 08/04 |
| 29 | Accessibility basics | 09/04 |
| 30 | Testing with RTL and Jest/Vitest | 10/01, 10/02 |

## Senior topics
| # | Topic | Lesson |
|---|---|---|
| 1 | Why hook order matters at implementation level (linked list of hook cells) | 04/01 |
| 2 | Stale closures in production and fixes (functional update, ref, useEffectEvent 19.2) | 04/02 |
| 3 | Re-render causes and the real cost of memoization | 09/01 |
| 4 | Profiling (React DevTools Profiler, why-did-you-render), virtualization | 09/02 |
| 5 | Avoiding context re-renders (split, memo value, selector stores) | 09/03 |
| 6 | Tearing and concurrent-safe external stores | 05/03 |
| 7 | Transition semantics and priority lanes | 06/02, 03/03 |
| 8 | State classification: server, client global, URL, local UI | 08/04 |
| 9 | Normalized state shape | 08/03 |
| 10 | Saga vs thunk vs listener middleware trade-offs | 07/03 |
| 11 | Large-app architecture: feature slices, design systems, micro-frontends | 10/03 |
| 12 | React Compiler: what it memoizes, rules it depends on | 06/05 |
| 13 | Server Components vs SSR (cross-link Next.js track) | 06/05 |
| 14 | Race conditions in data fetching (abort, ignore flag) | 05/01, 11/02 |

## Top 20 asked questions
1. What happens between `setState` and the DOM update? (render, reconcile, commit) [techinterview.org rendering deep dive]
2. Why are keys needed; why not index? [GreatFrontEnd 100+]
3. What is Fiber and what did it enable? [Interview Kickstart]
4. Why can't hooks be called conditionally? [Interview Kickstart]
5. Explain stale closures in useEffect and how to fix them. [Interview Kickstart]
6. useEffect vs useLayoutEffect? [GreatFrontEnd 100+]
7. When do useMemo/useCallback actually help? [GreatFrontEnd 100+]
8. Why does StrictMode run effects twice? [GreatFrontEnd 100+]
9. What is automatic batching in React 18? [GreatFrontEnd 100+]
10. useTransition vs useDeferredValue vs debouncing? [react.dev]
11. How do error boundaries work; what can't they catch? [GreatFrontEnd 100+]
12. Controlled vs uncontrolled inputs? [GreatFrontEnd 100+]
13. What's new in React 19 (Actions, use, useOptimistic)? [Scrimba; react.dev]
14. Server Components vs SSR? [Interview Kickstart]
15. Why does context cause re-renders and how to avoid it? [GreatFrontEnd 100+]
16. Redux three principles; why reducers must be pure? [GreatFrontEnd senior Redux]
17. How does createSlice let you "mutate" state? (Immer) [GreatFrontEnd senior Redux]
18. How do memoized selectors work; what breaks them? [GreatFrontEnd senior Redux]
19. Thunk vs saga; RTK Query vs React Query; when not to use Redux? [GreatFrontEnd senior Redux]
20. Build an autocomplete with debouncing and race-condition handling. [techinterview.org autocomplete; GreatFrontEnd LLD]

## Hands-on tasks
1. Mini createElement + keyed reconciler (03/01 exercise)
2. Mini hooks runtime implementing useState/useEffect (04/01, 04/02)
3. Redux createStore + combineReducers + applyMiddleware (07/02, 07/03)
4. createSelector with memoization (07/04)
5. Immer-like produce (08/01)
6. Entity adapter (08/03)
7. useDebounce / useFetch with abort model (05/01)
8. Autocomplete with race guard (11/02)
9. Todo reducer + tests (11/01, 10/02)
10. Infinite scroll pagination + windowing maths (11/03, 09/02)

## Status (after authoring, superseded by audit/tracks/react.md)
All core topics, senior topics, top-20 questions and hands-on tasks above are **Covered** in the lessons referenced (module/lesson numbers are folder prefixes under `content/react/`). Top-20 questions are also drilled in 12/01 (rapid fire), 12/02 (debugging) and 12/03 (design).
Verify: `npm run verify:content -- react --run-cells` -> 46 lessons, 56 exercises, 56 passed, 0 failed, 0 structural problems, 0 run-cell warnings.

## Auditor additions

Independent audit, 2026-10-26. Extra sources checked:
- react.dev React 19.2 changelog (github.com/facebook/react CHANGELOG.md): useId format changes in 19.1 and 19.2, `<Activity>`, `useEffectEvent`, `cacheSignal`
- eslint-plugin-react-hooks CHANGELOG (6.1.1 `recommended-latest` with compiler rules; 7.0.0 compiler rules in `recommended`)
- Redux Toolkit docs: Cache Behavior, Automated Re-fetching, Manual Cache Updates, Polling, Code Splitting, `createApi` reference; RTK Query middleware source (`invalidationByTags.ts`, `polling.ts`)
- redux-saga docs: Fork Model, Concurrency (takeLatest built from fork/cancel)
- GreatFrontEnd "100+ React interview questions" (2026 update) and dev.to "40 React interview questions top tech companies are asking in 2026": hydration mismatch, class lifecycles vs hooks, useImperativeHandle, multiple React copies

Senior topics added
| # | Topic | Lesson |
|---|---|---|
| 15 | Fully controlled vs fully uncontrolled components and the `key` reset pattern | 05/04, 03/02 |
| 16 | forwardRef status in React 19, `useImperativeHandle`, refs vs state | 04/03 |
| 17 | Reading the React DevTools Profiler (commit chart, flamegraph width/colour/grey, ranked chart) | 09/02 |
| 18 | Hydration in 18/19: `hydrateRoot`, selective hydration, mismatch recovery to nearest Suspense boundary, root error callbacks | 06/06, 12/02 |
| 19 | `<Activity>` (19.2): state/DOM kept, effects destroyed, low-priority rendering | 06/06, 03/02 |
| 20 | `useEffectEvent`: stable in 19.2, rules of use | 06/06, 04/02 |
| 21 | `cache()` for Server Components (per-request, identity keys, cacheSignal) | 06/06 |
| 22 | Form Actions with `useFormStatus` (parent-form rule, returned fields) | 06/04 |
| 23 | Micro-frontends and multiple React copies (dispatcher, context, singleton sharing, separate roots) | 10/03, 12/02 |
| 24 | Class components and lifecycle methods, order across parent/child, hook mapping | 02/05 |
| 25 | `getDerivedStateFromError` vs `componentDidCatch` | 02/05, 06/03 |
| 26 | Synthetic events, event delegation at the root container since 17, interaction with native listeners | 02/05 |
| 27 | RTK Query internals: subscriptions, `keepUnusedDataFor`, invalidation semantics, polling, `onQueryStarted`/`updateQueryData`, `injectEndpoints` | 08/05 |
| 28 | redux-saga runtime: effects as data, take/call/put/fork/cancel, fork vs spawn | 07/05 |

React Native: explicitly out of scope per the learner's brief; not graded.

Hands-on tasks added
11. Generator-based saga effect runner: takeEvery and start/stop polling with cancel (07/05)
12. RTK Query cache lifetime, polling interval resolution and optimistic rollback (08/05)
13. Synthetic event dispatch order and lifecycle order (02/05)
14. Hydration recovery boundary and a per-request `cache()` (06/06)
15. `useImperativeHandle` narrow handle and `key` reset of an uncontrolled editor (04/03, 05/04)
16. Profiler flamegraph reading (09/02)
