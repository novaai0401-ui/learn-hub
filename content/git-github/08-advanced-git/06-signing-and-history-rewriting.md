---
title: Signing commits and rewriting history
description: Why commit authorship is unauthenticated, GPG and SSH signing, verifying with allowed signers, GitHub's Verified badge and vigilant mode, and removing secrets or files from history with git filter-repo.
minutes: 16
objectives:
  - Sign and verify commits with an SSH key
  - Explain what signing does and does not prove
  - Plan a safe history rewrite with filter-repo
---

## Explain it like I'm 10

Git's author name is just text anyone can type, so someone could make a commit that claims to be from you. Signing a commit adds a cryptographic signature that proves it came from a key you own. This lesson also covers cleaning secrets out of old history.

Think of a letter signed with a pen versus sealed with a unique wax seal only you own. Anyone can write your name; only you can make your seal. And if you accidentally mailed your house key inside a letter, you must ask everyone to replace their copies and also change the lock.

Tiny example: you set Git to sign with your SSH key; GitHub shows a green "Verified" badge on your commits. You discover a password in an old commit: "git filter-repo" rewrites history without it, and you also rotate the password, because copies may already exist.

Words to know:
- **Signing**: attaching a cryptographic proof to a commit or tag.
- **GPG / SSH signing**: two kinds of keys used to sign.
- **allowed_signers**: a file mapping people to trusted SSH keys for verification.
- **Verified badge**: GitHub's mark that a signature checks out.
- **Vigilant mode**: GitHub marking unsigned commits as unverified.
- **filter-repo**: a tool to rewrite history, for example removing a file everywhere.
- **Rotate**: replace a leaked secret with a new one.

## Authorship is just text

`user.name` and `user.email` are whatever the committer typed. Anyone can create a commit "by" your email. Signing
attaches a cryptographic signature (`gpgsig` header in the commit object) made with a key the platform has linked to
your account, so readers can verify who created it.

## SSH signing (simplest today)

```bash
git config --global gpg.format ssh
git config --global user.signingkey ~/.ssh/id_ed25519.pub
git config --global commit.gpgsign true          # sign every commit
git config --global tag.gpgsign true
# local verification needs an allowed-signers file:
echo "ada@example.com $(cat ~/.ssh/id_ed25519.pub)" >> ~/.config/git/allowed_signers
git config --global gpg.ssh.allowedSignersFile ~/.config/git/allowed_signers
```

On GitHub, add the same public key as a **Signing key** (Settings, SSH and GPG keys). GPG (`gpg.format openpgp`,
default) and X.509/S/MIME (`gpg.format x509`, via gitsign or smimesign) work too.

```bash run
ssh-keygen -q -t ed25519 -N "" -C "learner@example.com" -f ../signing_key
echo "learner@example.com $(cat ../signing_key.pub)" > ../allowed_signers
git init -q -b main
git config gpg.format ssh
git config user.signingkey "$PWD/../signing_key.pub"
git config gpg.ssh.allowedSignersFile "$PWD/../allowed_signers"
echo a > a.txt; git add a.txt; git commit -q -S -m "signed commit"
echo b > b.txt; git add b.txt; git commit -q -m "unsigned commit"
git log --format='%G? %s'               # G = good signature, N = none
git cat-file -p HEAD~1 | grep -c 'BEGIN SSH SIGNATURE'
```

`%G?` codes: `G` good, `B` bad, `U` good but unknown validity, `X`/`Y` expired, `R` revoked key, `E` cannot check,
`N` no signature.

## What signing proves

* Proves: the holder of that key created this commit object (and its exact tree and parents).
* Does not prove: that the code is good, or that the person reviewed what they signed. Rebasing or GitHub's
  squash/rebase merges create **new** commits; GitHub signs the ones it creates with its own key.
* **Vigilant mode** on GitHub marks unsigned commits claiming to be you as "Unverified".
* Rulesets can **require signed commits** on protected branches.

## Rewriting history: filter-repo

