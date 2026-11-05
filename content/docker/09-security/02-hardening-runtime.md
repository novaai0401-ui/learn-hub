---
title: Runtime hardening - read-only rootfs, capabilities and seccomp
description: Drop capabilities, block privilege escalation, run with a read-only root filesystem, and understand the default seccomp and AppArmor/SELinux profiles.
minutes: 15
objectives:
  - Explain Linux capabilities and which ones Docker grants by default
  - Run a Node or Java service with --read-only, --cap-drop ALL and no-new-privileges
  - Explain what the default seccomp profile blocks and why --privileged is dangerous
---

## Explain it like I'm 10

Even a non-root container can be locked down further: remove special powers it does not need, stop it gaining new ones, make its files read-only, and block risky system calls.

Think of a classroom helper's badge. By default, it opens several doors. Hardening is taking off the doors they never need, gluing it so it cannot be upgraded, making their notebook pen-proof except for one scrap pad, and giving the receptionist a list of requests they must refuse.

Tiny example: --cap-drop=ALL --cap-add=NET_BIND_SERVICE keeps only the power to use ports below 1024. --security-opt no-new-privileges stops a program from gaining extra rights. --read-only with --tmpfs /tmp leaves only /tmp writable. The default seccomp profile blocks dangerous calls like mounting filesystems. --privileged removes all these walls.

**Words to know**
- **Capability**: one slice of root's power, like binding low ports.
- **cap-drop / cap-add**: remove or add capabilities.
- **no-new-privileges**: blocks gaining rights through setuid programs.
- **Read-only root filesystem**: the container cannot change its own files.
- **System call (syscall)**: a request from a program to the kernel.
- **seccomp**: a filter on which syscalls are allowed.
- **AppArmor / SELinux**: Linux security modules restricting what processes can access.
- **--privileged**: gives a container nearly full host access.

## Capabilities

Root's power is split into ~40 capabilities. Docker's default set for containers is a reduced list:
`CHOWN, DAC_OVERRIDE, FOWNER, FSETID, KILL, SETGID, SETUID, SETPCAP, NET_BIND_SERVICE, NET_RAW, SYS_CHROOT, MKNOD,
AUDIT_WRITE, SETFCAP`. Not included, among others: `SYS_ADMIN` (mount, namespaces: "the new root"), `NET_ADMIN`,
`SYS_PTRACE`, `SYS_MODULE`.

Most web apps need **none**:

```bash
docker run -d --name api \
  --cap-drop ALL \
  --security-opt no-new-privileges \
  --read-only --tmpfs /tmp:rw,noexec,nosuid,size=64m \
  --user 10001:0 \
  api:1.4.2
```

* `no-new-privileges`: setuid binaries (`sudo`, `ping` on some distros) cannot gain privileges. Kubernetes:
  `allowPrivilegeEscalation: false`.
* `--read-only`: the root filesystem is mounted read-only; an attacker cannot drop a binary or modify the app.
  Give writable tmpfs or volumes for `/tmp`, Next.js `.next/cache`, Java `/tmp` (Tomcat work dir).
* Add back only what is needed: `--cap-add NET_BIND_SERVICE` to bind :80 as non-root on runtimes that require it.

Kubernetes equivalent:

```yaml
securityContext:
  runAsNonRoot: true
  allowPrivilegeEscalation: false
  readOnlyRootFilesystem: true
  capabilities: { drop: ["ALL"] }
  seccompProfile: { type: RuntimeDefault }
```

## seccomp and LSMs

