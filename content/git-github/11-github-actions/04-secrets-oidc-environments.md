---
title: Secrets, variables, OIDC and environments
description: Repository, environment and organisation secrets and variables, masking, GITHUB_TOKEN permissions, OIDC federation to AWS/Azure/GCP without long-lived keys, the token's claims and trust conditions, and environments with required reviewers and wait timers.
minutes: 18
objectives:
  - Store and scope secrets and variables correctly
  - Configure OIDC so a workflow gets short-lived cloud credentials
  - Gate deployments with environments and approvals
---

## Explain it like I'm 10

Workflows often need passwords or keys, for example to deploy. Secrets keep them hidden. Variables hold non-secret settings. OIDC lets a workflow prove who it is to a cloud without storing any long-lived key. Environments add gates, like a human approval, before deploying.

Imagine a field trip. Instead of giving every child a permanent house key (a long-lived secret), the school gives the bus driver a one-day visitor badge, checked at the museum door against the school's name and the trip date. That badge is the OIDC token. The principal must sign off before the bus leaves for the big trip: an environment with required reviewers.

Tiny example: a deploy job requests an OIDC token. AWS checks the token says "repo: acme/app, branch: main" and then gives short-lived credentials for 1 hour.

Words to know:
- **Secret**: an encrypted value masked in logs.
- **Variable**: a plain, visible configuration value.
- **Masking**: hiding secret values as *** in logs.
- **Permissions**: what GITHUB_TOKEN is allowed to do.
- **OIDC**: a standard for short-lived identity tokens.
- **Claims**: facts inside the token, like repo and branch.
- **Trust condition**: the cloud's rule for which claims it accepts.
- **Environment**: a named deploy target with protection rules and its own secrets.

## Secrets and variables

* **Secrets** are encrypted; values are masked in logs (`***`). Levels: organisation (with repo access policy),
  repository, **environment**. The most specific wins.
* **Variables** (`vars.*`) are plain configuration (region, URLs); not masked.
* Fork PRs do not receive secrets (except `GITHUB_TOKEN`, read-only). Dependabot PRs use Dependabot secrets.
* Never `echo` a secret, never put it on a command line others can see; pass via `env:`. Derived values
  (base64 of a secret) are not masked unless you `::add-mask::` them.

```yaml
env:
  API_URL: ${{ vars.API_URL }}
steps:
  - run: ./publish.sh
    env:
      NPM_TOKEN: ${{ secrets.NPM_TOKEN }}
```

## OIDC: no long-lived cloud keys

Instead of storing an AWS access key as a secret, the job requests a signed **OIDC token** from GitHub
(`id-token: write`), and the cloud provider exchanges it for short-lived credentials if the token's claims match a
**trust policy** you configured.

```yaml
permissions:
  id-token: write      # allow requesting the OIDC JWT
  contents: read
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: production
    steps:
      - uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: arn:aws:iam::123456789012:role/gha-deploy
          aws-region: eu-west-1
      - run: aws s3 sync dist/ s3://my-site
```

The AWS role's trust policy trusts `token.actions.githubusercontent.com` and checks claims:

```json
{
  "Condition": {
    "StringEquals": {
      "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
      "token.actions.githubusercontent.com:sub": "repo:acme/shop:environment:production"
    }
  }
}
```

The `sub` claim's format depends on the trigger: `repo:OWNER/REPO:environment:NAME` (job with an environment),
`repo:OWNER/REPO:ref:refs/heads/main` (branch), `repo:OWNER/REPO:pull_request`, `repo:OWNER/REPO:ref:refs/tags/v1`.
Other claims: `repository`, `repository_owner`, `ref`, `sha`, `workflow`, `job_workflow_ref` (for reusable
workflows), `event_name`, `environment`, `runner_environment`. Azure (federated credentials) and GCP (Workload
Identity Federation) work the same way.

