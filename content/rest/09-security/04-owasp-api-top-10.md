---
title: The OWASP API Security Top 10 (2023)
description: All ten 2023 risks with a concrete exploit and fix for each, plus a runnable SSRF guard (API7) and resource-consumption limits (API4).
minutes: 20
objectives:
  - Name the ten 2023 categories and give an example of each
  - Map a finding to its category
  - Implement an SSRF URL guard and know its limits
---

## Explain it like I'm 10

The OWASP API Security Top 10 is a list of the ten most common and serious security risks in APIs. Knowing the list helps you design safer APIs and pass security reviews.

Think of a top-ten list of ways burglars get into houses: unlocked back doors, spare keys under the mat, open windows. Knowing the list helps you check your own house. The API list includes things like "letting people see other people's data", "weak logins" and "no limits on how much someone can ask for".

Tiny example: SSRF is when an API fetches a web address the user gave it, and an attacker passes an internal address like http://169.254.169.254 to read secret server data. A guard checks the address and blocks private ones. Unrestricted resource use is fixed by putting a number on everything: page size, upload size, time limits.

Words to know:
- **OWASP**: an open community that publishes security guidance.
- **BOLA**: Broken Object Level Authorization, reaching other users' objects.
- **Broken authentication**: weak or flawed login and token handling.
- **SSRF**: Server-Side Request Forgery, making the server fetch an attacker's chosen address.
- **Resource consumption**: requests that use too much time, memory or money.
- **Exploit / fix**: a way to attack a weakness, and the change that closes it.

## The list

| # | Risk | Example | Fix |
|---|---|---|---|
| API1 | **Broken Object Level Authorization** (BOLA) | `GET /orders/1002` returns another customer's order | check ownership/tenancy on every object access (next lesson) |
| API2 | **Broken Authentication** | no rate limit on `/login`, tokens never expire, JWT `alg` not pinned | standard flows, MFA, limits on auth endpoints, strict token validation |
| API3 | **Broken Object Property Level Authorization** | response leaks `password_hash`; `PATCH {"role": "admin"}` accepted (mass assignment) | explicit output schemas, write allow-lists per role |
| API4 | **Unrestricted Resource Consumption** | `?limit=1000000`, 50 MB uploads, a search that costs $0.10 per call in SMS fees | rate limits, quotas, page/size/timeout caps, cost-based limits |
| API5 | **Broken Function Level Authorization** | a normal user calls `DELETE /admin/users/7` or changes `GET` to `DELETE` | deny by default, role checks per operation, separate admin surface |
| API6 | **Unrestricted Access to Sensitive Business Flows** | bots buying all concert tickets, mass referral sign-ups | business-level limits, device fingerprinting, CAPTCHAs or human checks on the flow, monitoring |
| API7 | **Server-Side Request Forgery** (SSRF) | `POST /webhooks {"url": "http://169.254.169.254/latest/meta-data/"}` | allow-list destinations, block private ranges after DNS resolution, egress proxy |
| API8 | **Security Misconfiguration** | verbose stack traces, permissive CORS, missing TLS, default credentials, unpatched gateway | hardened, automated config; security headers; error hygiene |
| API9 | **Improper Inventory Management** | forgotten `v1` or `staging-api` without new protections | API inventory, OpenAPI for every API, retire old versions, gateway as the only entry |
| API10 | **Unsafe Consumption of APIs** | trusting a partner API's response and passing it into SQL or following its redirects | validate third-party data like user input, TLS, timeouts, limits on redirects and sizes |

2019 to 2023 changes worth knowing: "Excessive Data Exposure" and "Mass Assignment" merged into API3;
"Injection" and "Insufficient Logging" left the list as separate items; SSRF, business flows and unsafe
consumption arrived.

## API7: an SSRF guard

Any feature that makes the server fetch a user-supplied URL (webhooks, image import, link previews,
PDF rendering) is an SSRF risk: the request originates inside your network and can reach cloud metadata
(`169.254.169.254`), internal admin APIs or databases.

