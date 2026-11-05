---
title: SLSA, SBOMs and artifact signing
description: Supply-chain threats, SLSA v1.0 build levels, provenance, SBOM formats, cosign signing and attestation, and verifying at deploy time.
minutes: 17
objectives:
  - Map supply-chain attacks to the controls that stop them
  - Explain SLSA v1.0 build levels and what provenance proves
  - Generate, sign and verify SBOMs and images in a pipeline
---

## Explain it like I'm 10

Your software is built from your code plus many other people's libraries and tools. Supply-chain security protects that chain: knowing what is inside (SBOM), proving how it was built (provenance, SLSA) and proving who built it (signing), then checking all this before running it.

Think of a sandwich shop. The ingredients list on the wrapper is the SBOM. A sticker saying "made in kitchen 3 at 9:00 from today's bread" is provenance. A tamper-proof seal is the signature. The shop refuses any sandwich without an intact seal and a known kitchen.

Tiny example: CI builds image shop:1.9, generates a CycloneDX SBOM, and cosign signs the image and attaches SLSA provenance. In the cluster, an admission policy checks the signature came from the company's CI workflow; an unsigned image is rejected.

Words to know:
- **Supply chain**: everything that goes into building and delivering software.
- **SLSA**: a framework of build levels for supply-chain integrity.
- **Provenance**: a record of how, where and from what an artifact was built.
- **SBOM**: a list of all components in a piece of software.
- **SPDX / CycloneDX**: SBOM formats.
- **cosign / Sigstore**: tools and services for signing and verifying.
- **Attestation**: a signed statement about an artifact.

## Threats

| Attack | Real-world example | Control |
|---|---|---|
| Compromised build system injects code | SolarWinds (2020) | Hardened, isolated builders; non-forgeable provenance (SLSA L3) |
| Malicious dependency / typosquat / protestware | event-stream (2018), `ua-parser-js` hijack (2021) | Lockfiles, `npm ci`, dependency review, allowlists, provenance for packages |
| Compromised maintainer / backdoor | xz-utils (2024) | Reproducible builds, review, SBOM-based impact analysis |
| Leaked CI secret used to publish | codecov bash uploader (2021) | Short-lived OIDC credentials, least privilege, secret scanning |
| Tampered artifact between build and deploy | registry write access abuse | Signing + verification at admission |
| Vulnerable component | Log4Shell (2021) | SBOM + continuous scanning to find where it runs |

## SLSA v1.0 (Build track)

SLSA (Supply-chain Levels for Software Artifacts, OpenSSF) v1.0 defines Build levels:

| Level | Requirement (summary) |
|---|---|
| Build L0 | Nothing |
| Build L1 | **Provenance exists**: the build platform produces provenance describing how the artifact was built |
| Build L2 | **Hosted build platform**, provenance **signed** by the platform (consumers can verify it came from the builder) |
| Build L3 | **Hardened builds**: runs isolated from each other, signing material not accessible to user-defined build steps, so provenance is non-forgeable |

Provenance is an **in-toto attestation** whose predicate type is `https://slsa.dev/provenance/v1`, stating the subject digests, the builder id, the build type and external parameters (repo, ref, workflow), and resolved dependencies. Generators: Tekton Chains, GitHub artifact attestations (`actions/attest-build-provenance`), `slsa-github-generator`, Harness SCS, GitLab.

## SBOMs

A **Software Bill of Materials** lists components (name, version, purl, licence, hashes). Formats: **SPDX** (ISO/IEC 5962:2021) and **CycloneDX** (OWASP, also used for VEX). Generate from the image or source:

```bash
syft quay.io/acme/shop-web@sha256:9f2c... -o cyclonedx-json > sbom.cdx.json
grype sbom:sbom.cdx.json --fail-on critical
```

```text
Sample output
NAME          INSTALLED  FIXED-IN  TYPE  VULNERABILITY        SEVERITY
cross-spawn   7.0.3      7.0.5     npm   GHSA-3xgq-45jj-v275  High
busybox       1.36.1-r15           apk   CVE-2023-42363       Medium
```

SBOM value comes later: when the next Log4Shell lands you query "which running images contain this component?" in minutes. **VEX** documents state whether a vulnerability is actually exploitable in your product (`not_affected`, with justification), reducing noise.

## Signing with cosign (Sigstore)

```bash
# Key-based
cosign sign --key k8s://ci/cosign quay.io/acme/shop-web@sha256:9f2c...
cosign attest --key k8s://ci/cosign --type cyclonedx --predicate sbom.cdx.json quay.io/acme/shop-web@sha256:9f2c...
# Keyless (OIDC identity of the CI job -> short-lived Fulcio cert, logged in Rekor)
cosign sign quay.io/acme/shop-web@sha256:9f2c...
cosign verify quay.io/acme/shop-web@sha256:9f2c... \
  --certificate-identity-regexp '^https://github.com/acme/shop-web/.github/workflows/release.yml@refs/heads/main$' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
```

Always sign and verify **digests**, not tags. Enforce at deploy: Kyverno `verifyImages`, Sigstore policy-controller, OpenShift/ACS policies, or a Harness policy step before deploy.

## Simulation: verification at admission

