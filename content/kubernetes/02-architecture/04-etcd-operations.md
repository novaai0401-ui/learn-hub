---
title: etcd operations, backup, restore and compaction
description: Raft leadership and latency, MVCC revisions, compaction, defragmentation and the NOSPACE alarm, snapshot backup and a correct restore procedure, and what managed clusters change.
minutes: 16
objectives:
  - Explain etcd's MVCC revisions and why compaction and defragmentation are separate steps
  - Recover from a NOSPACE alarm in the right order
  - Take and restore an etcd snapshot without corrupting a multi-member cluster
  - Reason about RPO, encryption keys and what a restore does to running workloads
---

## Explain it like I'm 10

etcd is the database that stores everything about a Kubernetes cluster. Running it well means keeping it fast, cleaning out old versions so it does not fill up, and taking backups you know how to restore.

Think of a class diary where every change is written as a new line rather than erasing the old one. That gives history, but the diary gets thick. Compaction is crossing out old lines no one needs. Defragmentation is actually tearing out the crossed-out pages so the diary is thinner again. If the diary hits its size limit, the teacher stops accepting new entries until it is cleaned.

Tiny example: etcd's space quota (2 GiB by default) is reached, raising the NOSPACE alarm; the cluster becomes read-only. You compact old revisions, defragment each member, then disarm the alarm. Daily snapshots let you rebuild the cluster if all members are lost.

Words to know:
- **Raft**: the voting method etcd members use to agree.
- **Leader**: the etcd member handling writes.
- **MVCC / revision**: keeping each change as a numbered version.
- **Compaction**: dropping old revisions.
- **Defragmentation**: giving freed disk space back.
- **NOSPACE alarm**: raised when etcd hits its storage quota.
- **Snapshot**: a point-in-time backup of etcd.

## What etcd actually stores

Quorum and failure tolerance are in [The control plane](/learn/kubernetes/02-architecture/01-control-plane). This
lesson is about running it.

* etcd is a **Raft** cluster with one **leader**. Every write goes through the leader and is committed when a majority
  has written it to their **WAL and fsynced** it. Disk latency is therefore API latency. etcd's guidance is a p99
  `etcd_disk_wal_fsync_duration_seconds` below about 10 ms. Put etcd on dedicated SSDs and never on a noisy shared disk.
* Storage is **MVCC**: every write creates a new **revision** of the whole keyspace. The API server's
  `resourceVersion` *is* the etcd revision. Watches resume from a revision, which is why old revisions must stay
  around for a while.
* Old revisions pile up. **Compaction** discards revisions older than a point. The API server requests it periodically
  (`--etcd-compaction-interval` on kube-apiserver, default `5m0s`; 0 disables it), and etcd can also auto-compact (`--auto-compaction-mode`/`-retention`). A watch from a
  compacted revision gets `410 Gone` and the client must re-LIST.
* Compaction frees pages **inside** the database file but does not shrink it. **Defragmentation** rewrites the file and
  returns space to the filesystem. It runs **per member**, blocks that member while it runs, and is not replicated, so
  defrag members one at a time, followers first and the leader last.
