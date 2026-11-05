---
title: Docker images, 12-factor config and Kubernetes
description: Layered jars and buildpacks, JVM memory in containers, 12-factor configuration through env vars, ConfigMaps and Secrets, and the startup-time options (CDS, AOT, native image).
minutes: 13
objectives:
  - Build a small, cache-friendly image for a Boot app
  - Size the JVM for container limits
  - Map 12-factor config to Spring's property sources in Kubernetes
---

## Explain it like I'm 10

To run a Spring app in the cloud, you package it into a container image, give it its settings from outside, and make sure Java behaves well inside the container's limits. You can also make it start faster.

Think of a lunchbox. The image is the packed box: food in layers so you only repack the layer that changed. The 12-factor rule says the box does not include the recipe card for each school; each school sticks its own note on top (environment variables). Java must know the box size, or it will try to eat more than fits.

Tiny example: a container with 2 GB memory. By default Java takes only 25 percent of that for its heap, which wastes space, so you set -XX:MaxRAMPercentage to about 60-75 percent. Go too high (say 90) and thread stacks and other memory no longer fit, and the pod is killed. The database password comes from a Kubernetes Secret, not from the image.

**Words to know**
- **Container image**: a packaged app with everything it needs to run.
- **Layered jar**: a jar split so dependencies and your code are separate image layers.
- **Buildpacks**: tools that build images without a Dockerfile.
- **12-factor app**: a set of rules for cloud apps, like config in the environment.
- **ConfigMap / Secret**: Kubernetes objects for settings and for sensitive values.
- **Heap**: memory Java uses for objects.
- **CDS / AOT / native image**: ways to start faster by precomputing work.

## Building the image

```bash
mvn spring-boot:build-image -Dspring-boot.build-image.imageName=acme/books:1.4.0   # Cloud Native Buildpacks, no Dockerfile
```

or a multi-stage Dockerfile using **layered jars** so dependency layers are cached between builds:

```dockerfile
FROM eclipse-temurin:21-jdk AS build
WORKDIR /app
COPY . .
RUN ./mvnw -q package -DskipTests && java -Djarmode=tools -jar target/app.jar extract --layers --launcher --destination extracted

FROM eclipse-temurin:21-jre
RUN useradd -r -u 1001 app
USER 1001                                   # never run as root (OpenShift enforces arbitrary UIDs)
WORKDIR /app
COPY --from=build /app/extracted/dependencies/ ./
COPY --from=build /app/extracted/spring-boot-loader/ ./
COPY --from=build /app/extracted/snapshot-dependencies/ ./
COPY --from=build /app/extracted/application/ ./      # changes most often -> last layer
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "org.springframework.boot.loader.launch.JarLauncher"]
```

## JVM inside a container

Modern JVMs read cgroup limits. Heap defaults to **25%** of the container limit — wasteful for a dedicated container. Use
`-XX:MaxRAMPercentage` around 60–75 (lower for many threads or heavy off-heap use) and leave headroom for metaspace, thread stacks, direct buffers and the code cache, or the kernel
OOM-kills the pod (exit 137) without a Java `OutOfMemoryError`.

```java run
public class Main {
    public static void main(String[] args) {
        long limitMb = 2048;
        int threads = 200;                // Tomcat max threads
        long stackMb = threads * 1L;      // ~1 MB per platform thread stack
        long metaspace = 150, codeCache = 50, directAndGc = 100;
        for (int pct : new int[]{25, 60, 90}) {
            long heap = limitMb * pct / 100;
            long total = heap + stackMb + metaspace + codeCache + directAndGc;
            System.out.printf("MaxRAMPercentage=%d heap=%dMB total~%dMB -> %s%n", pct, heap, total,
                    total > limitMb ? "OOMKilled risk" : (pct < 50 ? "wasted memory" : "ok"));
        }
    }
}
```

## 12-factor configuration in Kubernetes

Factor III: config lives in the **environment**, the same image is promoted dev → staging → prod.