```js run
// Toy signature: HMAC-like hash of digest with a key (real cosign uses ECDSA/Ed25519 and X.509 identities).
const sig = (digest, key) => [...(digest + key)].reduce((a, c) => (a * 131 + c.charCodeAt(0)) >>> 0, 1).toString(16);
const trustedKey = "ci-key";
const registry = {
  "sha256:9f2c": { signature: sig("sha256:9f2c", "ci-key"), provenance: { builder: "https://tekton.acme/chains", repo: "github.com/acme/shop-web", ref: "refs/heads/main" } },
  "sha256:dead": { signature: sig("sha256:dead", "attacker-key"), provenance: { builder: "laptop", repo: "github.com/evil/shop-web", ref: "refs/heads/x" } },
};
function admit(digest) {
  const e = registry[digest];
  if (!e) return `deny ${digest}: no signature`;
  if (e.signature !== sig(digest, trustedKey)) return `deny ${digest}: signature not from trusted key`;
  return `allow ${digest}`;
}
["sha256:9f2c", "sha256:dead", "sha256:beef"].forEach(d => console.log(admit(d)));
```

## Exercise: verify provenance policy

`verifyProvenance(att, policy)` returns `"pass"` or `"fail: <reasons>"` (joined by `"; "`, checked in this order): predicate type must equal `https://slsa.dev/provenance/v1` (`wrong predicate type`); `att.subject` must contain `policy.digest` (`subject mismatch`); builder id must be in `policy.trustedBuilders` (`untrusted builder <id>`); source repo must equal `policy.repo` (`unexpected repo <repo>`); ref must match `policy.refPattern` regex (`unexpected ref <ref>`).

```js exercise id=slsa-verify
function verifyProvenance(att, policy) {
  // TODO
  return "pass";
}
const policy = { digest: "sha256:9f2c", trustedBuilders: ["https://tekton.acme/chains"], repo: "github.com/acme/shop-web", refPattern: "^refs/(heads/main|tags/v.+)$" };
const good = { predicateType: "https://slsa.dev/provenance/v1", subject: ["sha256:9f2c"], builder: "https://tekton.acme/chains", repo: "github.com/acme/shop-web", ref: "refs/tags/v1.8.0" };
console.log(verifyProvenance(good, policy));
console.log(verifyProvenance({ ...good, ref: "refs/heads/feature/x" }, policy));
console.log(verifyProvenance({ ...good, predicateType: "https://slsa.dev/provenance/v0.2", subject: ["sha256:0000"], builder: "laptop" }, policy));
```

```text expect id=slsa-verify
pass
fail: unexpected ref refs/heads/feature/x
fail: wrong predicate type; subject mismatch; untrusted builder laptop
```

```js solution id=slsa-verify
function verifyProvenance(att, policy) {
  const r = [];
  if (att.predicateType !== "https://slsa.dev/provenance/v1") r.push("wrong predicate type");
  if (!att.subject.includes(policy.digest)) r.push("subject mismatch");
  if (!policy.trustedBuilders.includes(att.builder)) r.push(`untrusted builder ${att.builder}`);
  if (att.repo !== policy.repo) r.push(`unexpected repo ${att.repo}`);
  if (!new RegExp(policy.refPattern).test(att.ref)) r.push(`unexpected ref ${att.ref}`);
  return r.length ? `fail: ${r.join("; ")}` : "pass";
}
const policy = { digest: "sha256:9f2c", trustedBuilders: ["https://tekton.acme/chains"], repo: "github.com/acme/shop-web", refPattern: "^refs/(heads/main|tags/v.+)$" };
const good = { predicateType: "https://slsa.dev/provenance/v1", subject: ["sha256:9f2c"], builder: "https://tekton.acme/chains", repo: "github.com/acme/shop-web", ref: "refs/tags/v1.8.0" };
console.log(verifyProvenance(good, policy));
console.log(verifyProvenance({ ...good, ref: "refs/heads/feature/x" }, policy));
console.log(verifyProvenance({ ...good, predicateType: "https://slsa.dev/provenance/v0.2", subject: ["sha256:0000"], builder: "laptop" }, policy));
```

## Interview check

**Q: Explain SLSA Build levels 1 to 3.**
> L1: provenance exists. L2: built on a hosted platform that signs the provenance. L3: hardened platform with isolated builds where user steps cannot access signing keys, so provenance cannot be forged.

**Q: What is the difference between an SBOM and provenance?**
> An SBOM lists what is inside the artifact (components and versions). Provenance states how, where and from what source the artifact was built. You want both, attached to the digest and signed.

**Q: Keyless signing: what is signed with what?**
> Cosign gets a short-lived certificate from Fulcio binding an ephemeral key to the CI job's OIDC identity, signs the digest, and records it in the Rekor transparency log; verifiers check the identity (workflow, repo, ref) and issuer rather than a long-lived key.

**Q: Where do you enforce signatures?**
> At admission in the cluster (Kyverno, Sigstore policy-controller, ACS), and optionally as a pipeline gate before deploy. Admission is the last line because it also catches deploys that bypass the pipeline.

**Q: How do SBOMs help in a zero-day?**
> You query an SBOM inventory to find every artifact and running workload containing the vulnerable component and version, instead of rescanning everything.
