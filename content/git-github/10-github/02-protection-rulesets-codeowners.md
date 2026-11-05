---
title: Branch protection, rulesets and CODEOWNERS
description: Protecting main with required reviews and status checks, rulesets (layering, targets, bypass, evaluate mode, push rules), CODEOWNERS syntax and last-match-wins semantics, with a from-scratch CODEOWNERS resolver.
minutes: 16
objectives:
  - Configure protection for main and release branches
  - Explain rulesets vs classic branch protection
  - Resolve CODEOWNERS for a file by hand and in code
---

## Explain it like I'm 10

Branch protection and rulesets are GitHub rules that stop risky changes to important branches, like requiring reviews and passing tests before merging into main. CODEOWNERS is a file that says which people must review which parts of the code.

Think of a school with a front gate rule: "No one enters without a badge and a teacher's okay." Different rooms have their own keyholders: the science teacher must approve anything in the lab. CODEOWNERS is that list of room keyholders.

Tiny example: CODEOWNERS has "* @team-core" and then "/payments/ @team-pay". A change in payments/charge.js is matched by both lines, but the last matching line wins, so @team-pay must review.

Where the picture stops working: unlike most rule lists where the first match wins, CODEOWNERS uses the last match.

Words to know:
- **Branch protection**: older per-branch settings like required reviews.
- **Ruleset**: newer, layerable rules targeting branches, tags or pushes.
- **Status check**: an automated test that must pass.
- **Bypass**: people or apps allowed to skip a rule.
- **Evaluate mode**: a ruleset that reports but does not block, for trying it out.
- **CODEOWNERS**: a file mapping paths to required reviewers.

## What to protect

For `main` (and `release/*`), the usual set:

* Require a pull request, **1-2 approvals**, dismiss stale approvals when new commits are pushed, require review from
  **Code Owners**, require approval of the most recent push (someone other than the pusher).
* Require **status checks** to pass (name the CI jobs), and optionally branches to be up to date (or a merge queue).
* Require conversation resolution, **linear history**, **signed commits**, deployments to succeed.
* Block force pushes and deletions. Restrict who can push. Decide whether admins can bypass.

## Rulesets

Rulesets (newer than classic branch protection) are named sets of rules with:

* **Targets**: branch or tag name patterns (`main`, `release/**`, `refs/tags/v*`), default branch, many repos at the
  organisation level (by name pattern or custom property).
