"""05: Stream modes (updates/values/custom), RetryPolicy and node caching. No API key needed.

Run: python 05_streaming_retry_cache.py
"""
from typing import TypedDict

from langgraph.cache.memory import InMemoryCache
from langgraph.config import get_stream_writer
from langgraph.graph import END, START, StateGraph
from langgraph.types import CachePolicy, RetryPolicy


class State(TypedDict):
    urls: list[str]
    pages: int
    summary: str


attempts = {"n": 0}


def crawl(state: State) -> dict:
    writer = get_stream_writer()
    attempts["n"] += 1
    if attempts["n"] < 3:
        raise TimeoutError(f"flaky upstream (attempt {attempts['n']})")
    for i, url in enumerate(state["urls"], 1):
        writer({"progress": f"{i}/{len(state['urls'])}", "url": url})
    return {"pages": len(state["urls"])}


summarize_calls = []


def summarize(state: State) -> dict:
    summarize_calls.append(state["pages"])
    return {"summary": f"{state['pages']} pages crawled"}


builder = StateGraph(State)
builder.add_node("crawl", crawl, retry_policy=RetryPolicy(max_attempts=3, initial_interval=0.1, retry_on=TimeoutError))
builder.add_node("summarize", summarize, cache_policy=CachePolicy(ttl=60))
builder.add_edge(START, "crawl")
builder.add_edge("crawl", "summarize")
builder.add_edge("summarize", END)
graph = builder.compile(cache=InMemoryCache())

for mode, chunk in graph.stream({"urls": ["a.com", "b.com"]}, stream_mode=["updates", "custom"]):
    print(mode, chunk)
print("crawl attempts:", attempts["n"])

attempts["n"] = 10      # no more failures
graph.invoke({"urls": ["a.com", "b.com"]})
print("summarize executions (second run should be a cache hit):", summarize_calls)
