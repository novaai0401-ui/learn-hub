# Audit: OpenShift & Lightspeed (`openshift`)

Auditor: independent pass, 2026-10-26. Checklist: `audit/topics/openshift.md` (author items plus "Auditor additions").

## Final score

| Category | Items | Covered | Partial | Missing | Score |
|---|---|---|---|---|---|
| Core topics | 24 | 24 | 0 | 0 | 100% |
| Senior topics | 22 (13 author + 9 auditor) | 22 | 0 | 0 | 100% |
| Top-20 questions | 20 | 20 | 0 | 0 | 100% |
| Hands-on tasks | 10 (8 author + 2 auditor) | 10 | 0 | 0 | 100% |

Round history:

| Round | Core | Senior | Top-20 | Hands-on |
|---|---|---|---|---|
| 1 (audit after adding 11 items) | 24/24 = 100% | 13 C, 7 P, 2 M = 59% | 20/20 = 100% | 8 C, 0 P, 2 M = 80% |
| 2 (after fills) | 24/24 = 100% | 22/22 = 100% | 20/20 = 100% | 10/10 = 100% |
| 3 (full re-read of every author lesson) | 24/24 = 100% | 22/22 = 100% | 20/20 = 100% | 10/10 = 100% |

Round 1 Partial: A2 Gateway API (one table row in 02/01), A3 external OIDC (hedged paragraph in 05/03), A5 etcd DR (two bullets in 06/03), A6 HCP (one line in 01/02), A7 autoscaling (one table row in 01/02), A8 OLS RBAC (vague and partly wrong in 10/02), A9 required-scc (hedged sentence in 05/01). Missing: A1 OVN/policy tiers/egress, A4 user namespaces/restricted-v3; H9, H10.

Final verify: `36 lessons, 38 exercises, 38 passed, 0 failed, 0 structural problems, 0 run-cell warnings`.

Evidence method: in round 3 I read all 33 author lessons in full, including prose, YAML, tables and Interview checks, plus all 38 exercises. Round 2 had graded some items from headings and grep only.

Round 3 re-grade: no author item dropped below Covered. Each passage gives a senior candidate enough to handle follow-ups: mechanism, YAML or commands, pitfalls and 5 Q&A. The full read did turn up 5 stale or wrong statements, fixed below under "Round 3 corrections". None of them was shallow coverage, so no item became Partial.

Run-cell output check: the verifier only checks that run cells do not error. I extracted every `run` cell from all 36 lessons (41 cells) with a scratchpad script (`os_runcells.py`), ran each with node, and compared the printed output with the prose around it. Examples: the line numbers cited in 02/04, the "third line" note in 05/01, the "last case" note in 05/02, the "last line" note in 10/02, and the feature-branch and lint-failure behaviour in 07/02. **No mismatches found.** That covers all 6 lessons changed this round and the 30 others.

## Per-item grades

### Core (all Covered)

| Item | Evidence |
|---|---|
| OpenShift vs K8s, editions | 01/01 "What OpenShift is", "Editions and relatives" |
| Architecture, RHCOS, MCO, Machine API | 01/02 all sections |
| CVO, ClusterOperators | 01/02 "everything is an operator"; 06/03 "What an upgrade does" |
| oc vs kubectl | 01/03 "oc is kubectl plus OpenShift" |
| Projects, template, self-provisioner | 01/03 "Projects vs namespaces" |
| Routes vs Ingress, router | 02/01 |
| Route TLS modes | 02/02 "The three modes" |
| S2I, BuildConfig | 03/01 |
| ImageStreams, triggers | 03/02 |
| Shipwright, internal registry | 03/03 |
| DC deprecation | 04/01 |
| Templates vs Helm, console | 04/02 |
| Quota, LimitRange | 04/03 |
| SCCs, ordering | 05/01 |
| Arbitrary UIDs | 05/02 |
| OAuth, IdPs, RBAC | 05/03 |
| OLM v0/v1 | 06/01 |
| Reconcile loop | 06/02 |
| Upgrades, channels, EUS | 06/03 |
| Tekton | 07/01, 07/02 |
| Triggers, PaC, GitOps | 07/03 |
| Monitoring, UWM | 08/01 "Two stacks" |
| Logging 6 | 08/02 "Architecture" |
| Service Mesh 2 vs 3 | 08/03 "Versions on OpenShift" |

