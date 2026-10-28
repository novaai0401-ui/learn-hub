"""Structured extraction with with_structured_output."""
import os
from typing import Literal

from pydantic import BaseModel, Field
from langchain.chat_models import init_chat_model
from langchain_core.prompts import ChatPromptTemplate


class Ticket(BaseModel):
    """A classified support ticket."""
    category: Literal["billing", "bug", "account"] = Field(description="the queue to route to")
    urgency: int = Field(ge=1, le=5, description="1 low, 5 critical")
    summary: str = Field(description="one sentence")


model = init_chat_model(os.environ.get("MODEL", "ollama:llama3.1"), temperature=0)
prompt = ChatPromptTemplate.from_messages([("system", "Classify the support ticket."), ("human", "{text}")])

extract = prompt | model.with_structured_output(Ticket)          # default method for the provider
print(extract.invoke({"text": "I was charged twice this month and need it fixed today!"}))

raw = prompt | model.with_structured_output(Ticket, include_raw=True)
out = raw.invoke({"text": "The app crashes when I open settings."})
print("parsed:", out["parsed"], "| error:", out["parsing_error"])
print("usage:", out["raw"].usage_metadata)