* The **space quota** (`--quota-backend-bytes`; the flag's default `0` means etcd's built-in default of 2 GiB, and
  etcd's source suggests 8 GiB as the maximum before performance degrades) protects the cluster. When the file would exceed it, etcd raises a cluster-wide **NOSPACE
  alarm** and accepts only reads and deletes. Every write fails with `mvcc: database space exceeded`, which means the
  whole control plane is effectively read-only.
* Requests are capped at about 1.5 MiB (`--max-request-bytes`), which is where the 1 MiB limit on ConfigMaps and
  Secrets comes from. Busy clusters often move **Events** to a separate etcd (`--etcd-servers-overrides`), because
  they churn constantly.

## NOSPACE recovery, in order

```bash
etcdctl endpoint status -w table --cluster        # DB SIZE vs DB SIZE IN USE per member
etcdctl alarm list                                # memberID:... alarm:NOSPACE
rev=$(etcdctl endpoint status -w json | jq '.[0].Status.header.revision')
etcdctl compact "$rev"                            # 1. drop old revisions
etcdctl defrag --endpoints=<one member at a time> # 2. shrink each member's file
etcdctl alarm disarm                              # 3. only now clear the alarm
```

Disarming first does not help: the next write re-raises the alarm because the file is still too big. Then find the
cause: a controller writing in a loop, huge Secrets or ConfigMaps (Helm release Secrets for charts with large values
are a classic), or Events without TTL.

## Simulation: why compaction alone is not enough

**Simplifications:** sizes are abstract units, only the latest revision of each key survives compaction, and the file
grows exactly to the in-use size when it needs more room.

```js run
const db = { revs: [], file: 0, quota: 100, alarm: false };
const inUse = () => db.revs.reduce((s, r) => s + r.size, 0);
function put(key, size) {
  if (db.alarm) return `put ${key}: rejected (NOSPACE alarm armed)`;
  const needed = Math.max(db.file, inUse() + size);
  if (needed > db.quota) { db.alarm = true; return `put ${key}: database space exceeded -> NOSPACE alarm`; }
  db.revs.push({ key, size }); db.file = needed;
  return `put ${key}: ok, inUse=${inUse()} file=${db.file}`;
}
function compact() {
  const latest = new Map(); db.revs.forEach(r => latest.set(r.key, r));
  db.revs = [...latest.values()];
  return `compact: inUse=${inUse()} file=${db.file} (file did not shrink)`;
}
console.log(put("a", 40)); console.log(put("a", 40)); console.log(put("a", 40));
console.log(compact());
console.log(put("b", 10));
```

The third write of `a` raises the alarm. Compaction then frees 40 units inside the file, but the alarm stays armed
and the file stays 80 units, so writes keep failing.

## Exercise: finish the recovery

Extend the model with `defrag()` (file becomes the in-use size) and `disarm()`. `disarm` must refuse while the file is
still above the quota, returning `"disarm: refused, file over quota"`. Run the sequence and print each result.

```js exercise id=etcd-nospace
const db = { revs: [], file: 0, quota: 100, alarm: false };
const inUse = () => db.revs.reduce((s, r) => s + r.size, 0);
function put(key, size) {
  if (db.alarm) return `put ${key}: rejected (NOSPACE alarm armed)`;
  const needed = Math.max(db.file, inUse() + size);
  if (needed > db.quota) { db.alarm = true; return `put ${key}: database space exceeded -> NOSPACE alarm`; }
  db.revs.push({ key, size }); db.file = needed;
  return `put ${key}: ok, inUse=${inUse()} file=${db.file}`;
}
function compact() {
  const latest = new Map(); db.revs.forEach(r => latest.set(r.key, r));
  db.revs = [...latest.values()];
  return `compact: inUse=${inUse()} file=${db.file}`;
}
function defrag() { /* TODO */ return ""; }
function disarm() { /* TODO */ return ""; }
[() => put("a", 30), () => put("a", 30), () => put("b", 30), () => put("a", 30),
 compact, () => put("c", 10), disarm, defrag, disarm, () => put("c", 10)].forEach(f => console.log(f()));
```

```text expect id=etcd-nospace
put a: ok, inUse=30 file=30
put a: ok, inUse=60 file=60
put b: ok, inUse=90 file=90
put a: database space exceeded -> NOSPACE alarm
compact: inUse=60 file=90
put c: rejected (NOSPACE alarm armed)
disarm: alarm cleared
defrag: inUse=60 file=60
disarm: alarm cleared
put c: ok, inUse=70 file=70
```

```js solution id=etcd-nospace
const db = { revs: [], file: 0, quota: 100, alarm: false };
const inUse = () => db.revs.reduce((s, r) => s + r.size, 0);
function put(key, size) {
  if (db.alarm) return `put ${key}: rejected (NOSPACE alarm armed)`;
  const needed = Math.max(db.file, inUse() + size);
  if (needed > db.quota) { db.alarm = true; return `put ${key}: database space exceeded -> NOSPACE alarm`; }
  db.revs.push({ key, size }); db.file = needed;
  return `put ${key}: ok, inUse=${inUse()} file=${db.file}`;
}
function compact() {
  const latest = new Map(); db.revs.forEach(r => latest.set(r.key, r));
  db.revs = [...latest.values()];
  return `compact: inUse=${inUse()} file=${db.file}`;
}
function defrag() { db.file = inUse(); return `defrag: inUse=${inUse()} file=${db.file}`; }
function disarm() {
  if (db.file > db.quota) return "disarm: refused, file over quota";
  db.alarm = false; return "disarm: alarm cleared";
}
[() => put("a", 30), () => put("a", 30), () => put("b", 30), () => put("a", 30),
 compact, () => put("c", 10), disarm, defrag, disarm, () => put("c", 10)].forEach(f => console.log(f()));
```

The first `disarm` succeeds here because the file (90) is under the quota (100). Real etcd lets you disarm regardless,
and a write that pushes past the quota simply re-arms it, which is why the runbook order is compact, defrag, disarm.

## Backup and restore

```bash
# backup: from any healthy member; the snapshot is a consistent point in time
ETCDCTL_API=3 etcdctl --endpoints=https://10.0.0.11:2379 \
  --cacert=/etc/kubernetes/pki/etcd/ca.crt --cert=... --key=... \
  snapshot save /backup/etcd-$(date +%F-%H%M).db
etcdutl snapshot status /backup/etcd-2026-10-26-0600.db -w table   # hash, revision, keys, size

# restore (etcd 3.5+: restore lives in etcdutl; etcdctl snapshot restore is deprecated)
etcdutl snapshot restore /backup/etcd-2026-10-26-0600.db \
  --name m1 --data-dir /var/lib/etcd-restored \
  --initial-cluster m1=https://10.0.0.11:2380,m2=https://10.0.0.12:2380,m3=https://10.0.0.13:2380 \
  --initial-advertise-peer-urls https://10.0.0.11:2380
```

A correct restore:

1. **Stop every kube-apiserver** first, so nothing writes to the cluster you are about to replace.
2. Restore the **same snapshot** on **every** member, each with its own `--name` and peer URL but the same
   `--initial-cluster`. That creates a **new cluster ID**: never mix restored and old members.
3. Point etcd at the new data dir, start all members, check `endpoint health`, then start the API servers.
4. Restart controllers, schedulers and kubelets if they misbehave. Their caches hold resourceVersions from the future
   of the restored data.

What you lose and what to watch for:

* **Everything written after the snapshot**: Deployments, Secrets, RBAC changes. The cluster reconciles back to the
  old desired state, so Pods created later are deleted and older ones come back. That is the **RPO**.
* **Encryption at rest:** restoring Secrets needs the **same EncryptionConfiguration and KMS key**. Back the keys up
  separately. A snapshot without its key is unreadable Secrets.
* Cloud resources created after the snapshot (load balancers, disks for new PVCs) become orphans, and a disk deleted
  after the snapshot leaves a PV pointing at nothing.
* Snapshots hold every Secret: encrypt and access-control the backups like production.

**Managed clusters (EKS, GKE, AKS, ROSA):** you cannot reach etcd. The provider backs it up for their own recovery,
but you cannot restore your cluster to a point in time. Use **GitOps** as the source of truth for objects and
**Velero** (object export plus CSI snapshots for PVs) for what is not in Git. Self-managed OpenShift has its own
documented etcd backup script and restore procedure, covered in the OpenShift track lesson [etcd DR, hosted control planes and autoscaling](/learn/openshift/06-operators-and-upgrades/04-etcd-dr-hcp-and-autoscaling).

## Exercise: what does a restore lose?

Snapshots run every 6 hours starting at hour 0. Given an incident hour and the creation hours of objects, return the
snapshot used (the latest at or before the incident), the data-loss window in hours, and the objects lost.

```js exercise id=etcd-rpo
function restorePlan(incidentHour, objects, everyHours = 6) {
  // TODO: { snapshot, lostHours, lost: [names created after the snapshot and before the incident] }
  return {};
}
const objects = [
  { name: "deploy/web-v7", createdAt: 3 },
  { name: "secret/db-rotated", createdAt: 13 },
  { name: "deploy/api-v12", createdAt: 16.5 },
  { name: "rolebinding/oncall", createdAt: 11.9 },
];
console.log(JSON.stringify(restorePlan(17, objects)));
console.log(JSON.stringify(restorePlan(12, objects)));
```

```text expect id=etcd-rpo
{"snapshot":12,"lostHours":5,"lost":["secret/db-rotated","deploy/api-v12"]}
{"snapshot":12,"lostHours":0,"lost":[]}
```

```js solution id=etcd-rpo
function restorePlan(incidentHour, objects, everyHours = 6) {
  const snapshot = Math.floor(incidentHour / everyHours) * everyHours;
  const lost = objects.filter(o => o.createdAt > snapshot && o.createdAt <= incidentHour).map(o => o.name);
  return { snapshot, lostHours: incidentHour - snapshot, lost };
}
const objects = [
  { name: "deploy/web-v7", createdAt: 3 },
  { name: "secret/db-rotated", createdAt: 13 },
  { name: "deploy/api-v12", createdAt: 16.5 },
  { name: "rolebinding/oncall", createdAt: 11.9 },
];
console.log(JSON.stringify(restorePlan(17, objects)));
console.log(JSON.stringify(restorePlan(12, objects)));
```

The rotated database Secret is the dangerous one: after the restore the cluster has the old password again while the
database has the new one.

## Interview check

**Q: How do you back up a Kubernetes cluster?**
> For self-managed control planes, scheduled `etcdctl snapshot save` from a healthy member, copied off the cluster, encrypted, with the encryption-at-rest keys backed up separately, and restores rehearsed. On top of that, Git as the source of truth for manifests and Velero for objects and PV snapshots. On managed clusters, etcd is not yours to back up, so GitOps plus Velero is the whole answer.

**Q: Walk me through an etcd restore on a 3-member cluster.**
> Stop all API servers. Restore the same snapshot on all three members with `etcdutl snapshot restore`, each with its own name and peer URL and the same initial-cluster, into new data dirs. This forms a new cluster ID. Start etcd, check health, start the API servers, then restart controllers or kubelets that hold stale caches. Expect everything since the snapshot to be lost.

**Q: The API server returns "etcdserver: mvcc: database space exceeded". What do you do?**
> That is the NOSPACE alarm: etcd is read-only. Compact to the current revision, defragment each member one at a time, then disarm the alarm. Then find the cause, such as a controller hot-looping writes, oversized Secrets or Helm release history, or Events, and fix it. Raise the quota only after that.

**Q: Compaction vs defragmentation?**
> Compaction deletes old MVCC revisions logically and is cluster-wide. Defragmentation rewrites a member's file so the freed space goes back to the filesystem, and must run on each member, because it is local and blocks that member while running.

**Q: Why is etcd sensitive to disk latency, and how do you see it?**
> Every commit waits for a majority to fsync the WAL, so slow fsync means slow writes, missed heartbeats and leader elections. Watch `etcd_disk_wal_fsync_duration_seconds`, `etcd_disk_backend_commit_duration_seconds` and `etcd_server_leader_changes_seen_total`. Use dedicated SSDs and keep members in low-latency zones.
