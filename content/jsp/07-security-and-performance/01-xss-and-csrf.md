---
title: XSS and CSRF in JSP apps
description: Context-aware output encoding, where c:out is not enough, and the synchronizer-token pattern for CSRF.
minutes: 13
objectives:
  - Identify reflected and stored XSS in JSP pages
  - Apply the right encoding for HTML, attribute, JavaScript and URL contexts
  - Implement and validate a CSRF synchronizer token
---

## Explain it like I'm 10

Two common attacks hit web pages. In XSS, a bad person sneaks code into text that your page prints, and that code then runs in other visitors' browsers. In CSRF, a bad website tricks your browser into sending a request to a site where you are already logged in. The fixes are to encode output safely and to require a secret token on forms.

Think of a class notice board. XSS is someone pinning a note that says "everyone give me your lunch money" written to look like it came from the teacher. CSRF is someone forging a permission slip in your name. The fixes: write notes so they can only be read, never obeyed, and require a secret stamp only the real office has.

Tiny example: a comment says <script>alert(1)</script>. Encoded, it shows as harmless text. A transfer form must carry token 8f3a; a fake form from another site does not know it, so the server refuses. Inside JavaScript, quotes and other characters need their own kind of encoding.

Words to know:
- **XSS**: cross-site scripting, injecting script into a page other users view.
- **Output encoding**: changing special characters so they display as text, with the right method for HTML, attributes, JavaScript or URLs.
- **c:out**: a JSTL tag that HTML-escapes what it prints.
- **CSRF**: cross-site request forgery, making a logged-in browser send an unwanted request.
- **Synchronizer token**: a random secret stored in the session and put in each form, checked on submit.


## XSS: EL does not escape

```jsp
<p>Hello ${param.name}</p>                          <%-- VULNERABLE: ?name=<script>... --%>
<p>Hello <c:out value="${param.name}"/></p>         <%-- safe in HTML body --%>
<input value="${fn:escapeXml(param.q)}">            <%-- safe in a quoted attribute --%>
<script>var q = '${fn:escapeXml(param.q)}';</script> <%-- STILL UNSAFE: JS context --%>
<a href="${param.next}">back</a>                    <%-- javascript: URLs slip through --%>
```

Encoding is **context specific**. HTML escaping turns `<` into `&lt;`, which does nothing against a
`\` or `'` breaking out of a JavaScript string, or a `javascript:` scheme in an `href`. Use the OWASP
Java Encoder (`Encode.forJavaScript`, `Encode.forUriComponent`), pass data to JS via `data-*`
attributes or JSON, validate URLs against an allow-list, and add a **Content-Security-Policy** header
as defence in depth. Stored XSS (a book title saved with `<script>`) is why `books.jsp` wraps titles
and authors in `c:out`.

## CSRF: the synchronizer token

A logged-in user's browser sends the session cookie with any request — including a form auto-posted
from `evil.example`. Defences: a secret per-session token required on every state-changing request,
plus `SameSite=Lax` cookies. Spring Security does this by default; `form:form` and
`${_csrf.parameterName}`/`${_csrf.token}` put the token into JSP forms:

```jsp
<form method="post" action="/books/1/delete">
  <input type="hidden" name="${_csrf.parameterName}" value="${_csrf.token}"/>
  <button>Delete</button>
</form>
```

## Modelling both

```java run
import java.util.*;

public class Main {
    static String html(String s) {
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
                .replace("\"", "&#034;").replace("'", "&#039;");
    }

    static Map<String, String> sessionTokens = new HashMap<>();

    static String handlePost(String sessionId, Map<String, String> params) {
        String expected = sessionTokens.get(sessionId);
        String given = params.get("_csrf");
        if (expected == null || !java.security.MessageDigest.isEqual(expected.getBytes(), String.valueOf(given).getBytes()))
            return "403 Forbidden (CSRF)";
        return "200 deleted";
    }

    public static void main(String[] args) {
        String name = "<script>alert(1)</script>";
        System.out.println("raw EL : <p>Hello " + name + "</p>");
        System.out.println("c:out  : <p>Hello " + html(name) + "</p>");

        sessionTokens.put("S1", "tok-123");   // generated at login (SecureRandom in reality)
        System.out.println("own form  -> " + handlePost("S1", Map.of("_csrf", "tok-123")));
        System.out.println("evil form -> " + handlePost("S1", Map.of()));
    }
}
```

## Exercise: JavaScript-string encoding

Implement `forJsString` (simplified OWASP `Encode.forJavaScript`): replace `\` with `\\`, `'` with
`\x27`, `"` with `\x22`, `<` with `\x3c`, `>` with `\x3e`. Print the safe `var q = '...';` line.

```java exercise id=jsp-sec-js-encode
public class Main {
    static String forJsString(String s) {
        // TODO: encode each character
        return s;
    }
    public static void main(String[] args) {
        String q = "';</script><script>alert(1)//\\";
        System.out.println("var q = '" + forJsString(q) + "';");
    }
}
```

```text expect id=jsp-sec-js-encode
var q = '\x27;\x3c/script\x3e\x3cscript\x3ealert(1)//\\';
```

```java solution id=jsp-sec-js-encode
public class Main {
    static String forJsString(String s) {
        StringBuilder b = new StringBuilder();
        for (char c : s.toCharArray()) {
            switch (c) {
                case '\\' -> b.append("\\\\");
                case '\'' -> b.append("\\x27");
                case '"' -> b.append("\\x22");
                case '<' -> b.append("\\x3c");
                case '>' -> b.append("\\x3e");
                default -> b.append(c);
            }
        }
        return b.toString();
    }
    public static void main(String[] args) {
        String q = "';</script><script>alert(1)//\\";
        System.out.println("var q = '" + forJsString(q) + "';");
    }
}
```

## Interview check

- **Does EL `${}` escape HTML?**
  > No. Only `c:out` (default `escapeXml=true`), `fn:escapeXml`, and Spring's `form:` tags escape. Raw `${param.x}` is reflected XSS.
- **Why is `c:out` not enough inside `<script>`?**
  > It encodes for HTML; JS string context needs `\x27`/`\x3c`-style escaping. Better to avoid inline data and use `data-*` + JSON.
- **How does a CSRF token stop the attack?**
  > The attacker's page cannot read the victim's token (same-origin policy), so its forged POST lacks it and is rejected.
- **Is `SameSite` enough on its own?**
  > It's strong defence in depth, but older browsers, same-site subdomains and GET side effects still need tokens.
