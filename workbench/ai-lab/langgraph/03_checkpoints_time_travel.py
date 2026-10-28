"""03: SQLite checkpointer, threads, history, replay and fork. No API key needed.

Run: python 03_checkpoints_time_travel.py   (creates ./checkpoints.sqlite; delete it to start fresh)
"""
import operator
from typing import Annotated, TypedDict

from langgraph.checkpoint.sqlite import SqliteSaver
from langgraph.graph import END, START, StateGraph


class State(TypedDict):
    topic: str
    joke: str
    calls: Annotated[int, operator.add]


def pick_topic(state: State) -> dict:
    return {"topic": state.get("topic") or "cats", "calls": 1}


def write_joke(state: State) -> dict:
    return {"joke": f"Why did the {state['topic']} cross the graph?", "calls": 1}


builder = StateGraph(State)
builder.add_sequence([pick_topic, write_joke])
builder.add_edge(START, "pick_topic")
builder.add_edge("write_joke", END)

with SqliteSaver.from_conn_string("checkpoints.sqlite") as saver:
    graph = builder.compile(checkpointer=saver)
    cfg = {"configurable": {"thread_id": "jokes-1"}}
    print(graph.invoke({"calls": 0}, cfg))

    history = list(graph.get_state_history(cfg))          # newest first
    for snap in history:
        print(snap.metadata["step"], snap.metadata["source"], snap.next, snap.config["configurable"]["checkpoint_id"])

    before_joke = next(s for s in history if s.next == ("write_joke",))
    print("replay:", graph.invoke(None, before_joke.config))       # re-executes write_joke only

    fork_cfg = graph.update_state(before_joke.config, {"topic": "dogs"}, as_node="pick_topic")
    print("fork next:", graph.get_state(fork_cfg).next)
    print("fork:", graph.invoke(None, fork_cfg))
    print("latest:", graph.get_state(cfg).values)
