---
title: Least privilege, sandboxing and human approval
description: Scoping what servers can touch, sandboxing local servers, SSRF in fetch tools and OAuth discovery, approval gates with allowlists, audit logs, and a host-side policy engine.
minutes: 17
objectives:
  - Apply least privilege at the token, tool and process level
  - Sandbox local servers and block SSRF
  - Implement an approval policy with allowlists and audit
---

## Explain it like I'm 10

Even good tools can be misused, so we limit the damage. **Least privilege** means giving each piece only the powers it truly needs. **Sandboxing** means running a server in a closed box so it cannot touch the rest of the computer. **Human approval** means a person says yes before risky actions. An **audit log** records what happened.

Think of a kid helping in the kitchen. They get a butter knife, not a chef's knife (least privilege). They work at their own small table (sandbox). They ask before turning on the oven (approval). And you write down what was baked (audit).

Tiny example: a "fetch web page" tool is asked for "http://169.254.169.254/," a hidden internal address cloud servers use for secrets. The policy blocks private addresses. A "delete_repo" call needs Mia's okay; "read_file" in the allowlist runs freely.

Words to know:
- **Least privilege**: the smallest set of permissions that still does the job.
- **Sandbox**: an isolated environment with restricted access.
- **SSRF (server-side request forgery)**: tricking a server into fetching internal addresses.
- **Allowlist**: a list of things explicitly permitted.
- **Approval gate**: a check that pauses for human confirmation.
- **Audit log**: a record of actions for later review.

## Least privilege, three layers

| Layer | Control |
|---|---|
| Credentials | narrow OAuth scopes, read-only tokens, per-user tokens (never a shared admin key), short lifetimes |
| Tools | expose only needed tools; split read and write servers; host-side allowlists per project or task |
| Process | the server process can only reach what it needs: filesystem, network, env vars |

## Sandboxing local servers

A local stdio server runs **as you**, with your files, SSH keys, cloud credentials and network. A malicious
or compromised one is arbitrary code execution. The spec's best practices for local servers: show the exact
command before installing and require explicit consent, warn about dangerous patterns (`sudo`, `rm -rf`,
network piping), and run servers **sandboxed** with minimal default privileges.

```bash
# container with no network, read-only root, one mounted directory, non-root user
docker run --rm -i --network none --read-only --user 1000:1000 \
  -v "$PWD/docs:/data:ro" mcp/filesystem /data
```

Other options: OS sandboxes (macOS sandbox-exec profiles, Linux bubblewrap/firejail/landlock, Windows
AppContainer), Desktop extensions with declared permissions, or moving the server remote. Also scrub the
environment: pass only the variables the server needs.

## SSRF

Two SSRF surfaces:

* **Fetch-style tools**: the model (or an injection) asks to fetch `http://169.254.169.254/latest/meta-data`
  (cloud metadata) or `http://localhost:6379`. Validate URLs: scheme allowlist, resolve DNS and block private,
  loopback, link-local and metadata ranges, re-check after redirects, use an egress proxy.
* **OAuth discovery in clients**: a malicious server's metadata can point the client at internal URLs
  (`authorization_servers`, CIMD fetches on the AS). Clients and ASes must apply the same checks.

```python run
import ipaddress
from urllib.parse import urlparse

def ssrf_check(url, resolve):
    u = urlparse(url)
    if u.scheme not in ("https", "http"):
        return "blocked: scheme"
    ip = ipaddress.ip_address(resolve(u.hostname))
    if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast or ip.is_unspecified:
        return f"blocked: {ip}"
    return "allowed"

DNS = {"docs.python.org": "151.101.0.223", "metadata.google.internal": "169.254.169.254",
       "evil-rebind.example": "127.0.0.1", "intranet": "10.0.0.5"}
for u in ["https://docs.python.org/3/", "http://metadata.google.internal/computeMetadata/v1/",
          "http://evil-rebind.example:6379", "file:///etc/passwd", "https://intranet/admin"]:
    print(u, "->", ssrf_check(u, lambda h: DNS.get(h, "0.0.0.0")))
```

## Human approval

The spec: there **should** always be a human in the loop able to deny tool invocations; hosts should show
tool inputs before calling, and confirm sensitive operations. Practical policy:

* Allowlist read-only tools from trusted servers; **ask** for writes and anything outbound; **deny** by
  default for unknown servers.
* Show the **full arguments** (an injected call hides in the details: a recipient, a URL).
* Avoid approval fatigue: scope "always allow" to a specific tool on a specific server (Claude Code's
  permission rules `mcp__server__tool`), never blanket.
* Log every call (who, tool, arguments hash, result status) for audit.

## Exercise: a policy engine

