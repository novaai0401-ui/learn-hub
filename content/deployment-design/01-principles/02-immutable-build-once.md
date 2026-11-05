---
title: Immutable infrastructure and build once, deploy many
description: Why you replace rather than patch, why one artifact is promoted through environments, and how digests prove it.
minutes: 13
objectives:
  - Contrast mutable and immutable infrastructure
  - State why rebuilding per environment breaks the evidence chain
  - Detect drift by comparing digests
---

## Explain it like I'm 10

Immutable means "never changed after it is made". In deployment, it means you build your app once into a sealed package and send that exact package to testing and then to production, instead of fixing servers by hand or rebuilding for each place.

Think of baking a cake for a competition. You bake one cake, a judge tastes it, and that same cake goes on the winner's table. If you baked a second cake for the table, it might taste different, and the judge's approval would mean nothing.

Tiny example: the build makes image "shop@sha256:ab12..." The test environment runs that digest, tests pass, and production is told to run exactly "sha256:ab12...". Because the digest is a fingerprint of the contents, you can prove nothing changed.

Words to know:
- **Immutable**: not modified after creation; replaced instead.
- **Pets vs cattle**: servers lovingly hand-fixed vs identical ones replaced freely.
- **Snowflake server**: a server so hand-tweaked nobody can rebuild it.
- **Artifact**: the built output, such as a container image.
- **Promote**: move the same artifact to the next environment.
- **Digest**: a hash that uniquely identifies an image's exact contents.

## Pets, cattle and snowflakes

**Mutable** infrastructure is updated in place: SSH in, `apt upgrade`, copy a jar. After months each server has a unique history, a *snowflake*, and nobody can rebuild it. A rollback means reversing unknown steps.

**Immutable** infrastructure is never changed after creation. To change anything, build a new image and replace the instance. A server is disposable, so scaling, recovery and rollback become the same operation: start known-good instances.

| | Mutable | Immutable |
|---|---|---|
| Change | Patch in place | Replace |
| Rollback | Reverse the steps | Point at the old image |
| Drift | Accumulates | Removed on every replace |
| Cost | Fast small change | Needs image pipeline, stateless design |
| Debug | SSH | Telemetry shipped off the box |

State is the catch: databases cannot be thrown away, so immutable designs push state to managed stores and volumes.

## Build once, deploy many

If you rebuild for production, the binary that passed staging is not the binary in production. Dependencies may have floated and the compiler may have changed. Every test result becomes evidence about a different thing. So:

- Build **one** artifact, once, at commit time.
- Address it by **digest** (`sha256:...`), because tags can be moved.
- Promote the same digest through dev, staging and production.
- Keep environment differences out of it (next lesson).

The mechanics of promotion are in the CI/CD track (`02-branching-versioning-artifacts/03-build-once-promote-artifacts`), and digests in the Docker track (`02-images-and-layers/02-manifests-tags-and-digests`).

```yaml
# Pinned: this exact content, forever
image: registry.example.com/cart-api@sha256:9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08
# Not this: "latest" and even "1.4.2" can be repointed
# image: registry.example.com/cart-api:latest
```

## Simulation

```js run
const staging = { image: "sha256:aaa" };
let production = { image: "sha256:bbb" }; // rebuilt: different bytes, same tag
console.log("evidence applies?", staging.image === production.image);
production = { image: staging.image };    // promoted
console.log("evidence applies?", staging.image === production.image);
```

## Exercise: find drifted hosts

```js exercise id=drift
// Return the sorted names of hosts whose digest differs from desired.
function drifted(desired, hosts) {
  return []; // TODO
}
const hosts = [
  { name: "web-3", digest: "sha256:new" },
  { name: "web-1", digest: "sha256:old" },
  { name: "web-2", digest: "sha256:new" },
  { name: "web-0", digest: "sha256:hotfix" },
];
console.log(drifted("sha256:new", hosts).join(","));
```

```text expect id=drift
web-0,web-1
```

```js solution id=drift
function drifted(desired, hosts) {
  return hosts.filter(h => h.digest !== desired).map(h => h.name).sort();
}
const hosts = [
  { name: "web-3", digest: "sha256:new" },
  { name: "web-1", digest: "sha256:old" },
  { name: "web-2", digest: "sha256:new" },
  { name: "web-0", digest: "sha256:hotfix" },
];
console.log(drifted("sha256:new", hosts).join(","));
```

## Interview check

**Q: Why not rebuild the image for each environment?**
> The test evidence then belongs to a different artifact. Floating dependencies or a changed base image can introduce a difference that was never tested. Build once and promote by digest.

**Q: Tags or digests in production manifests?**
> Digests, or tags enforced as immutable by the registry. A digest is a content hash, so it cannot silently change. Keep the tag as a human label.

**Q: How do you patch a CVE in immutable infrastructure?**
> Rebuild from the patched base, run it through the normal pipeline, and replace instances. The emergency path is the same path, only with faster gates.

**Q: What are the downsides of immutability?**
> Image pipeline work, slower small changes, and the need to externalise state and logs. Long-lived connections are also disrupted by replacement.

**Q: An engineer hotfixed a pod by hand. What happens?**
> It disappears on the next rollout or pod restart, because the source of truth never changed. GitOps reports drift, and the fix must go through the pipeline.
