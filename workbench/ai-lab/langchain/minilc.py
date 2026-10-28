# minilc: a small, faithful re-implementation of LangChain's core ideas (hidden lesson setup).
# Real names are mirrored where possible; behaviour is simplified (no threads, virtual clock, no network).
import json, re, asyncio, inspect, math, string, typing, copy
from dataclasses import dataclass, field, fields, is_dataclass, asdict
from operator import itemgetter

# ---------------- messages ----------------
class BaseMessage:
    type = "base"
    def __init__(self, content="", **kw):
        self.content = content
        self.id = kw.pop("id", None)
        self.name = kw.pop("name", None)
        self.additional_kwargs = kw.pop("additional_kwargs", {})
        self.response_metadata = kw.pop("response_metadata", {})
        for k, v in kw.items():
            setattr(self, k, v)
    @property
    def text(self):
        if isinstance(self.content, str):
            return self.content
        return "".join(b.get("text", "") for b in self.content if b.get("type") == "text")
    @property
    def content_blocks(self):
        if isinstance(self.content, str):
            blocks = [{"type": "text", "text": self.content}] if self.content else []
        else:
            blocks = list(self.content)
        for tc in getattr(self, "tool_calls", []) or []:
            blocks.append({"type": "tool_call", **tc})
        return blocks
    def __repr__(self):
        extra = ""
        if getattr(self, "tool_calls", None):
            extra = f", tool_calls={self.tool_calls}"
        if getattr(self, "tool_call_id", None):
            extra = f", tool_call_id={self.tool_call_id!r}"
        return f"{type(self).__name__}(content={self.content!r}{extra})"
    def pretty(self):
        return f"{self.type}: {self.text}" + (f" {[tc['name'] for tc in self.tool_calls]}" if getattr(self, 'tool_calls', None) else "")

class SystemMessage(BaseMessage): type = "system"
class HumanMessage(BaseMessage): type = "human"
class AIMessage(BaseMessage):
    type = "ai"
    def __init__(self, content="", **kw):
        kw.setdefault("tool_calls", [])
        kw.setdefault("usage_metadata", None)
        super().__init__(content, **kw)
class ToolMessage(BaseMessage):
    type = "tool"
    def __init__(self, content="", tool_call_id=None, **kw):
        kw.setdefault("status", "success")
        super().__init__(content, tool_call_id=tool_call_id, **kw)
class AIMessageChunk(AIMessage):
    def __add__(self, other):
        return AIMessageChunk(self.content + other.content,
                              tool_calls=self.tool_calls + other.tool_calls)

def _to_message(m):
    if isinstance(m, BaseMessage):
        return m
    if isinstance(m, str):
        return HumanMessage(m)
    if isinstance(m, tuple):
        role, content = m
    else:
        role, content = m["role"], m["content"]
    return {"system": SystemMessage, "human": HumanMessage, "user": HumanMessage,
            "ai": AIMessage, "assistant": AIMessage}[role](content)

def count_tokens(text):
    return len(re.findall(r"\w+|[^\w\s]", text))

# ---------------- tracing / callbacks ----------------
class Run:
    _seq = 0
    def __init__(self, name, run_type, inputs, parent=None, tags=None):
        Run._seq += 1
        self.id = Run._seq
        self.name, self.run_type, self.inputs = name, run_type, inputs
        self.outputs, self.error, self.children = None, None, []
        self.parent, self.tags, self.tokens, self.feedback = parent, tags or [], 0, {}
        if parent is not None:
            parent.children.append(self)

class BaseCallbackHandler:
    def on_start(self, run): pass
    def on_end(self, run): pass
    def on_error(self, run): pass
    def on_token(self, run, token): pass

def _short(v, n=40):
    if isinstance(v, BaseMessage):
        s = f"{type(v).__name__}({v.text!r})"
    elif isinstance(v, list) and v and all(isinstance(x, BaseMessage) for x in v):
        s = f"[{len(v)} messages]"
    else:
        s = repr(v)
    return s if len(s) <= n else s[: n - 3] + "..."

class LangSmithTracer(BaseCallbackHandler):
    """Collects a run tree like LangSmith does (no timings: we count tokens instead)."""
    def __init__(self):
        self.roots = []
    def on_start(self, run):
        if run.parent is None:
            self.roots.append(run)
    def print_tree(self, run=None, depth=0, show_io=False):
        runs = [run] if run else self.roots
        for r in runs:
            status = "ERROR " + r.error if r.error else "ok"
            tok = f" tokens={r.tokens}" if r.run_type == "llm" else ""
            print("  " * depth + f"{r.name} [{r.run_type}] {status}{tok}")
            if show_io:
                print("  " * depth + f"  in={_short(r.inputs)} out={_short(r.outputs)}")
            for c in r.children:
                self.print_tree(c, depth + 1, show_io)

class PrintHandler(BaseCallbackHandler):
    def on_start(self, run):
        print(f"start {run.name} [{run.run_type}]")
    def on_end(self, run):
        print(f"end   {run.name}")
    def on_error(self, run):
        print(f"error {run.name}: {run.error}")

def _cfg(config):
    c = dict(config or {})
    c.setdefault("callbacks", [])
    c.setdefault("tags", [])
    c.setdefault("metadata", {})
    c.setdefault("configurable", {})
    return c

