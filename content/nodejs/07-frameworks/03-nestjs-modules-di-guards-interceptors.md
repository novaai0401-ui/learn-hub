---
title: "NestJS: modules, DI, guards, interceptors and pipes"
description: How Nest's IoC container resolves providers, module boundaries and exports, scopes, and the order of middleware, guards, interceptors, pipes and filters.
minutes: 16
objectives:
  - Explain Nest modules, providers, exports and how the injector resolves a dependency graph
  - Distinguish singleton, request and transient scopes and their cost
  - Order the request pipeline (middleware, guards, interceptors, pipes, handler, filters)
  - Map Nest concepts to Spring for a Java-background interviewer
---

## Explain it like I'm 10

NestJS is a structured Node framework. Code is grouped into modules, and a module can only use another module's classes if that module exports them. Classes ask for what they need in their constructor and Nest creates and hands those in, called dependency injection. Each request flows through middleware, then guards (may you enter?), then interceptors (wrap before and after), then pipes (check and convert input), then your handler. Exception filters catch an error thrown at any of those steps and turn it into a response.

Think of a hotel. Departments (modules) share staff only if listed. Guests ask reception for a towel and it arrives; they do not fetch it themselves (injection). A doorman checks keys (guard), a bellhop carries bags in and out (interceptor), and a manager handles complaints (filter).

Example: OrdersController asks for OrdersService in its constructor. Nest creates one OrdersService for the whole app (a singleton) and injects it. If BillingModule asks for OrdersService without importing a module that exports it, Nest fails with "Nest can't resolve dependencies".

**Words to know**
- **Module**: a group of related providers and controllers.
- **Provider**: a class Nest can create and inject.
- **Dependency injection (DI) / IoC container**: the framework creating and supplying dependencies.
- **Scope**: whether a provider is shared, per request, or per injection.
- **Guard / interceptor / pipe / filter**: access check / wrapper / input transform and validation / error handler.

## The shape of a Nest app

NestJS is an opinionated framework on top of Express (default) or Fastify, with TypeScript decorators and an IoC container. If you know Spring: `@Module` ≈ a `@Configuration` boundary, `@Injectable()` ≈ `@Component`, guards ≈ Spring Security filters/`@PreAuthorize`, interceptors ≈ AOP `@Around`, pipes ≈ `@Valid` + converters, exception filters ≈ `@ControllerAdvice`.

```ts
@Injectable()
export class OrdersService {
  constructor(private readonly repo: OrdersRepository, @Inject(CACHE) private cache: Cache) {}
}

@Controller("orders")
@UseGuards(JwtAuthGuard)
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get(":id")
  @UseInterceptors(CacheInterceptor)
  get(@Param("id", ParseUUIDPipe) id: string) { return this.orders.find(id); }

  @Post()
  @Roles("admin")
  create(@Body() dto: CreateOrderDto) { return this.orders.create(dto); }  // ValidationPipe + class-validator
}

@Module({
  imports: [DatabaseModule],              // modules whose EXPORTED providers we can inject
  controllers: [OrdersController],
  providers: [OrdersService, OrdersRepository, { provide: CACHE, useFactory: () => new LruCache(1000) }],
  exports: [OrdersService],               // what importers of OrdersModule may inject
})
export class OrdersModule {}
```

How does Nest know what to inject into a constructor? TypeScript's `emitDecoratorMetadata` writes the parameter types as `design:paramtypes` metadata (via `reflect-metadata`); classes serve as tokens. Interfaces are erased at runtime, so to inject "an interface" you need a string/symbol token and `@Inject(TOKEN)`. Tools that strip types without emitting metadata (esbuild, Node's type stripping) break this, which is why Nest projects compile with `tsc` or SWC configured for decorator metadata.

## The injector, modelled

