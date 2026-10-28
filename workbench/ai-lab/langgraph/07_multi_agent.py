"""07: Multi-agent: a supervisor (langgraph-supervisor) and a swarm (langgraph-swarm).

Needs ANTHROPIC_API_KEY.   Run: python 07_multi_agent.py
Check the package READMEs if an argument name has changed: both packages are pre-1.0.
"""
import os

from langchain.chat_models import init_chat_model
from langchain_core.tools import tool
from langgraph.checkpoint.memory import InMemorySaver
from langchain.agents import create_agent           # the supervisor/swarm READMEs now build workers with create_agent
from langgraph_supervisor import create_supervisor
from langgraph_swarm import create_handoff_tool, create_swarm

model = init_chat_model(os.environ.get("LG_MODEL", "anthropic:claude-sonnet-4-5"))


@tool
def refund(order_id: str, amount: int) -> str:
    """Refund an order."""
    return f"refunded {amount} EUR on {order_id}"


@tool
def line_status(customer_id: str) -> str:
    """Check the customer's broadband line."""
    return "line up, router reports packet loss"


billing = create_agent(model, [refund], name="billing_agent", system_prompt="You handle refunds and invoices.")
tech = create_agent(model, [line_status], name="tech_agent", system_prompt="You fix connectivity problems.")

supervisor = create_supervisor(
    [billing, tech], model=model,
    prompt="Route refunds/invoices to billing_agent and connectivity issues to tech_agent. Answer briefly.",
    output_mode="last_message",
).compile(checkpointer=InMemorySaver())

out = supervisor.invoke({"messages": [{"role": "user", "content": "My wifi keeps dropping, customer c-1"}]},
                        {"configurable": {"thread_id": "sup-1"}})
for m in out["messages"]:
    print("supervisor |", getattr(m, "name", None), "|", m.content)

sales = create_agent(model, [create_handoff_tool(agent_name="support", description="Hand off technical problems")],
                           name="sales", system_prompt="You sell plans. Hand off technical problems to support.")
support = create_agent(model, [line_status, create_handoff_tool(agent_name="sales", description="Hand off purchases")],
                             name="support", system_prompt="You fix problems. Hand off purchases to sales.")
swarm = create_swarm([sales, support], default_active_agent="sales").compile(checkpointer=InMemorySaver())

cfg = {"configurable": {"thread_id": "swarm-1"}}
for q in ["What does the Pro plan cost?", "My router blinks red, customer c-1", "It still blinks"]:
    out = swarm.invoke({"messages": [{"role": "user", "content": q}]}, cfg)
    print("swarm | active:", out.get("active_agent"), "|", out["messages"][-1].content[:120])