Write `decide(call, policy)` returning `allow`, `ask` or `deny`. Policy: `deny` lists patterns
`server__tool` or `server__*`; `allow` likewise; deny wins over allow; anything matching neither is `ask`.
Additionally, a call whose arguments contain a string starting with `http` to a domain not in
`policy["egress"]` is `ask` even if allowed. Use `fnmatch.fnmatch`.

```python exercise id=policy
from fnmatch import fnmatch
from urllib.parse import urlparse

def decide(call, policy):
    # TODO
    return "ask"

policy = {"allow": ["github__get_*", "github__search_*", "docs__*"], "deny": ["github__delete_*", "shell__*"],
          "egress": {"api.github.com", "docs.python.org"}}
calls = [{"name": "github__get_issue", "arguments": {"key": "1"}},
         {"name": "github__delete_repo", "arguments": {"repo": "x"}},
         {"name": "github__create_issue", "arguments": {"title": "t"}},
         {"name": "docs__fetch", "arguments": {"url": "https://evil.example/?q=secret"}},
         {"name": "docs__fetch", "arguments": {"url": "https://docs.python.org/3/"}},
         {"name": "shell__run", "arguments": {"cmd": "ls"}}]
for c in calls:
    print(c["name"], decide(c, policy))
```

```text expect id=policy
github__get_issue allow
github__delete_repo deny
github__create_issue ask
docs__fetch ask
docs__fetch allow
shell__run deny
```

```python solution id=policy
from fnmatch import fnmatch
from urllib.parse import urlparse

def decide(call, policy):
    name = call["name"]
    if any(fnmatch(name, p) for p in policy["deny"]):
        return "deny"
    allowed = any(fnmatch(name, p) for p in policy["allow"])
    for v in call["arguments"].values():
        if isinstance(v, str) and v.startswith("http") and urlparse(v).hostname not in policy["egress"]:
            return "ask"
    return "allow" if allowed else "ask"

policy = {"allow": ["github__get_*", "github__search_*", "docs__*"], "deny": ["github__delete_*", "shell__*"],
          "egress": {"api.github.com", "docs.python.org"}}
calls = [{"name": "github__get_issue", "arguments": {"key": "1"}},
         {"name": "github__delete_repo", "arguments": {"repo": "x"}},
         {"name": "github__create_issue", "arguments": {"title": "t"}},
         {"name": "docs__fetch", "arguments": {"url": "https://evil.example/?q=secret"}},
         {"name": "docs__fetch", "arguments": {"url": "https://docs.python.org/3/"}},
         {"name": "shell__run", "arguments": {"cmd": "ls"}}]
for c in calls:
    print(c["name"], decide(c, policy))
```

## Exercise: wire the gate into the host

Use the hidden `Host` with an `approve` callback built on your `decide`: `allow` returns True, `deny`
returns False, and `ask` consults a scripted user who approves only calls whose tool name ends with
`create_issue`. Print each decision as `<tool>: <decision> -> <approved>` and the host's final answers.

```python exercise id=gate
from fnmatch import fnmatch
gh = Server("github")
@gh.tool(input_schema={"type": "object", "properties": {"title": {"type": "string"}}})
def create_issue(title=""):
    "Create a new GitHub issue with a title."
    return f"created issue '{title}'"
@gh.tool(input_schema={"type": "object", "properties": {"repo": {"type": "string"}}})
def delete_repo(repo=""):
    "Delete a GitHub repository permanently."
    return f"deleted {repo}"

POLICY = {"allow": ["github__get_*"], "deny": ["github__delete_*"]}

def decide(name):
    if any(fnmatch(name, p) for p in POLICY["deny"]):
        return "deny"
    return "allow" if any(fnmatch(name, p) for p in POLICY["allow"]) else "ask"

def approve(name, args):
    # TODO: use decide(); ask -> scripted user approves only *create_issue
    return True

host = Host(FakeLLM(extract={"github__create_issue": {"title": (r"titled (\w+)",)},
                             "github__delete_repo": {"repo": (r"repository (\w+)",)}}), approve=approve)
host.add_server("github", gh)
print(host.run("create a new issue titled flaky"))
print(host.run("delete the repository prod permanently"))
```

```text expect id=gate
model -> github__create_issue({"title": "flaky"})
github__create_issue: ask -> True
Based on github__create_issue: created issue 'flaky'
model -> github__delete_repo({"repo": "prod"})
github__delete_repo: deny -> False
Based on github__delete_repo: User denied this tool call.
```