The model resolves providers recursively from declared dependency tokens, caches singletons, respects module visibility (only own providers plus imported modules' exports), and reports cycles. It simplifies by declaring deps explicitly instead of reading decorator metadata, and by omitting `forwardRef`.

```js run
function createContainer(modules) {
  const instances = new Map();
  function resolve(token, mod, path = []) {
    if (path.includes(token)) throw new Error(`Circular dependency: ${[...path, token].join(" -> ")}`);
    const own = mod.providers.find(p => p.provide === token);
    const viaImport = !own && (mod.imports ?? []).map(n => modules[n]).find(m => m.exports?.includes(token));
    if (!own && !viaImport) throw new Error(`Nest can't resolve dependencies of ${path.at(-1)} (?). ${token} is not available in ${mod.name}`);
    const owner = own ? mod : viaImport;
    const p = own ?? owner.providers.find(x => x.provide === token);
    const key = `${owner.name}:${token}`;
    if (p.scope !== "TRANSIENT" && instances.has(key)) return instances.get(key);
    const deps = (p.deps ?? []).map(d => resolve(d, owner, [...path, token]));
    const inst = p.useFactory(...deps);
    if (p.scope !== "TRANSIENT") instances.set(key, inst);
    return inst;
  }
  return { get: (token, modName) => resolve(token, modules[modName]) };
}
let created = 0;
const modules = {
  DatabaseModule: { name: "DatabaseModule", providers: [{ provide: "Pool", useFactory: () => ({ id: ++created, kind: "pool" }) }], exports: ["Pool"] },
  OrdersModule: { name: "OrdersModule", imports: ["DatabaseModule"], providers: [
    { provide: "OrdersRepository", deps: ["Pool"], useFactory: (pool) => ({ pool }) },
    { provide: "OrdersService", deps: ["OrdersRepository", "Pool"], useFactory: (repo, pool) => ({ repo, samePool: repo.pool === pool }) },
  ] },
  BillingModule: { name: "BillingModule", providers: [{ provide: "Billing", deps: ["OrdersService"], useFactory: s => s }] },
};
const c = createContainer(modules);
const svc = c.get("OrdersService", "OrdersModule");
console.log({ samePool: svc.samePool, poolInstances: created });
try { c.get("Billing", "BillingModule"); } catch (e) { console.log(e.message); }
```

The second line is the error every Nest developer has seen: the provider exists, but `BillingModule` does not import a module that **exports** it.

## Scopes

| Scope | Instance | Cost |
|---|---|---|
| `DEFAULT` (singleton) | one per app | free; hold no request state in fields |
| `REQUEST` | one per request | the whole dependency chain above it becomes request-scoped too ("scope bubbling"): allocation per request, slower |
| `TRANSIENT` | one per injection point | per consumer |

Prefer singletons and pass request data explicitly or via `AsyncLocalStorage` (`nestjs-cls`) instead of request scope.

## The request pipeline

```text
request
 → middleware            (Express/Fastify-level: cors, helmet, logging)
 → guards                canActivate(context): true/false/throw → 403 by default
 → interceptors (before) e.g. start timer, check cache (can short-circuit by returning an Observable)
 → pipes                 transform + validate each parameter (ParseIntPipe, ValidationPipe)
 → handler               controller method
 → interceptors (after)  map the result (RxJS map), measure, cache
 → exception filters     turn thrown exceptions into responses (catch anywhere above)
