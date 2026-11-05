---
title: "Modern built-ins: node: specifiers, --env-file, --watch, type stripping, the permission model and SEA"
description: The runtime features added in Node 18-24 that a senior is expected to know in detail, with exact semantics, limits and versions.
minutes: 16
objectives:
  - "Explain why the node: prefix matters and which modules exist only with it"
  - Use --env-file and process.loadEnvFile and know their parsing rules and limits
  - Run TypeScript with type stripping and name what it rejects
  - Lock a process down with --permission and explain what it does not protect
  - Describe single executable applications and when to use them
---

## Explain it like I'm 10

Recent Node versions added many features that seniors should know. A node: prefix clearly marks built-in modules. Node can read .env files itself, restart on file changes, run TypeScript by stripping the types, limit what a program may access, and even bundle an app into a single executable file.

Think of a new kitchen that comes with a built-in timer, a fridge that reads the shopping list, and safety locks on cupboards, so you no longer need to buy those separately.

Example: node --env-file=.env app.js loads PORT=3000 into process.env, but a value already set by the real environment wins. Start a script with --permission and no --allow-fs-write, and writing to disk throws ERR_ACCESS_DENIED. Where the picture stops working: the cupboard locks are not a real safe. In Node 24 the network is not locked at all, so a bad package could still send your secrets away.

**Words to know**
- **node: specifier**: a prefix like node:fs that always means the built-in module.
- **--env-file**: a flag that loads environment variables from a file.
- **--watch**: restarts the program when files change.
- **Type stripping**: removing TypeScript type annotations so Node can run the file; it does not type-check.
- **Permission model**: flags that restrict file system, child process or worker access.
- **SEA (single executable application)**: an app packed with Node into one executable.

The previous lesson listed these features in a table. Interviewers ask follow-ups: "what does `--env-file` do with `${VAR}`?", "does the permission model stop a malicious dependency?", "why does `node app.ts` reject my enum?". This lesson answers those. Every claim below was checked against Node 24.

## The `node:` protocol

`import fs from "node:fs"` and `require("node:fs")` always load the built-in module. Without the prefix, a bare `fs` is resolved as a built-in first too, but:

* the prefix cannot be shadowed by a package called `fs` in `node_modules`, and readers and tools (bundlers, linters) see at once that it is a core module;
* some newer modules exist **only** with the prefix: `node:test`, `node:sqlite`, `node:sea`, `node:test/reporters`. `require("sqlite")` throws `MODULE_NOT_FOUND`.
* `require("module").builtinModules` lists the built-ins. Lint rule `unicorn/prefer-node-protocol` enforces the prefix.

## `.env` files

```bash
node --env-file=.env server.js                 # 20.6+; repeatable, later files win
node --env-file-if-exists=.env.local server.js # 22.9+; no error when missing
```

```js
process.loadEnvFile();          // 21.7+ / 20.12+: loads ./.env into process.env
process.loadEnvFile(".env.test");
```

Parsing rules (Node 24, checked):

| Line in `.env` | `process.env` value |
|---|---|
| `A=1` | `"1"` |
| `# comment` | ignored |
| `B="two words"` | `"two words"` |
| `C='single' # trailing` | `"single"` (comment after a quoted value is dropped) |
| `export D=4` | `"4"` (the `export` prefix is allowed) |
| `E="multi\nline"` (double quotes) | newline expanded |
| `F=${A}` | `"${A}"`: **no variable expansion**, unlike `dotenv-expand` |

Variables already set in the real environment **win** over the file. That is the right default: a Kubernetes-injected `DATABASE_URL` must not be overridden by a stray `.env` baked into an image. Production should not use a `.env` file at all; it is a developer convenience.

## `--watch`

`node --watch server.js` restarts the process when the entry file or anything it imported changes (18.11, stable in 22). `--watch-path=./src` watches a directory instead; `--watch-preserve-output` keeps the console. It replaces nodemon for most projects, but is for development only.

## Running TypeScript: type stripping

