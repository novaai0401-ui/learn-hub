---
title: Arbitrary UIDs - why Docker images fail and how to fix the Dockerfile
description: The random-UID model, why root-built images break with permission denied, and the group-0 Dockerfile pattern that makes images run anywhere.
minutes: 15
objectives:
  - Explain how OpenShift assigns UIDs and why the UID is unknown at build time
  - Predict permission-denied failures from file ownership and mode bits
  - Fix a Dockerfile with chgrp 0 and chmod g=u
  - Handle ports below 1024, /etc/passwd lookups and volumes
---

## Explain it like I'm 10

By default OpenShift runs each container as a random, high-numbered user, not as root and not as the user the image expected. Images built assuming a specific user often crash with "permission denied". The fix is to make files usable by group 0, which the random user always belongs to.

Think of a school where every visitor gets a random visitor number instead of their own name badge. Rooms locked "only for Sam" stay closed to them. But every visitor is in the "guests" group, so if you unlock rooms for "guests", anyone can use them, whatever their number.

Tiny example: the app writes to /app/cache, owned by user 1001. OpenShift runs it as user 1000650000, which cannot write there. In the Dockerfile, "chgrp -R 0 /app && chmod -R g=u /app" gives group 0 the same rights as the owner. Now any random user works.

Words to know:
- **UID**: the number identifying a user on Linux.
- **Arbitrary UID**: a random user id assigned per namespace.
- **Root**: user 0, with full power.
- **Group 0 (root group)**: the group the random user is always in.
- **chmod g=u**: give the group the same permissions as the owner.
- **Permission denied**: the error when a user lacks file rights.

## The model

