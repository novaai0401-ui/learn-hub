---
title: Security, ACLs and multi-tenancy
description: Lock Redis down with ACL users, AUTH, TLS, protected mode and dangerous-command restrictions, and isolate tenants with key prefixes rather than SELECT databases.
minutes: 15
objectives:
  - Explain why Redis must never be reachable from the internet and what protected mode does
  - Write ACL SETUSER rules with key patterns, command categories and channel rules
  - Configure TLS and disable or rename dangerous commands
  - Design tenant isolation with prefixes and ACLs, and explain why SELECT databases are discouraged
---

## Explain it like I'm 10

Redis is often left unprotected by mistake. This lesson locks it down: user accounts with limited permissions, passwords, encrypted connections, blocking dangerous commands, and keeping different customers' data apart.

Think of a school office. Only staff with badges get in (AUTH). Each badge opens only certain rooms (ACL). Conversations through the door are in a code (TLS). The shredder is locked away (dangerous commands). Each class has its own labelled shelf (key prefixes).

Tiny example: a user "reporter" may only run GET on keys starting with report:. Trying FLUSHALL fails with a permission error. Tenant 7's keys all start with t7:, and an ACL rule limits that tenant's user to t7:*.

**Words to know**
- **Threat model**: the list of things you are protecting against.
- **ACL**: access control list, rules for what each user may do.
- **AUTH**: logging in with a user name and password.
- **TLS**: encryption of network traffic.
- **Protected mode**: refuses outside connections when no password is set.
- **Dangerous commands**: commands like FLUSHALL or KEYS that can wipe or freeze data.
- **Multi-tenancy**: serving many customers from one system.
- **SELECT databases**: numbered databases in one server; not a security boundary, and not supported in Cluster.

## The threat model

Redis was designed for trusted networks. An unauthenticated instance on a public IP is compromised within
hours: attackers use `CONFIG SET dir` / `dbfilename` plus `SAVE` to write SSH keys or cron files, or
`SLAVEOF` / `MODULE LOAD` to load malicious code. Layers of defence:

1. **Network**: bind to private interfaces (`bind 10.0.1.5 127.0.0.1`), security groups / NetworkPolicy,
   never expose 6379 publicly.
2. **Protected mode** (default `yes` since 3.2): if there is no password and no explicit `bind`, Redis only
   accepts loopback connections and returns a `DENIED` error to others. It is a safety net, not a control.
3. **Authentication**: ACL users (6.0+). `requirepass` just sets the password of the `default` user.
4. **Authorization**: ACL rules per user limiting commands, keys and pub/sub channels.
5. **Encryption**: TLS (6.0+) for client, replication and cluster bus traffic.
6. **Run as a non-root user** with a read-only config where possible.

## ACL users

```text
# sample output (real Redis 7)
127.0.0.1:6379> ACL SETUSER app-orders on >s3cret-from-vault ~orders:* &orders-events +@read +@write -@dangerous
OK
127.0.0.1:6379> ACL SETUSER reporting on >another-secret ~* %R~* +@read -@slow
OK
127.0.0.1:6379> ACL SETUSER default off
OK
127.0.0.1:6379> ACL LIST
1) "user app-orders on #9f3a... ~orders:* resetchannels &orders-events -@all +@read +@write -@dangerous"
2) "user default off ..."
3) "user reporting on #77b1... ~* %R~* resetchannels -@all +@read -@slow"
127.0.0.1:6379> AUTH app-orders s3cret-from-vault
OK
127.0.0.1:6379> GET orders:42
"{...}"
127.0.0.1:6379> GET users:1
(error) NOPERM No permissions to access a key
127.0.0.1:6379> FLUSHALL
(error) NOPERM User app-orders has no permissions to run the 'flushall' command
127.0.0.1:6379> ACL LOG 1
1)  1) "count"  2) (integer) 1  3) "reason"  4) "command" ...
```

Rule grammar to know:

| Rule | Meaning |
|---|---|
| `on` / `off` | user enabled / disabled |
| `>pwd`, `#<sha256>`, `nopass` | add a password, add a hashed password, no password |
| `~pattern` | keys the user may access (glob); `%R~` read-only, `%W~` write-only (7.0+) |
| `&pattern` | pub/sub channels |
| `+cmd`, `-cmd`, `+@category`, `-@category` | allow / deny commands or categories (`@read`, `@write`, `@admin`, `@dangerous`, `@keyspace`, `@slow`) |
| `allkeys`, `allcommands`, `reset` | shortcuts |

Rules apply left to right, so `+@all -flushall` differs from `-flushall +@all`. Persist users with an
`aclfile` (and `ACL SAVE`) instead of `CONFIG REWRITE`, and pull passwords from a secret store.
`ACL WHOAMI` shows the current user; `ACL LOG` shows denied attempts, which is worth alerting on.

## Dangerous commands

Deny `@dangerous` (FLUSHALL, FLUSHDB, KEYS, CONFIG, DEBUG, SHUTDOWN, MONITOR...) to application users. The
older approach, still seen in configs, is renaming:

```text
# redis.conf (legacy; prefer ACLs)
rename-command FLUSHALL ""
rename-command CONFIG "CONFIG_9b1e4f"
```

Renaming breaks tools that expect the real name and does not propagate cleanly to replicas and AOF, which is
why ACLs replaced it. Managed services (ElastiCache, Memorystore) block many of these for you.

## TLS

```text
# redis.conf
port 0                      # disable plaintext
tls-port 6379
tls-cert-file /etc/redis/tls/redis.crt
tls-key-file  /etc/redis/tls/redis.key
tls-ca-cert-file /etc/redis/tls/ca.crt
tls-auth-clients optional   # 'yes' = require client certs (mTLS)
tls-replication yes
tls-cluster yes

$ redis-cli --tls --cacert ca.crt -h redis.internal --user app-orders --askpass
```

TLS costs CPU and makes handshakes expensive, so connection pooling matters even more. I/O threads help.

## Multi-tenancy: prefixes, not SELECT

Redis has 16 numbered databases (`SELECT 0..15`), but:

* **Redis Cluster supports only database 0.** Code that uses SELECT cannot move to Cluster.
* Databases share one thread, one memory limit and one eviction policy, so there is no isolation of load.
* ACLs cannot restrict a user to a database number; they restrict **key patterns**.

So isolate with prefixes: `t:{acme}:cart:42`. The hash tag keeps a tenant's keys in one slot (good for multi-key
ops, bad if one tenant is huge), and an ACL `~t:{acme}:*` stops a bug in one tenant's service from reading
another tenant's data.

Noisy neighbours are the real multi-tenancy problem: one tenant's `HGETALL` of a 1 M field hash blocks every
tenant. Mitigations: per-tenant key size limits, rate limits in the app, a separate instance or cluster for big
tenants (the "pool vs silo" decision), and `maxmemory` per instance since there is no per-tenant memory quota.

Prefixes also make per-tenant operations possible with `SCAN MATCH`:

```redis run
SET t:{acme}:cart:1 a
SET t:{acme}:cart:2 b
SET t:{globex}:cart:1 c
SCAN 0 MATCH t:{acme}:* COUNT 100
```

## Exercise: offboard one tenant

Tenant `globex` is leaving. Seed the three keys below, find globex's keys with `SCAN`, delete them with
`UNLINK` (non-blocking free), and show that only acme remains with `DBSIZE`.

```redis exercise id=offboard-tenant
SET t:{acme}:cart:1 a
SET t:{globex}:cart:1 b
SET t:{globex}:session:9 c
# TODO: SCAN 0 MATCH t:{globex}:* COUNT 100, then UNLINK the keys, then DBSIZE
```

```text expect id=offboard-tenant
OK
OK
OK
1) "0"
2) 1) "t:{globex}:cart:1"
   2) "t:{globex}:session:9"
(integer) 2
(integer) 1
```

```redis solution id=offboard-tenant
SET t:{acme}:cart:1 a
SET t:{globex}:cart:1 b
SET t:{globex}:session:9 c
SCAN 0 MATCH t:{globex}:* COUNT 100
UNLINK t:{globex}:cart:1 t:{globex}:session:9
DBSIZE
```

## Exercise: does the ACL allow it?

User `svc` has `~orders:* +@read`. Model "allowed" as a set of keys the user may read: add the two keys the
pattern matches out of `orders:1`, `orders:2` and `users:1`, then check `orders:2` and `users:1`.

```redis exercise id=acl-match
# TODO: SADD allowed:svc <matching keys>, SISMEMBER allowed:svc orders:2, SISMEMBER allowed:svc users:1
```

```text expect id=acl-match
(integer) 2
(integer) 1
(integer) 0
```

```redis solution id=acl-match
SADD allowed:svc orders:1 orders:2
SISMEMBER allowed:svc orders:2
SISMEMBER allowed:svc users:1
```

## Interview check

- **How do you secure a Redis deployment?**
  > Private network only (bind, security groups, never a public 6379), ACL users per service with least-privilege key patterns and command categories, the default user disabled, TLS for clients, replication and the cluster bus, dangerous commands denied, secrets from a vault, and ACL LOG monitored.
- **What is protected mode?**
  > With no password and no explicit bind, Redis refuses non-loopback clients. It stops accidental exposure of a default install but is not an authentication mechanism.
- **requirepass vs ACL?**
  > requirepass sets one shared password for the `default` user with full rights. ACLs (6.0+) add named users with per-command, per-key-pattern and per-channel permissions; AUTH takes a username and password.
- **How do you stop someone running FLUSHALL in production?**
  > Deny `-@dangerous` or `-flushall` in the application users' ACLs; the legacy way is `rename-command FLUSHALL ""`. Keep admin users separate and audited.
- **SELECT databases or prefixes for tenants?**
  > Prefixes. Cluster supports only db 0, databases share CPU and memory so they isolate nothing, and ACLs work on key patterns. Hash-tag the tenant id if you need multi-key ops, and silo large tenants to avoid noisy neighbours.