# ---------------- Runnable ----------------
class Runnable:
    run_type = "chain"
    name = None
    def get_name(self):
        return self.name or type(self).__name__
    # --- core protocol ---
    def invoke(self, input, config=None):
        cfg = _cfg(config)
        run = Run(cfg.pop("run_name", None) or self.get_name(), self.run_type, input,
                  parent=cfg.get("_run"), tags=cfg["tags"])
        for h in cfg["callbacks"]:
            h.on_start(run)
        child = {**cfg, "_run": run}
        try:
            out = self._invoke(input, child)
        except Exception as e:
            run.error = f"{type(e).__name__}: {e}"
            for h in cfg["callbacks"]:
                h.on_error(run)
            raise
        run.outputs = out
        for h in cfg["callbacks"]:
            h.on_end(run)
        return out
    def _invoke(self, input, config):
        raise NotImplementedError
    def batch(self, inputs, config=None, return_exceptions=False):
        out = []
        for x in inputs:
            try:
                out.append(self.invoke(x, config))
            except Exception as e:
                if not return_exceptions:
                    raise
                out.append(e)
        return out
    def stream(self, input, config=None):
        yield from self.transform(iter([input]), config)
    def transform(self, chunks, config=None):
        # default: buffer the whole input, then emit one output chunk
        buf = None
        for c in chunks:
            buf = c if buf is None else buf + c
        yield self.invoke(buf, config)
    async def ainvoke(self, input, config=None):
        await asyncio.sleep(0)
        return self.invoke(input, config)
    async def abatch(self, inputs, config=None):
        limit = (config or {}).get("max_concurrency") or len(inputs) or 1
        sem = asyncio.Semaphore(limit)
        async def one(x):
            async with sem:
                return await self.ainvoke(x, config)
        return await asyncio.gather(*(one(x) for x in inputs))
    async def astream(self, input, config=None):
        for c in self.stream(input, config):
            await asyncio.sleep(0)
            yield c
    async def astream_events(self, input, config=None, version="v2"):
        col = _EventCollector()
        cfg = _cfg(config)
        cfg["callbacks"] = cfg["callbacks"] + [col]
        for _ in self.stream(input, cfg):
            pass
        for e in col.events:          # simplified: real astream_events yields live, we replay
            await asyncio.sleep(0)
            yield e
    # --- composition ---
    def __or__(self, other):
        return RunnableSequence(self, coerce(other))
    def __ror__(self, other):
        return RunnableSequence(coerce(other), self)
    def pipe(self, *others):
        r = self
        for o in others:
            r = r | o
        return r
    def with_retry(self, stop_after_attempt=3, retry_if_exception_type=(Exception,)):
        return RunnableRetry(self, stop_after_attempt, retry_if_exception_type)
    def with_fallbacks(self, fallbacks, exceptions_to_handle=(Exception,)):
        return RunnableWithFallbacks(self, fallbacks, exceptions_to_handle)
    def with_config(self, **cfg):
        return RunnableBinding(self, {}, cfg)
    def bind(self, **kwargs):
        return RunnableBinding(self, kwargs, {})
    def assign(self, **kw):
        return self | RunnablePassthrough.assign(**kw)
    def pick(self, keys):
        if isinstance(keys, str):
            return self | RunnableLambda(lambda d: d[keys], name="pick")
        return self | RunnableLambda(lambda d: {k: d[k] for k in keys}, name="pick")

def coerce(x):
    if isinstance(x, Runnable):
        return x
    if isinstance(x, dict):
        return RunnableParallel(x)
    if callable(x):
        return RunnableLambda(x)
    raise TypeError(f"cannot coerce {type(x).__name__} to Runnable")

class RunnableSequence(Runnable):
    def __init__(self, *steps):
        flat = []
        for s in steps:
            flat.extend(s.steps if isinstance(s, RunnableSequence) else [s])
        self.steps = flat
    def _invoke(self, input, config):
        for i, s in enumerate(self.steps):
            input = s.invoke(input, {**config, "tags": config["tags"] + [f"seq:step:{i+1}"]})
        return input
    def transform(self, chunks, config=None):
        cfg = _cfg(config)
        run = Run(self.get_name(), "chain", None, parent=cfg.get("_run"))
        for h in cfg["callbacks"]:
            h.on_start(run)
        child = {**cfg, "_run": run}
        for s in self.steps:
            chunks = s.transform(chunks, child)
        last = None
        for c in chunks:
            try:
                last = c if last is None else last + c
            except TypeError:
                last = c
            yield c
        run.outputs = last
        for h in cfg["callbacks"]:
            h.on_end(run)
    def __repr__(self):
        return " | ".join(s.get_name() for s in self.steps)

class RunnableParallel(Runnable):
    def __init__(self, steps=None, **kw):
        self.steps = {k: coerce(v) for k, v in {**(steps or {}), **kw}.items()}
    def _invoke(self, input, config):
        return {k: s.invoke(input, config) for k, s in self.steps.items()}

class RunnableLambda(Runnable):
    def __init__(self, func, name=None):
        self.func = func
        self.name = name or getattr(func, "__name__", type(func).__name__)
        if self.name == "<lambda>":
            self.name = "RunnableLambda"
    def _invoke(self, input, config):
        try:
            req = [p for p in inspect.signature(self.func).parameters.values() if p.default is inspect.Parameter.empty and p.kind in (p.POSITIONAL_ONLY, p.POSITIONAL_OR_KEYWORD)]
        except (TypeError, ValueError):
            req = [1]
        if len(req) >= 2:
            return self.func(input, config)
        out = self.func(input)
        if isinstance(out, Runnable):           # a lambda may return a runnable: it is invoked
            out = out.invoke(input, config)
        return out
    def transform(self, chunks, config=None):
        if inspect.isgeneratorfunction(self.func):   # generator function = streaming transform
            cfg = _cfg(config)
            run = Run(self.name, "chain", None, parent=cfg.get("_run"))
            for h in cfg["callbacks"]:
                h.on_start(run)
            yield from self.func(chunks)
            for h in cfg["callbacks"]:
                h.on_end(run)
        else:
            yield from super().transform(chunks, config)

def chain(func):
    """@chain decorator: turn a function into a Runnable."""
    return RunnableLambda(func)

class RunnablePassthrough(Runnable):
    def _invoke(self, input, config):
        return input
    def transform(self, chunks, config=None):
        yield from chunks
    @staticmethod
    def assign(**kw):
        return RunnableAssign(RunnableParallel(kw))

class RunnableAssign(Runnable):
    def __init__(self, mapper):
        self.mapper = mapper
    def _invoke(self, input, config):
        return {**input, **self.mapper.invoke(input, config)}

class RunnableBranch(Runnable):
    def __init__(self, *branches):
        *pairs, default = branches
        self.pairs = [(coerce(c), coerce(r)) for c, r in pairs]
        self.default = coerce(default)
    def _invoke(self, input, config):
        for cond, r in self.pairs:
            if cond.invoke(input, config):
                return r.invoke(input, config)
        return self.default.invoke(input, config)

class RunnableRetry(Runnable):
    def __init__(self, bound, attempts, exc_types):
        self.bound, self.attempts, self.exc_types = bound, attempts, exc_types
        self.name = f"{bound.get_name()}Retry"
    def _invoke(self, input, config):
        for attempt in range(1, self.attempts + 1):
            try:
                tags = config["tags"] + ([f"retry:attempt:{attempt}"] if attempt > 1 else [])   # real: tag only retries
                return self.bound.invoke(input, {**config, "tags": tags})
            except self.exc_types:
                if attempt == self.attempts:
                    raise
            # real version sleeps with exponential backoff + jitter here

class RunnableWithFallbacks(Runnable):
    def __init__(self, runnable, fallbacks, exc):
        self.runnable, self.fallbacks, self.exc = runnable, list(fallbacks), exc
        self.name = f"{runnable.get_name()}WithFallbacks"
    def _invoke(self, input, config):
        first = None
        for r in [self.runnable] + self.fallbacks:
            try:
                return r.invoke(input, config)
            except self.exc as e:
                first = first or e
        raise first

class RunnableBinding(Runnable):
    def __init__(self, bound, kwargs, cfg):
        self.bound, self.kwargs, self.cfg = bound, kwargs, cfg
    def get_name(self):
        return self.bound.get_name()
    def invoke(self, input, config=None):
        cfg = _cfg(config)
        cfg.update({k: v for k, v in self.cfg.items() if k not in ("tags", "callbacks")})
        cfg["tags"] = cfg["tags"] + self.cfg.get("tags", [])
        cfg["callbacks"] = cfg["callbacks"] + self.cfg.get("callbacks", [])
        if self.kwargs:
            return self.bound.invoke(input, cfg, **self.kwargs)
        return self.bound.invoke(input, cfg)
    def transform(self, chunks, config=None):
        yield from self.bound.transform(chunks, config)

