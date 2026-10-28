# minigraph: a from-scratch, single-threaded model of LangGraph 1.x (StateGraph + Pregel loop).
# Simplifications: sync only, messages are tiny classes, checkpoint ids are counters, no ttl clock.
import copy, inspect, operator, dataclasses, typing
from typing import Annotated, TypedDict, Literal, Any, get_type_hints

START, END = "__start__", "__end__"

class InvalidUpdateError(Exception): pass
class GraphRecursionError(RecursionError): pass
class GraphInterrupt(Exception): pass
class _ParentCommand(Exception):
    def __init__(self, cmd): self.cmd = cmd

# ---------- messages ----------
_mid = [0]
class BaseMessage:
    type = "base"
    def __init__(self, content="", id=None, **kw):
        self.content, self.id = content, id
        self.tool_calls = kw.get("tool_calls", [])
        self.tool_call_id = kw.get("tool_call_id")
        self.name = kw.get("name")
    def __repr__(self):
        extra = f" tool_calls={[t['name'] for t in self.tool_calls]}" if self.tool_calls else ""
        return f"{self.type}({self.content!r}{extra})"
class HumanMessage(BaseMessage): type = "human"
class AIMessage(BaseMessage): type = "ai"
class SystemMessage(BaseMessage): type = "system"
class ToolMessage(BaseMessage): type = "tool"
class RemoveMessage(BaseMessage): type = "remove"
REMOVE_ALL_MESSAGES = "__remove_all__"
_ROLE = {"user": HumanMessage, "human": HumanMessage, "assistant": AIMessage, "ai": AIMessage,
         "system": SystemMessage, "tool": ToolMessage}

def _coerce(m):
    if isinstance(m, BaseMessage): return m
    if isinstance(m, tuple): return _ROLE[m[0]](m[1])
    if isinstance(m, dict):
        d = dict(m); return _ROLE[d.pop("role")](d.pop("content", ""), **d)
    if isinstance(m, str): return HumanMessage(m)
    raise TypeError(f"cannot coerce {m!r} to a message")

def add_messages(left, right):
    """Merge by id: same id replaces, RemoveMessage deletes, new ids append."""
    left = [_coerce(m) for m in (left if isinstance(left, list) else [left])]
    right = [_coerce(m) for m in (right if isinstance(right, list) else [right])]
    for m in left + right:
        if m.id is None:
            _mid[0] += 1; m.id = f"m{_mid[0]}"
    for i, m in enumerate(right):
        if isinstance(m, RemoveMessage) and m.id == REMOVE_ALL_MESSAGES:
            return [x for x in right[i + 1:] if not isinstance(x, RemoveMessage)]
    merged, index = list(left), {m.id: i for i, m in enumerate(left)}
    removed = set()
    for m in right:
        if m.id in index:
            if isinstance(m, RemoveMessage): removed.add(m.id)
            else: merged[index[m.id]] = m
        elif isinstance(m, RemoveMessage):
            raise ValueError(f"Attempting to delete a message with an ID that doesn't exist ('{m.id}')")
        else:
            index[m.id] = len(merged); merged.append(m)
    return [m for m in merged if m.id not in removed]

class MessagesState(TypedDict):
    messages: Annotated[list, add_messages]

# ---------- types ----------
class Send:
    def __init__(self, node, arg): self.node, self.arg = node, arg
    def __repr__(self): return f"Send(node={self.node!r}, arg={self.arg!r})"
class Command:
    PARENT = "__parent__"
    def __class_getitem__(cls, item): return cls
    def __init__(self, update=None, goto=(), resume=None, graph=None):
        self.update, self.goto, self.resume, self.graph = update, goto, resume, graph
class Overwrite:
    def __init__(self, value): self.value = value
class Interrupt:
    def __init__(self, value, id): self.value, self.id = value, id
    def __repr__(self): return f"Interrupt(value={self.value!r}, id={self.id!r})"
class RetryPolicy:
    def __init__(self, max_attempts=3, retry_on=Exception):
        self.max_attempts, self.retry_on = max_attempts, retry_on
