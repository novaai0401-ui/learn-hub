# Kubernetes: topic checklist (acceptance test)

Sources consulted (2025-2026):
- Kubernetes docs, Sidecar Containers: https://kubernetes.io/docs/concepts/workloads/pods/sidecar-containers/
- Kubernetes docs, Horizontal Pod Autoscaling: https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/
- Kubernetes blog, Ingress NGINX retirement (Nov 2025): https://kubernetes.io/blog/2025/11/11/ingress-nginx-retirement/
- Google Open Source blog, transitioning away from Ingress NGINX (Feb 2026): https://opensource.googleblog.com/2026/02/the-end-of-an-era-transitioning-away-from-ingress-nginx.html
- GKE docs, Troubleshoot CrashLoopBackOff: https://docs.cloud.google.com/kubernetes-engine/docs/troubleshooting/crashloopbackoff-events
- DataCamp, Kubernetes interview questions: https://www.datacamp.com/blog/kubernetes-interview-questions
- Educative, Kubernetes interview questions: https://www.educative.io/blog/kubernetes-interview-questions
- Interview Kickstart, Kubernetes interview questions: https://interviewkickstart.com/interview-questions/skills/kubernetes-interview-questions
- techinterview.org, What Kubernetes interviewers ask once you are past pods: https://www.techinterview.org/post/3233477276/what-kubernetes-interviewers-actually-ask/
- weekday.works, 45 Kubernetes interview questions (2026): https://www.weekday.works/post/kubernetes-interview-questions

