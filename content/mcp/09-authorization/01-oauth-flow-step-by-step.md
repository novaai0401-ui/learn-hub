---
title: The OAuth 2.1 flow, step by step
description: Roles, the 401 challenge, Protected Resource Metadata (RFC 9728), authorization server metadata discovery (RFC 8414 and OIDC), PKCE, resource indicators (RFC 8707), issuer validation and the token request, simulated end to end.
minutes: 22
objectives:
  - Walk through every step of MCP authorization and name the RFC behind it
  - Compute the discovery URLs a client tries
  - Implement PKCE S256 and the authorization URL with the resource parameter
---

## Explain it like I'm 10

Remote MCP servers often need to know who you are and what you allowed. MCP uses **OAuth 2.1**: you log in on a separate sign-in service, and the app receives a pass (an access token) it shows the server. The app never sees your password.

Think of a theme park. The ride (the MCP server) says "show a wristband." The sign says which ticket booth gives them. You go to the booth (the authorization server), prove who you are, and get a wristband for that park only. Then you show it at the ride.

Tiny example: the client calls the server and gets 401 "you need a token." The 401 points to a document listing the right sign-in service. The client opens that service in the browser with a secret-check code, Mia signs in, and the client swaps the returned code for a token meant just for this server.

Words to know:
- **Access token**: a pass proving permission to use a server.
- **Authorization server**: the service that signs you in and issues tokens.
- **401**: the HTTP code for "not authenticated."
- **Protected Resource Metadata**: a document saying which authorization server protects a server.
- **PKCE**: a check proving the app swapping the code is the one that started the login.
- **Resource indicator**: a parameter naming which server the token is for.

## Roles

| OAuth role | In MCP |
|---|---|
| Resource server | the **MCP server** (validates tokens, serves tools) |
| Client | the **MCP client** inside the host (public client usually; Claude Desktop, Claude Code) |
| Authorization server (AS) | issues tokens: Okta, Entra ID, Auth0, Keycloak, or one embedded in the server |
| Resource owner | the user |

Authorization is **optional** and applies to **HTTP transports**; stdio servers take credentials from the
environment. MCP follows a subset of OAuth 2.1 (draft-ietf-oauth-v2-1), so: authorization code flow,
**PKCE mandatory**, no implicit flow, exact redirect URI matching, bearer tokens in the `Authorization`
header (**never in the query string**).

## The flow

```text
 1. Client  -> MCP server   POST /mcp (no token)
 2. Server  -> Client       401 + WWW-Authenticate: Bearer resource_metadata="https://mcp.example.com/.well-known/oauth-protected-resource", scope="files:read"
 3. Client  -> MCP server   GET Protected Resource Metadata (RFC 9728)
                            -> {"resource": "https://mcp.example.com/mcp", "authorization_servers": ["https://auth.example.com"], "scopes_supported": [...]}
 4. Client  -> AS           GET AS metadata (RFC 8414 or OIDC Discovery), try well-known URLs in order
                            -> authorization_endpoint, token_endpoint, code_challenge_methods_supported, ...
 5. Client registers / identifies itself: pre-registered id, Client ID Metadata Document, or DCR (lesson 09/02)
 6. Client generates PKCE verifier + S256 challenge, picks scopes, records the expected issuer
 7. Browser -> AS           /authorize?response_type=code&client_id=...&redirect_uri=...&code_challenge=...&code_challenge_method=S256&scope=...&state=...&resource=https://mcp.example.com/mcp
 8. User consents; AS redirects to redirect_uri?code=...&state=...&iss=...
 9. Client validates state and iss (RFC 9207), then POST /token with code, code_verifier, redirect_uri, resource
10. AS returns access token (audience = the MCP server) and maybe a refresh token
11. Client  -> MCP server   POST /mcp with Authorization: Bearer <token>; server validates issuer, audience, expiry, scopes
```

### Step 3: finding the Protected Resource Metadata

MCP servers **must** implement RFC 9728 and clients **must** use it. Clients use the `resource_metadata`
URL from `WWW-Authenticate` if present (optional since 2025-11-25); otherwise they try the well-known URIs:
first with the MCP endpoint's path inserted, then at the root:

```text
https://mcp.example.com/.well-known/oauth-protected-resource/mcp
https://mcp.example.com/.well-known/oauth-protected-resource
```

### Step 4: authorization server metadata

The AS must support at least one of RFC 8414 or OpenID Connect Discovery; clients must try both. For an
issuer with a path (`https://auth.example.com/tenant1`) the order is:

```text
https://auth.example.com/.well-known/oauth-authorization-server/tenant1
https://auth.example.com/.well-known/openid-configuration/tenant1
https://auth.example.com/tenant1/.well-known/openid-configuration
```

and for an issuer without a path: `/.well-known/oauth-authorization-server`, then
`/.well-known/openid-configuration`. The client must verify the returned `issuer` equals the one it
asked for, and must refuse to proceed if `code_challenge_methods_supported` is absent (it cannot confirm
PKCE support).