```python run
import ipaddress
from urllib.parse import urlsplit

def check_destination(url, resolved_ips):
    """resolved_ips: what DNS returned. Real code resolves, checks, then connects to that exact IP."""
    parts = urlsplit(url)
    if parts.scheme != "https":
        return "reject: scheme"
    if parts.username or parts.password:
        return "reject: credentials in URL"
    if parts.port not in (None, 443):
        return "reject: port"
    for ip in resolved_ips:
        addr = ipaddress.ip_address(ip)
        if addr.is_private or addr.is_loopback or addr.is_link_local or addr.is_reserved or addr.is_multicast \
           or addr.is_unspecified:
            return f"reject: {ip} is internal"
    return "allow"

tests = [
    ("https://hooks.partner.com/x", ["93.184.215.14"]),
    ("http://hooks.partner.com/x", ["93.184.215.14"]),
    ("https://169.254.169.254/latest/meta-data/", ["169.254.169.254"]),
    ("https://evil.example/", ["10.0.0.5"]),                   # DNS points at an internal host
    ("https://[::1]/admin", ["::1"]),
    ("https://user:pw@hooks.partner.com/", ["93.184.215.14"]),
    ("https://hooks.partner.com:8443/", ["93.184.215.14"]),
]
for url, ips in tests:
    print(f"{check_destination(url, ips):35} {url}")
```

Limits of this guard: **DNS rebinding** (resolve once for the check, again for the connection: pin the
checked IP), **redirects** (re-check every hop or disable redirects), IPv4-mapped IPv6 and decimal IP
notations (parse with `ipaddress`, never with regexes). The robust fix is an **egress proxy** (e.g.
Smokescreen) that enforces the policy for all outbound calls, plus IMDSv2 on AWS.

## Exercise: normalise before you check

Attackers write the same internal address many ways. Write `is_internal(host)` that parses a literal host
the way an HTTP client would: a plain integer (`2130706433`) or `0x` hex integer is an IPv4 address; an
IPv6 address that is **IPv4-mapped** (`::ffff:127.0.0.1`) must be checked as its IPv4 address (unwrap it
explicitly with `.ipv4_mapped`, because how `ipaddress` classifies mapped addresses changed between Python
versions); anything that does not parse is `"not an IP"` (a hostname: resolve it, then check every
address). Internal means private, loopback, link-local, reserved, multicast or unspecified.

```python exercise id=ssrf
import ipaddress

def is_internal(host):
    # TODO: return True / False, or "not an IP"
    return False

for h in ["93.184.215.14", "2130706433", "0x7f000001", "::ffff:127.0.0.1", "::ffff:93.184.215.14",
          "169.254.169.254", "fd00::1", "2606:4700::1111", "0.0.0.0", "metadata.internal"]:
    print(h, is_internal(h))
```

```text expect id=ssrf
93.184.215.14 False
2130706433 True
0x7f000001 True
::ffff:127.0.0.1 True
::ffff:93.184.215.14 False
169.254.169.254 True
fd00::1 True
2606:4700::1111 False
0.0.0.0 True
metadata.internal not an IP
```

```python solution id=ssrf
import ipaddress

def parse(host):
    try:
        if host.lower().startswith("0x"):
            return ipaddress.IPv4Address(int(host, 16))
        if host.isdigit():
            return ipaddress.IPv4Address(int(host))
        return ipaddress.ip_address(host)
    except ValueError:
        return None

def is_internal(host):
    addr = parse(host)
    if addr is None:
        return "not an IP"
    if addr.version == 6 and addr.ipv4_mapped is not None:
        addr = addr.ipv4_mapped
    return any([addr.is_private, addr.is_loopback, addr.is_link_local, addr.is_reserved,
                addr.is_multicast, addr.is_unspecified])

for h in ["93.184.215.14", "2130706433", "0x7f000001", "::ffff:127.0.0.1", "::ffff:93.184.215.14",
          "169.254.169.254", "fd00::1", "2606:4700::1111", "0.0.0.0", "metadata.internal"]:
    print(h, is_internal(h))
```

`http://2130706433/` really does reach 127.0.0.1 in curl and many HTTP libraries, which is why regex
blocklists (`^127\.`) lose. Even this guard is only half the job: check the address you will actually
**connect** to, after DNS, on every redirect hop.

## API4: put a number on everything

