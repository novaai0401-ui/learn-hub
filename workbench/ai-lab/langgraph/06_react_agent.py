"""06: A ReAct agent by hand (StateGraph + ToolNode + tools_condition) and the same with create_agent.

Needs ANTHROPIC_API_KEY.   Run: python 06_react_agent.py
"""
import os

from langchain.agents import create_agent
from langchain.chat_models import init_chat_model
from langchain_core.tools import tool
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition

MODEL = os.environ.get("LG_MODEL", "anthropic:claude-sonnet-4-5")


@tool
def get_weather(city: str) -> str:
    """Return the current weather for a city."""
    return {"lyon": "21C sunny", "oslo": "4C rain"}.get(city.lower(), "unknown")


@tool
def get_flight_price(dest: str) -> int:
    """Return the cheapest flight price in EUR to a destination."""
    return {"lyon": 120, "oslo": 310}.get(dest.lower(), 999)


tools = [get_weather, get_flight_price]
model = init_chat_model(MODEL).bind_tools(tools)


def agent(state: MessagesState) -> dict:
    system = {"role": "system", "content": "You are a concise travel assistant. Call tools in parallel when possible."}
    return {"messages": [model.invoke([system] + state["messages"])]}


builder = StateGraph(MessagesState)
builder.add_node("agent", agent)
builder.add_node("tools", ToolNode(tools))
builder.add_edge(START, "agent")
builder.add_conditional_edges("agent", tools_condition)
builder.add_edge("tools", "agent")
graph = builder.compile(checkpointer=InMemorySaver())

cfg = {"configurable": {"thread_id": "trip-1"}}
for chunk in graph.stream({"messages": [{"role": "user", "content": "Lyon or Oslo this weekend?"}]}, cfg,
                          stream_mode="updates"):
    for node, update in chunk.items():
        for m in update["messages"]:
            print(node, "|", type(m).__name__, "|", m.content or getattr(m, "tool_calls", ""))

# the same thing with the current prebuilt (LangChain 1.x)
prebuilt = create_agent(MODEL, tools=tools, system_prompt="You are a concise travel assistant.",
                        checkpointer=InMemorySaver())
out = prebuilt.invoke({"messages": [{"role": "user", "content": "Weather in Oslo?"}]},
                      {"configurable": {"thread_id": "trip-2"}})
print("create_agent:", out["messages"][-1].content)
