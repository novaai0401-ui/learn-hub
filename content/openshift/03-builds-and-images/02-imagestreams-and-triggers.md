---
title: ImageStreams and image triggers
description: What an ImageStream really stores, tags vs digests, scheduled imports, and how image triggers redeploy Deployments.
minutes: 15
objectives:
  - Explain ImageStream, ImageStreamTag and ImageStreamImage
  - Import external images with scheduled imports and use lookupPolicy
  - Wire an image trigger on a Deployment and predict when it fires
  - Promote images between environments by tagging
---

## Explain it like I'm 10

An ImageStream is OpenShift's list of nicknames for container images. Each nickname, called a tag, points to an exact image. When a tag starts pointing to a new image, OpenShift can automatically redeploy the apps that use it.

Think of a class noticeboard saying "Today's lunch: see photo". The photo can be swapped for a new one. Anyone who follows the noticeboard gets told when the photo changes and can act on it.

Tiny example: ImageStream "shop" has tag "prod" pointing to image sha256:aa11. A new build finishes and the tag moves to sha256:bb22. A Deployment with an image trigger on "shop:prod" notices and rolls out pods with the new image. A scheduled import checks an outside registry every so often for tag changes.

Where the picture stops working: an ImageStream does not store the image itself, only references to images held in a registry.

Words to know:
- **ImageStream**: an object grouping tags that reference images.
- **Tag**: a human name, like "prod", for an image.
- **Digest**: an exact, unchangeable image fingerprint.
- **Scheduled import**: periodically re-checking an external tag.
- **Image trigger**: an annotation that redeploys when a tag changes.

## What an ImageStream is

An **ImageStream** does not store image layers. It is a **named pointer list**: each tag maps to a history of image
**digests** (`sha256:...`) that live in some registry (the internal one or an external one).

```yaml
apiVersion: image.openshift.io/v1
kind: ImageStream
metadata:
  name: web
spec:
  lookupPolicy:
    local: true            # lets plain Deployments use "image: web:prod" in this namespace
  tags:
    - name: upstream
      from:
        kind: DockerImage
        name: quay.io/acme/web:1.4
      importPolicy:
        scheduled: true    # re-import periodically (default interval 15 min, cluster-configurable)
        importMode: PreserveOriginal   # keep the manifest list (multi-arch), 4.12+
      referencePolicy:
        type: Local        # pull through the internal registry (cached, uses cluster pull secret)
status:
  tags:
    - tag: latest
      items:
        - dockerImageReference: image-registry.openshift-image-registry.svc:5000/team-a/web@sha256:bbb...
        - dockerImageReference: image-registry.openshift-image-registry.svc:5000/team-a/web@sha256:aaa...
```

* **ImageStreamTag** `web:latest` = the current top of a tag's history. **ImageStreamImage** `web@sha256:...` = one exact image.
* Pods always run a **digest**, so rollbacks and audits are exact even if a tag moves.
* `oc tag web:latest web:prod` copies the *current digest* to another tag (promotion). `oc tag --alias` makes a
  tracking alias instead. `oc import-image web:upstream --confirm` forces a re-import.

## Image triggers on Deployments

DeploymentConfigs had native image triggers. For **Deployments**, OpenShift uses an annotation the trigger
controller watches:

```bash
oc set triggers deployment/web --from-image=web:prod --containers=web
```

which writes:

```yaml
metadata:
  annotations:
    image.openshift.io/triggers: '[{"from":{"kind":"ImageStreamTag","name":"web:prod"},"fieldPath":"spec.template.spec.containers[?(@.name==\"web\")].image"}]'
```

When `web:prod` points to a **new digest**, the controller writes that digest into the container `image` field, and
the Deployment controller does a normal rolling update. If the digest is unchanged nothing happens.

## Simulation: tags, imports and triggers

```js run
// ImageStream with tag history + trigger controller (simplified).
const is = { name: "web", tags: { latest: [], prod: [] } };
const deployment = { name: "web", image: null, revision: 0, trigger: "web:prod" };
const log = [];

function pushTag(tag, digest) {
  const hist = is.tags[tag];
  if (hist[0] === digest) { log.push(`${tag}: ${digest} unchanged`); return; }
  hist.unshift(digest);
  log.push(`${tag} -> ${digest}`);
  reconcileTriggers(`${is.name}:${tag}`);
}
function reconcileTriggers(ist) {
  if (deployment.trigger !== ist) return;
  const digest = is.tags[ist.split(":")[1]][0];
  if (deployment.image === digest) return;
  deployment.image = digest; deployment.revision++;
  log.push(`  trigger: deploy/web image=${digest} rollout #${deployment.revision}`);
}
pushTag("latest", "sha256:aaa");        // a build pushed
pushTag("prod", is.tags.latest[0]);     // oc tag web:latest web:prod
pushTag("latest", "sha256:bbb");        // new build, prod untouched
pushTag("prod", "sha256:aaa");          // re-tag same digest: no rollout
pushTag("prod", is.tags.latest[0]);     // promote bbb
pushTag("prod", is.tags.prod[1]);       // rollback by re-tagging old digest
log.forEach(l => console.log(l));
console.log("prod history:", is.tags.prod.join(" "));
```

Simplification: the real history keeps every item with timestamps and generation, and a rollback re-tag creates a new
history entry pointing to an old digest, exactly as shown.

## Exercise: count rollouts

Using the same rules, given this sequence of digests tagged to `prod`, count how many rollouts the trigger causes
(a rollout happens only when the digest differs from the one currently deployed). Print the number.

```js exercise id=is-rollouts
const prodTags = ["sha256:a", "sha256:a", "sha256:b", "sha256:b", "sha256:a", "sha256:c"];
function countRollouts(seq) {
  // TODO
  return 0;
}
console.log(countRollouts(prodTags));
```

```text expect id=is-rollouts
4
```

```js solution id=is-rollouts
const prodTags = ["sha256:a", "sha256:a", "sha256:b", "sha256:b", "sha256:a", "sha256:c"];
function countRollouts(seq) {
  let current = null, n = 0;
  for (const d of seq) if (d !== current) { current = d; n++; }
  return n;
}
console.log(countRollouts(prodTags));
```

## Interview check

**Q: What is an ImageStream? Does it store images?**

> No layers. It is an API object mapping tags to histories of image digests in some registry, with import policies
> and triggers. It gives stable names, exact digests, rollback by re-tagging and event-driven rebuilds and redeploys.

**Q: How do image triggers work with a Deployment?**

> The `image.openshift.io/triggers` annotation names an ImageStreamTag and a container field path. When the tag points
> to a new digest, the trigger controller patches the container image to that digest, which starts a rolling update.

**Q: How would you promote dev to prod with ImageStreams?**

> `oc tag dev/web:latest prod/web:prod` after tests pass; prod's Deployment triggers on `web:prod`. The prod service
> account needs `system:image-puller` on the dev namespace, or use a shared registry. GitOps teams instead commit the
> digest to Git.

**Q: Why use `referencePolicy: Local`?**

> Pods pull via the internal registry, which proxies and caches the external image using the cluster's credentials,
> so nodes do not each need external registry access or pull secrets.

**Q: Tag vs digest in production manifests?**

> Digest. A tag can move; a digest is immutable, so what was tested is what runs, and rollbacks are exact.