class CachePolicy:
    def __init__(self, key_func=None, ttl=None): self.key_func, self.ttl = key_func, ttl
class InMemoryCache:
    def __init__(self): self.data = {}
class RemainingSteps: pass
class Runtime:
    def __init__(self, context=None, store=None, stream_writer=None):
        self.context, self.store, self.stream_writer = context, store, stream_writer

# ---------- channels ----------
_MISSING = object()
class LastValue:
    def __init__(self, key): self.key, self.value = key, _MISSING
    def update(self, values):
        if not values: return False
        if len(values) > 1:
            raise InvalidUpdateError(f"At key '{self.key}': Can receive only one value per step. "
                                     "Use an Annotated key to handle multiple values.")
        v = values[0]; self.value = v.value if isinstance(v, Overwrite) else v; return True
class BinaryOperatorAggregate:
    def __init__(self, key, op, default):
        self.key, self.op, self.value = key, op, default
    def update(self, values):
        for v in values:
            if isinstance(v, Overwrite): self.value = v.value
            elif self.value is _MISSING: self.value = v
            else: self.value = self.op(self.value, v)
        return bool(values)

def _hints(schema):
    if schema is None: return {}
    return get_type_hints(schema, include_extras=True)

def _make_channel(key, hint):
    if typing.get_origin(hint) is Annotated:
        meta = [m for m in hint.__metadata__ if callable(m)]
        if meta:
            base = typing.get_origin(hint.__origin__) or hint.__origin__
            default = base() if base in (list, dict, set, int, float, str) else _MISSING
            return BinaryOperatorAggregate(key, meta[-1], default)
    return LastValue(key)

# ---------- store (long-term memory) ----------
class Item:
    def __init__(self, namespace, key, value, score=None):
        self.namespace, self.key, self.value, self.score = namespace, key, value, score
    def __repr__(self): return f"Item({self.namespace}, {self.key!r}, {self.value})"
def _bag(text):
    out = {}
    for w in str(text).lower().replace(",", " ").replace(".", " ").split():
        out[w] = out.get(w, 0) + 1
    return out
def _cos(a, b):
    num = sum(a[k] * b.get(k, 0) for k in a)
    den = (sum(v * v for v in a.values()) ** 0.5) * (sum(v * v for v in b.values()) ** 0.5)
    return num / den if den else 0.0
class InMemoryStore:
    """put/get/search/delete over (namespace tuple, key). 'Semantic' search = bag-of-words cosine."""
    def __init__(self): self.data = {}
    def put(self, namespace, key, value): self.data[(tuple(namespace), key)] = copy.deepcopy(value)
    def get(self, namespace, key):
        v = self.data.get((tuple(namespace), key))
        return None if v is None else Item(tuple(namespace), key, v)
    def delete(self, namespace, key): self.data.pop((tuple(namespace), key), None)
    def search(self, namespace_prefix, query=None, filter=None, limit=10):
        p = tuple(namespace_prefix); hits = []
        for (ns, k), v in self.data.items():
            if ns[:len(p)] != p: continue
            if filter and any(v.get(fk) != fv for fk, fv in filter.items()): continue
            s = round(_cos(_bag(query), _bag(" ".join(map(str, v.values())))), 4) if query else None
            hits.append(Item(ns, k, v, s))
        if query: hits.sort(key=lambda it: (-it.score, it.key))
        return hits[:limit]

# ---------- checkpointer ----------
class StateSnapshot(typing.NamedTuple):
    values: dict
    next: tuple
    config: dict
    metadata: dict
    parent_config: Any
    interrupts: tuple

