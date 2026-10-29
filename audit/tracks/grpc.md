# gRPC and Protocol Buffers track audit (2026-10-29)

Auditor: independent pass under `audit-brief.md`. I read all 48 lessons in full (prose, static fences, run cells,
exercises, solutions, interview checks) and the three embedded setup libraries (wire format, `.proto` codec,
mini-gRPC). Every run cell was executed with `python -I -c` with its lesson's setup prepended, and the output
compared with the surrounding prose. Byte-level claims were checked by hand against protobuf.dev's encoding guide
**and** against the real upb protobuf runtime (protobuf 5.29.6) and real grpcio 1.80.0, which happen to be installed
on this machine. I built the descriptors dynamically, so no protoc or pip install was needed.

## Final scores

| Area | Items | Covered | Partial | Missing | % Covered |
|---|---|---|---|---|---|
| Core | 28 | 28 | 0 | 0 | 100% |
| Senior | 23 (18 + 5 added) | 23 | 0 | 0 | 100% |
| Top-20 questions | 20 | 20 | 0 | 0 | 100% |
| Hands-on | 27 (24 + 3 added) | 27 | 0 | 0 | 100% |

### Round history

| Round | Core | Senior | Top-20 | Hands-on | Verify |
|---|---|---|---|---|---|
| 0, author's list as given | 28/28 = 100%, with fact errors in the content (see corrections) | 18/18 = 100%; 11/01's jitter formula was outdated and 07/03's MAX_CONCURRENT_STREAMS default was wrong | 20/20 = 100% | 24/24 = 100% (#12 grpc-timeout had a run cell only) | 48 lessons, 56 exercises, 56 passed, 0 failed, 0 structural, 0 run-cell warnings |
| 1, after checklist additions (before fill) | 28/28 = 100% | 23 items: 18 C / 3 P (21 protovalidate: named in one 10/01 answer; 22 circuit breaking/outlier detection: one-line mentions in 12/02 and 12/03; 23 keepalive defaults: only the timeout and enforcement values) / 2 M (19 manual flow control, 20 Rapid Reset/HTTP/2 abuse limits) = 78.3% | 20/20 = 100% | 24/27 = 88.9% (3 new tasks missing) | |
| 2, after fill and re-grade | 28/28 = 100% | 23/23 = 100% | 20/20 = 100% | 27/27 = 100% | 48 lessons, 63 exercises, 63 passed, 0 failed, 0 structural problems, 0 run-cell warnings |

Two loop rounds: audit and fill, then a re-grade of every changed item. After round 2 no item was below Covered.

## Per-item grades (final)

Paths are `content/grpc/<module>/<lesson>`.

### Core
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | RPC history, why gRPC | C | 01/01 "A short history", "The three layers", interview check |
| 2 | HTTP/2 streams, frames, HPACK, flow control | C | 01/02 frame header + multiplexing + HPACK cells; 07/03 |
| 3 | gRPC vs REST/GraphQL/queues | C | 01/03 comparison table, "When NOT to use gRPC" |
| 4 | Messages, field numbers, scalars | C | 02/01 scalar table, 1-15 tag rule, defaults |
| 5 | Enums, oneof, maps, repeated | C | 02/02 open vs closed, oneof last-wins, map entry cell; new `mapenc` exercise |
| 6 | Well-known types | C | 02/03 table, Timestamp floor rule, Any vs oneof; new `timestamp` exercise |
| 7 | Presence, optional, Editions | C | 02/04 presence table, features table, 2024 changes; new `migrate` exercise |
| 8 | Packages, imports, codegen | C | 02/05 resolution cell, protoc/buf.gen.yaml v2 |
| 9 | Varints, tags | C | 03/01 08 96 01 walk-through, tag sizes |
| 10 | ZigZag, fixed, float, bool | C | 03/02 cells (checked against upb: -0.0 is serialized) |
| 11 | LEN, nested, packed, merge | C | 03/03 spec examples, packed vs expanded |
| 12 | Unknown fields, defaults | C | 03/04 v1 middle-service round trip |
| 13 | .proto parser, descriptors | C | 04/01 parser cell, protoc plugin protocol |
| 14 | Schema-driven codec, real APIs | C | 04/02: the toy User bytes are identical to upb's output |
| 15 | Size vs JSON | C | 04/03 measured 2.66x, gzip narrowing |
| 16 | Compatibility byte by byte | C | 05/01 cross_read cells (int32 to sint32 gives -2147483646, the same as upb) |
| 17 | reserved, deprecation, expand/contract | C | 05/02 (editions reserved-name syntax fixed) |
| 18 | 5-byte framing, compression flag | C | 07/01 deframer |
| 19 | Headers, grpc-timeout, trailers, Trailers-Only | C | 07/02; new `timeout` exercise |
| 20 | Unary, channels, stubs (4 languages) | C | 08/01 |
| 21 | Server and client streaming | C | 08/02 |
| 22 | Bidi, half-close, choosing the type | C | 08/03 |
| 23 | Status codes, retryability | C | 09/01 (library-never-generates list and HTTP mapping match statuscodes.md and http-grpc-status-mapping.md) |
| 24 | Deadlines, cancellation | C | 09/03 propagated vs fresh budget cell |
| 25 | Metadata, interceptors | C | 10/01 chain cell, Java ordering caveat |
| 26 | TLS, mTLS, call credentials | C | 10/02 (grpcio API names verified against grpcio 1.80) |
| 27 | Health, reflection, grpcurl | C | 11/04 |
| 28 | Testing | C | 14/03 |

