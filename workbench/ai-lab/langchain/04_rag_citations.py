"""RAG with citations: split, embed, retrieve, answer with structured citations, verify."""
import os
from operator import itemgetter

from pydantic import BaseModel, Field
from langchain.chat_models import init_chat_model
from langchain.embeddings import init_embeddings
from langchain_core.documents import Document
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnableParallel, RunnablePassthrough
from langchain_core.vectorstores import InMemoryVectorStore
from langchain_text_splitters import RecursiveCharacterTextSplitter

RAW = {
    "billing.md": "Refunds take five business days. Annual plans are refunded pro rata.",
    "account.md": "Reset your password from the login page. Two-factor login uses an authenticator app.",
    "ops.md": "Deploy with docker compose up. Logs are written to the logs folder.",
}
docs = [Document(text, metadata={"source": src}) for src, text in RAW.items()]
chunks = RecursiveCharacterTextSplitter(chunk_size=200, chunk_overlap=20, add_start_index=True).split_documents(docs)

embeddings = init_embeddings(os.environ.get("EMBEDDINGS", "openai:text-embedding-3-small"))
store = InMemoryVectorStore(embedding=embeddings)
store.add_documents(chunks)
retriever = store.as_retriever(search_type="mmr", search_kwargs={"k": 3, "fetch_k": 10})


class CitedAnswer(BaseModel):
    answer: str = Field(description="answer using only the context, or 'I don't know'")
    citations: list[str] = Field(description="sources used, e.g. billing.md")


def format_docs(ds):
    return "\n\n".join(f"[{d.metadata['source']}] {d.page_content}" for d in ds)


prompt = ChatPromptTemplate.from_messages([
    ("system", "Answer only from the context and cite sources. If the answer is not there, say I don't know.\n\nContext:\n{context}"),
    ("human", "{question}"),
])
model = init_chat_model(os.environ.get("MODEL", "ollama:llama3.1"), temperature=0)

rag = (
    RunnableParallel({"docs": itemgetter("question") | retriever, "question": itemgetter("question")})
    | RunnablePassthrough.assign(
        result=RunnablePassthrough.assign(context=lambda d: format_docs(d["docs"])) | prompt | model.with_structured_output(CitedAnswer))
)

for q in ["How long do refunds take?", "How do I deploy?", "What is the CEO's name?"]:
    out = rag.invoke({"question": q})
    known = {d.metadata["source"] for d in out["docs"]}
    ok = all(c in known for c in out["result"].citations)
    print(f"{q}\n  -> {out['result'].answer} {out['result'].citations} citations_valid={ok}")
