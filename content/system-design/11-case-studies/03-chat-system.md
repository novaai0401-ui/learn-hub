---
title: "Case study: chat system (WhatsApp-style)"
description: One-to-one and group messaging with WebSocket gateways, message ordering, delivery receipts, offline delivery, presence and end-to-end encryption.
minutes: 18
objectives:
  - Design the send path from sender socket to recipient socket with persistence
  - Order messages per conversation and implement sent/delivered/read receipts
  - Handle offline users, multi-device, presence and group fan-out
---

## Explain it like I'm 10

This case study designs a chat app like WhatsApp: one-to-one and group messages, delivery ticks, online status, offline delivery and end-to-end encryption.

Think of passing notes in class through a helper. You give your note to the helper (the gateway), who stamps it with the next number for that conversation. If your friend is in the room, the helper hands it over and tells you "delivered". If not, it goes in their tray until they come back. Numbers let your friend spot a missing note: "I have 1, 2 and 4, where is 3?"

Tiny example: ticks only move forward: sent, then delivered, then read. If a "delivered" message arrives after "read" because of network delays, the status stays at read.

Words to know:
- **WebSocket gateway**: a server holding open two-way connections to devices.
- **Sequence number**: a per-conversation counter that orders messages.
- **Delivery receipt**: a signal that the message reached or was read on a device.
- **Inbox**: stored messages waiting for an offline device.
- **Presence**: whether a user is online, and when they were last seen.
- **Heartbeat**: a regular "still here" signal from a device.
- **End-to-end encryption**: only the sender and receiver devices can read the message, not the server.

## Requirements

1:1 and group chat (up to 1k members), online/offline delivery, receipts (sent ✓, delivered ✓✓, read), presence, multi-device, media, history sync. 500M DAU, 50 messages/user/day ≈ 300k msg/s avg; p99 delivery < 500 ms when both online; messages durable.

## Architecture

```text
client <-WebSocket-> chat gateway (stateful: connections) <-> session registry (user -> gateway, Redis)
                         |
                         v
                  message service -> messages store (Cassandra/HBase: partition = conversation_id, clustering = seq)
                         |                       \-> per-user inbox for offline delivery
                         +-> route to recipient's gateway (pub/sub or direct RPC)
                         +-> push notification service (APNs/FCM) if offline
media: client uploads to object storage via pre-signed URL, sends message with media id
```

## Send path

1. Sender sends `{clientMsgId, convId, body}` over the socket.
2. Message service assigns a per-conversation **sequence number** (monotonic within the conversation; from a per-conversation counter or the partition leader), persists, then **acks** the sender (✓ sent). The `clientMsgId` makes retries idempotent.
3. Looks up recipient sessions; pushes to each device's gateway; if offline, stores in inbox and sends a push notification.
4. Recipient device acks → delivered (✓✓) event back to sender; read receipt when displayed.

**Ordering:** global order is unnecessary; per-conversation order by server sequence is what users perceive. Clients sort by seq and detect gaps (fetch missing range).

**Groups:** fan-out on write to members' inboxes for small groups; for large groups store once per conversation and have members pull by sequence.

**Presence:** heartbeats to a presence service with TTL; publish changes only to interested contacts (subscribed), throttled; "last seen" stored lazily.

**E2E encryption:** the Signal protocol (X3DH key agreement + Double Ratchet) used by WhatsApp; the server stores only ciphertext, so server-side search and moderation are not possible; group messages use sender keys.

```js run
// Per-conversation sequencing with idempotent retries and gap detection on the client.
const convSeq = {}; const store = []; const seen = new Map();
function send(convId, clientMsgId, body) {
  const key = convId + "|" + clientMsgId;
  if (seen.has(key)) return seen.get(key);                // retry -> same ack
  const seq = (convSeq[convId] = (convSeq[convId] || 0) + 1);
  store.push({ convId, seq, body });
  const ack = { convId, seq }; seen.set(key, ack); return ack;
}
console.log(send("c1", "m-a", "hi"), send("c1", "m-b", "there"), send("c1", "m-a", "hi"));
const received = [1, 2, 4, 5];
const gaps = []; for (let s = received[0]; s <= received[received.length - 1]; s++) if (!received.includes(s)) gaps.push(s);
console.log("client must fetch missing seq:", gaps);
```

## Exercise: receipt state machine

Message status only moves forward: `sent` → `delivered` → `read`. Events may arrive out of order or duplicated. For a group message, the sender's overall status is the **minimum** across recipients. Print the per-recipient statuses and the overall status after the events.

```js exercise id=sd-receipts
const order = ["sent", "delivered", "read"];
const status = { bob: "sent", cara: "sent", dan: "sent" };
const events = [["bob", "read"], ["cara", "delivered"], ["bob", "delivered"], ["dan", "delivered"], ["cara", "read"], ["dan", "delivered"]];
for (const [who, st] of events) {
  // TODO only move forward
  status[who] = st;
}
const overall = "?"; // TODO minimum
console.log(status, overall);
```

```text expect id=sd-receipts
{
  "bob": "read",
  "cara": "read",
  "dan": "delivered"
} delivered
```

```js solution id=sd-receipts
const order = ["sent", "delivered", "read"];
const status = { bob: "sent", cara: "sent", dan: "sent" };
const events = [["bob", "read"], ["cara", "delivered"], ["bob", "delivered"], ["dan", "delivered"], ["cara", "read"], ["dan", "delivered"]];
for (const [who, st] of events) {
  if (order.indexOf(st) > order.indexOf(status[who])) status[who] = st;
}
const overall = order[Math.min(...Object.values(status).map(s => order.indexOf(s)))];
console.log(status, overall);
```

## Interview check

**Q: How do you guarantee message order?**
> Per conversation, not globally: a server-assigned monotonic sequence per conversation (single writer per conversation partition). Clients order by sequence and fetch gaps; client timestamps are not trusted for ordering.

**Q: What happens when the recipient is offline?**
> Message is persisted and appended to their inbox; a push notification wakes the device; on reconnect the client syncs from its last acknowledged sequence per conversation, then acks to trigger delivered receipts.

**Q: How do you scale WebSocket gateways?**
> Size by concurrent connections; keep a session registry user → gateway (with TTL heartbeats); route by lookup or pub/sub; drain on deploy with reconnect backoff; keep gateways thin and stateless beyond connections.

**Q: How does E2E encryption change the design?**
> The server routes and stores ciphertext only; key distribution (prekeys) is a server function; multi-device needs per-device sessions; features like server search, previews and moderation move to the client or disappear.

**Q: Group of 1,000 members: fan-out on write?**
> Fan-out of a message reference to 1,000 inboxes is fine; for much larger channels store once and let members pull by sequence, with push notifications throttled and collapsed.
