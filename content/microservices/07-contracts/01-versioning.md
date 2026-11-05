---
title: Contracts and versioning
description: Backward and forward compatibility, the tolerant reader, deprecation, and schema rules.
minutes: 13
objectives:
  - Classify breaking changes
  - Write a compatibility checker
  - Plan deprecation
---

## Explain it like I'm 10

Services change, but other services rely on them. Compatibility rules decide which changes are safe. Backward compatibility means new code still understands old messages; forward compatibility means old code can cope with new messages.

Think of a family recipe book passed between kitchens. Adding an optional "serving suggestion" line is harmless: kitchens that do not care ignore it. Renaming "sugar" to "sweetener" breaks kitchens that look for "sugar". A good cook reads what they know and ignores the rest.

Tiny example: adding an optional field "nickname" to a response is safe. Removing "email" breaks clients that need it. Making a new request field required breaks old clients that do not send it. Deprecation means announcing removal with a date, then removing only after callers have moved.

Words to know:
- **Backward compatible**: new versions accept what old versions produced or sent.
- **Forward compatible**: old versions cope with what new versions produce.
- **Tolerant reader**: a consumer that ignores unknown fields.
- **Breaking change**: a change that makes existing callers fail.
- **Deprecation**: marking something as going away.
- **Schema rules**: agreed rules about which changes are allowed.

## Compatibility

* **Backward:** new provider works with old consumers.
* **Forward:** old consumer tolerates new data.

Safe: add an optional field, add an endpoint. Breaking: remove or rename a field, change a type, make optional required, narrow accepted values. Postel-style **tolerant reader**: ignore unknown fields.

Versioning: URL (`/v2`, visible, simple), header or media type (cleaner URLs). Prefer not needing a new version. Deprecate with the `Deprecation` (RFC 9745) and `Sunset` (RFC 8594) response headers, usage metrics, and a date.

Spring Framework 7 resolves a version from a header, query parameter, media type parameter or path segment. The highest mapped version not above the request's wins, so with mappings for `1.2` and `1.3+`, a request for `1.4` (if supported) reaches `1.3+`. An unsupported version is a 400. Its `StandardApiVersionDeprecationHandler` emits `Deprecation`, `Sunset` and `Link` headers.

Protobuf: never reuse field numbers, `reserved` removed ones. Avro with a schema registry has compatibility modes (BACKWARD, FORWARD, FULL).

```python run
def breaking(old, new):
    out = []
    for f, t in old.items():
        if f not in new:
            out.append("removed " + f)
        elif new[f] != t:
            out.append("type " + f)
    return out
print(breaking({"id": "int", "name": "str"}, {"id": "str", "email": "str"}))
```

```python exercise id=compat
# Extend: a new field is breaking for REQUESTS only if required. new maps field -> (type, required).
new = {"id": ("int", True), "note": ("str", False), "tax": ("int", True)}
old = {"id"}
print("TODO")
```
```text expect id=compat
['tax']
```
```python solution id=compat
new = {"id": ("int", True), "note": ("str", False), "tax": ("int", True)}
old = {"id"}
print([f for f, (_, req) in new.items() if f not in old and req])
```

**TypeScript (zod, tolerant)**
```ts
const Order = z.object({ id: z.string() });      // unknown keys are stripped: already a tolerant reader
const Proxy = z.looseObject({ id: z.string() }); // Zod 4: unknown keys kept, for a pass-through service
// z.strictObject throws on unknown keys: right for your own input, wrong for reading someone else's data.
```
**Java (Spring Boot, Jackson)**
```java
@JsonIgnoreProperties(ignoreUnknown = true) record Order(String id) {}
// Spring Framework 7 first-class versioning (older versions: a /v2 path prefix).
@Configuration class WebConfiguration implements WebMvcConfigurer {
  @Override public void configureApiVersioning(ApiVersionConfigurer c) { c.useRequestHeader("API-Version"); }
}
@GetMapping(path = "/orders/{id}", version = "1.2")  // exactly 1.2
@GetMapping(path = "/orders/{id}", version = "1.3+") // baseline: 1.3 and supported versions above it
```
**Python (FastAPI, Pydantic)**
```python
class Order(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
v2 = APIRouter(prefix="/v2")
```
**Go**
```go
type Order struct { ID string `json:"id"` } // encoding/json ignores unknown fields by default
```
```proto
message Order { reserved 3; reserved "legacy"; string id = 1; }
```

## Interview check

**Q: How do you rename a field safely?**
> Expand: add the new, write both. Migrate consumers. Contract: remove the old once usage is zero.

**Q: How long do you support old versions?**
> Until telemetry says consumers are gone, with a published policy. Limit to two live versions.

**Q: Why is making a field required breaking?**
> Old clients do not send it.

**Q: Why not reuse a protobuf tag?**
> Old payloads decode as the wrong field silently.

**Q: Who owns an event schema?**
> The producer, with a registry enforcing compatibility in CI.
