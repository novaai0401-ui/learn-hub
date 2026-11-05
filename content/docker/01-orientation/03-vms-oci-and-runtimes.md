---
title: Containers vs VMs, OCI and the runtime stack
description: Shared kernel vs hypervisor, the OCI specs, dockerd to containerd to runc, and where Podman, Buildah and CRI-O fit for OpenShift.
minutes: 14
objectives:
  - Compare containers and VMs on isolation, overhead and kernel
  - Name the three OCI specifications and what each standardises
  - Trace docker run through dockerd, containerd, the shim and runc
  - Explain Podman, Buildah and CRI-O and why OpenShift uses them
---

## Explain it like I'm 10

Containers and virtual machines both isolate programs, but differently. Containers share the host's operating system core; virtual machines each run their own. Open standards called OCI let images and runtimes from different tools work together.

Think of a block of flats versus separate houses. Containers are flats: they share the building's foundations and plumbing, so they are light and quick to build. Virtual machines are separate houses, each with its own foundations: heavier, but more separate. OCI is the building code every builder agrees to.

Tiny example: docker run nginx goes from the docker command to dockerd, to containerd, to runc, which asks the kernel to create the namespaces and start nginx. Podman can run the same image without a background daemon. OpenShift uses CRI-O.

**Words to know**
- **Virtual machine (VM)**: a full simulated computer with its own kernel.
- **Hypervisor**: software that runs VMs.
- **OCI**: Open Container Initiative, standards for images and runtimes.
- **dockerd**: the Docker background service.
- **containerd**: a runtime manager that handles images and containers.
- **runc**: the low-level tool that actually creates a container.
- **Podman / Buildah / CRI-O**: daemonless run, build, and Kubernetes runtime tools.

## Containers vs virtual machines

```text
   Virtual machines                        Containers
 +-------+ +-------+                    +-------+ +-------+
 | App A | | App B |                    | App A | | App B |
 | libs  | | libs  |                    | libs  | | libs  |
 | Guest | | Guest |                    +-------+ +-------+
 | kernel| | kernel|                    | container runtime |
 +-------+ +-------+                    |    host kernel     |
 |   hypervisor    |                    |   host hardware    |
 |   hardware      |                    +--------------------+
 +-----------------+
```

| | VM | Container |
|---|---|---|
| Kernel | Own guest kernel | Shares host kernel |
| Isolation boundary | Hardware virtualisation (small attack surface) | Kernel syscalls (large attack surface) |
| Boot | Seconds to minutes | Milliseconds |
| Size | GBs | MBs |
| Other OS kernels | Yes (Windows on Linux host) | No: a Linux container needs a Linux kernel (Docker Desktop runs a hidden Linux VM) |

Middle ground: **gVisor** (user-space kernel) and **Kata Containers** / Firecracker (micro-VM per container) give
VM-like isolation behind the same OCI interface, used for multi-tenant workloads.

## OCI: the standards

The **Open Container Initiative** (2015) publishes three specs:

1. **Image spec**: manifest, config JSON, layer tarballs, image index (multi-arch).
2. **Runtime spec**: a `config.json` + root filesystem "bundle"; how a runtime creates, starts, kills, deletes it.
3. **Distribution spec**: the registry HTTP API (`/v2/<name>/manifests/<ref>`, blobs).

So an image built by Docker, Buildah or Kaniko runs on containerd, CRI-O or Podman.

## The stack under `docker run`

```text
docker CLI --(REST over /var/run/docker.sock)--> dockerd
   dockerd: images, networks, volumes, build (BuildKit), API
     --> containerd (gRPC): image pull/unpack, snapshots, container lifecycle
        --> containerd-shim-runc-v2 (one per container, keeps stdio, reaps exit code)
           --> runc: sets up namespaces/cgroups/mounts per runtime spec, execs your process, then exits
```

The shim is why you can restart `dockerd` (with `live-restore`) without killing containers: the shim, not the
daemon, is the container's parent.