class _EventCollector(BaseCallbackHandler):
    def __init__(self):
        self.events = []
    def _kind(self, run):
        return {"llm": "chat_model", "tool": "tool", "retriever": "retriever", "prompt": "prompt", "parser": "parser"}.get(run.run_type, "chain")
    def on_start(self, run):
        self.events.append({"event": f"on_{self._kind(run)}_start", "name": run.name})
    def on_token(self, run, token):
        self.events.append({"event": "on_chat_model_stream", "name": run.name, "data": {"chunk": token}})
    def on_end(self, run):
        self.events.append({"event": f"on_{self._kind(run)}_end", "name": run.name})

# ---------------- prompts ----------------
class StringPromptValue:
    def __init__(self, text): self.text = text
    def to_string(self): return self.text
    def to_messages(self): return [HumanMessage(self.text)]
    def __repr__(self): return f"StringPromptValue(text={self.text!r})"

class ChatPromptValue:
    def __init__(self, messages): self.messages = messages
    def to_string(self):
        names = {"system": "System", "human": "Human", "ai": "AI", "tool": "Tool"}
        return "\n".join(f"{names[m.type]}: {m.text}" for m in self.messages)
    def to_messages(self): return list(self.messages)
    def __repr__(self): return f"ChatPromptValue(messages={self.messages})"

def _vars(template):
    return sorted({f for _, f, _, _ in string.Formatter().parse(template) if f})

class PromptTemplate(Runnable):
    run_type = "prompt"
    def __init__(self, template, partial_variables=None):
        self.template = template
        self.partial_variables = partial_variables or {}
        self.input_variables = [v for v in _vars(template) if v not in self.partial_variables]
    @classmethod
    def from_template(cls, template):
        return cls(template)
    def partial(self, **kw):
        return PromptTemplate(self.template, {**self.partial_variables, **kw})
    def format(self, **kw):
        vals = {k: (v() if callable(v) else v) for k, v in self.partial_variables.items()}
        vals.update(kw)
        missing = [v for v in self.input_variables if v not in vals]
        if missing:
            raise KeyError(f"Input to PromptTemplate is missing variables {missing}")
        return self.template.format(**vals)
    def _invoke(self, input, config):
        if not isinstance(input, dict):
            input = {self.input_variables[0]: input}
        return StringPromptValue(self.format(**input))

class MessagesPlaceholder:
    def __init__(self, variable_name, optional=False):
        self.variable_name, self.optional = variable_name, optional

class ChatPromptTemplate(Runnable):
    run_type = "prompt"
    def __init__(self, messages):
        self.messages = messages
        vs = set()
        for m in messages:
            if isinstance(m, MessagesPlaceholder):
                if not m.optional:
                    vs.add(m.variable_name)
            elif isinstance(m, tuple):
                vs.update(_vars(m[1]))
        self.input_variables = sorted(vs)
    @classmethod
    def from_messages(cls, messages):
        return cls(messages)
    @classmethod
    def from_template(cls, t):
        return cls([("human", t)])
    def format_messages(self, **kw):
        out = []
        for m in self.messages:
            if isinstance(m, MessagesPlaceholder):
                if m.variable_name not in kw and m.optional:
                    continue
                out.extend(_to_message(x) for x in kw[m.variable_name])
            elif isinstance(m, BaseMessage):
                out.append(m)
            else:
                role, tmpl = m
                missing = [v for v in _vars(tmpl) if v not in kw]
                if missing:
                    raise KeyError(f"Input to ChatPromptTemplate is missing variables {missing}")
                out.append(_to_message((role, tmpl.format(**kw))))
        return out
    def _invoke(self, input, config):
        if not isinstance(input, dict):
            input = {self.input_variables[0]: input}
        return ChatPromptValue(self.format_messages(**input))

class FewShotChatMessagePromptTemplate:
    def __init__(self, examples, example_prompt, example_selector=None):
        self.examples, self.example_prompt, self.example_selector = examples, example_prompt, example_selector
    def messages_for(self, kw):
        exs = self.example_selector.select_examples(kw) if self.example_selector else self.examples
        out = []
        for e in exs:
            out.extend(self.example_prompt.format_messages(**e))
        return out

class FewShotPromptTemplate(Runnable):
    run_type = "prompt"
    def __init__(self, examples=None, example_prompt=None, prefix="", suffix="", input_variables=(),
                 example_separator="\n\n", example_selector=None):
        self.examples, self.example_prompt = examples, example_prompt
        self.prefix, self.suffix, self.sep = prefix, suffix, example_separator
        self.input_variables, self.example_selector = list(input_variables), example_selector
    def format(self, **kw):
        exs = self.example_selector.select_examples(kw) if self.example_selector else self.examples
        parts = ([self.prefix] if self.prefix else []) + [self.example_prompt.format(**e) for e in exs] + [self.suffix.format(**kw)]
        return self.sep.join(parts)
    def _invoke(self, input, config):
        return StringPromptValue(self.format(**input))

# ---------------- output parsers ----------------
class OutputParserException(ValueError):
    pass

class BaseOutputParser(Runnable):
    run_type = "parser"
    def _invoke(self, input, config):
        text = input.text if isinstance(input, BaseMessage) else input
        return self.parse(text)

class StrOutputParser(BaseOutputParser):
    def parse(self, text):
        return text
    def transform(self, chunks, config=None):
        cfg = _cfg(config)
        run = None
        for c in chunks:
            if run is None:
                run = Run(self.get_name(), "parser", None, parent=cfg.get("_run"))
                for h in cfg["callbacks"]:
                    h.on_start(run)
            yield c.text if isinstance(c, BaseMessage) else c
        for h in cfg["callbacks"]:
            h.on_end(run)

class CommaSeparatedListOutputParser(BaseOutputParser):
    def get_format_instructions(self):
        return "Your response should be a list of comma separated values, eg: `foo, bar, baz`"
    def parse(self, text):
        return [p.strip() for p in text.split(",") if p.strip()]

def _strip_fences(text):
    m = re.search(r"```(?:json)?\s*(.*?)```", text, re.S)
    return (m.group(1) if m else text).strip()

def parse_partial_json(s):
    """Close any open strings/brackets so a JSON prefix parses (what streaming JSON parsers do)."""
    stack, in_str, esc = [], False, False
    for ch in s:
        if in_str:
            if esc: esc = False
            elif ch == "\\": esc = True
            elif ch == '"': in_str = False
        elif ch == '"': in_str = True
        elif ch in "{[": stack.append("}" if ch == "{" else "]")
        elif ch in "}]" and stack: stack.pop()
    fixed = s + ('"' if in_str else "")
    for _ in range(3):
        try:
            return json.loads(fixed + "".join(reversed(stack)))
        except json.JSONDecodeError:
            fixed = fixed.rstrip().rstrip(",").rstrip(":")
            fixed = re.sub(r',?\s*"[^"]*"$', "", fixed) if fixed.endswith('"') and not in_str else fixed
    return None

