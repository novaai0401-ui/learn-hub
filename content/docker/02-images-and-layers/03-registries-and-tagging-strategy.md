---
title: Registries, pushing and tagging strategy
description: Tag, push and promote images, design a tag scheme around git SHAs and semver, and enforce immutable tags.
minutes: 13
objectives:
  - Tag and push to a private registry and authenticate in CI
  - Design a tagging scheme that is traceable and immutable
  - Promote the same digest across environments instead of rebuilding
---

## Explain it like I'm 10

Images are pushed to a registry so other machines can pull them. A good tag naming plan makes it clear exactly which code is running, and immutable tags stop anyone from quietly replacing an image.

Think of numbered library copies. If two different books could both be labelled "copy 7", nobody could tell which one a pupil borrowed. A rule that "once a number is used, it can never be reused" keeps records honest.

Tiny example: CI builds commit 3f9a1c2 and tags it web:sha-3f9a1c2 and web:1.4.2. The same image (same digest) is promoted from staging to production by re-tagging or copying, not rebuilt. If someone tries to push a different image as web:1.4.2 again, a registry with immutable tags refuses.

**Words to know**
- **Push / pull**: upload an image to a registry, or download it.
- **docker tag**: add another name to an existing image.
- **Git SHA**: the unique id of a code commit.
- **Semver**: version numbers like 1.4.0 (major, minor, patch).
- **Promotion**: moving the same image through environments.
- **Immutable tag**: a tag that cannot be overwritten.
- **latest**: a default tag that says nothing about which version it is.

## Push and pull

```bash
docker login ghcr.io -u "$GH_USER" --password-stdin <<< "$GH_TOKEN"
docker build -t ghcr.io/acme/web:1.4.2 -t ghcr.io/acme/web:sha-3f9a1c2 .
docker push ghcr.io/acme/web:1.4.2
docker push ghcr.io/acme/web:sha-3f9a1c2      # layers already uploaded: only a manifest PUT
```

Sample output:

```text
The push refers to repository [ghcr.io/acme/web]
5f70bf18a086: Layer already exists
a1d3c4e5f6b7: Pushed
1.4.2: digest: sha256:7e1d...b2 size: 1573
```

Registries deduplicate by digest: pushing a second tag for the same image uploads nothing but the tag reference.
`--password-stdin` keeps tokens out of shell history and `ps`.

## A tagging scheme that survives an incident review

| Tag | Mutable? | Purpose |
|---|---|---|
| `sha-<gitsha7>` | **No** | Exact traceability to the commit, what deployments reference |
| `1.4.2` | No | Release; created once from the same digest as its `sha-` tag |
| `1.4`, `1` | Yes | Convenience for consumers who accept patch updates |
| `main`, `latest` | Yes | Developer convenience only, never in prod manifests |

Rules a lead should be able to defend:

1. **Build once, promote the digest.** Staging and prod deploy the identical digest; rebuilding per environment
   invalidates testing. Configuration differs via env vars/ConfigMaps, not images.
2. **Immutable tags at the registry**: ECR `imageTagMutability=IMMUTABLE`, Harbor tag immutability rules, GHCR and
   Artifactory via policy. A push of an existing tag then fails.
3. **Promotion** = re-tag or copy without rebuild: `crane tag`, `skopeo copy`, or `docker buildx imagetools create`.
4. **Retention**: lifecycle rules delete untagged and old `sha-` tags, keep releases.

```bash
skopeo copy docker://registry.dev/acme/web@sha256:7e1d... docker://registry.prod/acme/web:1.4.2
```

## Simulation: immutable registry

```js setup
function makeRegistry({ immutable = [] } = {}) {
  const tags = {};
  const isImmutable = (t) => immutable.some((re) => re.test(t));
  return {
    push(tag, digest) {
      if (tags[tag] && tags[tag] !== digest && isImmutable(tag)) return `DENIED ${tag} already points to ${tags[tag]}`;
      const prev = tags[tag];
      tags[tag] = digest;
      return prev && prev !== digest ? `MOVED ${tag} ${prev}->${digest}` : `OK ${tag}@${digest}`;
    },
    resolve: (tag) => tags[tag] ?? "not found",
  };
}
```

```js run
const reg = makeRegistry({ immutable: [/^sha-/, /^\d+\.\d+\.\d+$/] });
console.log(reg.push("sha-3f9a1c2", "d1"));
console.log(reg.push("1.4.2", "d1"));
console.log(reg.push("latest", "d1"));
console.log(reg.push("latest", "d2"));
console.log(reg.push("1.4.2", "d2"));
console.log(reg.resolve("1.4.2"));
```

## Exercise: tags for a build

Write `tagsFor(version, sha)` that returns the tag list for a release build: `sha-<first 7 chars>`, the full
version, `major.minor`, and `major`. For a prerelease version (contains `-`), return only the sha tag and the full
version. Print the arrays as JSON on one line each with `JSON.stringify`.

```js exercise id=tag-scheme
function tagsFor(version, sha) {
  // TODO
  return [];
}
console.log(JSON.stringify(tagsFor("1.4.2", "3f9a1c2e88")));
console.log(JSON.stringify(tagsFor("2.0.0-rc.1", "abcdef1234")));
```

```text expect id=tag-scheme
["sha-3f9a1c2","1.4.2","1.4","1"]
["sha-abcdef1","2.0.0-rc.1"]
```

```js solution id=tag-scheme
function tagsFor(version, sha) {
  const tags = [`sha-${sha.slice(0, 7)}`, version];
  if (version.includes("-")) return tags;
  const [maj, min] = version.split(".");
  return [...tags, `${maj}.${min}`, maj];
}
console.log(JSON.stringify(tagsFor("1.4.2", "3f9a1c2e88")));
console.log(JSON.stringify(tagsFor("2.0.0-rc.1", "abcdef1234")));
```

## Interview check

**Q: Why promote images rather than rebuild per environment?**
> A rebuild can pull different base layers or dependencies, so prod would run something never tested. Promoting the
> digest guarantees bit-identical artefacts; environment differences live in configuration.

**Q: How do you make tags immutable?**
> Registry-side policy (ECR immutable repositories, Harbor immutability rules, Artifactory/Quay settings) so a push to
> an existing tag is rejected, plus deploying by digest so even a mutated tag cannot change a running release.

**Q: What tag do your Kubernetes manifests reference?**
> A unique immutable tag such as `sha-3f9a1c2` or the digest itself, injected by the pipeline (kustomize image
> transformer, Helm value, Harness artifact). Never `latest`.

**Q: Second push of the same image under a new tag is instant. Why?**
> Blobs are content-addressed; the registry already has every layer and the manifest, so only the tag reference is written.

**Q: How do you keep a registry from growing forever?**
> Lifecycle/retention policies deleting untagged manifests and old commit tags, then registry garbage collection.
> Keep release tags and anything currently deployed (or signed and referenced).
