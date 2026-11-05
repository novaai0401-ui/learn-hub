---
title: Design questions with Spring Boot
description: "Senior-level design prompts — idempotent payment API, the transactional outbox, API versioning and module boundaries — answered with Spring building blocks and a runnable idempotency-key model."
minutes: 14
objectives:
  - Design an idempotent POST endpoint with an idempotency key
  - Explain the dual-write problem and the transactional outbox
  - Discuss layering, modular monolith vs microservices, and API evolution
---

## Explain it like I'm 10

Senior interviews ask you to design parts of a system. This lesson answers three: a payment API that is safe to retry, saving an order and announcing it reliably, and how to organise code into clear modules.

- **Safe retries**: like a shop that writes your order number on a receipt; if you ask again with the same number, they show the same receipt instead of charging twice.
- **Outbox**: like writing "send letter to Grandma" in your diary at the same moment you do your homework, then a helper posts the letters from the diary. Nothing is forgotten if you are interrupted.
- **Boundaries**: each module is a room with a door; others use the door, not the window.

Tiny example: POST /payments with key k1 charges 10 once; a retry with k1 returns the stored result. The order row and an OrderPlaced outbox row are saved in one transaction; a relay later publishes it to Kafka.

**Words to know**
- **Idempotency key**: a unique id that makes retries safe.
- **Transactional outbox**: an events table written in the same transaction as the data.
- **Relay**: a process that publishes outbox rows to a message system.
- **Kafka**: a messaging system for event streams.
- **Dual write**: writing to two systems separately, which can half-fail.
- **Module boundary**: the edge that separates one part of the code from another.

## Prompt 1: "Clients retry POST /payments on timeout. Make it safe."

* Client sends `Idempotency-Key: <uuid>`. Server stores `(key, request hash, status, response)` in a table with a unique constraint,
  **in the same transaction** as the payment.
* Same key + same body → return the stored response. Same key + different body → `422`. Key in progress → `409`.
* Expire keys after 24 h with a scheduled cleanup (ShedLock on a cluster).

```java run
import java.util.*;

public class Main {
    record Stored(int bodyHash, String response) {}
    static final Map<String, Stored> KEYS = new LinkedHashMap<>();
    static int charges;

    static String pay(String key, String body) {
        Stored s = KEYS.get(key);
        if (s != null) return s.bodyHash() == body.hashCode() ? "replayed: " + s.response() : "422 key reused with different body";
        charges++;
        String response = "201 payment#" + charges + " " + body;
        KEYS.put(key, new Stored(body.hashCode(), response));      // same DB transaction as the charge
        return response;
    }

    public static void main(String[] args) {
        System.out.println(pay("k-1", "{\"amount\":100}"));
        System.out.println(pay("k-1", "{\"amount\":100}"));     // client retry after a timeout
        System.out.println(pay("k-1", "{\"amount\":999}"));
        System.out.println(pay("k-2", "{\"amount\":100}"));
        System.out.println("cards charged: " + charges);
    }
}
```

## Prompt 2: "Save the order and publish OrderPlaced to Kafka."

Writing to the DB and then to Kafka is a **dual write**: a crash between them loses the event, and publishing first can announce an order
that rolls back. `@Transactional` cannot span both.

**Transactional outbox**: insert the event into an `outbox` table in the same DB transaction as the order; a relay (scheduled poller or
Debezium CDC) publishes and marks rows sent. Consumers must be **idempotent** (at-least-once delivery). Spring Modulith offers this as
an event publication registry; `@TransactionalEventListener(phase = AFTER_COMMIT)` is the in-process cousin (but loses events on crash).

## Prompt 3: structure and boundaries

* **Package by feature** (`order/`, `payment/`) over by layer; keep controllers thin, services transactional, repositories per aggregate.
* **Modular monolith first** (Spring Modulith verifies module dependencies) — split into services when team ownership, scaling or deploy
  cadence demands it, not by default.
* **API evolution**: additive changes are compatible; for breaking ones version via path (`/v2`) or media type. Never expose entities —
  use DTOs/records so the schema can evolve independently of the table.
* **Cross-cutting**: one `@RestControllerAdvice` with ProblemDetail, a correlation-id filter, Micrometer observations, security at the edge
  and on methods.

## Exercise: an outbox relay

Implement `relay` so it publishes **unsent** outbox rows in id order, marks them sent, and is safe to run twice (no duplicates).

```java exercise id=outbox-relay
import java.util.*;

public class Main {
    static final class Row { final int id; final String event; boolean sent; Row(int id, String e) { this.id = id; this.event = e; } }
    static final List<Row> OUTBOX = new ArrayList<>();
    static final List<String> KAFKA = new ArrayList<>();

    static void placeOrder(int id) {          // one DB transaction: order row + outbox row
        OUTBOX.add(new Row(id, "OrderPlaced#" + id));
    }

    static int relay() {
        int published = 0;
        // TODO: for each row in OUTBOX (already in id order) that is not sent: add row.event to KAFKA, mark sent, count it
        return published;
    }

    public static void main(String[] args) {
        placeOrder(1); placeOrder(2);
        System.out.println("relay run 1 published " + relay());
        placeOrder(3);
        System.out.println("relay run 2 published " + relay());
        System.out.println("relay run 3 published " + relay());
        System.out.println(KAFKA);
    }
}
```

```text expect id=outbox-relay
relay run 1 published 2
relay run 2 published 1
relay run 3 published 0
[OrderPlaced#1, OrderPlaced#2, OrderPlaced#3]
```

```java solution id=outbox-relay
import java.util.*;

public class Main {
    static final class Row { final int id; final String event; boolean sent; Row(int id, String e) { this.id = id; this.event = e; } }
    static final List<Row> OUTBOX = new ArrayList<>();
    static final List<String> KAFKA = new ArrayList<>();

    static void placeOrder(int id) {
        OUTBOX.add(new Row(id, "OrderPlaced#" + id));
    }

    static int relay() {
        int published = 0;
        for (Row r : OUTBOX) {
            if (r.sent) continue;
            KAFKA.add(r.event);
            r.sent = true;
            published++;
        }
        return published;
    }

    public static void main(String[] args) {
        placeOrder(1); placeOrder(2);
        System.out.println("relay run 1 published " + relay());
        placeOrder(3);
        System.out.println("relay run 2 published " + relay());
        System.out.println("relay run 3 published " + relay());
        System.out.println(KAFKA);
    }
}
```

In reality the relay can crash after publishing but before marking the row, so the event is sent twice — which is exactly why consumers
must be idempotent.

## Interview check

**Q: How do you make a POST idempotent?**
> An idempotency key stored with the result under a unique constraint in the same transaction; replays return the stored response.

**Q: What is the dual-write problem?**
> Updating two systems (DB and broker) without a shared transaction: any crash in between leaves them inconsistent. Solve with an outbox + relay/CDC and idempotent consumers.

**Q: `@TransactionalEventListener` vs outbox?**
> The listener runs after commit in the same JVM — simple, but the event is lost if the process dies before it runs. The outbox persists the event with the data.

**Q: Monolith or microservices for a new product?**
> A well-modularised monolith (clear package/module boundaries, separate schemas per module) until there is a concrete reason — independent
> scaling, team autonomy, deploy cadence — to pay the cost of distribution.