class JsonOutputParser(BaseOutputParser):
    def __init__(self, schema=None):
        self.schema = schema
    def parse(self, text):
        try:
            return json.loads(_strip_fences(text))
        except json.JSONDecodeError as e:
            raise OutputParserException(f"Invalid json output: {text!r}") from e
    def transform(self, chunks, config=None):
        buf, last = "", None
        for c in chunks:
            buf += c.text if isinstance(c, BaseMessage) else c
            cur = parse_partial_json(_strip_fences(buf) if "```" in buf and buf.count("```") >= 2 else buf.lstrip("`json\n"))
            if cur not in (None, {}, []) and cur != last:
                last = copy.deepcopy(cur)
                yield cur

def schema_from_dataclass(cls):
    props, req = {}, []
    hints = typing.get_type_hints(cls, include_extras=True)
    for f in fields(cls):
        props[f.name] = _type_schema(hints[f.name])
        if f.metadata.get("description"):
            props[f.name]["description"] = f.metadata["description"]
        if f.default is f.default_factory is __import__("dataclasses").MISSING:
            req.append(f.name)
    return {"title": cls.__name__, "description": (cls.__doc__ or "").strip(), "type": "object",
            "properties": props, "required": req}

def _validate(cls, data):
    if not isinstance(data, dict):
        raise OutputParserException(f"expected an object, got {data!r}")
    hints = typing.get_type_hints(cls)
    for f in fields(cls):
        if f.name not in data:
            if f.default is f.default_factory is __import__("dataclasses").MISSING:
                raise OutputParserException(f"{cls.__name__}.{f.name}: field required")
            continue
        t = hints[f.name]
        base = typing.get_origin(t) or t
        if base is typing.Literal:
            if data[f.name] not in typing.get_args(t):
                raise OutputParserException(f"{cls.__name__}.{f.name}: must be one of {list(typing.get_args(t))}")
        elif base in (int, float, str, bool, list, dict) and not isinstance(data[f.name], base):
            if base is float and isinstance(data[f.name], int):
                continue
            raise OutputParserException(f"{cls.__name__}.{f.name}: expected {base.__name__}, got {data[f.name]!r}")
    return cls(**{k: v for k, v in data.items() if k in {f.name for f in fields(cls)}})

class PydanticOutputParser(BaseOutputParser):
    """Here schemas are dataclasses (Pyodide cell has no pydantic); real one takes a pydantic BaseModel."""
    def __init__(self, pydantic_object):
        self.pydantic_object = pydantic_object
    def get_format_instructions(self):
        return "Return a JSON object matching this schema:\n" + json.dumps(schema_from_dataclass(self.pydantic_object)["properties"])
    def parse(self, text):
        try:
            data = json.loads(_strip_fences(text))
        except json.JSONDecodeError as e:
            raise OutputParserException(f"Invalid json output: {text!r}") from e
        return _validate(self.pydantic_object, data)

# ---------------- tools ----------------
class ToolException(Exception):
    pass

def _type_schema(t):
    origin, args = typing.get_origin(t), typing.get_args(t)
    if origin is typing.Annotated:
        s = _type_schema(args[0])
        if len(args) > 1 and isinstance(args[1], str):
            s["description"] = args[1]
        return s
    if origin is typing.Union:
        non_none = [a for a in args if a is not type(None)]
        return _type_schema(non_none[0]) if len(non_none) == 1 else {"anyOf": [_type_schema(a) for a in non_none]}
    if origin is typing.Literal:
        return {"type": "string", "enum": list(args)}
    if origin in (list, typing.List):
        return {"type": "array", "items": _type_schema(args[0]) if args else {}}
    if origin in (dict, typing.Dict):
        return {"type": "object"}
    if is_dataclass(t):
        s = schema_from_dataclass(t); s.pop("title"); s.pop("description"); return s
    return {"type": {int: "integer", float: "number", str: "string", bool: "boolean"}.get(t, "string")}

class ToolRuntime:
    """Injected into a tool parameter annotated ToolRuntime (hidden from the model's schema)."""
    def __init__(self, context=None, store=None, state=None, tool_call_id=None):
        self.context, self.store, self.state, self.tool_call_id = context, store, state, tool_call_id
    def __class_getitem__(cls, item):
        return cls

class StructuredTool(Runnable):
    run_type = "tool"
    runtime_arg = None
    def __init__(self, func, name, description, args_schema, return_direct=False, handle_tool_error=False):
        self.func, self.name, self.description = func, name, description
        self.args_schema, self.return_direct, self.handle_tool_error = args_schema, return_direct, handle_tool_error
    @property
    def args(self):
        return self.args_schema["properties"]
    def _check(self, args):
        for k in self.args_schema.get("required", []):
            if k not in args:
                raise ToolException(f"missing required argument {k!r}")
        for k, v in args.items():
            if k not in self.args:
                raise ToolException(f"unexpected argument {k!r}")
            ty = self.args[k].get("type")
            py = {"integer": int, "number": (int, float), "string": str, "boolean": bool, "array": list}.get(ty)
            if py and (not isinstance(v, py) or (ty in ("integer", "number") and isinstance(v, bool))):
                raise ToolException(f"argument {k!r} should be {ty}, got {v!r}")
            if "enum" in self.args[k] and v not in self.args[k]["enum"]:
                raise ToolException(f"argument {k!r} must be one of {self.args[k]['enum']}")
    def invoke(self, input, config=None):
        if isinstance(input, dict) and input.get("type") == "tool_call":
            try:
                out = super().invoke(input["args"], config)
                return ToolMessage(str(out), tool_call_id=input["id"], name=self.name)
            except ToolException as e:
                if not self.handle_tool_error:
                    raise
                return ToolMessage(f"Error: {e}", tool_call_id=input["id"], name=self.name, status="error")
        return super().invoke(input, config)
    def _invoke(self, input, config):
        if isinstance(input, str):
            input = {next(iter(self.args)): input}
        self._check(input)
        if self.runtime_arg:
            input = {**input, self.runtime_arg: config.get("_tool_runtime") or ToolRuntime()}
        return self.func(**input)

def tool(func=None, *, name=None, return_direct=False, handle_tool_error=False):
    """@tool: name from the function, description from the docstring, JSON schema from type hints."""
    def wrap(f):
        hints = typing.get_type_hints(f, include_extras=True)
        props, req, rt = {}, [], None
        for p in inspect.signature(f).parameters.values():
            if hints.get(p.name) is ToolRuntime:
                rt = p.name                       # injected, never shown to the model
                continue
            s = _type_schema(hints.get(p.name, str))
            if p.default is inspect.Parameter.empty:
                req.append(p.name)
            else:
                s["default"] = p.default
            props[p.name] = s
        doc = inspect.getdoc(f) or ""
        t = StructuredTool(f, name or f.__name__, doc, {"type": "object", "properties": props, "required": req},
                           return_direct, handle_tool_error)
        t.runtime_arg = rt
        return t
    if isinstance(func, str):
        name = func
        return wrap
    return wrap(func) if func else wrap

