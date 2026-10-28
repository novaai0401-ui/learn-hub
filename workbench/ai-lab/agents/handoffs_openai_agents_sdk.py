"""Triage -> specialist handoffs with an input guardrail, using the OpenAI Agents SDK.

    pip install -r requirements.txt
    export OPENAI_API_KEY=...
    python handoffs_openai_agents_sdk.py "I was charged twice for order A17"

Check https://openai.github.io/openai-agents-python for the current API; this targets the 0.x Agent/Runner API.
"""
import sys

from agents import (Agent, GuardrailFunctionOutput, InputGuardrailTripwireTriggered, Runner, function_tool,
                    input_guardrail)

REFUNDS: list[tuple[str, float]] = []


@function_tool
def get_order(order_id: str) -> str:
    """Look up an order by id, e.g. A17."""
    return f"order {order_id}: paid twice, 30.00 EUR each"


@function_tool
def refund(order_id: str, amount: float) -> str:
    """Refund an order. Only for duplicate charges, at most 50 EUR."""
    if amount > 50:
        return "error: refunds above 50 EUR need a human; escalate"
    REFUNDS.append((order_id, amount))
    return f"refunded {amount} EUR on {order_id}"


@input_guardrail
async def on_topic(ctx, agent, user_input):
    off_topic = "homework" in str(user_input).lower()
    return GuardrailFunctionOutput(output_info={"off_topic": off_topic}, tripwire_triggered=off_topic)


billing = Agent(name="Billing", instructions="Resolve billing issues. Look up the order before refunding.",
                tools=[get_order, refund])
tech = Agent(name="Tech", instructions="Help with login and app problems.")
triage = Agent(name="Triage", instructions="Route the customer: billing questions to Billing, technical ones to Tech.",
               handoffs=[billing, tech], input_guardrails=[on_topic])

if __name__ == "__main__":
    question = " ".join(sys.argv[1:]) or "I was charged twice for order A17"
    try:
        result = Runner.run_sync(triage, question, max_turns=10)
        print("final agent:", result.last_agent.name)
        print(result.final_output)
        print("refunds:", REFUNDS)
    except InputGuardrailTripwireTriggered:
        print("Blocked by the on_topic guardrail.")
