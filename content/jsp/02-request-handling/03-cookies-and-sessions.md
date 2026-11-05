---
title: Cookies, sessions and URL rewriting
description: How HttpSession is tracked with JSESSIONID, what getSession(false) means, timeouts and invalidation, URL rewriting as a fallback and the session-fixation attack.
minutes: 14
objectives:
  - Explain how a stateless protocol gets a session (cookie or URL rewriting)
  - Use getSession(), getSession(false), invalidate() and timeouts correctly
  - Describe session fixation and the fix (rotate the id on login)
---

## Explain it like I'm 10

Websites forget you between clicks: every request arrives like a stranger. To remember who you are (your cart, your login), the server gives your browser a small ticket, and the browser shows it on every later visit. That ticket is a cookie, and the memory kept on the server for it is a session.

Think of a cloakroom. You hand over your coat and get ticket number 42. The coat stays in the back room; you only carry the ticket. Each time you come back you show 42, and they know which coat is yours. If you lose the ticket, or keep it too long after closing, the coat is gone.

Tiny example: on your first visit the server makes session 42 and says "remember JSESSIONID=42". You add 2 apples to your cart; the server stores that under 42. Next click, your browser sends 42 and the cart still has 2 apples.

Words to know:
- **Cookie**: a small name and value the browser stores and sends back to the same site.
- **Session**: data the server keeps for one visitor, found using an id.
- **JSESSIONID**: the usual name of the cookie that holds the session id in Java apps.
- **URL rewriting**: putting the session id into links when cookies are switched off.
- **Timeout / invalidate**: a session ending by being idle too long, or being ended on purpose.
- **Session fixation**: an attack where someone plants a known id on you before you log in.


## Cookies

HTTP is stateless; a **cookie** is a name/value pair the server asks the browser to store
(`Set-Cookie`) and the browser sends back on every matching request (`Cookie` header).

```java
Cookie c = new Cookie("theme", "dark");
c.setMaxAge(60 * 60 * 24 * 30);   // seconds; -1 = session cookie (until browser closes); 0 = delete
c.setPath("/");                  // which URLs get it
c.setHttpOnly(true);             // not readable by JavaScript  -> XSS mitigation
c.setSecure(true);               // only over HTTPS
resp.addCookie(c);

for (Cookie k : Optional.ofNullable(req.getCookies()).orElse(new Cookie[0]))
    if (k.getName().equals("theme")) theme = k.getValue();
```

`req.getCookies()` returns **`null`** (not an empty array) when there are none — a classic NPE.
`SameSite` is set via container config or a raw `Set-Cookie` header in older Servlet versions.

## Sessions

`HttpSession` is a server-side `Map<String,Object>` keyed by an id. The container stores the id in
the **`JSESSIONID`** cookie. The data never leaves the server; only the id travels.

| Call | Behaviour |
|---|---|
| `req.getSession()` | returns the existing session or **creates** one (sets the cookie) |
| `req.getSession(false)` | returns existing or `null` — never creates. Use this in filters and read paths |
| `session.setAttribute/getAttribute/removeAttribute` | the **session scope** |
| `session.invalidate()` | destroys it; further access throws `IllegalStateException` |
| `session.setMaxInactiveInterval(secs)` / `<session-config><session-timeout>30</session-timeout>` | idle timeout (minutes in web.xml, seconds in code) |
| `session.isNew()` | true until the client has sent the id back once |

Creating sessions needlessly (e.g. a JSP without `<%@ page session="false" %>`) costs memory and
blocks horizontal scaling unless you use sticky sessions or a shared store (Spring Session + Redis).

## URL rewriting

If cookies are disabled, the container can append the id to URLs: `/books;jsessionid=ABC123`.
It only happens for URLs passed through `response.encodeURL(url)` (links) and
`encodeRedirectURL(url)` (redirects); JSTL's `<c:url>` calls `encodeURL` for you. The container
emits the rewritten form until it sees the cookie come back, then stops. Most teams disable it
(`<tracking-mode>COOKIE</tracking-mode>`) because ids leak into logs, bookmarks and `Referer` headers.

## A session store with a virtual clock

