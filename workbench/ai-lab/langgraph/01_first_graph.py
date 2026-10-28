"""01: StateGraph basics, reducers, parallel branches and a waiting edge. No API key needed.

Run: python 01_first_graph.py
"""
import operator
from typing import Annotated, TypedDict

from langgraph.errors import InvalidUpdateError
from langgraph.graph import END, START, StateGraph


class State(TypedDict):
    text: str
    log: Annotated[list[str], operator.add]


def node(name: str):
    def fn(state: State) -> dict:
        print(f"  {name} sees log={state['log']}")
        return {"log": [name]}
    return fn


builder = StateGraph(State)
for n in ["a", "b", "c", "x"]:
    builder.add_node(n, node(n))
builder.add_edge(START, "a")
builder.add_edge(START, "b")
builder.add_edge("a", "c")
builder.add_edge(["c", "b"], "x")      # waiting edge: x runs once, after both
builder.add_edge("x", END)
graph = builder.compile()

print("invoke:", graph.invoke({"text": "hi", "log": []}))
print("updates stream:")
for chunk in graph.stream({"text": "hi", "log": []}, stream_mode="updates"):
    print(" ", chunk)
print(graph.get_graph().draw_mermaid())


class Plain(TypedDict):
    result: str


p = StateGraph(Plain)
p.add_node("left", lambda s: {"result": "L"})
p.add_node("right", lambda s: {"result": "R"})
p.add_edge(START, "left")
p.add_edge(START, "right")
try:
    p.compile().invoke({"result": ""})
except InvalidUpdateError as e:
    print("InvalidUpdateError:", str(e).splitlines()[0])
