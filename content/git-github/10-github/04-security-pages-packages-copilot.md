---
title: Dependabot, code and secret scanning, Pages, Packages and Copilot
description: Supply-chain security on GitHub (dependency graph, Dependabot alerts, security and version updates, dependency review), CodeQL code scanning, secret scanning and push protection, GitHub Pages, Packages and GHCR, and Copilot features and policies.
minutes: 16
objectives:
  - Configure Dependabot version and security updates
  - Explain code scanning, secret scanning and push protection
  - Publish to Pages and GHCR, and describe Copilot's place in the workflow
---

## Explain it like I'm 10

GitHub includes tools that guard your code and tools that publish it. Security tools find risky libraries, risky code and leaked secrets. Pages hosts a website, Packages stores built software, and Copilot is an AI helper for writing code.

Think of a house. Dependabot is the inspector who checks whether any bricks you bought were recalled and brings replacements. Code scanning is a safety inspector reading your blueprints. Secret scanning is a guard who stops you from leaving the house keys taped to the front door, and push protection stops you before you even step outside.

Tiny example: your app uses library lodash 4.17.15, which has a known bug. Dependabot opens a PR upgrading to a fixed version. You try to push a file with an API key; push protection blocks the push.

Words to know:
- **Dependency graph**: the list of libraries your project uses.
- **Dependabot alerts / updates**: warnings / automatic upgrade PRs.
- **Dependency review**: shows new risky libraries in a PR.
- **CodeQL / code scanning**: analysis that finds security bugs in code.
- **Secret scanning / push protection**: finds leaked secrets / blocks pushes containing them.
- **GitHub Pages**: free static website hosting from a repo.
- **GHCR**: GitHub's container image registry.
- **Copilot**: GitHub's AI coding assistant, with admin policies.

## Dependencies: graph, alerts, updates

* **Dependency graph**: parsed from manifests and lockfiles (and submitted by build tools via the dependency
  submission API). The basis for everything else, and for SBOM export.
* **Dependabot alerts**: a dependency matches a GitHub Advisory Database entry.
* **Dependabot security updates**: automatic PRs that bump a vulnerable dependency to the minimum fixed version.
* **Dependabot version updates**: scheduled PRs keeping dependencies current, configured in `.github/dependabot.yml`.
* **Dependency review** (`actions/dependency-review-action`): fail a PR that *adds* a vulnerable or badly licensed
  dependency.

```yaml
# .github/dependabot.yml
version: 2
updates:
  - package-ecosystem: "npm"
    directory: "/"
    schedule: { interval: "weekly" }
    groups:
      dev-dependencies:
        dependency-type: "development"
        update-types: ["minor", "patch"]
    open-pull-requests-limit: 10
  - package-ecosystem: "github-actions"      # keeps SHA-pinned actions up to date
    directory: "/"
    schedule: { interval: "weekly" }
  - package-ecosystem: "docker"
    directory: "/"
    schedule: { interval: "monthly" }
```

Grouping cuts PR noise; auto-merge patch updates when CI is green (a small workflow using
`dependabot/fetch-metadata`), review majors by hand.

## Code scanning

**CodeQL** builds a database of your code and runs queries for vulnerabilities (injection, path traversal, unsafe
deserialization). "Default setup" enables it with one click; "advanced setup" is a workflow
(`github/codeql-action/init` + `analyze`). Results arrive as SARIF; any tool that emits SARIF (Semgrep, Trivy) can
upload via `github/codeql-action/upload-sarif`. **Copilot Autofix** proposes fixes for alerts. Rulesets can block
merges on high-severity code scanning results.

## Secret scanning and push protection

GitHub scans repository history (and issues, PRs, wikis) for credential patterns from hundreds of providers; for
public repos, providers are notified so they can revoke leaked tokens. **Push protection** blocks a push containing a
detected secret at push time (the developer can bypass with a reason, which is audited). Custom patterns for internal
token formats. Free for public repos; part of GitHub Secret Protection for private ones.

The essence of a scanner, without the provider-specific validation:

```python run
import re, math

PATTERNS = {
    "aws_access_key_id": r"\b(AKIA|ASIA)[0-9A-Z]{16}\b",
    "github_pat": r"\bghp_[A-Za-z0-9]{36}\b",
    "github_fine_grained": r"\bgithub_pat_[A-Za-z0-9_]{82}\b",
    "private_key": r"-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----",
}

def entropy(s):
    return -sum(s.count(c) / len(s) * math.log2(s.count(c) / len(s)) for c in set(s))

def scan(text):
    hits = []
    for n, line in enumerate(text.splitlines(), 1):
        for name, pat in PATTERNS.items():
            if re.search(pat, line):
                hits.append((n, name))
        m = re.search(r"(?i)(secret|token|password)\s*=\s*['\"]?([A-Za-z0-9+/=_-]{20,})", line)
        if m and entropy(m.group(2)) > 3.5:
            hits.append((n, "high_entropy_assignment"))
    return hits

sample = """aws_key = AKIAIOSFODNN7EXAMPLE
token = "ghp_""" + "a1B2" * 9 + """"
password = "aaaaaaaaaaaaaaaaaaaaaaaa"
SECRET = "q8Zr2LmP0vXs9KtYw3NbHc7JeUa"
-----BEGIN OPENSSH PRIVATE KEY-----"""
for hit in scan(sample):
    print(hit)
```