```java run
import java.util.*;

class Clock { long now; void advance(long secs) { now += secs; } }

class Session {
    final String id; final Map<String, Object> attrs = new HashMap<>();
    long lastAccess; int maxInactive = 1800; boolean valid = true;
    Session(String id, long now) { this.id = id; this.lastAccess = now; }
}

class SessionManager {
    private final Map<String, Session> sessions = new HashMap<>();
    private final Clock clock; private int seq = 0;
    SessionManager(Clock clock) { this.clock = clock; }

    // getSession(create): the cookie value is what the browser sent back, may be null
    Session getSession(String cookieId, boolean create) {
        Session s = cookieId == null ? null : sessions.get(cookieId);
        if (s != null && clock.now - s.lastAccess > s.maxInactive) {       // expired
            sessions.remove(s.id); s.valid = false; s = null;
        }
        if (s == null && create) { s = new Session("S" + (++seq), clock.now); sessions.put(s.id, s); }
        if (s != null) s.lastAccess = clock.now;
        return s;
    }
    void invalidate(Session s) { sessions.remove(s.id); s.valid = false; s.attrs.clear(); }
    int live() { return sessions.size(); }
}

public class SessionDemo {
    public static void main(String[] args) {
        Clock clock = new Clock();
        SessionManager mgr = new SessionManager(clock);

        Session s = mgr.getSession(null, true);          // first request: Set-Cookie: JSESSIONID=S1
        s.attrs.put("user", "ann");
        s.maxInactive = 60;
        System.out.println("new session " + s.id + ", live=" + mgr.live());

        clock.advance(30);
        System.out.println("after 30s: user=" + mgr.getSession("S1", false).attrs.get("user"));

        clock.advance(61);                               // idle > 60s since last access
        System.out.println("after 91s idle: " + mgr.getSession("S1", false));

        Session s2 = mgr.getSession("S1", true);         // stale cookie -> brand new session
        System.out.println("recreated as " + s2.id + ", user=" + s2.attrs.get("user"));

        mgr.invalidate(s2);
        System.out.println("after invalidate: valid=" + s2.valid + ", live=" + mgr.live());
    }
}
```

## Session fixation

1. Attacker visits the site, gets `JSESSIONID=EVIL`.
2. Attacker tricks the victim into using that id (link with `;jsessionid=EVIL`, or a planted cookie).
3. Victim logs in; the server stores `user=victim` in session `EVIL`.
4. Attacker already holds `EVIL` → logged in as the victim.

**Fix:** issue a *new* session id at authentication. Servlet 3.1 added
`request.changeSessionId()`; before that you copied attributes to a fresh session after
`invalidate()`. Spring Security does this by default: on Servlet 3.1+ the default is `sessionFixation().changeSessionId()`
(`migrateSession()` was the default only on Servlet 3.0 and older containers).
Also: disable URL rewriting, set `HttpOnly` + `Secure`, and regenerate on privilege changes.

## Exercise: rotate the id on login

Add `login(oldId, user)` that creates a **new** session, copies the old attributes, stores the user,
and invalidates the old one. The attacker holding the old id must get `null`.

```java exercise id=session-fixation
import java.util.*;

class Session {
    final String id; final Map<String, Object> attrs = new HashMap<>();
    Session(String id) { this.id = id; }
}

class SessionManager {
    private final Map<String, Session> sessions = new HashMap<>();
    private int seq = 0;
    Session getSession(String id, boolean create) {
        Session s = id == null ? null : sessions.get(id);
        if (s == null && create) { s = new Session("S" + (++seq)); sessions.put(s.id, s); }
        return s;
    }
    void invalidate(Session s) { sessions.remove(s.id); s.attrs.clear(); }

    Session login(String oldId, String user) {
        // TODO: get the old session (may be null), create a fresh one,
        //       copy attributes over, put "user" -> user, invalidate the old one, return the new one
        return null;
    }
}

public class Main {
    public static void main(String[] args) {
        SessionManager mgr = new SessionManager();
        Session planted = mgr.getSession(null, true);        // attacker obtains S1
        planted.attrs.put("cart", "[Dune]");
        System.out.println("attacker holds " + planted.id);

        Session victim = mgr.login("S1", "victim");          // victim logs in using S1
        System.out.println("victim now on " + victim.id + " user=" + victim.attrs.get("user") + " cart=" + victim.attrs.get("cart"));

        Session attacker = mgr.getSession("S1", false);
        System.out.println("attacker lookup of S1: " + attacker);
    }
}
```

