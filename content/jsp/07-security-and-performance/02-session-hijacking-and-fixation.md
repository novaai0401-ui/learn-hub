---
title: Session hijacking, fixation and timeouts
description: How JSESSIONID is stolen or planted, cookie flags, rotating the id on login, and idle timeouts — modelled with a virtual clock.
minutes: 12
objectives:
  - Distinguish session hijacking from session fixation
  - Configure HttpOnly, Secure, SameSite and tracking-mode COOKIE
  - Rotate the session id on login with changeSessionId()
---

## Explain it like I'm 10

Your session id is like the key to your logged-in account. If someone steals it, they can pretend to be you; that is hijacking. If someone gives you an id they already know before you log in, and the site keeps it after login, they get in too; that is fixation. Defences are cookie safety flags, a new id at login, and sessions that expire.

Think of a cloakroom ticket. Hijacking is someone copying your ticket number over your shoulder. Fixation is someone handing you a ticket they kept a copy of. Defences: hide the ticket (flags), swap it for a fresh one when you check in your coat (new id at login), and throw old tickets away after a while (timeout).

Tiny example: the idle limit is 30 minutes. You click at 10:00 and 10:20, so the timer resets each time and you are fine. You stop clicking at 10:20, and at 10:51 the session is gone, so you must log in again.

Words to know:
- **Session hijacking**: stealing someone's session id to act as them.
- **Session fixation**: forcing a known session id on a victim before they log in.
- **HttpOnly**: a cookie flag that stops page scripts reading the cookie.
- **Secure**: a cookie flag that sends the cookie only over HTTPS.
- **SameSite**: a cookie flag limiting when the cookie is sent from other sites.
- **Idle timeout**: ending a session after a period with no activity; "sliding" means each click resets the timer.
- **Container-managed security**: login rules declared in web.xml and enforced by the server.


## Threats

* **Hijacking** — the attacker obtains a valid `JSESSIONID` (XSS reading `document.cookie`, sniffing
  plain HTTP, the id leaking in a URL via `;jsessionid=` rewriting, logs or `Referer`).
* **Fixation** — the attacker *gives* the victim a known id (a link with `;jsessionid=ABC`), waits for
  them to log in, then uses `ABC` — now authenticated.

## Defences

```xml
<!-- web.xml (or server.servlet.session.* in Spring Boot) -->
<session-config>
  <session-timeout>30</session-timeout>
  <cookie-config><http-only>true</http-only><secure>true</secure></cookie-config>
  <tracking-mode>COOKIE</tracking-mode>   <!-- no ;jsessionid in URLs -->
</session-config>
```

```properties
server.servlet.session.timeout=30m
server.servlet.session.cookie.http-only=true
server.servlet.session.cookie.secure=true
server.servlet.session.cookie.same-site=lax
server.servlet.session.tracking-modes=cookie
```

On successful login call `request.changeSessionId()` (Servlet 3.1) — same attributes, new id — so a
fixated id becomes worthless. Spring Security does this by default (`sessionFixation().changeSessionId()`).
On logout, `session.invalidate()`. Also: `<%@ page session="false" %>` on pages that don't need a
session stops JSPs from creating one for every anonymous visitor (the implicit `session` object
otherwise calls `getSession(true)`).

## A session store with a virtual clock

```java run
import java.util.*;

class SessionStore {
    long now = 0; final long maxIdle; int seq = 0;
    record S(String id, Map<String, Object> attrs, long[] lastAccess) {}
    Map<String, S> sessions = new LinkedHashMap<>();
    SessionStore(long maxIdle) { this.maxIdle = maxIdle; }

    S get(String id) {
        S s = sessions.get(id);
        if (s == null) return null;
        if (now - s.lastAccess()[0] > maxIdle) { sessions.remove(id); return null; }  // expired
        s.lastAccess()[0] = now;
        return s;
    }
    S create() { S s = new S("S" + (++seq), new HashMap<>(), new long[]{now}); sessions.put(s.id(), s); return s; }
    String changeId(String old) {
        S s = sessions.remove(old);
        S n = new S("S" + (++seq), s.attrs(), new long[]{now});
        sessions.put(n.id(), n); return n.id();
    }
}

public class Main {
    public static void main(String[] args) {
        SessionStore store = new SessionStore(30);
        String fixated = store.create().id();           // attacker plants this id
        store.get(fixated).attrs().put("user", "ann"); // victim logs in...
        String fresh = store.changeId(fixated);         // ...and the id is rotated
        System.out.println("attacker with " + fixated + " -> " + (store.get(fixated) == null ? "no session" : "HIJACKED"));
        System.out.println("victim with " + fresh + " -> user=" + store.get(fresh).attrs().get("user"));
        store.now += 31;
        System.out.println("after 31 idle -> " + (store.get(fresh) == null ? "expired" : "alive"));
    }
}
```

