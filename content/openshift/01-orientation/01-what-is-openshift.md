---
title: What OpenShift is and how this track works
description: OpenShift as an opinionated Kubernetes distribution, OKD, the editions (OCP, ROSA, ARO, OSD), prerequisites and the track map.
minutes: 12
objectives:
  - Explain what OpenShift adds on top of Kubernetes and why enterprises pay for it
  - Distinguish OKD, OCP, OKE, OPP, ROSA, ARO and OpenShift Dedicated
  - Know how this track simulates infrastructure in JavaScript
  - Know how "Lightspeed" is interpreted in this track
---

## Explain it like I'm 10

Kubernetes is a system that runs and looks after apps packed in containers across many computers. OpenShift is Red Hat's version of Kubernetes that comes with many extra parts already chosen and fitted, such as a web console, build tools, security rules and monitoring.

Think of buying a bike. Plain Kubernetes is a great frame where you choose your own wheels, brakes, lights and bell. OpenShift is the same frame sold fully assembled, with tested parts and a repair service. You have fewer choices, but it works out of the box.

Tiny example: a bank wants to run its apps on its own servers with paid support: OpenShift Container Platform. A team on AWS that wants Red Hat to run it: ROSA. On Azure: ARO. A hobbyist wanting the free community version: OKD.

Words to know:
- **Kubernetes**: open-source software that runs containers across machines.
- **Distribution**: a packaged, opinionated version of Kubernetes.
- **OpenShift Container Platform (OCP)**: Red Hat's self-managed edition.
- **ROSA / ARO / OSD**: managed OpenShift on AWS / Azure / Red Hat's dedicated service.
- **OKD**: the free community upstream of OpenShift.
- **Container**: a packaged app with everything it needs to run.

## What OpenShift is

**Red Hat OpenShift Container Platform (OCP)** is a Kubernetes distribution. Every OpenShift 4 cluster *is* a
conformant Kubernetes cluster: Pods, Deployments, Services, ConfigMaps and `kubectl` all work. OpenShift adds an
opinionated, supported platform around it:

| Area | Vanilla Kubernetes | OpenShift 4 adds |
|---|---|---|
| OS | Any Linux you pick | **RHCOS** (Red Hat Enterprise Linux CoreOS), immutable, managed by the cluster |
| Install/upgrade | kubeadm, your own process | Installer + **Cluster Version Operator** for over-the-air upgrades |
| Ingress | Bring an ingress controller | **Routes** + HAProxy router installed by default |
| Builds | None | **BuildConfig / S2I**, Builds for OpenShift (Shipwright), internal registry |
| Images | Tags only | **ImageStreams** and image-change triggers |
| Security | Pod Security Admission | **SCCs** (restricted-v2 by default), random UIDs per project |
| Auth | Bring OIDC/certs | Built-in **OAuth server** with identity providers |
| Tenancy | Namespaces | **Projects** with self-service request templates |
| Add-ons | DIY Helm charts | **OperatorHub + OLM**, Pipelines (Tekton), GitOps (Argo CD), Service Mesh, monitoring, logging |
| UI | Optional dashboard | Web console with admin and developer views |
| Support | Community | Red Hat support, certified ecosystem, long lifecycles (EUS) |

At the time of writing (October 2026) the newest release is **OpenShift 4.22**, based on **Kubernetes 1.35** (an EUS
release); **4.21** is based on **Kubernetes 1.34** with CRI-O (4.21 release notes, RHBA-2026:1481). Each 4.y minor tracks one upstream Kubernetes minor.

## Editions and relatives

| Name | What it is |
|---|---|
| **OKD** | The community upstream distribution of OpenShift (formerly Origin). Free, no Red Hat support. Recent OKD uses CentOS Stream CoreOS (SCOS). |
| **OCP** | Self-managed OpenShift Container Platform, on bare metal, vSphere, OpenStack, or any cloud |
| **OKE** | OpenShift Kubernetes Engine: the cheaper subset (core platform, no Pipelines/Service Mesh/etc. entitlements) |
| **OPP** | OpenShift Platform Plus: OCP plus Advanced Cluster Management, Advanced Cluster Security, Quay |
| **ROSA** | Red Hat OpenShift Service on AWS: managed, jointly supported by Red Hat and AWS, billed through AWS. Has a Hosted Control Plane (HCP) model |
| **ARO** | Azure Red Hat OpenShift: managed, jointly operated by Microsoft and Red Hat |
| **OSD** | OpenShift Dedicated: Red Hat-managed clusters on AWS or Google Cloud |
| **MicroShift** | Red Hat build of a tiny OpenShift-derived runtime for edge devices |
| **OpenShift Local** | Single-node cluster for a laptop (formerly CodeReady Containers) |

Managed offerings (ROSA, ARO, OSD) mean **you do not own the control plane**: you cannot freely change some
cluster-scoped settings, and SRE teams do the upgrades within the windows you set.

## How this track teaches an infrastructure tool in a browser

A real cluster cannot run here. So:

