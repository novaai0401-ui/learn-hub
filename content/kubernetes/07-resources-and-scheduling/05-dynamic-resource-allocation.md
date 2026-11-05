---
title: Dynamic Resource Allocation for GPUs and devices
description: Why device plugins were not enough, DRA's DeviceClass, ResourceSlice, ResourceClaim and ResourceClaimTemplate objects, CEL device selection, sharing, and how the scheduler allocates.
minutes: 14
objectives:
  - Contrast device plugins with Dynamic Resource Allocation
  - Write a ResourceClaimTemplate that selects devices by attribute
  - Explain who publishes, allocates and prepares devices
  - Simulate attribute-based allocation with a fallback request
---

## Explain it like I'm 10

Some apps need special hardware like GPUs. The older device plug-in method could only count devices ("give me 1 GPU"). Dynamic Resource Allocation lets Pods describe exactly what kind of device they need, and lets devices be shared.

Think of booking a school computer. The old way: "give me any one computer". The new way: "give me a computer with at least 16 GB memory and a drawing tablet, and my partner and I will share it". The office has a list of every computer and its details, and finds one that matches.

Tiny example: a node's driver publishes a ResourceSlice listing two GPUs: one with 40 GB, one with 80 GB. A ResourceClaim says "device class gpu, with memory at least 64 GB", written as a CEL expression. The scheduler allocates the 80 GB GPU and places the Pod on that node. Two containers in the Pod can share the same claim.

Words to know:
- **Device plug-in**: the older count-based device method.
- **DRA**: Dynamic Resource Allocation.
- **DeviceClass**: a category of devices and default selectors.
- **ResourceSlice**: a driver's list of available devices and their attributes.
- **ResourceClaim / ResourceClaimTemplate**: a request for devices / a template making one per Pod.
- **CEL**: a small expression language used for device selection.
- **Allocation**: the scheduler choosing specific devices for a claim.

## Device plugins and their limit

Since 1.10, GPUs reach Pods through **device plugins**: a DaemonSet advertises an extended resource such as
`nvidia.com/gpu: 8` and Pods request `limits: { nvidia.com/gpu: 1 }`. The scheduler only sees **a count of identical
opaque units**. You cannot ask for "a GPU with at least 40 GB of memory", share one device between containers in a
controlled way, or describe topology (same PCIe root, NVLink), so clusters fell back to node labels and one node pool
per GPU model.

## DRA

**Dynamic Resource Allocation** (structured parameters; core **GA in 1.34**, `resource.k8s.io/v1`, on by default)
models devices as data the scheduler understands:

| Object | Written by | Meaning |
|---|---|---|
| **DeviceClass** | cluster admin / driver install | A kind of device and default config: "gpu.example.com, any model" |
| **ResourceSlice** | the DRA driver on each node | The devices that exist, with **attributes** (model, memory, driver version, PCIe root) and capacity |
| **ResourceClaim** | user, or generated from a template | "I need N devices of this class matching these CEL selectors" |
| **ResourceClaimTemplate** | user, in the Pod spec | Creates one claim per Pod, deleted with the Pod |

```yaml
apiVersion: resource.k8s.io/v1
kind: ResourceClaimTemplate
metadata: { name: big-gpu, namespace: ml }
spec:
  spec:
    devices:
      requests:
        - name: gpu
          exactly:
            deviceClassName: gpu.example.com
            count: 1
            selectors:
              - cel:
                  expression: device.capacity["gpu.example.com"].memory.compareTo(quantity("40Gi")) >= 0
---
apiVersion: v1
kind: Pod
metadata: { name: trainer, namespace: ml }
spec:
  resourceClaims:
    - name: gpu
      resourceClaimTemplateName: big-gpu
  containers:
    - name: train
      image: registry.example.com/trainer:3.2
      resources:
        claims: [{ name: gpu }]          # this container gets the allocated device
```

Flow: the driver publishes ResourceSlices; the **scheduler** finds a node whose slices can satisfy every claim of the
Pod, **allocates** specific devices and writes the result into the claim's status; kubelet asks the node's DRA driver
to **prepare** them (CDI device injection) before the containers start. A claim referenced by several Pods is
**shared** between them, which is how you give a set of Pods the same device on purpose.

Extensions around the GA core are at different stages (alpha or beta depending on your version): a **prioritized
list** of alternatives (`firstAvailable`: "one big GPU, else two smaller ones"), admin access for monitoring tools,
partitionable devices, consumable capacity and device taints. Check the feature-gate list for your version before
designing around them. Device plugins still work and remain common for simple "one GPU" cases.

## Simulation: attribute-based allocation

**Simplifications:** JS predicates instead of CEL, one node, first-fit in slice order, and no topology constraints.

