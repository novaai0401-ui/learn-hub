---
title: StatefulSet storage and data-loss pitfalls
description: How volumeClaimTemplates create and bind PVCs, why they are immutable and how to resize them, PVC retention and reclaim policies, and the everyday operations that silently delete data or attach an empty disk.
minutes: 15
objectives:
  - Explain how volumeClaimTemplates name, create and re-bind PVCs
  - Resize StatefulSet volumes with the orphan-delete procedure
  - Predict what each delete, scale or rename does to the data
  - Set retention and reclaim policies that cannot destroy production data by accident
---

## Explain it like I'm 10

StatefulSets create one disk per Pod from a template. This lesson explains how those disks get their names, why the template cannot simply be edited, how to resize anyway, and the everyday actions that can quietly delete data or give a Pod an empty disk.

Think of name-labelled lockers: "data-db-0", "data-db-1". A new pupil called db-1 gets the locker labelled db-1, whatever is inside. If you rename the class, new pupils look for lockers with the new name, find none, and get brand-new empty ones; the old lockers and their contents sit untouched elsewhere.

Tiny example: you change the StatefulSet's volumeClaimTemplate size from 10 Gi to 20 Gi; the API refuses, because it is immutable. Instead you resize each PVC directly, then recreate the StatefulSet with "--cascade=orphan" so Pods keep running. Danger: if reclaim policy is Delete and the retention policy deletes PVCs on scale-down, scaling from 3 to 2 deletes db-2's data.

Words to know:
- **volumeClaimTemplates**: the template generating PVCs.
- **PVC naming**: template name plus Pod name, such as data-db-0.
- **Immutable field**: a field that cannot be changed after creation.
- **Orphan delete**: deleting the controller but leaving its Pods.
- **persistentVolumeClaimRetentionPolicy**: keep or delete PVCs on delete or scale-down.
- **Reclaim policy**: whether the disk is deleted when the PVC goes.
- **Adoption**: a new Pod reusing an existing PVC with the matching name.

## How volumeClaimTemplates work

For a StatefulSet `pg` with template `data`, the controller creates PVC **`data-pg-<ordinal>`** before creating Pod
`pg-<ordinal>`, and the Pod references that PVC by name. The binding is **by name only**:

* If a PVC with that name already exists (left over, or restored from a snapshot by you), it is used as-is.
* If the StatefulSet is renamed, or the template renamed, the names change and **new empty PVCs** are created. The old
  data is still there, just not attached to anything.
* `volumeClaimTemplates` is **immutable** after creation (apart from a few fields in recent versions). You cannot
  change the size, StorageClass or access mode through the StatefulSet.

## Resizing StatefulSet volumes

```bash
# 1. the StorageClass must allow expansion
kubectl get sc fast-ssd -o jsonpath='{.allowVolumeExpansion}'
# 2. grow each existing PVC
for i in 0 1 2; do kubectl patch pvc data-pg-$i -p '{"spec":{"resources":{"requests":{"storage":"50Gi"}}}}'; done
# 3. delete the StatefulSet object but keep its Pods running
kubectl delete sts pg --cascade=orphan
# 4. re-apply the StatefulSet with the new size in volumeClaimTemplates (for future ordinals)
kubectl apply -f pg-statefulset.yaml
```

The Pods keep running throughout, and the re-created StatefulSet adopts them by label. Skipping step 3 fails because
the template is immutable. Skipping step 4's size change means new replicas get the old size. Under GitOps, pause
auto-sync for the app while doing this, or the controller recreates the StatefulSet halfway through.

## The two policies that decide whether data survives

| Setting | Where | Values | Effect |
|---|---|---|---|
| `persistentVolumeClaimRetentionPolicy.whenScaled` | StatefulSet (GA 1.32) | `Retain` (default) / `Delete` | On scale-down, keep or delete the PVCs of removed ordinals |
| `persistentVolumeClaimRetentionPolicy.whenDeleted` | StatefulSet | `Retain` (default) / `Delete` | On StatefulSet deletion, keep or delete all its PVCs |
| `reclaimPolicy` | StorageClass, copied into each PV | `Delete` (default for dynamic) / `Retain` | When a PVC is deleted: delete the cloud disk, or keep the PV as `Released` |