### Senior
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | AIP resources and methods, idempotent create | C | 06/01 |
| 2 | Pagination, FieldMask, LRO | C | 06/02 |
| 3 | buf lint/breaking/BSR/CI | C | 05/03, with the new category subtleties and `categories` exercise |
| 4 | Flow control, BDP, MAX_CONCURRENT_STREAMS | C | 07/03 (defaults corrected), 08/03 |
| 5 | Rich error model | C | 09/02 |
| 6 | Retries, backoff, commit, pushback, throttling | C | 11/01 (jitter and validation rules corrected to current A6) |
| 7 | Hedging | C | 11/02 (language support matches grpc.io: Java only) |
| 8 | Keepalive, connectivity, GOAWAY | C | 11/03 |
| 9 | Why L4 fails | C | 12/01 |
| 10 | Client-side LB policies | C | 12/02 |
| 11 | Envoy, meshes, xDS | C | 12/03 |
| 12 | Kubernetes specifics | C | 12/03 checklist, 11/04 probes |
| 13 | gRPC-Web, Connect | C | 13/01 |
| 14 | JSON transcoding | C | 13/02 (`grpc_json_transcoder` fields checked) |
| 15 | Observability | C | 14/01 (A66 metric names) |
| 16 | Performance tuning | C | 14/02 |
| 17 | Contract tests | C | 14/03 |
| 18 | SPIFFE authorization, mesh mTLS | C | 10/02 |
| 19 | Manual flow control and bidi deadlock (added) | C | 08/03 "Manual flow control (grpc-java) and the bidi deadlock" |
| 20 | HTTP/2 abuse limits, Rapid Reset (added) | C | 07/03 "Abuse limits: HTTP/2 Rapid Reset and friends" |
| 21 | protovalidate (added) | C | 10/01 "Validation as an interceptor: protovalidate" |
| 22 | Circuit breaking vs outlier detection (added) | C | 12/03 "Circuit breaking and outlier detection" |
| 23 | Keepalive defaults (added) | C | 11/03 defaults paragraph, `keepalive` exercise |

### Top-20 questions
All 20 are Covered. Each is answered in 15/01 with a follow-up, and the explanation backing it is in the lessons
listed in `audit/topics/grpc.md`, which I read in full. Q16 (retries) now reflects the corrected jitter. Q17
(keepalive) now has defaults to quote.

### Hands-on
| # | Task | Grade | Practised by |
|---|---|---|---|
| 1 | Parse HTTP/2 frames | C | 01/02 `frames` |
| 2 | Varints and tags | C | 03/01 `tag`, `record` |
| 3 | ZigZag | C | 03/02 `zigzag` |
| 4 | Packed/expanded, nested | C | 03/03 `packed`, `cart` |
| 5 | Strip unknown fields | C | 03/04 `strip` |
| 6 | Lint a schema | C | 04/01 `lint` |
| 7 | Decode from a newer writer | C | 04/02 `decode`, `encode` |
| 8 | Classify type changes, breaking detector | C | 05/01 `classify`, 05/02 `breaking` |
| 9 | buf-style lint rules | C | 05/03 `lint` |
| 10 | Idempotent create, pagination, masks | C | 06/01 `create`, 06/02 `pages`, `mask` |
| 11 | Streaming deframer | C | 07/01 `deframer` |
| 12 | Trailers, grpc-timeout | C | 07/02 `trailers`, new `timeout` |
| 13 | HPACK dynamic table | C | 07/03 `hpack` |
| 14 | Four call types | C | 08/01 `kv`, 08/02 `batches`, `stats`, 08/03 `ledger` |
| 15 | grpc-status-details-bin | C | 09/02 `details` |
| 16 | Deadline budget, server deadline | C | 09/03 `budget`, `deadline` |
| 17 | Client interceptors, SPIFFE authz | C | 10/01 `client`, 10/02 `spiffe` |
| 18 | Throttling, normalization, hedge resolution | C | 11/01 `throttle`, `normalize`, 11/02 `hedge` |
| 19 | Connectivity states, Watch | C | 11/03 `states`, 11/04 `watch` |
| 20 | Skew, WRR, P2C | C | 12/01 `skew`, 12/02 `wrr`, 12/03 `p2c` |
| 21 | gRPC-Web, status mapping, PATCH | C | 13/01 `grpcweb`, 13/02 `http`, `patch` |
| 22 | RED, chunks, retrying client tests | C | 14/01 `red`, 14/02 `chunks`, 14/03 `retrytest` |
| 23 | Predict lab bytes | C | 14/04 `delta` (identical to upb output) |
| 24 | Little's law, diagnosis | C | 15/03 `little`, 15/04 `diagnose` |
| 25 | Stream vs connection windows (added) | C | 07/03 `windows` |
| 26 | buf category selection (added) | C | 05/03 `categories` |
| 27 | Edition 2023 presence migration (added) | C | 02/04 `migrate` |

