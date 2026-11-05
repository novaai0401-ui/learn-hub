---
title: Keepalive and connection management
description: Channel connectivity states, reconnect backoff, wait-for-ready, keepalive pings and server enforcement (too_many_pings), max connection idle and age, and graceful shutdown with GOAWAY.
minutes: 16
objectives:
  - Describe the channel connectivity state machine and reconnect backoff
  - Configure client keepalive compatibly with server enforcement
  - Use max connection age and GOAWAY to rebalance and drain servers gracefully
---

## Explain it like I'm 10

A gRPC channel is a long-lived connection that can be idle, connecting, ready or broken. This lesson covers how channels reconnect, how keepalive pings check that a quiet connection is still alive, and how servers close connections politely.

Think of a phone line kept open between two offices. If nobody speaks for a while, someone says "still there?" every so often (keepalive). If you ask too often, the other office gets annoyed and hangs up. When an office is closing for the night, it says "finish what you are saying, but start no new calls" before hanging up.

Tiny example: keepalive time 60 seconds sends a ping after a minute of silence. If the server only allows one ping every 5 minutes, it replies GOAWAY with too_many_pings. A max connection age of 30 minutes makes servers send GOAWAY so clients reconnect and spread across new servers.

Words to know:
- **Connectivity state**: IDLE, CONNECTING, READY, TRANSIENT_FAILURE or SHUTDOWN.
- **Reconnect backoff**: waiting longer between reconnect attempts.
- **wait-for-ready**: queue calls until the channel is ready instead of failing fast.
- **Keepalive ping**: a small message proving the connection still works.
- **too_many_pings**: the server's complaint when pings come too often.
- **Max connection idle / age**: limits after which a server closes a connection.
- **GOAWAY**: the HTTP/2 frame for a graceful shutdown.

## Connectivity states

A channel (and each subchannel) moves through `IDLE -> CONNECTING -> READY`, falls to `TRANSIENT_FAILURE` when a
connection attempt fails, retries with backoff, and ends in `SHUTDOWN` when closed. Channels start IDLE and connect
lazily on the first RPC (or `channel_ready_future` / `conn.Connect()`), and go back to IDLE after an idle timeout
(30 minutes by default in several implementations).

Reconnect backoff (`connection-backoff.md`): initial 1 s, multiplier 1.6, jitter 0.2, maximum 120 s, with a minimum
connect timeout of 20 s.

**Fail fast vs wait for ready**: by default an RPC on a channel in TRANSIENT_FAILURE fails immediately with
UNAVAILABLE. With `wait_for_ready=True` (Python), `grpc.WaitForReady(true)` (Go) or `withWaitForReady()` (Java), the
RPC instead waits (bounded by its deadline) for the channel to become READY: useful at startup and in batch jobs.

## Keepalive

Idle TCP connections die silently: NAT tables and cloud load balancers drop idle flows (AWS NLB after 350 s, many
firewalls sooner), and a client may then send into a black hole until a long TCP timeout. **Keepalive** sends HTTP/2
PINGs on an interval and closes the connection if the ACK does not arrive within a timeout, so the channel
reconnects quickly.

| Setting | grpcio / C-core channel arg | grpc-go | Meaning |
|---|---|---|---|
| ping interval | `grpc.keepalive_time_ms` | `keepalive.ClientParameters{Time}` | send a PING after this much inactivity |
| ping timeout | `grpc.keepalive_timeout_ms` (default 20 s) | `Timeout` | close if no ACK |
| pings without calls | `grpc.keepalive_permit_without_calls` | `PermitWithoutStream` | ping even with no active RPC |
| server: min interval it tolerates | `grpc.http2.min_ping_interval_without_data_ms` (default 5 min) | `keepalive.EnforcementPolicy{MinTime}` (default 5 min) | |

Defaults (grpc.io keepalive guide, C-core names): `KEEPALIVE_TIME` is **disabled** (INT_MAX) on clients and
**2 hours** on servers; `KEEPALIVE_TIMEOUT` is 20 s on both; `KEEPALIVE_WITHOUT_CALLS` is false; the server's
`PERMIT_KEEPALIVE_TIME` (`grpc.http2.min_ping_interval_without_data_ms`) is 5 minutes and
`PERMIT_KEEPALIVE_WITHOUT_CALLS` is false; `MAX_CONNECTION_IDLE`, `MAX_CONNECTION_AGE` and `MAX_CONNECTION_AGE_GRACE`
are infinite. grpc-go matches: `ClientParameters.Time` is infinite unless set, `ServerParameters.Time` 2 h, timeouts
20 s, `EnforcementPolicy.MinTime` 5 min. So out of the box a gRPC client sends **no** keepalives at all.

