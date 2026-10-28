"""02: Map-reduce with Send and a dict-merge reducer. No API key needed.

Run: python 02_send_map_reduce.py
"""
import operator
from typing import Annotated, TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.types import Send


def merge_counts(cur: dict, upd: dict) -> dict:
    out = dict(cur)
    for k, v in upd.items():
        out[k] = out.get(k, 0) + v
    return out


class State(TypedDict):
    sentences: list[str]
    counts: Annotated[dict, merge_counts]
    calls: Annotated[int, operator.add]
    top: list


class Item(TypedDict):
    sentence: str


def count(state: Item) -> dict:
    c: dict = {}
    for w in state["sentence"].lower().split():
        c[w] = c.get(w, 0) + 1
    return {"counts": c, "calls": 1}


def top(state: State) -> dict:
    return {"top": sorted(state["counts"].items(), key=lambda kv: (-kv[1], kv[0]))[:3]}


builder = StateGraph(State)
builder.add_node("count", count)
builder.add_node("top", top)
builder.add_conditional_edges(START, lambda s: [Send("count", {"sentence": x}) for x in s["sentences"]], ["count"])
builder.add_edge("count", "top")
builder.add_edge("top", END)
graph = builder.compile()

out = graph.invoke({"sentences": ["the graph runs", "the state flows", "the graph merges the state"],
                    "counts": {}, "calls": 0})
print(out["top"], "worker calls:", out["calls"])     # [('the', 4), ('graph', 2), ('state', 2)] worker calls: 3
