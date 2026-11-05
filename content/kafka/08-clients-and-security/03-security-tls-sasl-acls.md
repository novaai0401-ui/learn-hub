---
title: Security - TLS, SASL and ACLs
description: Listeners and security protocols, TLS encryption and mTLS, SASL mechanisms (SCRAM, OAUTHBEARER, GSSAPI, PLAIN), and ACL authorization with the KRaft StandardAuthorizer.
minutes: 18
objectives:
  - Map listener security protocols to encryption and authentication
  - Choose a SASL mechanism and configure a client
  - Evaluate ACL decisions including deny precedence and prefixed patterns
---

## Explain it like I'm 10

Securing Kafka answers three questions: can anyone listen in on the data, who is connecting, and what are they allowed to do? TLS handles the first, SASL or certificates the second, and ACLs the third.

Think of a club house. TLS is sending notes in a locked box so nobody on the way can read them. Authentication is the doorman checking your membership card. ACLs are the list on the wall saying "Ana may read the games cupboard; Ben may also write in the logbook".

Tiny example: the payments service connects on port 9094 using SASL SCRAM with a username and password, over TLS. An ACL allows user "payments" to read topic "orders" in group "pay-group". When it tries to write to "refunds", it is denied.

Words to know:
- **Listener**: a port and protocol a broker accepts connections on.
- **TLS / mTLS**: encrypted connection / where both sides show certificates.
- **SASL**: a framework for login methods.
- **SCRAM / OAUTHBEARER / GSSAPI / PLAIN**: password-hash, token, Kerberos and plain-password methods.
- **Principal**: the identity a client is recognised as.
- **ACL**: a rule allowing or denying an action on a resource.
- **StandardAuthorizer**: the KRaft component that checks ACLs.

## Three questions

1. **Encryption in transit**: TLS (Kafka still calls the protocol `SSL` in configs).
2. **Authentication**: who is this client? mTLS certificates or SASL.
3. **Authorization**: may this principal do this operation on this resource? ACLs.

## Listeners

Each listener has a name mapped to a security protocol:

| Protocol | Encrypted | Authenticated |
|---|---|---|
| `PLAINTEXT` | no | no |
| `SSL` | yes | only with client certs (`ssl.client.auth=required`, mTLS) |
| `SASL_PLAINTEXT` | no | yes (SASL) |
| `SASL_SSL` | yes | yes (SASL) |

```properties
listeners=INTERNAL://:9092,EXTERNAL://:9094,CONTROLLER://:9093
advertised.listeners=INTERNAL://kafka-0.kafka:9092,EXTERNAL://kafka-0.example.com:9094
listener.security.protocol.map=INTERNAL:SSL,EXTERNAL:SASL_SSL,CONTROLLER:SSL
inter.broker.listener.name=INTERNAL
listener.name.external.sasl.enabled.mechanisms=SCRAM-SHA-512
authorizer.class.name=org.apache.kafka.metadata.authorizer.StandardAuthorizer
super.users=User:admin;User:CN=kafka-broker
allow.everyone.if.no.acl.found=false
```

`advertised.listeners` is what clients are told to connect to after bootstrap. Wrong advertised addresses are the #1 cause of "connects to bootstrap then times out", especially behind Kubernetes Services or load balancers.

## SASL mechanisms

| Mechanism | How | Notes |
|---|---|---|
| `PLAIN` | Username/password sent as-is | Only over TLS; credentials in broker JAAS config or a custom callback |
| `SCRAM-SHA-256/512` | Salted challenge-response; credentials stored in cluster metadata | Common self-managed choice; manage with `kafka-configs.sh --alter --add-config 'SCRAM-SHA-512=[password=...]'` |
| `GSSAPI` | Kerberos | Enterprises with AD/Kerberos |
| `OAUTHBEARER` | OAuth 2 / OIDC tokens (KIP-768 adds production OIDC support since 3.1) | Central identity (Keycloak / Red Hat build of Keycloak, Okta); Strimzi supports it natively |

Client config:

```properties
security.protocol=SASL_SSL
sasl.mechanism=SCRAM-SHA-512
sasl.jaas.config=org.apache.kafka.common.security.scram.ScramLoginModule required username="billing" password="${file:/etc/kafka/secret.properties:password}";
ssl.truststore.location=/etc/kafka/truststore.p12
ssl.truststore.type=PKCS12
```

Use config providers (`${file:...}`, `${env:...}` via `config.providers`) rather than literal passwords in properties files.

## ACLs

An ACL: `principal` is `ALLOW`/`DENY` `operation` on a `resource` (`TOPIC`, `GROUP`, `CLUSTER`, `TRANSACTIONAL_ID`, `DELEGATION_TOKEN`) matched by `LITERAL` name, `PREFIXED` name, or wildcard `*`, from a `host`.

```bash
bin/kafka-acls.sh --bootstrap-server kafka:9092 --command-config admin.properties \
  --add --allow-principal User:billing --operation Read --topic orders --group billing

bin/kafka-acls.sh --bootstrap-server kafka:9092 --command-config admin.properties \
  --add --allow-principal User:checkout --producer --topic orders --resource-pattern-type prefixed
```

A consumer needs **Read on the topic and Read on the group**. `--producer` grants Write, Describe (and Create) on the topic; transactional producers also need Write (and Describe) on their `TRANSACTIONAL_ID`. Since 3.0 (KIP-679) an idempotent producer needs only Write on the topic; older brokers required `IdempotentWrite` on the `CLUSTER` resource.

Decision rules:

1. Super users are always allowed.
2. Any matching **DENY** wins.
3. Otherwise any matching **ALLOW** allows. `Read`, `Write`, `Delete`, `Alter` also imply `Describe`.
4. No match: deny (unless `allow.everyone.if.no.acl.found=true`).

