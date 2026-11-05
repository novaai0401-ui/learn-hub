---
title: TLS termination - edge, passthrough and re-encrypt
description: Where TLS ends in each Route mode, which certificates go where, insecureEdgeTerminationPolicy, and a decision table you can run.
minutes: 14
objectives:
  - Explain where TLS is terminated in edge, passthrough and re-encrypt routes
  - Choose a mode from requirements (end-to-end encryption, mTLS, path routing, header inspection)
  - Configure certificates and insecureEdgeTerminationPolicy correctly
---

## Explain it like I'm 10

TLS is the encryption behind the padlock in a web browser. With a Route, you choose where that encryption is unwrapped: at the router, at the app, or both. This lesson shows the three modes and which certificate goes where.

Think of a sealed letter going to a big office. Edge: the front desk opens the letter and walks it unsealed to your desk. Passthrough: the front desk hands it to you still sealed, without reading the label inside. Re-encrypt: the front desk opens it, reads it, then puts it in a new sealed envelope for you.

Tiny example: a public shop uses edge, so the router holds the shop's certificate and talks plain HTTP to the pod. A banking app that must decrypt only inside the pod uses passthrough. insecureEdgeTerminationPolicy set to Redirect sends anyone typing http:// over to https://.

Words to know:
- **TLS**: the protocol that encrypts web traffic.
- **Certificate**: a file proving a server's identity.
- **Termination**: where encryption is removed.
- **Edge / passthrough / re-encrypt**: decrypt at router / at pod only / at router then encrypt again.
- **destinationCACertificate**: the certificate the router uses to trust the pod in re-encrypt.
- **insecureEdgeTerminationPolicy**: what to do with plain HTTP: allow, redirect or none.

## The three modes

```text
EDGE         client ==TLS==> [router: decrypts, cert here] --HTTP--> pod:8080
PASSTHROUGH  client ==TLS=====================================(SNI only)==> pod:8443 (pod has the cert)
REENCRYPT    client ==TLS==> [router: decrypts, cert here] ==new TLS==> pod:8443 (pod cert, verified with destinationCACertificate)
```

| | edge | passthrough | reencrypt |
|---|---|---|---|
| Router sees HTTP (paths, headers, cookies) | yes | **no** (routes by SNI only) | yes |
| Path-based routing (`spec.path`) | yes | **no** | yes |
| Sticky cookie | yes | no (source IP only) | yes |
| Router-to-pod encrypted | no | yes | yes |
| Client certs (mTLS) reach the pod | no TLS handshake; the router can verify them (IngressController `spec.clientTLS`) and forward them in the `X-SSL-Client-Der` header | **yes**, the pod does the handshake | same as edge |
| Certs in the Route | `certificate`, `key`, `caCertificate` (optional: else wildcard default cert) | none | same as edge + `destinationCACertificate` |
| `insecureEdgeTerminationPolicy` | `None`, `Allow`, `Redirect` | `None`, `Redirect` (no `Allow`) | `None`, `Allow`, `Redirect` |

* With no certificate in the Route, edge and re-encrypt use the IngressController's **default wildcard certificate**
  for `*.apps.<cluster domain>`.
* For re-encrypt to an in-cluster service, the simplest pod cert is a **service serving certificate**: annotate the
  Service with `service.beta.openshift.io/serving-cert-secret-name: web-tls`; the service CA signs it, and the router
  trusts the service CA automatically, so `destinationCACertificate` can be omitted.
* `insecureEdgeTerminationPolicy: Redirect` sends HTTP clients a 302 to HTTPS. `Allow` serves plain HTTP too (edge and re-encrypt; the Route API rejects `Allow` on passthrough because the router
  has no plain-HTTP backend to send it to). Unset means `None`: HTTP requests get no route.

```bash
oc create route edge web --service=web --hostname=web.example.com --cert=tls.crt --key=tls.key --insecure-policy=Redirect
oc create route passthrough pay --service=pay --port=8443
oc create route reencrypt api --service=api --dest-ca-cert=service-ca.crt
```

