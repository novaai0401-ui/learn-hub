---
title: What containers are and how this track works
description: A container is an ordinary Linux process with a restricted view of the system; Docker is the tooling that packages and runs it.
minutes: 12
objectives:
  - Define a container precisely as an isolated, resource-limited process
  - Separate image, container, registry and engine
  - Know the prerequisites and how the track's JavaScript simulations work
---

## Explain it like I'm 10

A container is a way to package a program together with everything it needs, so it runs the same on any computer. Under the hood it is just a normal program that the operating system lets see only its own little world.

Think of a lunchbox. Inside is everything for one meal: sandwich, fruit, fork. It does not matter which table you sit at; the lunch is the same. The packing list is the image, and an open lunchbox being eaten is a container. You can pack many identical lunchboxes from one list.

Tiny example: an image called my-web:1.0 holds Node.js and your app code. Running it three times gives three containers, each with its own files and process, all from the same image.

**Words to know**
- **Container**: a running program isolated with its own view of files, network and processes.
- **Image**: a read-only package of files and settings used to start containers.
- **Docker**: the tooling that builds images and runs containers.
- **Process**: a running program on a computer.
- **Linux kernel**: the core of the operating system, which containers share.
- Where the picture stops working: every container shares the host's kernel, unlike real separate computers.

## The one-sentence definition

> A **container** is a normal Linux process (or process tree) started from an **image**, whose view of the
> system is narrowed by **namespaces**, whose resource use is capped by **cgroups**, and whose root filesystem
> is a stack of read-only image layers plus one writable layer.

There is no "container object" in the Linux kernel. `ps` on the host shows your Node server like any other
process. Everything Docker adds is packaging (images), plumbing (networks, volumes) and an API.

| Term | What it is |
|---|---|
| **Image** | Immutable, content-addressed bundle: ordered filesystem layers + a JSON config (env, entrypoint, user, ports) |
| **Container** | A running (or stopped) instance of an image: process + writable layer + config + network attachment |
| **Registry** | HTTP service storing images by repository, tag and digest (Docker Hub, GHCR, ECR, Quay, Harbor, OpenShift internal registry) |
| **Engine** | `dockerd` daemon plus the `docker` CLI talking to it over a socket; it delegates to containerd and runc |

## Why containers exist

* **"Works on my machine"**: the image carries the exact userland (glibc or musl, OpenSSL, Node 22.x, JRE 21).
* **Density and speed**: no guest kernel to boot; start-up is a `fork/exec` plus setup, typically well under a second.
* **Immutable artefact**: CI builds once, the same digest goes to dev, staging and prod.
* **Orchestration**: Kubernetes and OpenShift schedule containers, so the image is the unit of deployment.

```bash
docker run --rm -d --name web -p 8080:80 nginx:1.27
docker ps
ps -ef | grep "nginx: master"     # on a Linux host: just a process
```

Sample output:

```text
CONTAINER ID   IMAGE        COMMAND                  STATUS         PORTS                  NAMES
3f2a9c1d7b44   nginx:1.27   "/docker-entrypoint.…"   Up 3 seconds   0.0.0.0:8080->80/tcp   web
root     41213 41190  0 10:02 ?        00:00:00 nginx: master process nginx -g daemon off;
```

## How the track is organised

```text
01 Orientation           primitives, VMs, OCI, Podman
02 Images and layers     overlayfs, digests, registries
03 Dockerfile            every instruction that matters
04 Build cache           ordering, .dockerignore, BuildKit mounts
05 Multi-stage and size  Next.js standalone, Spring Boot layers, base images
06 Running containers    lifecycle, limits, PID 1, signals
07 Networking, storage   drivers, DNS, ports, volumes
08 Compose               local multi-service environments
09 Security              non-root, OpenShift UIDs, hardening, supply chain, secrets
10 Debugging and CI      inspect/exec/events, building in pipelines
11 Interview prep        rapid fire, scenarios, design
```

**Prerequisites:** Linux shell basics, Node/npm, a Java build (Maven or Gradle) at a high level.

**About the cells.** A browser cannot run Docker. Real commands, Dockerfiles and output appear in static fences.
The runnable cells are **JavaScript models of the mechanism** (cache keys, argv resolution, signal timelines),
and each says where it simplifies.

## A first model: image vs container

An image is immutable; each container gets its own writable layer. Two containers from one image share the
read-only layers on disk.

```js run
// Simplified: real layers are tar diffs addressed by sha256, not arrays of names.
const image = { ref: "node:22-slim", layers: ["debian-base", "node-binaries", "app-code"] };

function createContainer(img, name) {
  return { name, image: img.ref, readOnly: img.layers, writable: [] };
}
const a = createContainer(image, "api-1");
const b = createContainer(image, "api-2");
a.writable.push("/tmp/cache.json");

console.log(a.readOnly === b.readOnly ? "layers shared" : "layers copied");
console.log(a.name, a.writable);
console.log(b.name, b.writable);
```

## Exercise: count disk usage

Two containers share image layers but each has its own writable layer. Given layer sizes (MB) and per-container
writable sizes, print the total disk used as `total=<n>MB`.

```js exercise id=disk-usage
const layers = [80, 120, 15];          // image layers, stored once
const writable = { "api-1": 3, "api-2": 7, "worker": 1 };
// TODO: shared layers counted once + every writable layer
let total = 0;
console.log(`total=${total}MB`);
```

```text expect id=disk-usage
total=226MB
```

```js solution id=disk-usage
const layers = [80, 120, 15];
const writable = { "api-1": 3, "api-2": 7, "worker": 1 };
const total = layers.reduce((s, x) => s + x, 0) + Object.values(writable).reduce((s, x) => s + x, 0);
console.log(`total=${total}MB`);
```

## Interview check

**Q: What is a container, precisely?**
> A process tree on a shared Linux kernel, isolated by namespaces, limited by cgroups, with a root filesystem
> assembled from read-only image layers plus a per-container writable layer. The kernel has no container object.

**Q: Image vs container?**
> The image is the immutable template (layers plus config) identified by a digest. A container is a runtime instance
> with its own writable layer, process, network namespace and state. Many containers can share one image.

**Q: Why do containers start faster than VMs?**
> There is no guest kernel or firmware to boot. Starting a container is setting up namespaces, cgroups and mounts
> and exec'ing the entrypoint, which takes milliseconds to a few hundred milliseconds.

**Q: Where does Docker fit relative to Kubernetes?**
> Docker builds images and runs containers on one host. Kubernetes schedules containers across a cluster through a
> CRI runtime (containerd or CRI-O); since Kubernetes 1.24 it no longer talks to dockerd at all, but Docker-built
> images are standard OCI images and run unchanged.

**Q: What do you lose if a container's writable layer is deleted?**
> Everything written outside volumes. The writable layer lives and dies with the container, which is why state goes
> into volumes or external services.