```text expect id=session-fixation
attacker holds S1
victim now on S2 user=victim cart=[Dune]
attacker lookup of S1: null
```

```java solution id=session-fixation
import java.util.*;

class Session {
    final String id; final Map<String, Object> attrs = new HashMap<>();
    Session(String id) { this.id = id; }
}

class SessionManager {
    private final Map<String, Session> sessions = new HashMap<>();
    private int seq = 0;
    Session getSession(String id, boolean create) {
        Session s = id == null ? null : sessions.get(id);
        if (s == null && create) { s = new Session("S" + (++seq)); sessions.put(s.id, s); }
        return s;
    }
    void invalidate(Session s) { sessions.remove(s.id); s.attrs.clear(); }

    Session login(String oldId, String user) {
        Session old = getSession(oldId, false);
        Session fresh = getSession(null, true);
        if (old != null) { fresh.attrs.putAll(old.attrs); invalidate(old); }
        fresh.attrs.put("user", user);
        return fresh;
    }
}

public class Main {
    public static void main(String[] args) {
        SessionManager mgr = new SessionManager();
        Session planted = mgr.getSession(null, true);
        planted.attrs.put("cart", "[Dune]");
        System.out.println("attacker holds " + planted.id);

        Session victim = mgr.login("S1", "victim");
        System.out.println("victim now on " + victim.id + " user=" + victim.attrs.get("user") + " cart=" + victim.attrs.get("cart"));

        Session attacker = mgr.getSession("S1", false);
        System.out.println("attacker lookup of S1: " + attacker);
    }
}
```

## Hidden form fields

The fourth classic session-tracking mechanism: the server writes state into
`<input type="hidden" name="step" value="2">` and reads it back on the next POST. It works without
cookies but only across form submissions, is visible and editable by the user (never trust it,
sign it if needed), and is used today mostly for CSRF tokens and wizard steps.

## Sessions in a cluster

With more than one node behind a load balancer, a session created on node A must be found when the
next request lands on node B. Three strategies:

| Strategy | How | Trade-off |
|---|---|---|
| Sticky sessions | LB routes by `JSESSIONID` suffix (`.node1`) or cookie | simple; node failure loses its sessions; uneven load |
| Replication | Tomcat `DeltaManager`/`BackupManager` copy sessions between nodes | transparent failover; network and memory cost grow with nodes |
| Externalized | Spring Session with Redis/JDBC replaces `HttpSession` via a filter | stateless app nodes, survives restarts and deploys; a network hop per request |

All except sticky require attributes to be **`Serializable`** (an `HttpSessionActivationListener`
is notified on passivate/activate). A non-serializable attribute fails replication or is silently
dropped. Keep session data small; in Kubernetes deployments externalized sessions (or stateless
tokens) are the norm because pods come and go.

## Interview check

- **How does the server know which session a request belongs to?**
  > By the session id, carried in the `JSESSIONID` cookie or, as a fallback, in the URL (`;jsessionid=`). The session data itself stays on the server.
- **`getSession()` vs `getSession(false)`?**
  > `getSession()` creates a session if none exists (and sets the cookie); `getSession(false)` returns `null` instead. Use `false` whenever you merely want to check for a logged-in user, to avoid creating sessions for anonymous traffic.
- **What is session fixation and how do you prevent it?**
  > An attacker pre-sets a session id and gets the victim to authenticate under it. Prevent it by rotating the id on login (`changeSessionId()` / new session), disabling URL rewriting, and using `HttpOnly`+`Secure` cookies.
- **Where does the session live in a cluster?**
  > By default in the memory of the node that created it, which forces sticky sessions. Alternatives: container session replication, or externalizing with Spring Session (Redis/JDBC) so any node can serve the request.
- **What does `HttpOnly` protect against, and what does it not?**
  > It stops JavaScript from reading the cookie, so an XSS payload cannot exfiltrate the session id. It does not stop XSS from making authenticated requests from the victim's browser, and it does nothing for CSRF.