class InMemorySaver:
    """thread_id -> list of checkpoints. Each checkpoint is a full deep copy (real savers store deltas/blobs)."""
    def __init__(self): self.threads, self.counter = {}, 0
    def put(self, thread_id, ckpt):
        self.counter += 1
        ckpt["id"] = f"ckpt-{self.counter:03d}"
        self.threads.setdefault(thread_id, []).append(copy.deepcopy(ckpt))
        return ckpt["id"]
    def get(self, thread_id, checkpoint_id=None):
        lst = self.threads.get(thread_id, [])
        if checkpoint_id is None: return copy.deepcopy(lst[-1]) if lst else None
        for c in lst:
            if c["id"] == checkpoint_id: return copy.deepcopy(c)
        raise ValueError(f"no checkpoint {checkpoint_id}")
    def patch(self, thread_id, checkpoint_id, **fields):
        """attach pending tasks/writes to an existing checkpoint (no new checkpoint, like real put_writes)"""
        for c in self.threads.get(thread_id, []):
            if c["id"] == checkpoint_id: c.update(copy.deepcopy(fields))
    def list(self, thread_id): return [copy.deepcopy(c) for c in reversed(self.threads.get(thread_id, []))]
MemorySaver = InMemorySaver

# ---------- runtime helpers ----------
_ctx = {"writer": None, "task": None, "messages": None}
def get_stream_writer():
    w = _ctx["writer"]; return w if w else (lambda chunk: None)

def interrupt(value):
    t = _ctx["task"]
    i = t["_icount"]; t["_icount"] += 1
    resumes = t.setdefault("resume", [])
    if i < len(resumes): return resumes[i]
    raise GraphInterrupt(Interrupt(value, f"{t['id']}#{i}"))

# ---------- graph builder ----------
class StateGraph:
    def __init__(self, state_schema, input_schema=None, output_schema=None, context_schema=None):
        self.schema, self.input_schema, self.output_schema = state_schema, input_schema, output_schema
        self.context_schema = context_schema
        self.nodes, self.edges, self.branches, self.joins = {}, [], {}, []
        self.hints = dict(_hints(input_schema)); self.hints.update(_hints(output_schema))
        self.hints.update(_hints(state_schema))
    def add_node(self, name, fn=None, *, input_schema=None, retry_policy=None, cache_policy=None, defer=False):
        if fn is None: fn, name = name, name.__name__
        if name in self.nodes: raise ValueError(f"Node `{name}` already present.")
        if isinstance(fn, CompiledStateGraph): fn = _subgraph_node(fn)
        if input_schema is None:
            params = list(inspect.signature(fn).parameters.values())
            ann = params[0].annotation if params else None
            if ann not in (None, inspect._empty) and isinstance(ann, type) and ann is not self.schema and \
                    (typing.is_typeddict(ann) or dataclasses.is_dataclass(ann)):
                input_schema = ann
        for k, h in _hints(input_schema).items(): self.hints.setdefault(k, h)
        self.nodes[name] = dict(fn=fn, input_schema=input_schema, retry=retry_policy, cache=cache_policy)
        return self
    def add_edge(self, src, dst):
        if isinstance(src, (list, tuple)): self.joins.append((tuple(src), dst))
        else: self.edges.append((src, dst))
        return self
    def add_conditional_edges(self, src, path, path_map=None):
        self.branches.setdefault(src, []).append((path, path_map)); return self
    def add_sequence(self, fns):
        prev = None
        for f in fns:
            self.add_node(f.__name__, f)
            if prev: self.add_edge(prev, f.__name__)
            prev = f.__name__
        return self
    def set_entry_point(self, n): return self.add_edge(START, n)
    def set_finish_point(self, n): return self.add_edge(n, END)
    def compile(self, checkpointer=None, store=None, cache=None, interrupt_before=(), interrupt_after=(), name=None):
        for s, d in self.edges:
            for n in (s, d):
                if n not in (START, END) and n not in self.nodes:
                    raise ValueError(f"Found edge to unknown node `{n}`")
        if not any(s == START for s, _ in self.edges) and START not in self.branches:
            raise ValueError("Graph must have an entrypoint: add at least one edge from START to another node")
        return CompiledStateGraph(self, checkpointer, store, cache, tuple(interrupt_before), tuple(interrupt_after), name)