Under restricted-v2, each project gets a UID range from its annotation, for example
`openshift.io/sa.scc.uid-range: 1000680000/10000`. A container with no `runAsUser` runs as **the first UID of the
range** (1000680000), and as a member of the **root group, GID 0** (plus the project's supplemental group / fsGroup).

The image's `USER` is ignored unless it is numeric *and* inside the range (it never is). So:

* The UID is **not known at build time** and differs per project and per cluster.
* The process is **not root** (UID != 0) but **is in group 0**.

## Why images fail

Most Docker Hub images assume root or a fixed user:

| Symptom | Cause |
|---|---|
| `nginx: [emerg] mkdir() "/var/cache/nginx/client_temp" failed (13: Permission denied)` | Dir owned by root:root `755`; group has no write |
| `bind() to 0.0.0.0:80 failed (13: Permission denied)` | Ports < 1024 need `NET_BIND_SERVICE` as non-root; restricted-v2 drops it by default |
| `npm ERR! EACCES: permission denied, mkdir '/.npm'` | `HOME` is `/` because the random UID has no passwd entry |
| `whoami: cannot find name for user ID 1000680000` | No `/etc/passwd` entry (harmless unless the app needs a username) |
| App writes logs to `/app/logs` and crashes | `/app` copied as root `755` |
| Pod rejected outright | Pod spec sets `runAsUser: 0` or the image needs privileged mode |

## The fix: group-0 permissions

Make every path the app writes **owned by group 0 with group permissions equal to user permissions**:

```dockerfile
FROM registry.access.redhat.com/ubi9/nodejs-22-minimal
WORKDIR /opt/app-root/src
COPY --chown=1001:0 . .
RUN npm ci --omit=dev && npm run build \
 && mkdir -p /opt/app-root/src/.cache \
 && chgrp -R 0 /opt/app-root/src \
 && chmod -R g=u /opt/app-root/src
ENV HOME=/opt/app-root/src
EXPOSE 8080
USER 1001
CMD ["node", "server.js"]
```

* `chgrp -R 0` + `chmod -R g=u`: whatever the owner could do, group 0 can do. The random UID is in group 0, so it can.
* `USER 1001` (numeric, non-root) documents intent and makes the image run as non-root on plain Docker and Kubernetes too.
* Listen on **8080**, not 80. Map 80/443 at the Service or Route.
* Set `HOME` to a writable directory.
* For nginx use the unprivileged variant (`nginxinc/nginx-unprivileged`) or UBI nginx, which listen on 8080 and use
  writable temp paths.
* For apps that need a passwd entry, make `/etc/passwd` group-writable and append a line at startup
  (`nss_wrapper` is the older approach); UBI images handle this already.

**Volumes.** For PVCs, restricted-v2 sets `fsGroup` from the project range and the kubelet chowns supported volume
types to that group, so writes work. `emptyDir` is writable by everyone in the pod.

## Simulation: the permission checker

```js run
// Unix permission check for a process {uid, gids} against a file {owner, group, mode}.
function can(proc, file, op) {
  const bit = { r: 4, w: 2, x: 1 }[op];
  const m = file.mode;
  if (proc.uid === 0) return true;                           // root (simplified)
  if (proc.uid === file.owner) return ((m >> 6) & bit) !== 0;
  if (proc.gids.includes(file.group)) return ((m >> 3) & bit) !== 0;
  return (m & bit) !== 0;
}
const openshiftProc = { uid: 1000680000, gids: [0, 1000680000] };
const files = {
  "/var/cache/nginx (root:root 0755)": { owner: 0, group: 0, mode: 0o755 },
  "/app (1001:root 0755)": { owner: 1001, group: 0, mode: 0o755 },
  "/app (1001:root 0775 after chmod g=u)": { owner: 1001, group: 0, mode: 0o775 },
  "/app (1001:1001 0775)": { owner: 1001, group: 1001, mode: 0o775 },
};
for (const [name, f] of Object.entries(files)) console.log(`write ${name}: ${can(openshiftProc, f, "w") ? "OK" : "EACCES"}`);
```

Note the last case: group-writable is not enough if the group is 1001, because the random UID is in group 0, not 1001.

## Simulation: what chmod g=u does

```js run
const gEqualsU = mode => (mode & ~0o070) | ((mode & 0o700) >> 3);
const fmt = m => "0" + m.toString(8);
[0o755, 0o644, 0o700, 0o600].forEach(m => console.log(fmt(m), "->", fmt(gEqualsU(m))));
```

## Exercise: will the app start?

The process is `{ uid: 1000680000, gids: [0] }`. The app needs to **write** `/data` and **read** `/config/app.yaml`.
Print `start` if both are allowed, otherwise `crash: <first failing path>`.

```js exercise id=uid-check
function can(proc, file, op) {
  const bit = { r: 4, w: 2, x: 1 }[op];
  const m = file.mode;
  if (proc.uid === 0) return true;
  if (proc.uid === file.owner) return ((m >> 6) & bit) !== 0;
  if (proc.gids.includes(file.group)) return ((m >> 3) & bit) !== 0;
  return (m & bit) !== 0;
}
const proc = { uid: 1000680000, gids: [0] };
const fs = {
  "/data": { owner: 1001, group: 0, mode: 0o755 },
  "/config/app.yaml": { owner: 0, group: 0, mode: 0o640 },
};
const needs = [["/data", "w"], ["/config/app.yaml", "r"]];
// TODO
```

```text expect id=uid-check
crash: /data
```

```js solution id=uid-check
function can(proc, file, op) {
  const bit = { r: 4, w: 2, x: 1 }[op];
  const m = file.mode;
  if (proc.uid === 0) return true;
  if (proc.uid === file.owner) return ((m >> 6) & bit) !== 0;
  if (proc.gids.includes(file.group)) return ((m >> 3) & bit) !== 0;
  return (m & bit) !== 0;
}
const proc = { uid: 1000680000, gids: [0] };
const fs = {
  "/data": { owner: 1001, group: 0, mode: 0o755 },
  "/config/app.yaml": { owner: 0, group: 0, mode: 0o640 },
};
const needs = [["/data", "w"], ["/config/app.yaml", "r"]];
const bad = needs.find(([p, op]) => !can(proc, fs[p], op));
console.log(bad ? `crash: ${bad[0]}` : "start");
```

## Exercise: apply the fix

Apply `chmod g=u` to `/data` in the same scenario and print the result again.

```js exercise id=uid-fix
function can(proc, file, op) {
  const bit = { r: 4, w: 2, x: 1 }[op];
  const m = file.mode;
  if (proc.uid === 0) return true;
  if (proc.uid === file.owner) return ((m >> 6) & bit) !== 0;
  if (proc.gids.includes(file.group)) return ((m >> 3) & bit) !== 0;
  return (m & bit) !== 0;
}
const gEqualsU = mode => (mode & ~0o070) | ((mode & 0o700) >> 3);
const proc = { uid: 1000680000, gids: [0] };
const fs = {
  "/data": { owner: 1001, group: 0, mode: 0o755 },
  "/config/app.yaml": { owner: 0, group: 0, mode: 0o640 },
};
// TODO: fix /data's mode, then print start or crash
```

```text expect id=uid-fix
start
```

```js solution id=uid-fix
function can(proc, file, op) {
  const bit = { r: 4, w: 2, x: 1 }[op];
  const m = file.mode;
  if (proc.uid === 0) return true;
  if (proc.uid === file.owner) return ((m >> 6) & bit) !== 0;
  if (proc.gids.includes(file.group)) return ((m >> 3) & bit) !== 0;
  return (m & bit) !== 0;
}
const gEqualsU = mode => (mode & ~0o070) | ((mode & 0o700) >> 3);
const proc = { uid: 1000680000, gids: [0] };
const fs = {
  "/data": { owner: 1001, group: 0, mode: 0o755 },
  "/config/app.yaml": { owner: 0, group: 0, mode: 0o640 },
};
fs["/data"].mode = gEqualsU(fs["/data"].mode);
const needs = [["/data", "w"], ["/config/app.yaml", "r"]];
const bad = needs.find(([p, op]) => !can(proc, fs[p], op));
console.log(bad ? `crash: ${bad[0]}` : "start");
```

## Interview check

**Q: Why does an image that works in Docker fail on OpenShift with permission denied?**

> OpenShift runs it as a random UID from the project range, not root or the image's USER. Paths owned by root with no
> group write, ports below 1024 and a missing HOME then fail.

**Q: How do you make an image OpenShift-friendly?**

> Put writable paths in group 0 with `chgrp -R 0` and `chmod -R g=u`, run as a numeric non-root USER, listen on a port
> above 1024, set HOME to a writable directory, and avoid needing a passwd entry. Then it runs on restricted-v2 and on
> any hardened Kubernetes.

**Q: Why group 0 specifically?**

> The arbitrary UID is always a member of the root group (GID 0), and group 0 has no special kernel privileges, so
> granting it permissions is safe while the UID itself stays unknown.

**Q: Why not just use anyuid?**

> It weakens isolation (root in the container, closer to host root on a container escape), applies to every pod of
> the SA, and hides a portability problem. Fixing the image is a one-time Dockerfile change.

**Q: How does a PVC become writable for the random UID?**

> restricted-v2 assigns an fsGroup from the project's range; the kubelet sets group ownership of supported volumes to
> that GID and the pod runs with it as a supplemental group.
