---
title: Secrets handling
description: Where secrets leak in the container lifecycle (build args, layers, env vars, logs, inspect) and the build-time and run-time patterns that avoid it.
minutes: 13
objectives:
  - List every place a secret can leak in an image or running container
  - Use BuildKit secret mounts at build time and file-mounted secrets at run time
  - Explain why env vars are a weak but common run-time secret channel
---

## Explain it like I'm 10

Secrets, like passwords and keys, can leak from containers in many sneaky ways: build arguments, image layers, environment variables, logs. This lesson shows where they leak and the safe patterns at build time and run time.

Think of a secret password for a club. Writing it on your homework (a layer) means anyone who sees the homework knows it, even if you scribble over it later. Saying it aloud in class (logs) is no better. Instead, whisper it only when needed, and never write it down.

Tiny example: ARG NPM_TOKEN then RUN npm ci leaves the token visible in docker history. A file copied in and deleted in a later step is still in an earlier layer. Instead, use RUN --mount=type=secret at build time. At run time, mount the secret as a file from Kubernetes or Docker secrets, rather than an environment variable that shows in docker inspect.

**Words to know**
- **Secret**: sensitive data such as passwords, tokens or keys.
- **Build arg**: a build-time value that can be recorded in image history.
- **docker history / inspect**: commands that reveal build steps and container config.
- **Layer leak**: a secret remaining in an earlier image layer.
- **Secret mount**: a file available only during one build step.
- **Runtime secret**: a secret given to a running container, ideally as a file.
- **Secret manager**: a service that stores and hands out secrets, like Vault.

## Where secrets leak

| Channel | Who can read it |
|---|---|
| `COPY .env` / `.npmrc` into a layer | anyone who pulls the image (`docker save` + untar), forever |
| `ARG TOKEN` used in RUN | `docker history`, provenance attestations, CI logs |
| `ENV TOKEN=...` in Dockerfile | `docker inspect`, every container |
| `docker run -e TOKEN=...` | `docker inspect`, `/proc/1/environ` in the container, child processes, crash dumps |
| App logs printing config | log pipeline |
| Image pushed to a public registry by mistake | the internet |

Tools that find them: `trivy image --scanners secret`, `gitleaks`, `docker history --no-trunc`, `dive`.

## Build time

```dockerfile
# syntax=docker/dockerfile:1
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc npm ci
RUN --mount=type=ssh git clone git@github.com:acme/private-lib.git
```

```bash
docker build --secret id=npmrc,src=$HOME/.npmrc --ssh default .
```

## Run time

Preference order:

1. **Files** mounted from a secret store: Docker/Compose `secrets:` (mounted at `/run/secrets/<name>`), Kubernetes
   Secret volumes, Vault Agent / CSI Secrets Store driver. Rotatable, not in `inspect`, not inherited by children.
2. **Environment variables** from a Secret (`envFrom: secretRef`): common and accepted, but visible via inspect and
   `/proc`, and inherited. Twelve-factor style.
3. **Never** in the image.

```yaml
services:
  api:
    image: ghcr.io/acme/api:sha-3f9a1c2
    environment:
      SPRING_DATASOURCE_PASSWORD_FILE: /run/secrets/db_password
    secrets: [db_password]
secrets:
  db_password:
    file: ./secrets/db_password.txt
```

Official images support `*_FILE` conventions (`POSTGRES_PASSWORD_FILE`). Spring Boot reads mounted files via
`spring.config.import=configtree:/run/secrets/`. Kubernetes Secrets are only base64 in etcd unless encryption at rest
is enabled; External Secrets Operator or Vault are the usual upgrade.

## Simulation: leak audit

```js run
function audit(dockerfile, runFlags) {
  const leaks = [];
  for (const line of dockerfile) {
    if (/^ARG .*(TOKEN|PASSWORD|SECRET|KEY)/i.test(line)) leaks.push(`build arg: ${line}`);
    if (/^ENV .*(TOKEN|PASSWORD|SECRET|KEY)/i.test(line)) leaks.push(`image env: ${line}`);
    if (/^COPY .*(\.env|\.npmrc|id_rsa)/.test(line)) leaks.push(`layer: ${line}`);
  }
  for (const f of runFlags) if (/^-e \w*(TOKEN|PASSWORD|SECRET|KEY)\w*=/i.test(f)) leaks.push(`inspect/proc: ${f}`);
  return leaks.length ? leaks : ["clean"];
}
console.log(audit(["FROM node:22-slim", "ARG NPM_TOKEN", "COPY .npmrc .", "RUN npm ci"], ["-e DB_PASSWORD=hunter2"]));
console.log(audit(["FROM node:22-slim", "RUN --mount=type=secret,id=npmrc,target=/root/.npmrc npm ci"], ["-v ./secrets:/run/secrets:ro"]));
```