If a client pings more often than the server permits, the server replies with **GOAWAY `ENHANCE_YOUR_CALM`
("too_many_pings")** and closes the connection; clients then typically double their keepalive interval. So client
keepalive must be at least the server's enforcement interval, or both must be configured together.

```python
channel = grpc.insecure_channel(target, options=[
    ("grpc.keepalive_time_ms", 60_000),
    ("grpc.keepalive_timeout_ms", 10_000),
    ("grpc.keepalive_permit_without_calls", 1),
])
server = grpc.server(executor, options=[
    ("grpc.keepalive_time_ms", 120_000),                         # the server can ping clients too
    ("grpc.http2.min_ping_interval_without_data_ms", 30_000),    # allow clients to ping every 30 s
    ("grpc.max_connection_idle_ms", 300_000),
    ("grpc.max_connection_age_ms", 600_000),                      # force periodic reconnects
    ("grpc.max_connection_age_grace_ms", 30_000),                 # let in-flight calls finish
])
```

```go
srv := grpc.NewServer(
	grpc.KeepaliveEnforcementPolicy(keepalive.EnforcementPolicy{MinTime: 30 * time.Second, PermitWithoutStream: true}),
	grpc.KeepaliveParams(keepalive.ServerParameters{MaxConnectionIdle: 5 * time.Minute,
		MaxConnectionAge: 10 * time.Minute, MaxConnectionAgeGrace: 30 * time.Second, Time: 2 * time.Minute}))
```

## Max connection age and GOAWAY

Because gRPC connections live a long time, new server instances get no traffic from existing clients. Setting
**`max_connection_age`** makes the server send GOAWAY periodically (with jitter), so clients reconnect and
re-resolve, spreading load across new pods. GOAWAY carries the last stream id the server will process: streams
above it were never handled and the client transparently retries them on a new connection; streams below it
finish during the grace period.

Graceful shutdown: `server.stop(grace=30)` in Python, `GracefulStop()` in Go, `shutdown()` + `awaitTermination()`
in Java: stop accepting new calls (GOAWAY), let in-flight ones finish, then close. In Kubernetes, also fail the
readiness probe first and keep a `preStop` delay so endpoints are removed before the GOAWAY.

```python run
def reconnect_schedule(attempts, initial=1.0, multiplier=1.6, maximum=120.0):
    """Backoff caps without jitter (real clients add +/-20% jitter)."""
    out, backoff = [], initial
    for _ in range(attempts):
        out.append(round(backoff, 2))
        backoff = min(backoff * multiplier, maximum)
    return out

print("reconnect delays (s):", reconnect_schedule(12))

def keepalive_outcome(client_interval_s, server_min_s, max_ping_strikes=2):
    # the server counts a "strike" for each ping that arrives sooner than its minimum interval
    # (C-core grpc.http2.max_ping_strikes, default 2); the strike after that triggers GOAWAY
    if client_interval_s >= server_min_s:
        return "ok"
    return f"GOAWAY ENHANCE_YOUR_CALM after {max_ping_strikes + 1} early pings (too_many_pings)"

for client, server in [(60, 300), (300, 300), (20, 10)]:
    print(f"client keepalive {client}s vs server min {server}s ->", keepalive_outcome(client, server))
```

## Exercise: a connectivity state machine

Implement `next_state(state, event)` for events `"rpc"` (IDLE -> CONNECTING), `"connected"` (CONNECTING ->
READY), `"connect_failed"` (CONNECTING -> TRANSIENT_FAILURE), `"backoff_done"` (TRANSIENT_FAILURE -> CONNECTING),
`"goaway"` and `"idle_timeout"` (READY -> IDLE), `"shutdown"` (any -> SHUTDOWN). Anything else leaves the state
unchanged; SHUTDOWN is terminal.

```python exercise id=states
def next_state(state, event):
    # TODO
    return state

s = "IDLE"
for ev in ["connected", "rpc", "connect_failed", "rpc", "backoff_done", "connected", "goaway", "rpc", "connected",
           "shutdown", "rpc"]:
    s = next_state(s, ev)
    print(f"{ev:<15} -> {s}")
```

