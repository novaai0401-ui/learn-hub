---
title: Webhooks done properly
description: Event payload design, HMAC signatures over id, timestamp and raw body (Stripe and Standard Webhooks), replay protection with tolerance windows and event-id dedupe, retries with backoff, ordering, and the consumer's queue-first pattern.
minutes: 18
objectives:
  - Sign and verify webhooks with HMAC-SHA256 in constant time
  - Defend against replay with timestamps and idempotent consumers
  - Design delivery, retries, ordering and failure handling
---

## Explain it like I'm 10

A webhook is the reverse of a normal API call: when something happens, the provider's server calls your server to tell you. Webhooks must be signed so you know they are genuine, retried if they fail, and handled safely if they arrive twice or out of order.

Think of a parcel company that rings your doorbell when a parcel arrives, instead of you phoning every hour. You check the driver's badge (signature) and the time on it, so nobody can replay yesterday's visit. If you are out, they come back later. Sometimes two notes about the same parcel arrive, so you keep a list of notes already handled.

Tiny example: the provider sends POST /hooks with an event id evt_1, a timestamp and an HMAC signature of id, time and body. Your server checks the signature, rejects old timestamps, ignores evt_1 if already seen, puts the event in a queue, and replies 200 fast.

Words to know:
- **Webhook**: an HTTP call from a provider to your server when an event happens.
- **Event payload**: the data describing what happened.
- **HMAC signature**: a code made with a shared secret that proves who sent the message.
- **Replay attack**: resending an old genuine message.
- **Tolerance window**: how old a timestamp may be.
- **Dedupe**: ignoring events you already processed.
- **Queue-first**: store the event quickly, process it later.

## The contract

A webhook is an HTTP POST from your system to a URL the customer registered, when an event happens.

```http
POST /hooks/acme HTTP/1.1
Content-Type: application/json
webhook-id: evt_2Nf8l0
webhook-timestamp: 1793000000
webhook-signature: v1,K5oZfzN95Z9UVu1EsfQmfVNQhnkZ2pj9o9NDN/H/pI4=

{"id": "evt_2Nf8l0", "type": "invoice.paid", "created": 1793000000,
 "data": {"object": {"id": "in_42", "amount_paid": 1999, "status": "paid"}}}
```

Payload design choices:
* **Fat** events (full object snapshot) are convenient but may be stale by the time they are processed;
  **thin** events (`{"type": "invoice.paid", "id": "in_42"}`) make the consumer fetch current state via the
  API, which is also a natural authorization check. Many providers send fat events and recommend refetching
  for critical decisions.
* Event `type` names: `resource.past_tense_verb`. Version payloads like API responses (module 6).
* Let consumers subscribe to specific types; provide a test/"send example" button and a delivery log.

## Signatures

Sign `id.timestamp.raw_body` with HMAC-SHA256 and a per-endpoint secret (the **Standard Webhooks**
spec, used by Svix, Zapier, Twilio and others; Stripe signs `timestamp.body` in a `Stripe-Signature:
t=...,v1=...` header). The receiver must:
1. Use the **raw bytes** of the body (re-serialising JSON changes whitespace and breaks the signature).
2. Recompute and compare with `hmac.compare_digest` (constant time).
3. Reject timestamps outside a tolerance (5 minutes): **replay protection**.
4. Dedupe on `webhook-id`, because retries legitimately deliver the same event twice.
5. Support several signatures in the header (space-separated) for **secret rotation**.

```python run
import base64, hashlib, hmac, json

SECRET = b"whsec_test_secret_32_bytes_long!"

def sign(msg_id, ts, body: bytes, secret=SECRET):
    to_sign = f"{msg_id}.{ts}.".encode() + body
    return "v1," + base64.b64encode(hmac.new(secret, to_sign, hashlib.sha256).digest()).decode()

body = json.dumps({"id": "evt_1", "type": "invoice.paid", "data": {"id": "in_42"}}, separators=(",", ":")).encode()
headers = {"webhook-id": "evt_1", "webhook-timestamp": "1793000000",
           "webhook-signature": sign("evt_1", 1793000000, body)}
print(headers["webhook-signature"])

reserialized = json.dumps(json.loads(body)).encode()          # framework parsed and re-dumped the JSON
print("raw body verifies   :", hmac.compare_digest(headers["webhook-signature"], sign("evt_1", 1793000000, body)))
print("reserialized verifies:", hmac.compare_digest(headers["webhook-signature"], sign("evt_1", 1793000000, reserialized)))
```

## Delivery

* Respond fast: the consumer should **verify, enqueue, return 2xx** within a few seconds, then process
  asynchronously. Providers time out after 5 to 30 s.
* Retries on non-2xx or timeout with exponential backoff over hours to days (Stripe retries for up to
  three days), then disable the endpoint and notify the owner.
* **Order is not guaranteed** (retries, parallel delivery). Consumers use `created` timestamps or object
  versions and ignore stale events, or refetch the object.
* At-least-once delivery means consumers **must be idempotent** (store processed event ids).
* Sender side: an **outbox** table written in the same transaction as the state change, so events are not
  lost or sent for rolled-back changes. SSRF-protect the target URLs (module 9/04).

```python run
def retry_schedule(attempts, base_s=30, factor=4, cap_s=6 * 3600):
    t, out = 0, []
    for a in range(attempts):
        out.append(t)
        t += min(cap_s, base_s * factor ** a)
    return out

for i, t in enumerate(retry_schedule(8)):
    print(f"attempt {i + 1}: +{t // 3600}h{(t % 3600) // 60:02d}m")
```

