# Docker & Containers: topic checklist (acceptance test)

Sources consulted (2026-10):
- Docker docs, Dockerfile reference: https://docs.docker.com/reference/dockerfile/
- Docker docs, build best practices: https://docs.docker.com/develop/develop-images/guidelines/
- Docker docs, build cache: https://docs.docker.com/build/cache/
- Docker docs, Use Docker Hardened Images with OpenShift: https://docs.docker.com/guides/dhi-openshift/
- Red Hat Developer, adapting containers for OpenShift: https://developers.redhat.com/blog/2020/10/26/adapting-docker-and-kubernetes-containers-to-run-on-red-hat-openshift-container-platform
- KodeKloud, Docker interview questions (2026, Engine 29.x): https://kodekloud.com/blog/docker-interview-questions/
- techinterview.org, Kubernetes and Docker interview questions (2026): https://www.techinterview.org/post/3233460376/kubernetes-and-docker-interview-questions-2026/
- Simplilearn, 35 Docker interview questions (2026): https://www.simplilearn.com/tutorials/docker-tutorial/docker-interview-questions
- DataCamp, Docker interview questions: https://www.datacamp.com/blog/docker-interview-questions
- Next.js docs, output standalone: https://nextjs.org/docs/app/api-reference/config/next-config-js/output
- Spring Boot docs, efficient container images / layering: https://docs.spring.io/spring-boot/reference/packaging/container-images/efficient-images.html

## Core topics
1. Container = process isolated by namespaces (pid, net, mnt, uts, ipc, user, cgroup) and limited by cgroups — 01/02
2. Union filesystems (overlayfs lowerdir/upperdir, copy-up, whiteouts) — 02/01
3. Containers vs VMs (shared kernel, isolation trade-offs) — 01/03
4. OCI image, runtime and distribution specs; dockerd -> containerd -> runc — 01/03
5. Images, layers, manifests, multi-arch indexes, digests vs tags — 02/02
6. FROM, RUN, COPY vs ADD — 03/01
7. CMD vs ENTRYPOINT, exec vs shell form, combination table — 03/02
8. ENV vs ARG (scope, build-time vs run-time, ARG before FROM) — 03/03
9. WORKDIR, USER, EXPOSE — 03/03
10. HEALTHCHECK and health states — 03/04
11. Build cache rules and layer ordering — 04/01
12. Build context and `.dockerignore` — 04/02
13. Multi-stage builds for Node / Next.js standalone — 05/01
14. Multi-stage Spring Boot with layered jars — 05/02
15. Base images: distroless, alpine vs slim, musl caveats — 05/03
16. Container lifecycle states and restart policies — 06/01
17. Resource limits (memory, CPU), OOM, runtime awareness (Node, JVM) — 06/02
18. Signals, PID 1, tini / --init, graceful shutdown, exit codes 137/143 — 06/03
19. Network drivers: bridge (default vs user-defined), host, none, overlay; DNS — 07/01
20. Port publishing and conflicts — 07/02
21. Volumes vs bind mounts vs tmpfs — 07/03
22. Compose services, networks, volumes — 08/01
23. depends_on with healthchecks, profiles, env files and interpolation — 08/02
24. Registries, push, tagging strategy — 02/03
25. Debugging: logs, exec, inspect, events, stats — 10/01

## Senior topics
1. BuildKit (default since Engine 23.0), cache mounts, secret and ssh mounts — 04/03
2. Remote/registry cache in CI (`--cache-to type=registry,mode=max`) — 10/02
3. Immutable tags and digest pinning — 02/03
4. Arbitrary UIDs on OpenShift (GID 0, chgrp/chmod g=u) — 09/01
5. Read-only rootfs, capabilities, no-new-privileges, seccomp — 09/02
6. Image scanning (Trivy), SBOMs (syft / BuildKit attestations), signing (cosign, keyless) — 09/03
7. Secrets handling at build and run time — 09/04
8. Docker vs Podman/Buildah/CRI-O, rootless — 01/03
9. Docker in CI: DinD vs socket mount vs daemonless builders (Buildah, Kaniko status) — 10/02
10. Multi-arch builds with buildx — 10/02
11. JVM/Node memory sizing in containers — 06/02
12. Graceful shutdown in Kubernetes context (preStop, terminationGracePeriodSeconds) — 06/03
13. Diagnosing slow builds, giant images, crash loops — 11/02