* 22.6: `--experimental-strip-types`. 23.6 and 22.18: **on by default**. Marked stable in 25.2 and backported as stable to 24.12; `--no-strip-types` turns it off.
* Node replaces annotations with whitespace (so line and column numbers stay correct, no source maps needed) and runs the result. It **does not type check** and ignores `tsconfig.json` (`paths`, `target`, decorators metadata...).
* It rejects TypeScript syntax that needs code generation, with `ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX`: `enum`, `namespace` with values, constructor parameter properties (`constructor(private x: number)`), `import x = require()`. Real Node 24 output for an enum: `SyntaxError [ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX]: TypeScript enum is not supported in strip-only mode`. `--experimental-transform-types` allows them.
* Set `"erasableSyntaxOnly": true` (TypeScript 5.8+) and `"verbatimModuleSyntax": true` so `tsc` flags these before Node does. Import types with `import type`. Relative imports need the real extension (`./util.ts`).
* Files under `node_modules` are never stripped: publish JavaScript.

Consequences for frameworks: NestJS and TypeORM rely on `emitDecoratorMetadata`, which stripping cannot provide; keep `tsc`/SWC for them.

## The permission model

```bash
node --permission \
     --allow-fs-read=/app/ --allow-fs-read=/etc/app/config.json \
     --allow-fs-write=/tmp/ \
     server.js
```

* `--permission` (experimental in 20, stable in 23.5 and backported to 22.13) switches to **deny by default** for: file system reads and writes, `child_process`, `worker_threads`, native addons, WASI and the inspector. Grant them with `--allow-fs-read`, `--allow-fs-write`, `--allow-child-process`, `--allow-worker`, `--allow-addons`, `--allow-wasi`, `--allow-inspector`. A trailing `*` grants a whole directory tree.
* The entry file itself must be readable, so grant its directory.
* A denied operation throws `ERR_ACCESS_DENIED` with `err.permission` (`FileSystemRead`, `ChildProcess`...) and `err.resource`.
* At runtime `process.permission.has("fs.read", "/etc/passwd")` asks the question without throwing.
* **Network is not restricted** in Node 24 (`--allow-net` was added in the 25.x Current line). So it does not stop a compromised dependency from exfiltrating your env vars over HTTPS.
* The docs are explicit that it is not a sandbox against malicious code: it is a seat belt that limits the blast radius of bugs and some supply-chain attacks. Symlinks into allowed directories, already-open file descriptors and modules such as `node:sqlite` can bypass the fs checks. Deno's model, which covers network and env, goes further.

Real Node 24 run, with read access to only `p.cjs` and `data/*`:

```text
process.permission.has("fs.read", "data/a.txt")  -> true
process.permission.has("fs.read", "secret.txt")  -> false
fs.readFileSync("secret.txt")                    -> ERR_ACCESS_DENIED FileSystemRead
child_process.execSync("echo")                   -> ERR_ACCESS_DENIED ChildProcess
```

The check itself is a prefix match over the granted paths, which the model below reproduces (simplified: POSIX paths, no symlink resolution, and only the trailing-`*` wildcard form).

```js run
function makePermissions({ read = [], write = [], childProcess = false }) {
  const norm = (p) => p.endsWith("*") ? { dir: p.slice(0, -1).replace(/\/$/, "") + "/", tree: true } : { exact: p };
  const rules = { "fs.read": read.map(norm), "fs.write": write.map(norm) };
  return {
    has(scope, resource) {
      if (scope === "child") return childProcess;
      return (rules[scope] ?? []).some(r => r.tree ? (resource + "/").startsWith(r.dir) : resource === r.exact);
    },
  };
}
const perm = makePermissions({ read: ["/app/*", "/etc/app/config.json"], write: ["/tmp/*"] });
for (const [scope, res] of [["fs.read", "/app/dist/server.js"], ["fs.read", "/app"], ["fs.read", "/etc/passwd"],
  ["fs.read", "/etc/app/config.json"], ["fs.write", "/app/dist/server.js"], ["fs.write", "/tmp/upload-1"], ["child", ""]])
  console.log(`${scope.padEnd(8)} ${(res || "-").padEnd(22)} ${perm.has(scope, res) ? "allowed" : "ERR_ACCESS_DENIED"}`);
```