### Senior

| Item | Grade | Evidence |
|---|---|---|
| SCC denial troubleshooting | C | 05/01 error-reading block; 09/03 symptom table |
| Route 503 | C | 02/03 |
| ImagePullBackOff internal registry | C | 03/03 |
| Next.js on OCP | C | 09/01 |
| Spring Boot on OCP | C | 09/02 |
| Upgrade strategy, MCP pause, EUS | C | 06/03 "EUS-to-EUS" |
| Multi-tenancy design | C | 04/03, 11/03 Design 1 |
| GitOps promotion | C | 07/03 "CI/CD split and promotion" |
| Lightspeed products | C | 10/01 "The products" |
| OLS install | C | 10/02 "Install" |
| OLS data/privacy | C | 10/02 "What data goes where" |
| Prompting, trust | C | 10/03 |
| AI-ops interviewer questions | C | 10/03, 11/01 |
| A1 OVN, policy tiers, egress | C (was M) | 02/04 "Three policy tiers", "Egress" |
| A2 Gateway API | C (was P) | 02/04 "Gateway API on OpenShift" |
| A3 Direct OIDC | C (was P) | 05/04 "Two ways to log in"; 05/03 paragraph |
| A4 User namespaces, restricted-v3 | C (was M) | 05/04 "User namespaces and restricted-v3" |
| A5 etcd backup/DR | C (was P) | 06/04 "etcd backup", "Quorum and which recovery" |
| A6 HCP | C (was P) | 06/04 "Hosted Control Planes" |
| A7 Autoscaling | C (was P) | 06/04 "Cluster autoscaling" |
| A8 OLS RBAC, cluster-interaction identity | C (was P) | 10/02 "What data goes where" Access bullet, OLSConfig table |
| A9 required-scc | C (was P) | 05/01 "How admission picks an SCC" |

### Top-20 (all Covered)

Q1 01/01; Q2 02/01; Q3 02/02; Q4 03/01; Q5 03/02; Q6 04/01; Q7 05/01 + 05/02; Q8 05/02; Q9 01/03; Q10 06/01 + 06/02; Q11 06/03; Q12 02/03; Q13 03/03; Q14 05/03 (+05/04 for direct OIDC); Q15 07/01; Q16 07/03; Q17 04/03; Q18 01/01; Q19 10/02; Q20 10/03.

### Hands-on (all Covered)

| Task | Practice |
|---|---|
| SCC admission evaluator | 05/01 run cell + `scc-pick` |
| Route TLS decision table | 02/02 run cells + `tls-pick` |
| ImageStream trigger | 03/02 `is-rollouts` |
| Tekton DAG runner | 07/02 `dag-waves`, `finally-status` |
| Arbitrary-UID checker | 05/02 `uid-check`, `uid-fix` |
| Operator reconcile | 06/02 `caught-up` |
| Quota calculator | 04/03 `quota-fit` |
| Upgrade path finder | 06/03 run cell `shortest()` (exercise `eus` is weaker) |
| H9 Policy tiers | 02/04 `anp-pass` |
| H10 etcd recovery | 06/04 `etcd-recovery` |

## Exercises hand-checked against real OpenShift behaviour

I worked these out by hand rather than trusting the solution output:

1. `scc-pick` (05/01): all priorities are 0, so restrictiveness decides. restricted-v2 rejects UID 1001 (outside the project range) and nonroot-v2 admits it. The expected result is `nonroot-v2 (uid 1001)`, which matches real SCC ordering. The run cell also checks out: with anyuid usable, priority 10 wins and the pod runs as UID 1001.
2. `tls-pick` (02/02): correct. The **route validator run cell beside it was wrong** (see corrections).
3. `uid-check` / `uid-fix` (05/02): UID 1000680000 in GID 0 against 0755 gives group r-x, so it crashes. After `g=u` it is 0775, so it starts. Correct.
4. `grant-pull` (03/03): `system:image-puller` granted to group `system:serviceaccounts:<ns>` in the source namespace. Correct.
5. `dc-cmds` (04/01): `rollout latest` maps to `rollout restart`, and `rollback` maps to `rollout undo`. Correct.
6. `tpl-types` (04/02): `${{}}` gives a non-string substitution, so the result is a number. Correct.
7. `quota-fit` (04/03): (8192-1536)/512 = 13, minus the surge pod = 12. Correct.
8. `finally-status` (07/02): Tekton `$(tasks.status)` is `Completed` when some tasks were skipped. Correct.
9. `dag-waves` (07/02): correct waves.
10. `mesh-timeout` (08/03): Istio `attempts` counts retries, so 3 tries × 2s = 6s, capped by the 5s timeout = 5. Correct.
11. `log-type` (08/02): `default`, `kube-*` and `openshift-*` are infrastructure. Correct.
12. `route-host` (02/01): `<name>-<ns>.<apps domain>`. Correct.
13. `serial-latest` (03/01): SerialLatestOnly cancels queued builds except the newest. Correct.
14. `olm-approvals` (06/01): Manual approval with no skipRange gives one InstallPlan per `replaces` hop, so 3. Correct.
15. `jvm-pct` (09/02): floor(20.48p) + 462 ≤ 2048 gives p = 77. Correct.
16. `ols-provider` (10/02): provider type names `azure_openai`, `rhoai_vllm` and `watsonx` match OLSConfig. Correct.
17. `prom-rate` (08/01): reset-aware increase 110/60 = 1.83. Correct for the stated simplification; real `rate()` also extrapolates.
18. New exercises `anp-pass`, `oidc-binding` and `etcd-recovery`: derived by hand before writing the solutions.

None of the 35 original exercise solutions encoded wrong behaviour. The wrong behaviour was in the 02/02 run cell and table.

## Fact corrections

| Where | Was | Now (source) |
|---|---|---|
| 02/02 table + validator run cell | `insecureEdgeTerminationPolicy: Allow` "only valid for edge", so reencrypt was flagged as an error | Allow is valid for edge **and reencrypt**; only passthrough rejects it (Route API: "edge/reencrypt terminations only"). Validator fixed, a reencrypt+Allow case added, and a destinationCACertificate check added |
| 02/02 table mTLS row | Client certs never reach the app unless passthrough | Router-side mTLS (`spec.clientTLS`) forwards the cert in `X-SSL-Client-Der`; Interview answer updated |
| 02/02 externalCertificate | "TP in 4.16; check status" | TP behind `RouteExternalCertificate` gate in 4.16, **GA in 4.19**; router needs RBAC on the Secret |
| 05/01 required-scc | "Recent 4.x releases" | Since **4.14** (section "Configuring a workload to require a specific SCC" first appears in 4.14 docs, absent in 4.13); pins evaluation to that SCC |
| 02/01 Gateway API | (already said 4.19 GA) | Confirmed GA in 4.19 with Ingress Operator + SM3 (Red Hat 4.19 blog) |
| 08/03 Service Mesh 3 | "GA in 2025"; ambient "check notes" | SM 3.0 GA **11 March 2025** (Istio 1.24, Kiali 2.4); ambient **Developer Preview in 3.0, Technology Preview in 3.1**, not production-supported |
| 04/02 console | "4.19 onward ... check your version's docs" | From **4.19** perspectives unified; Developer perspective off by default; admin re-enables via Console operator config > Perspectives |
| 05/03 external OIDC | "TP from 4.15, maturing; check notes" | TP through 4.19, **GA in 4.20**; removes OAuth server and User/Group/OAuthClient APIs; break-glass kubeconfig |
| 10/02 OLS access | "users need RBAC"; cluster interaction "read-only tools with user's permissions" | ClusterRole **`lightspeed-operator-query-access`** (binary RBAC; kubeadmin always allowed); Kubernetes passthrough mode forwards the **querying user's bearer token** (file-based secret mode shares one identity); TP in 1.0; in **1.1 `introspectionEnabled` defaults to true and the MCP server can write**, with human approval of non-read actions (`toolsApprovalConfig`) |
| 10/01 OLS row | cluster interaction "read-only" | read-only in 1.0; read/write with approval from 1.1. GA 20 May 2025 confirmed (Business Wire), availability June 2025 |
| 03/03 Builds for OpenShift | "GA 1.0 in 2023" | **Wrong year**: 1.0 GA announced **9 April 2024** (Red Hat blog) |
| 10/01 Ansible Lightspeed | "GA November 2023" | Confirmed: **1 November 2023** (Business Wire); TP at AnsibleFest May 2023 |
| 10/01 Insights rename | "November 2025" | Confirmed: blog of **4 November 2025** |
| 01/01 current release | "current release is 4.21 (K8s 1.34)" | 4.21 = K8s 1.34 confirmed (RHBA-2026:1481), but **4.22 (K8s 1.35, EUS) is already out**; text updated |
| 06/01 OLM v1 | "subset of bundles (check docs)" | 4.18: registry+v1, AllNamespaces only, no webhooks, no dependency properties, no OperatorConditions, CLI-only |
| 06/03 kubelet skew | "limited number of minors; check docs" | Workers at most **two minors** behind (the basis of EUS-to-EUS / Control Plane Only update) |

