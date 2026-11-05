---
title: Nodes, kubelet, kube-proxy and the CRI/CNI/CSI plugins
description: What runs on every worker, how kubelet drives the container runtime, the pause container, and the three plugin interfaces that keep Kubernetes pluggable.
minutes: 13
objectives:
  - Describe kubelet, kube-proxy and the container runtime responsibilities
  - Explain CRI, CNI and CSI and name common implementations
  - Explain the Pod sandbox (pause container) and shared namespaces
  - Know why dockershim was removed in 1.24 and what that changed
---

## Explain it like I'm 10

A node is a worker computer that actually runs your containers. On each node, the kubelet takes orders from the control plane and uses plug-ins to start containers, connect them to the network and attach storage.

Think of a kitchen in a restaurant chain. The head chef on site (kubelet) gets orders from head office. The chef uses three kinds of standard equipment that any brand can supply, as long as it fits the standard plug: an oven (container runtime), the water and gas pipes (network), and the fridge (storage).

Tiny example: a Pod is assigned to node-2. The kubelet asks the container runtime (containerd) to create a sandbox, the "pause" container that holds the Pod's network. The network plug-in gives it IP 10.1.2.7. The storage plug-in mounts its disk. Then the app containers start.

Words to know:
- **Node**: one worker machine.
- **kubelet**: the node agent that runs and reports on Pods.
- **Container runtime**: software that runs containers, like containerd or CRI-O.
- **CRI**: Container Runtime Interface, the plug for runtimes.
- **CNI**: Container Network Interface, the plug for networking.
- **CSI**: Container Storage Interface, the plug for storage.
- **Pause container / Pod sandbox**: a tiny container that holds the Pod's shared network.
- **kube-proxy**: the component that implements Service networking on each node.

## What runs on a node

```text
 node
 +-------------------------------------------------------------+
 | kubelet  --CRI gRPC-->  containerd / CRI-O  --> runc        |
 |   |  probes, volume mounts (CSI), status, eviction           |
 |   |                                                          |
 | kube-proxy (iptables / IPVS / nftables rules for Services)   |
 | CNI plugin agent (Calico, Cilium, OVN-Kubernetes, Flannel)   |
 | CSI node plugin (mount EBS / Azure Disk / Ceph volumes)      |
 +-------------------------------------------------------------+
```

* **kubelet**: the node agent. It watches Pods bound to its node, asks the runtime to start them, runs **probes**,
  mounts volumes, reports Pod and Node status (heartbeats via Lease objects), and **evicts** Pods under node pressure
  (memory, disk, PIDs). It also runs **static Pods** from `/etc/kubernetes/manifests`, which is how kubeadm runs the
  control plane itself.
* **kube-proxy**: turns Services and EndpointSlices into packet-forwarding rules on every node. Modes: `iptables`
  (default), `ipvs`, and `nftables` (GA in 1.33). Cilium can replace it entirely with eBPF.
* **Container runtime**: containerd or CRI-O (OpenShift uses CRI-O). It pulls images and creates containers through
  a low-level runtime such as runc.

## The three plugin interfaces

| Interface | Kubernetes asks it to... | Examples |
|---|---|---|
| **CRI** (Container Runtime Interface) | run Pod sandboxes and containers, pull images | containerd, CRI-O |
| **CNI** (Container Network Interface) | give each Pod an IP and connectivity, and often enforce NetworkPolicy | Calico, Cilium, OVN-Kubernetes, Flannel (no policy) |
| **CSI** (Container Storage Interface) | provision, attach and mount volumes | AWS EBS CSI, Azure Disk, Ceph RBD, NFS |

**dockershim removal (1.24):** kubelet used to embed a shim that talked to Docker Engine. It was removed, so nodes
run a CRI runtime directly. Images built with Docker still run fine, because they are OCI images. What broke was
anything mounting `/var/run/docker.sock` on nodes.

## The Pod sandbox