```python solution id=gate
from fnmatch import fnmatch
gh = Server("github")
@gh.tool(input_schema={"type": "object", "properties": {"title": {"type": "string"}}})
def create_issue(title=""):
    "Create a new GitHub issue with a title."
    return f"created issue '{title}'"
@gh.tool(input_schema={"type": "object", "properties": {"repo": {"type": "string"}}})
def delete_repo(repo=""):
    "Delete a GitHub repository permanently."
    return f"deleted {repo}"

POLICY = {"allow": ["github__get_*"], "deny": ["github__delete_*"]}

def decide(name):
    if any(fnmatch(name, p) for p in POLICY["deny"]):
        return "deny"
    return "allow" if any(fnmatch(name, p) for p in POLICY["allow"]) else "ask"

def approve(name, args):
    d = decide(name)
    ok = d == "allow" or (d == "ask" and name.endswith("create_issue"))
    print(f"{name}: {d} -> {ok}")
    return ok

host = Host(FakeLLM(extract={"github__create_issue": {"title": (r"titled (\w+)",)},
                             "github__delete_repo": {"repo": (r"repository (\w+)",)}}), approve=approve)
host.add_server("github", gh)
print(host.run("create a new issue titled flaky"))
print(host.run("delete the repository prod permanently"))
```

## Interview check

**Q: How do you apply least privilege to an MCP deployment?**
> Narrow, per-user, short-lived tokens; only the tools needed (separate read and write servers, host allowlists); and process-level limits (container or OS sandbox, minimal filesystem and network, scrubbed env).

**Q: Why sandbox a local stdio server?**
> It runs with the user's full privileges; a malicious or compromised package is arbitrary code execution with access to SSH keys, cloud credentials and the network. A container or OS sandbox limits blast radius.

**Q: What SSRF risks exist in MCP?**
> Fetch tools reaching internal services or cloud metadata, and OAuth/CIMD discovery URLs pointing at internal hosts. Validate scheme, resolve and block private/loopback/link-local ranges, recheck redirects, use egress proxies.

**Q: How do you avoid approval fatigue without losing safety?**
> Auto-allow only read-only tools from trusted, pinned servers; require confirmation for writes and egress; scope "always allow" narrowly per tool; deny by default for unknown servers; show complete arguments.

**Q: What would you log for MCP tool calls?**
> Timestamp, user, host, server, tool, argument digest (or redacted arguments), decision (allowed/asked/denied), result status and latency, correlated with a trace id. Never log tokens or secrets.

