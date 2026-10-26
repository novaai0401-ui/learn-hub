# Kubernetes track audit

Auditor: independent pass, 2026-10-26. Checklist: `audit/topics/kubernetes.md` (25 core + 2 added, 13 senior + 12 added,
20 top questions + 2 added, 10 hands-on + 14 added). Every graded passage was read in full, not judged from headings.

## Final scores

| Area | Round 1 (after checklist strengthening) | Round 2 (final) |
|---|---|---|
| Core (27) | 23 Covered, 3 Partial, 1 Missing = 85.2% | 27 Covered = **100%** |
| Senior (25) | 13 Covered, 8 Partial, 4 Missing = 52.0% | 25 Covered = **100%** |
| Top questions (22) | 20 Covered, 1 Partial, 1 Missing = 90.9% | 22 Covered = **100%** |
| Hands-on (24) | 10 Covered, 0 Partial, 14 Missing = 41.7% | 24 Covered = **100%** |

Against the author's original checklist only, round 1 was core 23/25 (17 and 22 Partial), senior 13/13, top-20 20/20,
hands-on 10/10. The author's "all Covered" was therefore close on its own list; the gaps were in what the list omitted.

Final verify line: `50 lessons, 55 exercises, 55 passed, 0 failed, 0 structural problems, 0 run-cell warnings`
(up from 37 lessons and 37 exercises). Every lesson has at least one `run` cell, 1-3 exercises and 5 interview Q&As
(checked with a script).

## New lessons

01/03 release-radar, 02/04 etcd-operations, 02/05 api-priority-and-fairness, 03/04 pod-startup-latency,
06/03 csi-provisioning-and-snapshots, 06/04 statefulset-storage-and-data-loss, 07/05 dynamic-resource-allocation,
08/04 keda-and-karpenter-in-practice, 09/04 admission-webhooks-and-policies, 09/05 multi-tenancy,
11/04 cluster-upgrades-and-version-skew, 11/05 debugging-dns-and-networking, 11/06 cost-optimisation.
Module 01 and 06 now have 3 and 4 lessons. OpenShift is cross-linked (01/01, 01/03, 02/04, 05/03, 09/02, 09/05,
10/03, 11/04) rather than duplicated.

## Per-item grades (final; round-1 grade in brackets where it differed)

Core
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | Control plane components | Covered | 02/01 "The picture", component table |
| 2 | Node, CRI/CNI/CSI | Covered | 02/02 "What runs on a node", "three plugin interfaces" |
| 3 | Declarative model, reconcile | Covered | 02/03 "Control loops" |
| 4 | Object anatomy, labels | Covered | 01/02 all sections |
| 5 | Pod lifecycle, back-off | Covered | 03/01 "Phases", "Restart policy and back-off" |
| 6 | Init containers, native sidecars | Covered | 03/02 |
| 7 | Probes | Covered | 03/03 |
| 8 | Deployments, rolling maths | Covered | 04/01 "The maths" |
| 9 | Rollback, release strategies | Covered | 04/02 |
| 10 | StatefulSets | Covered | 04/03 + 06/04 |
| 11 | DaemonSets, Jobs, CronJobs | Covered | 04/04 |
| 12 | Services, EndpointSlices | Covered | 05/01 |
| 13 | DNS, kube-proxy modes | Covered | 05/02 |
| 14 | Ingress vs Gateway API, ingress-nginx | Covered | 05/03 incl. new "Maturity as of late 2026" |
| 15 | NetworkPolicies | Covered | 05/04 |
| 16 | ConfigMaps, Secrets | Covered | 06/01 |
| 17 | Volumes, PV/PVC/StorageClass | Covered [Partial: one lesson, no CSI flow, snapshots or data-loss pitfalls] | 06/02, 06/03, 06/04 |
| 18 | Requests/limits/QoS | Covered | 07/01 |
| 19 | LimitRange, ResourceQuota | Covered | 07/02 |
| 20 | Scheduler | Covered | 07/03 |
| 21 | Affinity, taints, spread, priority | Covered | 07/04 |
| 22 | HPA, VPA, CA, KEDA | Covered [Partial: KEDA and Karpenter concept-only] | 08/01-08/04 |
| 23 | RBAC | Covered | 09/01 |
| 24 | Pod Security, securityContext | Covered | 09/02 |
| 25 | Helm, Kustomize, GitOps | Covered | 10/01-10/03 |
| 26 | (added) CSI, provisioning, expansion, snapshots | Covered [Missing] | 06/03 all sections |
| 27 | (added) kubectl debug, ephemeral containers | Covered [Partial: 11/02 command list only] | 11/05 "Three ways to get a shell" |