## Docker vs Podman, Buildah, CRI-O

| Tool | Role | Notes |
|---|---|---|
| **Podman** | Docker-compatible CLI, **daemonless**, rootless by default | `alias docker=podman` mostly works; supports pods; `podman generate kube` |
| **Buildah** | Builds OCI images, with or without a Dockerfile | No daemon; common in Tekton (`buildah` ClusterTask/StepAction) on OpenShift |
| **Skopeo** | Copy/inspect images between registries without pulling | Promotion between registries |
| **CRI-O** | Kubernetes CRI runtime | OpenShift's node runtime; uses runc or crun |
| **containerd** | Runtime daemon | Docker's backend and the default CRI runtime on most managed Kubernetes |

Why it matters for OpenShift: there is no Docker daemon on the nodes, builds in-cluster use Buildah or
Source-to-Image, and `/var/run/docker.sock` mounts are not available (and would be forbidden by SCCs anyway).

## Simulation: who handles each step?

```js run
const steps = [
  ["parse CLI flags", "docker CLI"],
  ["pull and unpack layers", "containerd"],
  ["create network + port proxy", "dockerd"],
  ["create namespaces, cgroups, pivot_root", "runc"],
  ["hold stdio, wait for exit code", "containerd-shim"],
];
for (const [what, who] of steps) console.log(who.padEnd(16), "->", what);
```

## Exercise: which component is gone?

Kubernetes 1.24 removed dockershim. Given a list of node setups, print the names of those that still work on
Kubernetes 1.24+ without extra adapters (`cri-dockerd`). A setup works if its runtime is `containerd` or `cri-o`.

```js exercise id=k8s-runtime
const nodes = [
  { name: "eks-a", runtime: "containerd" },
  { name: "legacy", runtime: "dockershim" },
  { name: "ocp-1", runtime: "cri-o" },
  { name: "old-docker", runtime: "docker" },
];
// TODO: print matching names joined by ","
console.log("");
```

```text expect id=k8s-runtime
eks-a,ocp-1
```

```js solution id=k8s-runtime
const nodes = [
  { name: "eks-a", runtime: "containerd" },
  { name: "legacy", runtime: "dockershim" },
  { name: "ocp-1", runtime: "cri-o" },
  { name: "old-docker", runtime: "docker" },
];
console.log(nodes.filter((n) => ["containerd", "cri-o"].includes(n.runtime)).map((n) => n.name).join(","));
```

## Interview check

**Q: Containers vs VMs: when would you still pick a VM?**
> When you need a different kernel or OS, strong multi-tenant isolation (untrusted code), or kernel-level tuning per
> workload. Containers share the host kernel, so a kernel exploit crosses the boundary. gVisor or Kata give a middle path.

**Q: What does OCI standardise?**
> The image format (manifest, config, layers, index), the runtime bundle and lifecycle (what runc implements), and the
> registry distribution API. That is why Docker-built images run on CRI-O and Podman.

**Q: Walk me through what happens on `docker run nginx`.**
> CLI posts to dockerd; dockerd asks containerd to pull and unpack the image (if absent) into a snapshot, creates the
> network endpoint and port publishing, then containerd starts a shim which invokes runc; runc creates namespaces,
> cgroups and mounts, applies capabilities/seccomp, execs the entrypoint and exits. The shim stays as parent.

**Q: Docker vs Podman?**
> Podman is daemonless (fork/exec model, each container a child of conmon), rootless by default and supports pods; CLI
> is compatible. Docker has a root daemon and a single socket that is root-equivalent. Images are identical OCI images.

**Q: Why can you not mount the Docker socket in an OpenShift build?**
> The nodes run CRI-O, not dockerd, and the socket would give root on the node, which restricted SCCs forbid. You build
> with Buildah (or S2I, or a builder like Kaniko/BuildKit rootless) inside an unprivileged pod.
