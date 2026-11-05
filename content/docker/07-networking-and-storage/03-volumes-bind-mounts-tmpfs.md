---
title: Volumes, bind mounts and tmpfs
description: Where each mount type lives, how named volumes are pre-populated from the image while bind mounts hide it, permissions, and the node_modules shadowing trick.
minutes: 14
objectives:
  - Choose between named volumes, bind mounts and tmpfs
  - Predict what a container sees when a mount covers an image directory
  - Fix UID permission problems with bind mounts
---

## Explain it like I'm 10

A container's own files disappear when it is removed. Mounts let it use storage that lasts or that comes from the host. Docker has three kinds: named volumes, bind mounts and tmpfs.

Think of a classroom whiteboard that is wiped every night (container files). A named volume is a cupboard Docker looks after, which survives. A bind mount is a window onto your own desk at home: the container sees exactly your folder, and whatever was behind it is hidden. tmpfs is a scrap of paper in memory, gone when the lesson ends.

Tiny example: a Postgres volume pgdata keeps data across restarts. The first time an empty named volume is mounted, it is filled from the image's files at that path. Bind-mounting your project to /app hides the image's /app/node_modules, so you add an extra volume at /app/node_modules to keep it.

**Words to know**
- **Named volume**: storage managed by Docker that persists.
- **Bind mount**: a host folder mapped into the container.
- **tmpfs**: an in-memory mount, never written to disk.
- **Persist**: survive container removal.
- **Pre-population**: a new empty volume being copied from the image's content.
- **Shadowing**: a mount hiding what was in the image at that path.
- **Permissions / UID**: which user id owns files, affecting who can write.

## Three mount types

| | Named volume | Bind mount | tmpfs |
|---|---|---|---|
| Lives at | `/var/lib/docker/volumes/<name>/_data` (Docker-managed) | any host path you name | RAM |
| Created by | `docker volume create` or first use | must exist (with `--mount`) | per container |
| Empty-volume behaviour | **pre-populated from the image path** on first mount | **hides** the image path | empty |
| Survives `docker rm` | yes (until `docker volume rm` / `prune`) | yes (it's your file) | no |
| Typical use | databases, persistent app data | dev source code, config files | secrets, scratch, read-only rootfs helpers |

```bash
docker run -d -v pgdata:/var/lib/postgresql/data postgres:17
docker run -d --mount type=bind,src="$PWD"/src,dst=/app/src,readonly node:22-slim
docker run -d --read-only --tmpfs /tmp:rw,size=64m api:1.4.2
```

`--mount` is explicit and errors if a bind source is missing; `-v` silently creates a root-owned directory instead.

**Docker Desktop**: bind mounts cross the VM boundary (VirtioFS), so heavy file I/O (`node_modules`) is slower than in
a volume.

## The node_modules shadowing trick

In dev you bind-mount the project, which hides the image's `/app/node_modules` built for Linux. Add an anonymous or
named volume on top:

```yaml
services:
  web:
    build: .
    volumes:
      - ./:/app                # source from host
      - /app/node_modules      # anonymous volume: keeps the image's Linux node_modules visible
```

The more specific mount wins for that subtree, and the empty anonymous volume is pre-populated from the image.

## Permissions

The container sees **numeric** UIDs. A bind-mounted directory owned by host UID 1000 is not writable by a container
user 10001. Options: run with `--user "$(id -u):$(id -g)"` in dev, `chown` the volume in the image before first use,
or use named volumes. On SELinux hosts (RHEL, Fedora) add `:z` (shared) or `:Z` (private) to relabel bind mounts.

## Simulation: what does the container see?

```js setup
function mountView(imagePaths, mounts) {
  // imagePaths: { "/app/node_modules": "image content" }; mounts: [{ type, dst, volumeEmpty }]
  // Longest dst wins for its subtree.
  const view = {};
  for (const p of Object.keys(imagePaths)) {
    const m = mounts.filter((x) => p === x.dst || p.startsWith(x.dst + "/")).sort((a, b) => b.dst.length - a.dst.length)[0];
    if (!m) view[p] = imagePaths[p];
    else if (m.type === "volume" && m.volumeEmpty) view[p] = `${imagePaths[p]} (copied into volume)`;
    else if (m.type === "volume") view[p] = "existing volume content";
    else if (m.type === "bind") view[p] = "host files (image content hidden)";
    else view[p] = "empty tmpfs";
  }
  return view;
}
```

```js run
const image = { "/app/src": "image src", "/app/node_modules": "linux modules", "/var/lib/postgresql/data": "initdb skeleton" };
console.log(mountView(image, [{ type: "bind", dst: "/app" }]));
console.log(mountView(image, [{ type: "bind", dst: "/app" }, { type: "volume", dst: "/app/node_modules", volumeEmpty: true }]));
```

Simplified: real pre-population happens only for **named/anonymous volumes** that are empty at first mount, and
`volume-nocopy` disables it.

## Exercise: pick a mount type

For each need print `volume`, `bind` or `tmpfs`.

```js exercise id=mount-choice
const needs = [
  { id: "postgres data in prod-like compose", persist: true, hostEdit: false, sensitive: false },
  { id: "hot-reload source", persist: true, hostEdit: true, sensitive: false },
  { id: "decrypted cert at runtime", persist: false, hostEdit: false, sensitive: true },
  { id: "nginx.conf from repo", persist: true, hostEdit: true, sensitive: false },
  { id: "scratch dir under --read-only", persist: false, hostEdit: false, sensitive: false },
];
// TODO: "<id>: <type>"
```

```text expect id=mount-choice
postgres data in prod-like compose: volume
hot-reload source: bind
decrypted cert at runtime: tmpfs
nginx.conf from repo: bind
scratch dir under --read-only: tmpfs
```

```js solution id=mount-choice
const needs = [
  { id: "postgres data in prod-like compose", persist: true, hostEdit: false, sensitive: false },
  { id: "hot-reload source", persist: true, hostEdit: true, sensitive: false },
  { id: "decrypted cert at runtime", persist: false, hostEdit: false, sensitive: true },
  { id: "nginx.conf from repo", persist: true, hostEdit: true, sensitive: false },
  { id: "scratch dir under --read-only", persist: false, hostEdit: false, sensitive: false },
];
for (const n of needs) console.log(`${n.id}: ${!n.persist ? "tmpfs" : n.hostEdit ? "bind" : "volume"}`);
```

## Interview check

**Q: Volume vs bind mount?**
> A volume is managed by Docker, portable, pre-populated from the image when empty, and the right home for data. A bind
> mount maps an exact host path, hides what the image had there, and depends on host layout and UIDs; ideal for dev
> source and config.

**Q: My Postgres container lost its data after `docker compose down`. Why?**
> Either no volume was configured (data lived in the writable layer, removed with the container) or `down -v` removed the
> volumes. Named volumes survive `down` without `-v`.

**Q: Why did mounting my project break node_modules?**
> The bind mount hid the image's `/app/node_modules`. Mount an anonymous/named volume at `/app/node_modules` so the image's
> Linux modules stay visible.

**Q: Permission denied writing to a bind mount, why?**
> The container user's numeric UID does not own the host directory (or SELinux labels block it). Match UIDs, use `--user`,
> fix ownership, or `:Z` on SELinux.

**Q: When is tmpfs the right choice?**
> Sensitive or scratch data that must not hit disk or outlive the container, and writable paths (`/tmp`) for a
> read-only root filesystem.
