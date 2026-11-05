---
title: Deploying a Spring Boot app on OpenShift
description: UBI OpenJDK images, layered jars, JVM memory in containers, actuator probes, ConfigMaps/Secrets, graceful shutdown and a database connection.
minutes: 16
objectives:
  - Build a Spring Boot image (Dockerfile with layered jar, or S2I with the OpenJDK builder)
  - Size the JVM correctly for container limits
  - Wire actuator liveness/readiness probes and graceful shutdown
  - Inject configuration and credentials the OpenShift way
---

## Explain it like I'm 10

This lesson deploys a Java Spring Boot app to OpenShift: building a good image, sizing Java's memory correctly inside a container, adding health checks, giving it configuration and secrets, shutting down cleanly, and connecting to a database.

Think of putting a big dog in a car crate. If the crate is 1 metre long and the dog thinks it can stretch to 1.2 metres, it gets squashed. Java must be told how big its crate (the container memory limit) is, so it leaves room for everything else it needs besides the heap.

Tiny example: memory limit 1 GiB. Setting MaxRAMPercentage to 75 gives a heap of about 768 MiB, leaving room for threads, metaspace and other native memory. Actuator's /actuator/health/readiness and /liveness serve the probes. Database URL comes from a ConfigMap and the password from a Secret.

Words to know:
- **UBI OpenJDK image**: Red Hat's base image with Java included.
- **Layered jar**: a jar split into layers so image rebuilds are faster.
- **Heap**: the memory area for Java objects.
- **MaxRAMPercentage**: the share of container memory Java may use for heap.
- **Actuator**: Spring Boot's health and metrics endpoints.
- **ConfigMap / Secret**: non-secret / secret configuration.
- **Graceful shutdown**: finishing in-flight requests before exiting.

## Building the image

**Option A: Dockerfile with layered jar** (Spring Boot 2.3+ layers: dependencies, spring-boot-loader,
snapshot-dependencies, application). Dependencies rarely change, so their layer is cached.

```dockerfile
FROM registry.access.redhat.com/ubi9/openjdk-21 AS build
USER 0
WORKDIR /src
COPY . .
RUN ./mvnw -q -DskipTests package && java -Djarmode=tools -jar target/app.jar extract --layers --launcher --destination /layers

FROM registry.access.redhat.com/ubi9/openjdk-21-runtime
WORKDIR /deployments
COPY --from=build /layers/dependencies/ ./
COPY --from=build /layers/spring-boot-loader/ ./
COPY --from=build /layers/snapshot-dependencies/ ./
COPY --from=build /layers/application/ ./
USER 0
RUN chgrp -R 0 /deployments && chmod -R g=u /deployments
USER 185
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75.0", "org.springframework.boot.loader.launch.JarLauncher"]
```

(`-Djarmode=tools ... extract` is the Spring Boot 3.3+ syntax; older versions use `-Djarmode=layertools extract`. The
`launch.JarLauncher` package is Spring Boot 3.2+.) UBI OpenJDK images run as UID 185 and are group-0 friendly.

**Option B: S2I** with `oc new-app ubi9/openjdk-21~https://github.com/acme/orders`: the builder runs Maven and puts the
jar in `/deployments`; its run script computes JVM options from the container limits.

## JVM memory in containers

Java 17+/21 is container-aware: heap defaults to **25%** of the memory limit, which is usually too small. Use
`-XX:MaxRAMPercentage=75` (leave room for metaspace, thread stacks, direct buffers, code cache). Symptoms:

* Pod `OOMKilled` (exit 137) with no Java `OutOfMemoryError`: **native** memory exceeded the limit; lower the heap
  percentage or raise the limit.
* `java.lang.OutOfMemoryError: Java heap space`: the heap is too small or there is a leak.
* Set memory **request = limit** for JVMs (predictable, no overcommit eviction); CPU limits cause throttling that
  slows startup and GC, so many teams set CPU requests only.

## Manifests