```js exercise id=env-file-parse
// Implement parseEnv(text, existing) with Node's --env-file rules from the table above:
// skip blank lines and # comments, allow an "export " prefix, strip matching single or
// double quotes, expand \n only inside double quotes, drop " # comment" after an UNQUOTED
// value, never expand ${VAR}, and never override keys already present in `existing`.
// Return the merged environment as an object. Print it with JSON.stringify.
function parseEnv(text, existing) {
  const env = { ...existing };
  // TODO
  return env;
}
const file = [
  "# local dev",
  "PORT=3000",
  'GREETING="hello\\nworld"',
  "NAME='Ada Lovelace'",
  "export LOG_LEVEL=debug # noisy",
  "URL=${HOST}/api",
  "DATABASE_URL=postgres://localhost/dev",
  "",
].join("\n");
console.log(JSON.stringify(parseEnv(file, { DATABASE_URL: "postgres://k8s-secret/prod" })));
```

```text expect id=env-file-parse
{"DATABASE_URL":"postgres://k8s-secret/prod","PORT":"3000","GREETING":"hello\nworld","NAME":"Ada Lovelace","LOG_LEVEL":"debug","URL":"${HOST}/api"}
```

```js solution id=env-file-parse
function parseEnv(text, existing) {
  const env = { ...existing };
  for (let line of text.split("\n")) {
    line = line.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("export ")) line = line.slice(7);
    const eq = line.indexOf("=");
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    const q = value[0];
    if ((q === '"' || q === "'") && value.indexOf(q, 1) > 0) {
      value = value.slice(1, value.indexOf(q, 1));
      if (q === '"') value = value.replaceAll("\\n", "\n");
    } else {
      const hash = value.indexOf(" #");
      if (hash >= 0) value = value.slice(0, hash).trim();
    }
    if (!(key in env)) env[key] = value;          // the real environment wins
  }
  return env;
}
const file = [
  "# local dev",
  "PORT=3000",
  'GREETING="hello\\nworld"',
  "NAME='Ada Lovelace'",
  "export LOG_LEVEL=debug # noisy",
  "URL=${HOST}/api",
  "DATABASE_URL=postgres://localhost/dev",
  "",
].join("\n");
console.log(JSON.stringify(parseEnv(file, { DATABASE_URL: "postgres://k8s-secret/prod" })));
```

```js exercise id=permission-check
// Using makePermissions from the run cell (copied here), find the SMALLEST set of grants
// for a service that reads /srv/app/**, reads /etc/ssl/certs/ca.pem, writes /var/cache/app/**
// and spawns no processes. Print each check as "<scope> <path> <allowed|denied>". Expected:
// fs.read /srv/app/dist/index.js allowed
// fs.read /etc/ssl/certs/ca.pem allowed
// fs.read /etc/ssl/certs/other.pem denied
// fs.write /var/cache/app/x.json allowed
// fs.write /srv/app/dist/index.js denied
// child - denied
function makePermissions({ read = [], write = [], childProcess = false }) {
  const norm = (p) => p.endsWith("*") ? { dir: p.slice(0, -1).replace(/\/$/, "") + "/", tree: true } : { exact: p };
  const rules = { "fs.read": read.map(norm), "fs.write": write.map(norm) };
  return { has(scope, resource) {
    if (scope === "child") return childProcess;
    return (rules[scope] ?? []).some(r => r.tree ? (resource + "/").startsWith(r.dir) : resource === r.exact);
  } };
}
const perm = makePermissions({ read: ["/*"], write: ["/*"], childProcess: true });   // TODO: tighten
const checks = [["fs.read", "/srv/app/dist/index.js"], ["fs.read", "/etc/ssl/certs/ca.pem"], ["fs.read", "/etc/ssl/certs/other.pem"],
  ["fs.write", "/var/cache/app/x.json"], ["fs.write", "/srv/app/dist/index.js"], ["child", "-"]];
for (const [s, p] of checks) console.log(`${s} ${p} ${perm.has(s, p) ? "allowed" : "denied"}`);
```

