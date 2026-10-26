---
title: JSTL fmt and functions
description: "Formatting numbers, currencies and dates per locale with fmt, resource bundles for i18n, and the fn: string functions."
minutes: 11
objectives:
  - Format numbers and dates with fmt:formatNumber and fmt:formatDate
  - Localize text with fmt:setBundle and fmt:message
  - Use fn:length, fn:escapeXml, fn:contains and friends
---

## fmt: locale-aware formatting

```jsp
<fmt:setLocale value="de_DE"/>
<fmt:formatNumber value="${book.price}" type="currency"/>          <%-- 12,50 € --%>
<fmt:formatNumber value="${0.256}" type="percent"/>                <%-- 26 % --%>
<fmt:formatNumber value="${1234.5}" pattern="#,##0.00"/>
<fmt:formatDate value="${order.created}" pattern="yyyy-MM-dd"/>   <%-- java.util.Date only! --%>

<fmt:setBundle basename="messages"/>
<fmt:message key="greeting"><fmt:param value="${user.name}"/></fmt:message>
```

`fmt` wraps `java.text.NumberFormat`, `DecimalFormat`, `SimpleDateFormat` and `MessageFormat`.
The locale comes from `fmt:setLocale`, else the `jakarta.servlet.jsp.jstl.fmt.locale` config, else
the request's `Accept-Language`. Pitfall: `fmt:formatDate` only takes `java.util.Date`;
`LocalDate` must be formatted in the controller or via `${date.format(formatter)}` (EL method call).

In the workbench `books.jsp`, prices use `fmt:formatNumber type="currency" currencySymbol="$"`.

## fn: functions

| Function | Notes |
|---|---|
| `fn:length(x)` | size of collection/array/string — EL had no `.size()` before EL 2.2 |
| `fn:escapeXml(s)` | same escaping as `c:out`, usable inside attributes |
| `fn:contains`, `fn:startsWith`, `fn:endsWith`, `fn:indexOf` | string tests |
| `fn:toUpperCase`, `fn:substring`, `fn:replace`, `fn:trim`, `fn:split`, `fn:join` | string transforms |

## What fmt does under the hood

```java run
import java.text.*;
import java.util.*;

public class Main {
    public static void main(String[] args) {
        double price = 1234.5;
        for (Locale l : List.of(Locale.US, Locale.GERMANY)) {
            NumberFormat cur = NumberFormat.getCurrencyInstance(l);
            System.out.println(l + " -> " + cur.format(price).replace(' ', ' '));
        }
        DecimalFormat pattern = new DecimalFormat("#,##0.00", DecimalFormatSymbols.getInstance(Locale.US));
        System.out.println("pattern -> " + pattern.format(price));
        // fmt:message with fmt:param
        Map<String, String> bundle = Map.of("greeting", "Hello, {0}! You have {1} books.");
        System.out.println(MessageFormat.format(bundle.get("greeting"), "Ann", 3));
    }
}
```

## Exercise: fn functions

Model three `fn:` calls for `s = "  Spring <MVC>  "`: print `fn:length(fn:trim(s))`,
`fn:toUpperCase(fn:trim(s))` escaped like `fn:escapeXml`, and `fn:contains(s, "MVC")`, one per line.

```java exercise id=jsp-fn-functions
public class Main {
    static String escapeXml(String s) {
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }
    public static void main(String[] args) {
        String s = "  Spring <MVC>  ";
        // TODO: print the three results
    }
}
```

```text expect id=jsp-fn-functions
12
SPRING &lt;MVC&gt;
true
```

```java solution id=jsp-fn-functions
public class Main {
    static String escapeXml(String s) {
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }
    public static void main(String[] args) {
        String s = "  Spring <MVC>  ";
        System.out.println(s.trim().length());
        System.out.println(escapeXml(s.trim().toUpperCase()));
        System.out.println(s.contains("MVC"));
    }
}
```

## Exercise: resource bundle fallback

`fmt:message` looks up `messages_de_DE`, then `messages_de`, then `messages`; a missing key renders
`???key???`. Implement the lookup for keys `title`, `greeting`, `missing` with locale `de_DE`.

```java exercise id=jsp-fmt-bundle
import java.util.*;

public class Main {
    static Map<String, Map<String, String>> bundles = Map.of(
        "messages", Map.of("title", "Books", "greeting", "Hello"),
        "messages_de", Map.of("greeting", "Hallo"),
        "messages_de_DE", Map.of());

    static String message(String key, String lang, String country) {
        // TODO: try messages_lang_country, messages_lang, messages; else "???" + key + "???"
        return "";
    }
    public static void main(String[] args) {
        for (String k : List.of("title", "greeting", "missing")) System.out.println(k + "=" + message(k, "de", "DE"));
    }
}
```

```text expect id=jsp-fmt-bundle
title=Books
greeting=Hallo
missing=???missing???
```

```java solution id=jsp-fmt-bundle
import java.util.*;

public class Main {
    static Map<String, Map<String, String>> bundles = Map.of(
        "messages", Map.of("title", "Books", "greeting", "Hello"),
        "messages_de", Map.of("greeting", "Hallo"),
        "messages_de_DE", Map.of());

    static String message(String key, String lang, String country) {
        for (String name : List.of("messages_" + lang + "_" + country, "messages_" + lang, "messages")) {
            String v = bundles.getOrDefault(name, Map.of()).get(key);
            if (v != null) return v;
        }
        return "???" + key + "???";
    }
    public static void main(String[] args) {
        for (String k : List.of("title", "greeting", "missing")) System.out.println(k + "=" + message(k, "de", "DE"));
    }
}
```

## Interview check

- **How does `fmt` choose a locale?**
  > `fmt:setLocale` / the `jakarta.servlet.jsp.jstl.fmt.locale` config, otherwise the browser's `Accept-Language` from the request. In Spring, `LocaleResolver` sets it via `JstlUtils`.
- **Why can't `fmt:formatDate` format a `LocalDate`?**
  > It is defined on `java.util.Date`. Convert in the controller, expose a formatted string, or call `${d.format(fmt)}` with an EL method call.
- **What does a missing key render?**
  > `???key???` — visible, which makes missing translations easy to spot.
- **`fn:escapeXml` vs `c:out`?**
  > Same escaping; `fn:escapeXml` is an expression so it can go inside attribute values and other EL.
