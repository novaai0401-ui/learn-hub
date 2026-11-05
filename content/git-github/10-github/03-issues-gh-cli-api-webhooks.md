---
title: Issues, Projects, the gh CLI, the API and webhooks
description: Issues, labels, templates and Projects, the gh CLI for daily work and scripting, REST and GraphQL APIs with pagination and rate limits, GitHub Apps vs tokens, and verifying webhook signatures from scratch.
minutes: 16
objectives:
  - Use issues, labels, templates and Projects for planning
  - Script GitHub with gh and the REST/GraphQL APIs
  - Verify a webhook's X-Hub-Signature-256 correctly
---

## Explain it like I'm 10

This lesson covers GitHub's work-tracking and automation tools: issues and projects to plan work, the gh command-line tool, the APIs for programs to talk to GitHub, and webhooks that let GitHub notify your server when something happens.

Think of a school office. Issues are request forms. Projects are the big board on the wall showing every form's status. The gh tool is a quick phone line to the office. The API is the official form programs can fill in. A webhook is the office calling you when your form is updated, with a secret password so you know the call is real.

Tiny example: "gh pr list" shows open PRs. A GitHub App calls the REST API page by page, 100 items at a time. When a PR opens, GitHub sends your server a webhook with a signature header; your server recomputes the signature with the shared secret and rejects it if they do not match.

Words to know:
- **Issue / label / template**: a tracked task / a tag on it / a starting form.
- **gh CLI**: GitHub's command-line tool.
- **REST / GraphQL**: two API styles: many fixed URLs / one query language.
- **Pagination**: getting results in pages.
- **Rate limit**: how many API calls you may make per hour.
- **GitHub App**: an installable integration with fine-grained permissions.
- **Webhook signature**: an HMAC code proving the message came from GitHub.

## Issues and Projects

Issues track bugs and work: labels, assignees, milestones, **sub-issues** and issue types, templates and **issue
forms** (`.github/ISSUE_TEMPLATE/bug.yml`), and closing keywords from PRs (`Fixes #12`). **Projects** are tables,
boards and roadmaps over issues and PRs from many repos, with custom fields (status, priority, iteration, estimate)
and built-in automations. **Discussions** hold Q&A that is not actionable work.

## The gh CLI

```bash
gh auth login                                  # browser or token; gh auth status
gh repo clone acme/shop && gh repo create acme/new --private --template acme/tmpl
gh issue create -t "Crash on login" -l bug -a @me
gh issue list -l bug --state open --json number,title --jq '.[].title'
gh pr status; gh pr checks 123 --watch
gh run list --workflow ci.yml; gh run watch; gh run rerun 987 --failed
gh workflow run deploy.yml -f env=staging      # workflow_dispatch with inputs
gh secret set NPM_TOKEN < token.txt            # repository secret
gh api repos/{owner}/{repo}/pulls --paginate --jq '.[].title'
gh api graphql -f query='query { viewer { login } }'
gh extension install github/gh-copilot
```

## REST vs GraphQL

* **REST** (`https://api.github.com`): resource URLs, `Link` header pagination (`per_page` up to 100), versioned with
  the `X-GitHub-Api-Version` header. Rate limits: 60/hour unauthenticated, 5,000/hour for a user token, more for
  GitHub Apps on large orgs; check `X-RateLimit-Remaining` and back off on `403`/`429` with `Retry-After`.
* **GraphQL** (`/graphql`): one request for nested data, cursor pagination (`pageInfo { endCursor hasNextPage }`),
  rate limited by query cost points.

Authentication options, most to least preferred for automation: **GitHub App** installation tokens (short-lived,
fine-grained permissions, not tied to a person), `GITHUB_TOKEN` inside Actions, **fine-grained personal access
tokens** (repo-scoped, expiring), classic PATs (broad, avoid).

```python run
import re

def parse_link(header):
    """Parse GitHub's Link header into {rel: url}."""
    return {rel: url for url, rel in re.findall(r'<([^>]+)>;\s*rel="(\w+)"', header)}

link = ('<https://api.github.com/repositories/1/issues?page=2>; rel="next", '
        '<https://api.github.com/repositories/1/issues?page=9>; rel="last"')
links = parse_link(link)
print(links["next"].split("?")[1], links["last"].split("?")[1])

# A paginator against a fake API: follow rel="next" until it disappears
PAGES = {1: (["#1", "#2"], 2), 2: (["#3", "#4"], 3), 3: (["#5"], None)}
def fake_get(page):
    items, nxt = PAGES[page]
    header = f'<https://api.github.com/x?page={nxt}>; rel="next"' if nxt else ""
    return items, header

page, all_items = 1, []
while page:
    items, header = fake_get(page)
    all_items += items
    nxt = parse_link(header).get("next")
    page = int(nxt.rsplit("=", 1)[1]) if nxt else None
print(all_items)
```

## Webhooks