def convert_to_openai_tool(t):
    if isinstance(t, StructuredTool):
        return {"type": "function", "function": {"name": t.name, "description": t.description, "parameters": t.args_schema}}
    s = schema_from_dataclass(t)
    return {"type": "function", "function": {"name": s.pop("title"), "description": s.pop("description"), "parameters": s}}

# ---------------- caching / rate limiting ----------------
class InMemoryCache:
    def __init__(self):
        self.store, self.hits = {}, 0
    def lookup(self, key):
        if key in self.store:
            self.hits += 1
        return self.store.get(key)
    def update(self, key, value):
        self.store[key] = value

_GLOBAL_CACHE = [None]
def set_llm_cache(c):
    _GLOBAL_CACHE[0] = c

class VirtualClock:
    t = 0.0

class InMemoryRateLimiter:
    """Token bucket. Real one sleeps; here a virtual clock advances so cells stay instant."""
    def __init__(self, requests_per_second=1.0, check_every_n_seconds=0.1, max_bucket_size=1):
        self.rate, self.step, self.max = requests_per_second, check_every_n_seconds, max_bucket_size
        self.tokens, self.last = 0.0, VirtualClock.t
    def acquire(self):
        while True:
            now = VirtualClock.t
            self.tokens = min(self.max, self.tokens + (now - self.last) * self.rate)
            self.last = now
            if self.tokens >= 1:
                self.tokens -= 1
                return True
            VirtualClock.t = round(VirtualClock.t + self.step, 6)

class RateLimitError(Exception):
    pass

# ---------------- fake chat model ----------------
def ToolCall(name, args, id):
    return {"name": name, "args": args, "id": id, "type": "tool_call"}

class FakeChatModel(Runnable):
    """Deterministic chat model. `responses` is a list of str | AIMessage | callable(messages, tools)->AIMessage,
    consumed in order (the last one repeats). `fail_first` raises RateLimitError that many times."""
    run_type = "llm"
    def __init__(self, responses=("ok",), model="fake-model", fail_first=0, error=RateLimitError,
                 tools=None, rate_limiter=None, cache=None, tool_choice=None, temperature=0.0):
        self.responses, self.model, self.fail_first, self.error = list(responses), model, fail_first, error
        self.tools, self.rate_limiter, self.cache = tools or [], rate_limiter, cache
        self.tool_choice, self.temperature = tool_choice, temperature
        self.calls, self._i = [], [0]
        self.name = model
    def get_name(self):
        return self.model
    def bind_tools(self, tools, tool_choice=None, parallel_tool_calls=None):
        m = copy.copy(self)
        m.tools, m.tool_choice = [t if isinstance(t, StructuredTool) else t for t in tools], tool_choice
        return m
    def with_structured_output(self, schema, method="function_calling", include_raw=False):
        name = schema.__name__ if not isinstance(schema, dict) else schema["title"]
        bound = self.bind_tools([schema], tool_choice=name)
        def parse(msg):
            if include_raw:                      # real: parse errors are captured, not raised
                try:
                    return {"raw": msg, "parsed": parse_only(msg), "parsing_error": None}
                except Exception as e:
                    return {"raw": msg, "parsed": None, "parsing_error": e}
            return parse_only(msg)
        def parse_only(msg):
            if method == "json_mode":
                data = json.loads(msg.text)
            else:
                if not msg.tool_calls:
                    raise OutputParserException("model did not call the schema tool")
                data = msg.tool_calls[0]["args"]
            return data if isinstance(schema, dict) else _validate(schema, data)
        return bound | RunnableLambda(parse, name="parse_structured")
    def _messages(self, input):
        if isinstance(input, (StringPromptValue, ChatPromptValue)):
            return input.to_messages()
        if isinstance(input, str):
            return [HumanMessage(input)]
        return [_to_message(m) for m in input]
    def _generate(self, msgs, config):
        cache = self.cache if self.cache is not None else _GLOBAL_CACHE[0]
        key = (self.model, tuple((m.type, m.text) for m in msgs), tuple(t.name if hasattr(t, 'name') else t.__name__ for t in self.tools))
        if cache is not False and cache is not None:
            hit = cache.lookup(key)
            if hit is not None:
                return hit
        if self.rate_limiter:
            self.rate_limiter.acquire()
        self.calls.append(msgs)
        if self.fail_first > 0:
            self.fail_first -= 1
            raise self.error("429 Too Many Requests")
        r = self.responses[min(self._i[0], len(self.responses) - 1)]
        self._i[0] += 1
        if callable(r) and not isinstance(r, BaseMessage):
            r = r(msgs, self.tools)
        msg = r if isinstance(r, AIMessage) else AIMessage(r)
        msg = AIMessage(msg.content, tool_calls=msg.tool_calls, id=f"run-{len(self.calls)}",
                        usage_metadata={"input_tokens": sum(count_tokens(m.text) for m in msgs),
                                        "output_tokens": count_tokens(msg.text),
                                        "total_tokens": sum(count_tokens(m.text) for m in msgs) + count_tokens(msg.text)},
                        response_metadata={"model_name": self.model, "finish_reason": "tool_calls" if msg.tool_calls else "stop"})
        if cache:
            cache.update(key, msg)
        return msg
    def invoke(self, input, config=None, **kwargs):
        return super().invoke(input, config)
    def _invoke(self, input, config):
        msg = self._generate(self._messages(input), config)
        config["_run"].tokens = msg.usage_metadata["total_tokens"] if msg.usage_metadata else 0
        return msg
    def transform(self, chunks, config=None):
        inp = None
        for c in chunks:
            inp = c
        cfg = _cfg(config)
        run = Run(self.model, "llm", inp, parent=cfg.get("_run"))
        for h in cfg["callbacks"]:
            h.on_start(run)
        msg = self._generate(self._messages(inp), cfg)
        pieces = re.findall(r"\S+\s*", msg.text) or [""]
        for i, p in enumerate(pieces):
            ch = AIMessageChunk(p, tool_calls=msg.tool_calls if i == len(pieces) - 1 else [])
            for h in cfg["callbacks"]:
                h.on_token(run, ch)
            yield ch
        run.outputs, run.tokens = msg, msg.usage_metadata["total_tokens"]
        for h in cfg["callbacks"]:
            h.on_end(run)

PROVIDERS = {"openai": "ChatOpenAI", "anthropic": "ChatAnthropic", "google_genai": "ChatGoogleGenerativeAI",
             "ollama": "ChatOllama", "bedrock_converse": "ChatBedrockConverse", "groq": "ChatGroq"}