A regex heuristic, like real secret scanners' rule sets; it misses secrets with innocent names and flags harmless ones.

## Simulation: what an attacker recovers from the image

An image is a stack of tar layers plus a config whose `history` records each instruction (with build-arg values for
`RUN` steps that used them). `docker save` hands over all of it. This model applies Dockerfile steps the way the
legacy builder and BuildKit do: `COPY` adds files to a layer, `RUN rm` writes a **whiteout** in a new layer (the
bytes stay below), `ARG` values used by `RUN` land in history, and a `--mount=type=secret` file exists only while the
step runs.

```js setup
function build(steps, buildArgs = {}, secrets = {}) {
  const layers = [], history = [], args = {};
  for (const st of steps) {
    if (st.op === "ARG") { args[st.name] = buildArgs[st.name]; history.push(`ARG ${st.name}`); continue; }
    if (st.op === "ENV") { history.push(`ENV ${st.name}=${st.value}`); layers.push({ env: { [st.name]: st.value } }); continue; }
    if (st.op === "COPY") { layers.push({ files: { ...st.files } }); history.push(`COPY ${Object.keys(st.files).join(" ")}`); continue; }
    if (st.op === "RUN") {
      const used = (st.uses || []).filter((a) => a in args).map((a) => `${a}=${args[a]}`);
      history.push(`RUN ${used.length ? "|" + used.length + " " + used.join(" ") + " " : ""}${st.cmd}`);
      const layer = { files: { ...(st.writes || {}) }, whiteouts: st.removes || [] };
      // a secret mount is visible to the command, never written to the layer
      for (const id of st.secretMounts || []) if (!(id in secrets)) throw new Error(`secret ${id} not provided`);
      layers.push(layer);
    }
  }
  return { layers, history };
}
// what `docker save` + untar + reading history exposes
function extract(image, needle) {
  const hits = [];
  image.layers.forEach((l, i) => {
    for (const [path, content] of Object.entries(l.files || {})) if (content.includes(needle)) hits.push(`layer ${i}: ${path}`);
    for (const [k, v] of Object.entries(l.env || {})) if (v.includes(needle)) hits.push(`layer ${i}: env ${k}`);
  });
  image.history.forEach((h, i) => { if (h.includes(needle)) hits.push(`history ${i}: ${h}`); });
  return hits.length ? hits : ["not recoverable"];
}
// the merged view a running container sees (whiteouts hide lower files)
function mergedFiles(image) {
  const fs = {};
  for (const l of image.layers) {
    for (const p of l.whiteouts || []) delete fs[p];
    Object.assign(fs, l.files || {});
  }
  return Object.keys(fs).sort();
}
```

```js run
const TOKEN = "npm_s3cr3tT0ken";
const leaky = build([
  { op: "COPY", files: { "/app/.npmrc": `//registry.npmjs.org/:_authToken=${TOKEN}`, "/app/package.json": "{}" } },
  { op: "RUN", cmd: "npm ci && rm /app/.npmrc", writes: { "/app/node_modules/x": "lib" }, removes: ["/app/.npmrc"] },
]);
console.log("container sees:", mergedFiles(leaky));
console.log("attacker finds:", extract(leaky, TOKEN));

