---
title: OAuth2 password flow and password hashing
description: What OAuth2PasswordBearer actually does, the token endpoint and the current-user dependency chain, password hashing with argon2/bcrypt (and a PBKDF2 stand-in), and timing-safe comparisons.
minutes: 16
objectives:
  - Build the login and current-user flow with OAuth2PasswordBearer
  - Hash and verify passwords correctly, and choose an algorithm
  - Avoid user enumeration and timing leaks
---

## Explain it like I'm 10

Users log in by sending their username and password once, and get back a token to use after that. Passwords must be stored as slow, salted hashes, never as plain text. FastAPI's security helpers read tokens from requests, but you write the actual checks.

Think of a theme park. At the gate, you show your ID once and get a wristband. On rides, staff just check the wristband. The park keeps a fingerprint of your ID, not a photocopy, so a stolen list is much less useful.

Tiny example: POST /token with ana and password cat123. The server hashes cat123 with the stored salt, compares the result, and returns a token. Later requests send Authorization: Bearer token. A get_current_user dependency checks it and returns Ana. Comparisons use a timing-safe function so attackers cannot guess by measuring speed.

**Words to know**
- **OAuth2 password flow**: send credentials to a token endpoint to get a token.
- **OAuth2PasswordBearer**: a FastAPI helper that reads the bearer token from the header.
- **Bearer token**: a token sent in the Authorization header.
- **Hash**: a one-way fingerprint.
- **Salt**: random data mixed in before hashing.
- **argon2 / bcrypt / PBKDF2**: slow password hashing methods.
- **Timing-safe comparison**: comparing in constant time.

## What the security utilities do (and don't)

`OAuth2PasswordBearer(tokenUrl="token")` is a **dependency that extracts a bearer token** from the
`Authorization: Bearer <token>` header and registers an OAuth2 security scheme in OpenAPI, which gives
you the "Authorize" button in Swagger. It does **not** validate the token, issue tokens or know your
users. That is your code.

```text
POST /token  (form: username, password) ──► verify password ──► issue access token (JWT)
GET /me   Authorization: Bearer <jwt>
   └─ Depends(get_current_user)
        └─ Depends(oauth2_scheme) → "<jwt>"  (401 + WWW-Authenticate if missing)
        → decode and verify → load user → 401 if invalid
```

The spec-compliant token endpoint uses form fields through `OAuth2PasswordRequestForm`, which needs
`python-multipart`:

```python
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="token")

@app.post("/token")
async def login(form: Annotated[OAuth2PasswordRequestForm, Depends()]) -> Token:
    user = await authenticate(form.username, form.password)
    if not user:
        raise HTTPException(401, "Incorrect username or password",
                            headers={"WWW-Authenticate": "Bearer"})
    return Token(access_token=create_access_token(sub=user.id, scopes=form.scopes), token_type="bearer")
```

The runnable version below uses a JSON login body, so it runs without multipart. The dependency chain is
identical.

## Hashing passwords

Never store passwords; store a **slow, salted, memory-hard hash**. OWASP's current order of
preference: **Argon2id** (for example m=19 MiB, t=2, p=1), then **scrypt**, then **bcrypt** (cost of 10 or
more, and note its 72-byte input limit), then **PBKDF2-HMAC-SHA256** with 600,000 or more iterations
where FIPS compliance is needed.

```python
# Real projects: pwdlib (argon2) or argon2-cffi directly.
# passlib is unmaintained (last release 1.7.4, Oct 2020): it logs a version error with bcrypt>=4.1 and
# fails outright with bcrypt>=5.0 (which rejects its >72-byte self-test). Avoid it in new code.
from pwdlib import PasswordHash
password_hash = PasswordHash.recommended()        # argon2id
h = password_hash.hash("s3cret")
password_hash.verify("s3cret", h)                  # True
```

The standard library has PBKDF2, which is enough to show the mechanics: a random salt, an encoded
parameter string so you can raise the cost later, and a constant-time compare.