New exercises added: `mapenc` (02/02), `timestamp` (02/03), `migrate` (02/04), `categories` (05/03), `timeout`
(07/02), `windows` (07/03), `keepalive` (11/03). That is 7, taking the track from 56 to 63 exercises.

## Fact corrections made

1. **11/01 retry backoff jitter.** The lesson said attempt n waits `random(0, min(initial*mult^(n-1), max))` and
   called it full jitter. The current gRFC A6 text and the grpc.io retry guide say
   `min(...) * random(0.8, 1.2)`. I fixed the rule, the run cell (its labels now read "base"), and the interview
   answer, and I note that older revisions used full jitter.
2. **11/01 validation rules and pushback were missing details.** I added the A6 constraints: backoffs > 0,
   multiplier > 0, maxTokens in (0, 1000], tokenRatio to three decimals, and an invalid policy invalidates the whole
   config. I also added that after a pushback-directed retry, the backoff resets to initialBackoff.
3. **07/03, 14/02: MAX_CONCURRENT_STREAMS.** The lesson said it is "commonly 100 by default in servers such as
   grpc-go and Envoy". In fact grpc-go defaults to `math.MaxUint32` (checked in `server.go`), Envoy to 2^31-1, and
   nginx to 128; RFC 9113 only recommends at least 100. I rewrote it as "100 is a typical configured cap" and
   annotated the 15/03 arithmetic the same way.
4. **08/01: uncaught servicer exceptions.** The lesson said "details are not leaked". Real grpcio 1.80 returns
   `UNKNOWN` with `'Exception calling application: <message>'`, so the exception message does reach the client. I
   verified this with a live in-process grpcio server and corrected the answer.
5. **05/02: reserved names in Editions.** The lesson said editions "also accept" bare identifiers. In fact editions
   **require** identifiers and reject the quoted form, while proto2/proto3 use strings.
6. **11/03: keepalive.** I added the grpc.io defaults table content: client KEEPALIVE_TIME is disabled, server 2 h,
   timeout 20 s, PERMIT_KEEPALIVE_TIME 5 min, connection idle/age infinite. I also renamed the simulation's parameter
   from `pings_allowed_without_data` (a different C-core arg) to `max_ping_strikes`; the output is unchanged.
7. **12/02: weighted_round_robin scheduler.** Reworded "earliest-deadline-first" to A58's EDF description plus the
   static-stride scheduler that current implementations use.
8. **05/03: buf categories.** Added that `FILE` is the default and `WIRE_JSON` is buf's recommended minimum. Added
   that `WIRE_JSON` flags renames and int32 to int64, while int32 to uint32 passes it.

Verified correct as written, with no change needed:
- Edition 2023 shipped in protobuf 27.0 and Edition 2024 in 32.0 (v32.0 release notes); the 2024 changes match protobuf.dev.
- Hedging is Java only (grpc.io: C++ "not yet available", Go "not yet supported"); maxAttempts is capped at 5; a non-fatal code sends the next hedge immediately.
- The retry throttling threshold is `<= maxTokens/2`.
- The pushback key is `grpc-retry-pushback-ms`.
- Connection backoff is 1 s / 1.6 / 0.2 / 120 s / 20 s.
- The status codes the library never generates, and the HTTP-to-gRPC and gRPC-to-HTTP mapping tables (including 429 mapping to UNAVAILABLE and CANCELLED to 499).
- gRPC-Web: the 0x80 trailer frame, the content types and the `envoy.filters.http.grpc_web` filter. Connect: the end-stream flag 0x02.
- `grpc_json_transcoder` `print_options` fields.
- buf v2 keys (`modules`, `deps`, `lint.use: STANDARD`, `buf dep update`).
- `grpc.NewClient` (1.63+).
- grpcio names: `access_token_call_credentials`, `metadata_call_credentials`, `local_channel_credentials`, `intercept_channel`, `grpc.Compression.{NoCompression,Deflate,Gzip}`, and `grpc.server(..., maximum_concurrent_rpcs=)`.
- @grpc/grpc-js: `loadPackageDefinition`, `bindAsync`, `ServerCredentials.createInsecure`, `propagate` flags.
- Kubernetes gRPC probes are GA in 1.27, and GRPCRoute is GA in Gateway API v1.1.

