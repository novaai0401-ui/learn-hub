---
title: Authentication and authorisation
description: Sessions, Auth.js, the proxy optimistic check vs the Data Access Layer, and layered authorisation in the App Router.
minutes: 16
objectives:
  - Compare stateless (JWT cookie) and database sessions
  - Set up Auth.js with proxy and server-side session checks
  - Explain why layouts are not an auth boundary and where checks belong
---

## Explain it like I'm 10

Authentication means checking who someone is; authorisation means checking what they are allowed to do. In Next.js you usually keep a session, often with Auth.js, and you check access in layers: a quick early check in proxy, and the real check close to the data, in a data access layer, every time data is read or changed.

Think of a concert. The gate checks you have a ticket (quick check). But each backstage door has its own guard checking your exact pass (real check). Getting past the gate does not open every door.

Example: proxy sees no session cookie on /admin and redirects to /login. Someone with an old, revoked cookie gets past proxy, but the deleteUser action calls verifySession() and answers 401; a signed-in viewer who is not an admin gets 403.

**Words to know**
- **Authentication**: verifying identity.
- **Authorisation**: verifying permissions.
- **Session**: stored proof that a user is logged in, often via a cookie.
- **Auth.js (NextAuth v5)**: a popular authentication library.
- **Optimistic check**: a fast, cookie-only check that may be wrong.
- **Data Access Layer (DAL)**: server code that checks permissions before touching data.

## Pieces of an auth system

1. **Authentication**: who are you (credentials, OAuth/OIDC with Keycloak/Azure AD/Okta, passkeys).
2. **Session management**: how the server remembers it. Either a signed/encrypted **stateless** cookie (JWT/JWE; e.g. `jose`, iron-session) or a **database session** (opaque id in a cookie, row in DB/Redis; revocable).
3. **Authorisation**: can you do this, checked close to the data.

Cookies: `HttpOnly`, `Secure`, `SameSite=Lax` (or Strict), short expiry with rotation. Do not put tokens in
`localStorage` (XSS readable).

## Auth.js (NextAuth v5)

```ts
// auth.ts
import NextAuth from "next-auth";
import Keycloak from "next-auth/providers/keycloak";
export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Keycloak],
  session: { strategy: "jwt" },
  callbacks: { authorized: ({ auth }) => !!auth },     // used by the proxy wrapper
});
// app/api/auth/[...nextauth]/route.ts
export const { GET, POST } = handlers;
// proxy.ts (16) - optimistic gate
export { auth as proxy } from "@/auth";
export const config = { matcher: ["/dashboard/:path*"] };
```

v5 exposes one `auth()` usable in Server Components, route handlers, Server Actions and proxy (v4 needed
`getServerSession(authOptions)`). Env: `AUTH_SECRET`, provider `AUTH_KEYCLOAK_ID/SECRET/ISSUER`, and
`AUTH_URL`/`AUTH_TRUST_HOST` behind a reverse proxy (common on OpenShift routes).
Alternatives: Clerk, Better Auth, Lucia-style custom sessions, Keycloak with an OIDC library.

## Where checks go (the Next.js recommended layering)

```text
proxy.ts         optimistic: is there a session cookie? redirect to /login. No DB calls.
Data Access Layer (lib/dal.ts, "server-only"):
                 verifySession() wrapped in React cache(); every data read/write goes through it,
                 returns DTOs with only allowed fields.
Server Actions / route handlers:
                 call verifySession() + authorisation check at the top of EVERY one.
UI:              hide buttons for UX only.
```

**Layouts are not an auth boundary**: with partial rendering, a layout does not re-render on navigation
between its children, and pages/actions can be fetched or invoked without the layout running. Put the check
in the page or (better) the DAL.

Next 15.1+ experimental `authInterrupts`: `forbidden()` and `unauthorized()` render `forbidden.tsx` /
`unauthorized.tsx` with 403/401.

## Simulation: layered checks

