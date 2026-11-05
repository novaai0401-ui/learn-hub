---
title: Non-root images and OpenShift arbitrary UIDs
description: Why containers should not run as root, how OpenShift's restricted-v2 SCC assigns a random UID in group 0, and the chgrp/chmod pattern that makes one image work on Docker, Kubernetes and OpenShift.
minutes: 16
objectives:
  - Explain the risk of root in a container without user namespaces
  - Describe what restricted-v2 enforces and how the arbitrary UID is chosen
  - Make writable paths work for any UID with GID 0 and g=u permissions
  - Check a set of paths for arbitrary-UID writability
---

## Explain it like I'm 10

By default, many containers run as the all-powerful root user. That is risky if the app is broken into. Running as a normal user is safer, and OpenShift goes further by giving each container a random user number.

Think of a school. A visitor who gets in should not be handed the head teacher's master key. Run the app as an ordinary pupil with only their own locker key. OpenShift hands out random pupil numbers each day, but every pupil belongs to the same group, so you give that group permission on the lockers it needs.

Tiny example: on OpenShift, your app runs as user 1000680000 in group 0. If /app/.next/cache is owned by user 10001 and only writable by its owner, the app cannot write there. The fix is chgrp -R 0 /app and chmod -R g=u /app in the Dockerfile, so group 0 has the same rights as the owner.

**Words to know**
- **root**: the superuser with full permissions, user id 0.
- **Non-root user**: an ordinary user with limited rights.
- **UID / GID**: user and group id numbers.
- **SCC**: Security Context Constraints, OpenShift's rules for pods.
- **restricted-v2**: the default OpenShift SCC with random UIDs.
- **Group 0**: the root group, which the random user belongs to.
- **chgrp / chmod**: change file group, and change permissions.

## Why non-root

