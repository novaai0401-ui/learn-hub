"""08: Long-term memory with InMemoryStore + Runtime, and the Functional API (@entrypoint/@task). No API key needed.

Run: python 08_store_and_functional.py
"""
from dataclasses import dataclass

from langchain_core.messages import AIMessage
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.func import entrypoint, task
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.runtime import Runtime
from langgraph.store.memory import InMemoryStore
from langgraph.types import Command, interrupt


@dataclass
class Context:
    user_id: str


store = InMemoryStore()


def remember(state: MessagesState, runtime: Runtime[Context]) -> dict:
    ns = ("users", runtime.context.user_id, "facts")
    text = state["messages"][-1].content
    if text.lower().startswith("remember "):
        runtime.store.put(ns, f"f{len(runtime.store.search(ns))}", {"text": text[9:]})
        return {"messages": [AIMessage(f"Noted: {text[9:]}")]}
    facts = [item.value["text"] for item in runtime.store.search(ns)]
    return {"messages": [AIMessage("I know: " + ("; ".join(facts) or "nothing yet"))]}


builder = StateGraph(MessagesState, context_schema=Context)
builder.add_node("remember", remember)
builder.add_edge(START, "remember")
graph = builder.compile(checkpointer=InMemorySaver(), store=store)


def say(thread: str, user: str, text: str) -> None:
    out = graph.invoke({"messages": [{"role": "user", "content": text}]},
                       {"configurable": {"thread_id": thread}}, context=Context(user_id=user))
    print(f"[{thread}/{user}] {text} -> {out['messages'][-1].content}")


say("t1", "bob", "remember I like tea")
say("t2", "bob", "what do you know?")     # new thread, same user: long-term memory
say("t3", "amy", "what do you know?")

calls = []


@task
def draft(topic: str) -> str:
    calls.append("draft")
    return f"An essay on {topic}."


@entrypoint(checkpointer=InMemorySaver())
def workflow(topic: str) -> str:
    essay = draft(topic).result()
    decision = interrupt({"essay": essay})
    return f"{decision}: {essay}"


cfg = {"configurable": {"thread_id": "w1"}}
print(workflow.invoke("graphs", cfg))
print(workflow.invoke(Command(resume="approved"), cfg))
print("draft executions (should be 1):", calls)
