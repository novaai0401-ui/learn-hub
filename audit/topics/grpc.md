# gRPC and Protocol Buffers track: topic checklist (acceptance test)

Sources consulted:
- Protocol Buffers encoding guide (varints, ZigZag, wire types, packed fields, limits) (https://protobuf.dev/programming-guides/encoding/)
- Protocol Buffers language guide, proto3, Editions overview and feature settings (https://protobuf.dev/programming-guides/proto3/, https://protobuf.dev/editions/overview/)
- gRPC guides: deadlines, retry, request hedging, keepalive, health checking, status codes, performance best practices, load balancing, metadata, interceptors (https://grpc.io/docs/guides/, https://grpc.io/docs/guides/retry/, https://grpc.io/docs/guides/request-hedging)
- gRPC over HTTP/2 protocol spec and gRPC-Web protocol (https://github.com/grpc/grpc/blob/master/doc/PROTOCOL-HTTP2.md, https://github.com/grpc/grpc/blob/master/doc/PROTOCOL-WEB.md), HTTP to gRPC status mapping (doc/http-grpc-status-mapping.md), connection backoff (doc/connection-backoff.md)
- Google API Improvement Proposals: AIP-121, 122, 131-136, 151, 154, 155, 158, 193 (https://google.aip.dev/)
- buf documentation: lint rules, breaking categories, buf.yaml v2 (https://buf.build/docs/)
- techprep.app, "123 gRPC Interview Questions and Answers (2026)" (https://www.techprep.app/blog/grpc-interview-questions)
- Second Talent, "Top 20 gRPC developer interview questions" (https://www.secondtalent.com/interview-guide/grpc-developers/)
- techinterview.org, "Low Level Design: gRPC Design Deep Dive" (https://www.techinterview.org/post/3233474114/lld-grpc-design-deep-dive/)
- besthub.dev, "Classic gRPC Interview Questions with Answers" (https://www.besthub.dev/articles/classic-grpc-interview-questions-with-answers-must-save-for-your-prep-daf69c49c4a5)

Status legend: Covered = real explanation plus a runnable example or exercise. Paths are `content/grpc/<module>/<lesson>`.
Runnable cells are from-scratch stdlib re-implementations (grpcio cannot run in the app); production code is in
static fences and in `workbench/grpc-lab/`.

## Core topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | RPC history (Sun RPC, CORBA, SOAP, Thrift, Stubby) and why gRPC | 01/01 | Covered |
| 2 | HTTP/2: connections, streams, frames, multiplexing, HPACK, flow control | 01/02, 07/03 | Covered |
| 3 | gRPC vs REST vs GraphQL vs message queues; when not to use gRPC | 01/03 | Covered |
| 4 | proto3 messages, field numbers, scalar types and language mappings | 02/01 | Covered |
| 5 | Enums (zero value, aliases, open vs closed), oneof, maps, repeated | 02/02 | Covered |
| 6 | Well-known types: Timestamp, Duration, Any, Struct, FieldMask, Empty, wrappers | 02/03 | Covered |
| 7 | Field presence, `optional`, Editions 2023/2024 vs proto2/proto3 | 02/04 | Covered |
| 8 | Packages, imports, name resolution, code generation (protoc, grpcio-tools, buf generate) | 02/05 | Covered |
| 9 | Wire format: varints, tags, wire types | 03/01 | Covered |
| 10 | ZigZag, fixed-width, float, bool encodings | 03/02 | Covered |
| 11 | Length-delimited, nested messages, packed repeated, merging | 03/03 | Covered |
| 12 | Unknown fields, defaults, empty messages | 03/04 | Covered |
| 13 | A .proto parser and descriptors | 04/01 | Covered |
| 14 | Schema-driven encoder/decoder; real protobuf APIs in Python/Go/Java | 04/02 | Covered |
| 15 | Payload size and encode cost vs JSON | 04/03 | Covered |
| 16 | Backward/forward compatibility demonstrated byte by byte | 05/01 | Covered |
| 17 | Reserved fields, deprecation, expand/contract | 05/02 | Covered |
| 18 | gRPC length-prefixed framing, compression flag | 07/01 | Covered |
| 19 | Request headers, grpc-timeout, trailers, Trailers-Only | 07/02 | Covered |
| 20 | Unary RPC; channels, stubs, servicers (grpcio, Go, Java, Node) | 08/01 | Covered |
| 21 | Server streaming and client streaming | 08/02 | Covered |
| 22 | Bidirectional streaming, half-close, choosing the call type | 08/03 | Covered |
| 23 | Status codes and retryability | 09/01 | Covered |
| 24 | Deadlines, timeouts, cancellation propagation | 09/03 | Covered |
| 25 | Metadata and interceptors | 10/01 | Covered |
| 26 | TLS, mTLS, token auth, per-call credentials | 10/02 | Covered |
| 27 | Health checking and server reflection, grpcurl | 11/04 | Covered |
| 28 | Testing: in-process servers, mocks | 14/03 | Covered |

## Senior topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Google AIP design: resource names, standard and custom methods, idempotent create | 06/01 | Covered |
| 2 | Pagination tokens, FieldMask updates, long-running operations | 06/02 | Covered |
| 3 | buf lint, breaking categories, BSR, CI | 05/03 | Covered |
| 4 | Flow control, backpressure, BDP, MAX_CONCURRENT_STREAMS | 07/03, 08/03 | Covered |
| 5 | Rich error model: google.rpc.Status, error details, grpc-status-details-bin | 09/02 | Covered |
| 6 | Retries with service config, backoff, commit, pushback, throttling | 11/01 | Covered |
| 7 | Hedging and tail latency | 11/02 | Covered |
| 8 | Keepalive, connectivity states, max connection age, GOAWAY, graceful shutdown | 11/03 | Covered |
| 9 | Why L4 load balancers fail with gRPC | 12/01 | Covered |
| 10 | Client-side LB: pick_first, round_robin, weighted, ORCA, ring_hash | 12/02 | Covered |
| 11 | L7 proxies (Envoy), meshes (Linkerd, Istio), xDS and proxyless gRPC | 12/03 | Covered |
| 12 | gRPC in Kubernetes: headless Services, probes, GRPCRoute, ingress, shutdown | 12/03, 11/04 | Covered |
| 13 | gRPC-Web, Connect protocol | 13/01 | Covered |
| 14 | gRPC-JSON transcoding (google.api.http, gRPC-Gateway, Envoy) | 13/02 | Covered |
| 15 | Observability: OpenTelemetry, per-attempt metrics, channelz, debug tracing | 14/01 | Covered |
| 16 | Performance tuning: message limits, compression, connection reuse, concurrency | 14/02 | Covered |
| 17 | Contract tests (buf breaking, golden fixtures, Pact) | 14/03 | Covered |
| 18 | Authorization by peer identity (SPIFFE), mesh mTLS | 10/02 | Covered |

## Top 20 asked questions
| # | Question | Source | Lesson |
|---|---|---|---|
| 1 | What is gRPC and why use it? | https://www.secondtalent.com/interview-guide/grpc-developers/ | 01/01, 15/01 |
| 2 | Why HTTP/2? Multiplexing and head-of-line blocking | https://www.techinterview.org/post/3233474114/lld-grpc-design-deep-dive/ | 01/02 |
| 3 | How is a protobuf message encoded? | https://protobuf.dev/programming-guides/encoding/ | 03/01-03 |
| 4 | Backward/forward compatibility rules | https://www.techprep.app/blog/grpc-interview-questions | 05/01-02 |
| 5 | proto2 vs proto3 vs Editions | https://protobuf.dev/editions/overview/ | 02/04 |
| 6 | Field presence and `optional` | https://protobuf.dev/programming-guides/proto3/ | 02/04 |
| 7 | The four communication patterns | https://www.secondtalent.com/interview-guide/grpc-developers/ | 08/01-03 |
| 8 | Deadlines and why to set them | https://grpc.io/docs/guides/ | 09/03 |
| 9 | Cancellation propagation | https://www.techinterview.org/post/3233474114/lld-grpc-design-deep-dive/ | 09/03 |
| 10 | Status codes; which are retryable | https://www.besthub.dev/articles/classic-grpc-interview-questions-with-answers-must-save-for-your-prep-daf69c49c4a5 | 09/01 |
| 11 | Rich error details | https://www.techprep.app/blog/grpc-interview-questions | 09/02 |
| 12 | Interceptors | https://www.besthub.dev/articles/classic-grpc-interview-questions-with-answers-must-save-for-your-prep-daf69c49c4a5 | 10/01 |
| 13 | Securing gRPC (TLS, mTLS, tokens) | https://www.techprep.app/blog/grpc-interview-questions | 10/02 |
| 14 | Load balancing gRPC; why L4 fails | https://www.besthub.dev/articles/classic-grpc-interview-questions-with-answers-must-save-for-your-prep-daf69c49c4a5 | 12/01-03 |
| 15 | pick_first vs round_robin | https://grpc.io/docs/guides/ | 12/02 |
| 16 | Retries and hedging | https://grpc.io/docs/guides/retry/ | 11/01-02 |
| 17 | Keepalive and connection management | https://grpc.io/docs/guides/ | 11/03 |
| 18 | gRPC from browsers (gRPC-Web, Connect, transcoding) | https://www.techprep.app/blog/grpc-interview-questions | 13/01-02 |
| 19 | Versioning and evolving an API | https://www.techprep.app/blog/grpc-interview-questions | 02/05, 05/* |
| 20 | Health checking, reflection, testing and observability | https://www.secondtalent.com/interview-guide/grpc-developers/ | 11/04, 14/01, 14/03 |

## Hands-on tasks
| # | Task | Lesson |
|---|---|---|
| 1 | Parse HTTP/2 frames | 01/02 |
| 2 | Encode/decode varints and tags by hand | 03/01 |
| 3 | ZigZag both ways | 03/02 |
| 4 | Decode packed and expanded repeated fields; encode nested messages | 03/03 |
| 5 | Strip unknown fields of every wire type | 03/04 |
| 6 | Lint a schema (duplicates, reserved, implementation range) | 04/01 |
| 7 | Decode a message from a newer writer (unknown fields, oneof last-wins) | 04/02 |
| 8 | Classify type changes by cross-reading; a mini breaking-change detector | 05/01, 05/02 |
| 9 | Implement buf-style lint rules | 05/03 |
| 10 | Idempotent Create, cursor pagination, FieldMask validation | 06/01, 06/02 |
| 11 | Streaming deframer with size limit | 07/01 |
| 12 | Build trailers with percent-encoded grpc-message; grpc-timeout encoding | 07/02 |
| 13 | HPACK dynamic table with eviction | 07/03 |
| 14 | Unary KV service; server-streamed batches; client-streaming stats; bidi ledger | 08/01-03 |
| 15 | Decode grpc-status-details-bin | 09/02 |
| 16 | Deadline budget planner; server-side deadline exceeded | 09/03 |
| 17 | Client interceptor chain; SPIFFE authorization | 10/01, 10/02 |
| 18 | Retry throttling; service-config normalization; hedge resolution | 11/01, 11/02 |
| 19 | Connectivity state machine; health Watch stream | 11/03, 11/04 |
| 20 | L4 skew measurement; weighted round robin; P2C picker | 12/01-03 |
| 21 | gRPC-Web body parser; status-to-HTTP mapping; PATCH transcoding | 13/01, 13/02 |
| 22 | RED metrics; chunk planning; testing a retrying client | 14/01-03 |
| 23 | Predict real grpcio bytes for the lab's messages; run the lab | 14/04 |
| 24 | Little's law capacity estimate; diagnose LB failures from symptoms | 15/03, 15/04 |

## Auditor additions

Added by the independent audit (2026-10-29) after checking the checklist against grpc.io (flow-control, keepalive,
retry and hedging guides), gRFC A6, buf's breaking-rules docs, protobuf.dev Editions docs, and interview lists at
techprep.app, secondtalent.com, techinterview.org and besthub.dev, plus a 2026 senior ASP.NET Core gRPC question list
(https://hashnode.com/posts/aspnet-core-grpc-interview-questions-senior-dotnet-2026/69ef756b9648312a333112c6).

### Senior additions
| # | Topic | Lesson | Status |
|---|---|---|---|
| 19 | Manual flow control (grpc-java `isReady`/`setOnReadyHandler`, `disableAutoRequest`/`request(n)`, Node `drain`) and the bidi write/write deadlock | 08/03 | Covered |
| 20 | HTTP/2 abuse limits: Rapid Reset (CVE-2023-44487), max header list size, stream limits, patch hygiene | 07/03 | Covered |
| 21 | Request validation with protovalidate as an interceptor | 10/01 | Covered |
| 22 | Circuit breaking vs outlier detection (Envoy thresholds, gRPC `outlier_detection` LB policy, A50) | 12/03 | Covered |
| 23 | Keepalive defaults on client and server (client keepalive off by default) | 11/03 | Covered |

### Hands-on additions
| # | Task | Lesson |
|---|---|---|
| 25 | Stream vs connection window accounting | 07/03 (exercise `windows`) |
| 26 | Pick the buf breaking category that catches a change | 05/03 (exercise `categories`) |
| 27 | Migrate proto3 presence to edition 2023 features | 02/04 (exercise `migrate`) |