```js run
const acls = [
  { principal: "User:billing", op: "Read", type: "TOPIC", name: "orders", pattern: "LITERAL", perm: "ALLOW" },
  { principal: "User:billing", op: "Read", type: "GROUP", name: "billing", pattern: "LITERAL", perm: "ALLOW" },
  { principal: "User:checkout", op: "Write", type: "TOPIC", name: "orders", pattern: "PREFIXED", perm: "ALLOW" },
  { principal: "User:*", op: "Write", type: "TOPIC", name: "orders.audit", pattern: "LITERAL", perm: "DENY" },
];
const matches = (a, p, op, type, name) =>
  (a.principal === p || a.principal === "User:*") && a.type === type &&
  (a.op === op || a.op === "All" || (op === "Describe" && ["Read", "Write", "Delete", "Alter"].includes(a.op))) &&
  (a.name === "*" || (a.pattern === "LITERAL" ? a.name === name : name.startsWith(a.name)));
function authorize(p, op, type, name) {
  const m = acls.filter(a => matches(a, p, op, type, name));
  if (m.some(a => a.perm === "DENY")) return "DENIED (explicit deny)";
  if (m.some(a => a.perm === "ALLOW")) return "ALLOWED";
  return "DENIED (no matching ACL)";
}
console.log(authorize("User:checkout", "Write", "TOPIC", "orders.eu"));
console.log(authorize("User:checkout", "Write", "TOPIC", "orders.audit"));
console.log(authorize("User:billing", "Describe", "TOPIC", "orders"));
console.log(authorize("User:billing", "Write", "TOPIC", "orders"));
```

## Exercise: can this consumer start?

A consumer must have `Read` on its topic **and** `Read` on its group. Using the `authorize` logic above (copied in the starter), write `canConsume(principal, topic, group)` returning `"ok"` or the first missing permission as `"missing Read TOPIC <name>"` / `"missing Read GROUP <name>"`.

```js exercise id=can-consume
const acls = [
  { principal: "User:billing", op: "Read", type: "TOPIC", name: "orders", pattern: "LITERAL", perm: "ALLOW" },
  { principal: "User:billing", op: "Read", type: "GROUP", name: "billing", pattern: "PREFIXED", perm: "ALLOW" },
  { principal: "User:search", op: "Read", type: "TOPIC", name: "*", pattern: "LITERAL", perm: "ALLOW" },
];
const matches = (a, p, op, type, name) =>
  (a.principal === p || a.principal === "User:*") && a.type === type && (a.op === op || a.op === "All") &&
  (a.name === "*" || (a.pattern === "LITERAL" ? a.name === name : name.startsWith(a.name)));
const allowed = (p, op, type, name) => { const m = acls.filter(a => matches(a, p, op, type, name)); return !m.some(a => a.perm === "DENY") && m.some(a => a.perm === "ALLOW"); };
function canConsume(principal, topic, group) {
  // TODO
  return "ok";
}
console.log(canConsume("User:billing", "orders", "billing-v2"));
console.log(canConsume("User:billing", "payments", "billing"));
console.log(canConsume("User:search", "orders", "search"));
```

```text expect id=can-consume
ok
missing Read TOPIC payments
missing Read GROUP search
```

```js solution id=can-consume
const acls = [
  { principal: "User:billing", op: "Read", type: "TOPIC", name: "orders", pattern: "LITERAL", perm: "ALLOW" },
  { principal: "User:billing", op: "Read", type: "GROUP", name: "billing", pattern: "PREFIXED", perm: "ALLOW" },
  { principal: "User:search", op: "Read", type: "TOPIC", name: "*", pattern: "LITERAL", perm: "ALLOW" },
];
const matches = (a, p, op, type, name) =>
  (a.principal === p || a.principal === "User:*") && a.type === type && (a.op === op || a.op === "All") &&
  (a.name === "*" || (a.pattern === "LITERAL" ? a.name === name : name.startsWith(a.name)));
const allowed = (p, op, type, name) => { const m = acls.filter(a => matches(a, p, op, type, name)); return !m.some(a => a.perm === "DENY") && m.some(a => a.perm === "ALLOW"); };
function canConsume(principal, topic, group) {
  if (!allowed(principal, "Read", "TOPIC", topic)) return `missing Read TOPIC ${topic}`;
  if (!allowed(principal, "Read", "GROUP", group)) return `missing Read GROUP ${group}`;
  return "ok";
}
console.log(canConsume("User:billing", "orders", "billing-v2"));
console.log(canConsume("User:billing", "payments", "billing"));
console.log(canConsume("User:search", "orders", "search"));
```

## Interview check

**Q: SSL vs SASL_SSL?**
> Both encrypt with TLS. `SSL` authenticates clients only with certificates (mTLS) if required; `SASL_SSL` authenticates with a SASL mechanism (SCRAM, OAUTHBEARER, GSSAPI, PLAIN) inside the TLS connection.

**Q: Which ACLs does a consumer need?**
> Read on the topic and Read on the consumer group (Describe is implied). Transactional producers additionally need Write on their transactional ID.

**Q: Does an ALLOW override a DENY?**
> No. Any matching DENY wins over any ALLOW. With no matching ACL, the default is deny unless `allow.everyone.if.no.acl.found=true`.

**Q: A client connects to the bootstrap server, then times out. Likely cause?**
> `advertised.listeners` returns hostnames the client cannot reach (internal pod DNS, wrong port). The bootstrap connection only fetches metadata; data traffic goes to advertised addresses.

**Q: Why is PLAIN acceptable in some deployments?**
> Only over TLS (SASL_SSL), ideally with a callback that checks credentials against an external store. Over SASL_PLAINTEXT it sends passwords in clear text.