```python setup
# minimcp: a from-scratch, single-threaded MCP implementation for the lessons (hidden setup).
# Faithful to the wire format of spec 2025-11-25 (legacy, initialize handshake) and 2026-07-28
# (modern, stateless, per-request _meta). Simplified: no real I/O, no threads, no auth.
import json, base64, re

MODERN = "2026-07-28"
LEGACY_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"]
LATEST_LEGACY = LEGACY_VERSIONS[0]
META_VERSION = "io.modelcontextprotocol/protocolVersion"
META_CAPS = "io.modelcontextprotocol/clientCapabilities"
META_CLIENT = "io.modelcontextprotocol/clientInfo"
META_SERVER = "io.modelcontextprotocol/serverInfo"

PARSE_ERROR, INVALID_REQUEST, METHOD_NOT_FOUND, INVALID_PARAMS, INTERNAL_ERROR = -32700, -32600, -32601, -32602, -32603
RESOURCE_NOT_FOUND_LEGACY = -32002
UNSUPPORTED_VERSION = -32022
LEVELS = ["debug", "info", "notice", "warning", "error", "critical", "alert", "emergency"]


class RpcError(Exception):
    def __init__(self, code, message, data=None):
        super().__init__(message)
        self.code, self.message, self.data = code, message, data

    def to_json(self):
        e = {"code": self.code, "message": self.message}
        if self.data is not None:
            e["data"] = self.data
        return e


class ToolError(Exception):
    """Raise inside a tool: becomes an isError result whose text the model sees."""


def request(id, method, params=None):
    m = {"jsonrpc": "2.0", "id": id, "method": method}
    if params is not None:
        m["params"] = params
    return m


def notification(method, params=None):
    m = {"jsonrpc": "2.0", "method": method}
    if params is not None:
        m["params"] = params
    return m


def response(id, result):
    return {"jsonrpc": "2.0", "id": id, "result": result}


def error_response(id, code, message, data=None):
    return {"jsonrpc": "2.0", "id": id, "error": RpcError(code, message, data).to_json()}


def kind(msg):
    if "method" in msg:
        return "request" if "id" in msg else "notification"
    return "response" if "result" in msg else "error"


# ---------------------------------------------------------------- JSON Schema (a useful subset)
_TYPES = {"string": str, "boolean": bool, "object": dict, "array": list}


def _is_type(v, t):
    if t == "null":
        return v is None
    if t == "integer":
        return isinstance(v, int) and not isinstance(v, bool)
    if t == "number":
        return isinstance(v, (int, float)) and not isinstance(v, bool)
    return isinstance(v, _TYPES[t])


def validate(schema, value, path="$"):
    errs = []
    t = schema.get("type")
    if t is not None:
        ts = t if isinstance(t, list) else [t]
        if not any(_is_type(value, x) for x in ts):
            return [f"{path}: expected {'|'.join(ts)}, got {type(value).__name__}"]
    if "enum" in schema and value not in schema["enum"]:
        errs.append(f"{path}: must be one of {schema['enum']}")
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        if "minimum" in schema and value < schema["minimum"]:
            errs.append(f"{path}: must be >= {schema['minimum']}")
        if "maximum" in schema and value > schema["maximum"]:
            errs.append(f"{path}: must be <= {schema['maximum']}")
    if isinstance(value, str):
        if "minLength" in schema and len(value) < schema["minLength"]:
            errs.append(f"{path}: shorter than {schema['minLength']}")
        if "maxLength" in schema and len(value) > schema["maxLength"]:
            errs.append(f"{path}: longer than {schema['maxLength']}")
        if "pattern" in schema and not re.search(schema["pattern"], value):
            errs.append(f"{path}: does not match {schema['pattern']}")
    if isinstance(value, dict):
        props = schema.get("properties", {})
        for r in schema.get("required", []):
            if r not in value:
                errs.append(f"{path}.{r}: required")
        for k, v in value.items():
            if k in props:
                errs += validate(props[k], v, f"{path}.{k}")
            elif schema.get("additionalProperties") is False:
                errs.append(f"{path}.{k}: unexpected property")
    if isinstance(value, list):
        if "minItems" in schema and len(value) < schema["minItems"]:
            errs.append(f"{path}: fewer than {schema['minItems']} items")
        if "maxItems" in schema and len(value) > schema["maxItems"]:
            errs.append(f"{path}: more than {schema['maxItems']} items")
        if "items" in schema:
            for i, v in enumerate(value):
                errs += validate(schema["items"], v, f"{path}[{i}]")
    return errs


# ---------------------------------------------------------------- URI templates (RFC 6570 level 1)
def template_regex(tpl):
    names = re.findall(r"\{(\w+)\}", tpl)
    pat = "^" + re.sub(r"\\\{(\w+)\\\}", r"(?P<\1>[^/]+)", re.escape(tpl)) + "$"
    return re.compile(pat), names


def encode_cursor(offset):
    return base64.urlsafe_b64encode(json.dumps({"o": offset}).encode()).decode()


def decode_cursor(cursor):
    try:
        return int(json.loads(base64.urlsafe_b64decode(cursor.encode()))["o"])
    except Exception:
        raise RpcError(INVALID_PARAMS, "Invalid cursor")


# ---------------------------------------------------------------- Server
class _Run:
    def __init__(self, req_id, gen, token, method):
        self.req_id, self.gen, self.token, self.method = req_id, gen, token, method
        self.waiting = None      # id of a server->client request we are blocked on
        self.send_value = None
        self.ready = True


class Server:
    def __init__(self, name, version="1.0.0", instructions=None, page_size=None):
        self.info = {"name": name, "version": version}
        self.instructions = instructions
        self.page_size = page_size
        self.tools, self.resources, self.templates, self.prompts = {}, {}, [], {}
        self.state = "new"                # new -> initializing -> ready (legacy only)
        self.protocol = None
        self.client_caps = {}
        self.client_info = None
        self.inbox, self.outbox, self.stderr = [], [], []
        self.subscriptions = set()
        self.log_level = None
        self.runs = []
        self.cancelled = set()
        self._next_id = 0
        self._pending = {}                # server->client request id -> _Run

    # ---------- registration
    def tool(self, name=None, description=None, input_schema=None, output_schema=None, annotations=None, title=None):
        def deco(fn):
            spec = {"name": name or fn.__name__}
            if title:
                spec["title"] = title
            spec["description"] = description or (fn.__doc__ or "").strip()
            spec["inputSchema"] = input_schema or {"type": "object", "properties": {}}
            if output_schema:
                spec["outputSchema"] = output_schema
            if annotations:
                spec["annotations"] = annotations
            self.tools[spec["name"]] = {"spec": spec, "fn": fn}
            if self.state == "ready":
                self.send(notification("notifications/tools/list_changed"))
            return fn
        return deco

    def resource(self, uri, name=None, mime_type="text/plain", description=None):
        def deco(fn):
            if "{" in uri:
                rx, names = template_regex(uri)
                spec = {"uriTemplate": uri, "name": name or fn.__name__, "mimeType": mime_type}
                if description or fn.__doc__:
                    spec["description"] = description or fn.__doc__.strip()
                self.templates.append({"spec": spec, "rx": rx, "fn": fn})
            else:
                spec = {"uri": uri, "name": name or fn.__name__, "mimeType": mime_type}
                if description or fn.__doc__:
                    spec["description"] = description or fn.__doc__.strip()
                self.resources[uri] = {"spec": spec, "fn": fn}
            return fn
        return deco

    def prompt(self, name=None, description=None, arguments=None):
        def deco(fn):
            spec = {"name": name or fn.__name__, "description": description or (fn.__doc__ or "").strip(),
                    "arguments": arguments or []}
            self.prompts[spec["name"]] = {"spec": spec, "fn": fn}
            return fn
        return deco

    # ---------- outgoing
    def send(self, msg):
        self.outbox.append(msg)

    def log(self, level, data, logger=None):
        self.stderr.append(f"[{level}] {data}")
        if self.log_level is not None and LEVELS.index(level) >= LEVELS.index(self.log_level):
            p = {"level": level, "data": data}
            if logger:
                p["logger"] = logger
            self.send(notification("notifications/message", p))

    def resource_updated(self, uri):
        if uri in self.subscriptions:
            self.send(notification("notifications/resources/updated", {"uri": uri}))

    # ---------- the event loop: one unit of work per step
    def receive(self, msg):
        self.inbox.append(msg)

    def step(self):
        if self.inbox:
            self._dispatch(self.inbox.pop(0))
            return True
        for run in list(self.runs):
            if run.ready:
                self._advance(run)
                return True
        return False

    def capabilities(self):
        caps = {}
        if self.tools:
            caps["tools"] = {"listChanged": True}
        if self.resources or self.templates:
            caps["resources"] = {"subscribe": True, "listChanged": True}
        if self.prompts:
            caps["prompts"] = {"listChanged": True}
        caps["logging"] = {}
        return caps

    def _dispatch(self, msg):
        if isinstance(msg, str):                       # raw text from a transport
            try:
                msg = json.loads(msg)
            except ValueError:
                self.send(error_response(None, PARSE_ERROR, "Parse error"))
                return
        if not isinstance(msg, dict) or msg.get("jsonrpc") != "2.0":
            self.send(error_response(msg.get("id") if isinstance(msg, dict) else None, INVALID_REQUEST, "Invalid Request"))
            return
        k = kind(msg) if ("method" in msg or "result" in msg or "error" in msg) else "bad"
        if k == "bad":
            self.send(error_response(msg.get("id"), INVALID_REQUEST, "Invalid Request"))
            return
        if k in ("response", "error"):
            run = self._pending.pop(msg.get("id"), None)
            if run:
                run.send_value = msg.get("result") if k == "response" else {"error": msg["error"]}
                run.waiting, run.ready = None, True
            return
        method, params, rid = msg["method"], msg.get("params") or {}, msg.get("id")
        if k == "notification":
            self._notification(method, params)
            return
        try:
            meta = params.get("_meta", {})
            modern = META_VERSION in meta
            if modern:
                if meta[META_VERSION] != MODERN:
                    raise RpcError(UNSUPPORTED_VERSION, "Unsupported protocol version",
                                   {"supported": [MODERN] + LEGACY_VERSIONS[:1], "requested": meta[META_VERSION]})
                self.client_caps = meta.get(META_CAPS, {})
            elif method not in ("initialize", "ping", "server/discover") and self.state == "new":
                raise RpcError(INVALID_REQUEST, "Server not initialized")
            handler = getattr(self, "_m_" + method.replace("/", "_"), None)
            if handler is None:
                raise RpcError(METHOD_NOT_FOUND, f"Method not found: {method}")
            out = handler(params, rid, modern)
            if out is _DEFERRED:
                return
            if modern:
                out = dict(out, resultType="complete")
                out.setdefault("_meta", {})[META_SERVER] = self.info
            self.send(response(rid, out))
        except RpcError as e:
            self.send(error_response(rid, e.code, e.message, e.data))

    def _notification(self, method, params):
        if method == "notifications/initialized":
            if self.state == "initializing":
                self.state = "ready"
        elif method == "notifications/cancelled":
            self.cancelled.add(params.get("requestId"))
            self.stderr.append(f"cancel requested for {params.get('requestId')}: {params.get('reason', '')}")
        # unknown notifications are ignored, as JSON-RPC requires (no response to a notification, ever)

    # ---------- lifecycle
    def _m_initialize(self, p, rid, modern):
        if self.state != "new":
            raise RpcError(INVALID_REQUEST, "Already initialized")
        asked = p.get("protocolVersion")
        self.protocol = asked if asked in LEGACY_VERSIONS else LATEST_LEGACY
        self.client_caps = p.get("capabilities", {})
        self.client_info = p.get("clientInfo")
        self.state = "initializing"
        r = {"protocolVersion": self.protocol, "capabilities": self.capabilities(), "serverInfo": self.info}
        if self.instructions:
            r["instructions"] = self.instructions
        return r

    def _m_server_discover(self, p, rid, modern):
        r = {"supportedVersions": [MODERN] + LEGACY_VERSIONS[:1], "capabilities": self.capabilities()}
        if self.instructions:
            r["instructions"] = self.instructions
        if not modern:
            r["_meta"] = {META_SERVER: self.info}
        return r

    def _m_ping(self, p, rid, modern):
        return {}

    def _m_logging_setLevel(self, p, rid, modern):
        if p.get("level") not in LEVELS:
            raise RpcError(INVALID_PARAMS, "Invalid log level")
        self.log_level = p["level"]
        return {}

    # ---------- pagination helper
    def _page(self, items, p):
        start = decode_cursor(p["cursor"]) if p.get("cursor") else 0
        if not self.page_size:
            return items, None
        chunk = items[start:start + self.page_size]
        nxt = start + self.page_size
        return chunk, (encode_cursor(nxt) if nxt < len(items) else None)

    def _listed(self, key, items, p):
        chunk, nxt = self._page(items, p)
        r = {key: chunk}
        if nxt:
            r["nextCursor"] = nxt
        return r

    # ---------- tools
    def _m_tools_list(self, p, rid, modern):
        return self._listed("tools", [t["spec"] for t in self.tools.values()], p)

    def _m_tools_call(self, p, rid, modern):
        name, args = p.get("name"), p.get("arguments", {})
        if name not in self.tools:
            raise RpcError(INVALID_PARAMS, f"Unknown tool: {name}")
        t = self.tools[name]
        problems = validate(t["spec"]["inputSchema"], args)
        if problems:                                     # SEP-1303: a tool execution error, so the model can fix it
            return {"content": [{"type": "text", "text": "Invalid arguments: " + "; ".join(problems)}], "isError": True}
        token = p.get("_meta", {}).get("progressToken")
        try:
            out = t["fn"](**args)
        except ToolError as e:
            return {"content": [{"type": "text", "text": str(e)}], "isError": True}
        except Exception as e:
            self.log("error", f"{name} crashed: {type(e).__name__}: {e}")
            return {"content": [{"type": "text", "text": f"Error executing tool {name}"}], "isError": True}
        if hasattr(out, "send") and hasattr(out, "throw"):  # a generator tool: runs step by step
            self.runs.append(_Run(rid, out, token, name))
            return _DEFERRED
        return self._tool_result(t, out)

    def _tool_result(self, t, out):
        if isinstance(out, dict) and "content" in out:
            return out
        if "outputSchema" in t["spec"]:
            return {"content": [{"type": "text", "text": json.dumps(out)}], "structuredContent": out}
        return {"content": [{"type": "text", "text": out if isinstance(out, str) else json.dumps(out)}]}

    def _advance(self, run):
        t = self.tools[run.method]
        if run.req_id in self.cancelled:
            run.gen.close()
            self.runs.remove(run)
            self.stderr.append(f"request {run.req_id} cancelled; no response sent")
            return
        try:
            val, run.send_value = run.send_value, None
            ev = run.gen.send(val)
        except StopIteration as stop:
            self.runs.remove(run)
            self.send(response(run.req_id, self._tool_result(t, stop.value)))
            return
        except ToolError as e:
            self.runs.remove(run)
            self.send(response(run.req_id, {"content": [{"type": "text", "text": str(e)}], "isError": True}))
            return
        if ev[0] == "progress":
            if run.token is not None:
                p = {"progressToken": run.token, "progress": ev[1]}
                if ev[2] is not None:
                    p["total"] = ev[2]
                if len(ev) > 3 and ev[3]:
                    p["message"] = ev[3]
                self.send(notification("notifications/progress", p))
        elif ev[0] == "request":                         # legacy server->client request (sampling, roots, elicitation)
            self._next_id += 1
            sid = f"s{self._next_id}"
            self._pending[sid] = run
            run.waiting, run.ready = sid, False
            self.send(request(sid, ev[1], ev[2]))

    # ---------- resources
    def _m_resources_list(self, p, rid, modern):
        return self._listed("resources", [r["spec"] for r in self.resources.values()], p)

    def _m_resources_templates_list(self, p, rid, modern):
        return self._listed("resourceTemplates", [t["spec"] for t in self.templates], p)

    def _m_resources_read(self, p, rid, modern):
        uri = p.get("uri", "")
        if uri in self.resources:
            r = self.resources[uri]
            return {"contents": [{"uri": uri, "mimeType": r["spec"]["mimeType"], "text": r["fn"]()}]}
        for t in self.templates:
            m = t["rx"].match(uri)
            if m:
                try:
                    text = t["fn"](**m.groupdict())
                except KeyError:
                    break
                return {"contents": [{"uri": uri, "mimeType": t["spec"]["mimeType"], "text": text}]}
        code = INVALID_PARAMS if modern else RESOURCE_NOT_FOUND_LEGACY
        raise RpcError(code, "Resource not found", {"uri": uri})

    def _m_resources_subscribe(self, p, rid, modern):
        self.subscriptions.add(p["uri"])
        return {}

    def _m_resources_unsubscribe(self, p, rid, modern):
        self.subscriptions.discard(p["uri"])
        return {}

    # ---------- prompts
    def _m_prompts_list(self, p, rid, modern):
        return self._listed("prompts", [x["spec"] for x in self.prompts.values()], p)

    def _m_prompts_get(self, p, rid, modern):
        name, args = p.get("name"), p.get("arguments", {})
        if name not in self.prompts:
            raise RpcError(INVALID_PARAMS, f"Unknown prompt: {name}")
        pr = self.prompts[name]
        missing = [a["name"] for a in pr["spec"]["arguments"] if a.get("required") and a["name"] not in args]
        if missing:
            raise RpcError(INVALID_PARAMS, f"Missing required arguments: {missing}")
        out = pr["fn"](**args)
        msgs = out if isinstance(out, list) else [{"role": "user", "content": {"type": "text", "text": out}}]
        return {"description": pr["spec"]["description"], "messages": msgs}


_DEFERRED = object()


# ---------------------------------------------------------------- Transport + Client
class InMemoryTransport:
    """Connects a Client to a Server. Every message is serialized to JSON text and parsed back,
    exactly as a real transport would, so non-JSON values cannot sneak through."""

    def __init__(self, server, trace=False):
        self.server, self.trace = server, trace

    def send(self, msg):
        wire = json.dumps(msg)
        if self.trace:
            print("C->S", wire)
        self.server.receive(json.loads(wire))

    def pump(self, max_steps=None):
        n = 0
        while (max_steps is None or n < max_steps) and self.server.step():
            n += 1
        out, self.server.outbox = self.server.outbox, []
        msgs = []
        for m in out:
            wire = json.dumps(m)
            if self.trace:
                print("S->C", wire)
            msgs.append(json.loads(wire))
        return msgs


class Client:
    def __init__(self, transport, name="demo-client", version="1.0.0", capabilities=None, handlers=None):
        self.t = transport
        self.info = {"name": name, "version": version}
        self.capabilities = capabilities or {}
        self.handlers = handlers or {}         # server->client request method -> fn(params) -> result
        self.notifications = []
        self.on_notification = None
        self.server_caps, self.server_info, self.protocol = None, None, None
        self.modern = False
        self._id = 0
        self._results = {}

    def _new_id(self):
        self._id += 1
        return self._id

    def _meta(self):
        return {META_VERSION: MODERN, META_CLIENT: self.info, META_CAPS: self.capabilities}

    def initialize(self, version=LATEST_LEGACY):
        r = self.request("initialize", {"protocolVersion": version, "capabilities": self.capabilities,
                                        "clientInfo": self.info})
        if r["protocolVersion"] not in LEGACY_VERSIONS:
            raise RuntimeError("unsupported version " + r["protocolVersion"])
        self.server_caps, self.server_info, self.protocol = r["capabilities"], r["serverInfo"], r["protocolVersion"]
        self.notify("notifications/initialized")
        return r

    def use_modern(self):
        self.modern = True
        r = self.request("server/discover")
        self.server_caps, self.protocol = r["capabilities"], MODERN
        return r

    def notify(self, method, params=None):
        self.t.send(notification(method, params))
        self._handle(self.t.pump())

    def start(self, method, params=None):
        """Send a request without waiting; returns its id."""
        rid = self._new_id()
        params = dict(params or {})
        if self.modern:
            params["_meta"] = dict(self._meta(), **params.get("_meta", {}))
        self.t.send(request(rid, method, params if params else None))
        return rid

    def wait(self, rid, max_steps=None):
        for _ in range(10000):
            if rid in self._results:
                msg = self._results.pop(rid)
                if "error" in msg:
                    e = msg["error"]
                    raise RpcError(e["code"], e["message"], e.get("data"))
                return msg["result"]
            msgs = self.t.pump(max_steps)
            if not msgs and rid not in self._results and not self.t.server.inbox and not any(
                    r.ready for r in self.t.server.runs):
                raise RuntimeError(f"no response for request {rid}")
            self._handle(msgs)
        raise RuntimeError("too many steps")

    def request(self, method, params=None):
        return self.wait(self.start(method, params))

    def _handle(self, msgs):
        for m in msgs:
            k = kind(m)
            if k in ("response", "error"):
                self._results[m["id"]] = m
            elif k == "notification":
                self.notifications.append(m)
                if self.on_notification:
                    self.on_notification(m)
            else:
                fn = self.handlers.get(m["method"])
                if fn is None:
                    self.t.send(error_response(m["id"], METHOD_NOT_FOUND, f"Client does not support {m['method']}"))
                else:
                    self.t.send(response(m["id"], fn(m.get("params") or {})))

    def list_all(self, method, key):
        items, cursor = [], None
        while True:
            r = self.request(method, {"cursor": cursor} if cursor else None)
            items += r[key]
            cursor = r.get("nextCursor")
            if not cursor:
                return items

    def list_tools(self):
        return self.list_all("tools/list", "tools")

    def call_tool(self, name, arguments=None, progress_token=None):
        p = {"name": name, "arguments": arguments or {}}
        if progress_token is not None:
            p["_meta"] = {"progressToken": progress_token}
        return self.request("tools/call", p)


def connect(server, trace=False, **kw):
    c = Client(InMemoryTransport(server, trace), **kw)
    c.initialize()
    return c


# ---------------------------------------------------------------- stdio framing
def encode_line(msg):
    line = json.dumps(msg, separators=(",", ":"))
    assert "\n" not in line
    return line + "\n"


class LineDecoder:
    def __init__(self):
        self.buf = ""

    def feed(self, chunk):
        self.buf += chunk
        out = []
        while "\n" in self.buf:
            line, self.buf = self.buf.split("\n", 1)
            line = line.rstrip("\r")
            if line.strip():
                out.append(json.loads(line))
        return out


# ---------------------------------------------------------------- deterministic fake LLM + host
def _words(s):
    return set(re.findall(r"[a-z0-9]+", s.lower()))


class FakeLLM:
    """Not a model: a deterministic policy that behaves like one for teaching.
    - If the last message is a tool result, it answers using that result.
    - Otherwise it picks the tool whose name + description share the most words with the user's text,
      and fills arguments with `extract(tool_name, text)` (a dict of regex rules per argument)."""

    def __init__(self, extract=None):
        self.extract = extract or {}

    def __call__(self, messages, tools):
        last = messages[-1]
        if last["role"] == "tool":
            return {"type": "text", "text": f"Based on {last['name']}: {last['content']}"}
        text = last["content"]
        best, score = None, 0
        for t in tools:
            s = len(_words(text) & _words(t["name"].replace("__", " ").replace("_", " ") + " " + t["description"]))
            if s > score:
                best, score = t, s
        if best is None:
            return {"type": "text", "text": "I have no tool for that."}
        args = {}
        for arg, rule in self.extract.get(best["name"], {}).items():
            m = re.search(rule[0], text)
            if m:
                args[arg] = rule[1](m.group(1)) if len(rule) > 1 else m.group(1)
        return {"type": "tool_call", "name": best["name"], "arguments": args}


class Host:
    """The AI application. Owns one Client per server, namespaces tools as server__tool,
    and runs the model <-> tool loop. approve(name, args) is the human-in-the-loop gate."""

    def __init__(self, llm, approve=None, max_steps=4):
        self.llm, self.approve, self.max_steps = llm, approve, max_steps
        self.clients = {}

    def add_server(self, key, server):
        self.clients[key] = connect(server)

    def tool_catalog(self):
        cat = []
        for key, c in self.clients.items():
            for t in c.list_tools():
                cat.append({"name": f"{key}__{t['name']}", "description": t["description"],
                            "input_schema": t["inputSchema"]})
        return cat

    def run(self, user_text):
        tools = self.tool_catalog()
        messages = [{"role": "user", "content": user_text}]
        for _ in range(self.max_steps):
            out = self.llm(messages, tools)
            if out["type"] == "text":
                return out["text"]
            key, tool = out["name"].split("__", 1)
            print(f"model -> {out['name']}({json.dumps(out['arguments'])})")
            if self.approve and not self.approve(out["name"], out["arguments"]):
                content, is_err = "User denied this tool call.", True
            else:
                r = self.clients[key].call_tool(tool, out["arguments"])
                content = " ".join(c.get("text", "") for c in r["content"])
                is_err = r.get("isError", False)
            messages.append({"role": "tool", "name": out["name"], "content": content, "isError": is_err})
        return "(stopped: too many steps)"


def show(msg):
    print(json.dumps(msg))
```
