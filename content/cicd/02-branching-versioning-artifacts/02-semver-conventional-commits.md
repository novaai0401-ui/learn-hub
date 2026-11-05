---
title: Semver, conventional commits and changelogs
description: Semantic versioning rules including pre-1.0 and pre-releases, the Conventional Commits format, and computing the next version and changelog automatically.
minutes: 14
objectives:
  - Apply semver 2.0.0 rules including pre-release precedence
  - Parse Conventional Commits 1.0.0 messages
  - Compute the next version and generate a changelog as semantic-release does
---

## Explain it like I'm 10

Semantic versioning is a rule for version numbers like 2.4.1, where each part tells users what kind of change happened. Conventional Commits is a format for commit messages that lets a pipeline work out the next version and changelog automatically.

Think of a school year, term and week: 2.4.1. A new school year (major) means big changes, old timetables no longer work. A new term (minor) adds new subjects but keeps old ones. A new week (patch) only fixes small mistakes.

Tiny example: current version 1.4.2. Commits since: "fix: rounding" and "feat: add coupons". The highest change is a feature, so the next version is 1.5.0. If one said "feat!: drop old API", it would be 2.0.0. Before 1.0.0 the rules are looser, since anything may change. A pre-release looks like 2.0.0-rc.1.

Words to know:
- **Semantic versioning (SemVer)**: MAJOR.MINOR.PATCH.
- **Major / minor / patch**: breaking change / new feature / bug fix.
- **Pre-release**: a version like 1.0.0-beta.2, ranked before the final.
- **Conventional Commits**: messages like "type(scope): description".
- **BREAKING CHANGE**: a footer or "!" marking a breaking change.
- **Changelog**: a list of changes grouped by version.

## Semantic Versioning 2.0.0

`MAJOR.MINOR.PATCH`: increment MAJOR for incompatible API changes, MINOR for backwards-compatible features, PATCH for backwards-compatible fixes. Details interviewers probe:

- **0.y.z** is initial development: "anything may change at any time". Tools like semantic-release treat a breaking change in 0.x specially only if configured; by spec, 0.x gives no stability guarantee.
- **Pre-release**: `1.4.0-rc.1` has lower precedence than `1.4.0`. Identifiers compare left to right, numeric ones numerically: `1.0.0-alpha < 1.0.0-alpha.1 < 1.0.0-beta < 1.0.0-beta.2 < 1.0.0-beta.11 < 1.0.0-rc.1 < 1.0.0`.
- **Build metadata** `1.4.0+sha.5114f85` is ignored for precedence.
- npm ranges: `^1.4.2` means `>=1.4.2 <2.0.0`; `~1.4.2` means `>=1.4.2 <1.5.0`; `^0.4.2` means `>=0.4.2 <0.5.0` (caret is stricter below 1.0).

For **applications** (a deployed web app), the version mostly identifies a build; semver matters most for **libraries and shared packages** (design system, shared micro-frontend dependencies) because consumers read the number to decide if an upgrade is safe.

## Conventional Commits 1.0.0

```text
<type>[optional scope][!]: <description>

[optional body]

[optional footer(s)]
```

```text
feat(cart): add coupon field
fix(api)!: return 404 instead of 200 with empty body
chore(deps): bump next from 14.2.3 to 14.2.5

feat: drop Node 16 support

BREAKING CHANGE: engines.node is now >=18.17
```

Mapping used by semantic-release and release-please defaults: `feat` -> minor, `fix` (and `perf` in the default preset) -> patch, `!` after type/scope or a `BREAKING CHANGE:` footer -> major. Other types (`docs`, `chore`, `test`, `ci`, `refactor`) do not release on their own.

Enforce the format with commitlint in a `commit-msg` hook or, more reliably, on the **PR title** when you squash-merge (the PR title becomes the commit message on main).

```js run
const RE = /^(\w+)(?:\(([^)]+)\))?(!)?: (.+)$/;
function parse(msg) {
  const [header, ...rest] = msg.split("\n");
  const m = header.match(RE);
  if (!m) return { valid: false, header };
  const breaking = !!m[3] || rest.some(l => /^BREAKING[ -]CHANGE: /.test(l));
  return { valid: true, type: m[1], scope: m[2] ?? null, breaking, subject: m[4] };
}
console.log(parse("feat(cart): add coupon field"));
console.log(parse("fix(api)!: return 404"));
console.log(parse("feat: drop node 16\n\nBREAKING CHANGE: engines.node >=18.17"));
console.log(parse("Updated stuff"));
```

## Exercise: next version from commits

Implement `nextVersion(current, messages)`: highest bump wins (major > minor > patch); no releasable commit returns `"no release"`. A major bump resets minor and patch; minor resets patch. Then `changelog(messages)` returns lines grouped as `## Breaking`, `## Features`, `## Fixes` (omit empty groups), each item `- <scope>: <subject>` or `- <subject>` without scope. A breaking `feat` or `fix` appears only under Breaking.