Routes can also take their cert from a Secret via `spec.tls.externalCertificate` (Technology
Preview behind the `RouteExternalCertificate` feature gate in 4.16, **GA in 4.19**; the router's service account needs RBAC to `get`/`list`/`watch` that Secret), which lets cert-manager rotate certs without editing the Route.

## Decision table, runnable

```js run
function chooseTermination(req) {
  if (req.clientCertToPod) return { mode: "passthrough", why: "mTLS client certs must reach the pod" };
  if (req.encryptToPod && (req.pathRouting || req.inspectHeaders)) return { mode: "reencrypt", why: "router needs HTTP and hop to pod is TLS" };
  if (req.encryptToPod) return { mode: "reencrypt", why: "encrypt router-to-pod, keep router features" };
  return { mode: "edge", why: "simplest; router has the cert, pod speaks HTTP" };
}
const cases = {
  marketingSite: {},
  paymentsApi: { encryptToPod: true, pathRouting: true },
  bankMtls: { clientCertToPod: true },
  internalGrpc: { encryptToPod: true },
};
for (const [k, v] of Object.entries(cases)) console.log(k, "->", chooseTermination(v));
```

Then validate a route against the constraints in the table:

```js run
function validate(route) {
  const t = route.tls?.termination;
  const errs = [];
  if (t === "passthrough") {
    if (route.path && route.path !== "/") errs.push("passthrough cannot use path-based routing");
    if (route.tls.certificate) errs.push("passthrough routes carry no certificate");
    if (route.tls.insecureEdgeTerminationPolicy === "Allow") errs.push("Allow is not valid for passthrough");
  }
  if (t !== "reencrypt" && route.tls?.destinationCACertificate) errs.push("destinationCACertificate is only for reencrypt");
  return errs.length ? errs : ["ok"];
}
console.log(validate({ path: "/api", tls: { termination: "passthrough", insecureEdgeTerminationPolicy: "Allow" } }));
console.log(validate({ tls: { termination: "edge", insecureEdgeTerminationPolicy: "Allow" } }));
console.log(validate({ tls: { termination: "reencrypt", insecureEdgeTerminationPolicy: "Allow" } }));
```

## Exercise: pick the mode

Using `chooseTermination` rules, print the mode for each requirement set, comma-separated:
1. `{ inspectHeaders: true }`
2. `{ encryptToPod: true, inspectHeaders: true }`
3. `{ clientCertToPod: true, encryptToPod: true }`

```js exercise id=tls-pick
function chooseTermination(req) {
  // TODO: implement the decision table
  return "edge";
}
const reqs = [{ inspectHeaders: true }, { encryptToPod: true, inspectHeaders: true }, { clientCertToPod: true, encryptToPod: true }];
console.log(reqs.map(chooseTermination).join(","));
```

```text expect id=tls-pick
edge,reencrypt,passthrough
```

```js solution id=tls-pick
function chooseTermination(req) {
  if (req.clientCertToPod) return "passthrough";
  if (req.encryptToPod) return "reencrypt";
  return "edge";
}
const reqs = [{ inspectHeaders: true }, { encryptToPod: true, inspectHeaders: true }, { clientCertToPod: true, encryptToPod: true }];
console.log(reqs.map(chooseTermination).join(","));
```

## Interview check

**Q: Explain edge, passthrough and re-encrypt.**

> Edge: TLS ends at the router, router-to-pod is HTTP. Passthrough: the router forwards encrypted bytes by SNI and the
> pod terminates TLS. Re-encrypt: the router terminates the client TLS and opens a new TLS connection to the pod,
> validating the pod cert with the destination CA.

**Q: You need mutual TLS with client certificates verified by the app. Which mode?**

> Passthrough, because any mode where the router terminates TLS consumes the client handshake. You lose path
> routing and cookie stickiness. The alternative is router-side mTLS (IngressController `spec.clientTLS`) with the
> cert forwarded in `X-SSL-Client-Der`, but then the app trusts a header, so the router-to-pod hop must be protected.

**Q: Why can't a passthrough route use a path?**

> The router never decrypts the traffic, so it cannot see the HTTP request line; it only sees the SNI hostname in the
> TLS ClientHello.

**Q: How do you get a cert for the pod in a re-encrypt route without managing a CA?**

> Use the service CA: annotate the Service with `service.beta.openshift.io/serving-cert-secret-name`, mount the generated
> secret in the pod; the router trusts the service CA, so the route needs no destination CA.

**Q: An edge route returns the cluster's wildcard certificate instead of yours. Why?**

> The Route has no `certificate`/`key`, or they are invalid (key mismatch, wrong host in SAN), so the router falls back
> to the default certificate. Check `oc get route -o yaml` and the router logs.