```python run
LIMITS = {"page_size_max": 100, "body_bytes_max": 1_000_000, "string_max": 10_000, "array_max": 1_000,
          "timeout_s": 10, "expand_depth_max": 2, "upload_bytes_max": 10_000_000}

def check_request(limit, body_bytes, expand):
    errors = []
    if limit > LIMITS["page_size_max"]:
        errors.append(f"limit must be <= {LIMITS['page_size_max']}")
    if body_bytes > LIMITS["body_bytes_max"]:
        errors.append("413 body too large")
    if expand.count(".") + 1 > LIMITS["expand_depth_max"]:
        errors.append("expand too deep")
    return errors or ["ok"]

print(check_request(50, 2_000, "customer"))
print(check_request(1_000_000, 5_000_000, "customer.invoices.lines"))
```

## Exercise: classify findings

Map each finding to its 2023 category id (`"API1"` .. `"API10"`).

```python exercise id=owasp
def category(finding: str) -> str:
    table = {
        # TODO
    }
    return table.get(finding, "?")

findings = [
    "user A can read /invoices/{id} of user B by changing the id",
    "PATCH /users/me accepts is_admin=true",
    "the image-import feature fetched http://localhost:8080/actuator/env",
    "old api-v1.example.com still accepts requests without auth",
    "no limit on page size; one call returns 2 million rows",
    "a customer token can call POST /admin/refunds",
    "login has no rate limit and tokens never expire",
    "stack traces with SQL returned on 500",
    "scalpers' bots reserve every table at launch",
    "the payments provider's callback data is inserted into SQL unescaped",
]
for f in findings:
    print(category(f))
```

```text expect id=owasp
API1
API3
API7
API9
API4
API5
API2
API8
API6
API10
```

```python solution id=owasp
def category(finding: str) -> str:
    table = {
        "user A can read /invoices/{id} of user B by changing the id": "API1",
        "PATCH /users/me accepts is_admin=true": "API3",
        "the image-import feature fetched http://localhost:8080/actuator/env": "API7",
        "old api-v1.example.com still accepts requests without auth": "API9",
        "no limit on page size; one call returns 2 million rows": "API4",
        "a customer token can call POST /admin/refunds": "API5",
        "login has no rate limit and tokens never expire": "API2",
        "stack traces with SQL returned on 500": "API8",
        "scalpers' bots reserve every table at launch": "API6",
        "the payments provider's callback data is inserted into SQL unescaped": "API10",
    }
    return table.get(finding, "?")

findings = [
    "user A can read /invoices/{id} of user B by changing the id",
    "PATCH /users/me accepts is_admin=true",
    "the image-import feature fetched http://localhost:8080/actuator/env",
    "old api-v1.example.com still accepts requests without auth",
    "no limit on page size; one call returns 2 million rows",
    "a customer token can call POST /admin/refunds",
    "login has no rate limit and tokens never expire",
    "stack traces with SQL returned on 500",
    "scalpers' bots reserve every table at launch",
    "the payments provider's callback data is inserted into SQL unescaped",
]
for f in findings:
    print(category(f))
```

## Interview check

**Q: What is the number one API security risk, and why is it so common?**
> BOLA (API1): APIs expose object IDs everywhere and each handler must check that the caller may access that specific object. Frameworks authenticate globally but object-level checks are per handler, so one forgotten check leaks data. Gateways cannot fix it because they do not know ownership.

**Q: BOLA vs BFLA?**
> BOLA (API1) is accessing someone else's *object* through an operation you are allowed to use. BFLA (API5) is invoking an *operation* you should not have at all (admin functions, other HTTP methods).

**Q: What is API3 in 2023?**
> Broken Object Property Level Authorization: the merge of excessive data exposure (returning fields the caller should not see) and mass assignment (accepting fields the caller should not set). Fix with explicit per-role input and output schemas.

**Q: How do you defend a webhook-URL feature against SSRF?**
> Require HTTPS, resolve DNS and reject private, loopback, link-local and metadata ranges, connect to the checked IP (no rebinding), re-validate or disable redirects, restrict ports, and ideally route all outbound calls through an egress proxy with an allow/deny policy.

**Q: What is improper inventory management?**
> Not knowing which APIs, versions and environments are exposed: shadow and zombie APIs (old versions, staging hosts, undocumented endpoints) that lack current protections. Fix with an inventory (OpenAPI per API, gateway catalogue), retirement of old versions and environment isolation.