GitHub POSTs JSON to your URL on events (`push`, `pull_request`, `issues`, `workflow_run`...), with headers
`X-GitHub-Event`, `X-GitHub-Delivery` (unique id: use it for idempotency) and, if you set a secret,
`X-Hub-Signature-256: sha256=<hex HMAC of the raw body>`. Your server must:

1. compute HMAC-SHA256 over the **raw bytes** (not re-serialized JSON) with the shared secret,
2. compare with a **constant-time** comparison,
3. respond 2xx within 10 seconds (queue the work), and handle redeliveries.

```python run
import hmac, hashlib, json

SECRET = b"It's a Secret to Everybody"
body = b"Hello, World!"
sig = "sha256=" + hmac.new(SECRET, body, hashlib.sha256).hexdigest()
print(sig)   # GitHub's documented test vector for this secret and payload

def verify(secret: bytes, raw_body: bytes, header: str) -> bool:
    expected = "sha256=" + hmac.new(secret, raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, header or "")

print(verify(SECRET, body, sig))
print(verify(SECRET, b"Hello, World?", sig))                       # tampered body
payload = {"action": "opened", "number": 7}
raw = json.dumps(payload, separators=(",", ":")).encode()
good = "sha256=" + hmac.new(SECRET, raw, hashlib.sha256).hexdigest()
print(verify(SECRET, json.dumps(payload).encode(), good))          # re-serialized JSON: spacing differs -> False
```

## Exercise

Write `handle(secret, raw_body, headers, seen)` that returns `"rejected"` if the signature is missing or wrong,
`"duplicate"` if the `X-GitHub-Delivery` id was already processed, else records the id and returns
`"<event>:<action>"` from the JSON body.

```python exercise id=webhook
import hmac, hashlib, json

def handle(secret, raw_body, headers, seen):
    # TODO
    return ""

S = b"s3cret"
raw = b'{"action":"opened","number":1}'
sig = "sha256=" + hmac.new(S, raw, hashlib.sha256).hexdigest()
seen = set()
h = {"X-GitHub-Event": "pull_request", "X-GitHub-Delivery": "d-1", "X-Hub-Signature-256": sig}
print(handle(S, raw, h, seen))
print(handle(S, raw, h, seen))
print(handle(S, raw, {**h, "X-GitHub-Delivery": "d-2", "X-Hub-Signature-256": "sha256=00"}, seen))
print(handle(S, raw, {"X-GitHub-Event": "pull_request", "X-GitHub-Delivery": "d-3"}, seen))
```

```text expect id=webhook
pull_request:opened
duplicate
rejected
rejected
```

```python solution id=webhook
import hmac, hashlib, json

def handle(secret, raw_body, headers, seen):
    expected = "sha256=" + hmac.new(secret, raw_body, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, headers.get("X-Hub-Signature-256", "")):
        return "rejected"
    delivery = headers["X-GitHub-Delivery"]
    if delivery in seen:
        return "duplicate"
    seen.add(delivery)
    return f'{headers["X-GitHub-Event"]}:{json.loads(raw_body)["action"]}'

S = b"s3cret"
raw = b'{"action":"opened","number":1}'
sig = "sha256=" + hmac.new(S, raw, hashlib.sha256).hexdigest()
seen = set()
h = {"X-GitHub-Event": "pull_request", "X-GitHub-Delivery": "d-1", "X-Hub-Signature-256": sig}
print(handle(S, raw, h, seen))
print(handle(S, raw, h, seen))
print(handle(S, raw, {**h, "X-GitHub-Delivery": "d-2", "X-Hub-Signature-256": "sha256=00"}, seen))
print(handle(S, raw, {"X-GitHub-Event": "pull_request", "X-GitHub-Delivery": "d-3"}, seen))
```

## Interview check

**Q: How do you verify a GitHub webhook?**
> Compute HMAC-SHA256 of the raw request body with the shared secret, prefix `sha256=`, and compare to `X-Hub-Signature-256` in constant time. Reject on mismatch; dedupe by `X-GitHub-Delivery`; respond quickly and process asynchronously.

**Q: GitHub App or personal access token for an internal bot?**
> GitHub App: short-lived installation tokens, granular permissions per repo, not tied to an employee, higher rate limits, its own identity in the audit log. PATs belong to a person and leak broader access.

**Q: How do you avoid hitting the REST rate limit in a sync job?**
> Authenticate (App tokens), use conditional requests with `ETag`/`If-None-Match` (304s do not count), paginate with `per_page=100`, use GraphQL to fetch nested data in one call, prefer webhooks over polling, and back off on `Retry-After`.

**Q: REST or GraphQL?**
> GraphQL when you need nested or selective data in few round trips (PRs with reviews and checks); REST for simple resource operations, broad endpoint coverage and easy caching.

**Q: What is `gh api` good for?**
> Authenticated calls with your gh credentials, automatic `{owner}/{repo}` placeholders, `--paginate`, `--jq` filtering and GraphQL: quick scripts and CI glue without writing an HTTP client.
