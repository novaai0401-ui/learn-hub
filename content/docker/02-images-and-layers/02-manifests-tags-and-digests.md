---
title: Manifests, tags and digests
description: What an image reference resolves to, multi-arch image indexes, and why a tag is a movable pointer while a digest is a content hash.
minutes: 13
objectives:
  - Parse an image reference into registry, repository, tag and digest
  - Explain manifest, config and image index (multi-arch)
  - Choose between tag and digest pinning
---

## Explain it like I'm 10

An image name like nginx:1.27 points to a specific set of layers in a registry. A tag is a nickname that can be moved to point at something else. A digest is a fingerprint of the exact content and never changes.

Think of a library. A tag is like a shelf label "Best Books": the librarian can swap which book sits there. A digest is the book's unique code printed inside; it always means that exact book.

Tiny example: registry.example.com/team/web:1.4 has a registry, a repository and a tag. Adding @sha256:ab12... pins one exact image. A multi-arch image index lists one image for Intel computers and another for ARM ones, and Docker picks the right one for your machine.

**Words to know**
- **Image reference**: the full name: registry, repository, tag or digest.
- **Registry**: a server that stores images.
- **Repository**: a named collection of related images.
- **Tag**: a movable human-friendly label.
- **Digest**: a content hash, like sha256:..., that identifies exact content.
- **Manifest**: a document listing an image's config and layers.
- **Image index**: a list of manifests for different CPU types.

## Anatomy of a reference

```text
ghcr.io/acme/web-frontend:1.4.2@sha256:9b1c...e7
\_____/ \_______________/ \___/ \______________/
registry   repository      tag      digest
```

Defaults: registry `docker.io`, namespace `library/` for official images, tag `latest`. So `node` means
`docker.io/library/node:latest`. If both tag and digest are given, the **digest wins** and the tag is informational.

## What the registry stores

```text
image index (manifest list)  application/vnd.oci.image.index.v1+json
  ├─ manifest linux/amd64  -> config blob (env, cmd, user, history, rootfs.diff_ids)
  │                        -> layer blobs (tar+gzip/zstd), each by sha256
  └─ manifest linux/arm64  -> config blob, layer blobs
```

* A **digest** is `sha256` of the exact manifest bytes. Change one layer and every digest above it changes.
* `docker pull node:22` fetches the index, picks the manifest matching your platform, then fetches missing blobs.
* `docker images` shows an **image ID** (the config digest), which differs from the **repo digest** (manifest digest)
  you pin in deployments.

```bash
docker buildx imagetools inspect node:22-slim
```

Sample output:

```text
Name:      docker.io/library/node:22-slim
MediaType: application/vnd.oci.image.index.v1+json
Digest:    sha256:4b2f...c1
Manifests:
  Name:      docker.io/library/node:22-slim@sha256:aa01...
  Platform:  linux/amd64
  Name:      docker.io/library/node:22-slim@sha256:bb02...
  Platform:  linux/arm64
```

## Tags are pointers

A tag is a mutable name in the registry. `node:22-slim` today and next month point to different digests (security
patches). Consequences:

* Builds with `FROM node:22-slim` are not reproducible; pin `FROM node:22-slim@sha256:...` and let Renovate or
  Dependabot bump the digest via PRs.
* Kubernetes `imagePullPolicy: IfNotPresent` with a reused tag means nodes run **different code** depending on
  cache. Deploy by digest or by unique immutable tags.

## Simulation: parse references

```js setup
function parseRef(ref) {
  let digest = null;
  const at = ref.indexOf("@");
  if (at >= 0) { digest = ref.slice(at + 1); ref = ref.slice(0, at); }
  let tag = null;
  const lastSlash = ref.lastIndexOf("/");
  const colon = ref.lastIndexOf(":");
  if (colon > lastSlash) { tag = ref.slice(colon + 1); ref = ref.slice(0, colon); }
  const parts = ref.split("/");
  let registry = "docker.io";
  const first = parts[0];
  if (parts.length > 1 && (first.includes(".") || first.includes(":") || first === "localhost")) {
    registry = parts.shift();
  }
  let repository = parts.join("/");
  if (registry === "docker.io" && parts.length === 1) repository = "library/" + repository;
  if (!tag && !digest) tag = "latest";
  return { registry, repository, tag, digest };
}
```

```js run
console.log(parseRef("node"));
console.log(parseRef("localhost:5000/team/api:dev"));
console.log(parseRef("ghcr.io/acme/web@sha256:abc"));
```

Simplified: the real grammar (distribution/reference) also validates characters and lengths and lower-cases nothing.

## Exercise: fully qualify

Using `parseRef` (already loaded), print the canonical form `registry/repository:tag` (or `@digest` when a digest
is present instead of the tag) for each input, one per line.

```js exercise id=canonical
const refs = ["redis:7.4", "bitnami/kafka", "quay.io/keycloak/keycloak:26.0@sha256:f00d"];
for (const r of refs) {
  const p = parseRef(r);
  // TODO
  console.log(r);
}
```

```text expect id=canonical
docker.io/library/redis:7.4
docker.io/bitnami/kafka:latest
quay.io/keycloak/keycloak@sha256:f00d
```

```js solution id=canonical
const refs = ["redis:7.4", "bitnami/kafka", "quay.io/keycloak/keycloak:26.0@sha256:f00d"];
for (const r of refs) {
  const p = parseRef(r);
  console.log(`${p.registry}/${p.repository}${p.digest ? "@" + p.digest : ":" + p.tag}`);
}
```

## Interview check

**Q: Tag vs digest?**
> A tag is a mutable pointer that the publisher can move; a digest is the sha256 of the manifest and identifies exact
> content. Pin digests for reproducibility and supply-chain safety; use tags for humans.

**Q: How does one tag serve both amd64 and arm64?**
> The tag points to an image index (manifest list) with one manifest per platform. The client picks the matching
> platform. You build these with `docker buildx build --platform linux/amd64,linux/arm64 --push`.

**Q: Why is `:latest` dangerous?**
> It is just the default tag name, not "newest". It moves, it is not reproducible, and with `IfNotPresent` different
> nodes may run different images. In Kubernetes, a `:latest` tag also defaults the pull policy to `Always`.

**Q: Image ID vs repo digest?**
> Image ID is the digest of the config JSON (local identity). Repo digest is the manifest digest in a registry,
> which is what you reference in deployments and what signatures attach to.

**Q: An Apple Silicon developer builds and pushes; prod pods fail with `exec format error`. Why?**
> The image was built for linux/arm64 only. Build with `--platform linux/amd64` or multi-platform in CI.