```python run
import base64, hashlib, hmac, os

ITER = 600_000

def hash_password(pw: str, *, salt: bytes | None = None, iterations: int = ITER) -> str:
    salt = salt or os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, iterations)
    b64 = lambda b: base64.b64encode(b).decode()
    return f"pbkdf2_sha256${iterations}${b64(salt)}${b64(dk)}"

def verify_password(pw: str, stored: str) -> tuple[bool, bool]:
    """Returns (ok, needs_rehash)."""
    algo, iters, salt_b64, dk_b64 = stored.split("$")
    dk = hashlib.pbkdf2_hmac("sha256", pw.encode(), base64.b64decode(salt_b64), int(iters))
    ok = hmac.compare_digest(dk, base64.b64decode(dk_b64))      # constant-time
    return ok, ok and int(iters) < ITER

old = hash_password("hunter2", salt=b"fixed-salt-16byt", iterations=1_000)   # legacy weak hash
print(old.split("$")[:2])
print(verify_password("hunter2", old), verify_password("wrong", old))
a, b = hash_password("same", iterations=1000), hash_password("same", iterations=1000)   # low cost: keeps the cell fast
print("same password, different hashes:", a != b)
```

`needs_rehash` lets you upgrade hashes transparently: after a successful login with an old cost, hash
again with the new parameters and save. Argon2 libraries offer `check_needs_rehash`.

## The login and current-user flow (runnable)

```python run
import hashlib, hmac, secrets
from typing import Annotated
from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from pydantic import BaseModel

def h(pw: str) -> bytes:                     # fast for the demo only, use argon2 in real code
    return hashlib.pbkdf2_hmac("sha256", pw.encode(), b"demo-salt", 1000)

USERS = {"ada": {"username": "ada", "hash": h("lovelace"), "disabled": False}}
TOKENS: dict[str, str] = {}                  # opaque token -> username (JWT in the next lesson)
DUMMY = h("dummy")

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="token")
app = FastAPI()

class Login(BaseModel):
    username: str
    password: str

def authenticate(username: str, password: str):
    user = USERS.get(username)
    candidate = h(password)
    # compare against a dummy hash when the user is unknown: same work, no enumeration by timing
    ok = hmac.compare_digest(candidate, user["hash"] if user else DUMMY)
    return user if (user and ok) else None

@app.post("/token")
async def token(body: Login):
    user = authenticate(body.username, body.password)
    if not user:
        raise HTTPException(401, "Incorrect username or password", headers={"WWW-Authenticate": "Bearer"})
    t = secrets.token_urlsafe(16)
    TOKENS[t] = user["username"]
    return {"access_token": t, "token_type": "bearer"}

async def get_current_user(token: Annotated[str, Depends(oauth2_scheme)]):
    username = TOKENS.get(token)
    if username is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid token", headers={"WWW-Authenticate": "Bearer"})
    return USERS[username]

@app.get("/me")
async def me(user: Annotated[dict, Depends(get_current_user)]):
    return {"username": user["username"]}

async def main():
    async with client(app) as c:
        r = await c.get("/me"); print("no token:", r.status_code, r.json(), r.headers.get("www-authenticate"))
        r = await c.post("/token", json={"username": "ada", "password": "nope"}); print("bad pw:", r.status_code)
        r = await c.post("/token", json={"username": "bob", "password": "x"}); print("no user:", r.status_code, r.json())
        tok = (await c.post("/token", json={"username": "ada", "password": "lovelace"})).json()["access_token"]
        r = await c.get("/me", headers={"Authorization": f"Bearer {tok}"}); print("ok:", r.status_code, r.json())
        r = await c.get("/me", headers={"Authorization": "Bearer forged"}); print("forged:", r.status_code)

asyncio.run(main())
```

Note that the same message is returned for "no such user" and "wrong password". Distinct messages
let attackers enumerate accounts.

## Exercise: rehash on login

Complete `login(username, password)` using `hash_password` and `verify_password` (provided, PBKDF2,
with a low `CURRENT` cost so the cell stays fast). Return `"ok"`, `"ok (rehashed)"` when the stored
iteration count was below `CURRENT` (and update `DB` with a new hash), or `"invalid"`. After the first
successful login, the second must not rehash again.

