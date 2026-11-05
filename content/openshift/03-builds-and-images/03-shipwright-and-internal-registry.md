---
title: Builds for OpenShift (Shipwright) and the internal registry
description: Shipwright Build/BuildRun, the integrated image registry, pull secrets, and fixing ImagePullBackOff from the internal registry.
minutes: 14
objectives:
  - Compare BuildConfig with Builds for Red Hat OpenShift (Shipwright)
  - Know the internal registry hostnames, routes and permissions
  - Diagnose ImagePullBackOff from the internal registry
---

## Explain it like I'm 10

Shipwright is a newer, Kubernetes-standard way to build images in the cluster, offered as "Builds for Red Hat OpenShift". The integrated registry is OpenShift's built-in store for images. This lesson also explains how to fix pods that cannot download their image.

Think of a school art room with a storage cupboard. Shipwright is the art teacher's step-by-step project sheet. The cupboard is the registry. A pupil from another class needs a permission slip to take something from your class's shelf: that slip is the pull permission.

Tiny example: a BuildRun builds "shop" and pushes it to the internal registry in namespace "build". A pod in namespace "prod" tries to pull it and gets ImagePullBackOff. Fix: give prod's service account the image-puller role on the build namespace.

Words to know:
- **Shipwright**: an open-source build framework for Kubernetes.
- **Build / BuildRun**: a build definition / one run of it.
- **Build strategy**: how images are built, for example Buildah or S2I.
- **Integrated registry**: OpenShift's internal image registry.
- **Pull secret**: credentials used to download images.
- **ImagePullBackOff**: a pod status meaning image download keeps failing.
- **system:image-puller**: a role allowing image pulls from a namespace.

## Builds for Red Hat OpenShift (Shipwright)

**Builds for Red Hat OpenShift** is the supported distribution of the **Shipwright** project (CNCF Sandbox since August 2024, previously in the CD Foundation), installed by an
operator (1.0 GA announced **9 April 2024**). It is the strategic, Kubernetes-native build API; BuildConfig still works.

```yaml
apiVersion: shipwright.io/v1beta1
kind: Build
metadata:
  name: web
spec:
  source:
    type: Git
    git:
      url: https://github.com/acme/web
    contextDir: apps/web
  strategy:
    kind: ClusterBuildStrategy
    name: buildah            # also: source-to-image, buildpacks
  output:
    image: image-registry.openshift-image-registry.svc:5000/team-a/web:latest
---
apiVersion: shipwright.io/v1beta1
kind: BuildRun
metadata:
  generateName: web-
spec:
  build:
    name: web
```

| | BuildConfig | Shipwright Build |
|---|---|---|
| API group | `build.openshift.io` (OpenShift only) | `shipwright.io` (upstream CNCF) |
| Run object | Build | BuildRun (executes as a Tekton TaskRun) |
| Strategies | Source, Docker, Custom | ClusterBuildStrategy: buildah, source-to-image, buildpacks, extensible |
| Triggers | ImageChange, ConfigChange, webhooks | Shipwright triggers / Tekton / CI |

## The integrated registry

The **Image Registry Operator** runs the internal registry in `openshift-image-registry`:

* In-cluster name: `image-registry.openshift-image-registry.svc:5000/<namespace>/<imagestream>:<tag>`.
* Not exposed externally by default. Expose with `oc patch configs.imageregistry.operator.openshift.io/cluster --type=merge -p '{"spec":{"defaultRoute":true}}'`,
  giving `default-route-openshift-image-registry.apps.<domain>`.
* Storage: object storage on clouds; on bare metal it starts `Removed` until you configure a PVC.
* Login with your OAuth token: `podman login -u $(oc whoami) -p $(oc whoami -t) <route host>`.
* Permissions are **RBAC on ImageStreams**: `system:image-puller` (pull), `system:image-pusher`, `registry-viewer`.
  Each namespace's `default` service account can pull from **its own** namespace; the `builder` SA can push.

## ImagePullBackOff from the internal registry

```bash
oc describe pod web-7c9d-xyz
```

Sample output:

```text
Events:
  Warning  Failed  kubelet  Failed to pull image "image-registry.openshift-image-registry.svc:5000/team-dev/web:1.2":
           rpc error: ... authentication required
  Warning  Failed  kubelet  Error: ImagePullBackOff
```

Causes, in the order to check them:

1. **Cross-namespace pull without permission** (most common). Prod pods pull `team-dev/web`. Fix:
   `oc policy add-role-to-group system:image-puller system:serviceaccounts:team-prod -n team-dev`.
2. **Tag or ImageStream does not exist** (`manifest unknown`): wrong name, the build never pushed, or a typo in namespace.
3. **Short name without lookupPolicy**: `image: web:1.2` only resolves via the ImageStream if `lookupPolicy.local: true`
   or a trigger rewrote it; otherwise the node tries `docker.io/library/web:1.2`.
4. **External route hostname used in the pod**: nodes pull the internal service name; the external route needs
   separate creds and trust.
5. **Registry down or storage misconfigured**: `oc get co image-registry`.
6. **The pod's service account lacks the dockercfg secret** (custom SA created in odd ways); check `oc get sa web -o yaml`.

## Simulation: can this pod pull?

```js run
const imageStreams = { "team-dev/web": ["1.2", "latest"] };
const pullerBindings = [ // namespace -> subjects with system:image-puller
  { ns: "team-dev", subject: "system:serviceaccounts:team-dev" },
];
function canPull(pod) {
  const m = pod.image.match(/^image-registry\.openshift-image-registry\.svc:5000\/([^/]+)\/([^:]+):(.+)$/);
  if (!m) return "not an internal image";
  const [, ns, name, tag] = m;
  const is = imageStreams[`${ns}/${name}`];
  if (!is || !is.includes(tag)) return "ErrImagePull: manifest unknown";
  if (ns === pod.ns) return "pulled (same namespace)";
  const ok = pullerBindings.some(b => b.ns === ns &&
    (b.subject === `system:serviceaccounts:${pod.ns}` || b.subject === `system:serviceaccount:${pod.ns}:${pod.sa}`));
  return ok ? "pulled (granted image-puller)" : "ImagePullBackOff: authentication required";
}
const img = "image-registry.openshift-image-registry.svc:5000/team-dev/web:1.2";
console.log(canPull({ ns: "team-dev", sa: "default", image: img }));
console.log(canPull({ ns: "team-prod", sa: "default", image: img }));
pullerBindings.push({ ns: "team-dev", subject: "system:serviceaccounts:team-prod" });
console.log(canPull({ ns: "team-prod", sa: "default", image: img }));
console.log(canPull({ ns: "team-prod", sa: "default", image: img.replace("1.2", "1.3") }));
```

## Exercise: the grant command

Write `grant(fromNs, toNs)` returning the `oc policy` command that lets every service account in `toNs` pull images
from `fromNs`. Print it for `team-dev` to `team-qa`.

```js exercise id=grant-pull
function grant(fromNs, toNs) {
  // TODO
  return "";
}
console.log(grant("team-dev", "team-qa"));
```

```text expect id=grant-pull
oc policy add-role-to-group system:image-puller system:serviceaccounts:team-qa -n team-dev
```

```js solution id=grant-pull
function grant(fromNs, toNs) {
  return `oc policy add-role-to-group system:image-puller system:serviceaccounts:${toNs} -n ${fromNs}`;
}
console.log(grant("team-dev", "team-qa"));
```

## Interview check

**Q: A pod in prod gets ImagePullBackOff for an image built in dev on the internal registry. Fix?**

> Grant `system:image-puller` in the dev namespace to `system:serviceaccounts:prod` (or one SA). Each namespace's SAs
> can pull only from their own namespace by default. Also confirm the tag exists.

**Q: How is access to the internal registry controlled?**

> By OpenShift RBAC on ImageStreams: `system:image-puller`, `system:image-pusher`, `registry-viewer`/`registry-editor`.
> Clients authenticate with their OAuth or service account token.

**Q: BuildConfig vs Shipwright?**

> BuildConfig is the OpenShift-only legacy build API with S2I, Docker and triggers. Shipwright (Builds for Red Hat
> OpenShift) is the CNCF build API running on Tekton with pluggable strategies like buildah, S2I and buildpacks; it is
> the strategic direction.

**Q: Why does `image: web:1.2` work in one namespace and not another?**

> It resolves through an ImageStream only when that namespace's ImageStream has `lookupPolicy.local: true` or a trigger
> resolved it; otherwise the runtime treats it as a Docker Hub short name.

**Q: Should production use the internal registry?**

> Many teams use an enterprise registry (Quay, Artifactory, ECR) for scanning, signing, geo-replication and sharing
> across clusters, and use the internal registry for in-cluster builds and dev.