## Top 20 asked questions
1. What is a container, and how does it differ from a VM? (KodeKloud, techinterview.org)
2. What are namespaces and cgroups? (techinterview.org)
3. Image vs container? Layers? (Simplilearn, DataCamp)
4. CMD vs ENTRYPOINT? (KodeKloud, Simplilearn)
5. COPY vs ADD? (Simplilearn, DataCamp)
6. ENV vs ARG? (KodeKloud)
7. How does the build cache work and how do you order a Dockerfile? (Docker docs cache)
8. What is a multi-stage build and why use it? (Docker docs best practices, techinterview.org)
9. How do you reduce image size? (DataCamp)
10. Why should containers not run as root? (techinterview.org, Red Hat)
11. Volumes vs bind mounts? (Simplilearn, DataCamp)
12. Network drivers, and how do containers find each other? (KodeKloud)
13. What does docker-compose do; does depends_on wait for readiness? (KodeKloud)
14. Why does my container take 10 seconds to stop? PID 1 and signals (KodeKloud)
15. Exit code 137, what happened? (KodeKloud troubleshooting)
16. Tag vs digest; why avoid :latest? (Docker docs)
17. How do you handle secrets in images? (Docker docs build secrets)
18. How do you scan and sign images? (techinterview.org)
19. How does an image need to change to run on OpenShift? (Red Hat Developer, Docker DHI guide)
20. How do you build images inside a CI pipeline / Kubernetes? (KodeKloud)

## Hands-on tasks
1. Simulate layer-cache invalidation for a Dockerfile and a changed-file set — 04/01
2. Compute final image size for a multi-stage build — 05/01
3. Resolve CMD/ENTRYPOINT/run-args into the final argv — 03/02
4. Produce a SIGTERM -> SIGKILL shutdown timeline with/without init — 06/03
5. Check port-mapping conflicts — 07/02
6. Topologically order Compose start-up with health conditions — 08/02
7. Check OpenShift arbitrary-UID writability of paths — 09/01
8. Write a production Dockerfile for Next.js standalone and a Spring Boot jar — 05/01, 05/02

## Auditor additions
Extra sources checked (2026-10): Docker docs, Use multiple Compose files (https://docs.docker.com/compose/how-tos/multiple-compose-files/); TechPrep, 121 Docker interview questions 2026 (https://www.techprep.app/blog/docker-interview-questions); Dataquest, Docker interview questions (Apr 2026, https://www.dataquest.io/blog/docker-interview-questions-and-answers); Docker docs, multi-platform builds (https://docs.docker.com/build/building/multi-platform/).

Core
26. Multiple Compose files: override merge rules per key type, auto-loaded compose.override.yaml, include vs extends, !reset/!override — 08/03
27. Compose develop.watch (sync, rebuild, sync+restart) vs bind mounts — 08/03

Senior
14. Compose as a CI test environment (--wait, per-job project name, down -v) — 08/03
15. Multi-arch internals: image index platform matching, QEMU vs $BUILDPLATFORM cross-compile vs native nodes, attestation entries — 10/02
16. Where secrets survive: layers under whiteouts, ARG values in history, env inheritance — 09/04

Hands-on
9. Simulate a Compose override merge — 08/03
10. Simulate secret recovery from layers/history for ARG, ENV, COPY+rm and secret mounts — 09/04
11. Resolve the manifest a host pulls from a multi-arch index; estimate build time per multi-arch strategy and flag archived builders (Kaniko) — 10/02