```python run
from urllib.parse import urlparse

def prm_urls(mcp_url, header_url=None):
    if header_url:
        return [header_url]
    u = urlparse(mcp_url)
    base = f"{u.scheme}://{u.netloc}"
    path = u.path.rstrip("/")
    return ([f"{base}/.well-known/oauth-protected-resource{path}"] if path else []) + [f"{base}/.well-known/oauth-protected-resource"]

def as_metadata_urls(issuer):
    u = urlparse(issuer)
    base, path = f"{u.scheme}://{u.netloc}", u.path.rstrip("/")
    if path:
        return [f"{base}/.well-known/oauth-authorization-server{path}",
                f"{base}/.well-known/openid-configuration{path}",
                f"{base}{path}/.well-known/openid-configuration"]
    return [f"{base}/.well-known/oauth-authorization-server", f"{base}/.well-known/openid-configuration"]

print(prm_urls("https://mcp.example.com/mcp"))
print(prm_urls("https://mcp.example.com/mcp", "https://mcp.example.com/.well-known/oauth-protected-resource"))
print(as_metadata_urls("https://auth.example.com/tenant1"))
print(as_metadata_urls("https://auth.example.com"))
```

### Step 6-7: PKCE and the resource parameter

PKCE (RFC 7636): the client makes a random `code_verifier` (43 to 128 characters), sends
`code_challenge = BASE64URL(SHA256(verifier))` with `code_challenge_method=S256` on `/authorize`, and the
verifier on `/token`. A stolen authorization code is useless without the verifier.

**Resource Indicators (RFC 8707)**: the client **must** send `resource=<canonical MCP server URI>` on both
the authorization and token requests, even if the AS ignores it. The AS puts that value in the token's
audience, so a token for server A cannot be replayed at server B. Canonical URI: lowercase scheme and host,
no fragment, no trailing slash unless significant, e.g. `https://mcp.example.com/mcp`.

```python run
import hashlib, base64, secrets
from urllib.parse import urlencode

def pkce_pair(verifier):
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    return verifier, challenge

# RFC 7636 Appendix B test vector
v, c = pkce_pair("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")
print(c, c == "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM")

params = {"response_type": "code", "client_id": "https://app.example.com/oauth/client.json",
          "redirect_uri": "http://127.0.0.1:33418/callback", "code_challenge": c, "code_challenge_method": "S256",
          "scope": "files:read", "state": "xyz", "resource": "https://mcp.example.com/mcp"}
print("https://auth.example.com/authorize?" + urlencode(params))
```

### Step 9: issuer validation (RFC 9207)

Before redeeming the code, the client compares the `iss` in the redirect with the issuer it recorded in
step 6, using exact string comparison. This defeats **mix-up attacks**, where a malicious AS tricks a client
that talks to several ASes into sending a code to the wrong token endpoint. 2026-07-28 made validation of a
present `iss` a **must** for clients: compare it with simple string comparison and no normalization (no case
folding, default-port or trailing-slash changes); if the AS metadata sets
`authorization_response_iss_parameter_supported: true` and `iss` is absent, reject the response; on a
mismatch, do not act on or display any `error` fields either. Authorization servers **should** send `iss`.

## Exercise: validate AS metadata

Write `check_as_metadata(expected_issuer, md)` returning a list of problems: issuer mismatch
(`issuer mismatch`), missing `code_challenge_methods_supported` (`PKCE support not advertised`), S256 not in
it (`S256 not supported`), missing `authorization_endpoint` or `token_endpoint` (`missing <field>`), and any
endpoint not using https (`<field> not https`).

```python exercise id=asmeta
def check_as_metadata(expected_issuer, md):
    # TODO
    return []

good = {"issuer": "https://auth.example.com", "authorization_endpoint": "https://auth.example.com/authorize",
        "token_endpoint": "https://auth.example.com/token", "code_challenge_methods_supported": ["S256"]}
print(check_as_metadata("https://auth.example.com", good))
print(check_as_metadata("https://auth.example.com", dict(good, issuer="https://evil.example")))
print(check_as_metadata("https://auth.example.com", {"issuer": "https://auth.example.com",
      "authorization_endpoint": "http://auth.example.com/authorize", "code_challenge_methods_supported": ["plain"]}))
print(check_as_metadata("https://auth.example.com", {k: v for k, v in good.items() if k != "code_challenge_methods_supported"}))
```

```text expect id=asmeta
[]
['issuer mismatch']
['S256 not supported', 'authorization_endpoint not https', 'missing token_endpoint']
['PKCE support not advertised']
```