Senior
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | etcd quorum, control-plane failure modes | Covered | 02/01 "etcd and quorum", "Failure modes" |
| 2 | Level-triggered, resourceVersion, GC | Covered | 02/03 |
| 3 | Rolling-update maths, stalls | Covered | 04/01 "Why rollouts stall" |
| 4 | Readiness vs liveness misuse | Covered | 03/03 "The rules seniors are expected to know" |
| 5 | CFS throttling, OOM | Covered | 07/01 |
| 6 | Pending diagnosis | Covered | 07/03, 11/02 |
| 7 | HPA stabilization, multiple metrics, VPA interaction | Covered | 08/01, 08/02 |
| 8 | Least-privilege RBAC, escalation | Covered | 09/01 "Escalation paths" |
| 9 | Operators and CRDs | Covered | 09/03 |
| 10 | Zero-downtime deploys | Covered | 11/03 |
| 11 | GitOps drift, promotion | Covered | 10/03 |
| 12 | Secrets beyond K8s Secrets | Covered | 06/01 |
| 13 | Gateway API roles | Covered | 05/03 |
| 14 | (added) etcd backup/restore/compaction | Covered [Missing: one line "back it up"] | 02/04 |
| 15 | (added) API Priority and Fairness | Covered [Missing] | 02/05 |
| 16 | (added) Admission webhooks | Covered [Partial: pipeline step only] | 09/04 |
| 17 | (added) Pod-start latency breakdown | Covered [Missing] | 03/04 |
| 18 | (added) Multi-tenancy | Covered [Partial: 12/03 Design 3 paragraph, 07/02 Q] | 09/05 |
| 19 | (added) Upgrades, version skew | Covered [Partial: one Q&A in 12/03] | 11/04 |
| 20 | (added) Cost optimisation | Covered [Partial: scattered mentions] | 11/06 |
| 21 | (added) DNS/network debugging | Covered [Partial: 11/02 one-liners, 12/02 scenario] | 11/05 |
| 22 | (added) StatefulSet storage pitfalls | Covered [Partial: retention policy only] | 06/04 |
| 23 | (added) DRA | Covered [Missing] | 07/05 |
| 24 | (added) Releases 1.33-1.37, Gateway API maturity | Covered [Partial: stale facts, see corrections] | 01/03, 05/03 |
| 25 | (added) KEDA maths, Karpenter disruption | Covered [Partial] | 08/04 |

Top questions: 1-20 Covered (evidence as in the checklist references, all read). Added 21 etcd backup/restore:
Covered [Missing], 02/04. Added 22 upgrades and skew: Covered [Partial], 11/04.

Hands-on: original 1-10 Covered (02/03 rs-converge, 04/01 rolling-bounds, 07/03 scheduler-exercise, 08/01 hpa-multi,
07/01 qos-class, 05/01 svc-diagnose, 09/01 rbac-resource-names, 03/03 readiness-timeline, 01/02 manifest-validator,
05/04 netpol-egress + 07/04 tolerations + 10/01 helm-precedence + 10/02 kustomize-hash). Added 11-24 Covered
[all Missing in round 1]; exercise ids are listed in the checklist.

## Fact corrections

| Where | Was | Now | Source |
|---|---|---|---|
| 01/01 | Latest release 1.35; support-window exercise 1.35/1.34/1.33 | 1.36 (Apr 2026) and 1.37 (26 Aug 2026) shipped; supported 1.37/1.36/1.35; exercise updated | kubernetes.io release blogs and releases page |
| 03/01 | "1.32+ has alpha gates" for back-off | `KubeletCrashLoopBackOffMax` beta 1.35; `ReduceDefaultCrashLoopBackoffDecay` alpha | KEP-5593, KEP-4603 |
| 04/03 | StatefulSet `maxUnavailable` alpha, "check status" | Beta, on by default in 1.35; may not take effect with OrderedReady | checkmk advisory, OKD API reference (KEP text did not show the milestone) |
| 05/03 | Gateway API maturity stopped at v1.1 | Added v1.4 (Oct 2025) and v1.5 (Feb 2026) Standard-channel promotions | kubernetes.io Gateway API blogs |
| 05/04 | AdminNetworkPolicy/BaselineAdminNetworkPolicy v1alpha1 | Merged into ClusterNetworkPolicy v1alpha2 (Oct 2025) | network-policy-api blog |
| 08/01 | Per-HPA tolerance alpha 1.33 | Alpha 1.33, beta 1.35, GA 1.37 | KEP-4951 |
| 08/02 | HPA cannot scale to zero without alpha gate (text and Q&A) | `HPAScaleToZero` beta, on by default in 1.37; Object/External metrics only | kubernetes.io blog, Sep 2026 |
| 08/03 | In-place resize beta 1.33 | GA in 1.35 (memory-limit decreases allowed) | kubernetes.io blog, Dec 2025 |
| 11/03 | `preStop` sleep beta since 1.30 | Beta 1.30, GA 1.34 (zero-second sleep allowed in 1.34) | KEP-3960, KEP-4818 |
| 11/01 burn-rate | Expect `4.2` was a float artefact: the true long-window burn is 4.25, which `toFixed(1)` printed as 4.2 | Data changed so the true value, 5.2, is unambiguous; expect updated | hand calculation |
| 12/01 | Back-off row | Notes the cap is tunable per node since 1.35 | KEP-5593 |