def _subgraph_node(sub):
    def node(state, config):
        cfg = {k: v for k, v in config.items() if k != "configurable"}
        try:
            out = sub.invoke(state, cfg)
        except _ParentCommand as pc:
            return Command(update=pc.cmd.update, goto=pc.cmd.goto)
        keys = set(_hints(sub.builder.output_schema or sub.builder.schema))
        return {k: v for k, v in out.items() if k in keys}
    node.__name__ = sub.name or "subgraph"
    node._is_subgraph = True
    return node

def _as_dict(state):
    if dataclasses.is_dataclass(state) and not isinstance(state, type): return dataclasses.asdict(state)
    if hasattr(state, "model_dump"): return state.model_dump()
    return state

# ---------- compiled graph + Pregel loop ----------
class CompiledStateGraph:
    def __init__(self, b, checkpointer, store, cache, ib, ia, name):
        self.builder, self.checkpointer, self.store, self.cache = b, checkpointer, store, cache
        self.interrupt_before, self.interrupt_after, self.name = ib, ia, name

    # channels <-> plain dict
    def _channels(self, values):
        chans = {k: _make_channel(k, h) for k, h in self.builder.hints.items()
                 if h is not RemainingSteps}
        for k, v in (values or {}).items():
            if k in chans: chans[k].value = copy.deepcopy(v)
        return chans
    @staticmethod
    def _values(chans): return {k: c.value for k, c in chans.items() if c.value is not _MISSING}

    def _apply(self, chans, writes):
        by_key = {}
        for k, v in writes:
            if k not in chans: raise InvalidUpdateError(f"Unknown state key '{k}'")
            by_key.setdefault(k, []).append(v)
        for k in sorted(by_key, key=list(chans).index): chans[k].update(by_key[k])

    def _node_input(self, name, values, step, limit):
        node = self.builder.nodes[name]
        schema = node["input_schema"] or self.builder.schema
        hints = _hints(schema)
        d = {k: copy.deepcopy(v) for k, v in values.items() if k in hints}
        for k, h in hints.items():
            if h is RemainingSteps: d[k] = limit - step
        if dataclasses.is_dataclass(schema):
            return schema(**d)
        return d

    def _call(self, name, arg, config, runtime):
        node = self.builder.nodes[name]; fn = node["fn"]
        kwargs = {}
        for p in list(inspect.signature(fn).parameters)[1:]:
            if p == "config": kwargs[p] = config
            elif p == "store": kwargs[p] = self.store
            elif p == "runtime": kwargs[p] = runtime
            elif p == "writer": kwargs[p] = runtime.stream_writer
        cp = node["cache"]
        if cp and self.cache is not None:
            key = (name, cp.key_func(arg) if cp.key_func else repr(_as_dict(arg)))
            if key in self.cache.data: return copy.deepcopy(self.cache.data[key])
        rp = node["retry"]; attempts = rp.max_attempts if rp else 1
        for attempt in range(1, attempts + 1):
            try:
                out = fn(arg, **kwargs); break
            except (GraphInterrupt, _ParentCommand): raise
            except Exception as e:
                if not rp or attempt == attempts or not isinstance(e, rp.retry_on): raise
        if cp and self.cache is not None: self.cache.data[key] = copy.deepcopy(out)
        return out

    @staticmethod
    def _writes(name, out):
        """node return -> ([(key, value)], goto list)"""
        if out is None: return [], []
        if isinstance(out, Command):
            if out.graph == Command.PARENT: raise _ParentCommand(out)
            g = out.goto if isinstance(out.goto, (list, tuple)) else [out.goto]
            return list((_as_dict(out.update) or {}).items()), list(g)
        out = _as_dict(out)
        if not isinstance(out, dict):
            raise InvalidUpdateError(f"Expected dict, got {out!r} from node '{name}'")
        return list(out.items()), []

    def _route(self, src, chans_after, state_for_branch):
        nxt = [d for s, d in self.builder.edges if s == src]
        for path, pmap in self.builder.branches.get(src, []):
            r = path(state_for_branch)
            for x in (r if isinstance(r, list) else [r]):
                if isinstance(x, Send): nxt.append(x)
                else: nxt.append(pmap[x] if isinstance(pmap, dict) else x)
        return nxt

    def _tasks_from(self, targets, step):
        tasks, seen = [], set()
        for t in targets:
            if isinstance(t, Send):
                tasks.append(dict(name=t.node, arg=t.arg, send=True))
            elif t != END and t not in seen:
                seen.add(t); tasks.append(dict(name=t, arg=None, send=False))
        for i, t in enumerate(tasks): t["id"] = f"{step}:{t['name']}:{i}"
        return tasks

    def _patch(self, thread, cid, tasks):
        if self.checkpointer and thread is not None and cid is not None:
            self.checkpointer.patch(thread, cid, next=tasks)
    def _save(self, thread, ckpt):
        if self.checkpointer and thread is not None:
            return self.checkpointer.put(thread, ckpt)

    def invoke(self, input, config=None, context=None, stream_mode="values"):
        final, interrupts = None, []
        for chunk in self.stream(input, config, stream_mode=["values", "updates"], context=context):
            mode, data = chunk
            if mode == "values": final = data
            elif "__interrupt__" in data: interrupts.extend(data["__interrupt__"])
        out_keys = _hints(self.builder.output_schema) if self.builder.output_schema else None
        res = {k: v for k, v in (final or {}).items() if out_keys is None or k in out_keys}
        if interrupts: res["__interrupt__"] = interrupts
        return res

    def stream(self, input, config=None, stream_mode="updates", context=None):
        modes = [stream_mode] if isinstance(stream_mode, str) else list(stream_mode)
        multi = not isinstance(stream_mode, str)
        buf = []
        def emit(mode, data):
            if mode in modes: buf.append((mode, data) if multi else data)
        config = dict(config or {})
        conf = config.get("configurable", {})
        thread = conf.get("thread_id")
        limit = config.get("recursion_limit", 1000)
        if self.checkpointer and thread is None:
            raise ValueError("Checkpointer requires one or more of the following 'configurable' keys: thread_id")
        ck = self.checkpointer.get(thread, conf.get("checkpoint_id")) if (self.checkpointer and thread is not None) else None
        values = ck["values"] if ck else {}
        chans = self._channels(values)
        step = ck["step"] if ck else -2
        parent = ck["id"] if ck else None
        joins = ck["joins"] if ck else {}
        skip_before = False
        if isinstance(input, Command) and input.resume is not None:
            tasks = ck["next"]
            pend = [t for t in tasks if t.get("interrupt")]
            for t in pend:
                rv = input.resume
                if isinstance(rv, dict) and t["interrupt"] in rv: rv = rv[t["interrupt"]]
                t.setdefault("resume", []).append(rv)
                t["interrupt"] = None
            skip_before = True
        elif input is None:
            if not ck: raise ValueError("No checkpoint to resume from")
            tasks = ck["next"]; skip_before = True
        if input is None and len(tasks) == 1 and tasks[0]["name"] == START:
            input = ck["pending_input"]
        if input is not None and not (isinstance(input, Command) and input.resume is not None):
            raw = _as_dict(input)
            if isinstance(input, Command):
                raw = _as_dict(input.update) or {}
            step += 1
            parent = self._save(thread, dict(values=self._values(chans), next=[dict(name=START, arg=None, send=False, id="start")],
                                             step=step, parent=parent, joins=joins, pending_input=copy.deepcopy(raw),
                                             metadata={"source": "input", "step": step, "writes": None}))
            in_keys = _hints(self.builder.input_schema) if self.builder.input_schema else None
            writes = [(k, v) for k, v in raw.items() if in_keys is None or k in in_keys]
            self._apply(chans, writes)
            step += 1
            tasks = self._tasks_from(self._route(START, chans, self._values(chans)), step + 1)
            parent = self._save(thread, dict(values=self._values(chans), next=tasks, step=step, parent=parent,
                                             joins=joins, metadata={"source": "loop", "step": step, "writes": {START: raw}}))
        emit("values", copy.deepcopy(self._values(chans)))
        for x in buf: yield x
        buf.clear()
        runtime_store = self.store
        cs = self.builder.context_schema
        if isinstance(context, dict) and cs is not None and dataclasses.is_dataclass(cs):
            context = cs(**context)
        steps_run = 0
        while tasks:
            if steps_run >= limit:
                raise GraphRecursionError(f"Recursion limit of {limit} reached without hitting a stop condition. "
                                          "You can increase the limit by setting the `recursion_limit` config key.")
            if not skip_before and any(t["name"] in self.interrupt_before for t in tasks):
                self._patch(thread, parent, tasks)
                emit("updates", {"__interrupt__": ()})
                for x in buf: yield x
                return
            skip_before = False
            snapshot = self._values(chans)
            results, interrupted, error = [], [], None
            for t in tasks:
                if "done" in t:
                    results.append(t); continue
                t["_icount"] = 0
                writer = lambda c: emit("custom", c)
                _ctx.update(writer=writer, task=t, messages=(lambda tok, n=t["name"]: emit("messages", (tok, {"langgraph_node": n}))))
                rt = Runtime(context, runtime_store, writer)
                arg = t["arg"] if t["send"] else self._node_input(t["name"], snapshot, steps_run, limit)
                cfg = dict(config); cfg["metadata"] = {"langgraph_step": step + 1, "langgraph_node": t["name"]}
                try:
                    out = self._call(t["name"], arg, cfg, rt)
                    w, g = self._writes(t["name"], out)
                    if getattr(self.builder.nodes[t["name"]]["fn"], "_is_subgraph", False):
                        w = [(k, v) for k, v in w if k in chans]
                    t["done"] = dict(writes=w, goto=g, out=out)
                    results.append(t)
                except GraphInterrupt as gi:
                    t["interrupt"] = gi.args[0].id; interrupted.append(gi.args[0])
                except _ParentCommand:
                    raise
                except Exception as e:
                    error = e; break
                finally:
                    _ctx.update(writer=None, task=None, messages=None)
                    t.pop("_icount", None)
            if interrupted or error:
                self._patch(thread, parent, tasks)
                if error: raise error
                emit("updates", {"__interrupt__": tuple(interrupted)})
                for x in buf: yield x
                return
            pre = self._channels(snapshot)
            all_writes = [kv for t in results for kv in t["done"]["writes"]]
            self._apply(chans, all_writes)
            step += 1; steps_run += 1
            targets, finished = [], [t["name"] for t in results]
            for t in results:
                local = self._channels(snapshot); self._apply(local, t["done"]["writes"])
                lv = self._values(local)
                for k, h in self.builder.hints.items():
                    if h is RemainingSteps: lv[k] = limit - steps_run
                targets += t["done"]["goto"] + self._route(t["name"], chans, lv)
            for srcs, dst in self.builder.joins:
                key = "|".join(srcs) + ">" + dst
                got = set(joins.get(key, [])) | {n for n in finished if n in srcs}
                if set(srcs) <= got: targets.append(dst); got = set()
                joins[key] = sorted(got)
            updates = {}
            for t in results:
                upd = dict(t["done"]["writes"]) if t["done"]["writes"] else None
                if t["name"] in updates:
                    if not isinstance(updates[t["name"]], list): updates[t["name"]] = [updates[t["name"]]]
                    updates[t["name"]].append(upd)
                else: updates[t["name"]] = upd
                emit("updates", {t["name"]: upd})
            emit("values", copy.deepcopy(self._values(chans)))
            done_names = [t["name"] for t in results]
            tasks = self._tasks_from(targets, step + 1)
            parent = self._save(thread, dict(values=self._values(chans), next=tasks, step=step, parent=parent,
                                             joins=joins, metadata={"source": "loop", "step": step, "writes": updates}))
            for x in buf: yield x
            buf.clear()
            if tasks and any(n in self.interrupt_after for n in done_names):
                emit("updates", {"__interrupt__": ()})
                for x in buf: yield x
                return
        for x in buf: yield x

    # ----- persistence API -----
    def _snap(self, thread, c):
        cfg = {"configurable": {"thread_id": thread, "checkpoint_id": c["id"]}}
        pc = {"configurable": {"thread_id": thread, "checkpoint_id": c["parent"]}} if c["parent"] else None
        ints = tuple(Interrupt(None, t["interrupt"]) for t in c["next"] if t.get("interrupt"))
        return StateSnapshot(c["values"], tuple(t["name"] for t in c["next"]), cfg, c["metadata"], pc, ints)
    def get_state(self, config):
        conf = config["configurable"]
        c = self.checkpointer.get(conf["thread_id"], conf.get("checkpoint_id"))
        if c is None: return StateSnapshot({}, (), config, {}, None, ())
        return self._snap(conf["thread_id"], c)
    def get_state_history(self, config):
        th = config["configurable"]["thread_id"]
        for c in self.checkpointer.list(th): yield self._snap(th, c)
    def update_state(self, config, values, as_node=None):
        conf = config["configurable"]; th = conf["thread_id"]
        c = self.checkpointer.get(th, conf.get("checkpoint_id"))
        if c is None:
            c = dict(values={}, next=[], step=-1, parent=None, id=None, joins={}, metadata={"writes": None})
        chans = self._channels(c["values"])
        if as_node is None:
            w = (c["metadata"].get("writes") or {})
            as_node = list(w)[-1] if w else START
        writes = list((_as_dict(values) or {}).items())
        self._apply(chans, writes)
        lv = self._values(chans)
        tasks = self._tasks_from(self._route(as_node, chans, lv), c["step"] + 2)
        cid = self.checkpointer.put(th, dict(values=lv, next=tasks, step=c["step"] + 1, parent=c["id"], joins=c["joins"],
                                             metadata={"source": "update", "step": c["step"] + 1, "writes": {as_node: dict(writes)}}))
        return {"configurable": {"thread_id": th, "checkpoint_id": cid}}

    def get_graph_edges(self):
        out = [f"{s} -> {d}" for s, d in self.builder.edges]
        out += [f"{s} -?-> ({getattr(p, '__name__', 'router')})" for s, bs in self.builder.branches.items() for p, _ in bs]
        out += [f"{list(s)} => {d}" for s, d in self.builder.joins]
        return out