response
```

Global < controller < method binding order applies within each stage.

```js exercise id=nest-pipeline
// Implement execute(handler, { guards, interceptors, pipes }) following Nest's order:
// guards (all must return true, else throw ForbiddenException -> 403),
// interceptors wrap the rest (first interceptor is outermost),
// pipes transform the raw param, then the handler runs.
// An exception filter at the end turns errors into { status, message }.
// Expected:
// {"status":200,"body":{"data":{"id":42,"name":"order-42"}},"trace":"guard > timing:before > pipe > handler > timing:after > wrap"}
// {"status":403,"body":{"message":"Forbidden resource"},"trace":"guard"}
function execute(handler, { guards, interceptors, pipes }, ctx) {
  const trace = [];
  try {
    // TODO: run guards, then compose interceptors around (pipes + handler)
    return { status: 200, body: handler(ctx.param), trace: trace.join(" > ") };
  } catch (e) {
    return { status: e.status ?? 500, body: { message: e.message }, trace: trace.join(" > ") };
  }
}
const parts = {
  guards: [(ctx, t) => { t.push("guard"); return ctx.user?.roles.includes("admin"); }],
  interceptors: [
    (next, t) => { const r = next(); t.push("wrap"); return { data: r }; },
    (next, t) => { t.push("timing:before"); const r = next(); t.push("timing:after"); return r; },
  ],
  pipes: [(v, t) => { t.push("pipe"); const n = Number(v); if (Number.isNaN(n)) throw Object.assign(new Error("Validation failed"), { status: 400 }); return n; }],
};
const handler = (id, t) => { t.push("handler"); return { id, name: `order-${id}` }; };
console.log(JSON.stringify(execute(handler, parts, { param: "42", user: { roles: ["admin"] } })));
console.log(JSON.stringify(execute(handler, parts, { param: "42", user: { roles: [] } })));
```

```text expect id=nest-pipeline
{"status":200,"body":{"data":{"id":42,"name":"order-42"}},"trace":"guard > timing:before > pipe > handler > timing:after > wrap"}
{"status":403,"body":{"message":"Forbidden resource"},"trace":"guard"}
```

```js solution id=nest-pipeline
function execute(handler, { guards, interceptors, pipes }, ctx) {
  const trace = [];
  try {
    for (const g of guards) if (!g(ctx, trace)) throw Object.assign(new Error("Forbidden resource"), { status: 403 });
    const core = () => { const arg = pipes.reduce((v, p) => p(v, trace), ctx.param); return handler(arg, trace); };
    const run = interceptors.reduceRight((next, icpt) => () => icpt(next, trace), core);
    return { status: 200, body: run(), trace: trace.join(" > ") };
  } catch (e) {
    return { status: e.status ?? 500, body: { message: e.message }, trace: trace.join(" > ") };
  }
}
const parts = {
  guards: [(ctx, t) => { t.push("guard"); return ctx.user?.roles.includes("admin"); }],
  interceptors: [
    (next, t) => { const r = next(); t.push("wrap"); return { data: r }; },
    (next, t) => { t.push("timing:before"); const r = next(); t.push("timing:after"); return r; },
  ],
  pipes: [(v, t) => { t.push("pipe"); const n = Number(v); if (Number.isNaN(n)) throw Object.assign(new Error("Validation failed"), { status: 400 }); return n; }],
};
const handler = (id, t) => { t.push("handler"); return { id, name: `order-${id}` }; };
console.log(JSON.stringify(execute(handler, parts, { param: "42", user: { roles: ["admin"] } })));
console.log(JSON.stringify(execute(handler, parts, { param: "42", user: { roles: [] } })));
```

(Real interceptors work with RxJS: `intercept(ctx, next) { return next.handle().pipe(map(data => ({ data }))); }`.)

## Interview check

**Q: How does Nest's DI know what to inject?**
> Constructor parameter types emitted as `design:paramtypes` metadata (TypeScript `emitDecoratorMetadata` + reflect-metadata) are used as tokens; custom tokens use `@Inject(TOKEN)`. The injector builds the graph per module and caches singletons.

**Q: "Nest can't resolve dependencies of X". Usual causes?**
> The provider is not in the module's `providers`, or it lives in another module that is not imported or does not `export` it; a circular import between modules or providers (needs `forwardRef`); or an interface type used without an injection token.

**Q: Guard vs interceptor vs pipe?**
> Guards decide whether the request may proceed (auth/roles). Interceptors wrap execution before and after (logging, caching, response mapping, timeouts). Pipes transform and validate individual handler arguments.

**Q: Why avoid request-scoped providers?**
> Request scope bubbles up: every provider that depends on one becomes request-scoped, so the graph is instantiated per request, costing latency and GC. Use singletons plus AsyncLocalStorage for per-request context.

**Q: When would you pick Nest over plain Express or Fastify?**
> Larger teams wanting enforced structure, DI, testability and batteries (OpenAPI, CQRS, microservice transports), especially teams coming from Spring/Angular. For small services or maximum performance, Fastify directly (Nest can run on the Fastify adapter too).
