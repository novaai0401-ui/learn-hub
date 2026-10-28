"""LCEL basics on a real model. Run: MODEL=openai:gpt-5.4-mini python 01_lcel_chain.py"""
import os
from operator import itemgetter

from langchain.chat_models import init_chat_model
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnableParallel, RunnablePassthrough

model = init_chat_model(os.environ.get("MODEL", "ollama:llama3.1"), temperature=0)

prompt = ChatPromptTemplate.from_messages([("system", "Translate to {lang}. Reply with the translation only."), ("human", "{text}")])
chain = prompt | model | StrOutputParser()

print("invoke:", chain.invoke({"lang": "German", "text": "good morning"}))
print("batch:", chain.batch([{"lang": "French", "text": "thank you"}, {"lang": "Spanish", "text": "see you"}],
                            config={"max_concurrency": 2}))
print("stream:", end=" ")
for chunk in chain.stream({"lang": "Italian", "text": "streaming is nice"}):
    print(chunk, end="|", flush=True)
print()

both = RunnableParallel({"de": chain, "fr": RunnablePassthrough.assign(lang=lambda _: "French") | chain})
print("parallel:", both.invoke({"lang": "German", "text": "hello"}))

enriched = RunnablePassthrough.assign(translation=chain).pick(["text", "translation"])
print("assign+pick:", enriched.invoke({"lang": "Dutch", "text": "water"}))
chain.get_graph().print_ascii()
