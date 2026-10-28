"""04: Human-in-the-loop with interrupt() and Command(resume=...), including the re-execution rule. No API key needed.

Run: python 04_hitl_approval.py
"""
import operator
from typing import Annotated, TypedDict

from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt


class State(TypedDict):
    amount: int
    approved: bool
    log: Annotated[list[str], operator.add]


def prepare(state: State) -> dict:
    return {"log": ["prepared"]}


def ask_human(state: State) -> dict:
    print("  ask_human started (prints twice: once before the pause, once on resume)")
    decision = interrupt({"question": "Approve refund?", "amount": state["amount"]})
    return {"approved": decision == "yes", "log": [f"human said {decision}"]}


def execute(state: State) -> dict:
    return {"log": ["refunded" if state["approved"] else "declined"]}


builder = StateGraph(State)
builder.add_sequence([prepare, ask_human, execute])
builder.add_edge(START, "prepare")
builder.add_edge("execute", END)
graph = builder.compile(checkpointer=InMemorySaver())

cfg = {"configurable": {"thread_id": "refund-1"}}
result = graph.invoke({"amount": 120, "log": []}, cfg)
print("interrupt:", result["__interrupt__"])
snap = graph.get_state(cfg)
print("next:", snap.next, "| interrupts:", snap.interrupts)

answer = input("approve? [yes/no] ").strip() or "yes"
print(graph.invoke(Command(resume=answer), cfg))
