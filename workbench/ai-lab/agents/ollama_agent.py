"""The same agent loop against a local model with Ollama (no API key, runs offline).

    ollama pull qwen3            # or llama3.1, mistral-nemo... any model with tool support
    pip install -r requirements.txt
    python ollama_agent.py "What is 17 * 23 plus the stock of SKU A1?"

The ollama Python client accepts plain Python functions as tools and builds the schema from type hints
and docstrings. Small local models pick wrong tools more often: watch the trace.
"""
import os
import sys

import ollama

MODEL = os.environ.get("OLLAMA_MODEL", "qwen3")
MAX_TURNS = 8
STOCK = {"A1": 7, "B2": 0}


def multiply(a: int, b: int) -> int:
    """Multiply two integers.

    Args:
        a: first factor
        b: second factor
    """
    return a * b


def add(a: int, b: int) -> int:
    """Add two integers.

    Args:
        a: first addend
        b: second addend
    """
    return a + b


def get_stock(sku: str) -> int:
    """Return units in stock for a SKU such as A1.

    Args:
        sku: the product SKU
    """
    if sku not in STOCK:
        raise KeyError(f"unknown SKU {sku}")
    return STOCK[sku]


TOOLS = {f.__name__: f for f in (multiply, add, get_stock)}


def run(question: str) -> str:
    messages = [{"role": "system", "content": "Use the tools for every calculation and lookup. Answer briefly."},
                {"role": "user", "content": question}]
    seen: dict[tuple, int] = {}
    for turn in range(1, MAX_TURNS + 1):
        resp = ollama.chat(model=MODEL, messages=messages, tools=list(TOOLS.values()))
        msg = resp.message
        messages.append(msg)
        if not msg.tool_calls:
            return msg.content
        for tc in msg.tool_calls:
            name, args = tc.function.name, dict(tc.function.arguments)
            key = (name, tuple(sorted(args.items())))
            seen[key] = seen.get(key, 0) + 1
            if seen[key] > 2:
                return f"Stopped: repeated call {name}{args}"
            try:
                out = str(TOOLS[name](**args)) if name in TOOLS else f"error: unknown tool {name}"
            except Exception as e:
                out = f"error: {type(e).__name__}: {e}"
            print(f"[turn {turn}] {name}({args}) -> {out}")
            messages.append({"role": "tool", "content": out, "tool_name": name})
    return "Stopped: max turns reached."


if __name__ == "__main__":
    print(run(" ".join(sys.argv[1:]) or "What is 17 * 23 plus the stock of SKU A1?"))