```js run
const slice = [
  { name: "gpu-0", model: "A100", memGi: 40, allocated: false },
  { name: "gpu-1", model: "A100", memGi: 80, allocated: false },
  { name: "gpu-2", model: "L4",   memGi: 24, allocated: false },
  { name: "gpu-3", model: "L4",   memGi: 24, allocated: false },
];
function allocate(claim) {
  const picks = slice.filter(d => !d.allocated && claim.selector(d)).slice(0, claim.count);
  if (picks.length < claim.count) return `${claim.name}: unschedulable (needs ${claim.count}, found ${picks.length})`;
  picks.forEach(d => (d.allocated = true));
  return `${claim.name}: allocated ${picks.map(d => d.name).join(",")}`;
}
console.log(allocate({ name: "train", count: 1, selector: d => d.memGi >= 80 }));
console.log(allocate({ name: "infer", count: 2, selector: d => d.model === "L4" }));
console.log(allocate({ name: "train-2", count: 1, selector: d => d.memGi >= 80 }));
```

The second training job cannot be placed on this node. With device plugins the scheduler would have counted "one GPU
free" and placed it on a GPU with too little memory.

## Exercise: prioritized alternatives

Implement `allocateFirstAvailable(claim, devices)`: a claim has `alternatives` in preference order, each with a
`count` and a `selector`. Use the first alternative that can be fully satisfied from unallocated devices, mark those
devices allocated, and return `"<claim>: <alternative name> -> <devices>"`; otherwise `"<claim>: unschedulable"`.

```js exercise id=dra-first-available
function allocateFirstAvailable(claim, devices) {
  // TODO
  return `${claim.name}: unschedulable`;
}
const devices = [
  { name: "gpu-0", memGi: 80 }, { name: "gpu-1", memGi: 40 }, { name: "gpu-2", memGi: 40 }, { name: "gpu-3", memGi: 24 },
].map(d => ({ ...d, allocated: false }));
const claim = name => ({ name, alternatives: [
  { name: "one-80g", count: 1, selector: d => d.memGi >= 80 },
  { name: "two-40g", count: 2, selector: d => d.memGi >= 40 },
] });
["job-a", "job-b", "job-c"].forEach(n => console.log(allocateFirstAvailable(claim(n), devices)));
```

```text expect id=dra-first-available
job-a: one-80g -> gpu-0
job-b: two-40g -> gpu-1,gpu-2
job-c: unschedulable
```

```js solution id=dra-first-available
function allocateFirstAvailable(claim, devices) {
  for (const alt of claim.alternatives) {
    const picks = devices.filter(d => !d.allocated && alt.selector(d)).slice(0, alt.count);
    if (picks.length === alt.count) {
      picks.forEach(d => (d.allocated = true));
      return `${claim.name}: ${alt.name} -> ${picks.map(d => d.name).join(",")}`;
    }
  }
  return `${claim.name}: unschedulable`;
}
const devices = [
  { name: "gpu-0", memGi: 80 }, { name: "gpu-1", memGi: 40 }, { name: "gpu-2", memGi: 40 }, { name: "gpu-3", memGi: 24 },
].map(d => ({ ...d, allocated: false }));
const claim = name => ({ name, alternatives: [
  { name: "one-80g", count: 1, selector: d => d.memGi >= 80 },
  { name: "two-40g", count: 2, selector: d => d.memGi >= 40 },
] });
["job-a", "job-b", "job-c"].forEach(n => console.log(allocateFirstAvailable(claim(n), devices)));
```

`job-c` fails although a 24 GB GPU is free, because neither alternative accepts it. That is correct behaviour: the
claim describes what the workload can actually run on.

## Interview check

**Q: Why was DRA introduced when device plugins already existed?**
> Device plugins expose only a count of identical opaque devices, so the scheduler cannot choose by memory, model or topology, and sharing is ad hoc. DRA publishes devices with attributes in ResourceSlices and lets claims select them with CEL, so the scheduler allocates exactly the right device and records the allocation in the API.

**Q: What are ResourceClaim and ResourceClaimTemplate?**
> A ResourceClaim is a request for devices that the scheduler allocates and records in its status. Pods reference claims by name. A ResourceClaimTemplate in the Pod spec generates a separate claim per Pod and deletes it with the Pod, which is what Deployments and Jobs use. Referencing the same claim from several Pods shares the device.

**Q: Who does what in DRA?**
> The vendor's DRA driver publishes ResourceSlices per node and prepares devices on the node when kubelet asks. The scheduler matches claims to devices and allocates them during scheduling. kubelet calls the driver before starting containers, which then see the device through CDI.

**Q: What is the status of DRA as of late 2026?**
> The core API is GA since 1.34 and on by default. Extensions such as prioritized alternatives, admin access, partitionable devices and consumable capacity are at various alpha and beta stages, so check your version. Device plugins remain supported.

**Q: How would you run a mixed GPU fleet for training and inference?**
> Publish all GPUs through a DRA driver, define DeviceClasses per use, and let training claims select large-memory devices while inference claims accept smaller ones or a fallback list. Add quotas per namespace on claims, taints on GPU nodes so CPU-only Pods stay off, and Kueue or a similar queue for fair sharing of scarce devices.