| Source | Spring sees it as | Use for |
|---|---|---|
| `env:` / ConfigMap `envFrom` | `SPRING_DATASOURCE_URL` → `spring.datasource.url` (relaxed binding) | URLs, flags, sizes |
| ConfigMap mounted as file | `spring.config.import=optional:configtree:/etc/config/` or `file:/etc/config/application.yaml` | larger config |
| Secret mounted as files | `configtree:/etc/secrets/` → file name = property name | passwords, keys |
| `SPRING_PROFILES_ACTIVE` | active profiles | environment-specific bundles (keep them few) |

Other factors interviewers mention: stateless processes (no local session — use Redis/JWT), logs to **stdout**, port binding via
`server.port`, disposability (fast start, graceful shutdown), dev/prod parity (Testcontainers).

## Startup time

* **CDS** (class data sharing): `-XX:SharedArchiveFile` from a training run — often 30–40% faster startup, no code changes.
* **Spring AOT + GraalVM native image** (`mvn -Pnative native:compile`): milliseconds startup, low RSS; costs longer builds, closed-world
  reflection hints, and no runtime classpath tricks.
* **CRaC** checkpoint/restore for warm JVM snapshots.

## Exercise: env var to property name

Kubernetes injects env vars; Spring maps them with relaxed binding. Implement the reverse — property name → env var:
replace `.` with `_`, remove `-`, uppercase. List indexes `[0]` become `_0_`.

```java exercise id=env-var-name
public class Main {
    static String toEnv(String property) {
        // TODO: "spring.datasource.url" -> "SPRING_DATASOURCE_URL"; "app.retry-count" -> "APP_RETRYCOUNT";
        //       "app.hosts[0]" -> "APP_HOSTS_0_"
        return property;
    }

    public static void main(String[] args) {
        System.out.println(toEnv("spring.datasource.url"));
        System.out.println(toEnv("management.endpoint.health.probes.enabled"));
        System.out.println(toEnv("app.retry-count"));
        System.out.println(toEnv("app.hosts[0]"));
    }
}
```

```text expect id=env-var-name
SPRING_DATASOURCE_URL
MANAGEMENT_ENDPOINT_HEALTH_PROBES_ENABLED
APP_RETRYCOUNT
APP_HOSTS_0_
```

```java solution id=env-var-name
public class Main {
    static String toEnv(String property) {
        return property.replace(".", "_").replace("-", "").replace("[", "_").replace("]", "_").toUpperCase();
    }

    public static void main(String[] args) {
        System.out.println(toEnv("spring.datasource.url"));
        System.out.println(toEnv("management.endpoint.health.probes.enabled"));
        System.out.println(toEnv("app.retry-count"));
        System.out.println(toEnv("app.hosts[0]"));
    }
}
```

> **Practice in the workbench:** run `mvn spring-boot:build-image` in `workbench/spring-lab` (needs Docker), then
> `docker run -p 8080:8080 -e SERVER_PORT=8080 -e LOGGING_LEVEL_ORG_HIBERNATE_SQL=warn <image>` and confirm the env var silenced SQL logging
> without rebuilding — 12-factor config in action.

## Interview check

**Q: Why layered jars?**
> Dependencies change rarely, application classes often. Separate image layers let Docker cache and push only the small changed layer.

**Q: My pod restarts with exit code 137 but there is no OutOfMemoryError. Why?**
> The container exceeded its memory limit and the kernel OOM-killer killed it. Heap plus non-heap (stacks, metaspace, direct buffers) exceeded
> the limit. Lower `MaxRAMPercentage`, cap threads, or raise the limit.

**Q: How do you pass secrets to a Boot app on Kubernetes?**
> Kubernetes Secrets (ideally synced from Vault/cloud KMS) mounted as files and imported with `spring.config.import=configtree:`, or env vars.
> Never bake them into the image or `application.yml`.

**Q: Native image trade-offs?**
> Very fast startup and low memory (great for scale-to-zero) versus long builds, reflection/proxy hints, no JIT peak-performance tuning
> and less runtime flexibility.
