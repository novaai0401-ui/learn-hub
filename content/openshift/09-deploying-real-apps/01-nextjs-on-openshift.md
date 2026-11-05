---
title: Deploying a Next.js app on OpenShift
description: A standalone-output multi-stage Dockerfile that runs as an arbitrary UID, the Deployment, Service and Route, runtime config, caching and probes.
minutes: 16
objectives:
  - Write an OpenShift-friendly Next.js Dockerfile (standalone, non-root, group 0, port 8080)
  - Deploy it with Deployment, Service, edge Route, probes and resources
  - Handle runtime env vs build-time NEXT_PUBLIC_ variables
  - Avoid the common failures (127.0.0.1 binding, .next/cache permissions, image optimisation)
---

## Explain it like I'm 10

This lesson puts a real Next.js web app on OpenShift: building a small, secure image that works with OpenShift's random user ids, then creating the objects that run it and expose it to users.

Think of packing for a trip in a small suitcase. You cook the meal at home (build stage), then pack only the finished food, not the pots and pans (runtime stage). You also make sure anyone in the family can open the suitcase, not just you, because the hotel hands it to a random porter (the arbitrary user).

Tiny example: stage 1 runs "npm ci" and "next build" with standalone output. Stage 2 copies only the standalone server and static files, sets group 0 permissions, and runs "node server.js" on port 8080 with HOSTNAME=0.0.0.0 so the router can reach it. A Deployment, a Service on port 8080 and an edge Route expose it, with readiness and liveness probes on a health path.

Words to know:
- **Next.js**: a React framework for web apps with server rendering.
- **Standalone output**: a Next.js build mode producing a minimal server.
- **Multi-stage Dockerfile**: separate build and runtime stages for a small image.
- **Arbitrary UID**: OpenShift's random user id for containers.
- **Runtime config**: settings read when the app starts, not baked at build time.
- **Probe**: a health check used by the platform.

## The Dockerfile

```dockerfile
# Build stage
FROM registry.access.redhat.com/ubi9/nodejs-22 AS build
USER 0
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build          # next.config.js has: output: "standalone"

# Runtime stage
FROM registry.access.redhat.com/ubi9/nodejs-22-minimal
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=8080 HOSTNAME=0.0.0.0 HOME=/app
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
USER 0
RUN mkdir -p .next/cache && chgrp -R 0 /app && chmod -R g=u /app
USER 1001
EXPOSE 8080
CMD ["node", "server.js"]
```

Why each line matters on OpenShift:

* `output: "standalone"` copies only the needed `node_modules` into `.next/standalone` with a `server.js`: small image.
* `HOSTNAME=0.0.0.0`: the standalone server binds to `HOSTNAME`; if a platform sets it to the pod name or localhost,
  the router cannot reach it. Kubernetes sets `HOSTNAME` to the pod name by default, so set it explicitly in the
  Deployment env too.
* `PORT=8080`: non-root cannot bind 80 under restricted-v2.
* `.next/cache` writable by group 0: the image optimiser and ISR write there at runtime; otherwise `EACCES`.
* `HOME=/app`: the random UID has no home directory.

## Manifests

```yaml
apiVersion: apps/v1
kind: Deployment
metadata: { name: web, labels: { app: web } }
spec:
  replicas: 3
  selector: { matchLabels: { app: web } }
  strategy: { rollingUpdate: { maxSurge: 1, maxUnavailable: 0 } }
  template:
    metadata: { labels: { app: web } }
    spec:
      containers:
        - name: web
          image: quay.io/acme/web@sha256:...
          ports: [{ name: http, containerPort: 8080 }]
          env:
            - { name: HOSTNAME, value: 0.0.0.0 }
            - { name: API_URL, valueFrom: { configMapKeyRef: { name: web-config, key: API_URL } } }
          resources:
            requests: { cpu: 100m, memory: 256Mi }
            limits: { memory: 512Mi }
          readinessProbe: { httpGet: { path: /api/health, port: http }, periodSeconds: 5 }
          livenessProbe: { httpGet: { path: /api/health, port: http }, initialDelaySeconds: 20, periodSeconds: 10 }
          lifecycle: { preStop: { exec: { command: ["sleep", "5"] } } }
          securityContext:
            allowPrivilegeEscalation: false
            capabilities: { drop: [ALL] }
            runAsNonRoot: true
            seccompProfile: { type: RuntimeDefault }
---
apiVersion: v1
kind: Service
metadata: { name: web }
spec:
  selector: { app: web }
  ports: [{ name: http, port: 8080, targetPort: http }]
---
apiVersion: route.openshift.io/v1
kind: Route
metadata: { name: web }
spec:
  to: { kind: Service, name: web }
  port: { targetPort: http }
  tls: { termination: edge, insecureEdgeTerminationPolicy: Redirect }
```