```python solution id=asmeta
def check_as_metadata(expected_issuer, md):
    p = []
    if md.get("issuer") != expected_issuer:
        p.append("issuer mismatch")
    methods = md.get("code_challenge_methods_supported")
    if methods is None:
        p.append("PKCE support not advertised")
    elif "S256" not in methods:
        p.append("S256 not supported")
    for f in ("authorization_endpoint", "token_endpoint"):
        if f not in md:
            p.append(f"missing {f}")
        elif not md[f].startswith("https://"):
            p.append(f"{f} not https")
    return p

good = {"issuer": "https://auth.example.com", "authorization_endpoint": "https://auth.example.com/authorize",
        "token_endpoint": "https://auth.example.com/token", "code_challenge_methods_supported": ["S256"]}
print(check_as_metadata("https://auth.example.com", good))
print(check_as_metadata("https://auth.example.com", dict(good, issuer="https://evil.example")))
print(check_as_metadata("https://auth.example.com", {"issuer": "https://auth.example.com",
      "authorization_endpoint": "http://auth.example.com/authorize", "code_challenge_methods_supported": ["plain"]}))
print(check_as_metadata("https://auth.example.com", {k: v for k, v in good.items() if k != "code_challenge_methods_supported"}))
```

## Exercise: canonical resource URI

Write `canonical(uri)` that lowercases scheme and host, drops default ports (443 for https, 80 for http),
removes a trailing slash from the path, and returns `None` for URIs without a scheme or with a fragment.

```python exercise id=canon
from urllib.parse import urlparse

def canonical(uri):
    # TODO
    return uri

for u in ["HTTPS://MCP.Example.com/mcp/", "https://mcp.example.com:443", "https://mcp.example.com:8443/mcp",
          "mcp.example.com", "https://mcp.example.com/mcp#frag", "http://localhost:80/"]:
    print(u, "->", canonical(u))
```

```text expect id=canon
HTTPS://MCP.Example.com/mcp/ -> https://mcp.example.com/mcp
https://mcp.example.com:443 -> https://mcp.example.com
https://mcp.example.com:8443/mcp -> https://mcp.example.com:8443/mcp
mcp.example.com -> None
https://mcp.example.com/mcp#frag -> None
http://localhost:80/ -> http://localhost
```

```python solution id=canon
from urllib.parse import urlparse

def canonical(uri):
    u = urlparse(uri)
    if not u.scheme or not u.netloc or u.fragment:
        return None
    scheme, host = u.scheme.lower(), u.hostname.lower()
    port = u.port
    netloc = host if port is None or (scheme, port) in (("https", 443), ("http", 80)) else f"{host}:{port}"
    return f"{scheme}://{netloc}{u.path.rstrip('/')}"

for u in ["HTTPS://MCP.Example.com/mcp/", "https://mcp.example.com:443", "https://mcp.example.com:8443/mcp",
          "mcp.example.com", "https://mcp.example.com/mcp#frag", "http://localhost:80/"]:
    print(u, "->", canonical(u))
```

## Real code

```python
# Python SDK 2.x: a resource server that verifies tokens issued by an external AS
from mcp.server.auth.provider import AccessToken, TokenVerifier
from mcp.server.auth.settings import AuthSettings

class JWTVerifier(TokenVerifier):
    async def verify_token(self, token: str) -> AccessToken | None:
        claims = verify_jwt_signature_and_claims(token, audience="https://mcp.example.com/mcp")  # your JWKS logic
        return AccessToken(token=token, client_id=claims["azp"], scopes=claims["scope"].split(), expires_at=claims["exp"])

mcp = MCPServer("files", token_verifier=JWTVerifier(),
                auth=AuthSettings(issuer_url="https://auth.example.com",
                                  resource_server_url="https://mcp.example.com/mcp",
                                  required_scopes=["files:read"]))
```

The SDK serves the Protected Resource Metadata document and the 401 challenges. Check the exact class names
in the SDK version you pin; the auth module has evolved across releases.

## Interview check

**Q: Walk me through MCP authorization.**
> Unauthenticated request gets 401 with `WWW-Authenticate` pointing at the Protected Resource Metadata. The client fetches it (RFC 9728) to learn the authorization server(s), fetches AS metadata (RFC 8414 or OIDC Discovery), registers or identifies itself (pre-registered, CIMD, or DCR), runs the authorization code flow with PKCE S256 and the `resource` parameter (RFC 8707), validates `state` and `iss`, exchanges the code with the verifier and `resource`, then sends `Authorization: Bearer` on every request. The server validates issuer, signature, expiry, audience and scopes.

**Q: Why do MCP servers publish Protected Resource Metadata?**
> So clients can discover which authorization server protects the server without hard-coding it, separating the resource server from the AS (since 2025-06-18). Before that, the 2025-03-26 spec effectively treated the MCP server as its own AS.

**Q: What does the `resource` parameter prevent?**
> Token reuse across servers. The AS binds the token's audience to that MCP server; other servers reject it because the audience does not match. Without it, a malicious server receiving your token could replay it at another server.

**Q: Why is PKCE mandatory?**
> MCP clients are mostly public clients (desktop apps, CLIs) that cannot keep a secret. PKCE ties the code to a verifier only the legitimate client holds, so an intercepted code (via a malicious app on a loopback port or a leaky redirect) is useless.

**Q: What is the `iss` check for?**
> Mix-up attacks: when a client works with several authorization servers, an attacker AS can make the client send a code obtained from an honest AS to the attacker's token endpoint. Comparing the response's `iss` with the recorded issuer (RFC 9207) catches it.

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
