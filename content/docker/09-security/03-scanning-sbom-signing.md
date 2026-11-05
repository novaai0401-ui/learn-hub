---
title: Image scanning, SBOMs and signing
description: Scan with Trivy and gate on severity, generate SBOMs and provenance, and sign and verify images with cosign keyless signing.
minutes: 15
objectives:
  - Run Trivy and design a CI gate (severity, fixable-only, ignore file)
  - Explain SBOMs (SPDX, CycloneDX) and SLSA provenance attestations
  - Sign and verify an image with cosign, keyless via Sigstore, and enforce it at admission
---

## Explain it like I'm 10

Images contain lots of software, and some of it may have known security holes. Scanning finds them. An SBOM lists every ingredient. Signing proves an image really came from your pipeline and was not swapped.

Think of food packaging. A scanner is a safety inspector checking ingredients against a list of recalls. An SBOM is the ingredients label. A signature is a tamper-proof seal from the factory: if it is broken or missing, you do not eat it.

Tiny example: Trivy scans the web image and finds 2 HIGH issues that already have fixes. The CI gate fails because the rule is "no fixable HIGH or CRITICAL issues". After updating the base image, the scan passes. CI generates an SBOM and signs the image with cosign. The cluster refuses any image without a valid signature.

**Words to know**
- **Vulnerability (CVE)**: a known security flaw with an id.
- **Severity**: how serious a flaw is: low, medium, high, critical.
- **Trivy**: a popular image scanner.
- **SBOM**: software bill of materials, a list of all components.
- **Provenance**: a record of how and where an image was built.
- **cosign**: a tool for signing and verifying images.
- **Keyless signing**: signing using a short-lived certificate tied to an identity, rather than a stored private key.
- **CI gate**: a pipeline step that stops a release if checks fail.

## Scanning with Trivy

```bash
trivy image --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 ghcr.io/acme/web:sha-3f9a1c2
trivy fs --scanners vuln,secret,misconfig .     # lockfiles, leaked secrets, Dockerfile/K8s misconfig
```

Sample output:

```text
ghcr.io/acme/web:sha-3f9a1c2 (debian 12.7)
Total: 2 (HIGH: 2, CRITICAL: 0)
┌──────────┬────────────────┬──────────┬────────┬───────────────────┬───────────────┐
│ Library  │ Vulnerability  │ Severity │ Status │ Installed Version │ Fixed Version │
├──────────┼────────────────┼──────────┼────────┼───────────────────┼───────────────┤
│ libssl3  │ CVE-2024-XXXXX │ HIGH     │ fixed  │ 3.0.14-1~deb12u1  │ 3.0.15-1~deb12u1 │
node_modules (node-pkg)
│ cross-spawn │ CVE-2024-21538 │ HIGH │ fixed │ 7.0.3 │ 7.0.5 │
```

A workable gate: fail on **fixable** HIGH/CRITICAL, record the rest; time-boxed exceptions in `.trivyignore` with a
reason. Scan in CI **and** continuously in the registry (new CVEs appear for old images). Alternatives: Grype, Snyk,
Docker Scout, Red Hat Quay/ACS (StackRox) on OpenShift.

Most findings come from the base image: switching to slim/distroless/UBI-minimal or rebuilding on a fresh base fixes
more than any code change. Rebuild regularly even without code changes.

## SBOMs and provenance

An **SBOM** (software bill of materials) lists every package in the image, in **SPDX** or **CycloneDX** format. When
the next log4shell lands, you query SBOMs instead of rescanning everything.

```bash
syft ghcr.io/acme/web:sha-3f9a1c2 -o cyclonedx-json > sbom.json
docker buildx build --sbom=true --provenance=mode=max -t ghcr.io/acme/web:sha-3f9a1c2 --push .
```

BuildKit attaches the SBOM and **SLSA provenance** (what source, builder and parameters produced the image) as
attestations in the image index. `mode=max` includes build args: one more reason to keep secrets out of ARGs.