## Round 3 corrections (found by full read)

| Where | Was | Now (source) |
|---|---|---|
| 02/01 load balancing | Default `leastconn` | Default `random` for HTTP routes, `source` for passthrough; `disable_cookies` annotation (Red Hat KB 6987368, Red Hat Developer article 2025-07) |
| 06/03 channels | "one minor at a time, except the control plane-only hop" (implied the control plane skips a minor) | Control plane always steps one minor; only paused workers skip the odd minor in EUS-to-EUS |
| 03/03 Shipwright | "CNCF Shipwright" with no context | CNCF Sandbox since August 2024, previously in the CD Foundation (CNCF project page, CDF blog) |
| 10/02 Interview check | Cluster interaction described as a read-only Technology Preview feature | TP in 1.0; on by default from 1.1 with write proposals needing approval; tool output unfiltered |
| 11/03 Design 4 | "keep cluster interaction (Tech Preview) off" | On by default from OLS 1.1, so set `introspectionEnabled: false` or keep approval plus passthrough mode |

The full read also re-checked these statements and found them correct: RHEL Lightspeed on RHEL 9.6+ and 10 via `c` (Red Hat blog and RHEL docs), Grafana removed in 4.11, 15-day Prometheus retention, Tekton `$(tasks.status)` values, the `argocd.argoproj.io/managed-by` label, Java's 25% heap default, and UID 185 in UBI OpenJDK images.

## Checklist additions

A1-A9 (senior) and H9-H10 (hands-on), listed under "## Auditor additions" in `audit/topics/openshift.md`. New lessons:

- `content/openshift/02-routes-and-networking/04-ovn-policy-egress-gateway.md`
- `content/openshift/05-security/04-direct-oidc-and-user-namespaces.md`
- `content/openshift/06-operators-and-upgrades/04-etcd-dr-hcp-and-autoscaling.md`

## Previously open facts, now confirmed from primary sources (round 3)

- **AdminNetworkPolicy GA in 4.16.** The OCP 4.16 release notes have an item "AdminNetworkPolicy is generally available", and the feature-status table shows Technology Preview in 4.14 and 4.15, GA in 4.16. Lesson 02/04 now says so.
- **`quorum-restore.sh`.** The OCP 4.18 "Control plane backup and restore" chapter documents it for restoring quorum on a cluster offline from quorum loss. It starts a new single-member etcd from the recovery node's local data, needs no backup, other online members rejoin, and data not replicated to that node is lost. Lesson 06/04 now states this and cites the 4.18 chapter.
- **User namespaces GA in 4.20.** The OCP 4.20 release notes say Linux user namespace support for pods is generally available and enabled by default, with two new SCCs, `restricted-v3` and `nested-container`. Lesson 05/04 matches.

No open facts remain.