* **Layering**: several rulesets can apply; the most restrictive combination wins.
* **Bypass list**: roles, teams or apps (e.g. a release bot) allowed to bypass, always or only via PR.
* **Enforcement**: Active, Disabled, or **Evaluate** (log what would be blocked; Enterprise) for safe rollout.
* Extra rules: commit message / author email / branch name patterns (metadata restrictions), and **push rules**
  (block file paths, extensions, or sizes anywhere in the repo's push).
* Visible to anyone with read access, so contributors can see why a push was rejected.

```bash
gh api repos/acme/shop/rulesets --jq '.[].name'
gh api repos/acme/shop/rules/branches/main            # effective rules for a branch
```

## CODEOWNERS

`.github/CODEOWNERS` (or root or `docs/`) maps path patterns to owners (users, `@org/team`, emails). Owners are
requested automatically on PRs touching their files, and with "Require review from Code Owners" their approval is
required. Syntax mostly follows `.gitignore`, with one rule to remember: **the last matching pattern wins**.

```text
# .github/CODEOWNERS
*                   @acme/maintainers
*.js                @acme/frontend
/docs/              @acme/docs
/src/payments/      @acme/payments @alice
/src/payments/README.md               # no owner: overrides the line above for this file
```

```python run
import fnmatch

def to_regexish(pattern):
    """Return a matcher implementing the common CODEOWNERS rules (simplified)."""
    anchored = pattern.startswith("/")
    p = pattern.lstrip("/")
    def match(path):
        if p.endswith("/"):                               # directory: everything under it
            prefix = p
            return path.startswith(prefix) if anchored else ("/" + path).find("/" + prefix) != -1
        if "/" in p or anchored:                          # contains a slash: relative to repo root
            return fnmatch.fnmatch(path, p) or fnmatch.fnmatch(path, p + "/*")
        return fnmatch.fnmatch(path.rsplit("/", 1)[-1], p)  # bare name or glob: matches at any depth
    return match

def owners(codeowners, path):
    result = []
    for line in codeowners.strip().splitlines():
        line = line.split("#", 1)[0].strip()
        if not line:
            continue
        pattern, *who = line.split()
        if to_regexish(pattern)(path):
            result = who                                  # last match wins
    return result

CO = """
*                       @acme/maintainers
*.js                    @acme/frontend
/docs/                  @acme/docs
/src/payments/          @acme/payments @alice
/src/payments/README.md
"""
for f in ["README.md", "web/app.js", "docs/guide.md", "src/payments/charge.js", "src/payments/README.md"]:
    print(f, "->", owners(CO, f) or "(no owner)")
```

The simplified matcher ignores `**` edge cases and escaping; GitHub's real implementation also validates syntax and
shows errors in the file view. Note `src/payments/charge.js` matches `*.js` too, but the later `/src/payments/` line
wins.

## Exercise

Using `owners()` from above (copied in the starter), add a rule so that everything under `/infra/` is owned by
`@acme/sre`, but `/infra/README.md` is owned by `@acme/docs`. Print the owners for the three paths.

```python exercise id=codeowners
import fnmatch

def to_regexish(pattern):
    anchored = pattern.startswith("/")
    p = pattern.lstrip("/")
    def match(path):
        if p.endswith("/"):
            return path.startswith(p) if anchored else ("/" + path).find("/" + p) != -1
        if "/" in p or anchored:
            return fnmatch.fnmatch(path, p) or fnmatch.fnmatch(path, p + "/*")
        return fnmatch.fnmatch(path.rsplit("/", 1)[-1], p)
    return match

def owners(codeowners, path):
    result = []
    for line in codeowners.strip().splitlines():
        line = line.split("#", 1)[0].strip()
        if not line:
            continue
        pattern, *who = line.split()
        if to_regexish(pattern)(path):
            result = who
    return result

CO = """
*   @acme/maintainers
"""  # TODO: add two lines

for f in ["infra/k8s/deploy.yaml", "infra/README.md", "app/main.py"]:
    print(f, owners(CO, f))
```

```text expect id=codeowners
infra/k8s/deploy.yaml ['@acme/sre']
infra/README.md ['@acme/docs']
app/main.py ['@acme/maintainers']
```

```python solution id=codeowners
import fnmatch

def to_regexish(pattern):
    anchored = pattern.startswith("/")
    p = pattern.lstrip("/")
    def match(path):
        if p.endswith("/"):
            return path.startswith(p) if anchored else ("/" + path).find("/" + p) != -1
        if "/" in p or anchored:
            return fnmatch.fnmatch(path, p) or fnmatch.fnmatch(path, p + "/*")
        return fnmatch.fnmatch(path.rsplit("/", 1)[-1], p)
    return match

def owners(codeowners, path):
    result = []
    for line in codeowners.strip().splitlines():
        line = line.split("#", 1)[0].strip()
        if not line:
            continue
        pattern, *who = line.split()
        if to_regexish(pattern)(path):
            result = who
    return result

CO = """
*   @acme/maintainers
/infra/   @acme/sre
/infra/README.md   @acme/docs
"""

for f in ["infra/k8s/deploy.yaml", "infra/README.md", "app/main.py"]:
    print(f, owners(CO, f))
```

## Interview check

**Q: How would you protect `main` for a 30-person team?**
> A ruleset on the default branch: PR required with 1-2 approvals, code owner review, dismiss stale approvals, approval of the latest push, required CI checks, conversation resolution, linear history (if squash policy), block force-push and deletion, merge queue for throughput, and a minimal bypass list (a release app, not people).

**Q: Rulesets vs classic branch protection?**
> Rulesets can be defined at org level across many repos, layer with each other, target tags, support bypass lists and evaluate mode, add metadata and push rules, and are visible to all readers. Classic protection is per-branch-pattern per-repo.

**Q: CODEOWNERS: which rule applies when several match?**
> The last matching line in the file. Put broad defaults first and specific paths later.

**Q: Does CODEOWNERS enforce anything on its own?**
> It only auto-requests reviewers. Enforcement comes from "Require review from Code Owners" in protection/rulesets. Owners also need write access, and the CODEOWNERS file on the base branch is the one that counts.

**Q: How do you stop people committing 200 MB files or `.env` files?**
> Push rules in a ruleset (max file size, blocked paths/extensions), secret scanning push protection, plus local pre-commit hooks for fast feedback.