To remove a leaked secret, a huge file, or a directory from **all** history, use
[`git filter-repo`](https://github.com/newren/git-filter-repo) (recommended by the Git project over the slow and
error-prone `filter-branch`). It is a separate Python tool (`pip install git-filter-repo`), so it is static here.

```bash
# always on a fresh mirror clone
git clone --mirror git@github.com:acme/shop.git && cd shop.git
git filter-repo --invert-paths --path secrets.env          # drop a file everywhere
git filter-repo --strip-blobs-bigger-than 50M              # drop big blobs
git filter-repo --replace-text ../replacements.txt         # e.g. "AKIA...==>***REMOVED***"
git filter-repo --path src/ --path-rename src/:lib/        # keep only a dir and rename it
git push --force --mirror
```

The procedure that survives an interviewer:

1. **Rotate the secret first.** Once pushed, assume it is compromised; rewriting history does not un-leak it.
2. Coordinate: freeze merges, rewrite on a mirror clone, force-push all branches and tags.
3. Everyone **re-clones** (old clones would push the secret back). Open PRs must be rebased or recreated.
4. On GitHub, cached views and PR refs can still show old commits: contact GitHub Support to purge them; check
   forks too.
5. Prevent recurrence: secret scanning push protection, pre-commit secret hooks.

The secret is still in history until then, as this shows:

```bash run
git init -q -b main
echo "API_KEY=sk_live_123" > .env; git add .env; git commit -qm "add config"
git rm -q .env; echo ".env" > .gitignore; git add .gitignore; git commit -qm "remove secret"
ls .env 2>/dev/null || echo ".env is gone from the working tree"
git log --format=%s -S sk_live_123
git show HEAD~1:.env
```

## Exercise

Sign one commit `release: v1` with a freshly generated SSH key and leave a second commit `chore: tidy` unsigned. Print
`%G? %s` for both (newest first).

```bash exercise id=ssh-sign
ssh-keygen -q -t ed25519 -N "" -C "learner@example.com" -f ../k
echo "learner@example.com $(cat ../k.pub)" > ../signers
git init -q -b main
# TODO: configure gpg.format, user.signingkey, gpg.ssh.allowedSignersFile; two commits
```

```text expect id=ssh-sign
N chore: tidy
G release: v1
```

```bash solution id=ssh-sign
ssh-keygen -q -t ed25519 -N "" -C "learner@example.com" -f ../k
echo "learner@example.com $(cat ../k.pub)" > ../signers
git init -q -b main
git config gpg.format ssh
git config user.signingkey "$PWD/../k.pub"
git config gpg.ssh.allowedSignersFile "$PWD/../signers"
echo 1 > f; git add f; git commit -q -S -m "release: v1"
echo 2 >> f; git commit -q -am "chore: tidy"
git log --format='%G? %s'
```

## Interview check

**Q: Why sign commits if we already authenticate pushes?**
> Push authentication proves who pushed, not who authored each commit; anyone can push commits with your name. Signatures bind commit objects to a key, and survive mirroring to other hosts.

**Q: GPG or SSH signing?**
> SSH signing (Git 2.34+) reuses keys developers already have and is simpler to set up; GPG supports richer trust (expiry, subkeys, web of trust). GitHub verifies both; Sigstore's gitsign offers keyless signing tied to OIDC identity.

**Q: You pushed an AWS key to a public repo. What do you do?**
> Revoke/rotate the key immediately, check audit logs for misuse, then remove it from history with filter-repo on a mirror, force-push, have everyone re-clone, ask GitHub to purge cached refs, and enable push protection to prevent repeats.

**Q: Why is `filter-branch` discouraged?**
> It is extremely slow, has many gotchas that silently corrupt history, and the Git documentation itself recommends `git filter-repo`.

**Q: Does squash-merging on GitHub keep my signature?**
> No; GitHub creates a new commit and signs it with GitHub's own key (shown as Verified, committed by GitHub). Your original signed commits remain only on the PR branch.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