```text expect id=permission-check
fs.read /srv/app/dist/index.js allowed
fs.read /etc/ssl/certs/ca.pem allowed
fs.read /etc/ssl/certs/other.pem denied
fs.write /var/cache/app/x.json allowed
fs.write /srv/app/dist/index.js denied
child - denied
```

```js solution id=permission-check
function makePermissions({ read = [], write = [], childProcess = false }) {
  const norm = (p) => p.endsWith("*") ? { dir: p.slice(0, -1).replace(/\/$/, "") + "/", tree: true } : { exact: p };
  const rules = { "fs.read": read.map(norm), "fs.write": write.map(norm) };
  return { has(scope, resource) {
    if (scope === "child") return childProcess;
    return (rules[scope] ?? []).some(r => r.tree ? (resource + "/").startsWith(r.dir) : resource === r.exact);
  } };
}
const perm = makePermissions({ read: ["/srv/app/*", "/etc/ssl/certs/ca.pem"], write: ["/var/cache/app/*"] });
const checks = [["fs.read", "/srv/app/dist/index.js"], ["fs.read", "/etc/ssl/certs/ca.pem"], ["fs.read", "/etc/ssl/certs/other.pem"],
  ["fs.write", "/var/cache/app/x.json"], ["fs.write", "/srv/app/dist/index.js"], ["child", "-"]];
for (const [s, p] of checks) console.log(`${s} ${p} ${perm.has(s, p) ? "allowed" : "denied"}`);
```

## Single executable applications (SEA)

A SEA is one binary containing the Node runtime plus your bundled script, so a CLI or agent can ship without "install Node first".

```bash
npx esbuild cli.ts --bundle --platform=node --outfile=dist/cli.cjs   # SEA takes ONE CommonJS file
echo '{ "main": "dist/cli.cjs", "output": "sea-prep.blob", "disableExperimentalSEAWarning": true }' > sea-config.json
node --experimental-sea-config sea-config.json                       # writes the blob
cp $(command -v node) mycli                                          # copy the node binary
npx postject mycli NODE_SEA_BLOB sea-prep.blob --sentinel-fuse NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2
```

Know the limits: still Stability 1 (active development), the binary is the size of `node` (~100 MB), you must bundle first, native addons need extra work, and macOS/Windows binaries must be re-signed after injection. `require("node:sea").isSea()` and `getAsset()` read embedded assets. Many teams still prefer a container image; SEA fits CLIs and on-host agents. Bun and Deno have the same feature (`bun build --compile`, `deno compile`).

## Interview check

**Q: Why use `node:fs` instead of `fs`?**
> The prefix always resolves to the built-in and cannot be hijacked by a package of the same name; it documents intent; and modules such as `node:test`, `node:sqlite` and `node:sea` are only reachable with it.

**Q: Does `--env-file` override variables already set by Kubernetes? Does it expand `${VAR}`?**
> No to both. Existing environment variables win, and values are taken literally (no interpolation, unlike dotenv-expand). It supports quotes, `export` prefixes and `\n` in double-quoted values. It is meant for local development; production config comes from the platform.

**Q: `node app.ts` fails on an enum. Why, and what do you do?**
> Type stripping only erases annotations; enums need generated code, so Node throws `ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX`. Replace the enum with a `const` object plus a union type, or use `--experimental-transform-types`. Enable `erasableSyntaxOnly` in tsconfig, and keep `tsc --noEmit` in CI because Node does no type checking.

**Q: Would `--permission` have stopped a malicious postinstall-style dependency stealing secrets?**
> Only partly. It blocks file reads and writes outside the allow-list, spawning processes, workers and addons, but in Node 24 it does not restrict the network, it does not cover install scripts (those run under npm, not your process) and the docs say it is not a sandbox against malicious code. Use it as defence in depth with lockfiles, install-script policies, egress network policies and least-privilege containers.

**Q: When would you ship a single executable application?**
> For CLIs or agents installed on machines without Node, where one file is easier to distribute. Bundle to one CommonJS file, build the blob, inject it with postject and re-sign. For services, a container image is simpler and the norm.