const safe = build(
  [
    { op: "COPY", files: { "/app/package.json": "{}" } },
    { op: "RUN", cmd: "npm ci", secretMounts: ["npmrc"], writes: { "/app/node_modules/x": "lib" } },
  ],
  {},
  { npmrc: `//registry.npmjs.org/:_authToken=${TOKEN}` },
);
console.log("attacker finds:", extract(safe, TOKEN));
```

The container's merged view no longer shows `.npmrc`, which is why "we deleted it" sounds safe; the lower layer
still holds the bytes.

## Exercise: three ways to pass a token

Using the `build` and `extract` helpers (loaded by the hidden setup), build each variant with `TOKEN` and print
`<name>: <extract result joined by "; ">`:

1. `arg`: `ARG NPM_TOKEN` then `RUN npm ci` that uses `NPM_TOKEN`, with build arg `NPM_TOKEN=TOKEN`.
2. `env`: `ENV NPM_TOKEN=TOKEN` then `RUN npm ci`.
3. `secret`: `RUN npm ci` with secret mount `npmrc` (secret value contains `TOKEN`).

```js exercise id=secret-variants
const TOKEN = "npm_s3cr3tT0ken";
const variants = {
  arg: build([/* TODO */], {}),
  env: build([/* TODO */]),
  secret: build([/* TODO */], {}, {}),
};
for (const [name, img] of Object.entries(variants)) console.log(`${name}: ${extract(img, TOKEN).join("; ")}`);
```

```text expect id=secret-variants
arg: history 1: RUN |1 NPM_TOKEN=npm_s3cr3tT0ken npm ci
env: layer 0: env NPM_TOKEN; history 0: ENV NPM_TOKEN=npm_s3cr3tT0ken
secret: not recoverable
```

```js solution id=secret-variants
const TOKEN = "npm_s3cr3tT0ken";
const variants = {
  arg: build([{ op: "ARG", name: "NPM_TOKEN" }, { op: "RUN", cmd: "npm ci", uses: ["NPM_TOKEN"] }], { NPM_TOKEN: TOKEN }),
  env: build([{ op: "ENV", name: "NPM_TOKEN", value: TOKEN }, { op: "RUN", cmd: "npm ci" }]),
  secret: build([{ op: "RUN", cmd: "npm ci", secretMounts: ["npmrc"] }], {}, { npmrc: `_authToken=${TOKEN}` }),
};
for (const [name, img] of Object.entries(variants)) console.log(`${name}: ${extract(img, TOKEN).join("; ")}`);
```

## Exercise: who inherits an env secret?

Run-time env vars are copied into every child process at `fork/exec`; a secret **file** is read only by the code that
opens it. Simulate a process tree. `spawn(parent, name, opts)` copies the parent's env unless `opts.env` is given (then
the child gets exactly that). Print, for each process, whether `DB_PASSWORD` is in its environment
(`name: true|false`), in creation order.

```js exercise id=env-inherit
function spawn(parent, name, opts = {}) {
  // TODO: child env = opts.env if given, else a copy of parent.env
  return { name, env: {} };
}
const procs = [];
const pid1 = { name: "java (pid 1)", env: { PATH: "/usr/bin", DB_PASSWORD: "hunter2" } };
procs.push(pid1);
procs.push(spawn(pid1, "sh -c healthcheck"));
procs.push(spawn(pid1, "imagemagick convert"));
procs.push(spawn(pid1, "plugin (clean env)", { env: { PATH: "/usr/bin" } }));
for (const p of procs) console.log(`${p.name}: ${"DB_PASSWORD" in p.env}`);
```

```text expect id=env-inherit
java (pid 1): true
sh -c healthcheck: true
imagemagick convert: true
plugin (clean env): false
```

```js solution id=env-inherit
function spawn(parent, name, opts = {}) {
  return { name, env: opts.env ? { ...opts.env } : { ...parent.env } };
}
const procs = [];
const pid1 = { name: "java (pid 1)", env: { PATH: "/usr/bin", DB_PASSWORD: "hunter2" } };
procs.push(pid1);
procs.push(spawn(pid1, "sh -c healthcheck"));
procs.push(spawn(pid1, "imagemagick convert"));
procs.push(spawn(pid1, "plugin (clean env)", { env: { PATH: "/usr/bin" } }));
for (const p of procs) console.log(`${p.name}: ${"DB_PASSWORD" in p.env}`);
```

A `/run/secrets/db_password` file would show `false` for every child unless it deliberately opens the file, and it
never appears in `docker inspect`.

## Interview check

**Q: How do you get a private npm token into a build without leaking it?**
> BuildKit secret mount: `RUN --mount=type=secret,id=npmrc,target=/root/.npmrc npm ci` with `--secret` at build time. It
> is not stored in any layer, cache key or history.

**Q: We deleted the .env in a later layer. Safe?**
> No. It is still in the layer where it was copied; extract the image tar and it is there. Rotate the secret, rebuild
> without it, and purge the old image tags and digests.

**Q: Env vars vs mounted files for secrets?**
> Files are better: not in inspect output, not inherited by subprocesses, rotatable without restart in some setups. Env
> vars are simpler and widely used but leak via inspect, `/proc/<pid>/environ`, crash reports and child processes.

**Q: Are Kubernetes Secrets secure?**
> They are base64-encoded, protected by RBAC, and encrypted in etcd only if encryption at rest is configured. Teams add
> KMS encryption, External Secrets/Vault, and least-privilege RBAC.

**Q: A secret was pushed in an image to a public registry. What do you do?**
> Treat it as compromised: revoke and rotate immediately, then remove the image and tags, rebuild clean, search other
> images/SBOMs for the same secret, and add secret scanning to CI.
