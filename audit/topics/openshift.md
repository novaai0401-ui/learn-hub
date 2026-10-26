# Topic checklist: OpenShift & Lightspeed (`openshift`)

Researched 2026-10-26. Assumption: "Lightspeed" means the Red Hat Lightspeed family of generative-AI assistants (OpenShift Lightspeed, Ansible Lightspeed, RHEL Lightspeed, and the Insights rebrand to Red Hat Lightspeed).

## Sources

1. OpenShift Container Platform 4.21 release notes (Kubernetes 1.34, RHBA-2026:1481): https://docs.redhat.com/en/documentation/openshift_container_platform/4.21/html/release_notes/index
2. DeploymentConfig API deprecated in OCP 4.14: https://access.redhat.com/articles/7041372
3. OCP Building applications: Deployments: https://docs.redhat.com/en/documentation/openshift_container_platform/4.18/html/building_applications/deployments
4. OpenShift Lightspeed GA press release (May 20, 2025): https://www.businesswire.com/news/home/20250520012496/en
5. OpenShift Lightspeed 1.0 configure guide and OLSConfig API: https://docs.redhat.com/en/documentation/red_hat_openshift_lightspeed/1.0/html-single/configure
6. Red Hat Insights is now Red Hat Lightspeed (Nov 2025): https://www.redhat.com/en/blog/red-hat-insights-now-red-hat-lightspeed
7. Ansible Lightspeed with IBM watsonx Code Assistant: https://developers.redhat.com/products/ansible/lightspeed and https://docs.redhat.com/en/documentation/red_hat_ansible_automation_platform/2.6/
8. Sail Operator / Service Mesh 3: https://www.redhat.com/en/blog/introducing-a-new-operator-for-istio-on-openshift
9. Interview question lists: https://hyring.com/jobseeker-toolkit/interview-questions/technical/openshift , https://www.whizlabs.com/blog/openshift-interview-questions-answers/ , https://www.finalroundai.com/blog/openshift-interview-questions , https://pwskills.com/blog/devops/openshift-interview-questions-2026-top-questions-and-answers-for-beginners
10. New Stack on Lightspeed admin tools: https://thenewstack.io/red-hat-goes-all-in-on-ai-powered-lightspeed-system-admin-tools/

## Core topics (module/lesson where Covered)

- [x] OpenShift vs vanilla Kubernetes; OKD; editions OCP, OKE, OPP, ROSA, ARO, OSD (01/01)
- [x] Architecture: control plane, RHCOS, MachineConfig, Machine API, MachineSets (01/02)
- [x] Cluster Version Operator and ClusterOperators (01/02, 06/03)
- [x] `oc` vs `kubectl`; `oc login`, `new-app`, `new-project`, `rsh`, `debug` (01/03)
- [x] Projects vs namespaces; project request template; self-provisioner (01/03)
- [x] Routes vs Ingress; HAProxy router; Ingress Controller (02/01)
- [x] Route TLS: edge, passthrough, re-encrypt, insecureEdgeTerminationPolicy (02/02)
- [x] S2I and BuildConfig strategies and triggers (03/01)
- [x] ImageStreams, tags, image triggers (03/02)
- [x] Builds for OpenShift (Shipwright); internal registry (03/03)
- [x] DeploymentConfig deprecation (4.14) and migration (04/01)
- [x] Templates vs Helm; developer vs admin console (04/02)
- [x] ResourceQuota and LimitRange per project (04/03)
- [x] SCCs, restricted-v2, admission ordering (05/01)
- [x] Arbitrary UIDs and group-0 Dockerfile fix (05/02)
- [x] OAuth server, identity providers, RBAC specifics (05/03)
- [x] OperatorHub, OLM objects (Subscription, CSV, InstallPlan, OperatorGroup), OLM v1 (06/01)
- [x] Operator reconcile loop (06/02)
- [x] Upgrades and channels, EUS (06/03)
- [x] OpenShift Pipelines: Task, Pipeline, PipelineRun, workspaces, results, when, finally (07/01, 07/02)
- [x] Tekton Triggers and Pipelines as Code; OpenShift GitOps (Argo CD) (07/03)
- [x] Monitoring stack and user workload monitoring (08/01)
- [x] Logging 6 (Vector, LokiStack, ClusterLogForwarder) (08/02)
- [x] Service Mesh 2 vs 3 (Istio, Sail) (08/03)