```text expect id=states
connected       -> IDLE
rpc             -> CONNECTING
connect_failed  -> TRANSIENT_FAILURE
rpc             -> TRANSIENT_FAILURE
backoff_done    -> CONNECTING
connected       -> READY
goaway          -> IDLE
rpc             -> CONNECTING
connected       -> READY
shutdown        -> SHUTDOWN
rpc             -> SHUTDOWN
```

```python solution id=states
TRANSITIONS = {
    ("IDLE", "rpc"): "CONNECTING",
    ("CONNECTING", "connected"): "READY",
    ("CONNECTING", "connect_failed"): "TRANSIENT_FAILURE",
    ("TRANSIENT_FAILURE", "backoff_done"): "CONNECTING",
    ("READY", "goaway"): "IDLE",
    ("READY", "idle_timeout"): "IDLE",
}

def next_state(state, event):
    if state == "SHUTDOWN":
        return state
    if event == "shutdown":
        return "SHUTDOWN"
    return TRANSITIONS.get((state, event), state)

s = "IDLE"
for ev in ["connected", "rpc", "connect_failed", "rpc", "backoff_done", "connected", "goaway", "rpc", "connected",
           "shutdown", "rpc"]:
    s = next_state(s, ev)
    print(f"{ev:<15} -> {s}")
```

## Exercise: check a keepalive configuration

Write `check(client_time_s, server_min_s, lb_idle_s)` returning a list of problems: `"too_many_pings"` if the client
keepalive interval is shorter than the server's permitted minimum; `"idle_drop"` if keepalive is off (`None`) or not
shorter than the LB idle timeout; `["ok"]` when neither applies. Check in that order.

```python exercise id=keepalive
def check(client_time_s, server_min_s, lb_idle_s):
    # TODO
    return []

for case in [(60, 300, 350), (60, 30, 350), (None, 300, 350), (400, 300, 350), (20, 30, 350), (60, 300, 50)]:
    print(case, check(*case))
```

```text expect id=keepalive
(60, 300, 350) ['too_many_pings']
(60, 30, 350) ['ok']
(None, 300, 350) ['idle_drop']
(400, 300, 350) ['idle_drop']
(20, 30, 350) ['too_many_pings']
(60, 300, 50) ['too_many_pings', 'idle_drop']
```

```python solution id=keepalive
def check(client_time_s, server_min_s, lb_idle_s):
    problems = []
    if client_time_s is not None and client_time_s < server_min_s:
        problems.append("too_many_pings")
    if client_time_s is None or client_time_s >= lb_idle_s:
        problems.append("idle_drop")
    return problems or ["ok"]

for case in [(60, 300, 350), (60, 30, 350), (None, 300, 350), (400, 300, 350), (20, 30, 350), (60, 300, 50)]:
    print(case, check(*case))
```

The first case is the most common real misconfiguration: a client sets 60 s keepalive against a server left on the
5-minute default. The last case has no valid setting at all until the server's minimum is lowered below the LB's
idle timeout, which is why client and server keepalive must be configured together.

## Interview check

**Q: Why do gRPC clients need keepalive?**
> Long-lived idle connections are silently dropped by NATs, firewalls and cloud LBs; without keepalive the client discovers it only when an RPC hangs until a TCP timeout. Keepalive PINGs detect dead connections in seconds and trigger reconnection.

**Q: What does "GOAWAY ENHANCE_YOUR_CALM too_many_pings" mean?**
> The client sends keepalive pings more often than the server's enforcement policy allows (5 minutes by default), so the server closed the connection. Raise the client interval or lower the server's minimum ping interval, consistently across both.

**Q: Why set `max_connection_age` on servers?**
> To force clients to reconnect periodically, so new or scaled-out backends receive traffic and DNS or LB changes are picked up. Pair it with a grace period so in-flight calls complete.

**Q: What is wait-for-ready?**
> A per-call option that makes RPCs wait (until their deadline) for the channel to become READY instead of failing fast with UNAVAILABLE during TRANSIENT_FAILURE. Good for startup ordering and batch jobs; bad for user-facing calls that should fail fast and degrade.

**Q: How do you shut down a gRPC server without dropping requests?**
> Fail readiness, wait for endpoint removal (preStop sleep), then graceful stop: GOAWAY to refuse new streams, a grace period for in-flight calls, then force close. Clients transparently retry streams the GOAWAY says were never processed.