```yaml
apiVersion: apps/v1
kind: Deployment
metadata: { name: orders }
spec:
  replicas: 3
  selector: { matchLabels: { app: orders } }
  template:
    metadata: { labels: { app: orders } }
    spec:
      terminationGracePeriodSeconds: 40
      containers:
        - name: orders
          image: quay.io/acme/orders@sha256:...
          ports: [{ name: http, containerPort: 8080 }]
          env:
            - { name: SPRING_PROFILES_ACTIVE, value: prod }
            - { name: SPRING_DATASOURCE_URL, value: "jdbc:postgresql://orders-db:5432/orders" }
            - { name: SPRING_DATASOURCE_USERNAME, valueFrom: { secretKeyRef: { name: orders-db, key: username } } }
            - { name: SPRING_DATASOURCE_PASSWORD, valueFrom: { secretKeyRef: { name: orders-db, key: password } } }
            - { name: SPRING_CONFIG_IMPORT, value: "optional:configtree:/etc/config/" }
          volumeMounts: [{ name: config, mountPath: /etc/config }]
          resources:
            requests: { cpu: 500m, memory: 1Gi }
            limits: { memory: 1Gi }
          startupProbe:   { httpGet: { path: /actuator/health/liveness, port: http }, periodSeconds: 5, failureThreshold: 30 }
          livenessProbe:  { httpGet: { path: /actuator/health/liveness, port: http }, periodSeconds: 10 }
          readinessProbe: { httpGet: { path: /actuator/health/readiness, port: http }, periodSeconds: 5 }
      volumes:
        - name: config
          configMap: { name: orders-config }
```

`application.yaml`:

```yaml
server:
  shutdown: graceful            # finish in-flight requests on SIGTERM
spring:
  lifecycle:
    timeout-per-shutdown-phase: 30s
management:
  endpoint.health.probes.enabled: true    # auto-enabled on Kubernetes since Boot 2.3
  endpoints.web.exposure.include: health,prometheus
  server.port: 8081                       # optional: separate management port, not exposed by the Route
```

* **startupProbe** protects slow JVM start from liveness kills; readiness should include critical dependencies
  carefully (a DB outage making every pod unready turns a partial outage into a total 503).
* Spring Cloud Kubernetes can read ConfigMaps directly but needs RBAC; the configtree or env approach needs none.
* Expose `/actuator/prometheus` and add a ServiceMonitor (module 08). Keep actuator off the public Route.
* Database: an operator-managed Postgres (Crunchy, CloudNativePG) or a managed cloud DB; credentials from a Secret
  generated by the operator or External Secrets.

## Simulation: JVM memory budget

```js run
function jvmBudget(limitMi, maxRamPct, threads = 200, metaspaceMi = 150, codeCacheMi = 48, directMi = 64) {
  const heap = Math.floor(limitMi * maxRamPct / 100);
  const stacks = threads * 1;            // ~1 MiB per thread stack
  const total = heap + stacks + metaspaceMi + codeCacheMi + directMi;
  return { heap, nonHeap: total - heap, total, verdict: total > limitMi ? "OOMKilled risk" : "fits" };
}
console.log(jvmBudget(1024, 25));
console.log(jvmBudget(1024, 75));
console.log(jvmBudget(1024, 60));
```

Simplified: real native usage also includes GC structures, JIT, NIO and libraries; measure with
`-XX:NativeMemoryTracking=summary` and `jcmd <pid> VM.native_memory`.

## Exercise: highest safe MaxRAMPercentage

With a 2048 MiB limit and the same non-heap usage as the simulation (200 threads, 150 + 48 + 64 MiB), find the largest
integer `MaxRAMPercentage` for which total memory still fits. Print it.

```js exercise id=jvm-pct
function total(limitMi, pct) {
  return Math.floor(limitMi * pct / 100) + 200 + 150 + 48 + 64;
}
// TODO: loop pct from 100 down, print the first that fits in 2048
```

```text expect id=jvm-pct
77
```

```js solution id=jvm-pct
function total(limitMi, pct) {
  return Math.floor(limitMi * pct / 100) + 200 + 150 + 48 + 64;
}
for (let p = 100; p > 0; p--) if (total(2048, p) <= 2048) { console.log(p); break; }
```

## Interview check

**Q: Spring Boot pods get OOMKilled but there is no OutOfMemoryError in logs. Why?**

> The container's total memory (heap plus native: metaspace, thread stacks, direct buffers, code cache) exceeded the
> limit, so the kernel killed it. Lower MaxRAMPercentage or raise the limit, and measure native memory.

**Q: Which probes do you configure for a Spring Boot app?**

> A startupProbe for slow starts, liveness on `/actuator/health/liveness` (process is healthy), readiness on
> `/actuator/health/readiness` (can take traffic). Do not tie liveness to the database.

**Q: How do you shut down gracefully?**

> `server.shutdown=graceful` with a phase timeout under `terminationGracePeriodSeconds`; readiness goes down on SIGTERM;
> optionally a preStop sleep so the router stops sending traffic first.

**Q: How do you supply config and credentials?**

> Non-secret config from ConfigMaps (env or mounted files via configtree), credentials from Secrets (ideally synced
> from Vault or a cloud secret manager by External Secrets), never baked in the image.

**Q: Dockerfile or S2I for Java?**

> S2I with the UBI OpenJDK builder is quick and container-tuned; a multi-stage Dockerfile with layered jars gives better
> caching, smaller images and full control, and usually runs in CI rather than in-cluster.