def init_chat_model(model, model_provider=None, **kw):
    if model_provider is None and ":" in model:
        model_provider, model = model.split(":", 1)
    if model_provider is None:
        model_provider = "openai" if model.startswith(("gpt", "o1", "o3", "o4")) else "anthropic" if model.startswith("claude") else None
    if model_provider not in PROVIDERS:
        raise ValueError(f"Unable to infer model provider for {model=}")
    m = FakeChatModel(kw.pop("responses", ["ok"]), model=model, **kw)
    m.provider_class = PROVIDERS[model_provider]
    return m

# ---------------- documents, splitters, embeddings, vector stores ----------------
class Document:
    def __init__(self, page_content, metadata=None, id=None):
        self.page_content, self.metadata, self.id = page_content, metadata or {}, id
    def __repr__(self):
        return f"Document(metadata={self.metadata}, page_content={self.page_content!r})"

class TextLoader:
    """Loads from an in-memory dict {path: text} (no file system in the browser)."""
    def __init__(self, path, files):
        self.path, self.files = path, files
    def load(self):
        return [Document(self.files[self.path], {"source": self.path})]
    def lazy_load(self):
        yield from self.load()

class RecursiveCharacterTextSplitter:
    def __init__(self, chunk_size=4000, chunk_overlap=200, separators=None, add_start_index=False):
        if chunk_overlap > chunk_size:
            raise ValueError("chunk_overlap must be smaller than chunk_size")
        self.size, self.overlap = chunk_size, chunk_overlap
        self.separators = separators or ["\n\n", "\n", " ", ""]
        self.add_start_index = add_start_index
    def _merge(self, splits, sep):
        docs, cur, total = [], [], 0
        for s in splits:
            l = len(s)
            if total + l + (len(sep) if cur else 0) > self.size and cur:
                docs.append(sep.join(cur))
                while total > self.overlap or (total + l + (len(sep) if cur else 0) > self.size and total > 0):
                    total -= len(cur[0]) + (len(sep) if len(cur) > 1 else 0)
                    cur.pop(0)
            cur.append(s)
            total += l + (len(sep) if len(cur) > 1 else 0)
        if cur:
            docs.append(sep.join(cur))
        return [d.strip() for d in docs if d.strip()]
    def _split(self, text, seps):
        sep, rest = seps[-1], []
        for i, s in enumerate(seps):
            if s == "" or s in text:
                sep, rest = s, seps[i + 1:]
                break
        splits = text.split(sep) if sep else list(text)
        out, good = [], []
        for s in splits:
            if len(s) <= self.size:
                good.append(s)
            else:
                if good:
                    out.extend(self._merge(good, sep)); good = []
                out.extend(self._split(s, rest) if rest else [s])
        if good:
            out.extend(self._merge(good, sep))
        return out
    def split_text(self, text):
        return self._split(text, self.separators)
    def split_documents(self, docs):
        out = []
        for d in docs:
            pos = 0
            for chunk in self.split_text(d.page_content):
                md = dict(d.metadata)
                if self.add_start_index:
                    idx = d.page_content.find(chunk, max(0, pos - self.overlap))
                    md["start_index"] = idx
                    pos = idx + 1
                out.append(Document(chunk, md))
        return out

def _tokens(text):
    return re.findall(r"[a-z0-9]+", text.lower())

class FakeEmbeddings:
    """Deterministic bag-of-words embedding: each word is hashed (stable, not Python's hash) into `size` (1024) buckets."""
    def __init__(self, size=1024):
        self.size = size
    def _vec(self, text):
        v = [0.0] * self.size
        for w in _tokens(text):
            w = w[:-1] if w.endswith("s") and len(w) > 3 else w
            h = 0
            for ch in w:
                h = (h * 31 + ord(ch)) % 1000003
            v[h % self.size] += 1.0
        n = math.sqrt(sum(x * x for x in v)) or 1.0
        return [x / n for x in v]
    def embed_documents(self, texts):
        return [self._vec(t) for t in texts]
    def embed_query(self, text):
        return self._vec(text)

def cosine(a, b):
    return sum(x * y for x, y in zip(a, b))

class VectorStoreRetriever(Runnable):
    run_type = "retriever"
    def __init__(self, store, search_type="similarity", search_kwargs=None):
        self.store, self.search_type, self.kw = store, search_type, search_kwargs or {}
    def get_name(self):
        return "VectorStoreRetriever"
    def _invoke(self, query, config):
        if self.search_type == "mmr":
            return self.store.max_marginal_relevance_search(query, **self.kw)
        if self.search_type == "similarity_score_threshold":
            th = self.kw.get("score_threshold", 0.0)
            return [d for d, s in self.store.similarity_search_with_score(query, self.kw.get("k", 4)) if s >= th]
        return self.store.similarity_search(query, **self.kw)

class InMemoryVectorStore:
    def __init__(self, embedding):
        self.embedding, self.docs = embedding, []
    def add_documents(self, documents, ids=None):
        vecs = self.embedding.embed_documents([d.page_content for d in documents])
        ids = ids or [d.id or f"doc{len(self.docs) + i}" for i, d in enumerate(documents)]
        for d, v, i in zip(documents, vecs, ids):
            self.docs.append((Document(d.page_content, d.metadata, i), v))
        return ids
    @classmethod
    def from_documents(cls, documents, embedding):
        s = cls(embedding); s.add_documents(documents); return s
    @classmethod
    def from_texts(cls, texts, embedding, metadatas=None):
        return cls.from_documents([Document(t, (metadatas or [{}] * len(texts))[i]) for i, t in enumerate(texts)], embedding)
    def similarity_search_with_score(self, query, k=4, filter=None):
        q = self.embedding.embed_query(query)
        cands = [(d, round(cosine(q, v), 4)) for d, v in self.docs if not filter or filter(d)]
        return sorted(cands, key=lambda p: -p[1])[:k]
    def similarity_search(self, query, k=4, filter=None):
        return [d for d, _ in self.similarity_search_with_score(query, k, filter)]
    def max_marginal_relevance_search(self, query, k=4, fetch_k=20, lambda_mult=0.5):
        q = self.embedding.embed_query(query)
        pool = sorted(self.docs, key=lambda p: -cosine(q, p[1]))[:fetch_k]
        chosen = []
        while pool and len(chosen) < k:
            best = max(pool, key=lambda p: lambda_mult * cosine(q, p[1]) - (1 - lambda_mult) * max([cosine(p[1], c[1]) for c in chosen] or [0]))
            chosen.append(best); pool.remove(best)
        return [d for d, _ in chosen]
    def as_retriever(self, search_type="similarity", search_kwargs=None):
        return VectorStoreRetriever(self, search_type, search_kwargs)

# ---------------- chat history (legacy) ----------------
class InMemoryChatMessageHistory:
    def __init__(self):
        self.messages = []
    def add_messages(self, msgs):
        self.messages.extend(msgs)

