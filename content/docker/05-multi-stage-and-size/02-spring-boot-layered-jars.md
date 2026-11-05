---
title: Spring Boot images with layered jars
description: Build a Spring Boot image with Maven in one stage, extract the jar layers in another, and ship a JRE-only runtime whose app layer is a few hundred kilobytes.
minutes: 15
objectives:
  - Explain why a fat jar defeats layer caching
  - Extract Spring Boot layers with jarmode (Boot 3.3+ tools syntax and the older layertools)
  - Write a multi-stage Dockerfile with a JRE runtime and container-aware JVM flags
---

## Explain it like I'm 10

A Spring Boot app usually ships as one big jar file. If you put that jar in an image as one layer, every small code change re-uploads everything. Splitting the jar into layers means only your changed code needs re-uploading.

Think of a school bag where you keep heavy textbooks that never change, and a thin homework folder that changes daily. If you had to carry the whole bag to the teacher every day to swap one sheet, that is wasteful. Instead, the teacher keeps the textbooks, and you only bring the folder.

Tiny example: a 78 MB fat jar becomes four layers: dependencies (75 MB), spring-boot-loader, snapshot-dependencies, and application (2.7 MB). After a code change, only the 2.7 MB application layer is pushed. The runtime image uses only a JRE, not the full JDK and Maven.

**Words to know**
- **Jar**: a Java archive file holding compiled code.
- **Fat jar**: a jar containing the app and all its libraries.
- **Layered jar**: a jar that can be extracted into separate layers.
- **jarmode=tools extract**: the Spring Boot command to split the jar into layers.
- **JDK / JRE**: tools for building Java, and the smaller set for running it.
- **Maven**: a Java build tool.

## The fat-jar problem

`COPY target/app.jar /app.jar` puts 60-90 MB (mostly dependencies) in **one** layer. Change one line of code and the
whole jar is a new layer: pushed, pulled and stored again on every node.

Spring Boot (2.3+) writes `BOOT-INF/layers.idx` into the jar, splitting it into ordered layers, least to most
frequently changed:

```text
dependencies            release third-party jars     (~70 MB, changes rarely)
spring-boot-loader      the launcher classes         (~0.3 MB)
snapshot-dependencies   -SNAPSHOT jars               (changes sometimes)
application             your classes and resources   (~0.2-5 MB, changes every commit)
```

## Dockerfile (Spring Boot 3.3+)

```dockerfile
# syntax=docker/dockerfile:1
FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN --mount=type=cache,target=/root/.m2 ./mvnw -B -q dependency:go-offline
COPY src ./src
RUN --mount=type=cache,target=/root/.m2 ./mvnw -B -q package -DskipTests

FROM eclipse-temurin:21-jdk AS extract
WORKDIR /x
COPY --from=build /src/target/*.jar app.jar
RUN java -Djarmode=tools -jar app.jar extract --layers --launcher --destination extracted

FROM eclipse-temurin:21-jre AS runtime
WORKDIR /app
RUN groupadd -r -g 10001 app && useradd -r -u 10001 -g app app
COPY --from=extract /x/extracted/dependencies/ ./
COPY --from=extract /x/extracted/spring-boot-loader/ ./
COPY --from=extract /x/extracted/snapshot-dependencies/ ./
COPY --from=extract /x/extracted/application/ ./
USER 10001
EXPOSE 8080
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
ENTRYPOINT ["java", "org.springframework.boot.loader.launch.JarLauncher"]
```

Version notes:

* Spring Boot **3.3** introduced `-Djarmode=tools ... extract --layers --launcher`; the older
  `-Djarmode=layertools -jar app.jar extract` (Boot 2.3 to 3.2) is deprecated.
* The launcher class moved to `org.springframework.boot.loader.launch.JarLauncher` in **Boot 3.2**; before that it is
  `org.springframework.boot.loader.JarLauncher`.
* `extract` without `--launcher` gives a plain `app.jar` plus `lib/` you run with `java -jar` (also CDS-friendly).
* Alternatives: Buildpacks (`./mvnw spring-boot:build-image`) and Jib produce layered images without a Dockerfile.

**JVM in a container:** the JVM is container-aware since JDK 10 (backported to 8u191). Default max heap is **25%**
of the container memory limit, too low for a dedicated container; `MaxRAMPercentage=75` leaves room for metaspace,
threads, code cache and direct buffers. `ExitOnOutOfMemoryError` lets the orchestrator restart a broken JVM.

## Simulation: bytes pushed per commit

```js run
// Sizes in MB. A layer is re-pushed only if its content changed.
const fat = [{ name: "jre base", mb: 190, changes: false }, { name: "app.jar", mb: 78, changes: true }];
const layered = [
  { name: "jre base", mb: 190, changes: false },
  { name: "dependencies", mb: 75, changes: false },
  { name: "spring-boot-loader", mb: 0.3, changes: false },
  { name: "snapshot-dependencies", mb: 0, changes: false },
  { name: "application", mb: 2.7, changes: true },
];
const pushed = (ls) => ls.filter((l) => l.changes).reduce((s, l) => s + l.mb, 0);
console.log("fat jar push per commit:", pushed(fat), "MB");
console.log("layered push per commit:", pushed(layered), "MB");
```

## Exercise: pushed bytes when a dependency changes

A commit bumps a library version (so `dependencies` changes) and edits code (`application` changes). Using the
`layered` sizes above (copy them in), print the MB pushed. Then print the MB pushed over 20 code-only commits plus 1
dependency bump, for fat vs layered, as `fat=<n> layered=<m>`.

```js exercise id=layer-push
// TODO
console.log(0);
console.log("fat=0 layered=0");
```

```text expect id=layer-push
77.7
fat=1638 layered=131.7
```

```js solution id=layer-push
const deps = 75, app = 2.7, jar = 78;
const bump = deps + app;
console.log(Math.round(bump * 10) / 10);
const fat = 21 * jar;
const layered = Math.round((20 * app + bump) * 10) / 10;
console.log(`fat=${fat} layered=${layered}`);
```

## Interview check

**Q: Why use layered jars instead of copying the fat jar?**
> Dependencies rarely change; your classes change every commit. Separate layers mean a commit pushes and pulls only a
> few MB instead of the whole 80 MB jar, and nodes reuse the cached dependency layer.

**Q: How do you extract layers in Boot 3.3+?**
> `java -Djarmode=tools -jar app.jar extract --layers --launcher --destination dir`, then copy the dependencies,
> spring-boot-loader, snapshot-dependencies and application directories in that order and run `JarLauncher`.

**Q: What heap does the JVM pick in a 1 GiB container?**
> By default 25% of the limit, about 256 MB. Set `-XX:MaxRAMPercentage` (60-75%) rather than a fixed `-Xmx`, so it scales
> with the limit, and leave headroom for non-heap memory or the container gets OOM-killed (137) rather than throwing OOME.

**Q: JDK or JRE in the runtime image?**
> JRE (or a jlink-built custom runtime, or distroless Java). A JDK ships compilers and tools you do not need, adding size
> and CVEs.

**Q: Alternatives to writing a Dockerfile for Spring Boot?**
> Cloud Native Buildpacks via `spring-boot:build-image` and Google Jib. Both build layered OCI images; Jib needs no Docker
> daemon, which suits OpenShift/Tekton.
