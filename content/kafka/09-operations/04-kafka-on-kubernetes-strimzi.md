---
title: Kafka on Kubernetes and OpenShift with Strimzi
description: The Strimzi operator and Red Hat Streams for Apache Kafka, the Kafka and KafkaNodePool resources, topic and user operators, listeners, rolling updates and storage.
minutes: 18
objectives:
  - Describe the Strimzi operators and custom resources
  - Write a KRaft Kafka cluster with node pools, listeners and storage
  - Explain safe rolling restarts and client access from outside the cluster
---

## Explain it like I'm 10

Strimzi is a Kubernetes operator: a robot inside Kubernetes that knows how to run Kafka. You describe the cluster you want in a short file, and Strimzi creates and maintains the brokers, topics and users for you.

Think of a fish tank with an automatic caretaker. You write on a card "3 goldfish, water at 24 degrees, feed twice a day". The caretaker keeps checking and fixes things to match the card. If you change the card to 5 goldfish, it adds two.

Tiny example: you apply a "Kafka" resource and a "KafkaNodePool" saying 3 broker nodes with 100 GB disks each. Strimzi creates them. Later you change the Kafka version; Strimzi restarts brokers one at a time and waits until partitions are back in sync before moving on, so nothing goes offline.

Words to know:
- **Operator**: software that automates running an app on Kubernetes.
- **Custom resource**: a Kubernetes object type added by an operator, like Kafka.
- **KafkaNodePool**: a resource describing a group of Kafka nodes and their storage.
- **Topic / User operator**: Strimzi parts managing KafkaTopic and KafkaUser resources.
- **Listener**: how clients connect, inside or outside the cluster.
- **Rolling update**: restarting pods one by one.
- **Red Hat Streams for Apache Kafka**: Red Hat's supported version of Strimzi.

## The operator model

Running Kafka on Kubernetes by hand (StatefulSets, certificates, rolling restarts that respect ISR, config changes) is hard. **Strimzi** (CNCF) is an operator that does it. Red Hat ships it as **Streams for Apache Kafka** (formerly AMQ Streams) on OpenShift; Streams for Apache Kafka 3.0 is based on Kafka 4.0 and is KRaft-only.

Versions to know: **Strimzi 0.46 (2025) removed ZooKeeper support**; clusters must be migrated to KRaft on 0.45 or earlier before upgrading. Strimzi manages broker pods with its own `StrimziPodSet` resource rather than StatefulSets, so it can roll and remove individual brokers.

| Resource | Purpose |
|---|---|
| `Kafka` | The cluster: version, listeners, config, authorization, entity operator, Cruise Control |
| `KafkaNodePool` | A group of nodes with roles (`controller`, `broker`), replicas, storage, resources |
| `KafkaTopic` | Declarative topic (Topic Operator reconciles it) |
| `KafkaUser` | User with SCRAM or TLS credentials and ACLs/quotas (User Operator writes a Secret) |
| `KafkaConnect`, `KafkaConnector` | Connect cluster (can build an image with plugins) and connectors as CRs |
| `KafkaMirrorMaker2` | Cross-cluster replication |
| `KafkaRebalance` | Cruise Control rebalance proposals and approvals |
| `KafkaBridge` | HTTP to Kafka bridge |

## A KRaft cluster