Without user namespaces, container UID 0 is host UID 0. Any container escape (kernel bug, misconfigured mount of
`/var/run/docker.sock` or a host path, a privileged flag) is immediate host root. Non-root also cannot write system paths
or change file ownership. (Binding ports below 1024 as non-root works under Docker 20.10+, which sets
`net.ipv4.ip_unprivileged_port_start=0` in the container's namespace; on other runtimes it may not, so prefer 8080.)

```dockerfile
RUN useradd -r -u 10001 -g 0 app      # primary group 0 (root group): matters on OpenShift
USER 10001
```

Kubernetes: `securityContext: { runAsNonRoot: true, runAsUser: 10001, allowPrivilegeEscalation: false }`.

## OpenShift: restricted-v2 SCC

The default SCC for pods on OpenShift 4.11+ is `restricted-v2`. It:

* **ignores the image's USER** and runs the container with a UID from the namespace's range, annotated on the
  project: `openshift.io/sa.scc.uid-range: 1000680000/10000`. So the UID is something like `1000680000`.
* runs that UID with **GID 0** (root group, which has no special privileges by itself) and supplemental groups from the range;
* drops all capabilities (`NET_BIND_SERVICE` may be added), sets `allowPrivilegeEscalation: false`,
  `runAsNonRoot: true`, and the `RuntimeDefault` seccomp profile.

Consequences for your image:

1. The UID has **no entry in /etc/passwd**. Tools that look up the current user (`whoami`, some SSH/git, old npm,
   Python's `getpass`) fail. Set `HOME=/tmp` or a writable home; UBI images handle passwd via `nss_wrapper` or a
   group-writable `/etc/passwd` trick.
2. Files owned by `10001:10001` with mode 755 are **not writable** by UID 1000680000. Writable paths must be
   **group 0 and group-writable**:

```dockerfile
RUN mkdir -p /app/.next/cache /app/logs \
 && chgrp -R 0 /app \
 && chmod -R g=u /app          # group gets the same bits as owner
USER 10001
```

With `COPY --chown=10001:0` you avoid an extra layer. This one Dockerfile works everywhere: on Docker/Kubernetes
it runs as 10001 (owner), on OpenShift as a random UID in group 0.

Common breakages: Next.js writing `.next/cache` (image optimisation), nginx writing `/var/cache/nginx` and binding
port 80 (use `nginxinc/nginx-unprivileged` on 8080), Spring Boot writing `/tmp` (fine) or a relative `logs/` dir.

## Simulation: will this path be writable?

```js setup
function canWrite(path, { uid, gids }) {
  // path: { owner, group, mode } with mode as an octal string like "775"
  if (uid === 0) return true;
  const [u, g, o] = path.mode.split("").map(Number);
  if (path.owner === uid) return (u & 2) !== 0;
  if (gids.includes(path.group)) return (g & 2) !== 0;
  return (o & 2) !== 0;
}
const docker = { uid: 10001, gids: [0] };
const openshift = { uid: 1000680000, gids: [0, 1000680000] };
```

```js run
const paths = {
  "/app/.next/cache (10001:10001 755)": { owner: 10001, group: 10001, mode: "755" },
  "/app/.next/cache (10001:0 775)": { owner: 10001, group: 0, mode: "775" },
  "/tmp (0:0 777 sticky)": { owner: 0, group: 0, mode: "777" },
};
for (const [name, p] of Object.entries(paths)) {
  console.log(name.padEnd(36), "docker:", canWrite(p, docker), " openshift:", canWrite(p, openshift));
}
```

Simplified: ignores directory execute bits, ACLs, SELinux labels and the sticky bit's delete rule.

## Exercise: fix the permissions

Write `fixForOpenShift(path)` that returns the path after `chgrp 0` and `chmod g=u`, but leaves root-owned paths
(owner 0, such as configuration) untouched. Then print, for each path, whether
the OpenShift user can write before and after as `name: before -> after`.

```js exercise id=ocp-fix
const paths = {
  logs: { owner: 10001, group: 10001, mode: "755" },
  cache: { owner: 10001, group: 10001, mode: "700" },
  config: { owner: 0, group: 0, mode: "644" },
};
function fixForOpenShift(p) {
  // TODO: skip owner 0; otherwise group -> 0, group digit := owner digit
  return p;
}
for (const [n, p] of Object.entries(paths)) {
  console.log(`${n}: ${canWrite(p, openshift)} -> ${canWrite(fixForOpenShift(p), openshift)}`);
}
```

```text expect id=ocp-fix
logs: false -> true
cache: false -> true
config: false -> false
```

```js solution id=ocp-fix
const paths = {
  logs: { owner: 10001, group: 10001, mode: "755" },
  cache: { owner: 10001, group: 10001, mode: "700" },
  config: { owner: 0, group: 0, mode: "644" },
};
function fixForOpenShift(p) {
  if (p.owner === 0) return p;
  const [u, , o] = p.mode.split("");
  return { ...p, group: 0, mode: u + u + o };
}
for (const [n, p] of Object.entries(paths)) {
  console.log(`${n}: ${canWrite(p, openshift)} -> ${canWrite(fixForOpenShift(p), openshift)}`);
}
```

Root-owned configuration is deliberately left alone: only paths the app must write get group 0 and `g=u`.

## Interview check

**Q: Why does my image work on Kubernetes but fail on OpenShift with permission denied?**
> restricted-v2 runs it as a random UID (from the project's range) with GID 0, ignoring USER. Files owned by your user
> with 755 are not writable. Make writable paths group 0 and `chmod g=u`, and avoid relying on a passwd entry.

**Q: Is GID 0 dangerous?**
> No. Group root has no kernel privileges; capabilities follow UID 0, not GID 0. It is just a predictable group shared by
> every arbitrary UID.

**Q: How do you get an nginx frontend running on OpenShift?**
> Use an unprivileged image listening on 8080 (`nginxinc/nginx-unprivileged` or UBI nginx), group-writable cache and pid
> paths, and expose it through a Service and Route.

**Q: Should you request the `anyuid` SCC to fix it?**
> Only as a last resort with a security exception. It lets the image run as its USER (including root); fix the image
> instead.

**Q: What does restricted-v2 enforce besides the UID?**
> Drops all capabilities (allowing only NET_BIND_SERVICE to be added), forbids privilege escalation, requires non-root,
> applies the RuntimeDefault seccomp profile, forbids host namespaces, host paths and privileged mode.