# ---------- fake LLM, tools, prebuilt ----------
class FakeChatModel:
    """Deterministic stand-in for a chat model: returns scripted AIMessages (or computes them with a rule)."""
    def __init__(self, responses=None, rule=None):
        self.responses, self.rule, self.calls, self.tools = list(responses or []), rule, 0, []
    def bind_tools(self, tools):
        m = FakeChatModel(self.responses, self.rule); m.tools = tools; m.parent = self; return m
    def invoke(self, messages):
        src = getattr(self, "parent", self)
        src.calls += 1
        if src.rule: r = src.rule([_coerce(m) for m in messages])
        else: r = src.responses.pop(0)
        r = copy.deepcopy(r if isinstance(r, AIMessage) else AIMessage(r))
        emit = _ctx.get("messages")
        if emit and r.content:
            for tok in r.content.split(" "): emit(tok)
        return r

class Tool:
    def __init__(self, fn): self.fn, self.name, self.description = fn, fn.__name__, (fn.__doc__ or "").strip()
    def invoke(self, args): return self.fn(**args)
def tool(fn): return Tool(fn)
def tool_call(name, args, id): return {"name": name, "args": args, "id": id}

class ToolNode:
    def __init__(self, tools, handle_tool_errors=True):
        self.tools = {t.name: t for t in tools}; self.handle = handle_tool_errors
        self.__name__ = "tools"
    def __call__(self, state):
        last = state["messages"][-1]; out = []
        for tc in last.tool_calls:
            try:
                res = self.tools[tc["name"]].invoke(tc["args"])
            except Exception as e:
                if not self.handle: raise
                res = f"Error: {type(e).__name__}('{e}')\n Please fix your mistakes."
            out.append(ToolMessage(str(res), tool_call_id=tc["id"], name=tc["name"]))
        return {"messages": out}

