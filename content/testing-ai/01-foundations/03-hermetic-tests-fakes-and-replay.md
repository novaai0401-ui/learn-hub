---
title: Hermetic tests, fakes and record-replay
description: "Keep the deterministic layer fast with scripted fake models and cassettes keyed by a normalised request."
minutes: 12
objectives:
  - Write a scripted fake LLM
  - Implement record-replay keyed by a normalised request
  - Explain what a cassette cannot prove
---

## Explain it like I'm 10

Some tests should be fast and give the same result every time. To do that, you do not call the real AI service at all. You use a fake model with prepared answers, or a recording of a real answer that gets played back.

It is like practising a phone call with a recording. The first time you really call and record what the other person says. After that, you play the recording, so practice is instant, free, and always the same. A strict fake is like a script that also checks you said your lines exactly right.

Tiny example: the real model was sent a request with model "m1" and prompt "hi". The reply is saved under a key made from the request. Next run, the same request arrives with its fields in a different order and a new request id. Sorting the fields and dropping the request id gives the same key, so the saved reply is replayed. Ask model "m2" instead and the key changes, so it calls for real.

Words to know:
- Hermetic test: a test sealed off from the outside world, like networks.
- Fake: a stand-in object that gives prepared answers.
- Record-replay: saving real responses once and replaying them later.
- Cassette: the saved file of recorded responses.
- Normalise: tidy up a request, like sorting its fields and dropping ids, so equal requests match.
- Key: the label used to look up a recording.

## The scripted fake

A test that hits a real model is slow, costs money and fails for reasons unrelated to your change. Most application logic can be tested with a fake that returns a script. This whole track uses one.

```python run
class ScriptedLLM:
    def __init__(self, replies):
        self.replies = list(replies)
        self.calls = []

    def __call__(self, prompt):
        self.calls.append(prompt)
        if not self.replies:
            raise AssertionError("script exhausted: code made an unexpected call")
        return self.replies.pop(0)

def answer_with_retry(llm, q):
    for _ in range(2):
        r = llm(q)
        if r.strip().startswith("{"):
            return r
    return '{"error": "bad model output"}'

llm = ScriptedLLM(["sorry, here is prose", '{"answer": 42}'])
print(answer_with_retry(llm, "q"))
print("calls:", len(llm.calls))
```

The fake tests **your retry logic**, not the model. Exhausting the script fails loudly, which also catches unexpected extra calls. It makes rare failures (a 429, malformed JSON, a `max_tokens` cut-off) reproducible too.

## Record-replay (cassettes)

Sometimes you want a real response without paying each time. Record once and replay by a hash of the normalised request. VCR-style libraries and eval caches do this; promptfoo, for example, caches provider responses on disk by default.

```python run
import hashlib, json

class Cassette:
    def __init__(self, backend):
        self.tape, self.backend, self.misses = {}, backend, 0

    def key(self, req):
        return hashlib.sha256(json.dumps(req, sort_keys=True).encode()).hexdigest()

    def call(self, req):
        k = self.key(req)
        if k not in self.tape:
            self.misses += 1
            self.tape[k] = self.backend(req)
        return self.tape[k]

c = Cassette(lambda r: f"reply to {r['prompt']} from {r['model']}")
print(c.call({"model": "m1", "prompt": "hi", "temperature": 0}))
print(c.call({"temperature": 0, "prompt": "hi", "model": "m1"}))   # same after sorting keys
print(c.call({"model": "m2", "prompt": "hi", "temperature": 0}))   # model is part of the key
print("misses:", c.misses)
```

Include everything that affects the output in the key: model id, prompt, tools, parameters. Leave out what does not, such as request ids.

**What a cassette cannot prove.** Replay shows your code handles a response the model *once* gave, not that the model still gives it. Refresh tapes on a schedule and pair them with a small live smoke suite.

## Exercise: strict fake with expected prompts

```python exercise id=strict
# Script entries are (substring_expected_in_prompt, reply).
# On each call: raise AssertionError("unexpected prompt") unless the next entry's
# substring is in the prompt. Otherwise return its reply.
class StrictLLM:
    def __init__(self, script):
        self.script = list(script)
    def __call__(self, prompt):
        return ""  # TODO

llm = StrictLLM([("classify", "billing"), ("draft", "Dear user")])
print(llm("classify: my invoice"))
print(llm("draft a reply"))
llm2 = StrictLLM([("classify", "billing")])
try:
    llm2("summarise")
except AssertionError as e:
    print("caught:", e)
```
```python solution id=strict
class StrictLLM:
    def __init__(self, script):
        self.script = list(script)
    def __call__(self, prompt):
        sub, reply = self.script.pop(0)
        if sub not in prompt:
            raise AssertionError("unexpected prompt")
        return reply

llm = StrictLLM([("classify", "billing"), ("draft", "Dear user")])
print(llm("classify: my invoice"))
print(llm("draft a reply"))
llm2 = StrictLLM([("classify", "billing")])
try:
    llm2("summarise")
except AssertionError as e:
    print("caught:", e)
```
```text expect id=strict
billing
Dear user
caught: unexpected prompt
```

## Exercise: normalised cassette key

```python exercise id=key
# Build a key: JSON with sorted keys, leaving out anything in VOLATILE.
import json
VOLATILE = {"request_id", "timestamp"}

def key(req):
    return ""  # TODO

a = {"model": "m1", "prompt": "hi", "request_id": "r1"}
b = {"request_id": "r2", "prompt": "hi", "model": "m1"}
c = {"model": "m2", "prompt": "hi", "request_id": "r1"}
print(key(a) == key(b))
print(key(a) == key(c))
print(key({"model": "m", "timestamp": 5}))
```
```python solution id=key
import json
VOLATILE = {"request_id", "timestamp"}

def key(req):
    return json.dumps({k: v for k, v in req.items() if k not in VOLATILE}, sort_keys=True)

a = {"model": "m1", "prompt": "hi", "request_id": "r1"}
b = {"request_id": "r2", "prompt": "hi", "model": "m1"}
c = {"model": "m2", "prompt": "hi", "request_id": "r1"}
print(key(a) == key(b))
print(key(a) == key(c))
print(key({"model": "m", "timestamp": 5}))
```
```text expect id=key
True
False
{"model": "m"}
```

## Interview check

**Q: What should a fake LLM test, and what must it not claim to test?**
> It tests orchestration: parsing, retries, routing, tool dispatch, error paths. It proves nothing about model quality, because you wrote the replies.

**Q: What goes in a cache or cassette key?**
> Everything that can alter the output: model id, messages, tools, parameters, with key order normalised. Leaving out the model id replays stale answers after an upgrade and gives a false green.

**Q: When do you rerun against the live model?**
> On a schedule and on any model or prompt change. Live smoke tests catch provider changes that cassettes hide.

**Q: How do you test handling of rate limits or truncated output?**
> Script them. You would rarely hit them with a real model, and a fake reproduces them on every run.

**Q: Does caching bias evals?**
> Yes, if you want variance. A cached eval shows one sample forever. Cache for cost when comparing, disable it when estimating repeat stability.