class RunnableWithMessageHistory(Runnable):
    def __init__(self, runnable, get_session_history, input_messages_key, history_messages_key):
        self.r, self.get, self.ik, self.hk = runnable, get_session_history, input_messages_key, history_messages_key
    def _invoke(self, input, config):
        sid = config["configurable"]["session_id"]
        hist = self.get(sid)
        out = self.r.invoke({**input, self.hk: list(hist.messages)}, config)
        hist.add_messages([HumanMessage(input[self.ik]), out if isinstance(out, BaseMessage) else AIMessage(str(out))])
        return out

# ---------------- agents (create_agent on a tiny graph loop) ----------------
class Command:
    def __init__(self, resume=None):
        self.resume = resume

class InMemorySaver:
    def __init__(self):
        self.threads = {}

class _Item:
    def __init__(self, namespace, key, value):
        self.namespace, self.key, self.value = namespace, key, value

class InMemoryStore:
    """LangGraph-style long-term store: put/get/search by namespace tuple and key."""
    def __init__(self):
        self.data = {}
    def put(self, namespace, key, value):
        self.data[(tuple(namespace), key)] = _Item(tuple(namespace), key, value)
    def get(self, namespace, key):
        return self.data.get((tuple(namespace), key))
    def search(self, namespace):
        return [v for (ns, _), v in sorted(self.data.items(), key=lambda kv: kv[0][1]) if ns == tuple(namespace)]

class AgentMiddleware:
    def before_model(self, state, runtime): return None
    def after_model(self, state, runtime): return None
    def wrap_model_call(self, request, handler): return handler(request)
    def wrap_tool_call(self, call, handler): return handler(call)

class Runtime:
    def __init__(self, context=None, store=None):
        self.context, self.store = context, store

class ModelRequest:
    def __init__(self, model, messages, system_prompt, tools, state, runtime=None):
        self.model, self.messages, self.system_prompt, self.tools, self.state = model, messages, system_prompt, tools, state
        self.runtime = runtime or Runtime()
    def override(self, **kw):
        r = copy.copy(self)
        for k, v in kw.items():
            setattr(r, k, v)
        return r

def _model_messages(req):
    return ([SystemMessage(req.system_prompt)] if req.system_prompt else []) + req.messages

class SummarizationMiddleware(AgentMiddleware):
    def __init__(self, model, trigger=("messages", 6), keep=("messages", 2)):
        self.model, self.trigger, self.keep = model, trigger, keep
    def before_model(self, state, runtime):
        msgs = state["messages"]
        if len(msgs) < self.trigger[1]:
            return None
        old, recent = msgs[:-self.keep[1]], msgs[-self.keep[1]:]
        while recent and recent[0].type == "tool":       # never orphan a ToolMessage from its AIMessage
            old, recent = old + recent[:1], recent[1:]
        summary = self.model.invoke([HumanMessage("Summarize:\n" + "\n".join(m.pretty() for m in old))]).text
        return {"messages": [HumanMessage(f"Summary of earlier conversation: {summary}")] + recent, "_replace": True}

class ModelCallLimitMiddleware(AgentMiddleware):
    def __init__(self, run_limit=5, exit_behavior="end"):
        self.run_limit, self.exit_behavior = run_limit, exit_behavior
    def before_model(self, state, runtime):
        if runtime["model_calls"] >= self.run_limit:
            if self.exit_behavior == "error":
                raise RuntimeError(f"model call limit {self.run_limit} exceeded")
            return {"messages": [AIMessage("Model call limit reached.")], "_jump_to": "end"}

EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")
class PIIMiddleware(AgentMiddleware):
    def __init__(self, pii_type="email", strategy="redact", detector=None, apply_to_input=True):
        self.pii_type, self.strategy = pii_type, strategy
        self.rx = re.compile(detector) if isinstance(detector, str) else (detector or EMAIL)
    def _fix(self, text):
        if self.strategy == "block" and self.rx.search(text):
            raise ValueError(f"{self.pii_type} detected in input")
        if self.strategy == "mask":          # same formats as langchain's _apply_mask_strategy
            def mask(m):
                v = m.group()
                if self.pii_type == "email" and v.count("@") == 1:
                    local, dom = v.split("@"); parts = dom.split(".")
                    return f"{local}@****.{parts[-1]}" if len(parts) > 1 else f"{local}@****"
                return f"****{v[-4:]}" if len(v) > 4 else "****"
            return self.rx.sub(mask, text)
        if self.strategy == "hash":          # deterministic pseudonym: first 8 hex chars of sha256
            import hashlib
            return self.rx.sub(lambda m: f"<{self.pii_type}_hash:{hashlib.sha256(m.group().encode()).hexdigest()[:8]}>", text)
        return self.rx.sub(f"[REDACTED_{self.pii_type.upper()}]", text)
    def before_model(self, state, runtime):
        msgs = [HumanMessage(self._fix(m.text)) if m.type == "human" else m for m in state["messages"]]
        return {"messages": msgs, "_replace": True}

class HumanInTheLoopMiddleware(AgentMiddleware):
    def __init__(self, interrupt_on):
        self.interrupt_on = interrupt_on

class ModelFallbackMiddleware(AgentMiddleware):
    def __init__(self, *models):
        self.models = models
    def wrap_model_call(self, request, handler):
        try:
            return handler(request)
        except Exception:
            for m in self.models:
                try:
                    return handler(request.override(model=m))
                except Exception:
                    continue
            raise

def before_model(fn):
    m = AgentMiddleware(); m.before_model = fn; m.name = fn.__name__; return m
def wrap_model_call(fn):
    m = AgentMiddleware(); m.wrap_model_call = fn; m.name = fn.__name__; return m
def wrap_tool_call(fn):
    m = AgentMiddleware(); m.wrap_tool_call = fn; m.name = fn.__name__; return m
def dynamic_prompt(fn):
    """@dynamic_prompt: fn(request) -> system prompt string, computed on every model call."""
    return wrap_model_call(lambda request, handler: handler(request.override(system_prompt=fn(request))))