def tools_condition(state):
    msgs = state["messages"] if isinstance(state, dict) else state
    return "tools" if msgs[-1].tool_calls else END

def create_react_agent(model, tools, checkpointer=None, prompt=None, name=None):
    llm = model.bind_tools(tools)
    def agent(state):
        msgs = ([SystemMessage(prompt)] if prompt else []) + state["messages"]
        return {"messages": [llm.invoke(msgs)]}
    g = StateGraph(MessagesState)
    g.add_node("agent", agent); g.add_node("tools", ToolNode(tools))
    g.add_edge(START, "agent"); g.add_conditional_edges("agent", tools_condition); g.add_edge("tools", "agent")
    return g.compile(checkpointer=checkpointer, name=name)

# ---------- Functional API (@entrypoint / @task) ----------
class _Future:
    def __init__(self, v): self.v = v
    def result(self): return self.v
def task(fn=None, *, retry_policy=None, name=None):
    """Inside an entrypoint run, each call's result is saved; on resume it is replayed instead of re-run."""
    def wrap(f):
        def call(*a, **k):
            run = _ctx.get("entry")
            if run is None: return _Future(f(*a, **k))
            i = run["i"]; run["i"] += 1
            if i < len(run["pending"]["results"]): return _Future(run["pending"]["results"][i])
            attempts = retry_policy.max_attempts if retry_policy else 1
            for n in range(1, attempts + 1):
                try:
                    v = f(*a, **k); break
                except GraphInterrupt: raise
                except Exception as e:
                    if n == attempts or not isinstance(e, retry_policy.retry_on): raise
            run["pending"]["results"].append(copy.deepcopy(v)); run["save"]()
            return _Future(v)
        call.__name__ = name or f.__name__
        return call
    return wrap(fn) if fn else wrap