```js exercise id=semver-bump
const RE = /^(\w+)(?:\(([^)]+)\))?(!)?: (.+)$/;
function parse(msg) {
  const [header, ...rest] = msg.split("\n");
  const m = header.match(RE);
  if (!m) return null;
  return { type: m[1], scope: m[2] ?? null, breaking: !!m[3] || rest.some(l => /^BREAKING[ -]CHANGE: /.test(l)), subject: m[4] };
}
function nextVersion(current, messages) {
  // TODO
  return current;
}
function changelog(messages) {
  // TODO
  return "";
}
const commits = [
  "fix(cart): rounding of totals",
  "docs: readme",
  "feat(search): typeahead",
  "chore(deps): bump react",
  "fix(api)!: 404 for missing cart",
];
console.log(nextVersion("2.3.1", commits));
console.log(nextVersion("2.3.1", commits.slice(0, 3)));
console.log(nextVersion("2.3.1", ["fix: a", "perf: b"]));
console.log(nextVersion("2.3.1", ["docs: a", "chore: b"]));
console.log(changelog(commits));
```

```text expect id=semver-bump
3.0.0
2.4.0
2.3.2
no release
## Breaking
- api: 404 for missing cart
## Features
- search: typeahead
## Fixes
- cart: rounding of totals
```

```js solution id=semver-bump
const RE = /^(\w+)(?:\(([^)]+)\))?(!)?: (.+)$/;
function parse(msg) {
  const [header, ...rest] = msg.split("\n");
  const m = header.match(RE);
  if (!m) return null;
  return { type: m[1], scope: m[2] ?? null, breaking: !!m[3] || rest.some(l => /^BREAKING[ -]CHANGE: /.test(l)), subject: m[4] };
}
const RANK = { none: 0, patch: 1, minor: 2, major: 3 };
function bumpOf(c) {
  if (!c) return "none";
  if (c.breaking) return "major";
  if (c.type === "feat") return "minor";
  if (c.type === "fix" || c.type === "perf") return "patch";
  return "none";
}
function nextVersion(current, messages) {
  const bump = messages.map(m => bumpOf(parse(m))).reduce((a, b) => (RANK[b] > RANK[a] ? b : a), "none");
  if (bump === "none") return "no release";
  let [ma, mi, pa] = current.split(".").map(Number);
  if (bump === "major") return `${ma + 1}.0.0`;
  if (bump === "minor") return `${ma}.${mi + 1}.0`;
  return `${ma}.${mi}.${pa + 1}`;
}
function changelog(messages) {
  const groups = { Breaking: [], Features: [], Fixes: [] };
  for (const c of messages.map(parse).filter(Boolean)) {
    const line = `- ${c.scope ? c.scope + ": " : ""}${c.subject}`;
    if (c.breaking) groups.Breaking.push(line);
    else if (c.type === "feat") groups.Features.push(line);
    else if (c.type === "fix") groups.Fixes.push(line);
  }
  return Object.entries(groups).filter(([, l]) => l.length).map(([k, l]) => [`## ${k}`, ...l].join("\n")).join("\n");
}
const commits = [
  "fix(cart): rounding of totals",
  "docs: readme",
  "feat(search): typeahead",
  "chore(deps): bump react",
  "fix(api)!: 404 for missing cart",
];
console.log(nextVersion("2.3.1", commits));
console.log(nextVersion("2.3.1", commits.slice(0, 3)));
console.log(nextVersion("2.3.1", ["fix: a", "perf: b"]));
console.log(nextVersion("2.3.1", ["docs: a", "chore: b"]));
console.log(changelog(commits));
```

## Where this runs in a pipeline

```bash
# On main, after tests pass (semantic-release reads commits since the last tag)
npx semantic-release
```

```text
Sample output
[semantic-release] > i  Found git tag v2.3.1 associated with version 2.3.1 on branch main
[semantic-release] > i  Found 5 commits since last release
[semantic-release] > i  The next release version is 3.0.0
[semantic-release] > ok Created tag v3.0.0
[semantic-release] > ok Published release 3.0.0 on default channel
```

release-please works differently: it opens and keeps updating a **release PR** with the bumped version and changelog; merging that PR creates the tag. That gives humans a review point, which suits continuous delivery with a manual production gate.

## Interview check

**Q: Is `1.0.0-rc.1` greater or less than `1.0.0`? And `beta.11` vs `beta.2`?**
> A pre-release is lower than the release, so rc.1 < 1.0.0. Numeric identifiers compare numerically, so beta.2 < beta.11.

**Q: What does `^0.4.2` allow?**
> `>=0.4.2 <0.5.0`. Below 1.0 the caret does not allow a minor bump, because 0.x minors may be breaking.

**Q: How do you enforce conventional commits when people squash-merge?**
> Lint the PR title in a required check (commitlint or a PR-title action), because the squash commit uses the PR title. Local hooks are bypassable.

**Q: semantic-release vs release-please?**
> semantic-release tags and publishes directly from CI on main. release-please maintains a release PR; merging it cuts the release. The latter adds a human review of version and changelog.

**Q: Should a deployed web app use semver?**
> It can, but its consumers are users, not code, so a build identifier (commit SHA, date-based version) is often enough. Semver is essential for libraries, shared packages and APIs whose consumers decide upgrades from the number.
