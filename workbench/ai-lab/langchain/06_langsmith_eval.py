"""LangSmith: create a dataset, evaluate a target with two evaluators, print the experiment link.
Needs LANGSMITH_API_KEY (and LANGSMITH_TRACING=true to also trace)."""
import os

from langsmith import Client, traceable
from langchain.chat_models import init_chat_model

client = Client()
NAME = "learnhub-refund-qa"
if not client.has_dataset(dataset_name=NAME):
    ds = client.create_dataset(dataset_name=NAME, description="LearnHub demo")
    client.create_examples(dataset_id=ds.id, examples=[
        {"inputs": {"question": "How long do refunds take?"}, "outputs": {"answer": "five business days"}},
        {"inputs": {"question": "Where do I reset my password?"}, "outputs": {"answer": "login page"}},
    ])

CONTEXT = "Refunds take five business days. Reset your password from the login page."
model = init_chat_model(os.environ.get("MODEL", "ollama:llama3.1"), temperature=0)


@traceable(name="answer")
def target(inputs: dict) -> dict:
    msg = model.invoke([("system", f"Answer briefly from: {CONTEXT}"), ("human", inputs["question"])])
    return {"answer": msg.content}


def contains_reference(inputs: dict, outputs: dict, reference_outputs: dict) -> bool:
    return reference_outputs["answer"].lower() in outputs["answer"].lower()


def concise(inputs: dict, outputs: dict, reference_outputs: dict) -> dict:
    return {"key": "concise", "score": len(outputs["answer"].split()) <= 25}


results = client.evaluate(target, data=NAME, evaluators=[contains_reference, concise],
                          experiment_prefix="workbench-baseline", max_concurrency=2)
print(results)