class entrypoint:
    class final:
        def __init__(self, value=None, save=None): self.value, self.save = value, save
    def __init__(self, checkpointer=None, store=None):
        self.checkpointer, self.store = checkpointer, store
    def __call__(self, fn):
        self.fn, self.name = fn, fn.__name__; return self
    def invoke(self, input, config=None):
        conf = (config or {}).get("configurable", {}); th = conf.get("thread_id")
        if self.checkpointer and th is None:
            raise ValueError("Checkpointer requires one or more of the following 'configurable' keys: thread_id")
        rec = self.checkpointer.get(th) if self.checkpointer else None
        rec = rec or {"previous": None, "pending": None}
        if isinstance(input, Command) and input.resume is not None:
            rec["pending"]["resume"].append(input.resume)
        else:
            rec["pending"] = {"input": copy.deepcopy(input), "results": [], "resume": []}
        def save():
            if self.checkpointer: self.checkpointer.put(th, {k: v for k, v in rec.items() if k != "id"})
        run = {"i": 0, "pending": rec["pending"], "save": save}
        fake_task = {"id": "entry", "_icount": 0, "resume": rec["pending"]["resume"]}
        params = inspect.signature(self.fn).parameters
        kw = {}
        if "previous" in params: kw["previous"] = rec["previous"]
        if "store" in params: kw["store"] = self.store
        if "config" in params: kw["config"] = config
        old = dict(_ctx); _ctx.update(entry=run, task=fake_task)
        try:
            out = self.fn(copy.deepcopy(rec["pending"]["input"]), **kw)
        except GraphInterrupt as gi:
            save(); return {"__interrupt__": [gi.args[0]]}
        finally:
            _ctx.clear(); _ctx.update(old)
        if isinstance(out, entrypoint.final):
            rec["previous"], out = out.save, out.value
        else:
            rec["previous"] = out
        rec["pending"] = None; save()
        return out
