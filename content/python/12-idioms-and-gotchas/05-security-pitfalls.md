---
title: "Security pitfalls: eval, pickle, injection and secrets"
description: Why eval and pickle on untrusted input are remote code execution, ast.literal_eval, parameterized SQL, shell injection, the secrets module and constant-time comparison.
minutes: 13
objectives:
  - Replace eval with ast.literal_eval or json for untrusted data
  - Explain why pickle and yaml.load are unsafe and use parameterized queries
  - Generate tokens with secrets and compare them in constant time
---

## Explain it like I'm 10

Some tools are dangerous on data from strangers, because they can be tricked into running the stranger's code or leaking secrets. This lesson shows the risky tools and their safe replacements.

Think of a school office. eval is a receptionist who obeys any note, even "open the safe"; literal_eval only accepts notes that are plain lists of facts. A pickle is a parcel whose contents can act as soon as you open it. SQL injection is writing extra commands in the "your name" box of a form. A secret token is a lock combination: it must come from a proper random dial, not a pattern someone could work out.

Tiny example: literal_eval reads "{'a': [1, 2]}" but rejects "open('/etc/passwd').read()". Loading a pickle can print a message, or far worse, before you look inside. A 32-byte hex token is 64 characters, and a constant-time check gives no timing clues.

Words to know:
- **Untrusted input**: data from users or outside.
- **eval / exec**: run text as code.
- **ast.literal_eval**: safely read plain values from text.
- **pickle**: object format unsafe to load from strangers.
- **Remote code execution**: an attacker running their code in yours.
- **SQL / shell injection**: sneaking commands in through input.
- **Parameterized query**: values sent separately from the SQL.
- **secrets**: unguessable random tokens.
- **Constant-time comparison**: takes the same time whether or not it matches.

## eval and exec are code execution

`eval(user_input)` runs arbitrary code; restricting `__builtins__` is not a sandbox (attackers
walk `().__class__.__mro__` to reach dangerous objects). For literal data use
`ast.literal_eval`, which only accepts literals (strings, numbers, tuples, lists, dicts, sets,
booleans, None).

```python run
import ast

print(ast.literal_eval("{'a': [1, 2], 'b': (True, None)}"))
for payload in ["__import__('os').system('rm -rf /')", "2 ** 1000 ** 1000"]:
    try:
        ast.literal_eval(payload)
    except ValueError as e:
        print("rejected:", type(e).__name__)
```

## pickle, yaml and friends

Unpickling calls `__reduce__`, which can return any callable plus arguments: loading a pickle
from an untrusted source is remote code execution. Use JSON (or msgpack, protobuf) across trust
boundaries; sign pickles with HMAC if you must use them internally. Same for `yaml.load`
(use `yaml.safe_load`), `shelve`, and `torch.load` without `weights_only=True`.

```python run
import pickle

class Evil:
    def __reduce__(self):
        return (print, ("this ran during pickle.loads!",))

pickle.loads(pickle.dumps(Evil()))
```

## Injection: SQL and shell

```python
# SQL: never format values into the query
cur.execute(f"SELECT * FROM users WHERE name = '{name}'")      # injectable
cur.execute("SELECT * FROM users WHERE name = ?", (name,))     # parameterized (sqlite3)
cur.execute("SELECT * FROM users WHERE name = %s", (name,))    # psycopg / mysql drivers

# Shell: no shell=True with user data
subprocess.run(f"convert {path} out.png", shell=True)         # injectable
subprocess.run(["convert", path, "out.png"], check=True)      # argv list, no shell
```

Also: path traversal (`../../etc/passwd`, resolve and check `Path.is_relative_to`), XML
external entities (use `defusedxml`), SSRF when fetching user-supplied URLs, and secrets in
logs or in `repr` of config objects.

## secrets, not random

`random` is a predictable Mersenne Twister, fine for simulations, never for tokens. `secrets`
uses the OS CSPRNG. Compare tokens with `hmac.compare_digest` to avoid timing attacks. Hash
passwords with a slow KDF (`hashlib.scrypt`, argon2, bcrypt), never plain SHA-256.

```python run
import secrets, hmac, hashlib

token = secrets.token_urlsafe(32)
print(len(token) >= 40, isinstance(secrets.randbelow(10), int))
print(hmac.compare_digest(token, token), hmac.compare_digest(token, "guess"))
salt = b"fixed-salt-for-demo"
h = hashlib.scrypt(b"hunter2", salt=salt, n=2**10, r=8, p=1, dklen=16)
print(len(h), h == hashlib.scrypt(b"hunter2", salt=salt, n=2**10, r=8, p=1, dklen=16))
```

## Exercise 1: safe config parsing

`parse_setting` currently uses `eval`. Make it use `ast.literal_eval` and return `None` for
anything that is not a literal.

```python exercise id=literal
import ast

def parse_setting(text):
    return eval(text)  # TODO: make safe

for s in ["42", "[1, 'two']", "{'debug': True}", "open('/etc/passwd').read()"]:
    print(parse_setting(s))
```

```text expect id=literal
42
[1, 'two']
{'debug': True}
None
```

```python solution id=literal
import ast

def parse_setting(text):
    try:
        return ast.literal_eval(text)
    except (ValueError, SyntaxError):
        return None

for s in ["42", "[1, 'two']", "{'debug': True}", "open('/etc/passwd').read()"]:
    print(parse_setting(s))
```

## Exercise 2: API key check

Write `make_key()` returning a 32-byte hex token from `secrets`, and `check(stored, given)` using
constant-time comparison.

```python exercise id=apikey
import secrets, hmac

def make_key():
    pass  # TODO

def check(stored, given):
    pass  # TODO

k = make_key()
print(len(k), k != make_key())
print(check(k, k), check(k, "0" * 64))
```

```text expect id=apikey
64 True
True False
```

```python solution id=apikey
import secrets, hmac

def make_key():
    return secrets.token_hex(32)

def check(stored, given):
    return hmac.compare_digest(stored, given)

k = make_key()
print(len(k), k != make_key())
print(check(k, k), check(k, "0" * 64))
```

## Interview check

- **Why is `eval` on user input dangerous even with empty builtins?**
  > Python introspection lets an expression reach `object.__subclasses__()` and from there file and process APIs; there is no safe in-process sandbox. Use `ast.literal_eval`, JSON, or a real parser.
- **Why is pickle unsafe?**
  > Unpickling can invoke arbitrary callables via `__reduce__`, so loading untrusted data is RCE. Use JSON or schema-based formats across trust boundaries.
- **How do you prevent SQL injection?**
  > Parameterized queries (driver placeholders) or an ORM/query builder; never string-format values. Identifiers (table/column names) must be whitelisted since they cannot be parameters.
- **random vs secrets?**
  > `random` is deterministic and predictable from its output; `secrets` uses the OS CSPRNG for tokens, passwords and nonces.
- **Why `hmac.compare_digest`?**
  > `==` short-circuits on the first different byte, leaking timing information; compare_digest takes time independent of where the strings differ.