Each Pod gets a sandbox, usually a tiny **pause** container that holds the Linux namespaces. The app containers join
them:

* **network namespace**: one IP per Pod, containers talk over `localhost`, and ports must not collide
* **IPC and UTS** (hostname) are shared; **PID** namespace sharing is opt-in (`shareProcessNamespace: true`)
* volumes are declared at Pod level and mounted into any container

The **Kubernetes network model** demands that every Pod can reach every other Pod by IP **without NAT**, and that
nodes can reach Pods. The CNI plugin implements it, with overlays (VXLAN, Geneve) or routing (BGP).

## Simulation: kubelet sync for one node

kubelet runs a level-triggered `syncPod` for each Pod assigned to it. **Simplification:** one pass, no image pull
time, no probes.

```js run
const assigned = [
  { name: "web-1", node: "n1", containers: ["web", "proxy"] },
  { name: "api-1", node: "n2", containers: ["api"] },
  { name: "web-2", node: "n1", containers: ["web"] },
];
const running = { "n1": { "web-1": ["web"], "old-0": ["x"] } };

function kubeletSync(node) {
  const mine = assigned.filter(p => p.node === node);
  const live = running[node] ?? {};
  for (const p of mine) {
    const have = live[p.name] ?? [];
    if (!live[p.name]) console.log(`${node}: create sandbox for ${p.name} (CNI ADD -> IP)`);
    for (const c of p.containers) if (!have.includes(c)) console.log(`${node}: CRI CreateContainer ${p.name}/${c}`);
  }
  for (const name of Object.keys(live))
    if (!mine.some(p => p.name === name)) console.log(`${node}: kill ${name}, CNI DEL, remove sandbox`);
}
kubeletSync("n1");
```

## Exercise: which plugin?

Map each task to `CRI`, `CNI` or `CSI` (or `kube-proxy`). Print `task -> interface`.

```js exercise id=plugin-map
const tasks = ["pull image", "assign pod IP", "attach EBS volume", "program Service rules", "start container", "enforce NetworkPolicy"];
function whichPlugin(task) {
  // TODO
  return "?";
}
tasks.forEach(t => console.log(`${t} -> ${whichPlugin(t)}`));
```

```text expect id=plugin-map
pull image -> CRI
assign pod IP -> CNI
attach EBS volume -> CSI
program Service rules -> kube-proxy
start container -> CRI
enforce NetworkPolicy -> CNI
```

```js solution id=plugin-map
const tasks = ["pull image", "assign pod IP", "attach EBS volume", "program Service rules", "start container", "enforce NetworkPolicy"];
function whichPlugin(task) {
  const map = {
    "pull image": "CRI", "start container": "CRI",
    "assign pod IP": "CNI", "enforce NetworkPolicy": "CNI",
    "attach EBS volume": "CSI", "program Service rules": "kube-proxy",
  };
  return map[task];
}
tasks.forEach(t => console.log(`${t} -> ${whichPlugin(t)}`));
```

## Interview check

**Q: Does Kubernetes still run Docker images after dockershim was removed?**
> Yes. Images are OCI images and containerd or CRI-O run them. Only things that depended on the Docker daemon on the node broke, such as docker.sock mounts and Docker-in-Docker builds.

**Q: What is the pause container?**
> The Pod's sandbox container. It holds the network, IPC and UTS namespaces so app containers can restart without losing the Pod IP.

**Q: Who enforces NetworkPolicy?**
> The CNI plugin. The API server happily stores policies even if the plugin, such as plain Flannel, ignores them.

**Q: What does kubelet do besides starting containers?**
> It runs probes, mounts volumes, reports Pod and Node status and heartbeats, enforces node-pressure eviction, rotates certificates, runs static Pods, and sends container logs through the runtime to `kubectl logs`.

**Q: What is a static Pod?**
> A Pod defined by a file on the node and run directly by kubelet. The API server only sees a read-only mirror Pod. kubeadm runs the control plane this way.
