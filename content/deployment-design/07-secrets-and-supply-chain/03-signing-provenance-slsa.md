---
title: Signing, provenance and SLSA
description: Cosign keyless signing, attestations, SLSA build levels, and enforcing them at admission.
minutes: 13
objectives:
  - Explain what signing and provenance each prove
  - State the SLSA build levels
  - Write an admission decision
---

## Explain it like I'm 10

Signing proves who built a piece of software and that it has not been changed since. Provenance is a signed record of how and where it was built. SLSA is a set of levels describing how trustworthy a build process is. The cluster can check all this before running anything.

Think of a sealed jar of jam from a farm. The wax seal shows nobody opened it. The label says which farm, which day, from which strawberries. A strict shop only stocks jars with an unbroken seal and a label from an approved farm.

Tiny example: CI builds an image, signs it with cosign using a short-lived certificate tied to the CI's identity (keyless), and attaches provenance saying "built from repo acme/shop, commit 9f3, by GitHub Actions". The cluster's admission policy rejects any image without a valid signature from that workflow.

Words to know:
- **Signature**: cryptographic proof of who signed something.
- **Cosign / Sigstore**: tools and services for signing containers.
- **Keyless signing**: signing with a short-lived certificate tied to an identity.
- **Attestation**: a signed statement about an artifact.
- **Provenance**: a record of how an artifact was built.
- **SLSA levels**: graded requirements for build integrity.
- **Admission control**: checks the cluster runs before accepting a workload.

**Signing** proves who published an artifact and that it is unchanged. **Provenance** records how and where it was built. Sigstore's **cosign** supports keyless signing: the CI's OIDC identity gets a short-lived certificate from Fulcio, and the signature is logged in the Rekor transparency log.

```bash
cosign sign registry.example.com/cart@sha256:...
cosign verify registry.example.com/cart@sha256:... \
  --certificate-identity 'https://github.com/acme/cart/.github/workflows/release.yml@refs/heads/main' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com

cosign attest --predicate provenance.json --type slsaprovenance1 registry.example.com/cart@sha256:...
cosign verify-attestation --type slsaprovenance1 registry.example.com/cart@sha256:... \
  --certificate-identity '...' --certificate-oidc-issuer '...'
```

Verification must pin **both** identity and issuer: a broad regexp such as `github.com/acme/.*` trusts every workflow in the organisation. In cosign 3 the standard Sigstore bundle format is the default for signing and verification, and newer releases log to Rekor v2, so check older flags and scripts when you upgrade. Fulcio and Rekor trust roots are distributed through TUF.

**SLSA** v1.2 is the current spec, with two tracks, **Build** and **Source** (v1.1 had only Build and is retired). Build track levels:

| Level | Meaning |
|---|---|
| L0 | No guarantees |
| L1 | Provenance exists; can be unsigned |
| L2 | Hosted build platform signs provenance; resists tampering after the build |
| L3 | Hardened platform; isolates runs, and signing material is out of reach of build steps |

Signing is pointless unless something **verifies** it. Enforce at admission with Kyverno, Sigstore policy-controller or Gatekeeper, as covered in the Kubernetes track (`09-security-and-extension/04-admission-webhooks-and-policies`). Roll the policy out in audit mode first, otherwise you may block your own emergency fix.

```js run
const levels = ["none", "provenance", "signed by host", "hardened"];
levels.forEach((d, i) => console.log(`L${i}: ${d}`));
```

## Exercise: admission decision

```js exercise id=admit
// Rules in order, return first denial reason or "allow":
// no digest (image lacks "@sha256:") -> "deny:digest"
// !signed -> "deny:signature"
// signer not in trusted -> "deny:signer"
// slsa < minLevel -> "deny:slsa"
function admit(img, trusted, minLevel) {
  return ""; // TODO
}
const good = { image: "r/a@sha256:1", signed: true, signer: "ci", slsa: 3 };
console.log(admit(good, ["ci"], 2));
console.log(admit({ ...good, image: "r/a:1" }, ["ci"], 2));
console.log(admit({ ...good, signed: false }, ["ci"], 2));
console.log(admit({ ...good, signer: "bob" }, ["ci"], 2));
console.log(admit({ ...good, slsa: 1 }, ["ci"], 2));
```

```text expect id=admit
allow
deny:digest
deny:signature
deny:signer
deny:slsa
```

```js solution id=admit
function admit(img, trusted, minLevel) {
  if (!img.image.includes("@sha256:")) return "deny:digest";
  if (!img.signed) return "deny:signature";
  if (!trusted.includes(img.signer)) return "deny:signer";
  if (img.slsa < minLevel) return "deny:slsa";
  return "allow";
}
const good = { image: "r/a@sha256:1", signed: true, signer: "ci", slsa: 3 };
console.log(admit(good, ["ci"], 2));
console.log(admit({ ...good, image: "r/a:1" }, ["ci"], 2));
console.log(admit({ ...good, signed: false }, ["ci"], 2));
console.log(admit({ ...good, signer: "bob" }, ["ci"], 2));
console.log(admit({ ...good, slsa: 1 }, ["ci"], 2));
```

## Interview check

**Q: Signature vs provenance?**
> A signature ties an artifact to an identity. Provenance states the source, builder and inputs. You usually sign the provenance too.

**Q: What does keyless mean in cosign?**
> No long-lived private key: an ephemeral key is bound by a short certificate to an OIDC identity and recorded in a transparency log.

**Q: Would SLSA have stopped SolarWinds?**
> It targets build integrity, and hardened, isolated builds raise the bar substantially. It doesn't address malicious source or compromised dependencies by itself.

**Q: What's the difference between L2 and L3?**
> L2 protects after the build with hosted, signed provenance. L3 also resists tampering during the build through isolation and protected signing keys.

**Q: Where do you enforce all this?**
> At cluster admission and at promotion, verifying identity and attestations, starting in audit mode.
