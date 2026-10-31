---
title: Naming idioms across TypeScript, Python and Java
description: Where conventions differ, and how to carry domain language into code.
minutes: 9
objectives:
  - Apply each language's conventions
  - Avoid encodings the type system already provides
  - Use ubiquitous language in code
---

## Conventions differ, purpose does not

| Item | TypeScript | Python (PEP 8) | Java |
|---|---|---|---|
| Function or method | `camelCase` | `snake_case` | `camelCase` |
| Type or class | `PascalCase` | `PascalCase` | `PascalCase` |
| Constant | `UPPER_SNAKE` or `camelCase` | `UPPER_SNAKE` | `UPPER_SNAKE` (static final) |
| Private | `#field` or `private` | `_leading` by convention | `private` |
| Interface | no `I` prefix | `Protocol` or ABC | no prefix; `Impl` suffix is a smell |
| Predicate | `isReady` | `is_ready` | `isReady` |

Hungarian notation (`strName`) and the `I` prefix are encodings: they repeat what the type system already says, and they
go stale when the type changes.

```python run
from typing import Protocol

class PaymentGateway(Protocol):
    def charge(self, amount_cents: int) -> str: ...

class FakeGateway:
    def charge(self, amount_cents: int) -> str:
        return f"charged {amount_cents}"

MAX_RETRIES = 3

def settle_invoice(gateway: PaymentGateway, amount_cents: int) -> str:
    return gateway.charge(amount_cents)

print(settle_invoice(FakeGateway(), 1250), MAX_RETRIES)
```

```java run
public class Main {
    interface PaymentGateway { String charge(int amountCents); }

    static final int MAX_RETRIES = 3;

    static String settleInvoice(PaymentGateway gateway, int amountCents) {
        return gateway.charge(amountCents);
    }

    public static void main(String[] args) {
        PaymentGateway fake = cents -> "charged " + cents;
        System.out.println(settleInvoice(fake, 1250) + " " + MAX_RETRIES);
    }
}
```

## Ubiquitous language

If the business says "policy lapses", write `policy.lapse()`, not `policy.setStatus(3)`. When code and conversation
share words, requirements translate directly and misunderstandings surface early. More in the
[entities and value objects lesson](/learn/design-principles/10-api-design-and-ddd/02-entities-and-value-objects).

## Exercise: convert case

Teams migrating between languages often script renames. Convert `camelCase` to `snake_case`.

```typescript exercise id=snake
function toSnake(name: string): string {
  return name; // TODO
}
console.log(["settleInvoice", "isReady", "maxRetryCount", "id"].map(toSnake).join(","));
```

```text expect id=snake
settle_invoice,is_ready,max_retry_count,id
```

```typescript solution id=snake
function toSnake(name: string): string {
  return name.replace(/[A-Z]/g, (letter) => "_" + letter.toLowerCase());
}
console.log(["settleInvoice", "isReady", "maxRetryCount", "id"].map(toSnake).join(","));
```

## Interview check

**Q: Should a TypeScript interface be `IUser`?**
> No in modern style. Callers should not care whether it is an interface or class, and the prefix adds noise.

**Q: Why is `FooImpl` a smell?**
> It says there is one implementation and no meaningful name for it. Either name what makes it specific, like `PostgresOrderStore`, or question the interface.

**Q: What does a leading underscore mean in Python?**
> Internal by convention. Nothing enforces it. A double underscore triggers name mangling, which is rarely what you want.

**Q: What is ubiquitous language?**
> A shared vocabulary between domain experts and developers, used in conversation and code alike.

**Q: Team convention conflicts with your preference. What do you do?**
> Follow the team. Consistency across a codebase beats a marginally better local style.