```yaml
apiVersion: kafka.strimzi.io/v1
kind: KafkaNodePool
metadata:
  name: controllers
  labels: { strimzi.io/cluster: prod }
spec:
  replicas: 3
  roles: [controller]
  storage: { type: persistent-claim, size: 20Gi, class: gp3 }
---
apiVersion: kafka.strimzi.io/v1
kind: KafkaNodePool
metadata:
  name: brokers
  labels: { strimzi.io/cluster: prod }
spec:
  replicas: 3
  roles: [broker]
  storage:
    type: jbod
    volumes:
      - { id: 0, type: persistent-claim, size: 500Gi, class: gp3, deleteClaim: false }
  resources: { requests: { cpu: "2", memory: 8Gi }, limits: { memory: 8Gi } }
---
apiVersion: kafka.strimzi.io/v1
kind: Kafka
metadata:
  name: prod
  # Strimzi < 0.48 also needed the annotations strimzi.io/node-pools: enabled and
  # strimzi.io/kraft: enabled. From 0.48 KRaft and node pools are the default.
spec:
  kafka:
    version: 4.0.0
    listeners:
      - { name: tls, port: 9093, type: internal, tls: true, authentication: { type: tls } }
      - { name: external, port: 9094, type: route, tls: true, authentication: { type: scram-sha-512 } }  # OpenShift Route
    authorization: { type: simple }
    rack: { topologyKey: topology.kubernetes.io/zone }
    config:
      default.replication.factor: 3
      min.insync.replicas: 2
      offsets.topic.replication.factor: 3
      transaction.state.log.replication.factor: 3
      transaction.state.log.min.isr: 2
  entityOperator: { topicOperator: {}, userOperator: {} }
  cruiseControl: {}
---
apiVersion: kafka.strimzi.io/v1
kind: KafkaTopic
metadata: { name: orders, labels: { strimzi.io/cluster: prod } }
spec:
  partitions: 12
  replicas: 3
  config: { retention.ms: 604800000, min.insync.replicas: 2 }
---
apiVersion: kafka.strimzi.io/v1
kind: KafkaUser
metadata: { name: billing, labels: { strimzi.io/cluster: prod } }
spec:
  authentication: { type: scram-sha-512 }
  authorization:
    type: simple
    acls:
      - { resource: { type: topic, name: orders }, operations: [Read, Describe] }
      - { resource: { type: group, name: billing, patternType: prefix }, operations: [Read] }
```

### CRD API versions: `v1beta2` versus `v1`

| Strimzi | What happened |
|---|---|
| 0.46 (2025) | ZooKeeper and ZooKeeper-to-KRaft migration support removed; adds Kafka 4.0 |
| 0.48 | KRaft and node pools enabled by default; adds Kafka 4.1 |
| 0.49 | **`v1` API introduced** for all CRDs; User and Topic Operators move to it; `v1beta2` (and `v1alpha1`/`v1beta1`) deprecated; a v1 API Conversion Tool converts YAML files and live resources |
| 1.0.0 | Cluster Operator uses `v1`, `v1` becomes the stored version, **`v1beta2` removed** |
| 1.1.0 | Adds Kafka 4.2.1 and 4.3.0, drops 4.1.x |

The upgrade order matters. On 0.49 or 0.50, convert every custom resource (and the GitOps YAML in your repo) to `v1` with the conversion tool, and finish the CRD conversion step. Only then move to 1.0. A resource still stored as `v1beta2` stops being reconciled after the upgrade. The `v1` schema also drops fields that were deprecated in `v1beta2`, such as the ZooKeeper section and `spec.kafka.replicas`/`storage` (node pools own those now). So conversion is more than changing the version string.

```bash
oc get kafka prod -o jsonpath='{.status.listeners[?(@.name=="external")].bootstrapServers}'
oc get secret billing -o jsonpath='{.data.password}' | base64 -d
oc get secret prod-cluster-ca-cert -o jsonpath='{.data.ca\.crt}' | base64 -d > ca.crt
```

## External access

Kafka clients must reach **each broker** directly (they connect to partition leaders), so a single load balancer in front of all brokers does not work on its own. Strimzi's external listener types create a bootstrap address **plus one address per broker**: `route` (OpenShift Routes, TLS passthrough with SNI), `loadbalancer`, `nodeport`, `ingress` (NGINX with TLS passthrough). It sets `advertised.listeners` accordingly.

## Rolling updates that respect ISR

Strimzi's `KafkaRoller` restarts one broker at a time and **will not roll a broker if doing so would leave any partition below `min.insync.replicas`**, and it waits for the restarted broker to rejoin the ISR before moving on. It also rolls the controller (or the broker that leads the most) last.