## Exercise: a receiver

Implement `receive(headers, body, now, seen)` returning `(status, reason)`:
`(400, "missing headers")`; `(400, "timestamp too old")` or `(400, "timestamp in future")` beyond 300 s;
`(401, "bad signature")` unless **any** of the space-separated `v1,` signatures matches; `(200, "duplicate")`
if the id is in `seen` (acknowledge so the sender stops retrying!); otherwise add to `seen` and
`(200, "processed")`.

```python exercise id=webhook
import base64, hashlib, hmac

SECRET = b"whsec_test_secret_32_bytes_long!"

def sign(msg_id, ts, body, secret=SECRET):
    to_sign = f"{msg_id}.{ts}.".encode() + body
    return "v1," + base64.b64encode(hmac.new(secret, to_sign, hashlib.sha256).digest()).decode()

def receive(headers, body, now, seen):
    # TODO
    return (500, "todo")

body = b'{"id":"evt_1","type":"invoice.paid"}'
good = {"webhook-id": "evt_1", "webhook-timestamp": "1000", "webhook-signature": sign("evt_1", 1000, body)}
rotated = {**good, "webhook-signature": sign("evt_1", 1000, body, b"old-secret") + " " + sign("evt_1", 1000, body)}
seen = set()
print(receive(good, body, 1100, seen))
print(receive(good, body, 1100, seen))
print(receive({**good, "webhook-id": "evt_2"}, body, 1100, seen))
print(receive(good, body, 1400, seen))
print(receive({**good, "webhook-timestamp": "2000"}, body, 1100, seen))
print(receive({"webhook-id": "evt_3"}, body, 1100, seen))
print(receive({**rotated, "webhook-id": "evt_1"}, body + b" ", 1100, set()))
print(receive(rotated, body, 1100, set()))
```

```text expect id=webhook
(200, 'processed')
(200, 'duplicate')
(401, 'bad signature')
(400, 'timestamp too old')
(400, 'timestamp in future')
(400, 'missing headers')
(401, 'bad signature')
(200, 'processed')
```

```python solution id=webhook
import base64, hashlib, hmac

SECRET = b"whsec_test_secret_32_bytes_long!"

def sign(msg_id, ts, body, secret=SECRET):
    to_sign = f"{msg_id}.{ts}.".encode() + body
    return "v1," + base64.b64encode(hmac.new(secret, to_sign, hashlib.sha256).digest()).decode()

def receive(headers, body, now, seen):
    try:
        msg_id, ts, sigs = headers["webhook-id"], int(headers["webhook-timestamp"]), headers["webhook-signature"]
    except KeyError:
        return (400, "missing headers")
    if now - ts > 300:
        return (400, "timestamp too old")
    if ts - now > 300:
        return (400, "timestamp in future")
    expected = sign(msg_id, ts, body)
    if not any(hmac.compare_digest(expected, s) for s in sigs.split(" ")):
        return (401, "bad signature")
    if msg_id in seen:
        return (200, "duplicate")
    seen.add(msg_id)
    return (200, "processed")

body = b'{"id":"evt_1","type":"invoice.paid"}'
good = {"webhook-id": "evt_1", "webhook-timestamp": "1000", "webhook-signature": sign("evt_1", 1000, body)}
rotated = {**good, "webhook-signature": sign("evt_1", 1000, body, b"old-secret") + " " + sign("evt_1", 1000, body)}
seen = set()
print(receive(good, body, 1100, seen))
print(receive(good, body, 1100, seen))
print(receive({**good, "webhook-id": "evt_2"}, body, 1100, seen))
print(receive(good, body, 1400, seen))
print(receive({**good, "webhook-timestamp": "2000"}, body, 1100, seen))
print(receive({"webhook-id": "evt_3"}, body, 1100, seen))
print(receive({**rotated, "webhook-id": "evt_1"}, body + b" ", 1100, set()))
print(receive(rotated, body, 1100, set()))
```

Notice `evt_2` fails: the id is part of the signed content, so an attacker cannot relabel a captured
event to bypass dedupe. And note the `1400` case: 400 s old is outside the window even with a valid
signature.

## Interview check

**Q: How do you secure webhooks?**
> HMAC-SHA256 signature over id, timestamp and the raw body with a per-endpoint secret; constant-time comparison; timestamp tolerance to stop replays; dedupe on event id; HTTPS only; support multiple signatures for secret rotation. Optionally mTLS or published source IPs.

**Q: Why must the receiver use the raw request body?**
> The signature covers exact bytes. Parsing and re-serialising JSON changes whitespace, key order or number formatting, so verification fails (or, worse, developers disable it).

**Q: How do you design webhook retries?**
> At-least-once delivery: retry non-2xx and timeouts with exponential backoff over hours or days, keep a delivery log and manual redelivery, disable endpoints that keep failing and notify the owner. Consumers must be idempotent and should ack quickly then process asynchronously.

**Q: Events can arrive out of order. What do consumers do?**
> Do not assume order: compare event `created` time or object version with what they have stored and ignore older events, or treat events as notifications and fetch the current object state from the API.

**Q: Fat or thin events?**
> Fat events save a callback but can be stale and leak data if a URL is misconfigured; thin events force a fetch (fresh, authorized) at the cost of an API call. Commonly: send the snapshot, version it, and recommend refetching for decisions that matter.