## Senior topics

- [x] SCC denial troubleshooting (05/01, 09/03)
- [x] Route 503 troubleshooting (02/03)
- [x] ImagePullBackOff from internal registry, cross-project pull (03/03)
- [x] Deploying Next.js on OpenShift (09/01)
- [x] Deploying Spring Boot on OpenShift (09/02)
- [x] Upgrade strategy, MachineConfigPools pause, EUS-to-EUS (06/03)
- [x] Multi-tenancy design: projects, quotas, network policies (04/03, 11/03)
- [x] GitOps promotion design (07/03, 11/03)
- [x] Lightspeed products and status (10/01)
- [x] OpenShift Lightspeed install: operator + OLSConfig + credentials secret (10/02)
- [x] Lightspeed data and privacy: provider choice, query filters, feedback/transcript collection (10/02)
- [x] Prompting for troubleshooting, limits of trusting AI output (10/03)
- [x] Interviewer questions on AI-assisted operations (10/03, 11/01)

## Top 20 asked questions

1. How is OpenShift different from Kubernetes? (sources 9)
2. What is a Route and how does it differ from Ingress? (9)
3. Explain edge, passthrough, re-encrypt. (9)
4. What is S2I? (9)
5. What is an ImageStream and why use it? (9)
6. DeploymentConfig vs Deployment? (2, 3, 9)
7. What is an SCC? Why does my image fail with permission denied? (9)
8. Why does OpenShift run containers with a random UID? (9)
9. Project vs namespace? (9)
10. What is an Operator and OLM? (9)
11. How do upgrades work? What are channels? (1)
12. How do you troubleshoot a route returning 503? (9)
13. How do you troubleshoot ImagePullBackOff from the internal registry? (9)
14. How do you configure identity providers? (9)
15. Explain Tekton Task vs Pipeline vs PipelineRun. (9)
16. How does OpenShift GitOps work? (9)
17. How do quotas and limit ranges work? (9)
18. What is OKD / ROSA / ARO? (9)
19. What is OpenShift Lightspeed and how is it configured? (4, 5)
20. Would you trust an AI assistant's command on production? (4, 10)

## Hands-on tasks

- [x] SCC admission evaluator (05/01)
- [x] Route TLS decision table (02/02)
- [x] ImageStream trigger simulation (03/02)
- [x] Tekton DAG runner with runAfter/when/finally (07/02)
- [x] Arbitrary-UID permission checker (05/02)
- [x] Operator reconcile simulation (06/02)
- [x] Quota admission calculator (04/03)
- [x] Upgrade path finder (06/03)

## Auditor additions

Added 2026-10-26 by the independent audit after checking against Red Hat docs (OCP 4.14-4.22 docs and release notes, OLS 1.0/1.1 docs, Service Mesh 3.0/3.1 notes, OKD external-auth and Gateway API docs) and interview lists (hyring.com, finalroundai.com, pwskills.com, dev.to 2025 list).

Senior topics:

- [x] A1 OVN-Kubernetes (SDN removed in 4.17), ANP / NetworkPolicy / BANP tiers, EgressIP, EgressFirewall (02/04)
- [x] A2 Gateway API on OCP 4.19+ (GatewayClass `openshift.io/gateway-controller/v1`, SM3 coexistence, CRD upgrade blocker) (02/04)
- [x] A3 Direct external OIDC authentication, GA in 4.20; claim mapping, break-glass (05/04)
- [x] A4 User namespaces (`hostUsers: false`) and `restricted-v3` / `nested-container` SCCs, 4.20 (05/04)
- [x] A5 etcd backup (`cluster-backup.sh`), quorum, restore vs quorum restore vs member replacement (06/04)
- [x] A6 Hosted Control Planes (HostedCluster, NodePool, management-cluster risk) (06/04)
- [x] A7 ClusterAutoscaler / MachineAutoscaler vs HPA (06/04)
- [x] A8 OpenShift Lightspeed RBAC (`lightspeed-operator-query-access`) and whose identity cluster interaction uses (10/02)
- [x] A9 `openshift.io/required-scc` pinning (4.14+) (05/01)

Hands-on tasks:

- [x] H9 Three-tier network policy verdict with ANP Pass (02/04, exercise `anp-pass`)
- [x] H10 etcd recovery choice from quorum (06/04, exercise `etcd-recovery`)