class CompiledAgent(Runnable):
    """What create_agent returns: in real LangChain a compiled LangGraph StateGraph (model node <-> tools node)."""
    name = "agent"
    def __init__(self, model, tools, system_prompt, middleware, response_format, checkpointer, max_steps=10,
                 context_schema=None, store=None):
        self.context_schema, self.store = context_schema, store
        self.model, self.tools = model, {t.name: t for t in tools}
        self.system_prompt, self.middleware = system_prompt, middleware
        self.response_format, self.checkpointer, self.max_steps = response_format, checkpointer, max_steps
    def _call_model(self, state, config):
        tools = list(self.tools.values()) + ([self.response_format] if self.response_format else [])
        def base(req):
            m = req.model.bind_tools(req.tools) if req.tools else req.model
            return m.invoke(_model_messages(req), config)
        handler = base
        for mw in reversed(self.middleware):
            handler = (lambda mw, nxt: (lambda req: mw.wrap_model_call(req, nxt)))(mw, handler)
        return handler(ModelRequest(self.model, state["messages"], self.system_prompt, tools, state,
                                    Runtime(config.get("_context"), self.store)))
    def _apply(self, state, upd):
        if not upd:
            return None
        if upd.get("_replace"):
            state["messages"] = list(upd["messages"])
        else:
            state["messages"] += upd.get("messages", [])
        return upd.get("_jump_to")
    def _run_tools(self, state, calls, config):
        for tc in calls:
            if tc["name"] not in self.tools:
                state["messages"].append(ToolMessage(f"Error: unknown tool {tc['name']}", tool_call_id=tc["id"], status="error"))
                continue
            t = self.tools[tc["name"]]
            tcfg = {**config, "_tool_runtime": ToolRuntime(config.get("_context"), self.store, state, tc["id"])}
            def base(call, t=t, tcfg=tcfg):
                try:
                    return t.invoke(call, tcfg)
                except Exception as e:           # create_agent's ToolNode returns errors to the model
                    return ToolMessage(f"Error: {e}", tool_call_id=call["id"], name=t.name, status="error")
            h = base
            for mw in reversed(self.middleware):
                h = (lambda mw, nxt: (lambda c: mw.wrap_tool_call(c, nxt)))(mw, h)
            state["messages"].append(h(tc))
    def invoke(self, input, config=None, context=None):
        if context is not None:                  # real: agent.invoke(input, config, context=Context(...))
            config = {**(config or {}), "_context": context}
        return super().invoke(input, config)
    def _invoke(self, input, config):
        tid = config["configurable"].get("thread_id")
        saved = self.checkpointer.threads.get(tid) if (self.checkpointer and tid) else None
        runtime = {"model_calls": 0}
        if isinstance(input, Command):
            state = saved
            pending, review = state.pop("__pending__"), state.pop("__review__")
            decisions = dict(zip([tc["id"] for tc in review], input.resume["decisions"]))
            if len(decisions) != len(review):
                raise ValueError("one decision per action request, in order")
            calls = []
            for tc in pending:
                d = decisions.get(tc["id"], {"type": "approve"})   # calls not under review run as-is
                if d["type"] == "approve":
                    calls.append(tc)
                elif d["type"] == "edit":
                    calls.append({**tc, "name": d["edited_action"].get("name", tc["name"]), "args": d["edited_action"]["args"]})
                else:
                    state["messages"].append(ToolMessage(d.get("message", "rejected by human"), tool_call_id=tc["id"], status="error"))
            self._run_tools(state, calls, config)
        else:
            state = {"messages": list(saved["messages"]) if saved else []}
            state["messages"] += [_to_message(m) for m in input["messages"]]
        for _ in range(self.max_steps):
            jump = None
            for mw in self.middleware:
                jump = self._apply(state, mw.before_model(state, runtime)) or jump
            if jump == "end":
                break
            runtime["model_calls"] += 1
            ai = self._call_model(state, config)
            state["messages"].append(ai)
            for mw in self.middleware:
                self._apply(state, mw.after_model(state, runtime))
            if not ai.tool_calls:
                break
            if self.response_format and ai.tool_calls[0]["name"] == self.response_format.__name__:
                state["structured_response"] = _validate(self.response_format, ai.tool_calls[0]["args"])
                break
            hitl = [mw for mw in self.middleware if isinstance(mw, HumanInTheLoopMiddleware)]
            needs = [tc for tc in ai.tool_calls if hitl and hitl[0].interrupt_on.get(tc["name"])]
            if needs:
                state["__pending__"], state["__review__"] = ai.tool_calls, needs
                if self.checkpointer and tid:
                    self.checkpointer.threads[tid] = state
                # real: a list of langgraph Interrupt objects whose .value is this dict (review_configs omitted here)
                return {"messages": state["messages"], "__interrupt__": [{"action_requests": [{"name": tc["name"], "args": tc["args"]} for tc in needs]}]}
            self._run_tools(state, ai.tool_calls, config)
        if self.checkpointer and tid:
            self.checkpointer.threads[tid] = state
        return state

def create_agent(model, tools=(), system_prompt=None, middleware=(), response_format=None, checkpointer=None,
                 context_schema=None, store=None):
    if isinstance(model, str):
        model = init_chat_model(model)
    return CompiledAgent(model, list(tools), system_prompt, list(middleware), response_format, checkpointer,
                         context_schema=context_schema, store=store)

# ---------------- LangSmith-like evaluation ----------------
class Example:
    def __init__(self, inputs, outputs, id):
        self.inputs, self.outputs, self.id = inputs, outputs, id

class Client:
    """In-memory stand-in for langsmith.Client."""
    def __init__(self):
        self.datasets, self.experiments, self.prompts = {}, {}, {}
    def create_dataset(self, dataset_name, description=""):
        self.datasets[dataset_name] = []
        return dataset_name
    def create_examples(self, dataset_name, examples):
        ds = self.datasets[dataset_name]
        for e in examples:
            ds.append(Example(e["inputs"], e.get("outputs", {}), f"ex{len(ds) + 1}"))
    def push_prompt(self, name, object):
        self.prompts.setdefault(name, []).append(object)
        return f"{name}:v{len(self.prompts[name])}"
    def pull_prompt(self, ref):
        name, _, ver = ref.partition(":")
        versions = self.prompts[name]
        return versions[int(ver[1:]) - 1] if ver else versions[-1]
    def evaluate(self, target, data, evaluators, experiment_prefix="exp"):
        rows = []
        for ex in self.datasets[data]:
            try:
                out = target(ex.inputs)
                err = None
            except Exception as e:
                out, err = {}, f"{type(e).__name__}: {e}"
            scores = {}
            for ev in evaluators:
                r = ev(inputs=ex.inputs, outputs=out, reference_outputs=ex.outputs) if not err else 0
                if isinstance(r, dict):
                    scores[r["key"]] = r["score"]
                else:
                    scores[ev.__name__] = float(r)
            rows.append({"example": ex.id, "outputs": out, "error": err, "scores": scores})
        name = f"{experiment_prefix}-{len(self.experiments) + 1}"
        self.experiments[name] = rows
        return ExperimentResults(name, rows)

class ExperimentResults:
    def __init__(self, name, rows):
        self.name, self.rows = name, rows
    def summary(self):
        keys = sorted({k for r in self.rows for k in r["scores"]})
        return {k: round(sum(r["scores"].get(k, 0) for r in self.rows) / len(self.rows), 4) for k in keys}

def traceable(fn=None, *, name=None, run_type="chain"):
    """@traceable: wraps any function as a traced run (here: a RunnableLambda with a name)."""
    def wrap(f):
        r = RunnableLambda(f, name=name or f.__name__)
        r.run_type = run_type
        return r
    return wrap(fn) if fn else wrap

def format_docs(docs):
    return "\n\n".join(f"[{d.metadata.get('source', d.id)}] {d.page_content}" for d in docs)