```python run
import base64, json, fnmatch

def b64url(d):
    return base64.urlsafe_b64encode(json.dumps(d, separators=(",", ":")).encode()).rstrip(b"=").decode()

def fake_github_oidc(**claims):
    # header.payload.signature; we skip real RS256 signing (a cloud provider verifies it against GitHub's JWKS)
    base = {"iss": "https://token.actions.githubusercontent.com", "aud": "sts.amazonaws.com"}
    return ".".join([b64url({"alg": "RS256", "kid": "demo"}), b64url({**base, **claims}), "sig"])

def decode(jwt):
    payload = jwt.split(".")[1]
    return json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))

def trust_allows(policy, claims):
    if claims["iss"] != "https://token.actions.githubusercontent.com": return False
    if claims["aud"] != policy["aud"]: return False
    return any(fnmatch.fnmatchcase(claims["sub"], p) for p in policy["sub_patterns"])

policy = {"aud": "sts.amazonaws.com", "sub_patterns": ["repo:acme/shop:environment:production"]}
tokens = {
    "prod deploy job": fake_github_oidc(sub="repo:acme/shop:environment:production", ref="refs/heads/main"),
    "feature branch": fake_github_oidc(sub="repo:acme/shop:ref:refs/heads/feature/x"),
    "fork PR":        fake_github_oidc(sub="repo:acme/shop:pull_request"),
    "other repo":     fake_github_oidc(sub="repo:evil/shop:environment:production"),
}
for name, tok in tokens.items():
    print(f"{name:16} sub={decode(tok)['sub']:42} allowed={trust_allows(policy, decode(tok))}")
print("too broad:", trust_allows({"aud": "sts.amazonaws.com", "sub_patterns": ["repo:acme/*"]},
                                  decode(tokens["fork PR"])))
```

A wildcard like `repo:acme/*` lets **any** workflow in any acme repo, including PR runs, assume the role. Pin the
repository and an environment or branch.

## Environments

An environment (`environment: production` on a job) adds:

* **Required reviewers** (up to 6 people/teams; one approval needed; optionally prevent self-review),
* **Wait timer** (delay in minutes), **deployment branch/tag rules** (only `main` or `v*` tags may deploy),
* environment-scoped **secrets and variables**, and custom deployment protection rules (third-party gates),
* a deployment history and URL in the UI.

Secrets of an environment are only released to the job after its protection rules pass, which is why the OIDC `sub`
pinned to an environment is strong: the role can only be assumed by jobs that passed the approval.

## Exercise

Write `allowed(policy, claims)` where `policy` has `aud`, `repo` and `refs` (a list of allowed `ref` values). Allow
only if `iss` is GitHub's issuer, `aud` matches, `repository` equals `repo`, and `ref` is in `refs`. Print the four
decisions.

```python exercise id=oidc
ISS = "https://token.actions.githubusercontent.com"

def allowed(policy, claims):
    # TODO
    return False

p = {"aud": "api://AzureADTokenExchange", "repo": "acme/shop", "refs": ["refs/heads/main", "refs/tags/v1.0.0"]}
base = {"iss": ISS, "aud": "api://AzureADTokenExchange", "repository": "acme/shop"}
print(allowed(p, {**base, "ref": "refs/heads/main"}))
print(allowed(p, {**base, "ref": "refs/heads/dev"}))
print(allowed(p, {**base, "ref": "refs/heads/main", "repository": "acme/shop-fork"}))
print(allowed(p, {**base, "ref": "refs/heads/main", "iss": "https://evil.example"}))
```

```text expect id=oidc
True
False
False
False
```

```python solution id=oidc
ISS = "https://token.actions.githubusercontent.com"

def allowed(policy, claims):
    return (claims.get("iss") == ISS and claims.get("aud") == policy["aud"]
            and claims.get("repository") == policy["repo"] and claims.get("ref") in policy["refs"])

p = {"aud": "api://AzureADTokenExchange", "repo": "acme/shop", "refs": ["refs/heads/main", "refs/tags/v1.0.0"]}
base = {"iss": ISS, "aud": "api://AzureADTokenExchange", "repository": "acme/shop"}
print(allowed(p, {**base, "ref": "refs/heads/main"}))
print(allowed(p, {**base, "ref": "refs/heads/dev"}))
print(allowed(p, {**base, "ref": "refs/heads/main", "repository": "acme/shop-fork"}))
print(allowed(p, {**base, "ref": "refs/heads/main", "iss": "https://evil.example"}))
```

## Interview check

**Q: Why use OIDC instead of storing cloud keys as secrets?**
> No long-lived credentials to leak or rotate; each job gets credentials valid for minutes, scoped by a trust policy on repository, branch or environment, and fully audited on both sides.

**Q: What does `id-token: write` do?**
> Allows the job to request an OIDC JWT from GitHub's token service. It does not grant write access to anything in the repository.

**Q: How do you make sure only approved production deploys can assume the role?**
> Put the job in a `production` environment with required reviewers and branch rules, and pin the trust policy's `sub` to `repo:org/repo:environment:production` (plus `aud`). PR or feature-branch runs then get tokens with a different `sub`.

**Q: A secret appears in a log as plain text. How?**
> The value was transformed (base64, JSON-escaped, split across lines) so masking did not match, or it was set as a variable, not a secret. Rotate it, then fix the workflow (`::add-mask::` derived values, avoid printing).

**Q: Environment secrets vs repository secrets?**
> Environment secrets are only available to jobs referencing that environment, after its protection rules (approvals, wait timer, branch restrictions) pass. Use them for deployment credentials.