## Signing with cosign

```bash
# keyless: OIDC identity of the CI job -> short-lived cert from Fulcio, signature logged in Rekor
cosign sign --yes ghcr.io/acme/web@sha256:7e1d...
cosign verify ghcr.io/acme/web@sha256:7e1d... \
  --certificate-identity-regexp 'https://github.com/acme/web/.github/workflows/release.yml@.*' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
cosign attest --predicate sbom.json --type cyclonedx ghcr.io/acme/web@sha256:7e1d...
```

* Always sign the **digest**, not a tag.
* Enforce at deploy time: Kyverno `verifyImages`, Sigstore policy-controller, or OpenShift/ACS policies; a pod with an
  unsigned image or wrong signer is rejected.
* Key-based signing (`cosign generate-key-pair`, keys in KMS) is the alternative where keyless is not allowed.

## Simulation: CI gate

```js setup
const SEV = { LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 };
function gate(findings, { minSeverity = "HIGH", ignoreUnfixed = true, ignore = [] } = {}) {
  const blocking = findings.filter((f) =>
    SEV[f.severity] >= SEV[minSeverity] && !(ignoreUnfixed && !f.fixed) && !ignore.includes(f.id));
  return { pass: blocking.length === 0, blocking: blocking.map((f) => `${f.id} ${f.pkg}`) };
}
const findings = [
  { id: "CVE-A", pkg: "libssl3", severity: "HIGH", fixed: true },
  { id: "CVE-B", pkg: "zlib1g", severity: "CRITICAL", fixed: false },
  { id: "CVE-C", pkg: "cross-spawn", severity: "HIGH", fixed: true },
  { id: "CVE-D", pkg: "tar", severity: "MEDIUM", fixed: true },
];
```

```js run
console.log(gate(findings));
console.log(gate(findings, { ignoreUnfixed: false }));
```

## Exercise: tune the gate

With a time-boxed exception for `CVE-C` (in the ignore list) and fixable-only, gating on HIGH, does the build pass?
Then what if you gate on MEDIUM? Print both results.

```js exercise id=gate-tune
// TODO: two console.log(gate(...)) calls
```

```text expect id=gate-tune
{
  "pass": false,
  "blocking": [
    "CVE-A libssl3"
  ]
}
{
  "pass": false,
  "blocking": [
    "CVE-A libssl3",
    "CVE-D tar"
  ]
}
```

```js solution id=gate-tune
console.log(gate(findings, { ignore: ["CVE-C"] }));
console.log(gate(findings, { ignore: ["CVE-C"], minSeverity: "MEDIUM" }));
```

## Interview check

**Q: How do you handle the flood of CVEs a scanner reports?**
> Gate only on fixable HIGH/CRITICAL, shrink the base (slim/distroless/hardened), rebuild often on patched bases, track
> exceptions with expiry, and prioritise by reachability and exposure (EPSS/KEV). Continuous registry scanning catches new CVEs.

**Q: What is an SBOM and why do you want one?**
> A machine-readable inventory of everything in the image (SPDX or CycloneDX). It answers "where are we running library X
> version Y?" instantly, feeds vulnerability management and is increasingly a compliance requirement.

**Q: How does keyless cosign signing work?**
> The CI job authenticates with its OIDC token to Fulcio, gets a short-lived certificate binding the workflow identity to
> an ephemeral key, signs the digest, and the signature is recorded in the Rekor transparency log. Verification checks the
> identity and issuer, not a long-lived key.

**Q: How do you make sure only signed images run in the cluster?**
> An admission controller (Kyverno verifyImages, Sigstore policy-controller, ACS) that verifies signatures and
> attestations for the image digest against allowed identities and rejects the pod otherwise.

**Q: Why sign digests and not tags?**
> Tags move. A signature on a tag-resolved digest at signing time says nothing about what the tag points to later;
> verification and deployment should both use the digest.