Notes:

* The pod spec sets **no `runAsUser`**, so restricted-v2 assigns the project UID. `runAsNonRoot: true` plus explicit
  `drop: [ALL]` and seccomp also satisfy Pod Security "restricted" without warnings.
* **`NEXT_PUBLIC_*` variables are inlined at build time.** A ConfigMap cannot change them per environment. For
  build-once-deploy-many, read config server-side at runtime (server components, route handlers) or serve a
  `/config.json`, and keep `NEXT_PUBLIC_` for truly static values.
* Multiple replicas: ISR/data cache is per pod by default; use a shared cache handler (for example Redis) if
  consistency matters. Static assets are best served by a CDN with `assetPrefix`.
* Memory: set `NODE_OPTIONS=--max-old-space-size` below the container limit (Node 20+ reads cgroup limits, but
  native memory still counts).
* Next.js middleware that reads the client IP should use `X-Forwarded-For` set by the router.

S2I alternative: `oc new-app nodejs:22-ubi9~https://github.com/acme/web` builds with `npm run build` and starts
with `npm start`; simpler but a larger image.

## Simulation: preflight checker for the Dockerfile

```js run
function preflight(df, env) {
  const issues = [];
  const port = Number(env.PORT ?? 3000);
  if (port < 1024) issues.push(`PORT ${port} < 1024: cannot bind as non-root under restricted-v2`);
  if ((env.HOSTNAME ?? "localhost") !== "0.0.0.0") issues.push(`HOSTNAME=${env.HOSTNAME ?? "(pod name)"}: server not reachable from router`);
  if (!/chgrp -R 0/.test(df) || !/chmod -R g=u/.test(df)) issues.push("writable dirs not group-0: .next/cache EACCES");
  const users = [...df.matchAll(/^USER (\S+)/gm)].map(m => m[1]);
  if (users.length === 0 || users[users.length - 1] === "0" || users[users.length - 1] === "root") issues.push("final USER is root/unset");
  if (!/standalone/.test(df)) issues.push("not using standalone output: large image");
  return issues.length ? issues : ["ready for OpenShift"];
}
const good = `COPY --from=build /app/.next/standalone ./\nUSER 0\nRUN chgrp -R 0 /app && chmod -R g=u /app\nUSER 1001`;
const bad = `COPY . .\nRUN npm run build\nCMD npm start`;
console.log(preflight(good, { PORT: "8080", HOSTNAME: "0.0.0.0" }));
console.log(preflight(bad, {}));
```

## Exercise: runtime or build-time?

Given env var names, print which are inlined at build time (`NEXT_PUBLIC_` prefix) and which are runtime, as
`build=A,B runtime=C,D` in input order.

```js exercise id=next-env
const vars = ["NEXT_PUBLIC_API_URL", "DATABASE_URL", "NEXT_PUBLIC_SENTRY_DSN", "SESSION_SECRET"];
// TODO
```

```text expect id=next-env
build=NEXT_PUBLIC_API_URL,NEXT_PUBLIC_SENTRY_DSN runtime=DATABASE_URL,SESSION_SECRET
```

```js solution id=next-env
const vars = ["NEXT_PUBLIC_API_URL", "DATABASE_URL", "NEXT_PUBLIC_SENTRY_DSN", "SESSION_SECRET"];
const b = vars.filter(v => v.startsWith("NEXT_PUBLIC_")), r = vars.filter(v => !v.startsWith("NEXT_PUBLIC_"));
console.log(`build=${b.join(",")} runtime=${r.join(",")}`);
```

## Interview check

**Q: Your Next.js container works locally but the route returns 503 on OpenShift. Likely causes?**

> The server bound to localhost or the pod hostname instead of 0.0.0.0, the Service targetPort does not match 3000 vs
> 8080, or readiness fails. Set HOSTNAME=0.0.0.0, PORT=8080, align ports, add a health route.

**Q: The pod crashes with EACCES on .next/cache. Why and fix?**

> The arbitrary UID cannot write a root-owned directory. Create it in the image and `chgrp -R 0 && chmod -R g=u`.

**Q: How do you promote the same Next.js image across environments?**

> Avoid environment-specific `NEXT_PUBLIC_` values baked at build time; read config at runtime on the server or from a
> config endpoint, inject via ConfigMap/Secret, deploy the same digest everywhere.

**Q: How do you get zero-downtime deploys?**

> Readiness probe on a real health route, `maxUnavailable: 0`, a preStop sleep so the router removes the endpoint before
> SIGTERM, and handling SIGTERM to finish in-flight requests within `terminationGracePeriodSeconds`.

**Q: Where should static assets come from?**

> A CDN using `assetPrefix`, or at least from each pod with long cache headers on hashed `_next/static` files, so the
> pods only render dynamic content.