They chain: a deleted PVC is only the first step. Whether the **disk** dies depends on the PV's reclaim policy. With
the defaults (`Retain` on the StatefulSet, `Delete` on dynamic PVs), PVCs survive StatefulSet operations, but anyone
who deletes a PVC, or the whole **namespace**, deletes the disks.

```bash
# make an existing PV survive its PVC being deleted
kubectl patch pv pvc-91c2... -p '{"spec":{"persistentVolumeReclaimPolicy":"Retain"}}'
# reuse a Released PV: clear its claimRef so a new PVC can bind
kubectl patch pv pvc-91c2... --type=json -p '[{"op":"remove","path":"/spec/claimRef"}]'
```

## Everyday ways to lose data

1. **Deleting the namespace** deletes every PVC in it, and with `reclaimPolicy: Delete` every disk. Protect production
   namespaces with an admission policy that forbids deleting them, and use `Retain` StorageClasses for databases.
2. **`whenScaled: Delete`** with an accidental scale to 0 or 1, for example from a GitOps manifest typo or an
   autoscaler.
3. **Renaming** the StatefulSet or its template: new empty volumes, and a database that initialises itself fresh and
   may then replicate the empty state to its peers.
4. **Force-deleting** a Pod on an unreachable node (`--grace-period=0 --force`): the controller starts `pg-0`
   elsewhere while the old one may still run. RWO block disks usually refuse a second attach, but shared filesystems
   (NFS, CephFS, RWX) give you **two writers**, which corrupts data.
5. **`emptyDir` for data**: gone with the Pod. Fine for caches only.
6. **Zonal disks**: `pg-1`'s disk lives in one zone. If that zone is lost the Pod stays Pending (volume node affinity
   conflict) until the zone returns or you restore from a snapshot elsewhere. Replication across zones has to come from
   the database, not from Kubernetes.
7. **Helm uninstall** does not delete PVCs created from volumeClaimTemplates (they are not part of the release), which
   is safe, but a reinstall with a different release name creates new names (point 3).

Backups for all of this: database-native backups (pgBackRest, WAL archiving to object storage) plus snapshots, and
restore drills. Operators such as CloudNativePG automate them.

## Simulation: names and adoption

```js run
function pvcNames(sts) {
  return sts.templates.flatMap(t => [...Array(sts.replicas).keys()].map(i => `${t}-${sts.name}-${i}`));
}
const existing = new Set(["data-pg-0", "data-pg-1", "data-pg-2"]);
for (const sts of [{ name: "pg", replicas: 3, templates: ["data"] }, { name: "postgres", replicas: 3, templates: ["data"] }]) {
  const names = pvcNames(sts);
  const reused = names.filter(n => existing.has(n)).length;
  console.log(`${sts.name}: ${names.join(", ")} -> reused ${reused}, new empty ${names.length - reused}`);
}
```

## Exercise: what happens to the data?

Implement `outcome(op, cfg)` for a StatefulSet with 3 replicas. `cfg` holds `whenScaled`, `whenDeleted` and the PV
`reclaim` policy. Return what happens to the data of the affected ordinals:

* `scaleTo:N`: ordinals `>= N` are affected. With `whenScaled: Retain` the result is `"pvcs kept"`; with `Delete`, the
  PVCs go and the result follows the reclaim policy: `"disks deleted"` or `"pv Released, disks kept"`.
* `deleteSts`: same, using `whenDeleted`.
* `deleteNamespace`: PVCs are always deleted, then the reclaim policy decides.
* `rename`: `"new empty pvcs, old data orphaned"`.
* `resizeTemplate`: `"rejected: volumeClaimTemplates is immutable"`.

Print `op -> result`.

```js exercise id=sts-data-loss
function outcome(op, cfg) {
  // TODO
  return "?";
}
const cfgs = [
  { whenScaled: "Retain", whenDeleted: "Retain", reclaim: "Delete" },
  { whenScaled: "Delete", whenDeleted: "Retain", reclaim: "Delete" },
  { whenScaled: "Delete", whenDeleted: "Delete", reclaim: "Retain" },
];
const ops = ["scaleTo:1", "deleteSts", "deleteNamespace", "rename", "resizeTemplate"];
cfgs.forEach((cfg, i) => ops.forEach(op => console.log(`cfg${i} ${op} -> ${outcome(op, cfg)}`)));
```

