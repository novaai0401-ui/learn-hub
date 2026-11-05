---
title: Mockito
description: Stubs, verification, captors, spies and strict stubs in Mockito 5.
minutes: 11
objectives:
  - Mock collaborators with the JUnit extension
  - Use verify and ArgumentCaptor
  - Explain strict stubs and inline mocking
---

## Explain it like I'm 10

Mockito is the main Java library for test doubles. It can stub methods to return set answers, verify calls were made, capture the arguments passed, and spy on real objects. Strict stubs warn you about setup that is never used.

It is like hiring an actor for a rehearsal. You tell them "when asked your name, say Bob". Afterwards you ask "did anyone ask your name, and what exactly did they say?".

Tiny example: when repo.find(1) is called, return user Ana. After the test, verify that email.send was called once. An argument captor grabs the actual message, so you can check it says "Welcome Ana". An unused stub fails under strict stubs.

Words to know:
- Mockito: a Java mocking library.
- Mock: a fake object you control.
- Stub: set what a mocked method returns.
- Verify: check a method was called.
- Argument captor: grabs arguments passed to a mock.
- Spy: a real object with some parts watched or replaced.
- Strict stubs: a mode that fails on unnecessary stubbing.

## Setup

`org.mockito:mockito-junit-jupiter`, test scope. Version 5.24 at the time of writing.

```java
@ExtendWith(MockitoExtension.class)
class OrderServiceTest {
    @Mock PaymentClient payments;
    @Mock OrderRepository orders;
    @InjectMocks OrderService service;
    @Captor ArgumentCaptor<Order> saved;

    @Test void chargesThenSaves() {
        when(payments.charge(eq("ada"), anyInt())).thenReturn(Receipt.ok("r1"));

        service.place("ada", 500);

        var inOrder = inOrder(payments, orders);
        inOrder.verify(payments).charge("ada", 500);
        inOrder.verify(orders).save(saved.capture());
        assertEquals("r1", saved.getValue().receiptId());
    }

    @Test void failedPaymentSavesNothing() {
        when(payments.charge(any(), anyInt())).thenThrow(new PaymentDeclined());
        assertThrows(PaymentDeclined.class, () -> service.place("ada", 500));
        verifyNoInteractions(orders);
    }
}
```

## Points that come up

* **Strict stubs:** `MockitoExtension` defaults to `Strictness.STRICT_STUBS`. It fails with `UnnecessaryStubbingException` for a stub that is never used, and throws `PotentialStubbingProblem` when stubbed code is called with different arguments. Use `lenient()` sparingly.
* **Matchers:** if one argument uses a matcher, all must: `eq("ada"), anyInt()`.
* **Spy:** wraps a real object. Stub with `doReturn(x).when(spy).m()`, because `when(spy.m())` calls the real method.
* **`void` methods:** `doThrow(...).when(mock).m()`.
* **Inline mock maker** has been the default since Mockito 5, so final classes and static mocking (`mockStatic`) work. On recent JDKs, add Mockito as a `-javaagent` to avoid dynamic-agent warnings.
* Do not mock value objects or types you do not own. Over-verification pins the implementation.

```java run
import java.util.*;

public class Doubles {
    interface Mailer { boolean send(String to); }

    static class SpyMailer implements Mailer {
        final List<String> calls = new ArrayList<>();
        public boolean send(String to) { calls.add(to); return true; }
    }
    static int notifyAll(Mailer m, List<String> users) {
        int ok = 0;
        for (String u : users) if (m.send(u)) ok++;
        return ok;
    }
    public static void main(String[] a) {
        SpyMailer spy = new SpyMailer();
        System.out.println(notifyAll(spy, List.of("ada", "lin")));
        System.out.println(spy.calls);
    }
}
```

## Exercise: a captor by hand

Using a hand-written fake, capture the amount passed to `charge`, and print double it. Replace the TODO.

```java exercise id=captor
public class Cap {
    interface Pay { void charge(int cents); }
    static void place(Pay p, int qty) { p.charge(qty * 250); }
    public static void main(String[] a) {
        int[] captured = {0};
        Pay fake = cents -> { /* TODO capture */ };
        place(fake, 4);
        System.out.println(captured[0] * 2);
    }
}
```

```text expect id=captor
2000
```

```java solution id=captor
public class Cap {
    interface Pay { void charge(int cents); }
    static void place(Pay p, int qty) { p.charge(qty * 250); }
    public static void main(String[] a) {
        int[] captured = {0};
        Pay fake = cents -> { captured[0] = cents; };
        place(fake, 4);
        System.out.println(captured[0] * 2);
    }
}
```

## Interview check

**Q: `@Mock` versus `@Spy`?**
> A mock is empty, and returns defaults. A spy wraps a real object and calls through unless stubbed.

**Q: Why `doReturn` for spies?**
> `when(spy.m())` runs the real method during stubbing, which can have side effects.

**Q: What does `UnnecessaryStubbingException` mean?**
> A stub never used. Remove it, as it misleads readers or hides a bug in the arguments.

**Q: "Invalid use of argument matchers" means?**
> Matchers were mixed with raw values. Wrap the raw values with `eq`.

**Q: `@MockBean` in Spring tests?**
> It was deprecated in Spring Boot 3.4 in favour of `@MockitoBean` from Spring Framework 6.2. It replaces a bean in the context, and each distinct mock set forces a new, slow context.