Confirmed as written by the author: native sidecars GA 1.33, in-place resize beta and on by default in 1.33, Endpoints
API deprecated in 1.33 and nftables kube-proxy GA in 1.33 with iptables still the default (both in the v1.33 release
blog), Helm 4.0.0 on 12 November 2025, ingress-nginx
best-effort maintenance until March 2026.

### Primary-source confirmation (final pass)

| Fact | Primary source | Result |
|---|---|---|
| MutatingAdmissionPolicy GA in 1.36 | kubernetes.io v1.36 release blog, "Graduations to stable" (KEP-3962) | Confirmed |
| User namespaces GA in 1.36 | kubernetes.io v1.36 release blog (KEP-127) and the 2026-04-23 userns GA post | Confirmed |
| `trafficDistribution: PreferClose` GA in 1.33 | kubernetes.io v1.33 release blog, "Graduations to stable" (KEP-2433, KEP-4444) | Confirmed |
| Endpoints API deprecated in 1.33 | kubernetes.io v1.33 release blog, "Deprecations and removals" (KEP-4974) | Confirmed |
| nftables kube-proxy GA in 1.33, iptables still default | kubernetes.io v1.33 release blog (KEP-3866) | Confirmed |
| etcd quota default | etcd.io configuration docs: `--quota-backend-bytes` default `0` ("0 defaults to low space quota"); etcd source `server/storage/quota.go`: `DefaultQuotaBytes = 2 GiB`, `MaxQuotaBytes = 8 GiB` (suggested maximum) | Confirmed; 02/04 reworded to say the flag default 0 means 2 GiB |
| `--etcd-compaction-interval` default | kubernetes.io kube-apiserver reference: `Default: 5m0s`, 0 disables | Confirmed; 02/04 now states 5m0s |

No lesson statement remains that rests only on secondary sources, except StatefulSet `maxUnavailable` beta in 1.35
(checkmk advisory and the OKD API reference, which reproduces the upstream API docs).

## Expected outputs checked by hand

All 55 exercises have been checked by hand except `kustomize-hash`, whose FNV-1a value I did not compute manually.
Original exercises recomputed include: etcd-quorum, rs-converge, restart-policy, effective-request, readiness-timeline,
rolling-bounds, rollout-undo, sts-order, cron-concurrency, svc-diagnose, iptables-probability, weighted-split (traced
all 10 picks), netpol-egress, config-propagation, access-mode, qos-class, limitrange (including the decode-time
"request defaults to limit" rule), scheduler-exercise, tolerations, hpa-multi, hpa-scaleup-policy, ca-scaledown,
rbac-resource-names, psa-fix, operator-status, helm-precedence, sync-waves, burn-rate (corrected), shutdown-budget,
describe-parse, rapid-grade, scenario-classify, db-connection-budget, plugin-map, manifest-validator. Only burn-rate
encoded a wrong value. One weak spot, not changed: rs-converge's final "web-2" depends on a stable-sort tie between two
equally old Pods, which is deterministic here but unspecified in the real controller.

While writing the new lessons, hand calculation caught two of my own wrong expects before verify ran: startup-timeline
(`dominant` was "other", correct is "image pull") and cost-allocation (idle shares). Both were fixed.

## Run-cell output vs prose

Every `js run` cell in all 50 lessons (51 cells) was extracted and run with node from a scratchpad script
(`scratchpad/k8s/runcells.py`). Each printed output was compared with the claims in the surrounding text (for example
02/03 "c adopted, then c and b deleted", 07/01 "over 200 ms with a 500m limit", 08/03 "api-x goes to the next cheapest
group", 12/03 "43 Pods, 66 across 3 zones, 2 nodes per zone"). Mismatches found: none in the author's lessons. In the new
lessons, the 03/04 cell printed float noise (`0.30000000000000004s`), which was fixed by using whole seconds before
publishing. Lesson 08/04 initially had no run cell; one was added and its output matches its text.
