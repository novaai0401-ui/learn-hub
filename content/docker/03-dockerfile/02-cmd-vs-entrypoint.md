---
title: CMD vs ENTRYPOINT, exec vs shell form
description: The full combination table, how docker run arguments and --entrypoint override them, and why shell form breaks signal handling.
minutes: 15
objectives:
  - Resolve the final argv for any CMD/ENTRYPOINT/run-arguments combination
  - Explain why shell form makes /bin/sh PID 1
  - Write an entrypoint script that ends with exec "$@"
---

## Explain it like I'm 10

ENTRYPOINT says which program a container runs. CMD gives default arguments, or a default command. Arguments you type after docker run replace CMD. Writing them in the wrong form can stop the app hearing "please stop" signals.

Think of a music box. ENTRYPOINT is the box itself; it always plays music. CMD is the default song card. Putting in your own card (docker run arguments) changes the song, but it is still the same box. Swapping the box needs --entrypoint.

Tiny example: ENTRYPOINT ["python", "app.py"] and CMD ["--port", "8000"]. docker run img runs python app.py --port 8000. docker run img --port 9000 runs python app.py --port 9000. In shell form, a shell becomes the main process and may not pass the stop signal on to python.

**Words to know**
- **ENTRYPOINT**: the executable the container always runs.
- **CMD**: default arguments, or the default command if there is no ENTRYPOINT.
- **Exec form**: a JSON array, run directly without a shell.
- **Shell form**: a plain string wrapped in /bin/sh -c.
- **argv**: the list of words a program is started with.
- **Signal**: a message from the system, like SIGTERM meaning "please stop".
- **Entrypoint script**: a small script that sets up and then uses exec to hand over to the app.

## The roles

* **ENTRYPOINT**: the executable the container *is*. Overridden only with `docker run --entrypoint`.
* **CMD**: default arguments (or a default command if there is no ENTRYPOINT). Replaced by anything after the image
  name in `docker run image ...`.
* Only the **last** CMD and the last ENTRYPOINT in the final stage count.
* Setting ENTRYPOINT in your Dockerfile **resets** a CMD inherited from the base image.
* `docker run --entrypoint x` also clears the image's CMD.

## Exec vs shell form

```dockerfile
CMD ["node", "server.js"]     # exec form: JSON array, argv passed directly, node is PID 1
CMD node server.js            # shell form: becomes ["/bin/sh", "-c", "node server.js"]
```

Shell form makes `/bin/sh` PID 1. `docker stop` sends SIGTERM to PID 1; `sh` does not forward it, so Node never
hears it and gets SIGKILLed after the 10 s grace period. Exec form must use **double quotes** (it is JSON);
`CMD ['node','server.js']` is silently treated as shell form.

## The combination table (from the Dockerfile reference)

| | No ENTRYPOINT | ENTRYPOINT exec `["ep","a"]` | ENTRYPOINT shell `ep a` |
|---|---|---|---|
| No CMD | error, nothing to run | `ep a` | `/bin/sh -c "ep a"` |
| CMD exec `["c","d"]` | `c d` | `ep a c d` | `/bin/sh -c "ep a"` (CMD ignored) |
| CMD shell `c d` | `/bin/sh -c "c d"` | `ep a /bin/sh -c "c d"` | `/bin/sh -c "ep a"` (CMD ignored) |

## The entrypoint-script pattern

```dockerfile
COPY docker-entrypoint.sh /usr/local/bin/
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "server.js"]
```

```bash
#!/bin/sh
set -e
# runtime setup: render config, wait for nothing heavy, fix nothing as root
if [ -n "$API_URL" ]; then echo "window.__ENV={API_URL:\"$API_URL\"}" > /app/public/env.js; fi
exec "$@"     # replace the shell with CMD, so node becomes PID 1 and receives signals
```

`docker run img node --inspect server.js` now runs the script with your args; `docker run img sh` gives a shell
after setup. Forgetting `exec` leaves the shell as PID 1 again.

## Simulation: argv resolver

```js setup
function toArgv(v) {
  if (v == null) return null;
  return Array.isArray(v) ? { exec: true, argv: v } : { exec: false, argv: ["/bin/sh", "-c", v] };
}
function resolve({ entrypoint, cmd, runArgs = [], runEntrypoint }) {
  // runEntrypoint: --entrypoint value (string, single executable); it clears image CMD
  let ep = toArgv(entrypoint);
  let c = toArgv(cmd);
  if (runEntrypoint !== undefined) { ep = { exec: true, argv: [runEntrypoint] }; c = null; }
  if (runArgs.length) c = { exec: true, argv: runArgs };
  if (ep && !ep.exec) return ep.argv;                // shell-form ENTRYPOINT ignores CMD and args
  const argv = [...(ep ? ep.argv : []), ...(c ? c.argv : [])];
  if (!argv.length) return "error: no command specified";
  return argv;
}
```

