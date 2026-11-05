---
title: Settings, secrets and schema versioning
description: pydantic-settings for API keys and model config, SecretStr, and keeping LLM schemas compatible as they evolve.
minutes: 12
objectives:
  - Load model and API configuration with pydantic-settings
  - Keep secrets out of logs with SecretStr
  - Evolve an output schema without breaking stored data
---

## Explain it like I'm 10

**What it is for:** your app has settings (which AI model to use, how creative it should be) and **secrets** (passwords and API keys, the codes that let your program use a paid service). These should be loaded from outside the code, checked, and never printed by accident.

**Analogy:** a house key kept in a lockbox. Everyone can see there is a lockbox, but you have to open it on purpose to see the key. `SecretStr` is that lockbox: printing it shows `**********`.

**Words:** an **environment variable** is a named value the operating system gives to your program, like `APP_MODEL=claude-sonnet-5-5`. **Schema versioning** means changing the shape of saved data over time without breaking the old saved copies, like a school updating its form but still accepting last year's.

**Tiny example:** `print(cfg)` shows `api_key=SecretStr('**********')`, so a log file never contains the key.

> pydantic-settings fundamentals (env prefixes, `.env` files, nested delimiters, `lru_cache`) are in the FastAPI
> track: [Versioning and settings](/learn/fastapi/09-structure/02-versioning-and-settings). Here is the AI-specific part.

## Settings for an LLM app

```python
# pip install pydantic-settings
from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="APP_", env_file=".env", env_nested_delimiter="__")
    anthropic_api_key: SecretStr
    model: str = "claude-sonnet-5-5"
    temperature: float = 0.2
    max_tokens: int = 1024

settings = Settings()      # reads APP_ANTHROPIC_API_KEY, APP_MODEL, ...
```

Model ids change. Keep them in configuration rather than in code, so an upgrade is a config change plus an eval
run, not a deploy.

`pydantic-settings` is not in the browser runtime, so the runnable cell below uses plain Pydantic with the same
`SecretStr` type and an explicit environment dict. The behaviour that matters (typed parsing, masked secrets)
is identical.

```python run
from pydantic import BaseModel, SecretStr, Field, ValidationError

class LLMConfig(BaseModel):
    api_key: SecretStr
    model: str = "claude-sonnet-5-5"
    temperature: float = Field(default=0.2, ge=0, le=1)
    max_tokens: int = 1024

env = {"api_key": "sk-ant-REALSECRET", "temperature": "0.7", "max_tokens": "2048"}
cfg = LLMConfig.model_validate(env)
print(cfg)                                  # the secret is masked
print(cfg.model_dump_json())                # masked in JSON too
print(cfg.api_key.get_secret_value()[:6])   # explicit access only
try:
    LLMConfig.model_validate({"api_key": "x", "temperature": "1.5"})
except ValidationError as e:
    print(e.errors()[0]["loc"], e.errors()[0]["type"])
```

## Schema versioning

You will store LLM outputs (extractions, labels, eval results) and later change the schema. Rules:

* **Add** fields with defaults. Old rows still validate.
* **Rename** with `validation_alias=AliasChoices("new", "old")` so both spellings are accepted while data migrates.
* **Tag** stored records with a `schema_version`, and use a `before` validator to upgrade old shapes.
* **Never** narrow an enum without a migration. Old rows hold the removed values.

```python run
from typing import Literal
from pydantic import BaseModel, AliasChoices, Field, model_validator

class Label(BaseModel):
    schema_version: int = 2
    sentiment: Literal["neg", "neu", "pos"] = Field(validation_alias=AliasChoices("sentiment", "label"))
    confidence: float = 1.0               # added in v2, defaulted

    @model_validator(mode="before")
    @classmethod
    def upgrade(cls, data):
        if isinstance(data, dict) and data.get("schema_version", 1) == 1:
            data = {**data, "schema_version": 2}
            if data.get("label") == "negative":
                data["label"] = "neg"
        return data

print(Label.model_validate({"label": "negative"}).model_dump())
print(Label.model_validate({"schema_version": 2, "sentiment": "pos", "confidence": 0.8}).model_dump())
```

## Exercise: mask secrets in a config dump

Write `safe_dump(cfg)` that returns `cfg.model_dump()` with every `SecretStr` value replaced by `"***"` plus its
last 4 characters (for example `"***WXYZ"`). Do not hard-code field names; check the value type.

```python exercise id=mask
from pydantic import BaseModel, SecretStr

class Cfg(BaseModel):
    openai_key: SecretStr
    anthropic_key: SecretStr
    model: str = "gpt-6-luna"

def safe_dump(cfg):
    # TODO
    return {}

print(safe_dump(Cfg(openai_key="sk-proj-ABCD1234", anthropic_key="sk-ant-WXYZ")))
```

```text expect id=mask
{'openai_key': '***1234', 'anthropic_key': '***WXYZ', 'model': 'gpt-6-luna'}
```

```python solution id=mask
from pydantic import BaseModel, SecretStr

class Cfg(BaseModel):
    openai_key: SecretStr
    anthropic_key: SecretStr
    model: str = "gpt-6-luna"

def safe_dump(cfg):
    out = {}
    for name, value in cfg.model_dump().items():
        if isinstance(value, SecretStr):
            out[name] = "***" + value.get_secret_value()[-4:]
        else:
            out[name] = value
    return out

print(safe_dump(Cfg(openai_key="sk-proj-ABCD1234", anthropic_key="sk-ant-WXYZ")))
```

`model_dump()` in Python mode keeps `SecretStr` objects (they print as `**********`), which is why the type check works.

## Interview check

**Q: Why use `SecretStr` for API keys?**
> Its `repr`, `str` and JSON serialization are masked, so a stray `print(settings)`, log line or error report does not leak the key. You must call `get_secret_value()` explicitly, which makes the dangerous access easy to find in review.

**Q: Where should model ids and temperatures live?**
> In typed settings loaded from the environment or config, validated at startup. That way switching models is a configuration change you can roll back, gated by an eval run, and a typo such as a temperature of 7 fails at boot rather than in production traffic.

**Q: How do you rename a field in a stored LLM output schema without a big-bang migration?**
> Accept both names with `validation_alias=AliasChoices("new", "old")`, write only the new name, backfill in the background, then remove the alias. Pair it with a `schema_version` and a `before` validator for structural upgrades.

**Q: Is pydantic-settings part of Pydantic v2?**
> No. In v2, `BaseSettings` moved to the separate `pydantic-settings` package. Importing it from `pydantic` raises an error that points you there.

**Q: What breaks if you narrow a `Literal` enum?**
> Every stored row with a removed value now fails validation on read. Migrate the data first, or keep the old value accepted on input and map it to a new one with a `before` validator.
