---
title: Branching strategies - Git Flow, GitHub Flow, trunk-based, release branches
description: The major branching models, what each optimises for, release branches and hotfix flow, feature flags, merge queues, and how to choose for a team's deployment model.
minutes: 18
objectives:
  - Describe Git Flow, GitHub Flow, GitLab Flow and trunk-based development
  - Run a release-branch plus hotfix flow end to end
  - Recommend a strategy from a team's release cadence
---

## Explain it like I'm 10

A branching strategy is a team's agreement about which branches exist, how long they live, and how work reaches production. Different teams choose differently depending on how often they release.

Think of a bakery. Some bakeries bake one huge batch a month and test it carefully in a separate room (Git Flow, with many long-lived branches). Others sell fresh bread every hour straight from one counter (trunk-based development, where everyone merges small changes into main many times a day). GitHub Flow sits in between: short branches off main, merged by pull request.

Tiny example: a mobile app shipping every two weeks may keep a release/2.3 branch for fixes while main moves on. A hotfix goes to release/2.3 first, then also back to main. A web app deploying ten times a day just uses main plus feature flags.

Words to know:
- **Git Flow**: develop, feature, release and hotfix branches.
- **GitHub Flow**: short feature branches merged into main via pull requests.
- **Trunk-based**: everyone integrates into main very often.
- **Release branch**: a branch for stabilising one version.
- **Hotfix**: an urgent fix to a released version.
- **Feature flag**: a switch that hides unfinished code in production.
- **Merge queue**: a line that tests and merges pull requests one by one.

## The models

**Git Flow** (Vincent Driessen, 2010): long-lived `main` (released) and `develop` (integration); `feature/*` from
develop; `release/x.y` from develop for stabilisation, merged into main (tagged) **and** back into develop;
`hotfix/*` from main, merged into both. Fits versioned, scheduled releases (desktop apps, on-prem). Costs: two
long-lived branches, double merges, slow integration. The author himself now recommends simpler flows for
continuously delivered web apps.

**GitHub Flow**: one long-lived `main`, always deployable. Branch, commit, open a PR, review + CI, merge, deploy.
Simple; relies on good CI and the ability to deploy main any time.

**GitLab Flow**: GitHub Flow plus environment branches (`staging`, `production`) or release branches for versioned
software, with changes flowing "upstream first" (main, then cherry-pick/merge downstream).

**Trunk-based development**: everyone integrates into trunk (`main`) at least daily, via very short-lived branches
(hours, a day or two) or direct commits with pair review. Unfinished work hides behind **feature flags**. Releases
are cut from trunk (tags, or short-lived release branches that only receive cherry-picked fixes). This is what the
DORA research associates with high delivery performance.

| | Git Flow | GitHub Flow | Trunk-based |
|---|---|---|---|
| Long-lived branches | main + develop (+ release) | main | main (+ short release branches) |
| Branch lifetime | days to weeks | days | hours to 2 days |
| Integration pain | high | medium | low |
| Needs | release management | solid CI/CD | excellent CI, feature flags, discipline |
| Fits | scheduled, multi-version releases | SaaS, continuous deploy | SaaS at scale, monorepos |

## Release branch + hotfix, end to end

Trunk-based with release branches: cut `release/1.0` from main, ship it, keep developing on main; a production bug
is fixed **on main first** (so it never regresses) and cherry-picked to the release branch ("upstream first").

```bash run
git init -q -b main
echo "app 1.0" > app.txt; git add app.txt; git commit -qm "feat: app"
git branch release/1.0; git tag -a v1.0.0 -m "1.0.0" release/1.0
echo "new feature" > next.txt; git add next.txt; git commit -qm "feat: next big thing"
echo "fix" > fix.txt; git add fix.txt; git commit -qm "fix: crash on login"
git switch -q release/1.0
git cherry-pick -x main >/dev/null
git tag -a v1.0.1 -m "1.0.1"
echo "release/1.0: $(git log --format=%s | paste -sd'|' -)"
echo "main:        $(git log --format=%s main | paste -sd'|' -)"
echo "next.txt on release? $(ls next.txt 2>/dev/null || echo no)"
git tag --sort=-v:refname | head -2
```

## Supporting practices

* **Feature flags** decouple deploy from release: merge dark code, enable gradually, kill-switch. Need flag hygiene
  (owners, expiry) or they become debt.
* **Merge queue** (GitHub): PRs are tested on top of main plus the PRs ahead of them before merging, so main stays
  green even with many merges per hour.
* **Branch naming**: `feat/123-search`, `fix/...`, `release/1.4`; enforce with rulesets.
* **Stacked PRs** for big features: small dependent PRs reviewed in order (`rebase --update-refs`, tools like Graphite or `gh` extensions).

## Exercise

Simulate Git Flow's double merge of a hotfix: `main` has `release 1.0`; `develop` (from main) has `feat: wip`. Create
`hotfix/1.0.1` from main with commit `fix: urgent`, merge it with `--no-ff` into main and into develop. Print the
number of merge commits on each branch, then whether `fix.txt` exists on develop.

```bash exercise id=gitflow-hotfix
git init -q -b main
echo 1.0 > version; git add version; git commit -qm "release 1.0"
git switch -q -c develop; echo wip > wip.txt; git add wip.txt; git commit -qm "feat: wip"
# TODO
```

```text expect id=gitflow-hotfix
main merges: 1
develop merges: 1
fix.txt
```

```bash solution id=gitflow-hotfix
git init -q -b main
echo 1.0 > version; git add version; git commit -qm "release 1.0"
git switch -q -c develop; echo wip > wip.txt; git add wip.txt; git commit -qm "feat: wip"
git switch -q -c hotfix/1.0.1 main; echo fix > fix.txt; git add fix.txt; git commit -qm "fix: urgent"
git switch -q main; git merge -q --no-ff --no-edit hotfix/1.0.1
git switch -q develop; git merge -q --no-ff --no-edit hotfix/1.0.1
echo "main merges: $(git rev-list --merges --count main)"
echo "develop merges: $(git rev-list --merges --count develop)"
ls fix.txt
```

## Interview check

**Q: Git Flow vs trunk-based: which and why?**
> For a SaaS deployed many times a day, trunk-based (or GitHub Flow) with feature flags: small batches, continuous integration, fewer merge conflicts. Git Flow suits products with scheduled versioned releases and several supported versions, at the cost of integration delay and merge overhead.

**Q: Where do you fix a bug that exists on main and on a release branch?**
> On main first ("upstream first"), then cherry-pick (`-x`) to each supported release branch. Fixing only the release branch risks the bug returning in the next release.

**Q: How do you ship unfinished features with trunk-based development?**
> Merge behind feature flags (off by default), plus branch by abstraction for large refactors. Deploy is continuous; release is a flag flip.

**Q: What does a merge queue solve?**
> Semantic conflicts between PRs that each passed CI against an older main. The queue builds each PR on top of the latest main plus queued PRs and only merges green combinations.

**Q: How long should a feature branch live?**
> As short as possible: ideally less than a day or two. Long-lived branches accumulate divergence and turn integration into a project of its own.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