```js run
console.log(JSON.stringify(resolve({ cmd: ["node", "server.js"] })));
console.log(JSON.stringify(resolve({ entrypoint: ["docker-entrypoint.sh"], cmd: ["node", "server.js"] })));
console.log(JSON.stringify(resolve({ entrypoint: ["docker-entrypoint.sh"], cmd: ["node", "server.js"], runArgs: ["sh"] })));
console.log(JSON.stringify(resolve({ entrypoint: "java -jar app.jar", cmd: ["--debug"] })));
console.log(JSON.stringify(resolve({ entrypoint: ["java", "-jar", "app.jar"], cmd: "--spring.profiles.active=prod" })));
console.log(JSON.stringify(resolve({ entrypoint: ["tini", "--"], cmd: ["node", "a.js"], runEntrypoint: "sh" })));
```

Simplified: ignores base-image inheritance (an ENTRYPOINT set in your Dockerfile would reset an inherited CMD) and
treats `--entrypoint` as a single executable, which matches Docker.

## Exercise: which argv runs?

A Spring Boot image has `ENTRYPOINT ["java","-jar","/app.jar"]` and `CMD ["--server.port=8080"]`. Using
`resolve`, print the argv (as JSON) for: no run args; `docker run img --server.port=9090`; and
`docker run --entrypoint sh img`.

```js exercise id=argv-spring
const image = { entrypoint: ["java", "-jar", "/app.jar"], cmd: ["--server.port=8080"] };
// TODO: three console.log(JSON.stringify(resolve({...})))
```

```text expect id=argv-spring
["java","-jar","/app.jar","--server.port=8080"]
["java","-jar","/app.jar","--server.port=9090"]
["sh"]
```

```js solution id=argv-spring
const image = { entrypoint: ["java", "-jar", "/app.jar"], cmd: ["--server.port=8080"] };
console.log(JSON.stringify(resolve({ ...image })));
console.log(JSON.stringify(resolve({ ...image, runArgs: ["--server.port=9090"] })));
console.log(JSON.stringify(resolve({ ...image, runEntrypoint: "sh" })));
```

## Exercise: who is PID 1?

For each Dockerfile config, print the program that becomes PID 1 (the first argv element), one per line.

```js exercise id=pid1-who
const configs = [
  { cmd: "npm start" },
  { cmd: ["npm", "start"] },
  { entrypoint: ["tini", "--"], cmd: ["node", "server.js"] },
  { entrypoint: "node server.js" },
];
// TODO
```

```text expect id=pid1-who
/bin/sh
npm
tini
/bin/sh
```

```js solution id=pid1-who
const configs = [
  { cmd: "npm start" },
  { cmd: ["npm", "start"] },
  { entrypoint: ["tini", "--"], cmd: ["node", "server.js"] },
  { entrypoint: "node server.js" },
];
for (const c of configs) console.log(resolve(c)[0]);
```

`npm` as PID 1 is still a problem: npm historically did not reliably forward SIGTERM to the child and it adds a process. Run `node` directly.

## Interview check

**Q: CMD vs ENTRYPOINT?**
> ENTRYPOINT is the fixed executable; CMD supplies default arguments (or the default command when there is no
> ENTRYPOINT). Run-time arguments replace CMD; only `--entrypoint` replaces ENTRYPOINT, and it also clears CMD.

**Q: What does `ENTRYPOINT ["java","-jar","app.jar"]` + `CMD "--debug"` (shell form) produce?**
> `java -jar app.jar /bin/sh -c --debug`. Shell-form CMD is wrapped in `/bin/sh -c` and appended. Mixing forms is a bug;
> always use exec form for both.

**Q: Why does shell form break graceful shutdown?**
> `/bin/sh -c` becomes PID 1 and does not forward SIGTERM to its child. The app never starts shutdown and is SIGKILLed
> at the end of the grace period, dropping in-flight requests.

**Q: Why end an entrypoint script with `exec "$@"`?**
> `exec` replaces the shell process with the CMD, so the app becomes PID 1, receives signals directly and its exit code
> is the container's exit code.

**Q: How do you get a shell in an image whose ENTRYPOINT is an app binary?**
> `docker run --rm -it --entrypoint sh image` (if a shell exists), or for distroless use the `:debug` variant or
> `docker debug` / `kubectl debug` with an ephemeral container.
