"""@tool + bind_tools + the tool-calling loop written by hand (what create_agent automates)."""
import os
from typing import Annotated

from langchain.chat_models import init_chat_model
from langchain.messages import HumanMessage
from langchain.tools import tool

WEATHER = {"oslo": "4C, rain", "rome": "22C, sun"}


@tool
def get_weather(city: Annotated[str, "city name, e.g. Oslo"]) -> str:
    """Current weather for a city."""
    return WEATHER.get(city.lower(), "unknown city")


@tool
def convert_c_to_f(celsius: float) -> float:
    """Convert Celsius to Fahrenheit."""
    return round(celsius * 9 / 5 + 32, 1)


tools = {t.name: t for t in [get_weather, convert_c_to_f]}
print(get_weather.args)

model = init_chat_model(os.environ.get("MODEL", "ollama:llama3.1"), temperature=0).bind_tools(list(tools.values()))
messages = [HumanMessage("What's the weather in Rome, and what is that in Fahrenheit?")]
for step in range(6):                      # step limit = loop guard
    ai = model.invoke(messages)
    messages.append(ai)
    if not ai.tool_calls:
        break
    for tc in ai.tool_calls:
        print("tool call:", tc["name"], tc["args"])
        messages.append(tools[tc["name"]].invoke(tc))   # returns a ToolMessage with tool_call_id
print("answer:", messages[-1].content)