```text expect id=sts-data-loss
cfg0 scaleTo:1 -> pvcs kept
cfg0 deleteSts -> pvcs kept
cfg0 deleteNamespace -> disks deleted
cfg0 rename -> new empty pvcs, old data orphaned
cfg0 resizeTemplate -> rejected: volumeClaimTemplates is immutable
cfg1 scaleTo:1 -> disks deleted
cfg1 deleteSts -> pvcs kept
cfg1 deleteNamespace -> disks deleted
cfg1 rename -> new empty pvcs, old data orphaned
cfg1 resizeTemplate -> rejected: volumeClaimTemplates is immutable
cfg2 scaleTo:1 -> pv Released, disks kept
cfg2 deleteSts -> pv Released, disks kept
cfg2 deleteNamespace -> pv Released, disks kept
cfg2 rename -> new empty pvcs, old data orphaned
cfg2 resizeTemplate -> rejected: volumeClaimTemplates is immutable
```

```js solution id=sts-data-loss
function outcome(op, cfg) {
  const afterPvcDelete = cfg.reclaim === "Delete" ? "disks deleted" : "pv Released, disks kept";
  if (op.startsWith("scaleTo:")) return cfg.whenScaled === "Retain" ? "pvcs kept" : afterPvcDelete;
  if (op === "deleteSts") return cfg.whenDeleted === "Retain" ? "pvcs kept" : afterPvcDelete;
  if (op === "deleteNamespace") return afterPvcDelete;
  if (op === "rename") return "new empty pvcs, old data orphaned";
  if (op === "resizeTemplate") return "rejected: volumeClaimTemplates is immutable";
  return "unknown";
}
const cfgs = [
  { whenScaled: "Retain", whenDeleted: "Retain", reclaim: "Delete" },
  { whenScaled: "Delete", whenDeleted: "Retain", reclaim: "Delete" },
  { whenScaled: "Delete", whenDeleted: "Delete", reclaim: "Retain" },
];
const ops = ["scaleTo:1", "deleteSts", "deleteNamespace", "rename", "resizeTemplate"];
cfgs.forEach((cfg, i) => ops.forEach(op => console.log(`cfg${i} ${op} -> ${outcome(op, cfg)}`)));
```

`cfg0` is the default, and its one dangerous operation is deleting the namespace. `cfg2` is the safe production
setting: the controller may delete PVCs, but disks survive as `Released` PVs that an admin can re-bind.

## Interview check

**Q: How do you increase the disk size of a StatefulSet?**
> `volumeClaimTemplates` is immutable, so patch each existing PVC (the StorageClass must allow expansion), then delete the StatefulSet with `--cascade=orphan` so its Pods keep running, and re-apply it with the new size in the template so future ordinals match. Pause GitOps auto-sync during the change.

**Q: What happens to a StatefulSet's PVCs when you scale it down or delete it?**
> By default nothing: `persistentVolumeClaimRetentionPolicy` is `Retain` for both, so PVCs stay and are re-attached on scale-up. With `Delete`, the PVCs are removed, and then the PV reclaim policy decides whether the cloud disk is deleted or kept as Released.

**Q: Name three ways a well-meaning engineer deletes a database's data on Kubernetes.**
> Deleting the namespace with dynamic `Delete` PVs. Renaming the StatefulSet, so the database starts on new empty disks and may replicate that state. Force-deleting a Pod on a partitioned node with shared storage, so two primaries write. A fourth is `whenScaled: Delete` plus an accidental scale-down.

**Q: Why is `reclaimPolicy: Retain` recommended for database StorageClasses?**
> Because a PVC deletion, which can happen through a namespace delete, an operator bug or a Helm mistake, then leaves the disk as a Released PV instead of destroying it. The cost is manual cleanup of retained disks, which you track as a cost item.

**Q: A StatefulSet Pod's zone went down. Will Kubernetes move it?**
> No. Its PV has node affinity to that zone, so the replacement Pod stays Pending with a volume node affinity conflict until the zone returns. Survive zone loss with database-level replication across zones (one replica per zone), and restore from snapshots or backups elsewhere if needed.