Real scanners add provider validity checks (is the token live?), allowlists and history scanning (gitleaks,
trufflehog).

## Pages

Static site hosting from a repository: publish from a branch/folder, or (recommended) from an Actions workflow with
`actions/upload-pages-artifact` + `actions/deploy-pages` (needs `pages: write` and `id-token: write`). Custom domains
with a `CNAME` and DNS records, enforced HTTPS, and Jekyll by default unless you add `.nojekyll` or build yourself.

## Packages and GHCR

GitHub Packages hosts npm, Maven, Gradle, NuGet, RubyGems and containers. Containers live in the **GitHub Container
Registry**, `ghcr.io/<owner>/<image>`, with permissions that can be linked to a repository. In Actions,
`GITHUB_TOKEN` with `packages: write` can push:

```yaml
permissions: { contents: read, packages: write, attestations: write, id-token: write }
steps:
  - uses: docker/login-action@v3
    with: { registry: ghcr.io, username: "${{ github.actor }}", password: "${{ secrets.GITHUB_TOKEN }}" }
  - uses: docker/build-push-action@v6
    with: { push: true, tags: "ghcr.io/${{ github.repository }}:${{ github.sha }}" }
  - uses: actions/attest-build-provenance@v2     # signed SLSA provenance via Sigstore
```

## Copilot

GitHub Copilot offers code completion in IDEs, Copilot Chat (IDE, github.com, mobile, CLI), Copilot code review on
PRs, the **Copilot coding agent** that can be assigned an issue and opens a PR from its own Actions-powered
environment, and Autofix for code scanning. Organisations control it with policies: which features and models are
enabled, content exclusions for sensitive paths, and the public-code-match filter. As a lead: treat its output like a
junior colleague's PR (review, tests, security scanning still apply), measure impact with real delivery metrics, and
set guidelines (custom instructions files like `.github/copilot-instructions.md`).

## Exercise

Write `find_secrets(text)` returning a sorted list of the *kinds* found, using: AWS key ids (`AKIA` + 16 uppercase
letters or digits), GitHub classic tokens (`ghp_` + 36 alphanumerics) and lines containing `PRIVATE KEY-----`.

```python exercise id=secret-scan
import re

def find_secrets(text):
    # TODO
    return []

blob = "id=AKIAABCDEFGHIJKLMNOP\nnothing here\nkey: ghp_" + "x" * 36 + "\n-----BEGIN RSA PRIVATE KEY-----\n"
print(find_secrets(blob))
print(find_secrets("AKIA123 is too short; ghp_short"))
```

```text expect id=secret-scan
['aws', 'github', 'private_key']
[]
```

```python solution id=secret-scan
import re

def find_secrets(text):
    kinds = set()
    if re.search(r"\bAKIA[0-9A-Z]{16}\b", text): kinds.add("aws")
    if re.search(r"\bghp_[A-Za-z0-9]{36}\b", text): kinds.add("github")
    if "PRIVATE KEY-----" in text: kinds.add("private_key")
    return sorted(kinds)

blob = "id=AKIAABCDEFGHIJKLMNOP\nnothing here\nkey: ghp_" + "x" * 36 + "\n-----BEGIN RSA PRIVATE KEY-----\n"
print(find_secrets(blob))
print(find_secrets("AKIA123 is too short; ghp_short"))
```

## Interview check

**Q: Dependabot security updates vs version updates?**
> Security updates are triggered by advisories and bump only vulnerable dependencies to a fixed version. Version updates run on a schedule from `dependabot.yml` and keep everything current, including GitHub Actions and Docker base images.

**Q: What does push protection add over secret scanning?**
> Scanning finds secrets already in the repository (then you must rotate). Push protection blocks the push before the secret lands, with audited bypass, which is far cheaper than cleanup.

**Q: How do you add a third-party scanner's results to GitHub?**
> Have it output SARIF and upload with `github/codeql-action/upload-sarif`; results appear in the Security tab and as PR annotations, and can gate merges via rulesets.

**Q: How do you publish a container from Actions without a long-lived registry password?**
> Push to GHCR with `GITHUB_TOKEN` (`packages: write`); for cloud registries use OIDC federation to get short-lived credentials. Add build provenance attestations.

**Q: How would you roll out Copilot responsibly in a team?**
> Enable via org policy with content exclusions for sensitive code, keep all existing gates (review, tests, CodeQL, secret scanning), write repository custom instructions, train people on prompting and verification, and measure impact with delivery and quality metrics rather than lines of code.