## Core topics
1. Control plane: kube-apiserver, etcd, kube-scheduler, kube-controller-manager, cloud-controller-manager (02/01)
2. Node: kubelet, kube-proxy, container runtime via CRI; CNI and CSI plugins (02/02)
3. Declarative model, desired vs observed state, reconcile loops, watches (02/03)
4. Object anatomy: apiVersion, kind, metadata, spec, status; labels, selectors, annotations, namespaces (01/02)
5. Pod lifecycle: phases, container states, restartPolicy, CrashLoopBackOff back-off (03/01)
6. Multi-container Pods, init containers, native sidecars (beta/on by default 1.29, GA 1.33) (03/02)
7. Liveness, readiness, startup probes and their parameters (03/03)
8. ReplicaSets and Deployments, rolling update with maxSurge/maxUnavailable (04/01)
9. Rollout history, rollback, Recreate vs RollingUpdate, blue/green and canary (04/02)
10. StatefulSets: stable identity, ordered rollout, volumeClaimTemplates, headless Service (04/03)
11. DaemonSets, Jobs (completions, parallelism, backoffLimit), CronJobs (concurrencyPolicy) (04/04)
12. Services: ClusterIP, NodePort, LoadBalancer, ExternalName, headless; Endpoints and EndpointSlices (05/01)
13. Cluster DNS (CoreDNS), FQDN forms, ndots, kube-proxy iptables/IPVS/nftables (05/02)
14. Ingress vs Gateway API; ingress-nginx retirement (05/03)
15. NetworkPolicies: default deny, ingress/egress, the CNI must enforce (05/04)
16. ConfigMaps and Secrets, base64 not encryption, encryption at rest, env vs volume mounts and update behaviour (06/01)
17. Volumes, PV, PVC, StorageClass, dynamic provisioning, access modes, reclaim policy (06/02)
18. Requests vs limits, QoS classes, OOMKilled, CPU throttling (07/01)
19. LimitRange and ResourceQuota (07/02)
20. Scheduler filter and score (07/03)
21. nodeSelector, affinity/anti-affinity, taints/tolerations, topology spread, priority and preemption (07/04)
22. HPA formula and behaviour, VPA, Cluster Autoscaler, KEDA (08/01, 08/02)
23. RBAC and ServiceAccounts (09/01)
24. Pod Security Standards / Admission, securityContext (09/02)
25. Helm, Kustomize, GitOps (10/*)

## Senior topics
1. Why etcd quorum (2n+1) matters and what breaks when the API server or etcd is down (02/01)
2. Level-triggered reconciliation, optimistic concurrency with resourceVersion, ownerReferences and garbage collection (02/03)
3. Rolling-update maths and why a rollout stalls (readiness, quota, PDB) (04/01, 11/02)
4. Readiness vs liveness misuse causing cascading restarts (03/03)
5. CPU limits and CFS throttling; memory limits and OOM; when to drop CPU limits (07/01)
6. Pod Pending diagnosis via scheduler events (07/03, 11/02)
7. HPA stabilization, tolerance, multiple metrics, interaction with VPA (08/01, 08/02)
8. Least-privilege RBAC, automountServiceAccountToken, escalation through pod creation (09/01)
9. Operators and CRDs: when to write one (09/03)
10. Zero-downtime deploys: readiness, preStop, terminationGracePeriodSeconds, SIGTERM handling, PDBs (11/03)
11. GitOps drift detection and promotion between environments (10/03)
12. Secrets management beyond K8s Secrets: KMS, External Secrets, Sealed Secrets (06/01)
13. Gateway API role model (infra, cluster operator, app dev) (05/03)

## Top 20 asked questions
1. Explain the Kubernetes architecture. (DataCamp, Educative)
2. What is a Pod and why not schedule containers directly? (Educative)
3. Deployment vs StatefulSet vs DaemonSet? (Educative)
4. How does a rolling update work; what do maxSurge and maxUnavailable do? (weekday.works)
5. Liveness vs readiness vs startup probes? (DataCamp)
6. Service types and how traffic reaches a Pod. (DataCamp)
7. Ingress vs LoadBalancer Service vs Gateway API? (kubernetes.io blog)
8. How do you debug CrashLoopBackOff? (GKE docs, techinterview.org)
9. ImagePullBackOff and Pending: causes? (weekday.works)
10. What does exit code 137 / OOMKilled mean? (techinterview.org)
11. Requests vs limits and QoS classes? (DataCamp)
12. How does the scheduler pick a node? (Interview Kickstart)
13. Taints/tolerations vs node affinity? (Educative)
14. How does HPA compute replicas? (kubernetes.io HPA docs)
15. Are Secrets secure? (Educative)
16. Explain RBAC: Role vs ClusterRole, bindings, ServiceAccounts. (Educative)
17. What are Operators and CRDs? (Educative)
18. What are sidecars; native sidecars? (kubernetes.io sidecar docs)
19. How do you achieve zero-downtime deployments? (Interview Kickstart)
20. Helm vs Kustomize; what is GitOps? (weekday.works)

## Hands-on tasks (as JS simulations in the track)
1. ReplicaSet reconcile loop (02/03)
2. Rolling-update step simulator (04/01)
3. Scheduler filter/score (07/03)
4. HPA desired replicas (08/01)
5. QoS class determination (07/01)
6. Service selector to endpoints matcher (05/01)
7. RBAC can-i evaluator (09/01)
8. Probe-failure timeline (03/03)
9. Manifest validator (01/02)
10. NetworkPolicy evaluator, toleration matcher, Helm-like templating, Kustomize-like overlay merge

## Status
Author's claim was "all Covered". Independent audit (2026-10-26): see audit/tracks/kubernetes.md for measured grades.

## Auditor additions

Added 2026-10-26 after checking the list against: Kubernetes docs (Version Skew Policy, Operating etcd clusters,
API Priority and Fairness, Dynamic Admission Control, Debugging DNS Resolution, Multi-tenancy concepts), the
kubernetes.io release blogs for 1.34 (DRA GA), 1.35 (in-place resize GA), 1.36 and 1.37 (HPA scale to zero), etcd.io
maintenance docs, KEP pages (3960, 961, 4951, 5593), Gateway API v1.4/v1.5 announcements, the network-policy-api
blog (ClusterNetworkPolicy), and senior interview lists (SecondTalent "35 advanced Kubernetes interview questions",
weekday.works 2026, Educative). The interview lists covered etcd and APF only lightly and said little on
multi-tenancy, cost or pod-start latency, so those additions rest mainly on the official docs.

### Core (added)
26. CSI driver architecture, dynamic provisioning flow, expansion, VolumeAttributesClass, VolumeSnapshots, clones (06/03)
27. kubectl debug: ephemeral containers, profiles, Pod copies, node shells (11/05)

### Senior (added)
14. etcd operations: MVCC, compaction vs defrag, NOSPACE recovery, snapshot backup and restore, RPO, encryption keys (02/04)
15. API Priority and Fairness: FlowSchemas, priority levels, seats, shuffle sharding, 429 debugging (02/05)
16. Admission webhooks: ordering, failurePolicy, timeouts, sideEffects, outage prevention; VAP and MAP (09/04)
17. Pod-start latency breakdown and how to measure each phase (03/04)
18. Multi-tenancy models and guardrail layers (09/05)
19. Cluster upgrades, version skew policy, removed APIs (11/04)
20. Cost optimisation: slack vs idle, rightsizing, spot, allocation (11/06)
21. Debugging DNS and networking layer by layer, conntrack, MTU (11/05)
22. StatefulSet storage: volumeClaimTemplates immutability, resize procedure, retention and reclaim, data-loss pitfalls (06/04)
23. Dynamic Resource Allocation (GA 1.34) vs device plugins (07/05)
24. Release radar 1.33 to 1.37 and Gateway API maturity (01/03, 05/03)
25. KEDA replica maths and Karpenter consolidation/disruption (08/04)

### Top questions (added)
21. How do you back up and restore etcd / a cluster? (etcd docs, SecondTalent)
22. How do you upgrade a cluster safely; what is the version skew policy? (Version Skew Policy docs)

### Hands-on (added)
11. etcd NOSPACE recovery (02/04 etcd-nospace)
12. etcd restore RPO (02/04 etcd-rpo)
13. APF shuffle sharding and 429s (02/05 apf-shuffle)
14. Pod-start timeline from events (03/04 startup-timeline)
15. Snapshot restore / clone validator (06/03 snapshot-restore)
16. StatefulSet data-loss outcomes (06/04 sts-data-loss)
17. DRA allocation with alternatives (07/05 dra-first-available)
18. KEDA replica maths (08/04 keda-replicas)
19. Karpenter consolidation pass (08/04 karpenter-consolidate)
20. Webhook failure policies (09/04 webhook-failure)
21. Tenancy audit and model choice (09/05 tenancy-audit, tenancy-model)
22. Upgrade planner (11/04 upgrade-plan)
23. MTU and DNS diagnosis (11/05 mtu-check, dns-evidence)
24. Rightsizing and cost allocation (11/06 rightsize, cost-allocation)