## Exercise: sliding idle timeout

Using a max idle of 10, a session created at t=0 is accessed at t=5, t=14, t=30. Print for each access
`t=<t> alive` or `t=<t> expired` (once expired it stays gone). Idle time is measured from the last
successful access, expiry when idle `> 10`.

```java exercise id=jsp-sec-idle-timeout
public class Main {
    public static void main(String[] args) {
        long maxIdle = 10, last = 0;
        boolean exists = true;
        long[] accesses = {5, 14, 30};
        // TODO
    }
}
```

```text expect id=jsp-sec-idle-timeout
t=5 alive
t=14 alive
t=30 expired
```

```java solution id=jsp-sec-idle-timeout
public class Main {
    public static void main(String[] args) {
        long maxIdle = 10, last = 0;
        boolean exists = true;
        long[] accesses = {5, 14, 30};
        for (long t : accesses) {
            if (exists && t - last > maxIdle) exists = false;
            if (exists) last = t;
            System.out.println("t=" + t + (exists ? " alive" : " expired"));
        }
    }
}
```

## Declarative (container-managed) security

Before Spring Security, and still in Jakarta EE, access control is declared in `web.xml` and
enforced by the container:

```xml
<security-constraint>
    <web-resource-collection>
        <web-resource-name>admin</web-resource-name>
        <url-pattern>/admin/*</url-pattern>
        <http-method>GET</http-method>
        <http-method>POST</http-method>
    </web-resource-collection>
    <auth-constraint><role-name>admin</role-name></auth-constraint>
    <user-data-constraint><transport-guarantee>CONFIDENTIAL</transport-guarantee></user-data-constraint>
</security-constraint>

<login-config>
    <auth-method>FORM</auth-method>                <!-- BASIC, DIGEST, CLIENT-CERT, FORM -->
    <form-login-config>
        <form-login-page>/login.jsp</form-login-page>   <!-- posts to j_security_check with j_username/j_password -->
        <form-error-page>/login-error.jsp</form-error-page>
    </form-login-config>
</login-config>

<security-role><role-name>admin</role-name></security-role>
```

Users and roles come from the container's realm (Tomcat `JDBCRealm`/`DataSourceRealm`, LDAP
`JNDIRealm`, or a JAAS `LoginModule` via `JAASRealm`); `tomcat-users.xml` for dev. In code:
`req.getUserPrincipal()`, `req.isUserInRole("admin")`, `req.login()/logout()`, or
`@ServletSecurity(@HttpConstraint(rolesAllowed = "admin"))` on the servlet. `CONFIDENTIAL` redirects
HTTP to HTTPS. Listing `<http-method>` elements only constrains **those** methods (others are
open), a classic bypass; prefer omitting them or use `<http-method-omission>`. Jakarta Security
(`@FormAuthenticationMechanismDefinition`) is the modern annotation form.

## Interview check

- **Hijacking vs fixation?**
  > Hijacking steals an existing id; fixation plants a known id before login. Rotating the id on login defeats fixation; HttpOnly/Secure/no URL rewriting reduce hijacking.
- **What does `changeSessionId()` do?**
  > Keeps the session and attributes but issues a new id (and cookie). Older code used invalidate + new session + copy attributes.
- **Why `tracking-mode COOKIE`?**
  > Prevents `;jsessionid=` in URLs, which leaks via logs, bookmarks, shared links and `Referer`.
- **Why `session="false"` on a JSP?**
  > Otherwise every JSP hit creates an `HttpSession`, wasting memory and making a fixation vector for anonymous users.