* Docker's **default seccomp profile** is an allowlist that blocks dozens of risky syscalls (for example `kexec_load`,
  `init_module`, `mount` without SYS_ADMIN, `ptrace` on older kernels, `keyctl`, `bpf` for unprivileged users).
  Kubernetes does **not** apply it unless you set `seccompProfile: RuntimeDefault` (restricted Pod Security Standard
  and OpenShift's restricted-v2 do).
* **AppArmor** (Ubuntu/Debian, `docker-default` profile) or **SELinux** (RHEL/OpenShift, `container_t` type with MCS
  labels per container) confine file access even for root.

## `--privileged` = no container

`--privileged` grants all capabilities, disables seccomp and AppArmor confinement, and exposes all host devices.
A privileged container can mount the host disk and chroot into it. Same for mounting `/var/run/docker.sock`: whoever
controls the socket can start a privileged container. Treat both as host root.

## Simulation: is this syscall allowed?

```js setup
const DEFAULT_CAPS = ["CHOWN","DAC_OVERRIDE","FOWNER","FSETID","KILL","SETGID","SETUID","SETPCAP","NET_BIND_SERVICE","NET_RAW","SYS_CHROOT","MKNOD","AUDIT_WRITE","SETFCAP"];
function effectiveCaps({ privileged = false, capDrop = [], capAdd = [] }) {
  if (privileged) return ["ALL"];
  let caps = capDrop.includes("ALL") ? [] : DEFAULT_CAPS.filter((c) => !capDrop.includes(c));
  for (const c of capAdd) if (!caps.includes(c)) caps.push(c);
  return caps;
}
const needs = { "bind :80": "NET_BIND_SERVICE", "ping (raw socket)": "NET_RAW", "mount fs": "SYS_ADMIN", "chown file": "CHOWN", "strace pid": "SYS_PTRACE" };
function allowed(action, caps) { return caps.includes("ALL") || caps.includes(needs[action]); }
```

```js run
const profiles = {
  default: {},
  hardened: { capDrop: ["ALL"] },
  "hardened+bind": { capDrop: ["ALL"], capAdd: ["NET_BIND_SERVICE"] },
  privileged: { privileged: true },
};
for (const [name, p] of Object.entries(profiles)) {
  const caps = effectiveCaps(p);
  console.log(name.padEnd(14), Object.keys(needs).map((a) => `${a}=${allowed(a, caps) ? "y" : "n"}`).join(" "));
}
```

Simplified: real checks also depend on UID (non-root processes have an empty effective set unless file caps or ambient
caps apply), seccomp and LSM rules.

## Exercise: minimal capability set

Given the actions an app needs, print the minimal `--cap-add` list (after `--cap-drop ALL`), sorted, joined by `,`.
Print `none` if empty.

```js exercise id=min-caps
const appNeeds = ["bind :80", "chown file", "bind :80"];
// TODO: use `needs`
console.log("none");
```

```text expect id=min-caps
CHOWN,NET_BIND_SERVICE
```

```js solution id=min-caps
const appNeeds = ["bind :80", "chown file", "bind :80"];
const caps = [...new Set(appNeeds.map((a) => needs[a]))].sort();
console.log(caps.length ? caps.join(",") : "none");
```

## Interview check

**Q: How would you harden a container's runtime configuration?**
> Non-root numeric UID, drop all capabilities and add back only what is needed, `no-new-privileges`, read-only root
> filesystem with tmpfs for scratch, RuntimeDefault seccomp, resource limits, no host mounts or socket, and a minimal
> base image.

**Q: What does `--privileged` actually do?**
> All capabilities, no seccomp/AppArmor confinement, access to all host devices. It can mount the host filesystem; it is
> effectively host root. Needed only for things like DinD, which is why DinD in CI is a risk.

**Q: Why is mounting docker.sock dangerous?**
> The socket is the full Docker API running as root. Anyone who can talk to it can run `docker run --privileged -v /:/host`
> and own the host.

**Q: What breaks with `readOnlyRootFilesystem: true` and how do you fix it?**
> Anything writing to the image filesystem: `/tmp`, Next.js `.next/cache`, nginx cache/pid, Java temp files. Mount
> emptyDir/tmpfs volumes at exactly those paths.

**Q: Docker applies seccomp by default; does Kubernetes?**
> Not historically: pods ran Unconfined unless `seccompProfile: RuntimeDefault` was set (or the kubelet's
> `--seccomp-default` flag, GA in 1.27). The restricted Pod Security Standard and OpenShift restricted-v2 require it.