```typescript run
type Req = { path: string; cookie?: string };
const sessions = new Map([["tok-ann", { user: "ann", role: "viewer" }], ["tok-root", { user: "root", role: "admin" }]]);
const revoked = new Set(["tok-old"]);

function proxy(r: Req) { return r.path.startsWith("/admin") && !r.cookie ? "redirect /login" : "next"; }
function verifySession(cookie?: string) {
  if (!cookie || revoked.has(cookie)) return null;
  return sessions.get(cookie) ?? null;
}
function deleteUserAction(cookie: string | undefined, id: string) {
  const s = verifySession(cookie);
  if (!s) return "401";
  if (s.role !== "admin") return "403";
  return `deleted ${id}`;
}
console.log(proxy({ path: "/admin" }), "|", proxy({ path: "/admin", cookie: "tok-old" }));
console.log("revoked token passes proxy but action says:", deleteUserAction("tok-old", "7"));
console.log("viewer:", deleteUserAction("tok-ann", "7"), "| admin:", deleteUserAction("tok-root", "7"));
```

## Exercise: DTO with field-level authorisation

`toUserDTO(viewer, user)` returns `{ id, name }` for everyone, adds `email` if the viewer is the same user or
an admin, and adds `salary` only for admins. Never include `passwordHash`.

```typescript exercise id=user-dto
type Viewer = { id: string; admin: boolean };
type User = { id: string; name: string; email: string; salary: number; passwordHash: string };
function toUserDTO(viewer: Viewer, u: User): Record<string, unknown> {
  // TODO
  return u;
}
const u: User = { id: "1", name: "Ann", email: "a@x", salary: 100, passwordHash: "h" };
console.log(JSON.stringify(toUserDTO({ id: "2", admin: false }, u)));
console.log(JSON.stringify(toUserDTO({ id: "1", admin: false }, u)));
console.log(JSON.stringify(toUserDTO({ id: "9", admin: true }, u)));
```

```text expect id=user-dto
{"id":"1","name":"Ann"}
{"id":"1","name":"Ann","email":"a@x"}
{"id":"1","name":"Ann","email":"a@x","salary":100}
```

```typescript solution id=user-dto
type Viewer = { id: string; admin: boolean };
type User = { id: string; name: string; email: string; salary: number; passwordHash: string };
function toUserDTO(viewer: Viewer, u: User): Record<string, unknown> {
  const dto: Record<string, unknown> = { id: u.id, name: u.name };
  if (viewer.admin || viewer.id === u.id) dto.email = u.email;
  if (viewer.admin) dto.salary = u.salary;
  return dto;
}
const u: User = { id: "1", name: "Ann", email: "a@x", salary: 100, passwordHash: "h" };
console.log(JSON.stringify(toUserDTO({ id: "2", admin: false }, u)));
console.log(JSON.stringify(toUserDTO({ id: "1", admin: false }, u)));
console.log(JSON.stringify(toUserDTO({ id: "9", admin: true }, u)));
```

## Interview check

**Q: Where do you enforce auth in an App Router app?**
> Optimistically in proxy (cookie presence, redirect), and authoritatively in a server-only Data Access Layer used by Server Components, plus explicit checks at the top of every Server Action and route handler.

**Q: Why is a layout check insufficient?**
> Layouts do not re-render on child navigation and are not executed for Server Action calls or direct RSC requests to child pages, so they cannot guard data access.

**Q: JWT session vs database session?**
> JWT cookies need no lookup and scale easily but cannot be revoked before expiry without a denylist; DB/Redis sessions are revocable and small but cost a lookup per request (cache with `React.cache`).

**Q: Auth.js behind an OpenShift route gives callback URL errors. Fix?**
> Set `AUTH_URL` to the public URL or `AUTH_TRUST_HOST=true` so it trusts `X-Forwarded-Host/Proto`, and make sure the route forwards those headers.

**Q: How do you avoid leaking sensitive fields to the client?**
> Return DTOs from the DAL with only fields the viewer may see, mark DAL modules `server-only`, and optionally use React taint APIs to block specific objects from crossing to Client Components.
