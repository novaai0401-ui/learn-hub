---
title: Layers and the union filesystem
description: How overlayfs stacks read-only layers under a writable layer, copy-up, whiteouts, and why deleting a file in a later layer does not shrink an image.
minutes: 14
objectives:
  - Explain lowerdir, upperdir and merged in overlay2
  - Predict file lookups, copy-up and whiteouts
  - Explain why rm in a later RUN never reduces image size
---

## Explain it like I'm 10

An image is built from layers stacked on top of each other, like transparent sheets. A running container adds one writable sheet on top. Deleting a file in a higher layer only hides it; it is still stored below.

Think of a stack of tracing paper drawings. The bottom sheet has a house, the next adds a tree. Looking down, you see both. To "remove" the tree, you cannot erase the sheet below; you can only paint over it on a higher sheet. The pile is still just as thick.

Tiny example: layer 1 adds a 100 MB file. Layer 2 deletes it. The image still weighs about 100 MB, because layer 1 still holds the file and layer 2 only adds a hide marker. When a container edits a file from a lower layer, the file is first copied up to the writable layer.

**Words to know**
- **Layer**: a set of file changes from one build step.
- **Read-only layer**: an image layer that never changes.
- **Writable layer**: the container's own top layer for changes.
- **overlayfs / overlay2**: the Linux filesystem Docker uses to stack layers.
- **Copy-up**: copying a file to the writable layer before changing it.
- **Whiteout**: a marker that hides a file from lower layers.

## Layers

Each filesystem-changing Dockerfile instruction (`RUN`, `COPY`, `ADD`) produces a **layer**: a tar of the files
added, changed or deleted relative to the layer below. `ENV`, `CMD`, `EXPOSE`, `USER` and similar only change
the image **config** (they show as 0 B in `docker history`).

```bash
docker history node:22-slim --format '{{.Size}}\t{{.CreatedBy}}' | head -5
```

Sample output:

```text
0B      CMD ["node"]
0B      ENTRYPOINT ["docker-entrypoint.sh"]
388B    COPY docker-entrypoint.sh /usr/local/bin/ # buildkit
0B      ENV YARN_VERSION=1.22.22
5.25MB  RUN /bin/sh -c set -ex && for key in ...
```

## overlay2

The default storage driver `overlay2` uses the kernel's overlayfs:

```text
  merged/      <- what the container sees as /
    |
  upperdir     <- container's writable layer (per container)
  lowerdir 3   <- image layer: COPY . .
  lowerdir 2   <- image layer: RUN npm ci
  lowerdir 1   <- base image layer(s)
```

* **Lookup** goes top-down: the first layer containing the path wins.
* **Copy-up**: writing to a file that lives in a lower layer first copies the **whole file** into upperdir.
  Appending one byte to a 2 GB file in a lower layer copies 2 GB. Databases belong on volumes, which bypass overlay.
* **Whiteout**: deleting a lower-layer file creates a whiteout marker (a 0/0 character device) in the upper layer
  that hides it. The bytes remain in the lower layer.

That last point is the classic image-size bug:

```dockerfile
RUN curl -fsSLO https://example.com/sdk.tar.gz && tar xzf sdk.tar.gz   # layer +500 MB
RUN rm -rf sdk.tar.gz                                                 # layer +0 MB, whiteout only
# image is still 500 MB larger; do download+extract+delete in ONE RUN, or use a build stage
```

## Simulation: overlay lookup, copy-up and whiteouts

```js setup
function makeOverlay(lowers) {
  // lowers: array bottom->top of { path: sizeBytes }; null value = whiteout
  const upper = {};
  const stack = () => [...lowers, upper];
  function lookup(path) {
    const s = stack();
    for (let i = s.length - 1; i >= 0; i--) {
      if (path in s[i]) return s[i][path] === null ? undefined : { layer: i === s.length - 1 ? "upper" : `lower${i}`, size: s[i][path] };
    }
    return undefined;
  }
  return {
    lookup,
    write(path, newSize) {
      const hit = lookup(path);
      const copiedUp = hit && hit.layer !== "upper" ? hit.size : 0;
      upper[path] = newSize;
      return { copiedUp };
    },
    remove(path) { upper[path] = null; },
    upperBytes() { return Object.values(upper).reduce((s, v) => s + (v || 0), 0); },
  };
}
```

```js run
const fs = makeOverlay([
  { "/etc/os-release": 400, "/usr/bin/node": 90_000_000 },
  { "/app/package.json": 900, "/app/node_modules/x.js": 5000 },
]);
console.log(fs.lookup("/usr/bin/node"));
console.log(fs.write("/etc/os-release", 410));   // copy-up of the 400 B file first
fs.remove("/app/node_modules/x.js");
console.log(fs.lookup("/app/node_modules/x.js") ?? "hidden by whiteout");
console.log("upper bytes", fs.upperBytes());
```

Simplified: real copy-up is per file with metadata, and real whiteouts are character devices or opaque-dir xattrs.

## Exercise: image size with a later delete

Layers are applied in order. Each layer is `{ add: { path: bytes }, del: [paths] }`. The **image size** is the sum
of bytes stored in every layer (deletes store nothing). The **visible size** is the size of the files you would see
in the merged view. Print both as `image=<n> visible=<m>`.

```js exercise id=layer-size
const layers = [
  { add: { "/bin/sh": 100, "/lib/libc.so": 200 }, del: [] },
  { add: { "/tmp/sdk.tgz": 500 }, del: [] },
  { add: { "/opt/sdk/bin": 300 }, del: [] },
  { add: {}, del: ["/tmp/sdk.tgz"] },
];
// TODO
console.log("image=0 visible=0");
```

```text expect id=layer-size
image=1100 visible=600
```

```js solution id=layer-size
const layers = [
  { add: { "/bin/sh": 100, "/lib/libc.so": 200 }, del: [] },
  { add: { "/tmp/sdk.tgz": 500 }, del: [] },
  { add: { "/opt/sdk/bin": 300 }, del: [] },
  { add: {}, del: ["/tmp/sdk.tgz"] },
];
let image = 0;
const view = {};
for (const l of layers) {
  for (const [p, b] of Object.entries(l.add)) { image += b; view[p] = b; }
  for (const p of l.del) delete view[p];
}
const visible = Object.values(view).reduce((s, b) => s + b, 0);
console.log(`image=${image} visible=${visible}`);
```

## Interview check

**Q: Why does `RUN rm -rf /var/lib/apt/lists/*` in a separate RUN not shrink the image?**
> Layers are additive diffs. The files stay in the earlier layer; the later layer only adds whiteouts that hide them.
> Clean up in the same `RUN` that created the files, or build in a separate stage and copy out only the result.

**Q: What is copy-up and why does it matter for databases?**
> The first write to a file from a lower layer copies the whole file into the container's upper layer. It costs time
> and space and overlay write performance is poor for heavy random I/O, so data directories go on volumes.

**Q: Which instructions create layers?**
> `RUN`, `COPY` and `ADD` create filesystem layers. `ENV`, `LABEL`, `CMD`, `ENTRYPOINT`, `EXPOSE`, `USER`, `WORKDIR`
> (unless it creates the directory) only modify config and appear as empty history entries.

**Q: Two containers from the same image: how much disk?**
> The image layers once, plus each container's upper layer. `docker system df -v` shows shared vs unique size.

**Q: What storage driver does Docker use and what replaced devicemapper/aufs?**
> overlay2 is the default on all modern Linux kernels; aufs and devicemapper were deprecated and removed. Newer
> Docker Engine versions (29) default to the containerd image store, which uses containerd snapshotters (overlayfs).