```js run
// Can we restart broker b right now without making acks=all producers fail?
const partitions = [
  { name: "orders-0", isr: [1, 2, 3], minIsr: 2 },
  { name: "orders-1", isr: [2, 3],    minIsr: 2 },   // broker 1 out of ISR already
  { name: "audit-0",  isr: [1, 3],    minIsr: 2 },
];
function canRoll(b) {
  const blocking = partitions.filter(p => p.isr.includes(b) && p.isr.length - 1 < p.minIsr).map(p => p.name);
  return blocking.length ? `broker ${b}: WAIT (would under-min-ISR ${blocking.join(", ")})` : `broker ${b}: safe to roll`;
}
[1, 2, 3].forEach(b => console.log(canRoll(b)));
```

## Exercise: pod disruption budget

Kubernetes node drains respect PodDisruptionBudgets; Strimzi creates a PDB with `maxUnavailable: 1` by default. Write `maxSafeUnavailable(partitions)`: the largest `k` such that **any** `k` brokers can be down while every partition keeps ISR ≥ minIsr. That is `min over partitions of (isr.length - minIsr)`, but never below 0.

```js exercise id=pdb-max
function maxSafeUnavailable(partitions) {
  // TODO
  return 1;
}
console.log(maxSafeUnavailable([{ isr: [1, 2, 3], minIsr: 2 }, { isr: [1, 2, 3], minIsr: 2 }]));
console.log(maxSafeUnavailable([{ isr: [1, 2, 3, 4, 5], minIsr: 2 }, { isr: [1, 2, 3, 4, 5], minIsr: 3 }]));
console.log(maxSafeUnavailable([{ isr: [1, 3], minIsr: 2 }, { isr: [1, 2, 3], minIsr: 2 }]));
```

```text expect id=pdb-max
1
2
0
```

```js solution id=pdb-max
function maxSafeUnavailable(partitions) {
  return Math.max(0, Math.min(...partitions.map(p => p.isr.length - p.minIsr)));
}
console.log(maxSafeUnavailable([{ isr: [1, 2, 3], minIsr: 2 }, { isr: [1, 2, 3], minIsr: 2 }]));
console.log(maxSafeUnavailable([{ isr: [1, 2, 3, 4, 5], minIsr: 2 }, { isr: [1, 2, 3, 4, 5], minIsr: 3 }]));
console.log(maxSafeUnavailable([{ isr: [1, 3], minIsr: 2 }, { isr: [1, 2, 3], minIsr: 2 }]));
```

The last case returns 0: a partition is already at the minimum, so even one more broker down breaks `acks=all` writes. That is why a PDB alone is not enough and Strimzi's roller checks ISR itself.

## Interview check

**Q: Why use an operator rather than a Helm chart of StatefulSets?**
> Kafka needs ordered, ISR-aware rolling restarts, certificate management and renewal, config reconciliation, topic/user management and rebalancing. An operator encodes that operational knowledge and reconciles continuously.

**Q: How do clients outside OpenShift reach a Strimzi cluster?**
> Through an external listener (`route`, `loadbalancer`, `nodeport`, `ingress`) which creates a bootstrap address plus one per broker and sets advertised listeners, usually with TLS and SCRAM or mTLS via `KafkaUser`.

**Q: What are KafkaNodePools for?**
> Groups of nodes with their own roles, replica counts, storage and resources: separate controller and broker pools in KRaft, different hardware tiers, or migrating storage by adding a new pool and moving partitions.

**Q: What changed for Strimzi users with Kafka 4.0, and what is the v1 API change?**
> Strimzi 0.46 dropped ZooKeeper-based clusters, so you migrate to KRaft on 0.45 or earlier first. Red Hat's Streams for Apache Kafka 3.0 is likewise KRaft-only on Kafka 4.0. Separately, Strimzi 0.49 introduced the `v1` CRD API and deprecated `v1beta2`, and 1.0.0 removed `v1beta2`. Convert resources with the conversion tool on 0.49/0.50 before you upgrade to 1.0.

**Q: How do you rebalance partitions after adding brokers in Strimzi?**
> Enable Cruise Control in the `Kafka` CR, create a `KafkaRebalance` (mode `add-brokers` or full), review the proposal in its status, and approve it with the `strimzi.io/rebalance=approve` annotation.