```python exercise id=rehash
import base64, hashlib, hmac, os

CURRENT = 2000

def hash_password(pw, iterations=CURRENT):
    salt = os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, iterations)
    return f"pbkdf2_sha256${iterations}${base64.b64encode(salt).decode()}${base64.b64encode(dk).decode()}"

def verify_password(pw, stored):
    _, iters, s, d = stored.split("$")
    dk = hashlib.pbkdf2_hmac("sha256", pw.encode(), base64.b64decode(s), int(iters))
    return hmac.compare_digest(dk, base64.b64decode(d)), int(iters)

DB = {"ada": hash_password("pw", iterations=500)}

def login(username, password):
    # TODO
    return "invalid"

print(login("ada", "wrong"))
print(login("ada", "pw"))
print(login("ada", "pw"))
print(DB["ada"].split("$")[1])
print(login("nobody", "pw"))
```

```text expect id=rehash
invalid
ok (rehashed)
ok
2000
invalid
```

```python solution id=rehash
import base64, hashlib, hmac, os

CURRENT = 2000

def hash_password(pw, iterations=CURRENT):
    salt = os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, iterations)
    return f"pbkdf2_sha256${iterations}${base64.b64encode(salt).decode()}${base64.b64encode(dk).decode()}"

def verify_password(pw, stored):
    _, iters, s, d = stored.split("$")
    dk = hashlib.pbkdf2_hmac("sha256", pw.encode(), base64.b64decode(s), int(iters))
    return hmac.compare_digest(dk, base64.b64decode(d)), int(iters)

DB = {"ada": hash_password("pw", iterations=500)}
DUMMY = hash_password("dummy")

def login(username, password):
    stored = DB.get(username)
    ok, iters = verify_password(password, stored or DUMMY)
    if not stored or not ok:
        return "invalid"
    if iters < CURRENT:
        DB[username] = hash_password(password)
        return "ok (rehashed)"
    return "ok"

print(login("ada", "wrong"))
print(login("ada", "pw"))
print(login("ada", "pw"))
print(DB["ada"].split("$")[1])
print(login("nobody", "pw"))
```

## Interview check

**Q: What does `OAuth2PasswordBearer` do?**
> It is a dependency that reads `Authorization: Bearer <token>`, returns the token string (or raises 401 with `WWW-Authenticate: Bearer` when it is missing), and declares an OAuth2 password-flow security scheme in OpenAPI. Validation, user lookup and token issuing are your code, in a `get_current_user` dependency.

**Q: How should passwords be stored?**
> As Argon2id hashes (or scrypt, or bcrypt with cost 10 or more; PBKDF2-SHA256 with 600k or more iterations if FIPS is required), each with a per-password random salt, with algorithm and parameters encoded in the hash string so you can rehash on login when you raise the cost. Never use SHA-256 alone (too fast) and never encrypt passwords reversibly.

**Q: Is passlib still the right choice?**
> Not for new code. Its last release was 1.7.4 in October 2020. With bcrypt 4.1+ it logs a trapped `__about__` version error, and with bcrypt 5.0 its startup self-test (a password longer than 72 bytes) raises `ValueError`, so hashing fails. FastAPI's docs moved to `pwdlib` with Argon2. If you are stuck on passlib, pin `bcrypt<5` until you migrate. Use `pwdlib`, `argon2-cffi` or `bcrypt` directly.

**Q: How can a login endpoint leak which users exist?**
> Through different messages ("no such user" vs "wrong password"), different status codes, or timing (skipping the slow hash for unknown users). Return one generic error and run a dummy hash verification for unknown users. Rate-limit login per account and per IP.

**Q: Hashing is CPU-heavy. Where should it run in FastAPI?**
> Not directly in an `async def` handler on the loop, because a 50 to 100 ms Argon2 call blocks every request on that worker. Make the login endpoint `def`, or offload with `run_in_threadpool` (argon2-cffi and bcrypt release the GIL while hashing), and size the thread pool and workers for login bursts.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
