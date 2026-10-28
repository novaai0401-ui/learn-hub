"""create_agent with middleware: summarization, PII redaction, call limits and human-in-the-loop."""
import os
import uuid

from langchain.agents import create_agent
from langchain.agents.middleware import (HumanInTheLoopMiddleware, ModelCallLimitMiddleware, PIIMiddleware,
                                         SummarizationMiddleware)
from langchain.tools import tool
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import Command

MODEL = os.environ.get("MODEL", "ollama:llama3.1")


@tool
def lookup_order(order_id: str) -> str:
    """Look up an order's status by id like O-7."""
    return {"O-7": "shipped, arriving Tuesday"}.get(order_id, "not found")


@tool
def refund_order(order_id: str, reason: str) -> str:
    """Refund an order. Requires human approval."""
    return f"refund issued for {order_id}"


agent = create_agent(
    model=MODEL,
    tools=[lookup_order, refund_order],
    system_prompt="You are a support agent. Look up orders before acting.",
    middleware=[
        SummarizationMiddleware(model=MODEL, trigger=("messages", 30), keep=("messages", 10)),
        PIIMiddleware("email", strategy="redact", apply_to_input=True),
        ModelCallLimitMiddleware(run_limit=8, exit_behavior="end"),
        HumanInTheLoopMiddleware(interrupt_on={"refund_order": {"allowed_decisions": ["approve", "edit", "reject"]},
                                               "lookup_order": False}),
    ],
    checkpointer=InMemorySaver(),
)

config = {"configurable": {"thread_id": str(uuid.uuid4())}}
result = agent.invoke({"messages": [{"role": "user", "content": "Order O-7 arrived broken, refund it please. I'm ada@example.com"}]}, config)

if "__interrupt__" in result:
    print("Needs approval:", result["__interrupt__"])
    answer = input("approve? [y/N] ").strip().lower()
    decision = {"type": "approve"} if answer == "y" else {"type": "reject", "message": "A human declined the refund."}
    result = agent.invoke(Command(resume={"decisions": [decision]}), config)

for m in result["messages"]:
    m.pretty_print()
