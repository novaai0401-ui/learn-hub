# Testing lab

A small real React + TypeScript todo app for the `testing-automation` LearnHub track. Tests use Vitest,
React Testing Library, user-event and MSW 3, with Playwright end-to-end tests. There is no backend: MSW mocks
the API in unit tests and `page.route` mocks it in the browser.

## Run

Needs Node 22.12 or later (`jsdom` 30 asks for 22.22+ or 24.15+; on 24.13 it warns but worked).

```bash
npm install
npm test                 # Vitest + RTL + MSW, single run
npm run test:coverage
npm run typecheck
npx playwright install chromium
npm run e2e              # starts Vite on port 5199
```

## Layout

| Path | Purpose |
|---|---|
| `src/TodoApp.tsx`, `src/api.ts` | The app |
| `src/TodoApp.test.tsx` | Component tests |
| `src/mocks/` | MSW handlers and server |
| `src/test-setup.ts` | jest-dom, cleanup, MSW lifecycle |
| `e2e/todos.spec.ts` | Playwright tests with mocked network |
| `.github-example/workflows/ci.yml` | Example CI: unit, sharded E2E, merged report |

The workflow is an example only. Copy it to `.github/workflows/` at a repository root to use it.

## Results recorded on 2026-11-01 (Windows, Node 24.13.0)

- `npm install`: 163 packages; only an engine warning from a jsdom dependency.
- `npm test`: 1 file, 6 tests passed.
- `npm run typecheck`: clean.
- Coverage: 100% lines, 94.11% branches.
- `npx playwright test`: 2 passed in Chromium. The browser was already in the local cache.
- Mutation check: removing `setTitle("")` from the app failed exactly the "adds a todo" test; restoring it passed.
