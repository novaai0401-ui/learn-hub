---
title: Avoiding context re-renders
description: Memoised provider values, splitting contexts, state/dispatch separation, and a selector-based store pattern on useSyncExternalStore.
minutes: 13
objectives:
  - Fix a provider that re-renders every consumer on each parent render
  - Split contexts by concern and frequency
  - Build a context-delivered store with selector subscriptions
---

## Explain it like I'm 10

Every component reading a context re-renders when the context value changes. If the value is a new object every render, or holds many unrelated things, that causes lots of wasted renders. Fixes: keep the value stable, split it into several contexts, separate state from the functions that change it, or put a store in context and let components pick just the part they need.

Think of a school loudspeaker. If every announcement goes to every classroom, everyone stops for news that is not theirs. Separate channels per class mean only the right class listens.

Example: a context holds { user, theme }. Changing theme re-renders components that only use user. Splitting into UserContext and ThemeContext stops that.

**Words to know**
- **Provider value**: the value passed to a context provider.
- **Memoised value**: a value kept identical with useMemo until its parts change.
- **Context splitting**: using several smaller contexts.
- **State/dispatch separation**: putting changing state and stable dispatch in different contexts.
- **Selector-based store**: components subscribe to only the slice they select.

## Fix 1: memoise the value

```tsx
function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const logout = useCallback(() => setUser(null), []);
  const value = useMemo(() => ({ user, logout }), [user, logout]);   // same object unless user changes
  return <AuthContext value={value}>{children}</AuthContext>;
}
```

## Fix 2: split

```tsx
<ThemeContext value={theme}>                {/* changes rarely */}
  <CartStateContext value={cart}>           {/* changes often */}
    <CartDispatchContext value={dispatch}>  {/* never changes */}
      {children}
```

## Fix 3: put a store in context, not the state

Context carries a **stable store object**; components subscribe with a selector via `useSyncExternalStore`, so only components whose selected slice changed re-render. This is how react-redux, Zustand's context mode and `use-context-selector` work.

```tsx
const StoreContext = createContext<Store<State> | null>(null);
function useStore<T>(selector: (s: State) => T): T {
  const store = useContext(StoreContext)!;              // stable: context never changes
  return useSyncExternalStore(store.subscribe, () => selector(store.getState()));
}
const count = useStore(s => s.cart.length);
```

```ts run
type State = { theme: string; cart: string[]; user: string };
function createStore(initial: State) {
  let state = initial;
  const subs = new Set<() => void>();
  return {
    getState: () => state,
    set(patch: Partial<State>) { state = { ...state, ...patch }; subs.forEach(s => s()); },
    subscribe(fn: () => void) { subs.add(fn); return () => subs.delete(fn); },
  };
}
const store = createStore({ theme: "light", cart: [], user: "ada" });
const renders: Record<string, number> = {};
function consumer<T>(name: string, select: (s: State) => T) {
  let last = select(store.getState());
  renders[name] = 1;
  store.subscribe(() => { const next = select(store.getState()); if (!Object.is(next, last)) { last = next; renders[name]++; } });
}
consumer("ThemeToggle", s => s.theme);
consumer("CartBadge", s => s.cart.length);
consumer("Avatar", s => s.user);

for (let i = 0; i < 5; i++) store.set({ cart: [...store.getState().cart, `item${i}`] });
store.set({ theme: "dark" });
console.log(renders);
// With a plain context holding the whole state, every consumer would have rendered 1 + 6 = 7 times.
```

## Fix 4: does it need to be in context at all?

High-frequency values (pointer position, scroll, form keystrokes) usually belong in local state, a ref, or a store; context is for low-frequency, widely shared values.

## Exercise: memoise the provider value

`renderProvider` is called whenever the provider's parent renders. Make it return the same value object when `user` has not changed, so consumers do not re-render.

```ts exercise id=memo-provider
let consumerRenders = 0;
let lastValue: unknown;
function notifyConsumers(value: unknown) { if (!Object.is(value, lastValue)) { consumerRenders++; lastValue = value; } }

let cache: { user: string; value: { user: string } } | undefined;
function renderProvider(user: string) {
  const value = { user };     // TODO: reuse the cached value when user is unchanged
  notifyConsumers(value);
}
for (const u of ["ada", "ada", "ada", "grace", "grace"]) renderProvider(u);
console.log("consumer renders:", consumerRenders);
```

```text expect id=memo-provider
consumer renders: 2
```

```ts solution id=memo-provider
let consumerRenders = 0;
let lastValue: unknown;
function notifyConsumers(value: unknown) { if (!Object.is(value, lastValue)) { consumerRenders++; lastValue = value; } }

let cache: { user: string; value: { user: string } } | undefined;
function renderProvider(user: string) {
  if (!cache || cache.user !== user) cache = { user, value: { user } };
  notifyConsumers(cache.value);
}
for (const u of ["ada", "ada", "ada", "grace", "grace"]) renderProvider(u);
console.log("consumer renders:", consumerRenders);
```

## Interview check

**Q: Why does `value={{ user, logout }}` hurt performance?**
> A new object every provider render makes `Object.is` fail, so every consumer re-renders even if `user` is unchanged.

**Q: How do libraries avoid context re-render storms?**
> They put a stable store in context and subscribe each component with a selector via `useSyncExternalStore`, re-rendering only when the selected value changes.

**Q: Why split state and dispatch contexts?**
> Dispatch is stable, so components that only trigger actions never re-render on state changes.

**Q: Would React Compiler fix context re-renders?**
> It memoises the value object automatically, but consumers still re-render whenever the value really changes; it does not add selectors to context.

**Q: When is context the right tool despite these costs?**
> For low-frequency, app-wide values such as theme, locale, auth session and dependency injection of services or clients.