## Expected outputs checked by hand (more than 10)

| Exercise | Check |
|---|---|
| 03/01 `tag`, `record` | `fd ff ff ff 0f` = (2^29-1)<<3\|5; 150 is `96 01`, 300 is `ac 02`, and -1 takes 10 bytes |
| 03/02 `zigzag` | 10^12 becomes 2*10^12 (41 bits, so 6 bytes); -2^63 becomes 2^64-1 (10 bytes); -65 becomes 129 (2 bytes) |
| 03/03 `packed`, `cart` | mixed packed/expanded stream gives [150, 7, 0]; cart lengths 5/4 |
| 03/04 `strip` | double 2.5 is `0x4004000000000000` (LE), the field 9 tag is `0x49`, and the field 11 tag is `0x58` |
| 04/02 `decode`, `encode` | last oneof member wins; unknown 6 and 7; empty `user` survives as `22 00` |
| 04/03 `overhead` | `{"name":""}` is 11 bytes; a 200-byte string needs a 2-byte varint length |
| 07/01 `deframer` | frame boundaries 0-7, 8-12, 13-23, 24-29 |
| 07/02 `trailers` | U+2265 is `E2 89 A5`, and `%` becomes `%25` |
| 07/03 `hpack` | 5+34+32=71, 12+16+32=60, 1+1+32=34 |
| 09/03 `budget` | 900/850/550/150 |
| 11/01 `throttle` | 10 down to 5 is not above the threshold, so False at 5.0 (A6 `<=` rule) |
| 12/02 `wrr` | NGINX smooth WRR 5:1:1 = `aabacaa` repeating |
| 14/02 `chunks` | ceil(50/4) = 13, and 4 MiB + 15 is over the limit |
| 14/04 `delta` | ZigZag -3 is 5 and +2 is 4; also confirmed byte-for-byte with upb |
| 15/03 `little` | 5000*0.12 = 600, so 15 pods; 5000*2 = 10000, so 250 pods |
| New: `mapenc`, `timestamp`, `timeout`, `windows`, `keepalive`, `categories`, `migrate` | each worked out by hand before the solution was run; `timeout` follows grpc-go's ceiling division and the at-most-99,999,999 rule |

I found no solution/expect pair that encoded wrong behaviour.

Example cells I ran against their prose: all run cells in all 48 lessons. Spot-checks against real runtimes:
- 04/02 User bytes match upb exactly.
- 05/01: int32 -5 read as sint32 gives -2147483646, and read as fixed32 the field is dropped to unknown, both as upb does.
- 02/02: upb writes `10 00` for a zero map value.
- 02/03: the Timestamp and Duration sign rules match `FromDatetime` and `FromTimedelta`.
- 03/02: -0.0 is serialized.

Every cell's output matched its prose.

## Checklist additions

These are under "## Auditor additions" in `audit/topics/grpc.md`:
- Senior items 19-23: manual flow control and the bidi deadlock; HTTP/2 abuse limits and Rapid Reset; protovalidate; circuit breaking vs outlier detection; keepalive defaults.
- Hands-on items 25-27: stream vs connection windows; choosing a buf breaking category; edition 2023 presence migration.

Sources: grpc.io flow-control, keepalive, retry and hedging guides; gRFC A6; buf breaking-rules docs; protobuf.dev
Editions overview; protobuf v32.0 release notes; grpc-go `server.go`; techprep.app, secondtalent.com,
techinterview.org, besthub.dev and a 2026 senior ASP.NET Core gRPC question list.

## workbench/grpc-lab

- I reviewed `README.md`, `requirements.txt`, `proto/inventory/v1/inventory.proto`, `server.py` and `client.py`.
- **Fix:** `LoggingInterceptor` claimed to log the call duration, but it only timed handler *resolution*. It now wraps the unary-unary behaviour and logs the status and real duration. I tested it against a live grpcio 1.80 server: OK and NOT_FOUND both log correctly.
- The rest is consistent with 14/04. The proto's bytes match the lesson. A 0.2 s per-item sleep against a 0.3 s timeout yields one item and then DEADLINE_EXCEEDED. The health, reflection and graceful-shutdown names are correct.
- **Not run end to end:** grpcio-tools, grpcio-health-checking and grpcio-reflection are not installed, and pip install was out of scope. Both files compile (`py_compile`).