* Real commands, YAML and output appear in **static** blocks. Output from a real cluster is labelled "Sample output".
* The runnable cells are **JavaScript simulations of the mechanisms** (SCC admission, route termination, ImageStream
  triggers, Tekton DAGs, operator reconcile). Each says where it simplifies.

## About "Lightspeed"

The learner's brief said "Lightspeed". This track **assumes** it means the **Red Hat Lightspeed** family of
generative-AI assistants: **OpenShift Lightspeed** (in the OpenShift web console, GA announced at Red Hat Summit,
May 2025), **Red Hat Ansible Lightspeed with IBM watsonx Code Assistant**, **RHEL Lightspeed** (the command-line
assistant), and the November 2025 rename of Red Hat Insights to **Red Hat Lightspeed**. Module 10 covers them.

## Prerequisites and track map

You should already know Pods, Deployments, Services, ConfigMaps/Secrets and containers (the Kubernetes and Docker
basics). The track runs:

```text
01 Orientation  ->  02 Routes  ->  03 Builds & images  ->  04 Workloads & tenancy
      ->  05 Security (SCC, UIDs, OAuth)  ->  06 Operators & upgrades
      ->  07 Pipelines & GitOps  ->  08 Observability & mesh
      ->  09 Deploying Next.js / Spring Boot + troubleshooting
      ->  10 Lightspeed  ->  11 Interview prep
```

## A first simulation: which edition fits?

```js run
const editions = [
  { name: "OKD", managed: false, support: false, cloud: "any" },
  { name: "OCP", managed: false, support: true, cloud: "any" },
  { name: "ROSA", managed: true, support: true, cloud: "aws" },
  { name: "ARO", managed: true, support: true, cloud: "azure" },
  { name: "OSD", managed: true, support: true, cloud: "aws|gcp" },
];
function pick(req) {
  return editions
    .filter(e => e.support === req.support)
    .filter(e => e.managed === req.managed)
    .filter(e => e.cloud === "any" || e.cloud.split("|").includes(req.cloud))
    .map(e => e.name);
}
console.log(pick({ support: true, managed: true, cloud: "azure" }));
console.log(pick({ support: true, managed: false, cloud: "onprem" }));
```

## Exercise: managed options on AWS

Use the same table. Print the names of every **managed, supported** edition that runs on `aws`, joined by `,`.

```js exercise id=os-aws
const editions = [
  { name: "OKD", managed: false, support: false, cloud: "any" },
  { name: "OCP", managed: false, support: true, cloud: "any" },
  { name: "ROSA", managed: true, support: true, cloud: "aws" },
  { name: "ARO", managed: true, support: true, cloud: "azure" },
  { name: "OSD", managed: true, support: true, cloud: "aws|gcp" },
];
// TODO: filter managed && support && cloud includes "aws", print names joined by ","
console.log("");
```

```text expect id=os-aws
ROSA,OSD
```

```js solution id=os-aws
const editions = [
  { name: "OKD", managed: false, support: false, cloud: "any" },
  { name: "OCP", managed: false, support: true, cloud: "any" },
  { name: "ROSA", managed: true, support: true, cloud: "aws" },
  { name: "ARO", managed: true, support: true, cloud: "azure" },
  { name: "OSD", managed: true, support: true, cloud: "aws|gcp" },
];
console.log(editions.filter(e => e.managed && e.support && e.cloud.split("|").includes("aws")).map(e => e.name).join(","));
```

## Interview check

**Q: Is OpenShift "just Kubernetes"?**

> It is a certified Kubernetes distribution, so Kubernetes APIs work unchanged, but it is opinionated: RHCOS nodes
> managed by the cluster, operator-driven installs and upgrades, Routes, builds and ImageStreams, SCCs with random UIDs,
> a built-in OAuth server, OperatorHub, and a supported stack for pipelines, GitOps, mesh, monitoring and logging.

**Q: What is OKD and when would you use it?**

> The community upstream of OpenShift. Same architecture, no Red Hat support or certified content. Good for labs and
> learning; production enterprises normally buy OCP or a managed service for support and lifecycle guarantees.

**Q: ROSA vs ARO vs OSD?**

> All managed OpenShift. ROSA is on AWS, jointly supported and billed via AWS, with a hosted control plane option. ARO is
> on Azure, jointly run by Microsoft and Red Hat. OSD is Red Hat-managed on AWS or GCP. In all of them the provider's SRE
> owns the control plane and upgrades.

**Q: What do you give up on a managed OpenShift?**

> Control-plane access and some cluster-scoped changes (certain operators, MachineConfigs, SCC edits may be restricted),
> and you upgrade within the provider's support windows. In exchange you get SLAs and no control-plane operations.

**Q: Why might a company pick OpenShift over EKS/AKS/GKE?**

> Hybrid consistency (same platform on-prem and in several clouds), secure defaults, integrated developer tooling,
> one vendor support contract, long-term support (EUS) releases, and certified operators. The cost is licensing and
> an opinionated way of doing things.
